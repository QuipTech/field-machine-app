import type { GnssReadingPayload } from '../features/gnss/buildGnssPayload';
import gnssReceiver from '../native/GnssReceiver';

export type GnssSender = (payload: GnssReadingPayload) => Promise<void>;

// Stand-in for POST /mc/device/gnss-readings until the backend is live. It
// appends each reading to gnss-mock-sent.jsonl on Windows so testers can see
// exactly what would have been sent. Replace with a real sender later.
const createMockGnssSender = (shouldFail: boolean): GnssSender => async payload => {
  if (shouldFail) {
    throw new Error('Simulated send failure.');
  }
  const line = JSON.stringify({ sentAt: new Date().toISOString(), payload });
  if (gnssReceiver) {
    await gnssReceiver.recordMockSend(line);
  }
  console.info(`[gnss-mock-send] ${line}`);
};

export default createMockGnssSender;
