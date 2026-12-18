import type { PortReadResult } from '../../native/GnssReceiver';
import fakeGnssReceiver from './fakeGnssReceiver';
import type { GnssSettings } from './gnssSettingsSchema';
import takeGnssReading from './takeGnssReading';

// First lines of docs/gnss-test/gnss-mock.nmea: RTK Fixed, RTK Float, then an RMC line.
const MOCK_FILE = [
  '$GPGGA,210500.00,2728.1234567,S,15301.7654321,E,4,14,0.7,32.415,M,40.120,M,1.0,0001*61',
  '$GNGGA,210501.00,2728.1235012,S,15301.7653987,E,5,11,0.9,32.502,M,40.120,M,2.0,0001*77',
  '$GPRMC,210501.50,A,2728.1235500,S,15301.7653500,E,0.02,0.0,181226,,,D*73',
].join('\r\n');
const settings: GnssSettings = {
  source: 'mock-file', sender: 'api', baudRate: 19200,
  simulateSendFailure: false, isFromFile: true, hasInvalidFile: false,
};
const receiver = (port: PortReadResult = { status: 'ok', text: '' }) => fakeGnssReceiver({
  readMockFile: jest.fn().mockResolvedValue(MOCK_FILE),
  readPort: jest.fn().mockResolvedValue(port),
});
const base = { settings, now: () => new Date('2026-12-18T21:06:30Z'), createId: () => 'reading-1' };

describe('takeGnssReading', () => {
  it('sends a session-start reading from the mock file', async () => {
    const send = jest.fn().mockResolvedValue(undefined);
    const result = await takeGnssReading({ ...base, trigger: 'session_start', receiver: receiver(), send, mockIndex: 0 });
    expect(result.status).toBe('sent');
    const body = send.mock.calls[0][0];
    // The backend rejects unknown fields, so the body must hold exactly these.
    expect(body).toEqual({
      clientReadingId: 'reading-1', trigger: 'session_start', takenAt: '2026-12-18T21:06:30.000Z',
      latitude: expect.any(Number), longitude: expect.any(Number),
      heightM: 32.415, fixQuality: 4, satellites: 14, hdop: 0.7,
    });
  });

  it('steps through the mock sentences and reports RTK errors', async () => {
    const send = jest.fn().mockResolvedValue(undefined);
    await takeGnssReading({ ...base, trigger: 'schedule', receiver: receiver(), send, mockIndex: 1 });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ fixQuality: 5 }));
  });

  it('skips a reading whose send fails', async () => {
    const send = jest.fn().mockRejectedValue(new Error('offline'));
    const result = await takeGnssReading({ ...base, trigger: 'schedule', receiver: receiver(), send, mockIndex: 0 });
    expect(result.status).toBe('send_failed');
  });

  it('reports a busy receiver port without sending', async () => {
    const send = jest.fn();
    const result = await takeGnssReading({ ...base, settings: { ...settings, source: 'serial', port: 'COM3' },
      trigger: 'schedule', receiver: receiver({ status: 'busy', text: '' }), send, mockIndex: 0 });
    expect(result).toMatchObject({ status: 'read_failed', reason: 'port_busy' });
    expect(send).not.toHaveBeenCalled();
  });
});

it('uses the receiver UTC time as takenAt for serial readings', async () => {
  const send = jest.fn().mockResolvedValue(undefined);
  const port: PortReadResult = { status: 'ok', text: MOCK_FILE };
  await takeGnssReading({ ...base, settings: { ...settings, source: 'serial', port: 'COM3' },
    trigger: 'schedule', receiver: receiver(port), send, mockIndex: 0 });
  expect(send).toHaveBeenCalledWith(expect.objectContaining({ takenAt: '2026-12-18T21:05:01.000Z', fixQuality: 5 }));
});
