import { useCallback, useEffect, useRef } from 'react';
import gnssReceiver from '../../native/GnssReceiver';
import subscribeToAppResume from '../../native/subscribeToAppResume';
import createGnssSender from '../../services/createGnssSender';
import gnssApi from '../../services/gnssApi';
import createUuid from '../../utils/createUuid';
import type { PairedDevice } from '../pairing/pairingSchema';
import type { GnssTrigger } from './buildGnssPayload';
import getNextScheduledTime from './getNextScheduledTime';
import type { GnssSettings } from './gnssSettingsSchema';
import loadGnssSchedule, { type GnssSchedule } from './loadGnssSchedule';
import loadGnssSettings from './loadGnssSettings';
import takeGnssReading from './takeGnssReading';
import useGnssStore from './useGnssStore';

// setTimeout can fire a little early; never re-arm for the time just handled.
const RE_ARM_MARGIN_MS = 1000;

// Takes a GNSS reading when a remote session starts and at each scheduled
// time (machine local time), and sends it to FIELD (or the test sender).
// The settings file is read once per pairing; restart the app after editing
// it. The Portal schedule is fetched again on every re-arm and app resume.
const useGnssReporting = (device: PairedDevice, activeSessionId: string | undefined) => {
  const { deviceToken } = device;
  const settings = useRef<Promise<GnssSettings>>(undefined);
  const lastPortal = useRef<GnssSchedule>(undefined);
  const mockIndex = useRef(0);
  const reportedSessionId = useRef<string>(undefined);

  const getSettings = useCallback(() => {
    settings.current ??= loadGnssSettings(gnssReceiver).then(loaded => {
      useGnssStore.setState({ source: loaded.source, sender: loaded.sender, hasInvalidSettings: loaded.hasInvalidFile });
      return loaded;
    });
    return settings.current;
  }, []);

  const run = useCallback(async (trigger: GnssTrigger) => {
    const loaded = await getSettings();
    const result = await takeGnssReading({
      trigger,
      settings: loaded,
      receiver: gnssReceiver,
      send: createGnssSender({ mode: loaded.sender, deviceToken, shouldFail: loaded.simulateSendFailure }),
      mockIndex: mockIndex.current++,
      now: () => new Date(),
      createId: createUuid,
    });
    useGnssStore.setState({ lastResult: result });
  }, [deviceToken, getSettings]);

  useEffect(() => {
    let isStopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = async (after = new Date()) => {
      const loaded = await getSettings();
      const schedule = await loadGnssSchedule(loaded, () => gnssApi.getSchedule(deviceToken), lastPortal.current);
      if (isStopped) return;
      if (schedule.origin === 'portal') lastPortal.current = schedule;
      clearTimeout(timer);
      const next = getNextScheduledTime(after, schedule.times);
      useGnssStore.setState({
        scheduleTimes: schedule.times,
        scheduleOrigin: schedule.origin,
        nextScheduledAt: next?.toISOString(),
      });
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
  }, [deviceToken, getSettings, run]);

  useEffect(() => {
    if (!activeSessionId || reportedSessionId.current === activeSessionId) return;
    reportedSessionId.current = activeSessionId;
    run('session_start');
  }, [activeSessionId, run]);
};

export default useGnssReporting;
