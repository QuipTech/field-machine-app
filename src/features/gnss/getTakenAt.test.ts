import getTakenAt from './getTakenAt';

describe('getTakenAt', () => {
  it('combines the GGA time with the tablet UTC date', () => {
    expect(getTakenAt('21:05:00.25', new Date('2026-12-18T21:05:01Z'))).toBe('2026-12-18T21:05:00.250Z');
  });

  it('moves across midnight in either direction', () => {
    expect(getTakenAt('23:59:59.00', new Date('2026-12-19T00:00:01Z'))).toBe('2026-12-18T23:59:59.000Z');
    expect(getTakenAt('00:00:01.00', new Date('2026-12-18T23:59:59Z'))).toBe('2026-12-19T00:00:01.000Z');
  });

  it('falls back to the tablet clock for an unexpected time', () => {
    expect(getTakenAt('bad', new Date('2026-12-18T21:05:01Z'))).toBe('2026-12-18T21:05:01.000Z');
  });
});
