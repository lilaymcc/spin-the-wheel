-- Run this in your Supabase project: Dashboard → SQL Editor → New query → paste → Run.

create extension if not exists "pgcrypto";

create table if not exists participants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  eliminated boolean not null default false,
  eliminated_at timestamptz,
  created_at timestamptz not null default now()
);

alter table participants enable row level security;

drop policy if exists "public read" on participants;
drop policy if exists "public insert" on participants;
drop policy if exists "public update" on participants;
drop policy if exists "public delete" on participants;

create policy "public read"   on participants for select using (true);
create policy "public insert" on participants for insert with check (true);
create policy "public update" on participants for update using (true) with check (true);
create policy "public delete" on participants for delete using (true);

-- Enable realtime broadcasts for this table.
alter publication supabase_realtime add table participants;
