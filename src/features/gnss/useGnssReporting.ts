import { useCallback, useEffect, useRef } from 'react';
import gnssReceiver from '../../native/GnssReceiver';
import subscribeToAppResume from '../../native/subscribeToAppResume';
import createMockGnssSender from '../../services/mockGnssSender';
import type { PairedDevice } from '../pairing/pairingSchema';
import type { GnssTrigger } from './buildGnssPayload';
import getNextScheduledTime from './getNextScheduledTime';
import type { GnssSettings } from './gnssSettingsSchema';
import loadGnssSettings from './loadGnssSettings';
import takeGnssReading from './takeGnssReading';
import useGnssStore from './useGnssStore';

// setTimeout can fire a little early; never re-arm for the time just handled.
const RE_ARM_MARGIN_MS = 1000;

// Takes a GNSS reading when a remote session starts and at each scheduled
// time (machine local time), and sends it with the mock sender for now.
// Settings are read once per pairing; restart the app after editing them.
const useGnssReporting = (device: PairedDevice, activeSessionId: string | undefined) => {
  const settings = useRef<Promise<GnssSettings>>(undefined);
  const mockIndex = useRef(0);
  const reportedSessionId = useRef<string>(undefined);

  const getSettings = useCallback(() => {
    settings.current ??= loadGnssSettings(gnssReceiver).then(loaded => {
      useGnssStore.setState({
        source: loaded.source,
        scheduleTimes: loaded.scheduleTimes,
        hasInvalidSettings: loaded.hasInvalidFile,
      });
      return loaded;
    });
    return settings.current;
  }, []);

  const run = useCallback(async (trigger: GnssTrigger, remoteSessionId?: string) => {
    const loaded = await getSettings();
    const result = await takeGnssReading({
      device,
      trigger,
      remoteSessionId,
      settings: loaded,
      receiver: gnssReceiver,
      send: createMockGnssSender(loaded.simulateSendFailure),
      mockIndex: mockIndex.current++,
      now: () => new Date(),
    });
    useGnssStore.setState({ lastResult: result });
  }, [device, getSettings]);

  useEffect(() => {
    let isStopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = async (after = new Date()) => {
      const { scheduleTimes } = await getSettings();
      if (isStopped) return;
      clearTimeout(timer);
      const next = getNextScheduledTime(after, scheduleTimes);
      useGnssStore.setState({ nextScheduledAt: next?.toISOString() });
      if (!next) return;
      timer = setTimeout(() => {
        run('schedule');
        arm(new Date(Math.max(Date.now(), next.getTime()) + RE_ARM_MARGIN_MS));
      }, Math.max(0, next.getTime() - Date.now()));
    };
    arm();
    // Re-arm after sleep or a clock change; a time missed while asleep is skipped.
    const unsubscribe = subscribeToAppResume(() => { arm(); });
    return () => {
      isStopped = true;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [getSettings, run]);

  useEffect(() => {
    if (!activeSessionId || reportedSessionId.current === activeSessionId) return;
    reportedSessionId.current = activeSessionId;
    run('session_start', activeSessionId);
  }, [activeSessionId, run]);
};

export default useGnssReporting;
