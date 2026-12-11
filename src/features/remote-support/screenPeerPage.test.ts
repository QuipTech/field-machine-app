import createHarness, { encodePayload, makeConnection, VIEWER } from './screenPeerPageHarness';

type Harness = ReturnType<typeof createHarness>;

// Operator picks the screen once; the signaling socket opens.
const startSharing = async (harness: Harness, connection = makeConnection()) => {
  harness.enable(connection);
  await harness.click();
  harness.sockets[0].onopen?.();
};

const count = (harness: Harness, event: string) => harness.events.filter(item => item === event).length;

test('a second, different offer replaces the peer and reuses the capture track', async () => {
  const harness = createHarness();
  await startSharing(harness);
  await harness.offer('offer-1');
  await harness.offer('offer-2');
  expect(harness.peers).toHaveLength(2);
  expect(harness.peers[0].isClosed).toBe(true);
  expect(harness.peers[1].isClosed).toBe(false);
  expect(harness.answers()).toHaveLength(2);
  expect(harness.getDisplayMedia).toHaveBeenCalledTimes(1);
  const [first] = harness.peers[0].sender.replaceTrack.mock.calls[0];
  const [second] = harness.peers[1].sender.replaceTrack.mock.calls[0];
  expect(second).toBe(first);
  expect(harness.tracks[0].stop).not.toHaveBeenCalled();
});

test('the same offer repeated three times creates one peer and one answer', async () => {
  const harness = createHarness();
  await startSharing(harness);
  await harness.offer('offer-1');
  await harness.offer('offer-1');
  await harness.offer('offer-1');
  expect(harness.peers).toHaveLength(1);
  expect(harness.answers()).toHaveLength(1);
  expect(count(harness, 'offer_duplicate')).toBe(2);
});

test('a repeat that arrives while the first offer is still negotiating is ignored', async () => {
  const harness = createHarness();
  await startSharing(harness);
  const socket = harness.sockets[0];
  const frame = { messageType: 'SDP_OFFER', senderClientId: VIEWER,
    messagePayload: encodePayload({ type: 'offer', sdp: 'offer-1' }) };
  socket.receive(frame);
  socket.receive(frame);
  await harness.flush();
  expect(harness.peers).toHaveLength(1);
  expect(harness.answers()).toHaveLength(1);
});

test('an offer from another client id is ignored', async () => {
  const harness = createHarness();
  await startSharing(harness);
  await harness.offer('offer-1', 'someone-else');
  expect(harness.peers).toHaveLength(0);
  expect(harness.answers()).toHaveLength(0);
});

test('the picker is requested once per session, not after a peer drop or a new offer', async () => {
  const harness = createHarness();
  await startSharing(harness);
  await harness.offer('offer-1');
  harness.peers[0].setState('failed');
  expect(harness.peers[0].isClosed).toBe(true);
  expect(harness.tracks[0].stop).not.toHaveBeenCalled();
  await harness.offer('offer-2');
  harness.sockets[0].drop();
  harness.timers.advance(1000);
  harness.win.updateFieldConnection(makeConnection({ signalingUrl: 'wss://v-1.kinesisvideo.ap-southeast-2.amazonaws.com/?second=1' }));
  harness.sockets[1].onopen?.();
  await harness.offer('offer-3');
  expect(harness.getDisplayMedia).toHaveBeenCalledTimes(1);
  expect(count(harness, 'picker_shown')).toBe(1);
  expect(harness.peers).toHaveLength(3);
  expect(harness.answers()).toHaveLength(3);
});

test('a disconnected peer is closed after a short grace period and capture keeps running', async () => {
  const harness = createHarness();
  await startSharing(harness);
  await harness.offer('offer-1');
  harness.peers[0].setState('disconnected');
  expect(harness.peers[0].isClosed).toBe(false);
  harness.timers.advance(5000);
  expect(harness.peers[0].isClosed).toBe(true);
  expect(harness.tracks[0].readyState).toBe('live');
  expect(harness.doc.elements.status.textContent).toBe('Reconnecting…');
});

test('a closed signaling socket reopens with a fresh connection and capture keeps running', async () => {
  const harness = createHarness();
  await startSharing(harness);
  harness.sockets[0].drop();
  expect(count(harness, 'signaling-url-needed')).toBe(0);
  harness.timers.advance(1000);
  expect(count(harness, 'signaling-url-needed')).toBe(1);
  const fresh = 'wss://v-1.kinesisvideo.ap-southeast-2.amazonaws.com/?fresh=1';
  harness.win.updateFieldConnection(makeConnection({ signalingUrl: fresh }));
  expect(harness.sockets).toHaveLength(2);
  expect(harness.sockets[1].url).toBe(fresh);
  harness.sockets[1].onopen?.();
  expect(count(harness, 'signaling_reopened_1')).toBe(1);
  expect(harness.tracks[0].stop).not.toHaveBeenCalled();
  await harness.offer('offer-1');
  expect(harness.answers()).toHaveLength(1);
});

test('GO_AWAY and failed refreshes back off 1, 2, 4 seconds and never touch capture', async () => {
  const harness = createHarness();
  await startSharing(harness);
  harness.sockets[0].receive({ messageType: 'GO_AWAY', senderClientId: 'aws' });
  await harness.flush();
  harness.timers.advance(1000);
  harness.win.updateFieldConnection(null);
  harness.timers.advance(1999);
  expect(count(harness, 'signaling-url-needed')).toBe(1);
  harness.timers.advance(1);
  expect(count(harness, 'signaling-url-needed')).toBe(2);
  harness.win.updateFieldConnection(null);
  harness.timers.advance(3999);
  expect(count(harness, 'signaling-url-needed')).toBe(2);
  harness.timers.advance(1);
  expect(count(harness, 'signaling-url-needed')).toBe(3);
  expect(harness.sockets).toHaveLength(1);
  expect(harness.tracks[0].stop).not.toHaveBeenCalled();
});

test('a refresh cannot upgrade a view-only session to control', async () => {
  const harness = createHarness();
  await startSharing(harness, makeConnection({ controlAllowed: false }));
  harness.sockets[0].drop();
  harness.timers.advance(1000);
  harness.win.updateFieldConnection(makeConnection({ controlAllowed: true }));
  harness.sockets[1].onopen?.();
  await harness.offer('offer-1');
  const channel: { label: string; ordered: boolean; onmessage?: unknown } = { label: 'control', ordered: true };
  harness.peers[0].ondatachannel?.({ channel });
  expect(channel.onmessage).toBeUndefined();
});

test('capture, peer and socket stop when the session is no longer active', async () => {
  const harness = createHarness();
  await startSharing(harness);
  await harness.offer('offer-1');
  harness.win.stopFieldScreenPicker();
  expect(harness.tracks[0].stop).toHaveBeenCalled();
  expect(harness.peers[0].isClosed).toBe(true);
  expect(harness.sockets[0].close).toHaveBeenCalled();
  // Nothing reopens afterwards.
  harness.timers.advance(60000);
  expect(harness.sockets).toHaveLength(1);
  expect(count(harness, 'signaling-url-needed')).toBe(0);
});
