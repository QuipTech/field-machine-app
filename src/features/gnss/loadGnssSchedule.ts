import gnssConfig from '../../config/gnss';
import type { GnssSettings } from './gnssSettingsSchema';

export type ScheduleOrigin = 'tablet' | 'portal' | 'default';

export interface GnssSchedule {
  times: string[];
  origin: ScheduleOrigin;
}

// Picks the daily reading times: the tablet's settings file first (testing),
// then the organisation's schedule from FIELD. If FIELD cannot be reached the
// last schedule it returned is kept, or the 07:00 and 15:00 default.
const loadGnssSchedule = async (
  settings: GnssSettings,
  fetchPortalTimes: () => Promise<string[]>,
  lastPortal: GnssSchedule | undefined,
): Promise<GnssSchedule> => {
  if (settings.scheduleTimes) return { times: settings.scheduleTimes, origin: 'tablet' };
  try {
    return { times: await fetchPortalTimes(), origin: 'portal' };
  } catch {
    return lastPortal ?? { times: [...gnssConfig.defaultScheduleTimes], origin: 'default' };
  }
};

export default loadGnssSchedule;
