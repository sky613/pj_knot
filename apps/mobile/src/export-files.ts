import { randomUUID } from 'expo-crypto';
import { File, Paths } from 'expo-file-system';

const prefix = 'knot-export-';

export function newExportFile() {
  return new File(Paths.cache, prefix + randomUUID() + '.json');
}

export function removeExportFiles() {
  for (const item of Paths.cache.list()) {
    if (item instanceof File && item.name.startsWith(prefix) && item.extension === '.json') item.delete();
  }
}
