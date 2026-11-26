-- Recall v2: meeting moments + consent-first people memory.
-- Runs on top of the v1 schema (people, memories, folders, folder_people, zone_assignments).
-- Idempotent: safe to run more than once.

create extension if not exists pgcrypto;

-- Users (one per Telegram account) and paired glasses
create table if not exists users (
  id                uuid primary key default gen_random_uuid(),
  telegram_id       bigint unique,
  telegram_username text,
  display_name      text not null,
  google_email      text,
  google_tokens_enc text,             -- AES-256-GCM, key lives only on the server
  tz                text not null default 'UTC',
  status_token      text unique not null,  -- public Glass Status link
  created_at        timestamptz not null default now()
);

create table if not exists devices (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid references users(id) on delete cascade,
  device_token_hash  text unique not null,  -- sha256 of the bearer token
  pairing_code       text unique,
  pairing_expires_at timestamptz,
  paired_at          timestamptz
);

-- People: v1 columns kept; add linkage + consent fields
alter table people add column if not exists email          text;
alter table people add column if not exists company        text;
alter table people add column if not exists linked_user_id uuid references users(id) on delete set null;
alter table people add column if not exists connected_via  text not null default 'calendar';
alter table people add column if not exists connected_at   timestamptz;
create index if not exists people_owner_email on people (user_id, lower(email));

-- Memories: never store raw transcripts; track consent
alter table memories drop column if exists raw_transcript;
alter table memories add column if not exists owner_user_id  uuid;
alter table memories add column if not exists event_id       text;
alter table memories add column if not exists consent_status text not null default 'private';
alter table memories add column if not exists edited_by_subject boolean not null default false;
create index if not exists memories_owner_person on memories (owner_user_id, person_id, captured_at desc);

-- Commitments (you owe / they owe), each backed by the wearer's own words
create table if not exists commitments (
  id            uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references users(id) on delete cascade,
  person_id     uuid references people(id) on delete cascade,
  event_id      text,
  who           text not null check (who in ('me','them')),
  what          text not null,
  quote         text not null,
  due_at        timestamptz,
  status        text not null default 'open' check (status in ('open','done','dropped')),
  created_at    timestamptz not null default now()
);
create index if not exists commitments_owner_person on commitments (owner_user_id, person_id, status);

-- Ask-to-Remember receipts (Telegram workstream)
create table if not exists receipts (
  id              uuid primary key default gen_random_uuid(),
  memory_id       uuid references memories(id) on delete set null,
  owner_user_id   uuid not null references users(id) on delete cascade,
  subject_user_id uuid not null references users(id) on delete cascade,
  status          text not null default 'sent' check (status in ('sent','approved','edited','deleted')),
  sent_at         timestamptz not null default now(),
  acted_at        timestamptz
);

-- Same Card
create table if not exists same_cards (
  id               uuid primary key default gen_random_uuid(),
  meeting_event_id text,
  user_a           uuid not null references users(id) on delete cascade,
  person_id        uuid not null references people(id) on delete cascade,
  user_b           uuid references users(id) on delete set null,
  items            jsonb not null,
  locked_a_at      timestamptz,
  locked_b_at      timestamptz,
  status           text not null default 'proposed' check (status in ('proposed','locked')),
  follow_ups       jsonb,
  created_at       timestamptz not null default now()
);

-- Calendar writes + undo
create table if not exists actions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references users(id) on delete cascade,
  type            text not null check (type in ('push','late_note','move_to')),
  event_id        text not null,
  payload         jsonb not null,
  reverse_payload jsonb,
  status          text not null default 'pending' check (status in ('pending','done','undone','failed','expired')),
  created_at      timestamptz not null default now(),
  executed_at     timestamptz,
  undone_at       timestamptz,
  undo_deadline   timestamptz
);

-- Hash-chained consent ledger (append-only; no note content)
create table if not exists consent_ledger (
  user_id   uuid not null references users(id) on delete cascade,
  seq       integer not null,
  ts        timestamptz not null,
  type      text not null,
  data      jsonb not null default '{}'::jsonb,
  prev_hash text not null,
  hash      text not null,
  primary key (user_id, seq)
);
-- Enforce append-only at the database level
create or replace function consent_ledger_no_update() returns trigger language plpgsql as $$
begin raise exception 'consent_ledger is append-only'; end $$;
drop trigger if exists consent_ledger_append_only on consent_ledger;
create trigger consent_ledger_append_only before update or delete on consent_ledger
  for each row execute function consent_ledger_no_update();

-- v1 IMU zones are no longer used
drop table if exists zone_assignments;

-- Only the backend (service role) touches these tables; deny everything else.
alter table users          enable row level security;
alter table devices        enable row level security;
alter table commitments    enable row level security;
alter table receipts       enable row level security;
alter table same_cards     enable row level security;
alter table actions        enable row level security;
alter table consent_ledger enable row level security;
