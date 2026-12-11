export const schema = `
CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
CREATE TABLE user_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1), locale TEXT NOT NULL DEFAULT 'ko',
  theme TEXT NOT NULL DEFAULT 'system', default_review_time TEXT NOT NULL DEFAULT '09:00',
  notification_enabled INTEGER NOT NULL DEFAULT 1, sound_enabled INTEGER NOT NULL DEFAULT 0,
  haptic_enabled INTEGER NOT NULL DEFAULT 1, reduced_motion INTEGER NOT NULL DEFAULT 0,
  app_lock_enabled INTEGER NOT NULL DEFAULT 0, onboarding_completed_at TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE worry_knot (
  id TEXT PRIMARY KEY, content TEXT NOT NULL CHECK (length(content) BETWEEN 1 AND 300),
  category TEXT CHECK (category IN ('work','relationship','health','money','future','mistake','other')),
  intensity INTEGER CHECK (intensity BETWEEN 1 AND 5),
  color TEXT NOT NULL CHECK (color IN ('sage','lavender','sand','rose')),
  status TEXT NOT NULL CHECK (status IN ('held','acting','released','resolved')),
  review_local TEXT NOT NULL, review_tz TEXT NOT NULL, review_at_utc TEXT NOT NULL,
  notification_id TEXT, reminder_suppressed INTEGER NOT NULL DEFAULT 0, review_count INTEGER NOT NULL DEFAULT 0, last_reviewed_at TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, resolved_at TEXT, archived_at TEXT
);
CREATE TABLE micro_action (
  id TEXT PRIMARY KEY, worry_id TEXT NOT NULL REFERENCES worry_knot(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (length(content) BETWEEN 1 AND 300),
  scheduled_local TEXT NOT NULL, scheduled_tz TEXT NOT NULL, scheduled_at_utc TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('scheduled','done','skipped')),
  reschedule_count INTEGER NOT NULL DEFAULT 0, notification_id TEXT, reminder_suppressed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, completed_at TEXT
);
CREATE UNIQUE INDEX one_scheduled_action ON micro_action(worry_id) WHERE status = 'scheduled';
CREATE TABLE calm_session (
  id TEXT PRIMARY KEY, tool_slug TEXT NOT NULL,
  worry_id TEXT REFERENCES worry_knot(id) ON DELETE SET NULL, context_category TEXT,
  started_at TEXT NOT NULL, ended_at TEXT NOT NULL, active_seconds INTEGER NOT NULL,
  completed INTEGER NOT NULL, helpfulness TEXT CHECK (helpfulness IN ('helped','unsure','not_helped')),
  created_at TEXT NOT NULL
);
CREATE INDEX upcoming_review ON worry_knot(status, review_at_utc);
CREATE INDEX upcoming_action ON micro_action(status, scheduled_at_utc);
`;
