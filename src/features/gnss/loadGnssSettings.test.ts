import fakeGnssReceiver from './fakeGnssReceiver';
import loadGnssSettings from './loadGnssSettings';

const receiverWith = (settings: string | null) =>
  fakeGnssReceiver({ readSettings: jest.fn().mockResolvedValue(settings) });

describe('loadGnssSettings', () => {
  it('uses the mock file source and default schedule without a settings file', async () => {
    await expect(loadGnssSettings(receiverWith(null))).resolves.toMatchObject({
      source: 'mock-file', baudRate: 19200, scheduleTimes: ['07:00', '15:00'], isFromFile: false,
    });
  });

  it('applies valid overrides', async () => {
    const text = JSON.stringify({ source: 'serial', port: 'COM4', baudRate: 38400, scheduleTimes: ['16:30'] });
    await expect(loadGnssSettings(receiverWith(text))).resolves.toMatchObject({
      source: 'serial', port: 'COM4', baudRate: 38400, scheduleTimes: ['16:30'], isFromFile: true,
    });
  });

  it('ignores an invalid file as a whole', async () => {
    const text = JSON.stringify({ source: 'serial', port: '../etc' });
    await expect(loadGnssSettings(receiverWith(text))).resolves.toMatchObject({
      source: 'mock-file', hasInvalidFile: true,
    });
    await expect(loadGnssSettings(receiverWith('{not json'))).resolves.toMatchObject({ hasInvalidFile: true });
  });
});
