const HALF_DAY_MS = 12 * 60 * 60 * 1000;
const DAY_MS = 2 * HALF_DAY_MS;

// GGA carries only the UTC time of day ("hh:mm:ss.ss"). Combines it with the
// UTC date of the tablet clock, moving a day either way when the receiver's
// time is across midnight from the tablet's (for example 23:59:59 at 00:00:01).
const getTakenAt = (utcTime: string, readAt: Date): string => {
  const match = utcTime.match(/^(\d{2}):(\d{2}):(\d{2})(\.\d+)?$/);
  if (!match) return readAt.toISOString();
  const [, hours, minutes, seconds, fraction] = match;
  const milliseconds = Math.round(Number(fraction ?? 0) * 1000);
  let taken = Date.UTC(readAt.getUTCFullYear(), readAt.getUTCMonth(), readAt.getUTCDate(),
    Number(hours), Number(minutes), Number(seconds), milliseconds);
  if (taken - readAt.getTime() > HALF_DAY_MS) taken -= DAY_MS;
  if (readAt.getTime() - taken > HALF_DAY_MS) taken += DAY_MS;
  return new Date(taken).toISOString();
};

export default getTakenAt;
