import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import styles from '../../components/workspaceStyles';
import native from '../../native/FileLibrary';
import FileRow from './FileRow';
import loadFileLibrary, { type LibraryFile } from './loadFileLibrary';
import useLibraryRevision from './useLibraryRevision';

interface Props {
  scope: string;
  machine: string;
  limit?: number;
}

const FileList = ({ scope, machine, limit }: Props) => {
  const revision = useLibraryRevision(state => state.revision);
  const [files, setFiles] = useState<LibraryFile[]>();
  const [error, setError] = useState('');

  useEffect(() => {
    let isCurrent = true;
    loadFileLibrary(scope, machine).then(
      loaded => {
        if (isCurrent) {
          setFiles(loaded);
          setError('');
        }
      },
      () => {
        if (isCurrent) {
          setError('Could not load the file list.');
        }
      },
    );
    return () => { isCurrent = false; };
  }, [scope, machine, revision]);

  const run = async (action: () => Promise<void>) => {
    setError('');
    try {
      await action();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not open it.');
    }
  };
  const openFile = native?.openLibraryFile;
  const openFolder = native?.openFolder;

  const renderSection = (direction: LibraryFile['direction'], title: string) => {
    const section = files?.filter(file => file.direction === direction);
    return (
      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.fileName}>{title} · {section?.length ?? 0}</Text>
        {section?.length === 0 && <Text style={styles.body}>No {direction} files yet.</Text>}
        {section?.slice(0, limit).map((file, index) => (
          <FileRow
            key={`${file.name}/${index}`}
            file={file}
            onOpen={openFile && file.sizeBytes !== undefined
              ? () => run(() => openFile(scope, machine, direction, file.name))
              : undefined}
          />
        ))}
      </View>
    );
  };

  return (
    <View>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {renderSection('received', 'Received from Portal')}
      {renderSection('sent', 'Sent to Portal')}
      {openFolder && (
        <View style={styles.section}>
          <ActionButton title="Open folder" onPress={() => run(() => openFolder(scope, machine))} />
        </View>
      )}
    </View>
  );
};

export default FileList;
