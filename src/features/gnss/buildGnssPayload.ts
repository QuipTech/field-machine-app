import type { GgaFix } from './parseGga';
import getTakenAt from './getTakenAt';

export type GnssTrigger = 'session_start' | 'schedule';

// Body of POST /mc/device/gnss/readings. The backend rejects unknown fields
// with a 400, takes machine, organisation and session from the device token,
// and works out rtkFixed itself from fixQuality.
export interface GnssReadingBody {
  clientReadingId: string;
  trigger: GnssTrigger;
  takenAt: string;
  latitude: number | null;
  longitude: number | null;
  heightM: number | null;
  fixQuality: number;
  satellites: number;
  hdop: number | null;
}

interface PayloadInput {
  clientReadingId: string;
  fix: GgaFix;
  trigger: GnssTrigger;
  isFromReceiver: boolean;
  readAt: Date;
}

const buildGnssPayload = ({ clientReadingId, fix, trigger, isFromReceiver, readAt }: PayloadInput):
  GnssReadingBody => ({
  clientReadingId,
  trigger,
  // The mock file's times are fixed samples, so test readings use the tablet clock.
  takenAt: isFromReceiver ? getTakenAt(fix.utcTime, readAt) : readAt.toISOString(),
  latitude: fix.latitude,
  longitude: fix.longitude,
  heightM: fix.heightMeters,
  fixQuality: fix.fixQuality,
  satellites: fix.satellites,
  hdop: fix.hdop,
});

export default buildGnssPayload;
