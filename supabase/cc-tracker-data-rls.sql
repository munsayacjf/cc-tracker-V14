-- CC Tracker V14: row-level security hardening
-- Review this script before running it in Supabase SQL Editor.
-- It removes existing policies on this table so an older permissive policy
-- cannot accidentally grant broader access. The app must use authenticated users.

alter table public.cc_tracker_data enable row level security;

do $$
declare
  policy_row record;
begin
  for policy_row in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'cc_tracker_data'
  loop
    execute format(
      'drop policy if exists %I on public.cc_tracker_data',
      policy_row.policyname
    );
  end loop;
end
$$;

revoke all on table public.cc_tracker_data from anon;
grant select, insert, update, delete on table public.cc_tracker_data to authenticated;

create policy cc_tracker_data_select_own
  on public.cc_tracker_data
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy cc_tracker_data_insert_own
  on public.cc_tracker_data
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy cc_tracker_data_update_own
  on public.cc_tracker_data
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy cc_tracker_data_delete_own
  on public.cc_tracker_data
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Verify the resulting policies:
select
  policyname,
  cmd,
  roles,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
  and tablename = 'cc_tracker_data'
order by policyname;
