import React from 'react';
import { Text, View } from 'react-native';
import styles from '../../components/workspaceStyles';
import FileList from './FileList';

interface Props {
  scope: string;
  machine: string;
  message: string;
}

const FilesCard = ({ scope, machine, message }: Props) => (
  <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.heading}>Received and sent files</Text>
    <Text accessibilityLiveRegion="polite" style={styles.body}>{message}</Text>
    <FileList scope={scope} machine={machine} />
  </View>
);

export default FilesCard;
