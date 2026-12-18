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
const device = {
  deviceId: '11111111-1111-4111-8111-111111111111',
  deviceToken: 'token',
  machine: { id: '22222222-2222-4222-8222-222222222222', label: 'Excavator 1' },
};
const settings: GnssSettings = {
  source: 'mock-file', baudRate: 19200, scheduleTimes: ['07:00'],
  simulateSendFailure: false, isFromFile: true, hasInvalidFile: false,
};
const receiver = (port: PortReadResult = { status: 'ok', text: '' }) => fakeGnssReceiver({
  readMockFile: jest.fn().mockResolvedValue(MOCK_FILE),
  readPort: jest.fn().mockResolvedValue(port),
});
const base = { device, settings, now: () => new Date('2026-12-18T21:05:00Z') };

describe('takeGnssReading', () => {
  it('sends a session-start reading from the mock file', async () => {
    const send = jest.fn().mockResolvedValue(undefined);
    const result = await takeGnssReading({ ...base, trigger: 'session_start', remoteSessionId: 'session-1',
      receiver: receiver(), send, mockIndex: 0 });
    expect(result.status).toBe('sent');
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      trigger: 'session_start', remoteSessionId: 'session-1', machineId: device.machine.id,
      rtkStatus: 'fixed', fixQuality: 4, satellites: 14, source: 'mock-file',
    }));
  });

  it('steps through the mock sentences and reports RTK errors', async () => {
    const send = jest.fn().mockResolvedValue(undefined);
    await takeGnssReading({ ...base, trigger: 'schedule', receiver: receiver(), send, mockIndex: 1 });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ fixQuality: 5, rtkStatus: 'error' }));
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
