import { z } from 'zod';
import getLtscWebView from './ltscWebView';
import type { PowerEventHandler } from './subscribeToPowerEvents';

const eventSchema = z.object({
  type: z.literal('field-power'),
  event: z.enum(['suspend', 'shutdown', 'resume']),
});

// The Windows host posts { type: "field-power" } and, for suspend and
// shutdown, waits a few seconds for { type: "field-power-ack" } so the
// handler can finish its request before the tablet sleeps or shuts down.
const subscribeToPowerEvents = (handler: PowerEventHandler) => {
  const view = getLtscWebView();
  if (!view) return () => undefined;
  const onMessage = (message: { data: unknown }) => {
    const parsed = eventSchema.safeParse(message.data);
    if (!parsed.success) return;
    const { event } = parsed.data;
    handler(event).catch(() => undefined).finally(() => {
      if (event === 'resume') return;
      try {
        view.send({ type: 'field-power-ack', event });
      } catch {
        // The host stops waiting by itself after its timeout.
      }
    });
  };
  view.subscribe('message', onMessage);
  return () => view.unsubscribe('message', onMessage);
};

export default subscribeToPowerEvents;
