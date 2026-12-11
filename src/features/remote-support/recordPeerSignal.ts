import recordSessionDiagnostic from '../connection/sessionDiagnostics';

// Fixed labels only: never log tokens, signed URLs or ICE credentials.
const SIGNAL_EVENTS = new Set([
  'signaling_open', 'sdp_offer_received', 'sdp_answer_sent', 'signaling_closed', 'signaling_go_away',
  'negotiation_failed', 'ice_candidate_rejected', 'signaling_frame_ignored',
  'peer_connecting', 'peer_connected', 'peer_disconnected', 'peer_failed', 'peer_created', 'peer_closed',
  'offer_new', 'offer_duplicate', 'offer_ignored_no_capture',
  'picker_shown', 'capture_reused', 'capture_replaced',
  'capture_ended', 'capture_muted', 'capture_unmuted',
]);
// Carry the attempt number: signaling_retry_3, signaling_reopened_3.
const ATTEMPT_EVENT = /^signaling_(retry|reopened)_\d{1,3}$/;

const recordPeerSignal = (event: string) => {
  if (SIGNAL_EVENTS.has(event) || ATTEMPT_EVENT.test(event)) recordSessionDiagnostic('remote:signaling', event);
};

export default recordPeerSignal;
