import type { NativeGnssReceiver } from '../../native/GnssReceiver';

// Test helper: a receiver whose every method can be replaced per test.
const fakeGnssReceiver = (overrides: Partial<NativeGnssReceiver> = {}): NativeGnssReceiver => ({
  readSettings: jest.fn().mockResolvedValue(null),
  readMockFile: jest.fn().mockResolvedValue(null),
  listPorts: jest.fn().mockResolvedValue([]),
  readPort: jest.fn().mockResolvedValue({ status: 'ok', text: '' }),
  recordMockSend: jest.fn().mockResolvedValue(undefined),
  ...overrides,
});

export default fakeGnssReceiver;
