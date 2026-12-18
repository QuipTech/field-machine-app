import { useEffect } from 'react';
import subscribeToPowerEvents from '../../native/subscribeToPowerEvents';
import gnssApi from '../../services/gnssApi';
import getMachineTimezone from '../../utils/getMachineTimezone';
import useConnectionStore from '../connection/useConnectionStore';
import type { PairedDevice } from '../pairing/pairingSchema';
import reportMachineStatus from './reportMachineStatus';

// Work starts when the tablet connects to FIELD or wakes up: send the time
// zone and on_duty. Before Windows sleeps, shuts down or signs out (the app
// itself has no Exit; closing hides it to the tray), send off_duty. This is
// best effort: Windows allows only a few seconds. "offline" (machine out of
// use for repair) is not set from the tablet yet; a Portal admin can set it.
const useMachineStatusReporting = (device: PairedDevice) => {
  const isConnected = useConnectionStore(state => state.status === 'connected');
  const { deviceToken } = device;

  useEffect(() => {
    if (!isConnected) return;
    reportMachineStatus(gnssApi, deviceToken, 'on_duty', getMachineTimezone());
  }, [deviceToken, isConnected]);

  useEffect(() => subscribeToPowerEvents(event => (event === 'resume'
    ? reportMachineStatus(gnssApi, deviceToken, 'on_duty', getMachineTimezone())
    : reportMachineStatus(gnssApi, deviceToken, 'off_duty'))), [deviceToken]);
};

export default useMachineStatusReporting;
