-- Recall v3: QR connect, receipts with edit/delete, folders, topics.
-- Idempotent: safe to run more than once. Run after 002_recall_v2.sql.

-- Connect code for each user's QR (t.me/<bot>?start=c_<code>)
alter table users add column if not exists connect_code text;
update users set connect_code = translate(encode(gen_random_bytes(9), 'base64'), '+/', '-_') where connect_code is null;
alter table users alter column connect_code set not null;
create unique index if not exists users_connect_code on users (connect_code);

-- Notes: topics, and who corrected the note from their receipt
alter table memories add column if not exists topics text[] not null default '{}';
alter table memories add column if not exists edited_by_name text;
alter table memories drop column if exists edited_by_subject;

-- Promises belong to the note they came from: deleting the note deletes them
alter table commitments add column if not exists memory_id uuid references memories(id) on delete cascade;
create index if not exists commitments_memory on commitments (memory_id);
create index if not exists commitments_due on commitments (owner_user_id, status, due_at);

-- "Who remembers me"
create index if not exists people_linked_user on people (linked_user_id);
create index if not exists receipts_owner on receipts (owner_user_id, sent_at desc);
create index if not exists same_cards_users on same_cards (user_a, user_b);

-- folder_people must not hold duplicates (upsert relies on it)
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'folder_people_pkey') then
    alter table folder_people add primary key (folder_id, person_id);
  end if;
end $$;

-- Backend (service role) only
alter table people        enable row level security;
alter table memories      enable row level security;
alter table folders       enable row level security;
alter table folder_people enable row level security;
