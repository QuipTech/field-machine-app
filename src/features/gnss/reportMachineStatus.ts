import type { DutyStatus } from '../../services/gnssApi';
import recordSessionDiagnostic from '../connection/sessionDiagnostics';

interface StatusApi {
  putTimezone: (token: string, timezone: string) => Promise<void>;
  putDuty: (token: string, status: DutyStatus) => Promise<void>;
}

// The tablet's IANA time zone, such as "Australia/Brisbane", or undefined
// when the runtime cannot tell.
const getMachineTimezone = () => {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return typeof zone === 'string' && zone.includes('/') ? zone : undefined;
};

// Tells FIELD the machine's time zone (so the Portal can show schedule times
// in machine time) and its duty status. Failures are recorded and skipped;
// the next connection sends them again.
const reportMachineStatus = async (api: StatusApi, token: string, duty: DutyStatus, timezone = getMachineTimezone()) => {
  if (timezone) {
    await api.putTimezone(token, timezone).then(
      () => recordSessionDiagnostic('gnss:timezone', 'sent'),
      () => recordSessionDiagnostic('gnss:timezone', 'failed_skipped'),
    );
  }
  await api.putDuty(token, duty).then(
    () => recordSessionDiagnostic('gnss:duty', `${duty} sent`),
    () => recordSessionDiagnostic('gnss:duty', `${duty} failed_skipped`),
  );
};

export default reportMachineStatus;
