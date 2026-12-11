# Remote session reconnect: manual test plan (Windows tablet)

Goal: while a remote session is `active` and consent is valid, a Portal
**Reconnect** resumes the picture with no click and no screen picker on the
tablet.

## How it works

- Screen capture belongs to the session. The operator picks the screen once.
  The track is kept when the peer, the signaling socket or the tablet's
  connection to FIELD drops. It stops only when the session ends.
- The signaling socket (MASTER) stays open. If it closes, or on `GO_AWAY`, the
  app calls `POST /mc/device/remote-sessions/{id}/connection` for a fresh URL
  and reopens it (back-off 1, 2, 4, 8, 16, 30 s). Capture is not touched.
- Each different `SDP_OFFER` from the designated `viewerClientId` closes the
  old peer and creates a new one that reuses the capture track and microphone.
  A repeated offer (same SDP) is ignored. Other client ids are never answered.
- A peer that is `failed` is closed at once; `disconnected` after 5 s. The tablet
  shows "Reconnecting…" and waits for the next offer.
- A refresh can narrow consent but never widen it: view only stays view only.

## Diagnostics to look for

Open **Diagnostics** on the tablet. Entries use `remote:signaling` with these
fixed labels (no tokens, signed URLs or ICE credentials): `offer_new`,
`offer_duplicate`, `peer_closed`, `peer_created`, `sdp_answer_sent`,
`peer_connected`, `signaling_closed`, `signaling_retry_N`,
`signaling_reopened_N`, `picker_shown`, `capture_reused`, `capture_replaced`.
`picker_shown` must appear once per session.

## Tests (Portal on staging, tablet app on a staging build)

| # | Test | Expected |
| --- | --- | --- |
| 1 | Start a session, allow, share once | Picture in the Portal |
| 2 | Press **Reconnect** in the Portal | Picture back in a few seconds; no picker, no click |
| 3 | Press Reconnect five times in a row | Always recovers; `picker_shown` stays at 1 |
| 4 | Turn the tablet's Wi-Fi off 20 s, then on | Picture returns by itself; no picker |
| 5 | Close the Portal tab, open a new session window for the same session | Picture returns without the picker |
| 6 | View-only session, then Reconnect | Still view only |
| 7 | End from the tablet and from the Portal | Capture stops at once, indicator hides |
| 8 | Unplug or change the shared monitor, then Reconnect | See the limit below |
| 9 | Send a file from the Portal during and after a Reconnect | Still arrives; session stays connected |

## Known limit: test 8

A screen chosen with the Windows picker cannot be replaced silently by the
browser engine: choosing a source needs the operator. When the shared screen or
window is gone, the app keeps the session and shows "The shared screen is no
longer available. Choose a screen to continue." Where the FIELD Machine
Desktop service is installed (all-users setup), capture uses the primary
display and falls back to it automatically.

## Automated coverage

`src/features/remote-support/screenPeerPage.test.ts` runs the real page script
against fake sockets, peers and capture: offer replacement with track reuse,
repeated offers, foreign client ids, one picker per session, socket reopen with
a fresh connection, back-off, no consent upgrade, and capture stop on session end.
