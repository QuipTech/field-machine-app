import type { DutyStatus } from '../../services/gnssApi';
import recordSessionDiagnostic from '../connection/sessionDiagnostics';

interface StatusApi {
  putTimezone: (token: string, timezone: string) => Promise<void>;
  putDuty: (token: string, status: DutyStatus) => Promise<void>;
}

// Tells FIELD the machine's duty status and, when given, its IANA time zone
// (so schedule times are read in machine time). The backend never changes
// duty by itself, so the tablet reports every change. Failures are recorded
// and skipped; the next connection or wake-up sends on_duty again.
const reportMachineStatus = async (api: StatusApi, token: string, duty: DutyStatus, timezone?: string) => {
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
