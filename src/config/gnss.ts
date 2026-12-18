// GNSS receiver defaults. The Portal will supply each organisation's schedule
// once the backend endpoint exists (see docs/GNSS_READINGS.md); until then the
// defaults apply unless the tablet's gnss-settings.json overrides them.
const gnssConfig = {
  defaultScheduleTimes: ['07:00', '15:00'],
  // Hemisphere receivers ship with NMEA output at 19200 baud on port A.
  defaultBaudRate: 19200 as const,
  // Long enough to see one GGA sentence at 1 Hz output.
  portReadTimeoutMs: 3000,
};

export default gnssConfig;
