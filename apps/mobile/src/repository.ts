import { randomUUID } from 'expo-crypto';
import { database, exclusive } from './database';
import { transition, type Action, type Category, type Helpfulness, type Schedule, type Worry, type WorryRepository } from '@knot/domain';

export type Settings = {
  locale: string; theme: 'light' | 'dark' | 'system'; default_review_time: string;
  notification_enabled: number; sound_enabled: number; haptic_enabled: number;
  reduced_motion: number; app_lock_enabled: number; onboarding_completed_at: string | null;
};
export type Session = {
  id: string; tool_slug: string; worry_id: string | null; context_category: Category | null;
  started_at: string; ended_at: string; active_seconds: number; completed: number; helpfulness: Helpfulness | null;
};
const stamp = () => new Date().toISOString();
const settingsFields = ['theme', 'default_review_time', 'notification_enabled', 'sound_enabled', 'haptic_enabled',
  'reduced_motion', 'app_lock_enabled', 'onboarding_completed_at'] as const;
type Editable = Partial<Pick<Settings, (typeof settingsFields)[number]>>;

export const worries: WorryRepository = {
  list: (options = {}) => exclusive(async () => {
    const db = await database();
    const clauses = [options.archived ? 'archived_at IS NOT NULL' : 'archived_at IS NULL'];
    const args: string[] = [];
    if (options.filter === 'held' || options.filter === 'due') {
      clauses.push(`status = 'held' AND review_at_utc ${options.filter === 'due' ? '<=' : '>'} ?`);
      args.push(stamp());
    }
    if (options.filter === 'acting') clauses.push("status = 'acting'");
    if (options.filter === 'finished') clauses.push("status IN ('released', 'resolved')");
    if (options.category) {
      clauses.push('category = ?');
      args.push(options.category);
    }
    if (options.query?.trim()) {
      clauses.push("content LIKE ? ESCAPE '!'");
      args.push('%' + options.query.trim().replace(/[!%_]/g, '!$&') + '%');
    }
    return db.getAllAsync<Worry>(
      `SELECT * FROM worry_knot WHERE ${clauses.join(' AND ')} ORDER BY created_at ${options.ascending ? 'ASC' : 'DESC'}, id`, args,
    );
  }),
  get: (id) => exclusive(async () => (await database()).getFirstAsync<Worry>('SELECT * FROM worry_knot WHERE id = ?', id)),
  save: (input, review, id) => exclusive(async () => {
    const db = await database();
    const values = [input.content.trim(), input.category, input.intensity, input.color, review.local, review.tz, review.utc];
    const now = stamp();
    if (id) {
      const result = await db.runAsync(`UPDATE worry_knot SET content=?, category=?, intensity=?, color=?,
        reminder_suppressed=CASE WHEN review_at_utc=? THEN reminder_suppressed ELSE 0 END,
        review_local=?, review_tz=?, review_at_utc=?, updated_at=? WHERE id=?`, [
        input.content.trim(), input.category, input.intensity, input.color, review.utc, review.local, review.tz, review.utc, now, id,
      ]);
      if (!result.changes) throw new Error('Missing worry');
      return id;
    }
    const newId = randomUUID();
    await db.runAsync(`INSERT INTO worry_knot
      (id, content, category, intensity, color, review_local, review_tz, review_at_utc, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'held', ?, ?)`, [newId, ...values, now, now]);
    return newId;
  }),
  move: (id, event, review, action) => exclusive(async () => {
    const db = await database();
    await db.withTransactionAsync(async () => {
      const row = await db.getFirstAsync<Worry>('SELECT * FROM worry_knot WHERE id = ?', id);
      if (!row) throw new Error('Missing worry');
      const now = stamp();
      const status = transition(row.status, event, row.review_at_utc, now);
      if (status === 'held' && !review) throw new Error('Missing review');
      if (event === 'plan') {
        if (!action) throw new Error('Missing action');
        const { local, tz, utc } = action.schedule;
        await db.runAsync(`INSERT INTO micro_action
          (id, worry_id, content, scheduled_local, scheduled_tz, scheduled_at_utc, status, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, 'scheduled', ?, ?)`, randomUUID(), id, action.content.trim(), local, tz, utc, now, now);
      }
      if (row.status === 'acting') {
        const result = await db.runAsync(`UPDATE micro_action SET status=?, updated_at=?, completed_at=?
          WHERE worry_id=? AND status='scheduled'`, event === 'complete' ? 'done' : 'skipped', now, event === 'complete' ? now : null, id);
        if (result.changes !== 1) throw new Error('Missing action');
      }
      const reviewed = row.status === 'held';
      await db.runAsync(`UPDATE worry_knot SET status=?, review_local=?, review_tz=?, review_at_utc=?,
        updated_at=?, resolved_at=?, last_reviewed_at=?, review_count=review_count+?,
        reminder_suppressed=CASE WHEN ?='held' THEN 0 ELSE reminder_suppressed END,
        archived_at=CASE WHEN ?='held' THEN NULL ELSE archived_at END WHERE id=?`,
      status, review?.local ?? row.review_local, review?.tz ?? row.review_tz, review?.utc ?? row.review_at_utc,
      now, status === 'resolved' ? now : null, reviewed ? now : row.last_reviewed_at, event === 'postpone' ? 1 : 0, status, status, id);
    });
  }),
  archive: (id, archived) => exclusive(async () => {
    await (await database()).runAsync('UPDATE worry_knot SET archived_at=?, updated_at=? WHERE id=?', archived ? stamp() : null, stamp(), id);
  }),
  remove: (id) => exclusive(async () => {
    await (await database()).runAsync('DELETE FROM worry_knot WHERE id=?', id);
  }),
};

