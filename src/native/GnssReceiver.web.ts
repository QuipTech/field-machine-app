import { z } from 'zod';
import type { NativeGnssReceiver } from './GnssReceiver';
import ltscNativeRequest from './ltscNativeRequest';
import getLtscWebView from './ltscWebView';

const service = 'field-gnss';
const portReadSchema = z.object({
  status: z.enum(['ok', 'busy', 'missing', 'error']),
  text: z.string().max(65536),
});

const gnssReceiver: NativeGnssReceiver | undefined = getLtscWebView() ? {
  readSettings: () => ltscNativeRequest(service, 'readSettings', z.string().nullable()),
  readMockFile: () => ltscNativeRequest(service, 'readMockFile', z.string().nullable()),
  listPorts: () => ltscNativeRequest(service, 'listPorts', z.array(z.string().regex(/^COM\d{1,3}$/))),
  readPort: (port, baudRate, timeoutMs) =>
    ltscNativeRequest(service, 'readPort', portReadSchema, { port, baudRate, timeoutMs }, timeoutMs + 5000),
  recordMockSend: async line => {
    await ltscNativeRequest(service, 'recordMockSend', z.null(), { line });
  },
} : undefined;

export default gnssReceiver;
