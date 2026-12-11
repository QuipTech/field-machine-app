// Page script: screen capture belongs to the remote session, not to a peer.
// The picker runs once. A reconnect, a new offer or a dropped peer reuses the
// same track. Only a source that has really gone brings the share button back.
const screenPeerCapture = `
let hasPickedScreen = false;
const forgetCapture = () => {
  if (track) {
    track.onended = track.onmute = track.onunmute = null;
  }
  if (stream) stream.getTracks().forEach(item => item.stop());
  stopDesktopCapture();
  stream = track = surface = undefined;
};
const handleCaptureLost = () => {
  reportPickerEvent('capture_ended');
  dropPeer();
  forgetCapture();
  if (isEnded) return;
  if (config.desktop) {
    // The Desktop service always captures the primary display: continue without asking.
    ensureCapture().then(isReady => {
      if (!isReady) share.disabled = false;
    });
    return;
  }
  status.textContent = 'The shared screen is no longer available. Choose a screen to continue.';
  share.disabled = false;
};
const readMicrophone = async () => {
  if (!microphone.checked) return true;
  try {
    const audioCapture = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioCapture.getAudioTracks().forEach(audioTrack => stream.addTrack(audioTrack));
    return true;
  } catch {
    endSession('Windows could not access the microphone. Reconnect and leave microphone sharing off to share video only.');
    return false;
  }
};
const readCapture = async () => {
  if (config.desktop) return window.startFieldDesktopCapture();
  hasPickedScreen = true;
  reportPickerEvent('picker_shown');
  return navigator.mediaDevices.getDisplayMedia({
    video: { width: { max: 1920 }, height: { max: 1080 }, frameRate: { max: 15 } },
    audio: false
  });
};
// Resolves true when a live capture track is ready for peers to use.
const ensureCapture = async () => {
  if (track && track.readyState === 'live') {
    reportPickerEvent('capture_reused');
    return true;
  }
  if (stream) reportPickerEvent('capture_replaced');
  forgetCapture();
  const run = sessionRun;
  try {
    const capture = await readCapture();
    const videoTrack = capture.getVideoTracks()[0];
    const kind = config.desktop ? 'monitor' : videoTrack.getSettings().displaySurface;
    if (run !== sessionRun || isEnded) {
      capture.getTracks().forEach(item => item.stop());
      return false;
    }
    if (kind !== 'monitor' && kind !== 'window') {
      capture.getTracks().forEach(item => item.stop());
      status.textContent = 'Select a window or an entire screen to continue.';
      return false;
    }
    stream = capture;
    track = videoTrack;
    surface = kind;
    track.onended = handleCaptureLost;
    track.onmute = () => {
      reportPickerEvent('control-release');
      reportPickerEvent('capture_muted');
    };
    track.onunmute = () => reportPickerEvent('capture_unmuted');
    reportPickerEvent('screen-picker-selected-' + surface);
    return await readMicrophone();
  } catch {
    if (!isEnded) status.textContent = 'Windows could not share the screen. Check the screen picker and try again.';
    return false;
  }
};
`;

export default screenPeerCapture;
