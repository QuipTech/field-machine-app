import React from 'react';
import { Switch, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import styles from '../../components/workspaceStyles';

interface ScreenShareControlsProps {
  phase: 'preparing' | 'ready' | 'capturing' | 'sharing';
  isMicrophoneShared: boolean;
  onMicrophoneChange: (isShared: boolean) => void;
  onShare: () => void;
  onStop: () => void;
}

const ScreenShareControls = ({
  phase, isMicrophoneShared, onMicrophoneChange, onShare, onStop,
}: ScreenShareControlsProps) => {
  if (phase !== 'ready' && phase !== 'sharing') return null;
  return (
    <>
      <View style={styles.row}>
        {/* Sharing starts by itself; this button is for after a failure or Stop. */}
        {phase === 'ready'
          ? <ActionButton title="Share screen" onPress={onShare} />
          : <ActionButton title="Stop sharing" variant="danger" onPress={onStop} />}
      </View>
      <View style={styles.row}>
        <Switch
          accessibilityLabel="Share microphone audio"
          value={isMicrophoneShared}
          onValueChange={onMicrophoneChange}
        />
        <Text style={styles.body}>Share microphone audio</Text>
      </View>
    </>
  );
};

export default ScreenShareControls;
