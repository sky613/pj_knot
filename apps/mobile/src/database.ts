import { getRandomBytesAsync } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { deleteDatabaseAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { schema } from './schema';

const databaseName = 'knot.db';
const keyName = 'knot.sqlcipher.v1';
const resetName = 'knot.reset.pending';
let opened: SQLiteDatabase | undefined;
let pending: Promise<unknown> = Promise.resolve();

export function exclusive<T>(operation: () => Promise<T>): Promise<T> {
  const result = pending.then(operation);
  pending = result.catch(() => {});
  return result;
}

export async function eraseDatabase() {
  await SecureStore.setItemAsync(resetName, '1');
  await opened?.closeAsync();
  opened = undefined;
  await deleteDatabaseAsync(databaseName);
  await SecureStore.deleteItemAsync(keyName);
  await SecureStore.deleteItemAsync(resetName);
}

export async function database() {
  if (opened) return opened;
  if (await SecureStore.getItemAsync(resetName)) await eraseDatabase();
  let key = await SecureStore.getItemAsync(keyName);
  if (!key) {
    const bytes = await getRandomBytesAsync(32);
    key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    await SecureStore.setItemAsync(keyName, key, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  }
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('Invalid database key');
  const db = await openDatabaseAsync(databaseName, { useNewConnection: true });
  try {
    await db.execAsync(`PRAGMA key = "x'${key}'";`);
    if (!(await db.getFirstAsync('PRAGMA cipher_version'))) throw new Error('SQLCipher unavailable');
    await db.execAsync('PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON;');
    const result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    if (result?.user_version === 0) {
      await db.withTransactionAsync(async () => {
        await db.execAsync(schema);
        const now = new Date().toISOString();
        await db.runAsync('INSERT INTO schema_migrations VALUES (1, ?)', now);
        await db.runAsync('INSERT INTO user_settings (id, created_at, updated_at) VALUES (1, ?, ?)', now, now);
        await db.execAsync('PRAGMA user_version = 1;');
      });
    } else if (result?.user_version !== 1) {
      throw new Error('Unknown database version');
    }
    opened = db;
    return db;
  } catch (error) {
    await db.closeAsync();
    throw error;
  }
}
