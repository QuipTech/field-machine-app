import { z } from 'zod';
import native from '../../native/FileLibrary';
import sentFileHistory from '../portal-transfer/sentFileHistory';

const fileSchema = z.object({
  name: z.string().min(1),
  sizeBytes: z.number().nonnegative().optional(),
  modifiedAt: z.number(),
  direction: z.enum(['received', 'sent']),
});

export type LibraryFile = z.infer<typeof fileSchema>;

// Newest first. Uploads recorded before copies were kept appear without a size.
const loadFileLibrary = async (scope: string, machine: string): Promise<LibraryFile[]> => {
  const saved = native ? z.array(fileSchema).parse(await native.listLibrary(scope, machine)) : [];
  const receipts = await sentFileHistory.read(scope).catch(() => []);
  const copies = new Set(saved.filter(file => file.direction === 'sent').map(file => file.name));
  const older = receipts.filter(receipt => !copies.has(receipt.fileName)).map(receipt => ({
    name: receipt.fileName,
    modifiedAt: Date.parse(receipt.uploadedAt),
    direction: 'sent' as const,
  }));
  return [...saved, ...older].sort((first, second) => second.modifiedAt - first.modifiedAt);
};

export default loadFileLibrary;
