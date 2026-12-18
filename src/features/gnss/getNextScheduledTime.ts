// Returns the next moment, after `now`, that matches one of the daily "HH:MM"
// times in the machine's local time zone.
const getNextScheduledTime = (now: Date, times: readonly string[]): Date | null => {
  let next: Date | null = null;
  for (const time of times) {
    const match = time.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
    if (!match) continue;
    const candidate = new Date(now);
    candidate.setHours(Number(match[1]), Number(match[2]), 0, 0);
    if (candidate.getTime() <= now.getTime()) {
      candidate.setDate(candidate.getDate() + 1);
    }
    if (!next || candidate.getTime() < next.getTime()) {
      next = candidate;
    }
  }
  return next;
};

export default getNextScheduledTime;
