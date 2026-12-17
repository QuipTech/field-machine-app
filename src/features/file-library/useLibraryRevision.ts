import { create } from 'zustand';

// Bumped when a file arrives or is sent, so every file list reloads.
const useLibraryRevision = create<{ revision: number; bump: () => void }>(set => ({
  revision: 0,
  bump: () => set(state => ({ revision: state.revision + 1 })),
}));

export default useLibraryRevision;
