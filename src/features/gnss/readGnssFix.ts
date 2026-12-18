import gnssConfig from '../../config/gnss';
import type { NativeGnssReceiver } from '../../native/GnssReceiver';
import findGgaFixes from './findGgaFixes';
import type { GgaFix } from './parseGga';
import type { GnssSettings } from './gnssSettingsSchema';

export type GnssReadFailure =
  | 'unsupported' | 'no_mock_file' | 'no_gga' | 'port_not_set'
  | 'port_busy' | 'port_missing' | 'port_error' | 'read_error';

export type GnssReadResult = { kind: 'fix'; fix: GgaFix } | { kind: 'failed'; reason: GnssReadFailure };

const PORT_FAILURES = { busy: 'port_busy', missing: 'port_missing', error: 'port_error' } as const;

const fromText = (text: string, pick: (fixes: GgaFix[]) => GgaFix | undefined): GnssReadResult => {
  const fix = pick(findGgaFixes(text));
  return fix ? { kind: 'fix', fix } : { kind: 'failed', reason: 'no_gga' };
};

// Reads one GGA fix. The mock file steps through its sentences in turn
// (mockIndex) so repeated test readings differ; a port read uses the newest.
const readGnssFix = async (
  receiver: NativeGnssReceiver | undefined,
  settings: GnssSettings,
  mockIndex: number,
): Promise<GnssReadResult> => {
  if (!receiver) return { kind: 'failed', reason: 'unsupported' };
  try {
    if (settings.source === 'mock-file') {
      const text = await receiver.readMockFile();
      if (text === null) return { kind: 'failed', reason: 'no_mock_file' };
      return fromText(text, fixes => fixes[mockIndex % Math.max(fixes.length, 1)]);
    }
    if (!settings.port) return { kind: 'failed', reason: 'port_not_set' };
    const result = await receiver.readPort(settings.port, settings.baudRate, gnssConfig.portReadTimeoutMs);
    if (result.status !== 'ok') return { kind: 'failed', reason: PORT_FAILURES[result.status] };
    return fromText(result.text, fixes => fixes[fixes.length - 1]);
  } catch {
    return { kind: 'failed', reason: 'read_error' };
  }
};

export default readGnssFix;
