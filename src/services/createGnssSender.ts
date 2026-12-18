import type { GnssReadingBody } from '../features/gnss/buildGnssPayload';
import gnssReceiver from '../native/GnssReceiver';
import gnssApi from './gnssApi';

export type GnssSender = (body: GnssReadingBody) => Promise<void>;

interface SenderOptions {
  mode: 'api' | 'mock';
  deviceToken: string;
  shouldFail: boolean;
}

// "api" posts to /mc/device/gnss/readings with the device token. "mock" is
// for testing: it appends each reading to gnss-mock-sent.jsonl on Windows
// instead of calling FIELD. shouldFail (test only) makes either sender fail.
const createGnssSender = ({ mode, deviceToken, shouldFail }: SenderOptions): GnssSender => async body => {
  if (shouldFail) {
    throw new Error('Simulated send failure.');
  }
  if (mode === 'api') {
    await gnssApi.postReading(deviceToken, body);
    return;
  }
  const line = JSON.stringify({ sentAt: new Date().toISOString(), body });
  if (gnssReceiver) {
    await gnssReceiver.recordMockSend(line);
  }
  console.info(`[gnss-mock-send] ${line}`);
};

export default createGnssSender;
