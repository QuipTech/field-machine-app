import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../config/colors';
import type { LibraryFile } from './loadFileLibrary';

interface Props {
  file: LibraryFile;
  onOpen?: () => void;
}

const formatSize = (bytes: number) => {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const rowStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderColor: colors.border, paddingVertical: 12 },
  details: { flex: 1, minWidth: 0 },
  name: { color: colors.text, fontSize: 17, fontWeight: '700' },
  meta: { color: colors.textSecondary, fontSize: 14, marginTop: 3 },
  tag: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, fontSize: 13, fontWeight: '700' },
  open: { minHeight: 44, minWidth: 88, justifyContent: 'center', alignItems: 'center', borderRadius: 8, backgroundColor: colors.primary },
  openLabel: { color: colors.onPrimary, fontSize: 15, fontWeight: '700' },
  received: { color: colors.success, backgroundColor: colors.successBg },
  sent: { color: colors.primaryDark, backgroundColor: colors.primaryLight },
});

const FileRow = ({ file, onOpen }: Props) => {
  const size = file.sizeBytes === undefined ? 'Size not saved' : formatSize(file.sizeBytes);
  const isReceived = file.direction === 'received';
  return (
    <View style={rowStyles.row}>
      <View style={rowStyles.details}>
        <Text style={rowStyles.name}>{file.name}</Text>
        <Text style={rowStyles.meta}>{size} · {new Date(file.modifiedAt).toLocaleString()}</Text>
      </View>
      <Text style={[rowStyles.tag, isReceived ? rowStyles.received : rowStyles.sent]}>
        {isReceived ? 'Received' : 'Sent'}
      </Text>
      {onOpen && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open ${file.name}`}
          style={rowStyles.open}
          onPress={onOpen}
        >
          <Text style={rowStyles.openLabel}>Open</Text>
        </Pressable>
      )}
    </View>
  );
};

export default FileRow;
