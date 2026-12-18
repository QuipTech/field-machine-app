// GNSS receiver defaults. FIELD supplies each organisation's schedule
// (GET /mc/device/gnss/schedule); the defaults apply when it cannot be reached
// and the tablet's gnss-settings.json does not override them.
const gnssConfig = {
  defaultScheduleTimes: ['07:00', '15:00'],
  // Hemisphere receivers ship with NMEA output at 19200 baud on port A.
  defaultBaudRate: 19200 as const,
  // Long enough to see one GGA sentence at 1 Hz output.
  portReadTimeoutMs: 3000,
};

export default gnssConfig;
