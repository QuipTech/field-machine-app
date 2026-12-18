import gnssApi from './gnssApi';

const respond = (status: number, body: unknown = {}) =>
  jest.fn().mockResolvedValue({ ok: status >= 200 && status < 300, status, json: async () => body });

describe('gnssApi', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('reads the organisation schedule with the device token', async () => {
    const fetchMock = respond(200, { gnss_schedule_times: ['07:00', '15:00'] });
    globalThis.fetch = fetchMock;
    await expect(gnssApi.getSchedule('token')).resolves.toEqual(['07:00', '15:00']);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.quiptechfield.com.au/mc/device/gnss/schedule');
    expect(init).toMatchObject({ method: 'GET', headers: { Authorization: 'Bearer token' } });
  });

  it('rejects an invalid schedule and a failed request', async () => {
    globalThis.fetch = respond(200, { gnss_schedule_times: ['7am'] });
    await expect(gnssApi.getSchedule('token')).rejects.toThrow();
    globalThis.fetch = respond(500);
    await expect(gnssApi.putDuty('token', 'on_duty')).rejects.toThrow('HTTP 500');
  });

  it('sends the time zone and duty status as JSON', async () => {
    const fetchMock = respond(200);
    globalThis.fetch = fetchMock;
    await gnssApi.putTimezone('token', 'Australia/Brisbane');
    await gnssApi.putDuty('token', 'off_duty');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/mc\/device\/gnss\/timezone$/);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'PUT', body: '{"timezone":"Australia/Brisbane"}' });
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'PUT', body: '{"dutyStatus":"off_duty"}' });
  });
});
