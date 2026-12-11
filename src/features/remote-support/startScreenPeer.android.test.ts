import type { RemoteMediaConnection } from '../../services/getRemoteMediaConnection';
import signalPayloadCodec from './signalPayloadCodec';
import startScreenPeer, { type ScreenPeerCallbacks } from './startScreenPeer.android';

type Listener = (event: unknown) => void;

const mockPeers: MockPeer[] = [];

class MockPeer {
  connectionState = 'new';
  remoteDescription: unknown;
  localDescription = { toJSON: () => ({ type: 'answer', sdp: 'answer' }) };
  close = jest.fn();
  listeners: Record<string, Listener[]> = {};
  video = { receiver: { track: { kind: 'video' } }, sender: { replaceTrack: jest.fn() }, direction: 'recvonly' };
  constructor() {
    mockPeers.push(this);
  }
  addEventListener(name: string, listener: Listener) {
    (this.listeners[name] ??= []).push(listener);
  }
  emit(name: string, event: unknown = {}) {
    this.listeners[name]?.forEach(listener => listener(event));
  }
  setState(state: string) {
    this.connectionState = state;
    this.emit('connectionstatechange');
  }
  getTransceivers() {
    return [this.video];
  }
  getSenders() {
    return [];
  }
  async setRemoteDescription(description: unknown) {
    this.remoteDescription = description;
  }
  async createAnswer() {
    return { type: 'answer', sdp: 'answer' };
  }
  async setLocalDescription() {}
  async addIceCandidate() {}
}

jest.mock('react-native-webrtc', () => ({
  RTCPeerConnection: function MockConnection() {
    return new MockPeer();
  },
  RTCIceCandidate: function MockCandidate(init: unknown) {
    return init;
  },
  RTCSessionDescription: function MockDescription(init: unknown) {
    return init;
  },
}));

const mockSockets: MockSocket[] = [];

class MockSocket {
  static OPEN = 1;
  readyState = 0;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  close = jest.fn();
  constructor(readonly url: string) {
    mockSockets.push(this);
  }
  send(data: string) {
    this.sent.push(data);
  }
  open() {
    this.readyState = MockSocket.OPEN;
    this.onopen?.();
  }
}

const connection: RemoteMediaConnection = {
  sessionId: '3f9c2d1e-8a47-4b6e-9d1f-0c5a7e2b4d11',
  role: 'MASTER',
  region: 'ap-southeast-2',
  viewerClientId: 'viewer',
  signalingUrl: 'wss://v-1.kinesisvideo.ap-southeast-2.amazonaws.com/?first=1',
  iceServers: [{ urls: ['stun:one.example'] }],
  expiresAt: new Date(Date.now() + 3600000).toISOString(),
  controlAllowed: false,
};

const flush = async () => {
  for (let index = 0; index < 20; index++) await Promise.resolve();
};

const frame = (type: string, sdp: string, sender = 'viewer') => JSON.stringify({
  messageType: type,
  senderClientId: sender,
  messagePayload: signalPayloadCodec.encode({ type: 'offer', sdp }),
});

const setup = (withRefresh: boolean) => {
  const track = {
    readyState: 'live', muted: false, enabled: true, stop: jest.fn(), addEventListener: jest.fn(),
  };
  const capture = {
    getVideoTracks: () => [track], getAudioTracks: () => [], getTracks: () => [track],
  };
  const refreshConnection = jest.fn(async (): Promise<RemoteMediaConnection | null> => ({
    ...connection, signalingUrl: 'wss://v-1.kinesisvideo.ap-southeast-2.amazonaws.com/?second=1',
  }));
  const callbacks: ScreenPeerCallbacks = {
    onSignal: jest.fn(), onStatus: jest.fn(), onControlMessage: jest.fn(), onStop: jest.fn(),
    ...(withRefresh ? { refreshConnection } : {}),
  };
  const stop = startScreenPeer(connection, capture as unknown as Parameters<typeof startScreenPeer>[1], callbacks);
  const socket = mockSockets[mockSockets.length - 1] as MockSocket;
  socket.open();
  const deliver = async (data: string) => {
    socket.onmessage?.({ data });
    await flush();
  };
  return { track, callbacks, refreshConnection, stop, socket, deliver };
};

