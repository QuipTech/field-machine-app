# GNSS readings (Hemisphere receiver, NMEA GGA)

The machine app reads the receiver's NMEA GGA output and sends one reading to
FIELD at two moments:

1. when a remote session becomes active on the tablet, and
2. at each scheduled time each day, in the machine's local time. The default
   times are 07:00 and 15:00. The Portal will set them per organisation.

No offline storage is kept in this phase. A failed read or send is recorded
under Settings > Diagnostics and then skipped.

Fix quality 4 is reported as `rtkStatus: "fixed"`. Every other quality
(5 Float, 1 GPS, 2 DGPS, 0 no fix) is reported as `rtkStatus: "error"`.

## Code

| Part | File |
| --- | --- |
| GGA parsing and checksum | `src/features/gnss/parseGga.ts` |
| Read one fix (mock file or COM port) | `src/features/gnss/readGnssFix.ts` |
| Session-start and schedule triggers | `src/features/gnss/useGnssReporting.ts` |
| Reading payload | `src/features/gnss/buildGnssPayload.ts` |
| Test sender (backend not live) | `src/services/mockGnssSender.ts` |
| Shared receiver contract | `src/native/GnssReceiver.ts` |
| Windows adapter (WebView2 bridge) | `src/native/GnssReceiver.web.ts` |
| Windows native reader | `windows/TabletCompatibility/CompatibilityGnss.cpp` |
| Status card | Remote Support tab, "Machine position (GNSS)" |
| Port test | Settings > Diagnostics, "Test GNSS port" |

Android (Stonex, SatLab) is not implemented yet. `GnssReceiver.ts` is
`undefined` there, so the Android app reports `unsupported`. A Kotlin
module can later implement the same contract.

## Tablet settings file (optional)

`C:\ProgramData\FIELD Machine\gnss-settings.json`. An invalid file is ignored
as a whole and the status card says so. Settings are read once per pairing,
so restart the app after you edit the file.

```json
{
  "source": "serial",
  "port": "COM3",
  "baudRate": 19200,
  "scheduleTimes": ["07:00", "15:00"],
  "simulateSendFailure": false
}
```

- `source`: `"mock-file"` (default) reads `gnss-mock.nmea`. `"serial"` reads
  the receiver's COM port.
- `port`: `COM1` to `COM999`. Required for `"serial"`.
- `baudRate`: 4800, 9600, 19200 (default), 38400, 57600 or 115200.
- `scheduleTimes`: 24-hour `HH:MM` local times. These override the Portal or
  default schedule, which is useful for quick tests.
- `simulateSendFailure`: test only. Makes every send fail, to check the skip path.

## Testing with the mock file (no receiver, no backend)

1. Copy `docs/gnss-test/gnss-mock.nmea` to `C:\ProgramData\FIELD Machine\`.
   It holds sample GGA sentences in this order: RTK Fixed, RTK Float, an RMC
   line (ignored), GPS, DGPS, RTK Fixed and no fix. Each reading takes the next
   sentence, so successive readings show different results.
2. Copy `docs/gnss-test/gnss-settings.example.json` to the same folder as
   `gnss-settings.json`. Set `scheduleTimes` to two times a few minutes ahead.
3. Start the app and pair it. Remote Support > "Machine position (GNSS)" shows
   the source, the schedule and the next scheduled reading.
4. Start a remote session from the Portal. When it becomes active, the card
   shows a "Remote session start" reading.
5. Wait for each scheduled time. The card shows a "Scheduled" reading.
6. Each sent reading is appended as one JSON line to
   `C:\ProgramData\FIELD Machine\gnss-mock-sent.jsonl`. This is exactly the
   body the real sender will post. The file restarts after 2 MB.
7. Set `simulateSendFailure` to `true` and restart. Readings show "Send failed;
   this reading was skipped" and nothing is appended.

## Can the port be read while GradeMetrix runs?

Windows lets only one program open a COM port at a time. If GradeMetrix holds
the receiver port, the app gets "access denied", reports the port as busy and
sends nothing. It never forces the port and never writes to the receiver.

How to test on the machine tablet:

1. Settings > Diagnostics > "Test GNSS port" with GradeMetrix closed. Note
   which COM port shows "GGA received". That is the receiver port.
2. Start GradeMetrix and run the test again. "BUSY" on that port means it
   cannot be shared. "GGA received" means it can.
3. Report both results before building further.

If the port is busy, the options are:

- Configure a second Hemisphere output port (for example port B) to send GGA
  on its own cable or COM port, and set that port in `gnss-settings.json`.
- Use a GradeMetrix NMEA output (TCP/UDP or a virtual port), if it has one.
  This needs a TCP or UDP reader in the app.
- Use a serial port splitter such as com0com/hub4com that shares one physical
  port with two programs. This must be installed and verified on the tablet.

## Proposed backend endpoints (need backend confirmation)

These endpoints are not in the approved list, so the app does not call them
yet. Confirm them before the real sender replaces the mock.

`POST /mc/device/gnss-readings` with `Authorization: Bearer <deviceToken>`:

```json
{
  "machineId": "uuid", "deviceId": "uuid",
  "trigger": "session_start | schedule", "remoteSessionId": "uuid | null",
  "readAt": "2026-12-18T21:05:00.000Z", "utcTime": "21:05:00.00",
  "latitude": -27.4687243, "longitude": 153.0294239,
  "heightMeters": 32.415, "geoidSeparationMeters": 40.12,
  "fixQuality": 4, "rtkStatus": "fixed | error",
  "satellites": 14, "hdop": 0.7, "source": "serial | mock-file"
}
```

Expected `201`. The app does not retry. `heightMeters` is the GGA antenna
altitude above mean sea level. `latitude` and `longitude` are `null` when the
fix quality is 0.

Organisation schedule: `GET /mc/device/gnss-settings` returning
`{ "scheduleTimes": ["07:00", "15:00"] }`, or the same field on an existing
device response or socket event. Times are machine local time.
