import type { PairedDevice } from '../pairing/pairingSchema';
import type { GgaFix } from './parseGga';

export type GnssTrigger = 'session_start' | 'schedule';

// Body proposed for POST /mc/device/gnss-readings (docs/GNSS_READINGS.md).
export interface GnssReadingPayload {
  machineId: string;
  deviceId: string;
  trigger: GnssTrigger;
  remoteSessionId: string | null;
  readAt: string;
  utcTime: string;
  latitude: number | null;
  longitude: number | null;
  heightMeters: number | null;
  geoidSeparationMeters: number | null;
  fixQuality: number;
  rtkStatus: 'fixed' | 'error';
  satellites: number;
  hdop: number | null;
  source: 'mock-file' | 'serial';
}

interface PayloadInput {
  device: PairedDevice;
  fix: GgaFix;
  trigger: GnssTrigger;
  remoteSessionId?: string;
  source: GnssReadingPayload['source'];
  readAt: Date;
}

const buildGnssPayload = ({ device, fix, trigger, remoteSessionId, source, readAt }: PayloadInput):
  GnssReadingPayload => ({
  machineId: device.machine.id,
  deviceId: device.deviceId,
  trigger,
  remoteSessionId: remoteSessionId ?? null,
  readAt: readAt.toISOString(),
  utcTime: fix.utcTime,
  latitude: fix.latitude,
  longitude: fix.longitude,
  heightMeters: fix.heightMeters,
  geoidSeparationMeters: fix.geoidSeparationMeters,
  fixQuality: fix.fixQuality,
  rtkStatus: fix.isRtkFixed ? 'fixed' : 'error',
  satellites: fix.satellites,
  hdop: fix.hdop,
  source,
});

export default buildGnssPayload;
