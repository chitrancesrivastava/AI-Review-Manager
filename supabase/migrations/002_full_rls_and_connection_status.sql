-- ==============================================================================
-- AI Review Manager – Full Authenticated CRUD RLS & Connection Status Table
-- ==============================================================================

-- 1. Add optional display metadata columns to action_tasks
alter table public.action_tasks
  add column if not exists reviewer_name text,
  add column if not exists location_title text;

-- 2. Non-secret Google Business Profile connection status table
--    (OAuth access/refresh tokens stay strictly in server-only google_oauth_connections)
create table if not exists public.google_connection_statuses (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses(id) on delete cascade,
  status text not null default 'disconnected' check (status in ('connected', 'expired', 'error', 'disconnected')),
  google_email text,
  google_account_name text,
  expires_at timestamptz,
  last_synced_at timestamptz,
  last_error text,
  updated_at timestamptz not null default now()
);

alter table public.google_connection_statuses enable row level security;

drop policy if exists "Owners manage their google connection status" on public.google_connection_statuses;
create policy "Owners manage their google connection status"
  on public.google_connection_statuses
  for all
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = google_connection_statuses.business_id
        and b.owner_user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = google_connection_statuses.business_id
        and b.owner_user_id = (select auth.uid())
    )
  );

-- 3. Complete CRUD RLS policies for business_locations
drop policy if exists "Owners insert their locations" on public.business_locations;
create policy "Owners insert their locations"
  on public.business_locations
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = business_locations.business_id
        and b.owner_user_id = (select auth.uid())
    )
  );

drop policy if exists "Owners update their locations" on public.business_locations;
create policy "Owners update their locations"
  on public.business_locations
  for update
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = business_locations.business_id
        and b.owner_user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = business_locations.business_id
        and b.owner_user_id = (select auth.uid())
    )
  );

drop policy if exists "Owners delete their locations" on public.business_locations;
create policy "Owners delete their locations"
  on public.business_locations
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = business_locations.business_id
        and b.owner_user_id = (select auth.uid())
    )
  );

-- 4. Complete CRUD RLS policies for reviews
drop policy if exists "Owners insert their reviews" on public.reviews;
create policy "Owners insert their reviews"
  on public.reviews
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = reviews.business_id
        and b.owner_user_id = (select auth.uid())
    )
  );

drop policy if exists "Owners update their reviews" on public.reviews;
create policy "Owners update their reviews"
  on public.reviews
  for update
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = reviews.business_id
        and b.owner_user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = reviews.business_id
        and b.owner_user_id = (select auth.uid())
    )
  );

drop policy if exists "Owners delete their reviews" on public.reviews;
create policy "Owners delete their reviews"
  on public.reviews
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = reviews.business_id
        and b.owner_user_id = (select auth.uid())
    )
  );

-- 5. Complete CRUD RLS policies for weekly_reports
drop policy if exists "Owners insert their weekly reports" on public.weekly_reports;
create policy "Owners insert their weekly reports"
  on public.weekly_reports
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = weekly_reports.business_id
        and b.owner_user_id = (select auth.uid())
    )
  );

drop policy if exists "Owners update their weekly reports" on public.weekly_reports;
create policy "Owners update their weekly reports"
  on public.weekly_reports
  for update
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = weekly_reports.business_id
        and b.owner_user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = weekly_reports.business_id
        and b.owner_user_id = (select auth.uid())
    )
  );

drop policy if exists "Owners delete their weekly reports" on public.weekly_reports;
create policy "Owners delete their weekly reports"
  on public.weekly_reports
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = weekly_reports.business_id
        and b.owner_user_id = (select auth.uid())
    )
  );

-- 6. Insert policy for sync_logs
drop policy if exists "Owners insert their sync logs" on public.sync_logs;
create policy "Owners insert their sync logs"
  on public.sync_logs
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = sync_logs.business_id
        and b.owner_user_id = (select auth.uid())
    )
  );
