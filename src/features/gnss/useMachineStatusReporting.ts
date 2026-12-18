import { useEffect } from 'react';
import gnssApi from '../../services/gnssApi';
import useConnectionStore from '../connection/useConnectionStore';
import type { PairedDevice } from '../pairing/pairingSchema';
import reportMachineStatus from './reportMachineStatus';

// Each time the tablet connects to FIELD, send the machine's time zone and
// mark it on duty. FIELD marks a machine offline itself, since a tablet that
// has lost its connection cannot report that.
const useMachineStatusReporting = (device: PairedDevice) => {
  const isConnected = useConnectionStore(state => state.status === 'connected');
  const { deviceToken } = device;
  useEffect(() => {
    if (!isConnected) return;
    reportMachineStatus(gnssApi, deviceToken, 'on_duty');
  }, [deviceToken, isConnected]);
};

export default useMachineStatusReporting;
