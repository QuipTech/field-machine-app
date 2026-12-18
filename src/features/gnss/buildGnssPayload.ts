import type { GgaFix } from './parseGga';

export type GnssTrigger = 'session_start' | 'schedule';

// Body of POST /mc/device/gnss/readings. The backend takes the machine,
// organisation and session from the device token, so the body must not
// include machine_id, org_id or session_id.
export interface GnssReadingBody {
  client_reading_id: string;
  trigger: GnssTrigger;
  read_at: string;
  utc_time: string;
  latitude: number | null;
  longitude: number | null;
  height_m: number | null;
  geoid_separation_m: number | null;
  fix_quality: number;
  rtk_status: 'fixed' | 'error';
  satellites: number;
  hdop: number | null;
  source: 'mock-file' | 'serial';
}

interface PayloadInput {
  clientReadingId: string;
  fix: GgaFix;
  trigger: GnssTrigger;
  source: GnssReadingBody['source'];
  readAt: Date;
}

const buildGnssPayload = ({ clientReadingId, fix, trigger, source, readAt }: PayloadInput): GnssReadingBody => ({
  client_reading_id: clientReadingId,
  trigger,
  read_at: readAt.toISOString(),
  utc_time: fix.utcTime,
  latitude: fix.latitude,
  longitude: fix.longitude,
  height_m: fix.heightMeters,
  geoid_separation_m: fix.geoidSeparationMeters,
  fix_quality: fix.fixQuality,
  rtk_status: fix.isRtkFixed ? 'fixed' : 'error',
  satellites: fix.satellites,
  hdop: fix.hdop,
  source,
});

export default buildGnssPayload;
