import parseGga from './parseGga';

const RTK_FIXED = '$GPGGA,210500.00,2728.1234567,S,15301.7654321,E,4,14,0.7,32.415,M,40.120,M,1.0,0001*61';
const RTK_FLOAT = '$GNGGA,210501.00,2728.1235012,S,15301.7653987,E,5,11,0.9,32.502,M,40.120,M,2.0,0001*77';
const NO_FIX = '$GPGGA,210505.00,,,,,0,00,99.9,,M,,M,,*5C';

describe('parseGga', () => {
  it('reads an RTK Fixed sentence', () => {
    const fix = parseGga(RTK_FIXED);
    expect(fix).toMatchObject({
      utcTime: '21:05:00.00',
      fixQuality: 4,
      satellites: 14,
      hdop: 0.7,
      heightMeters: 32.415,
      geoidSeparationMeters: 40.12,
      isRtkFixed: true,
    });
    expect(fix?.latitude).toBeCloseTo(-27.468724278, 8);
    expect(fix?.longitude).toBeCloseTo(153.029423868, 8);
  });

  it('treats RTK Float and GPS fixes as RTK errors', () => {
    expect(parseGga(RTK_FLOAT)?.isRtkFixed).toBe(false);
    expect(parseGga(RTK_FLOAT)?.fixQuality).toBe(5);
  });

  it('keeps a no-fix sentence without a position', () => {
    expect(parseGga(NO_FIX)).toMatchObject({ fixQuality: 0, latitude: null, longitude: null, isRtkFixed: false });
  });

  it('rejects a bad checksum, other sentences and garbage', () => {
    expect(parseGga(RTK_FIXED.replace('*61', '*62'))).toBeNull();
    expect(parseGga('$GPRMC,210501.50,A,2728.1235500,S,15301.7653500,E,0.02,0.0,181226,,,D*73')).toBeNull();
    expect(parseGga('hello')).toBeNull();
    expect(parseGga(RTK_FIXED.replace(',S,', ',X,').replace('*61', '*7C'))).toBeNull();
  });
});
