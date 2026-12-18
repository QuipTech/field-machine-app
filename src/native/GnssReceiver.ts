// Shared contract for reading NMEA output from a machine's GNSS receiver.
// Windows implements it in GnssReceiver.web.ts (WebView2 host bridge).
// Android (Stonex, SatLab) is not implemented yet, so it is undefined here.

export type PortReadStatus = 'ok' | 'busy' | 'missing' | 'error';

export interface PortReadResult {
  status: PortReadStatus;
  text: string;
}

export interface NativeGnssReceiver {
  // Raw text of gnss-settings.json in the app data folder, or null.
  readSettings: () => Promise<string | null>;
  // Raw text of the test file gnss-mock.nmea in the app data folder, or null.
  readMockFile: () => Promise<string | null>;
  listPorts: () => Promise<string[]>;
  readPort: (port: string, baudRate: number, timeoutMs: number) => Promise<PortReadResult>;
  // Test sender only: appends one JSON line to gnss-mock-sent.jsonl.
  recordMockSend: (line: string) => Promise<void>;
}

const gnssReceiver: NativeGnssReceiver | undefined = undefined;

export default gnssReceiver;
