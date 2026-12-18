const environment = {
  apiBaseUrl: 'https://api.quiptechfield.com.au',
  name: 'production',
  // Shown next to the app name on test builds only; empty for production.
  badge: '',
  pairingPath: '/mc/device/pair',
  sessionPath: '/mc/device/session',
  // Device-token endpoints for GNSS readings, schedule, time zone and duty.
  gnssPath: '/mc/device/gnss',
  socketNamespace: '/machine-app',
  socketPath: '/socket.io',
  secureStorageKey: 'pairing.production.v1',
  // Android keeps the FIELD ID access record here; allowlisted in SecureStoreModule.kt.
  accessStorageKey: 'field-access.production.v1',
};

export default environment;
