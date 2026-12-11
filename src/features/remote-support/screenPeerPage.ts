import screenPeerStyles from './screenPeerStyles';
import screenPeerIce from './screenPeerIce';
import screenPeerSignaling from './screenPeerSignaling';
import screenPeerPeerEvents from './screenPeerPeerEvents';
import screenPeerSocket from './screenPeerSocket';
import screenPeerCapture from './screenPeerCapture';
import screenPeerControl from './screenPeerControl';
import screenPeerDesktop from './screenPeerDesktop';

// One page serves one remote session. Capture, the signaling socket and each
// peer have separate lifetimes (see the modules); only endSession stops them all.
export const createScreenPeerPage = (bridge: string) => `<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src wss://*.kinesisvideo.ap-southeast-2.amazonaws.com">
${screenPeerStyles}
</head><body><button id="share" disabled>Choose screen to share</button>
<label><input id="microphone" type="checkbox">Share microphone audio</label>
<audio id="support-audio" autoplay controls></audio>
<button id="retry" hidden>Reconnect screen sharing</button>
<p id="status" role="status">Share a window for viewing only, or an entire screen for remote control when approved.</p>
<script>
${bridge}
let config;
let stream;
let track;
let surface;
let isEnded = false;
let sessionRun = 0;
const share = document.getElementById('share');
const status = document.getElementById('status');
const supportAudio = document.getElementById('support-audio');
const retry = document.getElementById('retry');
const microphone = document.getElementById('microphone');
const encode = value => btoa(Array.from(new TextEncoder().encode(JSON.stringify(value)),
  byte => String.fromCharCode(byte)).join(''));
const decode = value => JSON.parse(new TextDecoder().decode(
  Uint8Array.from(atob(value), byte => byte.charCodeAt(0))));
${screenPeerDesktop}
${screenPeerIce}
${screenPeerControl}
${screenPeerCapture}
${screenPeerSignaling}
${screenPeerPeerEvents}
${screenPeerSocket}
// The session is over (or sharing cannot continue): stop everything.
const endSession = message => {
  isEnded = true;
  sessionRun++;
  clearTimeout(reopenTimer);
  clearTimeout(refreshTimer);
  dropPeer();
  closeSocket();
  forgetCapture();
  lastOfferSdp = undefined;
  reportPickerEvent('control-release');
  if (message) {
    status.textContent = message;
    retry.hidden = false;
  }
};
window.addEventListener('pagehide', () => endSession());
window.stopFieldScreenPicker = () => endSession();
window.enableFieldScreenPicker = credentials => {
  config = credentials;
  isEnded = false;
  share.disabled = false;
  reportPickerEvent('screen-picker-ready');
  if (config.desktop) share.onclick();
};
retry.onclick = () => reportPickerEvent('reconnect-screen-peer');
share.onclick = async () => {
  if (!window.isSecureContext || !navigator.mediaDevices?.getDisplayMedia) {
    status.textContent = 'The Windows WebView runtime does not expose a screen picker.';
    return;
  }
  share.disabled = true;
  retry.hidden = true;
  if (!(await ensureCapture())) {
    if (!isEnded) share.disabled = false;
    return;
  }
  openSocket();
};
reportPickerEvent('screen-picker-page-loaded');
</script></body></html>`;

const screenPeerPage = createScreenPeerPage(
  'const reportPickerEvent = message => window.chrome.webview.postMessage(message);',
);

export default screenPeerPage;
