// Page script: ICE candidates always belong to the current peer, which a new
// offer can replace.
const screenPeerIce = `
const pendingIce = [];
const reportIceRejected = () => reportPickerEvent('ice_candidate_rejected');
const addIce = async candidate => {
  try {
    await peer.addIceCandidate(candidate);
  } catch {
    reportIceRejected();
  }
};
const receiveIce = async payload => {
  try {
    const candidate = decode(payload);
    if (peer && peer.remoteDescription) await addIce(candidate);
    else if (pendingIce.length < 128) pendingIce.push(candidate);
  } catch {
    reportIceRejected();
  }
};
`;

export default screenPeerIce;
