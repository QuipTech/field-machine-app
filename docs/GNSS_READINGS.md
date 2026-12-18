# GNSS readings (Hemisphere receiver, NMEA GGA)

The machine app reads the receiver's NMEA GGA output and sends one reading to
FIELD at two moments:

1. when a remote session becomes active on the tablet, and
2. at each scheduled time each day, in the machine's local time. The times
   come from the organisation's Portal setting. If FIELD can't be reached, the
   app keeps the last schedule it received, or uses 07:00 and 15:00.

The backend never changes duty status by itself, so the tablet reports it.
When the tablet connects or wakes, it sends its IANA time zone and marks the
machine `on_duty`. Before Windows sleeps, shuts down or signs out, it marks the
machine `off_duty`. If neither is sent, the backend logs missed slots as LTE
errors.

No offline storage is kept in this phase. A failed read or send is recorded
under Settings > Diagnostics and then skipped.

The app sends the raw fix quality and the backend works out `rtkFixed`: 4 is
RTK Fixed, and every other quality (5 Float, 1 GPS, 2 DGPS, 0 no fix) is an
RTK error. The tablet's status card shows the same result.

## Code

| Part | File |
| --- | --- |
| GGA parsing and checksum | `src/features/gnss/parseGga.ts` |
| Read one fix (mock file or COM port) | `src/features/gnss/readGnssFix.ts` |
| Session-start and schedule triggers | `src/features/gnss/useGnssReporting.ts` |
| Reading payload | `src/features/gnss/buildGnssPayload.ts` |
| FIELD API calls | `src/services/gnssApi.ts` |
| Real or test sender | `src/services/createGnssSender.ts` |
| Schedule source (tablet, Portal, default) | `src/features/gnss/loadGnssSchedule.ts` |
| Time zone and duty | `src/features/gnss/useMachineStatusReporting.ts` |
| Sleep, shutdown and wake events | `src/native/subscribeToPowerEvents.web.ts` |
| Windows power notifications | `windows/TabletCompatibility/CompatibilityPower.cpp` |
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
  "sender": "api",
  "scheduleTimes": ["07:00", "15:00"],
  "simulateSendFailure": false
}
```

- `source`: `"mock-file"` (default) reads `gnss-mock.nmea`. `"serial"` reads
  the receiver's COM port.
- `port`: `COM1` to `COM999`. Required for `"serial"`.
- `baudRate`: 4800, 9600, 19200 (default), 38400, 57600 or 115200.
- `sender`: `"api"` (default) posts to FIELD. `"mock"` writes each reading to
  `gnss-mock-sent.jsonl` instead and calls nothing.
- `scheduleTimes`: 24-hour `HH:MM` local times. These override the Portal
  schedule, which is useful for quick tests. Leave this out to use the Portal.
- `simulateSendFailure`: test only. Makes every send fail, to check the skip path.

## Testing with the mock file (no receiver)

1. Copy `docs/gnss-test/gnss-mock.nmea` to `C:\ProgramData\FIELD Machine\`.
   It holds sample GGA sentences in this order: RTK Fixed, RTK Float, an RMC
   line (ignored), GPS, DGPS, RTK Fixed and no fix. Each reading takes the next
   sentence, so successive readings show different results.
2. Copy `docs/gnss-test/gnss-settings.example.json` to the same folder as
   `gnss-settings.json`. Set `scheduleTimes` to two times a few minutes ahead.
   It uses `"sender": "mock"`. Change it to `"api"` to send the test readings
   to FIELD and check them in the Portal.
3. Start the app and pair it. Remote Support > "Machine position (GNSS)" shows
   the source, the schedule and the next scheduled reading.
4. Start a remote session from the Portal. When it becomes active, the card
   shows a "Remote session start" reading.
5. Wait for each scheduled time. The card shows a "Scheduled" reading.
6. With the mock sender, each reading is appended as one JSON line to
   `C:\ProgramData\FIELD Machine\gnss-mock-sent.jsonl`. The `body` is exactly
   what the API sender posts. The file restarts after 2 MB.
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

## Backend endpoints

All four endpoints use the device token (`Authorization: Bearer <deviceToken>`)
and the app's API base URL. Every field name is camelCase, and the backend
rejects unknown fields with a 400.

`POST /mc/device/gnss/readings` sends one reading. It is idempotent on
`clientReadingId`, a new UUID for each reading. The body never includes
`machineId`, `orgId`, `sessionId` or an RTK status, because the backend takes
those from the token or works them out from `fixQuality`:

```json
{
  "clientReadingId": "uuid", "trigger": "session_start | schedule",
  "takenAt": "2026-12-18T21:05:00.000Z",
  "latitude": -27.4687243, "longitude": 153.0294239,
  "heightM": 32.415, "fixQuality": 4, "satellites": 14, "hdop": 0.7
}
```

`takenAt` is ISO UTC. For receiver readings it is the GGA UTC time on the
tablet's UTC date. For mock-file readings it is the tablet clock, because the
file's times are fixed samples. Any 2xx status counts as sent, and the app does
not retry. `heightM` is the GGA antenna altitude above mean sea level.
`latitude`, `longitude` and `heightM` are `null` when the fix quality is 0.
`trigger`, `latitude`, `longitude`, `satellites` and `hdop` follow the
camelCase rule but have not been confirmed one by one. If the backend returns
a 400, check these first.

`GET /mc/device/gnss/schedule` returns `{ "gnss_schedule_times": ["07:00",
"15:00"] }` in machine local time. An empty list means no scheduled readings.

`PUT /mc/device/gnss/timezone` with `{ "timezone": "Australia/Perth" }`.

`PUT /mc/device/gnss/duty` with `{ "dutyStatus": "on_duty" }`. Values are
`on_duty`, `off_duty` and `offline`:

- `on_duty`: sent when the tablet connects to FIELD and when it wakes.
- `off_duty`: sent before Windows sleeps, shuts down or signs out. The app has
  no Exit (closing hides it to the tray), so this is its normal close. Windows
  allows only a few seconds, so this is best effort. Check it on the tablet:
  sleep it, then confirm `gnss:duty: off_duty sent` in Diagnostics after wake.
- `offline`: for a machine taken out of use, such as for repair. The tablet
  does not set it yet, so a Portal admin sets it.
