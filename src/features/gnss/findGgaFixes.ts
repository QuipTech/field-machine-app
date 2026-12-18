import parseGga, { type GgaFix } from './parseGga';

// Returns every valid GGA fix in a block of NMEA text, oldest first. Other
// sentence types and corrupt lines are ignored.
const findGgaFixes = (text: string): GgaFix[] =>
  text
    .split(/\r?\n/)
    .map(parseGga)
    .filter((fix): fix is GgaFix => fix !== null);

export default findGgaFixes;
