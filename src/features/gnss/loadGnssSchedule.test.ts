import type { GnssSettings } from './gnssSettingsSchema';
import loadGnssSchedule from './loadGnssSchedule';

const settings: GnssSettings = {
  source: 'mock-file', sender: 'api', baudRate: 19200,
  simulateSendFailure: false, isFromFile: false, hasInvalidFile: false,
};

describe('loadGnssSchedule', () => {
  it('uses the Portal schedule', async () => {
    const fetchTimes = jest.fn().mockResolvedValue(['06:30', '14:00']);
    await expect(loadGnssSchedule(settings, fetchTimes, undefined))
      .resolves.toEqual({ times: ['06:30', '14:00'], origin: 'portal' });
  });

  it('lets the tablet settings file override the Portal', async () => {
    const fetchTimes = jest.fn();
    await expect(loadGnssSchedule({ ...settings, scheduleTimes: ['16:30'] }, fetchTimes, undefined))
      .resolves.toEqual({ times: ['16:30'], origin: 'tablet' });
    expect(fetchTimes).not.toHaveBeenCalled();
  });

  it('keeps the last Portal schedule, then the default, when FIELD is unreachable', async () => {
    const fetchTimes = jest.fn().mockRejectedValue(new Error('offline'));
    const last = { times: ['06:30'], origin: 'portal' as const };
    await expect(loadGnssSchedule(settings, fetchTimes, last)).resolves.toBe(last);
    await expect(loadGnssSchedule(settings, fetchTimes, undefined))
      .resolves.toEqual({ times: ['07:00', '15:00'], origin: 'default' });
  });
});
