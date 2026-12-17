import { NativeModules, Platform } from 'react-native';

export interface NativeFileLibrary {
  // Saves newly received files, then lists every received and sent file.
  listLibrary: (scope: string, machine: string) => Promise<unknown>;
  // Call before the staged upload is removed.
  keepSent: (scope: string, transferId: string, machine: string) => Promise<void>;
  // LTSC only: shows the folder in Explorer.
  openFolder?: (scope: string, machine: string) => Promise<void>;
  // Opens one saved file with the app registered for its type.
  openLibraryFile?: (scope: string, machine: string, direction: string, name: string) => Promise<void>;
}

const module: Partial<NativeFileLibrary> | undefined = Platform.OS === 'android'
  ? NativeModules.FieldMachineDesignDelivery
  : undefined;

const native = module?.listLibrary ? module as NativeFileLibrary : undefined;

export default native;
