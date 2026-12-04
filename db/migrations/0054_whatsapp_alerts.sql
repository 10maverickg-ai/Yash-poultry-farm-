-- V21: send the app's alerts on WhatsApp (Meta WhatsApp Cloud API).
-- Additive only: two new tables, nothing else touched. This file makes no RLS change (see LIVE below).
-- NOTE: alert_recipients holds personal phone numbers.
--   alert_recipients  who gets the alerts: a name, a number with its country code, a language, on/off.
--                     Numbers are typed in by the owner in the app (Settings → WhatsApp alerts), never in git.
--   alert_deliveries  one row per alert per person per send: used so the same alert is not sent twice, and for the
--                     "what was sent" list on the same screen.
-- Every statement is IF NOT EXISTS, so running it twice changes nothing.
-- LIVE: applied in the live project by the owner's side (reported 29 Nov 2026), WITH row-level security switched on for
-- both tables and no policies (the "lock"): the public (anon) key and logged-in browser users can read or write nothing
-- there. The app's server connection (Supabase's pooled string) signs in as postgres, which bypasses RLS, so the app
-- itself is not affected; "Add a person" working on the live app confirms it. This
-- file does not switch RLS on (V21 does not touch RLS), so a local or new database has these two tables unlocked.

BEGIN;
CREATE TABLE IF NOT EXISTS alert_recipients (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  farm_code   text NOT NULL DEFAULT 'YPF',
  name        text NOT NULL,
  phone_e164  text NOT NULL CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),  -- e.g. +91 and 10 digits, no spaces
  language    text NOT NULL DEFAULT 'both' CHECK (language IN ('en', 'hi', 'both')),
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (farm_code, phone_e164)
);

CREATE TABLE IF NOT EXISTS alert_deliveries (
  id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  farm_code            text NOT NULL DEFAULT 'YPF',
  alert_key            text NOT NULL,            -- the engine's alert key ('high_mortality|2026-11-16|<flock id>'), 'no_entry|<date>' or 'test|<time>'
  recipient_id         integer REFERENCES alert_recipients(id),
  sent_at              timestamptz NOT NULL DEFAULT now(),
  status               text NOT NULL CHECK (status IN ('sent', 'counted', 'failed', 'dry_run')),
                       -- counted = in the message only as "and N more" (the list was full); treated as sent
  provider_message_id  text,                     -- WhatsApp's message id, when it accepted the message
  error_text           text,                     -- what went wrong, with any long number hidden
  batch_id             text,                     -- one id per message (all the alerts that went in one WhatsApp message)
  severity             numeric,                  -- how bad the alert was when sent (bigger = worse): sent again only if it gets worse
  kind                 text,                     -- the alert's type, for the "what was sent" list
  alert_date           date                      -- the day the alert is about
);
CREATE INDEX IF NOT EXISTS alert_deliveries_key_idx ON alert_deliveries (farm_code, recipient_id, alert_key);
CREATE INDEX IF NOT EXISTS alert_deliveries_sent_idx ON alert_deliveries (farm_code, sent_at DESC);
COMMIT;
