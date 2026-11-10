-- ACRILIS cloud schema: one user-scoped records table protected by Row Level Security.
-- Apply with the Supabase CLI (`supabase db push`) or paste into the SQL editor.

create table if not exists public.records (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  table_name text        not null check (table_name ~ '^[a-z_]{1,40}$'),
  id         text        not null check (char_length(id) between 1 and 64),
  data       jsonb       not null default '{}'::jsonb,
  deleted    boolean     not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, table_name, id)
);

create index if not exists records_user_updated_idx on public.records (user_id, updated_at);

alter table public.records enable row level security;
alter table public.records force row level security;

drop policy if exists "records_select_own" on public.records;
drop policy if exists "records_insert_own" on public.records;
drop policy if exists "records_update_own" on public.records;
drop policy if exists "records_delete_own" on public.records;
create policy "records_select_own" on public.records for select to authenticated using (user_id = (select auth.uid()));
create policy "records_insert_own" on public.records for insert to authenticated with check (user_id = (select auth.uid()));
create policy "records_update_own" on public.records for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "records_delete_own" on public.records for delete to authenticated using (user_id = (select auth.uid()));

-- Server clock is authoritative for updated_at.
create or replace function public.records_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists records_touch on public.records;
create trigger records_touch before insert or update on public.records
for each row execute function public.records_touch();

-- Atomic conditional write used by the app's sync engine.
-- Returns 'ok' when written (or identical), 'conflict' (with the cloud copy) when the
-- cloud row changed after p_base — the client then asks the owner which version to keep.
create or replace function public.push_record(p_table text, p_id text, p_data jsonb, p_deleted boolean, p_base timestamptz)
returns table (status text, updated_at timestamptz, data jsonb, deleted boolean)
language plpgsql security invoker set search_path = '' as $$
declare
  r public.records;
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not authenticated'; end if;
  select * into r from public.records x where x.user_id = uid and x.table_name = p_table and x.id = p_id for update;
  if not found then
    insert into public.records (user_id, table_name, id, data, deleted) values (uid, p_table, p_id, p_data, p_deleted) returning * into r;
    return query select 'ok'::text, r.updated_at, null::jsonb, r.deleted;
    return;
  end if;
  if p_base is null or r.updated_at > p_base then
    if r.data = p_data and r.deleted = p_deleted then
      return query select 'ok'::text, r.updated_at, null::jsonb, r.deleted;
    else
      return query select 'conflict'::text, r.updated_at, r.data, r.deleted;
    end if;
    return;
  end if;
  update public.records x set data = p_data, deleted = p_deleted
    where x.user_id = uid and x.table_name = p_table and x.id = p_id returning * into r;
  return query select 'ok'::text, r.updated_at, null::jsonb, r.deleted;
end $$;

revoke all on function public.push_record(text, text, jsonb, boolean, timestamptz) from public, anon;
grant execute on function public.push_record(text, text, jsonb, boolean, timestamptz) to authenticated;
