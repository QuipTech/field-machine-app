// Parses one NMEA 0183 GGA sentence (any talker, such as $GPGGA or $GNGGA).
// Field order: time, lat, N/S, lon, E/W, quality, satellites, HDOP, altitude,
// M, geoid separation, M, correction age, base station id.

export interface GgaFix {
  utcTime: string;
  latitude: number | null;
  longitude: number | null;
  heightMeters: number | null;
  geoidSeparationMeters: number | null;
  fixQuality: number;
  satellites: number;
  hdop: number | null;
  isRtkFixed: boolean;
  sentence: string;
}

// Only quality 4 (RTK Fixed) counts as good; 5 Float, 1/2 GPS and 0 are errors.
const RTK_FIXED_QUALITY = 4;
const SENTENCE_PATTERN = /^\$([A-Z]{2}GGA,[^*$]*)\*([0-9A-Fa-f]{2})$/;

const hasValidChecksum = (body: string, checksum: string) => {
  let value = 0;
  for (let index = 0; index < body.length; index++) {
    // NMEA defines the checksum as the XOR of every character in the body.
    // eslint-disable-next-line no-bitwise
    value ^= body.charCodeAt(index);
  }
  return value === parseInt(checksum, 16);
};

const toNumber = (field: string | undefined) => {
  if (!field) return null;
  const value = Number(field);
  return Number.isFinite(value) ? value : null;
};

// Converts ddmm.mmmm (or dddmm.mmmm) into signed decimal degrees.
const toDegrees = (field: string | undefined, hemisphere: string | undefined, degreeDigits: number) => {
  if (!field || field.length < degreeDigits + 2) return null;
  const degrees = toNumber(field.slice(0, degreeDigits));
  const minutes = toNumber(field.slice(degreeDigits));
  if (degrees === null || minutes === null || minutes >= 60) return null;
  const value = degrees + minutes / 60;
  if (hemisphere === 'S' || hemisphere === 'W') return -value;
  return hemisphere === 'N' || hemisphere === 'E' ? value : null;
};

const toUtcTime = (field: string | undefined) => {
  const match = field?.match(/^(\d{2})(\d{2})(\d{2}(?:\.\d+)?)$/);
  if (!match) return null;
  const [, hours, minutes, seconds] = match;
  return `${hours}:${minutes}:${seconds}`;
};

const parseGga = (line: string): GgaFix | null => {
  const sentence = line.trim();
  const match = sentence.match(SENTENCE_PATTERN);
  if (!match) return null;
  const [, body = '', checksum = ''] = match;
  if (!hasValidChecksum(body, checksum)) return null;
  const fields = body.split(',');
  const utcTime = toUtcTime(fields[1]);
  const fixQuality = toNumber(fields[6]);
  if (utcTime === null || fixQuality === null) return null;
  const latitude = toDegrees(fields[2], fields[3], 2);
  const longitude = toDegrees(fields[4], fields[5], 3);
  const hasPosition = fixQuality > 0 && latitude !== null && longitude !== null;
  return {
    utcTime,
    latitude: hasPosition ? latitude : null,
    longitude: hasPosition ? longitude : null,
    heightMeters: hasPosition ? toNumber(fields[9]) : null,
    geoidSeparationMeters: hasPosition ? toNumber(fields[11]) : null,
    fixQuality,
    satellites: toNumber(fields[7]) ?? 0,
    hdop: toNumber(fields[8]),
    isRtkFixed: hasPosition && fixQuality === RTK_FIXED_QUALITY,
    sentence,
  };
};

export default parseGga;
