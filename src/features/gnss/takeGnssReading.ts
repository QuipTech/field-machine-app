import type { NativeGnssReceiver } from '../../native/GnssReceiver';
import type { GnssSender } from '../../services/mockGnssSender';
import recordSessionDiagnostic from '../connection/sessionDiagnostics';
import type { PairedDevice } from '../pairing/pairingSchema';
import buildGnssPayload, { type GnssTrigger } from './buildGnssPayload';
import type { GnssSettings } from './gnssSettingsSchema';
import readGnssFix from './readGnssFix';
import type { GnssResult } from './useGnssStore';

interface ReadingInput {
  device: PairedDevice;
  trigger: GnssTrigger;
  remoteSessionId?: string;
  settings: GnssSettings;
  receiver: NativeGnssReceiver | undefined;
  send: GnssSender;
  mockIndex: number;
  now: () => Date;
}

// Reads the receiver once and sends the reading. Nothing is kept offline in
// this phase: a failed read or send is recorded in diagnostics and skipped.
const takeGnssReading = async (input: ReadingInput): Promise<GnssResult> => {
  const { device, trigger, remoteSessionId, settings, receiver, send, mockIndex, now } = input;
  const at = now();
  const read = await readGnssFix(receiver, settings, mockIndex);
  if (read.kind === 'failed') {
    recordSessionDiagnostic('gnss:read', `${trigger} ${read.reason}`);
    return { trigger, at: at.toISOString(), status: 'read_failed', reason: read.reason };
  }
  const { fix } = read;
  const payload = buildGnssPayload({ device, fix, trigger, remoteSessionId, source: settings.source, readAt: at });
  try {
    await send(payload);
    recordSessionDiagnostic('gnss:send', `${trigger} sent rtk_${payload.rtkStatus} quality_${fix.fixQuality}`);
    return { trigger, at: at.toISOString(), status: 'sent', fix };
  } catch {
    recordSessionDiagnostic('gnss:send', `${trigger} failed_skipped`);
    return { trigger, at: at.toISOString(), status: 'send_failed', fix };
  }
};

export default takeGnssReading;
