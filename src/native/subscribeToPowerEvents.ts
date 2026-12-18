// Shared contract: tells the app that the tablet is about to sleep or shut
// down (or sign out), or has woken up. The handler's promise is awaited
// (briefly) before Windows continues. Only the Windows host implements it;
// elsewhere this does nothing yet.

export type PowerEvent = 'suspend' | 'shutdown' | 'resume';

export type PowerEventHandler = (event: PowerEvent) => Promise<void>;

const subscribeToPowerEvents = (_handler: PowerEventHandler) => () => undefined;

export default subscribeToPowerEvents;
