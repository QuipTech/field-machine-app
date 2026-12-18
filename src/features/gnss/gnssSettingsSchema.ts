import { z } from 'zod';
import gnssConfig from '../../config/gnss';

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:MM.');
const baudRateSchema = z.union([
  z.literal(4800), z.literal(9600), z.literal(19200),
  z.literal(38400), z.literal(57600), z.literal(115200),
]);

// Optional per-tablet overrides read from gnss-settings.json. "mock-file"
// reads gnss-mock.nmea instead of the receiver, for testing without hardware.
// sender "mock" writes readings to a local file instead of calling FIELD.
// scheduleTimes, when set, replaces the Portal schedule (for quick tests).
const gnssSettingsSchema = z.object({
  source: z.enum(['mock-file', 'serial']).default('mock-file'),
  port: z.string().regex(/^COM\d{1,3}$/).optional(),
  baudRate: baudRateSchema.default(gnssConfig.defaultBaudRate),
  sender: z.enum(['api', 'mock']).default('api'),
  scheduleTimes: z.array(timeSchema).min(1).max(12).optional(),
  // Test only: makes every send fail so the skip path can be checked.
  simulateSendFailure: z.boolean().default(false),
});

export type GnssSettingsFile = z.infer<typeof gnssSettingsSchema>;

export interface GnssSettings extends GnssSettingsFile {
  isFromFile: boolean;
  hasInvalidFile: boolean;
}

export default gnssSettingsSchema;