describe('Android screen peer reconnect', () => {
  const originalWebSocket = globalThis.WebSocket;
  beforeEach(() => {
    mockPeers.length = 0;
    mockSockets.length = 0;
    (globalThis as unknown as { WebSocket: unknown }).WebSocket = MockSocket;
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
    globalThis.WebSocket = originalWebSocket;
  });

  it('answers a different offer with a new peer and keeps the capture', async () => {
    const { track, callbacks, socket, deliver } = setup(true);
    await deliver(frame('SDP_OFFER', 'offer-1'));
    await deliver(frame('SDP_OFFER', 'offer-2'));
    expect(mockPeers).toHaveLength(2);
    expect(mockPeers[0]?.close).toHaveBeenCalled();
    expect(mockPeers[1]?.video.sender.replaceTrack).toHaveBeenCalledWith(track);
    expect(socket.sent.filter(item => item.includes('SDP_ANSWER'))).toHaveLength(2);
    expect(track.stop).not.toHaveBeenCalled();
    expect(callbacks.onStop).not.toHaveBeenCalled();
    expect(callbacks.onSignal).toHaveBeenCalledWith('offer_new');
  });

  it('does not start another peer for a repeated offer', async () => {
    const { callbacks, deliver } = setup(true);
    await deliver(frame('SDP_OFFER', 'offer-1'));
    mockPeers[0]?.setState('connected');
    await deliver(frame('SDP_OFFER', 'offer-1'));
    expect(mockPeers).toHaveLength(1);
    expect(callbacks.onSignal).toHaveBeenCalledWith('offer_duplicate');
  });

  it('never answers an offer from another client', async () => {
    const { deliver } = setup(true);
    await deliver(frame('SDP_OFFER', 'offer-1', 'someone-else'));
    expect(mockPeers).toHaveLength(0);
  });

  it('keeps the session when the peer fails and answers the next offer', async () => {
    const { track, callbacks, deliver } = setup(true);
    await deliver(frame('SDP_OFFER', 'offer-1'));
    mockPeers[0]?.setState('failed');
    expect(mockPeers[0]?.close).toHaveBeenCalled();
    expect(callbacks.onStop).not.toHaveBeenCalled();
    expect(track.stop).not.toHaveBeenCalled();
    await deliver(frame('SDP_OFFER', 'offer-2'));
    expect(mockPeers).toHaveLength(2);
  });

  it('closes a peer that stays disconnected for 5 s without ending the share', async () => {
    const { callbacks, track, deliver } = setup(true);
    await deliver(frame('SDP_OFFER', 'offer-1'));
    mockPeers[0]?.setState('disconnected');
    jest.advanceTimersByTime(5000);
    expect(mockPeers[0]?.close).toHaveBeenCalled();
    expect(callbacks.onStop).not.toHaveBeenCalled();
    expect(track.stop).not.toHaveBeenCalled();
  });

  it('reopens the socket with a fresh connection after it closes', async () => {
    const { callbacks, refreshConnection, track, socket } = setup(true);
    socket.onclose?.();
    expect(callbacks.onSignal).toHaveBeenCalledWith('signaling_retry_1');
    jest.advanceTimersByTime(1000);
    await flush();
    expect(refreshConnection).toHaveBeenCalledTimes(1);
    expect(mockSockets).toHaveLength(2);
    expect(mockSockets[1]?.url).toContain('second=1');
    mockSockets[1]?.open();
    expect(callbacks.onSignal).toHaveBeenCalledWith('signaling_reopened_1');
    expect(callbacks.onStop).not.toHaveBeenCalled();
    expect(track.stop).not.toHaveBeenCalled();
  });

  it('backs off and asks again when the refresh fails', async () => {
    const { refreshConnection, socket } = setup(true);
    refreshConnection.mockResolvedValueOnce(null);
    socket.onclose?.();
    jest.advanceTimersByTime(1000);
    await flush();
    expect(mockSockets).toHaveLength(1);
    jest.advanceTimersByTime(2000);
    await flush();
    expect(refreshConnection).toHaveBeenCalledTimes(2);
    expect(mockSockets).toHaveLength(2);
  });

  it('reopens on GO_AWAY and ends only when told to stop', async () => {
    const { callbacks, track, stop, deliver } = setup(true);
    await deliver(JSON.stringify({ messageType: 'GO_AWAY' }));
    expect(callbacks.onSignal).toHaveBeenCalledWith('signaling_go_away');
    expect(callbacks.onStop).not.toHaveBeenCalled();
    stop();
    expect(track.stop).toHaveBeenCalled();
  });

  it('never widens control consent on refresh', async () => {
    const { refreshConnection, socket } = setup(true);
    refreshConnection.mockResolvedValueOnce({ ...connection, controlAllowed: true });
    socket.onclose?.();
    jest.advanceTimersByTime(1000);
    await flush();
    mockSockets[1]?.open();
    await flush();
    const offer = frame('SDP_OFFER', 'offer-1');
    mockSockets[1]?.onmessage?.({ data: offer });
    await flush();
    const channel = { label: 'control', ordered: true, readyState: 'open', addEventListener: jest.fn() };
    mockPeers[0]?.emit('datachannel', { channel });
    expect(channel.addEventListener).not.toHaveBeenCalled();
  });

  it('still ends the share on a closed socket when the app cannot refresh', () => {
    const { callbacks, track, socket } = setup(false);
    socket.onclose?.();
    expect(callbacks.onStop).toHaveBeenCalledWith('Signaling closed.');
    expect(track.stop).toHaveBeenCalled();
  });
});
