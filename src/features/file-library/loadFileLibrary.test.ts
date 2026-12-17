import loadFileLibrary from './loadFileLibrary';
import sentFileHistory from '../portal-transfer/sentFileHistory';

jest.mock('../../native/FileLibrary', () => ({
  listLibrary: jest.fn().mockResolvedValue([
    { name: 'plan.pdf', sizeBytes: 10, modifiedAt: 1000, direction: 'sent' },
    { name: 'site.dxf', sizeBytes: 20, modifiedAt: 3000, direction: 'received' },
  ]),
}));
jest.mock('../portal-transfer/sentFileHistory', () => ({ read: jest.fn() }));

test('lists newest first and adds only uploads that have no saved copy', async () => {
  jest.mocked(sentFileHistory.read).mockResolvedValue([
    { id: '1', fileName: 'plan.pdf', uploadedAt: '1970-01-01T00:00:01.000Z' },
    { id: '2', fileName: 'old.pdf', uploadedAt: '1970-01-01T00:00:02.000Z' },
  ]);
  const files = await loadFileLibrary('scope', 'Machine');
  expect(files.map(file => file.name)).toEqual(['site.dxf', 'old.pdf', 'plan.pdf']);
});
