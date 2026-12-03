-- ==============================================================================
-- AI Review Manager – Supabase PostgreSQL Schema
-- Run in Supabase SQL Editor or via `supabase db push`
-- ==============================================================================

create extension if not exists "pgcrypto";

-- 1. Businesses / Workspaces
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid references auth.users(id) on delete set null,
  owner_email text not null,
  business_name text not null,
  business_type text not null default 'Restaurant',
  city text default 'Bengaluru',
  default_reply_tone text not null default 'warm_professional',
  require_manual_approval_high_risk boolean not null default true,
  auto_sync_enabled boolean not null default true,
  auto_sync_interval_minutes integer not null default 15,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Encrypted Google OAuth 2.0 Connections (Server-Side Only via Service Role)
create table if not exists public.google_oauth_connections (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  google_account_name text,
  google_account_id text,
  google_email text,
  access_token_enc text not null,
  refresh_token_enc text,
  scope text not null,
  expires_at timestamptz,
  status text not null default 'connected' check (status in ('connected', 'expired', 'error', 'disconnected')),
  last_error text,
  updated_at timestamptz not null default now(),
  unique(business_id)
);

-- 3. Verified Google Business Locations
create table if not exists public.business_locations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  google_account_name text not null,
  google_location_name text not null,
  location_title text not null,
  address text,
  primary_category text,
  is_verified boolean not null default false,
  is_selected boolean not null default true,
  source_mode text not null default 'google_api' check (source_mode in ('google_api', 'demo')),
  last_synced_at timestamptz,
  sync_status text not null default 'idle' check (sync_status in ('idle', 'syncing', 'synced', 'error')),
  sync_error text,
  created_at timestamptz not null default now(),
  unique(business_id, google_location_name)
);

-- 4. Customer Reviews + AI Analysis + Approval State
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  location_id uuid references public.business_locations(id) on delete set null,
  google_review_id text not null,
  google_review_name text,
  reviewer_name text not null,
  reviewer_photo_url text,
  rating integer not null check (rating between 1 and 5),
  comment text not null,
  review_created_at timestamptz not null default now(),
  source_mode text not null default 'google_api' check (source_mode in ('google_api', 'demo')),

  -- AI Analysis (Gemini)
  sentiment text check (sentiment in ('Positive', 'Negative', 'Neutral')),
  emotions jsonb not null default '[]'::jsonb,
  main_complaint text,
  secondary_complaints jsonb not null default '[]'::jsonb,
  detected_language text check (detected_language in ('English', 'Hindi', 'Hinglish')),
  urgency text check (urgency in ('Low', 'Medium', 'High', 'Critical')),
  risk_level text not null default 'low' check (risk_level in ('low', 'medium', 'high')),
  risk_reasons jsonb not null default '[]'::jsonb,
  requires_manual_approval boolean not null default false,
  recommended_actions jsonb not null default '[]'::jsonb,
  analyzed_at timestamptz,

  -- Reply & Owner Approval Workflow
  ai_draft_reply text,
  approved_reply_text text,
  owner_approved boolean not null default false,
  owner_approved_at timestamptz,
  reply_status text not null default 'pending' check (reply_status in ('pending', 'draft_ready', 'approved', 'published', 'failed')),
  google_reply_text text,
  google_reply_updated_at timestamptz,
  publish_error text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(business_id, google_review_id)
);

-- 5. Action Center Tasks
create table if not exists public.action_tasks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  review_id uuid references public.reviews(id) on delete set null,
  location_id uuid references public.business_locations(id) on delete set null,
  title text not null,
  problem_description text not null,
  suggested_solution text not null,
  assigned_department text not null,
  priority text not null default 'medium' check (priority in ('critical', 'high', 'medium', 'low')),
  deadline date,
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. Weekly Business Reports
create table if not exists public.weekly_reports (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  week_label text not null,
  week_start date not null,
  week_end date not null,
  total_reviews integer not null default 0,
  avg_rating numeric(3,2) not null default 0,
  sentiment_breakdown jsonb not null default '{}'::jsonb,
  top_complaints jsonb not null default '[]'::jsonb,
  positive_highlights jsonb not null default '[]'::jsonb,
  executive_summary text not null,
  recommendations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- 7. Sync Audit Logs
create table if not exists public.sync_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  location_id uuid references public.business_locations(id) on delete set null,
  trigger_type text not null check (trigger_type in ('manual', 'periodic', 'oauth_initial')),
  mode text not null check (mode in ('google_api', 'demo')),
  reviews_fetched integer not null default 0,
  reviews_analyzed integer not null default 0,
  status text not null check (status in ('success', 'error')),
  message text,
  created_at timestamptz not null default now()
);

-- Indexes for query performance on foreign keys & common filters
create index if not exists idx_businesses_owner_user_id on public.businesses(owner_user_id);
create index if not exists idx_business_locations_business_id on public.business_locations(business_id);
create index if not exists idx_reviews_business_created on public.reviews(business_id, review_created_at desc);
create index if not exists idx_reviews_location_id on public.reviews(location_id);
create index if not exists idx_action_tasks_business_id on public.action_tasks(business_id);
create index if not exists idx_action_tasks_review_id on public.action_tasks(review_id);
create index if not exists idx_action_tasks_location_id on public.action_tasks(location_id);
create index if not exists idx_weekly_reports_business_id on public.weekly_reports(business_id);
create index if not exists idx_sync_logs_business_id on public.sync_logs(business_id, created_at desc);
create index if not exists idx_sync_logs_location_id on public.sync_logs(location_id);

-- Row Level Security (Server uses service_role; client users can read their own workspace)
alter table public.businesses enable row level security;
alter table public.google_oauth_connections enable row level security;
alter table public.business_locations enable row level security;
alter table public.reviews enable row level security;
alter table public.action_tasks enable row level security;
alter table public.weekly_reports enable row level security;
alter table public.sync_logs enable row level security;

-- Lock OAuth token table completely from anon/authenticated client access
revoke all on table public.google_oauth_connections from anon, authenticated;
create policy "Deny direct client access to oauth tokens"
  on public.google_oauth_connections
  for all
  to anon, authenticated
  using (false)
  with check (false);

create policy "Owners manage their business"
  on public.businesses
  for all
  to authenticated
  using ((select auth.uid()) = owner_user_id)
  with check ((select auth.uid()) = owner_user_id);

create policy "Owners read their locations"
  on public.business_locations
  for select
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = business_locations.business_id and b.owner_user_id = (select auth.uid())
    )
  );

create policy "Owners read their reviews"
  on public.reviews
  for select
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = reviews.business_id and b.owner_user_id = (select auth.uid())
    )
  );

create policy "Owners manage their action tasks"
  on public.action_tasks
  for all
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = action_tasks.business_id and b.owner_user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = action_tasks.business_id and b.owner_user_id = (select auth.uid())
    )
  );

create policy "Owners read their weekly reports"
  on public.weekly_reports
  for select
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = weekly_reports.business_id and b.owner_user_id = (select auth.uid())
    )
  );

create policy "Owners read their sync logs"
  on public.sync_logs
  for select
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = sync_logs.business_id and b.owner_user_id = (select auth.uid())
    )
  );
