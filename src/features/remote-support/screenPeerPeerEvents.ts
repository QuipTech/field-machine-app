// Page script: reactions to one peer's lifecycle. A dropped peer is closed and
// the session's capture is kept, so the next offer is answered without the operator.
const screenPeerPeerEvents = `
const DISCONNECT_GRACE = 5000;
const watchPeer = currentPeer => {
  let graceTimer;
  currentPeer.ontrack = event => {
    if (peer === currentPeer && event.track.kind === 'audio') {
      supportAudio.srcObject = new MediaStream([event.track]);
      supportAudio.play().catch(() => {});
    }
  };
  currentPeer.onicecandidate = event => {
    if (!event.candidate || peer !== currentPeer) return;
    const candidate = event.candidate.toJSON();
    if (answeredOffer) send('ICE_CANDIDATE', candidate);
    else if (outboundIce.length < 128) outboundIce.push(candidate);
  };
  currentPeer.onconnectionstatechange = () => {
    if (peer !== currentPeer) return;
    clearTimeout(graceTimer);
    const state = currentPeer.connectionState;
    reportPickerEvent('peer_' + state);
    if (state === 'connected') {
      if (track) track.enabled = true;
      status.textContent = surface === 'window' ? 'Sharing one window · View only' : 'Sharing screen.';
    }
    if (state === 'disconnected') {
      reportPickerEvent('control-release');
      if (track) track.enabled = false;
      status.textContent = 'Reconnecting…';
      graceTimer = setTimeout(() => {
        if (peer === currentPeer) dropPeer();
      }, DISCONNECT_GRACE);
    }
    if (state === 'failed') {
      dropPeer();
      status.textContent = 'Reconnecting…';
    }
  };
};
`;

export default screenPeerPeerEvents;
