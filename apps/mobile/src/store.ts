import { create } from 'zustand';
import { settings as readSettings, updateSettings, type Settings } from './repository';

export const useApp = create<{ settings: Settings | null; revision: number; epoch: number }>(() => ({
  settings: null, revision: 0, epoch: 0,
}));

export async function loadSettings() {
  const settings = await readSettings();
  useApp.setState({ settings });
}

export async function changeSettings(changes: Parameters<typeof updateSettings>[0]) {
  await updateSettings(changes);
  await loadSettings();
}

export function invalidate() {
  useApp.setState(({ revision }) => ({ revision: revision + 1 }));
}
