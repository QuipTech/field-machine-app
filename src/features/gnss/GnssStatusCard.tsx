import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import styles from '../../components/workspaceStyles';
import { colors } from '../../config/colors';
import describeGnssResult from './describeGnssResult';
import useGnssStore from './useGnssStore';

const SOURCE_TEXT = { 'mock-file': 'Test file (gnss-mock.nmea)', serial: 'Receiver COM port' };
const SENDER_TEXT = { api: 'FIELD', mock: 'test log (gnss-mock-sent.jsonl)' };
const ORIGIN_TEXT = { portal: 'Portal schedule', tablet: 'tablet test settings', default: 'default, Portal unreachable' };

// Shows where readings come from, when the next scheduled one is due, and
// the outcome of the last reading.
const GnssStatusCard = () => {
  const { source, sender, scheduleTimes, scheduleOrigin, nextScheduledAt, hasInvalidSettings, lastResult } = useGnssStore();
  const last = lastResult ? describeGnssResult(lastResult) : undefined;
  return (
    <View style={styles.card}>
      <Text style={styles.heading}>Machine position (GNSS)</Text>
      <Text style={styles.body}>
        A reading is taken when a remote session starts and daily at {scheduleTimes.join(', ') || '—'} (tablet time
        {scheduleOrigin ? `, ${ORIGIN_TEXT[scheduleOrigin]}` : ''}).
      </Text>
      {source && sender && <Text style={styles.body}>Source: {SOURCE_TEXT[source]} · Sent to: {SENDER_TEXT[sender]}</Text>}
      {nextScheduledAt && (
        <Text style={styles.body}>Next scheduled reading: {new Date(nextScheduledAt).toLocaleString()}</Text>
      )}
      {hasInvalidSettings && (
        <Text style={[styles.body, styles.error]}>gnss-settings.json is invalid and was ignored.</Text>
      )}
      {last ? (
        <View style={local.lastReading}>
          <Text style={styles.fileName}>{last.heading}</Text>
          {last.lines.map(line => <Text key={line} style={styles.body}>{line}</Text>)}
        </View>
      ) : <Text style={styles.body}>No reading taken yet.</Text>}
    </View>
  );
};

const local = StyleSheet.create({
  lastReading: { borderTopWidth: 1, borderColor: colors.border, paddingVertical: 12 },
});

export default GnssStatusCard;
