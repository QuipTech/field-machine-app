import gnssConfig from '../../config/gnss';
import type { NativeGnssReceiver, PortReadStatus } from '../../native/GnssReceiver';
import findGgaFixes from './findGgaFixes';

export interface PortCheck {
  port: string;
  status: PortReadStatus;
  hasGga: boolean;
  sample?: string;
}

// Tries each COM port in turn. Run it with GradeMetrix open and again with it
// closed: "busy" while open means the port cannot be shared.
const checkGnssPorts = async (receiver: NativeGnssReceiver, baudRate: number = gnssConfig.defaultBaudRate) => {
  const ports = await receiver.listPorts();
  const checks: PortCheck[] = [];
  for (const port of ports) {
    const result = await receiver.readPort(port, baudRate, gnssConfig.portReadTimeoutMs)
      .catch(() => ({ status: 'error' as const, text: '' }));
    const fixes = findGgaFixes(result.text);
    checks.push({ port, status: result.status, hasGga: fixes.length > 0, sample: fixes[0]?.sentence });
  }
  return checks;
};

export default checkGnssPorts;
