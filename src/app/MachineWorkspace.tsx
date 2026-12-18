import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import ActionButton from '../components/ActionButton';
import useConnectionStore from '../features/connection/useConnectionStore';
import FilesCard from '../features/file-library/FilesCard';
import type useDesignDelivery from '../features/design-delivery/useDesignDelivery';
import usePairingStore from '../features/pairing/usePairingStore';
import type { PairedDevice } from '../features/pairing/pairingSchema';
import getTransferPairing from '../features/portal-transfer/getTransferPairing';
import PortalTransferPanel from '../features/portal-transfer/PortalTransferPanel';
import designStorage from '../native/DesignDelivery';
import portalTransfer from '../native/PortalTransfer';
import HomeScreen from '../screens/HomeScreen';
import SettingsScreen from '../screens/SettingsScreen';
import PhaseZeroScreen from '../screens/PhaseZeroScreen';
import useRemoteRequest from '../features/remote-support/useRemoteRequest';
import RemoteControlConsentPrompt from '../features/remote-support/RemoteControlConsentPrompt';
import RemoteRequestPrompt from '../features/remote-support/RemoteRequestPrompt';
import ScreenPeer, { supportsDesktopControl } from '../features/remote-support/ScreenPeer';
import useDesktopPanel from '../features/remote-support/useDesktopPanel';
import useDeliveryNotice from '../features/remote-support/useDeliveryNotice';
import useSessionPresence from '../features/remote-support/useSessionPresence';
import useGnssReporting from '../features/gnss/useGnssReporting';
import useMachineStatusReporting from '../features/gnss/useMachineStatusReporting';
import RemoteSupportScreen from '../screens/RemoteSupportScreen';
import styles from '../components/workspaceStyles';
import environment from '../config/environment';

const TABS = ['Home', 'Files', 'Remote Support', 'Settings'] as const;
type Tab = typeof TABS[number];

const CONNECTION_LABELS = {
  idle: 'Checking connection',
  validating: 'Verifying session',
  reconnecting: 'Reconnecting',
  connected: 'Connected',
};

interface Props {
  device: PairedDevice;
  delivery: ReturnType<typeof useDesignDelivery>;
}

const MachineWorkspace = ({ device, delivery }: Props) => {
  const [tab, setTab] = useState<Tab>('Home');
  const [focusedTab, setFocusedTab] = useState<Tab>();
  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = useState(false);
  const status = useConnectionStore(state => state.status);
  const isDisconnecting = usePairingStore(state => state.status === 'disconnecting');
  const remoteRequest = useRemoteRequest(device, !isDisconnecting);
  useDesktopPanel(device, remoteRequest.activeId, remoteRequest.onAction, remoteRequest.isRecordingExpected);
  const sharedSessionId = remoteRequest.activeId === remoteRequest.approvedId
    ? remoteRequest.activeId : undefined;
  useSessionPresence(sharedSessionId, id => remoteRequest.onAction(id, 'end'));
  useGnssReporting(device, remoteRequest.activeId);
  useMachineStatusReporting(device);
  const scope = getTransferPairing(device);
  const currentDelivery = delivery?.scope === scope ? delivery : undefined;
  useDeliveryNotice(currentDelivery?.projects);

  const deliveryMessage = currentDelivery?.message ?? (designStorage
    ? 'Checking saved projects…' : 'Install the latest FIELD Machine app to receive designs.');

  return (
    <View style={styles.shell}>
      <View style={styles.header}>
        <Text style={styles.brand}>FIELD MACHINE</Text>
        <Text style={styles.subtitle}>
          {device.machine.label}  ·  <Text style={status === 'connected' && styles.connected}>{CONNECTION_LABELS[status]}</Text>{environment.badge ? `  ·  ${environment.badge}` : ''}
        </Text>
      </View>
      <RemoteControlConsentPrompt />
      <RemoteRequestPrompt {...remoteRequest} supportsDesktopControl={supportsDesktopControl} />
      {remoteRequest.activeId &&
        remoteRequest.activeId === remoteRequest.approvedId && (
        <ScreenPeer
          key={remoteRequest.activeId}
          sessionId={remoteRequest.activeId}
          deviceToken={device.deviceToken}
          isConnected={status === 'connected'}
          canControl={remoteRequest.canControl}
          transferPairing={scope}
        />
      )}
      <View style={styles.content}>
        <View style={[styles.content, tab !== 'Files' && styles.hidden]}>
          <ScrollView contentContainerStyle={styles.page}>
            <Text accessibilityRole="header" style={styles.title}>Files</Text>
            {designStorage && (
              <FilesCard
                scope={scope}
                machine={device.machine.label}
                message={deliveryMessage}
              />
            )}
            {portalTransfer.isSupported && <PortalTransferPanel device={device} />}
            {!designStorage && !portalTransfer.isSupported &&
              <Text style={styles.body}>File transfer is not available on this device.</Text>}
          </ScrollView>
        </View>
        {tab === 'Settings' && isDiagnosticsOpen && (
          <>
            <ActionButton title="Back to settings" onPress={() => setIsDiagnosticsOpen(false)} />
            <PhaseZeroScreen />
          </>
        )}
        {tab === 'Settings' && !isDiagnosticsOpen && (
          <SettingsScreen onOpenDiagnostics={() => setIsDiagnosticsOpen(true)} />
        )}
        {(tab === 'Home' || tab === 'Remote Support') && (
          <ScrollView contentContainerStyle={styles.page}>
            {tab === 'Home' ? (
              <HomeScreen
                scope={scope}
                machineLabel={device.machine.label}
                connectionLabel={CONNECTION_LABELS[status]}
                isConnected={status === 'connected'}
                deliveryMessage={deliveryMessage}
                onOpenFiles={() => setTab('Files')}
                onOpenSupport={() => setTab('Remote Support')}
              />
            ) : <RemoteSupportScreen checkError={remoteRequest.checkError} />}
          </ScrollView>
        )}
      </View>
      <View accessibilityRole="tablist" style={styles.nav}>
        {TABS.map(item => (
          <Pressable
            key={item}
            accessibilityRole="tab"
            accessibilityLabel={item}
            accessibilityState={{ selected: item === tab, disabled: isDisconnecting }}
            disabled={isDisconnecting}
            onPress={() => setTab(item)}
            onFocus={() => setFocusedTab(item)}
            onBlur={() => setFocusedTab(undefined)}
            style={[styles.tab, item === tab && styles.tabActive, item === focusedTab && styles.tabFocus]}
          >
            <Text style={[styles.tabLabel, item === tab && styles.tabLabelActive]}>{item}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
};

export default MachineWorkspace;
