import getNextScheduledTime from './getNextScheduledTime';

const at = (hours: number, minutes: number, day = 18) => new Date(2026, 11, day, hours, minutes, 0, 0);

describe('getNextScheduledTime', () => {
  const times = ['07:00', '15:00'];

  it('picks the next time later today', () => {
    expect(getNextScheduledTime(at(6, 0), times)).toEqual(at(7, 0));
    expect(getNextScheduledTime(at(7, 0), times)).toEqual(at(15, 0));
  });

  it('rolls over to tomorrow after the last time', () => {
    expect(getNextScheduledTime(at(16, 0), times)).toEqual(at(7, 0, 19));
  });

  it('ignores invalid times and returns null when none are valid', () => {
    expect(getNextScheduledTime(at(6, 0), ['25:00', '7:00', '08:30'])).toEqual(at(8, 30));
    expect(getNextScheduledTime(at(6, 0), ['bad'])).toBeNull();
  });
});
