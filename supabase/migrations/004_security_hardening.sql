-- ==============================================================================
-- AI Review Manager – Security Lockdown & Least-Privilege Grants
-- ==============================================================================

-- 1. Strip excessive default grants from anon, authenticated, and PUBLIC
revoke all on table public.businesses from anon, public;
revoke all on table public.business_locations from anon, public;
revoke all on table public.reviews from anon, public;
revoke all on table public.action_tasks from anon, public;
revoke all on table public.weekly_reports from anon, public;
revoke all on table public.sync_logs from anon, public;
revoke all on table public.google_connection_statuses from anon, public;
revoke all on table public.google_oauth_connections from anon, authenticated, public;

revoke truncate, trigger, references on table
  public.businesses,
  public.business_locations,
  public.reviews,
  public.action_tasks,
  public.weekly_reports,
  public.sync_logs,
  public.google_connection_statuses,
  public.qr_campaigns,
  public.qr_voice_submissions
from anon, authenticated;

-- 2. Re-grant strictly least-privilege permissions for authenticated owners
grant select, insert, update, delete on table
  public.businesses,
  public.business_locations,
  public.reviews,
  public.action_tasks,
  public.weekly_reports,
  public.google_connection_statuses,
  public.qr_campaigns,
  public.qr_voice_submissions
to authenticated;

-- Sync logs are append-only audit records for owners
revoke update, delete on table public.sync_logs from authenticated;
grant select, insert on table public.sync_logs to authenticated;

-- 3. Restrict anon strictly to public QR campaign read & consent-verified submission insert
revoke all on table public.qr_campaigns from anon, public;
revoke all on table public.qr_voice_submissions from anon, public;
grant select on table public.qr_campaigns to anon;
grant insert on table public.qr_voice_submissions to anon;

-- 4. Tighten mark_qr_continued_to_google to require an active campaign
create or replace function public.mark_qr_continued_to_google(p_submission_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.qr_voice_submissions s
  set continued_to_google = true
  from public.qr_campaigns c
  where s.id = p_submission_id
    and c.id = s.campaign_id
    and c.is_active = true;
end;
$$;

-- 5. Server-side length & HTTPS constraints on customer inputs and QR URLs
alter table public.reviews
  drop constraint if exists chk_reviews_comment_len;
alter table public.reviews
  add constraint chk_reviews_comment_len check (char_length(comment) between 1 and 5000) not valid;

alter table public.qr_voice_submissions
  drop constraint if exists chk_qr_submissions_text_len;
alter table public.qr_voice_submissions
  add constraint chk_qr_submissions_text_len check (char_length(feedback_text) between 1 and 4000) not valid;

alter table public.qr_campaigns
  drop constraint if exists chk_qr_campaigns_https_url;
alter table public.qr_campaigns
  add constraint chk_qr_campaigns_https_url check (google_review_url ~* '^https://') not valid;
