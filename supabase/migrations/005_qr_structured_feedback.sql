-- ==============================================================================
-- AI Review Manager – Structured Guided QR Feedback Columns
-- ==============================================================================

alter table public.qr_voice_submissions
  drop constraint if exists qr_voice_submissions_feedback_type_check;

alter table public.qr_voice_submissions
  add constraint qr_voice_submissions_feedback_type_check
  check (feedback_type in ('voice', 'written', 'guided'));

alter table public.qr_voice_submissions
  add column if not exists emotion text,
  add column if not exists experience_tags jsonb not null default '[]'::jsonb,
  add column if not exists rating integer;

alter table public.qr_voice_submissions
  drop constraint if exists qr_voice_submissions_rating_check;

alter table public.qr_voice_submissions
  add constraint qr_voice_submissions_rating_check
  check (rating is null or (rating between 1 and 5));
