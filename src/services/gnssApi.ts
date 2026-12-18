import { z } from 'zod';
import environment from '../config/environment';
import type { GnssReadingBody } from '../features/gnss/buildGnssPayload';

export type DutyStatus = 'on_duty' | 'off_duty' | 'offline';

const scheduleSchema = z.object({
  gnss_schedule_times: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).max(12),
});

const TIMEOUT_MS = 15000;

// Sends one device-token request to /mc/device/gnss/{path}. Throws on a
// network error, a timeout or any non-2xx status.
const gnssRequest = async (token: string, method: 'GET' | 'POST' | 'PUT', path: string, body?: object) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${environment.apiBaseUrl}${environment.gnssPath}/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`GNSS request failed (HTTP ${response.status}).`);
    }
    return response;
  } finally {
    clearTimeout(timeout);
  }
};

const gnssApi = {
  // Idempotent on client_reading_id, so a timed-out send never duplicates.
  postReading: async (token: string, body: GnssReadingBody) => {
    await gnssRequest(token, 'POST', 'readings', body);
  },
  getSchedule: async (token: string) => {
    const response = await gnssRequest(token, 'GET', 'schedule');
    return scheduleSchema.parse(await response.json()).gnss_schedule_times;
  },
  putTimezone: async (token: string, timezone: string) => {
    await gnssRequest(token, 'PUT', 'timezone', { timezone });
  },
  putDuty: async (token: string, status: DutyStatus) => {
    await gnssRequest(token, 'PUT', 'duty', { dutyStatus: status });
  },
};

export default gnssApi;
