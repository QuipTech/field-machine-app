import fakeGnssReceiver from './fakeGnssReceiver';
import loadGnssSettings from './loadGnssSettings';

const receiverWith = (settings: string | null) =>
  fakeGnssReceiver({ readSettings: jest.fn().mockResolvedValue(settings) });

describe('loadGnssSettings', () => {
  it('uses the mock file source and the API sender without a settings file', async () => {
    const settings = await loadGnssSettings(receiverWith(null));
    expect(settings).toMatchObject({ source: 'mock-file', sender: 'api', baudRate: 19200, isFromFile: false });
    expect(settings.scheduleTimes).toBeUndefined();
  });

  it('applies valid overrides', async () => {
    const text = JSON.stringify({
      source: 'serial', port: 'COM4', baudRate: 38400, sender: 'mock', scheduleTimes: ['16:30'],
    });
    await expect(loadGnssSettings(receiverWith(text))).resolves.toMatchObject({
      source: 'serial', port: 'COM4', baudRate: 38400, sender: 'mock', scheduleTimes: ['16:30'], isFromFile: true,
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
