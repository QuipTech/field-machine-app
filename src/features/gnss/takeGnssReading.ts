import type { NativeGnssReceiver } from '../../native/GnssReceiver';
import type { GnssSender } from '../../services/createGnssSender';
import recordSessionDiagnostic from '../connection/sessionDiagnostics';
import buildGnssPayload, { type GnssTrigger } from './buildGnssPayload';
import type { GnssSettings } from './gnssSettingsSchema';
import readGnssFix from './readGnssFix';
import type { GnssResult } from './useGnssStore';

interface ReadingInput {
  trigger: GnssTrigger;
  settings: GnssSettings;
  receiver: NativeGnssReceiver | undefined;
  send: GnssSender;
  mockIndex: number;
  now: () => Date;
  createId: () => string;
}

// Reads the receiver once and sends the reading. Nothing is kept offline in
// this phase: a failed read or send is recorded in diagnostics and skipped.
const takeGnssReading = async (input: ReadingInput): Promise<GnssResult> => {
  const { trigger, settings, receiver, send, mockIndex, now, createId } = input;
  const at = now();
  const read = await readGnssFix(receiver, settings, mockIndex);
  if (read.kind === 'failed') {
    recordSessionDiagnostic('gnss:read', `${trigger} ${read.reason}`);
    return { trigger, at: at.toISOString(), status: 'read_failed', reason: read.reason };
  }
  const { fix } = read;
  const payload = buildGnssPayload({
    clientReadingId: createId(), fix, trigger, isFromReceiver: settings.source === 'serial', readAt: at,
  });
  try {
    await send(payload);
    recordSessionDiagnostic('gnss:send', `${trigger} sent quality_${fix.fixQuality}`);
    return { trigger, at: at.toISOString(), status: 'sent', fix };
  } catch {
    recordSessionDiagnostic('gnss:send', `${trigger} failed_skipped`);
    return { trigger, at: at.toISOString(), status: 'send_failed', fix };
  }
};

export default takeGnssReading;
