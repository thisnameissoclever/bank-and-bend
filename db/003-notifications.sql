CREATE TABLE IF NOT EXISTS notification_settings (
 user_id text PRIMARY KEY,
 enabled boolean NOT NULL DEFAULT true,
 stocked boolean NOT NULL DEFAULT true,
 prospects boolean NOT NULL DEFAULT true,
 reopened boolean NOT NULL DEFAULT true,
 advisory boolean NOT NULL DEFAULT true,
 prospects_threshold integer NOT NULL DEFAULT 8 CHECK (prospects_threshold BETWEEN 1 AND 10),
 baseline_json text,
 updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
 id text PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9_-]+$'),
 channel text NOT NULL CHECK (channel IN ('web', 'expo')),
 user_id text,
 endpoint text NOT NULL UNIQUE,
 p256dh text,
 auth_secret text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (
  (channel = 'web' AND user_id IS NOT NULL AND p256dh IS NOT NULL AND auth_secret IS NOT NULL)
  OR (channel = 'expo' AND p256dh IS NULL AND auth_secret IS NULL)
 )
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx
 ON push_subscriptions (user_id)
 WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS push_subscriptions_channel_idx
 ON push_subscriptions (channel);

CREATE TABLE IF NOT EXISTS notification_run_state (
 id text PRIMARY KEY CHECK (id = 'singleton'),
 pacific_day text NOT NULL CHECK (pacific_day ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
 run_version bigint NOT NULL DEFAULT 1,
 last_lock_token text NOT NULL DEFAULT '',
 spots_json text NOT NULL,
 seen_json text NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notification_job_lock (
 id text PRIMARY KEY CHECK (id = 'singleton'),
 lock_token text NOT NULL,
 locked_until timestamptz NOT NULL
);

ALTER TABLE notification_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_run_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_job_lock ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON notification_settings, push_subscriptions, notification_run_state, notification_job_lock FROM anon, authenticated;
