import {
  RTCIceCandidate,
  RTCPeerConnection,
  RTCSessionDescription,
  type MediaStream,
} from 'react-native-webrtc';
import type { RemoteMediaConnection } from '../../services/getRemoteMediaConnection';
import signalingMessages, { type SignalingCandidate, type SignalingOffer } from './signalingMessages';
import startScreenVideo from './startScreenVideo.android';

export interface ScreenPeerCallbacks {
  onSignal: (event: string) => void;
  onStatus: (status: string) => void;
  onControlMessage: (message: string) => void;
  onStop: (message: string) => void;
  // A fresh signed signaling URL for the running session, or null when the
  // request failed (offline, 503, ...). Without it a closed socket ends the share.
  refreshConnection?: () => Promise<RemoteMediaConnection | null>;
}

const MAX_QUEUED_ICE = 128;
const MAX_CONTROL_MESSAGE = 8192;
const DISCONNECT_GRACE_MS = 5000;
// Gathering starts when the peer is created, not at setLocalDescription, so it
// overlaps with processing the viewer's offer and a Reconnect connects sooner.
const ICE_CANDIDATE_POOL_SIZE = 2;
const REOPEN_DELAYS_MS = [1000, 2000, 4000, 8000, 16000, 30000];
const RECONNECTING = 'Reconnecting…';

/**
 * Android counterpart of the Windows WebView peer (screenPeerPage.ts and its
 * signaling, socket, peer-event, ICE, and control fragments). Those run as
 * page script inside the WebView, so this module mirrors the same rules with
 * react-native-webrtc:
 * - The screen capture belongs to the session. It is stopped only by the
 *   returned function, `onStop`, or Android ending the projection.
 * - Every different SDP_OFFER from the designated viewer closes the old peer
 *   and creates a new one that reuses the capture track and microphone. A
 *   repeated offer (same SDP) is not answered again with a new peer.
 * - A peer that fails is closed at once, and a disconnected one after 5 s. The
 *   share waits for the next offer instead of ending.
 * - The signaling socket is reopened with a fresh signed URL (back-off 1, 2, 4,
 *   8, 16, 30 s) when it closes or on GO_AWAY. A refresh can narrow control
 *   consent but never widen it.
 */
