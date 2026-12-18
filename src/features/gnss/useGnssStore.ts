import { create } from 'zustand';
import type { GnssTrigger } from './buildGnssPayload';
import type { GgaFix } from './parseGga';
import type { GnssReadFailure } from './readGnssFix';
import type { ScheduleOrigin } from './loadGnssSchedule';

export interface GnssResult {
  trigger: GnssTrigger;
  at: string;
  status: 'sent' | 'send_failed' | 'read_failed';
  fix?: GgaFix;
  reason?: GnssReadFailure;
}

interface GnssState {
  source?: 'mock-file' | 'serial';
  sender?: 'api' | 'mock';
  scheduleTimes: string[];
  scheduleOrigin?: ScheduleOrigin;
  nextScheduledAt?: string;
  hasInvalidSettings: boolean;
  lastResult?: GnssResult;
}

const useGnssStore = create<GnssState>(() => ({
  scheduleTimes: [],
  hasInvalidSettings: false,
}));

export default useGnssStore;