export function currentAction(id: string) {
  return exclusive(async () => (await database()).getFirstAsync<Action>(
    "SELECT * FROM micro_action WHERE worry_id=? AND status='scheduled'", id));
}

export function rescheduleAction(id: string, review: Schedule) {
  return exclusive(async () => {
    const result = await (await database()).runAsync(`UPDATE micro_action SET scheduled_local=?, scheduled_tz=?,
      scheduled_at_utc=?, updated_at=?, reminder_suppressed=0, reschedule_count=reschedule_count+1 WHERE id=? AND status='scheduled'`,
    review.local, review.tz, review.utc, stamp(), id);
    if (!result.changes) throw new Error('Missing action');
  });
}

export function settings() {
  return exclusive(async () => {
    const row = await (await database()).getFirstAsync<Settings>('SELECT * FROM user_settings WHERE id=1');
    if (!row) throw new Error('Missing settings');
    return row;
  });
}

export function updateSettings(changes: Editable) {
  return exclusive(async () => {
    const fields = settingsFields.filter((field) => changes[field] !== undefined);
    if (!fields.length) return;
    await (await database()).runAsync(`UPDATE user_settings SET ${fields.map((field) => field + '=?').join(', ')},
      updated_at=? WHERE id=1`, [...fields.map((field) => changes[field] ?? null), stamp()]);
  });
}

export function summary() {
  return exclusive(async () => {
    const db = await database();
    return {
      count: (await db.getFirstAsync<{ total: number }>('SELECT COUNT(*) AS total FROM worry_knot'))?.total ?? 0,
      sessions: await db.getAllAsync<Session>('SELECT * FROM calm_session ORDER BY ended_at DESC LIMIT 5'),
      actions: await db.getAllAsync<Action>('SELECT * FROM micro_action ORDER BY updated_at DESC'),
    };
  });
}

export function firstScheduledAction(day: string) {
  return exclusive(async () => (await database()).getFirstAsync<Action>(`
    SELECT a.* FROM micro_action a JOIN worry_knot w ON a.worry_id=w.id
    WHERE a.status='scheduled' AND w.status='acting' AND w.archived_at IS NULL AND a.scheduled_local LIKE ?
    ORDER BY a.scheduled_at_utc, a.id LIMIT 1
  `, day + 'T%'));
}

export function saveSession(input: Session) {
  return exclusive(async () => {
    const db = await database();
    const worry = input.worry_id ? await db.getFirstAsync<Worry>('SELECT id, category FROM worry_knot WHERE id=?', input.worry_id) : null;
    await db.runAsync(`INSERT OR IGNORE INTO calm_session
      (id, tool_slug, worry_id, context_category, started_at, ended_at, active_seconds, completed, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, input.id, input.tool_slug, worry?.id ?? null, input.context_category,
    input.started_at, input.ended_at, input.active_seconds, input.completed, stamp());
  });
}

export function saveFeedback(id: string, helpfulness: Helpfulness) {
  return exclusive(async () => {
    await (await database()).runAsync('UPDATE calm_session SET helpfulness=? WHERE id=? AND completed=1', helpfulness, id);
  });
}

export function exportData() {
  return exclusive(async () => {
    const db = await database();
    return {
      version: 1, exported_at: stamp(),
      user_settings: await db.getAllAsync('SELECT * FROM user_settings'),
      worry_knot: await db.getAllAsync('SELECT * FROM worry_knot ORDER BY created_at'),
      micro_action: await db.getAllAsync('SELECT * FROM micro_action ORDER BY created_at'),
      calm_session: await db.getAllAsync('SELECT * FROM calm_session ORDER BY created_at'),
    };
  });
}
