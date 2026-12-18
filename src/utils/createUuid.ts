// Returns a random RFC 4122 version 4 UUID. Uses crypto.randomUUID where the
// runtime has it (WebView2); Hermes on Android does not, so fall back to
// Math.random, which is enough for an idempotency key.
const createUuid = (): string => {
  const runtime: object = globalThis;
  const crypto = 'crypto' in runtime ? runtime.crypto : undefined;
  if (crypto && typeof crypto === 'object' && 'randomUUID' in crypto && typeof crypto.randomUUID === 'function') {
    const value: unknown = crypto.randomUUID();
    if (typeof value === 'string') return value;
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, character => {
    const random = Math.floor(Math.random() * 16);
    const digit = character === 'x' ? random : 8 + (random % 4);
    return digit.toString(16);
  });
};

export default createUuid;
