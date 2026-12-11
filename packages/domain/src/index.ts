export const categories = ['work', 'relationship', 'health', 'money', 'future', 'mistake', 'other'] as const;
export type Category = (typeof categories)[number];
export const colors = ['sage', 'lavender', 'sand', 'rose'] as const;
export type Color = (typeof colors)[number];
export type Status = 'held' | 'acting' | 'released' | 'resolved';
export type Filter = 'all' | 'held' | 'due' | 'acting' | 'finished';
export type Event = 'postpone' | 'plan' | 'resolve' | 'release' | 'complete' | 'rehold' | 'skipRelease' | 'reopen';
export type Schedule = { local: string; tz: string; utc: string };

type Transitions = Partial<Record<Event, Status>>;
const transitions: Record<Status, Transitions> = {
  held: { postpone: 'held', plan: 'acting', resolve: 'resolved', release: 'released' },
  acting: { complete: 'resolved', rehold: 'held', skipRelease: 'released' },
  released: { reopen: 'held' },
  resolved: { reopen: 'held' },
};

export function transition(status: Status, event: Event, reviewAt: string, now: string): Status {
  const next = transitions[status][event];
  if (!next || (event === 'postpone' && reviewAt > now)) {
    throw new Error('허용되지 않는 매듭 상태 변경이에요.');
  }
  return next;
}

export function localString(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0');
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
    + 'T' + pad(date.getHours()) + ':' + pad(date.getMinutes());
}

export function scheduleInDeviceTime(local: string, tz: string): Schedule {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) throw new Error('날짜와 시간을 확인해 주세요.');
  const date = new Date(local);
  if (!Number.isFinite(date.getTime())) throw new Error('날짜와 시간을 확인해 주세요.');
  return { local, tz, utc: date.toISOString() };
}

export function tomorrowAt(time: string, now = new Date()) {
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  return localString(tomorrow).slice(0, 10) + 'T' + time;
}

export type WorryInput = { content: string; category: Category | null; intensity: number | null; color: Color };
export type Worry = WorryInput & {
  id: string; status: Status; review_local: string; review_tz: string; review_at_utc: string;
  notification_id: string | null; review_count: number; last_reviewed_at: string | null;
  created_at: string; updated_at: string; resolved_at: string | null; archived_at: string | null;
};
export type Action = {
  id: string; worry_id: string; content: string; status: 'scheduled' | 'done' | 'skipped';
  scheduled_local: string; scheduled_tz: string; scheduled_at_utc: string; reschedule_count: number;
  notification_id: string | null; created_at: string; updated_at: string; completed_at: string | null;
};
export type Helpfulness = 'helped' | 'unsure' | 'not_helped';
export type ListOptions = { filter?: Filter; query?: string; category?: Category; ascending?: boolean; archived?: boolean };
export interface WorryRepository {
  list(options?: ListOptions): Promise<Worry[]>;
  get(id: string): Promise<Worry | null>;
  save(input: WorryInput, review: Schedule, id?: string): Promise<string>;
  move(id: string, event: Event, review?: Schedule, action?: { content: string; schedule: Schedule }): Promise<void>;
  archive(id: string, archived: boolean): Promise<void>;
  remove(id: string): Promise<void>;
}
