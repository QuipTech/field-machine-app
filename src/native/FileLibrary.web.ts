import { z } from 'zod';
import type { NativeFileLibrary } from './FileLibrary';
import ltscNativeRequest from './ltscNativeRequest';

const fileLibrary: NativeFileLibrary = {
  listLibrary: (scope, machine) =>
    ltscNativeRequest('field-design', 'listLibrary', z.array(z.unknown()), { scope, machine }, 120000),
  keepSent: async (scope, transferId, machine) => {
    await ltscNativeRequest('field-design', 'keepSent', z.null(), { scope, transferId, machine }, 120000);
  },
  openLibraryFile: async (scope, machine, direction, name) => {
    await ltscNativeRequest('field-design', 'openLibraryFile', z.null(), { scope, machine, direction, name });
  },
  openFolder: async (scope, machine) => {
    await ltscNativeRequest('field-design', 'openLibrary', z.null(), { scope, machine });
  },
};

export default fileLibrary;
