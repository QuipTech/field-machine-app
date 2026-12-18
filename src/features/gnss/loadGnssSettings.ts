import gnssConfig from '../../config/gnss';
import type { NativeGnssReceiver } from '../../native/GnssReceiver';
import gnssSettingsSchema, { type GnssSettings } from './gnssSettingsSchema';

const parseFile = (text: string | null) => {
  if (text === null) return { isFromFile: false, hasInvalidFile: false, file: undefined };
  try {
    const result = gnssSettingsSchema.safeParse(JSON.parse(text));
    return result.success
      ? { isFromFile: true, hasInvalidFile: false, file: result.data }
      : { isFromFile: false, hasInvalidFile: true, file: undefined };
  } catch {
    return { isFromFile: false, hasInvalidFile: true, file: undefined };
  }
};

// Combines the tablet's settings file with the defaults. An invalid file is
// ignored as a whole so a typo never sends readings from the wrong source.
const loadGnssSettings = async (receiver: NativeGnssReceiver | undefined): Promise<GnssSettings> => {
  const text = receiver ? await receiver.readSettings().catch(() => null) : null;
  const { file, isFromFile, hasInvalidFile } = parseFile(text);
  const settings = file ?? gnssSettingsSchema.parse({});
  return {
    ...settings,
    scheduleTimes: settings.scheduleTimes ?? [...gnssConfig.defaultScheduleTimes],
    isFromFile,
    hasInvalidFile,
  };
};

export default loadGnssSettings;