const startScreenPeer = (
  connection: RemoteMediaConnection,
  capture: MediaStream,
  callbacks: ScreenPeerCallbacks,
) => {
  const track = capture.getVideoTracks()[0];
  let config = connection;
  let peer: RTCPeerConnection | undefined;
  let socket: WebSocket | undefined;
  // SDP of the offer being answered or already answered; a repeat of it never starts a new peer.
  let lastOfferSdp: string | undefined;
  let answeredOffer: string | undefined;
  let controlChannel: unknown;
  let reopenAttempt = 0;
  let reopenTimer: ReturnType<typeof setTimeout> | undefined;
  let isStopped = false;
  const pendingIce: SignalingCandidate[] = [];
  const outboundIce: ReturnType<RTCIceCandidate['toJSON']>[] = [];

  const dropPeer = () => {
    const closing = peer;
    if (!closing) return;
    peer = answeredOffer = controlChannel = undefined;
    pendingIce.length = outboundIce.length = 0;
    callbacks.onControlMessage('control-release');
    closing.close();
    callbacks.onSignal('peer_closed');
  };
  const shutdown = () => {
    if (isStopped) return;
    isStopped = true;
    clearTimeout(reopenTimer);
    controlChannel = undefined;
    callbacks.onControlMessage('control-release');
    peer?.close();
    peer = undefined;
    const closing = socket;
    socket = undefined;
    closing?.close();
    capture.getTracks().forEach(item => item.stop());
  };
  const fail = (message: string) => {
    if (isStopped) return;
    shutdown();
    callbacks.onStop(message);
  };
  const send = (action: 'SDP_ANSWER' | 'ICE_CANDIDATE', payload: unknown) => {
    if (isStopped || !socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(signalingMessages.createMessage(action, config.viewerClientId, payload));
    if (action === 'SDP_ANSWER') callbacks.onSignal('sdp_answer_sent');
  };
  const addIce = async (current: RTCPeerConnection, candidate: SignalingCandidate) => {
    try {
      await current.addIceCandidate(new RTCIceCandidate({
        candidate: candidate.candidate,
        sdpMid: candidate.sdpMid ?? null,
        sdpMLineIndex: candidate.sdpMLineIndex ?? null,
      }));
    } catch {
      callbacks.onSignal('ice_candidate_rejected');
    }
  };

  const answer = async (current: RTCPeerConnection, offer: SignalingOffer) => {
    callbacks.onSignal('sdp_offer_received');
    await current.setRemoteDescription(new RTCSessionDescription(offer));
    const transceivers = current.getTransceivers();
    const video = transceivers.find(item => item.receiver.track?.kind === 'video');
    if (!video || !track) throw new Error('The viewer did not offer a video track.');
    const audio = transceivers.find(item => item.receiver.track?.kind === 'audio');
    // Independent steps run together: each one waits on the native thread.
    await Promise.all([
      (async () => {
        await video.sender.replaceTrack(track);
        video.direction = 'sendonly';
      })(),
      (async () => {
        if (!audio) return;
        const microphone = capture.getAudioTracks()[0];
        if (microphone) await audio.sender.replaceTrack(microphone);
        // Support audio from the viewer plays through the tablet speaker.
        audio.direction = microphone ? 'sendrecv' : 'recvonly';
      })(),
      ...pendingIce.splice(0).map(candidate => addIce(current, candidate)),
    ]);
    await current.setLocalDescription(await current.createAnswer());
    // A newer offer replaced this peer while it was negotiating.
    if (peer !== current) return;
    send('SDP_ANSWER', current.localDescription?.toJSON());
    answeredOffer = offer.sdp;
    for (const candidate of outboundIce.splice(0)) send('ICE_CANDIDATE', candidate);
  };

  const watchPeer = (current: RTCPeerConnection) => {
    let graceTimer: ReturnType<typeof setTimeout> | undefined;
    current.addEventListener('icecandidate', event => {
      if (!event.candidate || peer !== current) return;
      const candidate = event.candidate.toJSON();
      if (answeredOffer) send('ICE_CANDIDATE', candidate);
      else if (outboundIce.length < MAX_QUEUED_ICE) outboundIce.push(candidate);
    });
    current.addEventListener('connectionstatechange', () => {
      if (isStopped || peer !== current) return;
      clearTimeout(graceTimer);
      const state = current.connectionState;
      callbacks.onSignal(`peer_${state}`);
      if (state === 'connected') {
        if (track) startScreenVideo(current, track);
        callbacks.onStatus('Sharing screen.');
      } else if (state === 'disconnected') {
        callbacks.onControlMessage('control-release');
        if (track) track.enabled = false;
        callbacks.onStatus(RECONNECTING);
        graceTimer = setTimeout(() => {
          if (!isStopped && peer === current) dropPeer();
        }, DISCONNECT_GRACE_MS);
      } else if (state === 'failed') {
        // The capture stays; the next offer from the viewer gets a new peer.
        dropPeer();
        callbacks.onStatus(RECONNECTING);
      }
    });
    current.addEventListener('datachannel', event => {
      const channel = event.channel;
      if (peer !== current || !config.controlAllowed || channel.label !== 'control' || !channel.ordered ||
          controlChannel) return;
      controlChannel = channel;
      channel.addEventListener('message', message => {
        if (isStopped || peer !== current || current.connectionState !== 'connected' ||
            track?.readyState !== 'live' || track.muted || channel.readyState !== 'open' ||
            typeof message.data !== 'string' || message.data.length > MAX_CONTROL_MESSAGE) return;
        // useDesktopControl validates the JSON against remoteInputSchema.
        callbacks.onControlMessage(`control:${message.data}`);
      });
      const release = () => {
        if (controlChannel !== channel) return;
        controlChannel = undefined;
        callbacks.onControlMessage('control-release');
      };
      channel.addEventListener('close', release);
      channel.addEventListener('error', release);
    });
  };
  const startPeer = async (offer: SignalingOffer) => {
    dropPeer();
    // react-native-webrtc rewrites the server objects it receives, so pass copies.
    const current = new RTCPeerConnection({
      iceServers: config.iceServers.map(server => ({ ...server, urls: [...server.urls] })),
      iceCandidatePoolSize: ICE_CANDIDATE_POOL_SIZE,
    });
    peer = current;
    callbacks.onSignal('peer_created');
    watchPeer(current);
    await answer(current, offer);
  };

  const handleOffer = async (offer: SignalingOffer) => {
    if (!track || track.readyState !== 'live') {
      callbacks.onSignal('offer_ignored_no_capture');
      return;
    }
    if (offer.sdp === lastOfferSdp) {
      callbacks.onSignal('offer_duplicate');
      // The first answer may have been lost: repeat it until the peer is connected.
      if (offer.sdp === answeredOffer && peer?.localDescription && peer.connectionState !== 'connected') {
        send('SDP_ANSWER', peer.localDescription.toJSON());
      }
      return;
    }
    lastOfferSdp = offer.sdp;
    callbacks.onSignal('offer_new');
    await startPeer(offer);
  };
  const handleFrame = async (data: unknown) => {
    const frame = signalingMessages.readFrame(data);
    if (!frame) {
      callbacks.onSignal('signaling_frame_ignored');
      return;
    }
    if (frame.messageType === 'GO_AWAY') {
      callbacks.onSignal('signaling_go_away');
      closeSocket();
      scheduleReopen();
      return;
    }
    const payload = frame.messagePayload;
    if (frame.senderClientId !== config.viewerClientId || payload === undefined) return;
    if (frame.messageType === 'SDP_OFFER') {
      const offer = signalingMessages.readOffer(payload);
      if (offer) await handleOffer(offer);
      else callbacks.onSignal('signaling_frame_ignored');
    } else if (frame.messageType === 'ICE_CANDIDATE') {
      const candidate = signalingMessages.readCandidate(payload);
      if (!candidate) callbacks.onSignal('ice_candidate_rejected');
      // The viewer sends dozens of candidates at once. Waiting for each one (about
      // 10 ms apiece) delays the later, often decisive, ones; the native calls
      // stay in order and addIce reports its own failures.
      else if (peer?.remoteDescription) addIce(peer, candidate).catch(() => undefined);
      else if (pendingIce.length < MAX_QUEUED_ICE) pendingIce.push(candidate);
    }
  };

  let messages = Promise.resolve();
  const receiveFrame = (data: unknown) => {
    messages = messages.then(() => (isStopped ? undefined : handleFrame(data))).catch(() => {
      if (isStopped) return;
      if (answeredOffer) {
        callbacks.onSignal('signaling_frame_ignored');
        return;
      }
      // A failed negotiation must not block the viewer's next offer, even the same one.
      lastOfferSdp = undefined;
      dropPeer();
      callbacks.onSignal('negotiation_failed');
      callbacks.onStatus(RECONNECTING);
    });
  };

  function closeSocket() {
    const closing = socket;
    socket = undefined;
    closing?.close();
  }
  function scheduleReopen() {
    clearTimeout(reopenTimer);
    if (isStopped) return;
    if (!callbacks.refreshConnection) {
      fail('Signaling closed.');
      return;
    }
    const delay = REOPEN_DELAYS_MS[Math.min(reopenAttempt, REOPEN_DELAYS_MS.length - 1)] ?? 30000;
    reopenAttempt++;
    if (!peer) callbacks.onStatus(RECONNECTING);
    callbacks.onSignal(`signaling_retry_${reopenAttempt}`);
    reopenTimer = setTimeout(refresh, delay);
  }
  async function refresh() {
    if (isStopped) return;
    const next = await callbacks.refreshConnection?.().catch(() => null) ?? null;
    if (isStopped) return;
    if (!next) {
      scheduleReopen();
      return;
    }
    // Credentials may refresh the URL and ICE servers, but never widen consent.
    config = { ...next, controlAllowed: config.controlAllowed && next.controlAllowed };
    openSocket();
  }
  function openSocket() {
    clearTimeout(reopenTimer);
    if (isStopped || socket) return;
    if (Date.parse(config.expiresAt) <= Date.now()) {
      scheduleReopen();
      return;
    }
    const current = new WebSocket(config.signalingUrl);
    socket = current;
    current.onopen = () => {
      if (socket !== current) return;
      if (reopenAttempt > 0) callbacks.onSignal(`signaling_reopened_${reopenAttempt}`);
      reopenAttempt = 0;
      if (!peer) callbacks.onStatus('Waiting for the Portal viewer.');
      callbacks.onSignal('signaling_open');
    };
    current.onclose = () => {
      if (socket !== current) return;
      socket = undefined;
      callbacks.onSignal('signaling_closed');
      scheduleReopen();
    };
    current.onmessage = event => receiveFrame(event.data);
  }

  track?.addEventListener('ended', () => {
    callbacks.onSignal('capture_ended');
    fail('Android ended screen capture. Share the screen again to continue.');
  });
  openSocket();
  return shutdown;
};

export default startScreenPeer;
