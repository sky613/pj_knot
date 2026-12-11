import { AppState, Platform } from 'react-native';
import { getCalendars } from 'expo-localization';
import * as Notifications from 'expo-notifications';
import { scheduleInDeviceTime } from '@knot/domain';
import { ko } from '@knot/localization';
import { database, eraseDatabase, exclusive } from './database';

const channelId = 'knot-review';
const attemptKey = 'notification-prompted';
const timeZone = () => getCalendars()[0]?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

export function deviceSchedule(local: string) {
  return scheduleInDeviceTime(local, timeZone());
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false,
  }),
});

async function channel() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(channelId, {
      name: ko.tabs.knots, importance: Notifications.AndroidImportance.DEFAULT, sound: null, enableVibrate: false,
    });
  }
}

export function requestFirstReminder() {
  return exclusive(async () => {
    await channel();
    const db = await database();
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const row = await db.getFirstAsync<{ notification_enabled: number }>(
      'SELECT notification_enabled FROM user_settings WHERE id=1');
    if (!row?.notification_enabled) return false;
    // The permission request is triggered only after a reservation is committed.
    const { getItemAsync, setItemAsync } = await import('expo-secure-store');
    if (!current.canAskAgain || await getItemAsync(attemptKey)) return false;
    await setItemAsync(attemptKey, '1');
    return (await Notifications.requestPermissionsAsync()).granted;
  });
}

type Candidate = {
  id: string; worry_id: string; local: string; tz: string; utc: string;
  notification_id: string | null; reminder_suppressed: number; kind: 'worry' | 'action';
};
const reminderToken = (item: Candidate) => item.kind + ':' + item.id;
const fields = {
  worry: { table: 'worry_knot', local: 'review_local', tz: 'review_tz', utc: 'review_at_utc' },
  action: { table: 'micro_action', local: 'scheduled_local', tz: 'scheduled_tz', utc: 'scheduled_at_utc' },
};

export function reconcileReminders() {
  return exclusive(async () => {
    const db = await database();
    const zone = timeZone();
    const now = new Date().toISOString();
    const candidates = await db.getAllAsync<Candidate>(`
      SELECT id, id AS worry_id, review_local AS local, review_tz AS tz, review_at_utc AS utc,
        notification_id, reminder_suppressed, 'worry' AS kind FROM worry_knot WHERE status='held'
      UNION ALL
      SELECT a.id, a.worry_id, a.scheduled_local, a.scheduled_tz, a.scheduled_at_utc,
        a.notification_id, a.reminder_suppressed, 'action' FROM micro_action a JOIN worry_knot w ON a.worry_id=w.id
        WHERE a.status='scheduled' AND w.status='acting'
    `);
    await db.withTransactionAsync(async () => {
      for (const item of candidates) {
        if (item.tz === zone) continue;
        const columns = fields[item.kind];
        const updated = scheduleInDeviceTime(item.local, zone);
        // Once a reservation has come due, a timezone change must not re-send it.
        if (item.utc <= now) item.reminder_suppressed = 1;
        item.utc = updated.utc;
        await db.runAsync(`UPDATE ${columns.table} SET ${columns.tz}=?, ${columns.utc}=?, reminder_suppressed=? WHERE id=?`,
          zone, item.utc, item.reminder_suppressed, item.id);
      }
    });
    const permission = await Notifications.getPermissionsAsync();
    const preference = await db.getFirstAsync<{ notification_enabled: number }>('SELECT notification_enabled FROM user_settings WHERE id=1');
    const visible = new Set((await db.getAllAsync<{ id: string }>('SELECT id FROM worry_knot WHERE archived_at IS NULL')).map((row) => row.id));
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const pending = new Set(scheduled.map(({ content }) => [content.data?.knotReminder, content.data?.utc].join('|')));
    const upcoming = permission.granted && preference?.notification_enabled
      ? candidates.filter((item) => !item.reminder_suppressed && visible.has(item.worry_id)
          && (item.utc > now || pending.has(reminderToken(item) + '|' + item.utc)))
          .sort((a, b) => a.utc.localeCompare(b.utc) || a.id.localeCompare(b.id)).slice(0, 50)
      : [];
    const desired = new Map(upcoming.map((item) => [reminderToken(item), item]));
    const retained = new Map<string, string>();
    for (const presented of await Notifications.getPresentedNotificationsAsync()) {
      const data = presented.request.content.data;
      const id = data?.worryId;
      if (typeof data?.knotReminder === 'string' && typeof id === 'string' && !visible.has(id)) {
        await Notifications.dismissNotificationAsync(presented.request.identifier);
      }
    }
    for (const reminder of scheduled) {
      const data = reminder.content.data;
      const token = data?.knotReminder;
      if (typeof token !== 'string') continue;
      const target = desired.get(token);
      if (target && target.utc === data?.utc && !retained.has(token)) retained.set(token, reminder.identifier);
      else await Notifications.cancelScheduledNotificationAsync(reminder.identifier);
    }
    if (upcoming.length) await channel();
    for (const [token, item] of desired) {
      let id = retained.get(token);
      if (!id && Date.parse(item.utc) > Date.now()) {
        id = await Notifications.scheduleNotificationAsync({
          content: { title: ko.notification, data: { knotReminder: token, worryId: item.worry_id, utc: item.utc } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(item.utc), channelId },
        });
      }
      if (id) retained.set(token, id);
    }
    await db.withTransactionAsync(async () => {
      await db.runAsync("UPDATE worry_knot SET notification_id=NULL WHERE status!='held' AND notification_id IS NOT NULL");
      await db.runAsync("UPDATE micro_action SET notification_id=NULL WHERE status!='scheduled' AND notification_id IS NOT NULL");
      for (const item of candidates) {
        const id = retained.get(reminderToken(item)) ?? null;
        if (id !== item.notification_id) {
          await db.runAsync(`UPDATE ${fields[item.kind].table} SET notification_id=? WHERE id=?`, id, item.id);
        }
      }
    });
  });
}

export function watchReminders(onReconciled: () => void, onError: () => void) {
  let zone = timeZone();
  const sync = () => {
    zone = timeZone();
    void reconcileReminders().then(onReconciled, onError);
  };
  const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') sync(); });
  const timer = setInterval(() => { if (AppState.currentState === 'active' && zone !== timeZone()) sync(); }, 5000);
  sync();
  return () => { subscription.remove(); clearInterval(timer); };
}

export function resetData() {
  return exclusive(async () => {
    await Notifications.cancelAllScheduledNotificationsAsync();
    await Notifications.dismissAllNotificationsAsync();
    await Notifications.clearLastNotificationResponseAsync();
    await eraseDatabase();
    const { deleteItemAsync } = await import('expo-secure-store');
    await deleteItemAsync(attemptKey);
  });
}
