import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import { colors } from '../../config/colors';
import gnssReceiver from '../../native/GnssReceiver';
import checkGnssPorts, { type PortCheck } from './checkGnssPorts';

const STATUS_TEXT = {
  ok: 'opened',
  busy: 'BUSY (used by another program)',
  missing: 'not found',
  error: 'could not be opened',
};

const describe = (check: PortCheck) =>
  `${check.port}: ${STATUS_TEXT[check.status]}${check.status === 'ok' ? (check.hasGga ? ', GGA received' : ', no GGA seen') : ''}`;

// Diagnostics card answering: can the app read the receiver port while
// GradeMetrix is running?
const GnssPortCheck = () => {
  const [isBusy, setIsBusy] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  if (!gnssReceiver) return null;
  const receiver = gnssReceiver;
  const run = async () => {
    setIsBusy(true);
    setLines(['Checking COM ports…']);
    try {
      const checks = await checkGnssPorts(receiver);
      setLines(checks.length === 0 ? ['No COM ports found.']
        : checks.flatMap(check => [describe(check), ...(check.sample ? [`  ${check.sample}`] : [])]));
    } catch {
      setLines(['The port check could not run.']);
    } finally {
      setIsBusy(false);
    }
  };
  return (
    <View style={styles.card}>
      <Text style={styles.title}>GNSS receiver port</Text>
      <Text style={styles.text}>
        Lists COM ports and tries to read NMEA GGA from each for a few seconds. Run once with GradeMetrix open and once with it closed.
      </Text>
      <ActionButton title="Test GNSS port" disabled={isBusy} onPress={() => { run(); }} />
      {lines.map(line => <Text key={line} selectable style={styles.text}>{line}</Text>)}
    </View>
  );
};

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 24, marginBottom: 20 },
  title: { fontSize: 20, fontWeight: '700', color: colors.primaryDark, marginBottom: 10 },
  text: { fontSize: 16, lineHeight: 24, marginTop: 8, color: colors.textSecondary },
});

export default GnssPortCheck;
