import reportMachineStatus from './reportMachineStatus';

describe('reportMachineStatus', () => {
  it('sends the time zone and duty status', async () => {
    const api = { putTimezone: jest.fn().mockResolvedValue(undefined), putDuty: jest.fn().mockResolvedValue(undefined) };
    await reportMachineStatus(api, 'token', 'on_duty', 'Australia/Brisbane');
    expect(api.putTimezone).toHaveBeenCalledWith('token', 'Australia/Brisbane');
    expect(api.putDuty).toHaveBeenCalledWith('token', 'on_duty');
  });

  it('still sends duty when the time zone request fails', async () => {
    const api = { putTimezone: jest.fn().mockRejectedValue(new Error('offline')),
      putDuty: jest.fn().mockResolvedValue(undefined) };
    await expect(reportMachineStatus(api, 'token', 'on_duty', 'Australia/Perth')).resolves.toBeUndefined();
    expect(api.putDuty).toHaveBeenCalled();
  });
});
