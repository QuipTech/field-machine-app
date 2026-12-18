import type { GnssReadFailure } from './readGnssFix';
import type { GnssResult } from './useGnssStore';

const FAILURE_TEXT: Record<GnssReadFailure, string> = {
  unsupported: 'GNSS reading is not available on this device yet.',
  no_mock_file: 'Test mode: gnss-mock.nmea was not found.',
  no_gga: 'No valid GGA sentence was found.',
  port_not_set: 'No receiver COM port is set in gnss-settings.json.',
  port_busy: 'The receiver port is in use by another program (for example GradeMetrix).',
  port_missing: 'The receiver COM port does not exist.',
  port_error: 'The receiver COM port could not be read.',
  read_error: 'The receiver could not be read.',
};

const TRIGGER_TEXT = { session_start: 'Remote session start', schedule: 'Scheduled' };

const formatCoordinate = (value: number | null) => (value === null ? '—' : value.toFixed(7));

// Plain-language lines for the last reading, shown on the Remote Support tab.
const describeGnssResult = (result: GnssResult) => {
  const heading = `${TRIGGER_TEXT[result.trigger]} · ${new Date(result.at).toLocaleString()}`;
  if (result.status === 'read_failed' || !result.fix) {
    return { heading, lines: [result.reason ? FAILURE_TEXT[result.reason] : 'Reading failed.'] };
  }
  const { fix } = result;
  return {
    heading,
    lines: [
      fix.isRtkFixed ? 'RTK Fixed' : `RTK error (fix quality ${fix.fixQuality})`,
      `Lat ${formatCoordinate(fix.latitude)}  Lon ${formatCoordinate(fix.longitude)}  Height ${fix.heightMeters ?? '—'} m`,
      `Satellites ${fix.satellites}  HDOP ${fix.hdop ?? '—'}  UTC ${fix.utcTime}`,
      result.status === 'sent' ? 'Sent to FIELD (test sender).' : 'Send failed; this reading was skipped.',
    ],
  };
};

export default describeGnssResult;
