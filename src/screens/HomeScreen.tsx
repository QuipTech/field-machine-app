import { colors } from '../config/colors';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../components/ActionButton';
import styles from '../components/workspaceStyles';
import HomeDisconnect from '../features/pairing/HomeDisconnect';
import FileList from '../features/file-library/FileList';

interface Props {
  machineLabel: string;
  connectionLabel: string;
  isConnected: boolean;
  scope: string;
  deliveryMessage: string;
  onOpenFiles: () => void;
  onOpenSupport: () => void;
}

const homeStyles = StyleSheet.create({
  hero: { backgroundColor: colors.primary, borderRadius: 18, padding: 24 },
  machine: { color: colors.onPrimary, fontSize: 36, fontWeight: '800' },
  status: { color: colors.primaryLight, fontSize: 17, marginTop: 10 },
});

const HomeScreen = ({
  machineLabel, connectionLabel, isConnected, scope, deliveryMessage,
  onOpenFiles, onOpenSupport,
}: Props) => (
  <>
    <View style={homeStyles.hero}>
      <Text accessibilityRole="header" style={homeStyles.machine}>{machineLabel}</Text>
      <Text accessibilityLiveRegion="polite" style={[homeStyles.status, isConnected && styles.connected]}>
        {connectionLabel}
      </Text>
    </View>
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.heading}>Files</Text>
      <Text accessibilityLiveRegion="polite" style={styles.body}>{deliveryMessage}</Text>
      <FileList scope={scope} machine={machineLabel} limit={3} />
      <ActionButton title="Open files" onPress={onOpenFiles} />
    </View>
    <View style={styles.card}>
      <ActionButton title="Remote support" onPress={onOpenSupport} />
      <HomeDisconnect />
    </View>
  </>
);

export default HomeScreen;
