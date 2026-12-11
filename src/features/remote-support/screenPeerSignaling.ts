// Page script: offer handling. Every new offer from the designated viewer gets
// a new peer that reuses the session's capture. The Portal repeats one offer
// every 3 s, so a repeated SDP is ignored. Other client ids are never answered.
const screenPeerSignaling = `
let peer;
let answeredOffer;
// SDP of the offer being answered or already answered; a repeat of it is ignored.
let lastOfferSdp;
const outboundIce = [];
const readSignal = data => {
  if (typeof data !== 'string' || data.length > 100000) return;
  try {
    const frame = JSON.parse(data);
    if (frame && typeof frame.messageType === 'string') return frame;
  } catch {
    // A malformed envelope cannot participate in negotiation.
  }
  reportPickerEvent('signaling_frame_ignored');
};
const readOffer = payload => {
  try {
    const offer = decode(payload);
    if (offer?.type === 'offer' && typeof offer.sdp === 'string') return offer;
  } catch {
    // Keep waiting for the next offer from the authorized viewer.
  }
  reportPickerEvent('signaling_frame_ignored');
};
const dropPeer = () => {
  const closing = peer;
  if (!closing) return;
  peer = answeredOffer = controlChannel = undefined;
  closing.onconnectionstatechange = closing.onicecandidate = closing.ondatachannel = closing.ontrack = null;
  closing.close();
  supportAudio.srcObject = null;
  pendingIce.length = outboundIce.length = 0;
  reportPickerEvent('control-release');
  reportPickerEvent('peer_closed');
};
const answerOffer = async (offer, currentPeer) => {
  await currentPeer.setRemoteDescription(offer);
  const video = currentPeer.getTransceivers().find(item => item.receiver.track.kind === 'video');
  if (!video) throw new Error();
  await video.sender.replaceTrack(track);
  video.direction = 'sendonly';
  const audio = currentPeer.getTransceivers().find(item => item.receiver.track.kind === 'audio');
  if (audio) {
    const microphoneTrack = stream.getAudioTracks()[0];
    if (microphoneTrack) await audio.sender.replaceTrack(microphoneTrack);
    // Desktop sharing keeps a send slot so the panel's Mic button needs no renegotiation.
    audio.direction = microphoneTrack || config.desktop ? 'sendrecv' : 'recvonly';
  }
  for (const candidate of pendingIce.splice(0)) await addIce(candidate);
  await currentPeer.setLocalDescription(await currentPeer.createAnswer());
  if (peer !== currentPeer) return;
  send('SDP_ANSWER', currentPeer.localDescription.toJSON());
  answeredOffer = offer.sdp;
  for (const candidate of outboundIce.splice(0)) send('ICE_CANDIDATE', candidate);
};
const startPeer = async offer => {
  dropPeer();
  const currentPeer = new RTCPeerConnection({ iceServers: config.iceServers });
  peer = currentPeer;
  reportPickerEvent('peer_created');
  watchPeer(currentPeer);
  attachControl(currentPeer);
  await answerOffer(offer, currentPeer);
};
const handleOffer = async frame => {
  const offer = readOffer(frame.messagePayload);
  if (!offer) return;
  if (!track || track.readyState !== 'live') {
    reportPickerEvent('offer_ignored_no_capture');
    return;
  }
  if (offer.sdp === lastOfferSdp) {
    reportPickerEvent('offer_duplicate');
    return;
  }
  lastOfferSdp = offer.sdp;
  reportPickerEvent('offer_new');
  reportPickerEvent('sdp_offer_received');
  await startPeer(offer);
};
const handleFrame = async data => {
  const frame = readSignal(data);
  if (!frame || isEnded) return;
  if (frame.messageType === 'GO_AWAY') {
    reportPickerEvent('signaling_go_away');
    closeSocket();
    scheduleReopen();
    return;
  }
  if (frame.senderClientId !== config.viewerClientId || typeof frame.messagePayload !== 'string') return;
  if (frame.messageType === 'SDP_OFFER') await handleOffer(frame);
  else if (frame.messageType === 'ICE_CANDIDATE') await receiveIce(frame.messagePayload);
};
let messages = Promise.resolve();
const receiveFrame = data => {
  messages = messages.then(() => handleFrame(data)).catch(() => {
    if (isEnded) return;
    // A failed negotiation must not block the repeat of the same offer in 3 s.
    lastOfferSdp = undefined;
    dropPeer();
    reportPickerEvent('negotiation_failed');
    status.textContent = 'Reconnecting…';
  });
};
`;

export default screenPeerSignaling;
