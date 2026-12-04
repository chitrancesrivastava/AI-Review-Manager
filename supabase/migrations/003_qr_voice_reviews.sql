-- ==============================================================================
-- AI Review Manager – QR Voice Review System (Campaigns & Private Submissions)
-- ==============================================================================

-- 1. QR Campaigns (Public storefront metadata + official Google review link)
create table if not exists public.qr_campaigns (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  location_id uuid references public.business_locations(id) on delete set null,
  slug text not null unique,
  campaign_name text not null,
  business_name text not null,
  business_type text not null default 'Local Business',
  city text default '',
  google_review_url text not null,
  scan_count integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Private QR Customer Feedback Submissions (kept strictly separate from public Google reviews)
create table if not exists public.qr_voice_submissions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  campaign_id uuid not null references public.qr_campaigns(id) on delete cascade,
  location_id uuid references public.business_locations(id) on delete set null,
  campaign_name text not null,
  feedback_type text not null check (feedback_type in ('voice', 'written')),
  original_language text not null,
  transcription text,
  feedback_text text not null,
  customer_name text,
  consent_accepted boolean not null default true,
  continued_to_google boolean not null default false,
  created_at timestamptz not null default now()
);

-- Indexes on foreign keys & common filters
create index if not exists idx_qr_campaigns_business_id on public.qr_campaigns(business_id);
create index if not exists idx_qr_campaigns_location_id on public.qr_campaigns(location_id);
create index if not exists idx_qr_voice_submissions_business_created on public.qr_voice_submissions(business_id, created_at desc);
create index if not exists idx_qr_voice_submissions_campaign_id on public.qr_voice_submissions(campaign_id);
create index if not exists idx_qr_voice_submissions_location_id on public.qr_voice_submissions(location_id);

-- Enable Row Level Security
alter table public.qr_campaigns enable row level security;
alter table public.qr_voice_submissions enable row level security;

-- Grant data API access for anon & authenticated roles (enforced by RLS)
grant select on table public.qr_campaigns to anon, authenticated;
grant insert, update, delete on table public.qr_campaigns to authenticated;
grant insert on table public.qr_voice_submissions to anon, authenticated;
grant select, update, delete on table public.qr_voice_submissions to authenticated;

-- RLS Policies for qr_campaigns
drop policy if exists "Public reads active QR campaigns" on public.qr_campaigns;
create policy "Public reads active QR campaigns"
  on public.qr_campaigns
  for select
  to anon, authenticated
  using (
    is_active = true
    or exists (
      select 1 from public.businesses b
      where b.id = qr_campaigns.business_id
        and b.owner_user_id = (select auth.uid())
    )
  );

drop policy if exists "Owners insert their QR campaigns" on public.qr_campaigns;
create policy "Owners insert their QR campaigns"
  on public.qr_campaigns
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = qr_campaigns.business_id
        and b.owner_user_id = (select auth.uid())
    )
  );

drop policy if exists "Owners update their QR campaigns" on public.qr_campaigns;
create policy "Owners update their QR campaigns"
  on public.qr_campaigns
  for update
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = qr_campaigns.business_id
        and b.owner_user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = qr_campaigns.business_id
        and b.owner_user_id = (select auth.uid())
    )
  );

drop policy if exists "Owners delete their QR campaigns" on public.qr_campaigns;
create policy "Owners delete their QR campaigns"
  on public.qr_campaigns
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = qr_campaigns.business_id
        and b.owner_user_id = (select auth.uid())
    )
  );

-- RLS Policies for qr_voice_submissions (Customers can submit with consent; ONLY owners can read/manage)
drop policy if exists "Customers submit feedback to active QR campaigns" on public.qr_voice_submissions;
create policy "Customers submit feedback to active QR campaigns"
  on public.qr_voice_submissions
  for insert
  to anon, authenticated
  with check (
    consent_accepted = true
    and char_length(trim(feedback_text)) > 0
    and exists (
      select 1 from public.qr_campaigns c
      where c.id = qr_voice_submissions.campaign_id
        and c.business_id = qr_voice_submissions.business_id
        and c.is_active = true
    )
  );

drop policy if exists "Owners read their QR submissions" on public.qr_voice_submissions;
create policy "Owners read their QR submissions"
  on public.qr_voice_submissions
  for select
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = qr_voice_submissions.business_id
        and b.owner_user_id = (select auth.uid())
    )
  );

drop policy if exists "Owners update their QR submissions" on public.qr_voice_submissions;
create policy "Owners update their QR submissions"
  on public.qr_voice_submissions
  for update
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = qr_voice_submissions.business_id
        and b.owner_user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = qr_voice_submissions.business_id
        and b.owner_user_id = (select auth.uid())
    )
  );

drop policy if exists "Owners delete their QR submissions" on public.qr_voice_submissions;
create policy "Owners delete their QR submissions"
  on public.qr_voice_submissions
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = qr_voice_submissions.business_id
        and b.owner_user_id = (select auth.uid())
    )
  );

-- Narrow RPC functions for atomic public scan count & Google handoff tracking
create or replace function public.increment_qr_scan(p_slug text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.qr_campaigns
  set scan_count = scan_count + 1,
      updated_at = now()
  where slug = p_slug
    and is_active = true;
end;
$$;

create or replace function public.mark_qr_continued_to_google(p_submission_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.qr_voice_submissions
  set continued_to_google = true
  where id = p_submission_id;
end;
$$;

revoke all on function public.increment_qr_scan(text) from public, anon, authenticated;
grant execute on function public.increment_qr_scan(text) to service_role;

revoke all on function public.mark_qr_continued_to_google(uuid) from public, anon, authenticated;
grant execute on function public.mark_qr_continued_to_google(uuid) to service_role;

create or replace function public.promote_qr_submission_to_review(p_submission_id uuid, p_rating integer default 5)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub record;
  v_lang text;
  v_sent text;
  v_urg text;
  v_safe_rating integer;
begin
  select s.*
  into v_sub
  from public.qr_voice_submissions s
  join public.qr_campaigns c on c.id = s.campaign_id
  where s.id = p_submission_id
    and c.is_active = true;

  if not found then
    return;
  end if;

  v_safe_rating := greatest(1, least(5, coalesce(p_rating, 5)));
  v_lang := case
    when v_sub.original_language in ('English', 'Hindi', 'Hinglish') then v_sub.original_language
    else 'English'
  end;
  v_sent := case
    when v_safe_rating >= 4 then 'Positive'
    when v_safe_rating <= 2 then 'Negative'
    else 'Neutral'
  end;
  v_urg := case
    when v_safe_rating <= 2 then 'High'
    when v_safe_rating = 3 then 'Medium'
    else 'Low'
  end;

  insert into public.reviews (
    business_id,
    location_id,
    google_review_id,
    reviewer_name,
    rating,
    comment,
    review_created_at,
    source_mode,
    sentiment,
    detected_language,
    urgency,
    risk_level,
    requires_manual_approval,
    analyzed_at,
    reply_status
  )
  values (
    v_sub.business_id,
    v_sub.location_id,
    'qr-' || v_sub.id::text,
    coalesce(nullif(trim(v_sub.customer_name), ''), 'QR Customer'),
    v_safe_rating,
    v_sub.feedback_text,
    v_sub.created_at,
    'google_api',
    v_sent,
    v_lang,
    v_urg,
    'low',
    false,
    now(),
    'pending'
  )
  on conflict (business_id, google_review_id) do nothing;
end;
$$;

revoke all on function public.promote_qr_submission_to_review(uuid, integer) from public, anon, authenticated;
grant execute on function public.promote_qr_submission_to_review(uuid, integer) to service_role;
