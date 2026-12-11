import { createScreenPeerPage } from './screenPeerPage';

// Test helper: runs the real page script against fake browser objects so that
// capture, signaling socket and peers can be driven without a WebView.
export const VIEWER = 'viewer-1';

export const encodePayload = (value: unknown) => btoa(JSON.stringify(value));

export const makeConnection = (overrides: Record<string, unknown> = {}) => ({
  sessionId: '11111111-1111-4111-8111-111111111111',
  role: 'MASTER',
  region: 'ap-southeast-2',
  viewerClientId: VIEWER,
  signalingUrl: 'wss://v-1.kinesisvideo.ap-southeast-2.amazonaws.com/?first=1',
  iceServers: [{ urls: ['stun:stun.example.test'] }],
  expiresAt: new Date(Date.now() + 3600000).toISOString(),
  controlAllowed: false,
  ...overrides,
});

export class FakeTrack {
  readyState = 'live';
  enabled = true;
  muted = false;
  onended: (() => void) | null = null;
  stop = jest.fn(() => { this.readyState = 'ended'; });
  getSettings = () => ({ displaySurface: 'monitor' });
}

class FakeStream {
  constructor(readonly track: FakeTrack) {}
  getTracks = () => [this.track];
  getVideoTracks = () => [this.track];
  getAudioTracks = () => [];
  addTrack = jest.fn();
}

export class FakeSocket {
  static OPEN = 1;
  readyState = 1;
  sent: { action: string; recipientClientId: string }[] = [];
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  constructor(readonly url: string) {}
  send = (data: string) => { this.sent.push(JSON.parse(data)); };
  close = jest.fn(() => { this.readyState = 3; });
  receive = (frame: object) => this.onmessage?.({ data: JSON.stringify(frame) });
  // The server (or the network) closes the socket.
  drop = () => { this.readyState = 3; this.onclose?.(); };
}

export class FakePeer {
  connectionState = 'new';
  remoteDescription: unknown = null;
  localDescription: { toJSON: () => unknown } | null = null;
  isClosed = false;
  onconnectionstatechange: (() => void) | null = null;
  onicecandidate: unknown = null;
  ondatachannel: ((event: { channel: object }) => void) | null = null;
  ontrack: unknown = null;
  sender = { replaceTrack: jest.fn(async (_track: unknown) => undefined) };
  getTransceivers = () => [{ receiver: { track: { kind: 'video' } }, sender: this.sender, direction: 'recvonly' }];
  setRemoteDescription = async (offer: unknown) => { this.remoteDescription = offer; };
  createAnswer = async () => ({ type: 'answer', sdp: 'answer-sdp' });
  setLocalDescription = async (description: unknown) => { this.localDescription = { toJSON: () => description }; };
  addIceCandidate = async () => undefined;
  close = () => { this.isClosed = true; };
  setState = (state: string) => { this.connectionState = state; this.onconnectionstatechange?.(); };
}

const makeTimers = () => {
  let now = 0;
  let next = 1;
  let queue: { id: number; at: number; run: () => void }[] = [];
  return {
    setTimeout: (run: () => void, delay = 0) => { queue.push({ id: next, at: now + delay, run }); return next++; },
    clearTimeout: (id: number) => { queue = queue.filter(item => item.id !== id); },
    advance: (delay: number) => {
      now += delay;
      queue.filter(item => item.at <= now).sort((a, b) => a.at - b.at).forEach(item => {
        queue = queue.filter(other => other.id !== item.id);
        item.run();
      });
    },
  };
};

const makeDocument = () => {
  const elements: Record<string, Record<string, unknown>> = {
    share: { disabled: true, onclick: null },
    status: { textContent: '' },
    'support-audio': { srcObject: null, play: () => Promise.resolve() },
    retry: { hidden: true, onclick: null },
    microphone: { checked: false },
  };
  return { elements, getElementById: (id: string) => elements[id] };
};

const flush = () => new Promise<void>(resolve => setImmediate(resolve));

const createHarness = () => {
  const events: string[] = [];
  const sockets: FakeSocket[] = [];
  const peers: FakePeer[] = [];
  const tracks: FakeTrack[] = [];
  const timers = makeTimers();
  const doc = makeDocument();
  const win = {
    isSecureContext: true,
    addEventListener: jest.fn(),
    // Functions the page script installs on window.
    enableFieldScreenPicker: (_connection: object) => undefined,
    updateFieldConnection: (_connection: object | null) => undefined,
    stopFieldScreenPicker: () => undefined,
  };
  const getDisplayMedia = jest.fn(async () => {
    const track = new FakeTrack();
    tracks.push(track);
    return new FakeStream(track);
  });
  class HarnessSocket extends FakeSocket {
    constructor(url: string) { super(url); sockets.push(this); }
  }
  class HarnessPeer extends FakePeer {
    constructor() { super(); peers.push(this); }
  }
  const html = createScreenPeerPage('const reportPickerEvent = message => events.push(message);');
  const script = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  // The page is a script string shipped to a WebView: running it here tests the real code.
  // eslint-disable-next-line no-new-func
  new Function('window', 'document', 'navigator', 'WebSocket', 'RTCPeerConnection', 'MediaStream',
    'setTimeout', 'clearTimeout', 'events', 'atob', 'btoa', script)(
    win, doc, { mediaDevices: { getDisplayMedia } }, HarnessSocket, HarnessPeer, FakeStream,
    timers.setTimeout, timers.clearTimeout, events, atob, btoa);
  const click = async () => {
    (doc.elements.share.onclick as () => Promise<void>)();
    await flush();
  };
  const offer = async (sdp: string, sender = VIEWER) => {
    sockets[sockets.length - 1].receive({
      messageType: 'SDP_OFFER', senderClientId: sender, messagePayload: encodePayload({ type: 'offer', sdp }),
    });
    await flush();
  };
  const enable = (connection = makeConnection()) => win.enableFieldScreenPicker(connection);
  const answers = () => sockets.flatMap(socket => socket.sent).filter(message => message.action === 'SDP_ANSWER');
  return { events, sockets, peers, tracks, timers, win, doc, getDisplayMedia, click, offer, enable, answers, flush };
};

export default createHarness;
