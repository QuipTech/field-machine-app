// Page script: the signaling socket (MASTER) stays open while the session is
// active. When it closes, or on GO_AWAY, the page asks the app for a fresh
// signed URL and reopens it with back-off. Capture and peers are not touched.
const screenPeerSocket = `
const REOPEN_DELAYS = [1000, 2000, 4000, 8000, 16000, 30000];
const REFRESH_TIMEOUT = 15000;
let socket;
let reopenAttempt = 0;
let reopenTimer;
let refreshTimer;
const send = (action, payload) => {
  if (!socket || socket.readyState !== WebSocket.OPEN) return;
  socket.send(JSON.stringify({ action, recipientClientId: config.viewerClientId,
    messagePayload: encode(payload) }));
  if (action === 'SDP_ANSWER') reportPickerEvent('sdp_answer_sent');
};
const scheduleReopen = () => {
  clearTimeout(reopenTimer);
  clearTimeout(refreshTimer);
  if (isEnded) return;
  const delay = REOPEN_DELAYS[Math.min(reopenAttempt, REOPEN_DELAYS.length - 1)];
  reopenAttempt++;
  if (!peer) status.textContent = 'Reconnecting…';
  reportPickerEvent('signaling_retry_' + reopenAttempt);
  reopenTimer = setTimeout(requestFreshConnection, delay);
};
// The app holds the device token, so it fetches the URL and answers with
// window.updateFieldConnection. If it never answers, ask again after back-off.
const requestFreshConnection = () => {
  if (isEnded) return;
  reportPickerEvent('signaling-url-needed');
  refreshTimer = setTimeout(scheduleReopen, REFRESH_TIMEOUT);
};
const closeSocket = () => {
  const closing = socket;
  socket = undefined;
  if (closing) closing.close();
};
const openSocket = () => {
  clearTimeout(reopenTimer);
  clearTimeout(refreshTimer);
  if (isEnded || socket) return;
  if (Date.parse(config.expiresAt) <= Date.now()) {
    scheduleReopen();
    return;
  }
  const current = new WebSocket(config.signalingUrl);
  socket = current;
  current.onopen = () => {
    if (socket !== current) return;
    if (reopenAttempt > 0) reportPickerEvent('signaling_reopened_' + reopenAttempt);
    reopenAttempt = 0;
    if (!peer) status.textContent = 'Waiting for the Portal viewer.';
    reportPickerEvent('signaling_open');
  };
  current.onclose = () => {
    if (socket !== current) return;
    socket = undefined;
    reportPickerEvent('signaling_closed');
    scheduleReopen();
  };
  current.onmessage = event => receiveFrame(event.data);
};
// Credentials may refresh the URL and ICE servers, but never widen consent.
window.updateFieldConnection = connection => {
  clearTimeout(refreshTimer);
  if (isEnded) return;
  if (!connection) {
    scheduleReopen();
    return;
  }
  config = { ...config, signalingUrl: connection.signalingUrl, iceServers: connection.iceServers,
    expiresAt: connection.expiresAt, viewerClientId: connection.viewerClientId,
    controlAllowed: config.controlAllowed && connection.controlAllowed };
  openSocket();
};
`;

export default screenPeerSocket;
