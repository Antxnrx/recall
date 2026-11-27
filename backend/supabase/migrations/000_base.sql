-- Recall base tables (the v1 schema), for a fresh Supabase project.
-- On a project that already has v1 deployed this is a no-op.
-- Run order on a fresh project: 000_base.sql → 002_recall_v2.sql → 003_recall_v3.sql

create extension if not exists pgcrypto;

create table if not exists users (
  id                uuid primary key default gen_random_uuid(),
  telegram_id       bigint unique,
  telegram_username text,
  display_name      text not null,
  google_email      text,
  google_tokens_enc text,
  tz                text not null default 'UTC',
  status_token      text unique not null,
  created_at        timestamptz not null default now()
);

create table if not exists people (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references users(id) on delete cascade,
  name              text not null,
  telegram_id       bigint,
  telegram_username text,
  role_badge        text not null default 'Other',
  topics            text[] not null default '{}',
  avatar_url        text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists people_user on people (user_id);

create table if not exists folders (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references users(id) on delete cascade,
  name       text not null,
  date_start date not null,
  date_end   date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists folders_user on folders (user_id, date_end desc);

create table if not exists folder_people (
  folder_id uuid not null references folders(id) on delete cascade,
  person_id uuid not null references people(id) on delete cascade,
  primary key (folder_id, person_id)
);

create table if not exists memories (
  id          uuid primary key default gen_random_uuid(),
  person_id   uuid not null references people(id) on delete cascade,
  folder_id   uuid references folders(id) on delete set null,
  content     text not null,
  source      text not null default 'voice',
  captured_at timestamptz not null default now()
);
