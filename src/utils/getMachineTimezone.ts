// The tablet's IANA time zone, such as "Australia/Perth", or undefined when
// the runtime cannot tell (it may report only "UTC" or an offset).
const getMachineTimezone = (): string | undefined => {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return typeof zone === 'string' && zone.includes('/') ? zone : undefined;
};

export default getMachineTimezone;
