import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  ActionTask,
  BusinessLocation,
  BusinessProfile,
  CustomerReview,
  DashboardSummary,
  DetectedLanguage,
  GoogleConnectionStatus,
  QrCampaign,
  QrExperienceSelection,
  QrFeedbackType,
  QrVoiceSubmission,
  ReviewAnalysis,
  RiskLevel,
  SyncLog,
  TaskPriority,
  WeeklyReport,
} from '../../shared/types';
import {
  generateFirstPersonReviewFromSelections,
  type ReplyTargetLanguage,
} from '../../shared/reviewAnalyzer';
import { analyzeReviewLocal, generateSafeReplyLocal } from './localEngine';
import { getSupabaseClient } from './supabaseClient';

export interface SupabaseWorkspaceBundle {
  business: BusinessProfile;
  connectionStatus: GoogleConnectionStatus;
  locations: BusinessLocation[];
  reviews: CustomerReview[];
  tasks: ActionTask[];
  reports: WeeklyReport[];
  syncLogs: SyncLog[];
  qrCampaigns: QrCampaign[];
  qrSubmissions: QrVoiceSubmission[];
  summary: DashboardSummary;
  migrationNotice?: string;
}

function requireClient(): SupabaseClient {
  const sb = getSupabaseClient();
  if (!sb) {
    throw new Error(
      'Supabase client is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.'
    );
  }
  return sb;
}

function formatSupabaseError(err: unknown, context: string): Error {
  const raw =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message: string }).message)
      : '';

  if (import.meta.env.DEV && raw) {
    console.error(`[Supabase] ${context}:`, raw);
  }

  if (/row-level security|permission denied|42501/i.test(raw)) {
    return new Error(`${context}: Access denied for the current account.`);
  }
  if (/duplicate key|23505/i.test(raw)) {
    return new Error(`${context}: This record already exists.`);
  }
  if (/jwt|token|not authenticated|unauthorized/i.test(raw)) {
    return new Error(`${context}: Please sign in again to continue.`);
  }
  return new Error(`${context}. Please try again.`);
}

export function computeProductionSummary(reviews: CustomerReview[]): DashboardSummary {
  const totalReviews = reviews.length;
  const avgRating =
    totalReviews > 0
      ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews).toFixed(2))
      : 0;

  const pendingReplies = reviews.filter((r) => r.replyStatus !== 'published').length;
  const highRiskPending = reviews.filter(
    (r) => r.analysis?.riskLevel === 'high' && r.replyStatus !== 'published'
  ).length;

  const sentimentCounts = { Positive: 0, Neutral: 0, Negative: 0 };
  const languageCounts = { English: 0, Hindi: 0, Hinglish: 0 };

  for (const r of reviews) {
    const s =
      r.analysis?.sentiment ||
      (r.rating >= 4 ? 'Positive' : r.rating <= 2 ? 'Negative' : 'Neutral');
    sentimentCounts[s] += 1;

    const lang = r.analysis?.detectedLanguage || 'English';
    languageCounts[lang] += 1;
  }

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const now = new Date();
  const monthlyTrend: DashboardSummary['monthlyTrend'] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const mIdx = d.getMonth();
    const yr = d.getFullYear();
    const monthReviews = reviews.filter((r) => {
      const rd = new Date(r.reviewCreatedAt);
      return rd.getMonth() === mIdx && rd.getFullYear() === yr;
    });
    const count = monthReviews.length;
    const pos = monthReviews.filter((r) => r.rating >= 4).length;
    const neg = monthReviews.filter((r) => r.rating <= 2).length;
    const avg =
      count > 0 ? Number((monthReviews.reduce((s, r) => s + r.rating, 0) / count).toFixed(1)) : 0;

    monthlyTrend.push({
      month: monthNames[mIdx],
      reviews: count,
      avgRating: avg,
      positive: pos,
      negative: neg,
      isCurrent: i === 0,
    });
  }

  const complaintMap = new Map<
    string,
    { issue: string; count: number; department: string; riskLevel: RiskLevel }
  >();
  for (const r of reviews) {
    if (r.analysis?.mainComplaint && r.rating <= 3) {
      const dept = r.analysis.recommendedActions?.[0]?.department || 'Operations';
      const existing = complaintMap.get(r.analysis.mainComplaint);
      if (existing) {
        existing.count += 1;
        if (r.analysis.riskLevel === 'high') existing.riskLevel = 'high';
      } else {
        complaintMap.set(r.analysis.mainComplaint, {
          issue: r.analysis.mainComplaint,
          count: 1,
          department: dept,
          riskLevel: r.analysis.riskLevel,
        });
      }
    }
  }

  const recurringComplaints = Array.from(complaintMap.values()).sort(
    (a, b) => (a.riskLevel === 'high' ? -1 : 1) - (b.riskLevel === 'high' ? -1 : 1) || b.count - a.count
  );

  const positiveThemes = [
    {
      theme: 'Positive Customer Experiences (4–5★)',
      count: reviews.filter((r) => r.rating >= 4).length,
    },
    {
      theme: '5-Star Advocacy',
      count: reviews.filter((r) => r.rating === 5).length,
    },
  ].filter((t) => t.count > 0);

  return {
    totalReviews,
    totalReviewsDeltaPct: 0,
    avgRating,
    avgRatingDeltaPct: 0,
    pendingReplies,
    highRiskPending,
    sentimentCounts,
    languageCounts,
    monthlyTrend,
    recurringComplaints,
    positiveThemes,
  };
}

async function getOrCreateOwnerBusiness(sb: SupabaseClient): Promise<BusinessProfile> {
  const { data: userRes, error: authErr } = await sb.auth.getUser();
  if (authErr || !userRes.user) {
    throw new Error('Not authenticated with Supabase. Please sign in.');
  }
  const user = userRes.user;

  const { data: existing, error: selErr } = await sb
    .from('businesses')
    .select('*')
    .eq('owner_user_id', user.id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (selErr) throw formatSupabaseError(selErr, 'Failed to read business profile');

  if (existing) {
    return {
      id: existing.id,
      ownerEmail: existing.owner_email,
      businessName: existing.business_name,
      businessType: existing.business_type,
      city: existing.city || '',
      defaultReplyTone: existing.default_reply_tone,
      requireManualApprovalHighRisk: Boolean(existing.require_manual_approval_high_risk),
      autoSyncEnabled: Boolean(existing.auto_sync_enabled),
      autoSyncIntervalMinutes: existing.auto_sync_interval_minutes,
    };
  }

  const defaultName =
    (user.user_metadata?.business_name as string) ||
    (user.user_metadata?.full_name as string) ||
    `${(user.email || 'My Business').split('@')[0]}'s Business`;

  const { data: created, error: insErr } = await sb
    .from('businesses')
    .insert({
      owner_user_id: user.id,
      owner_email: user.email || '',
      business_name: defaultName,
      business_type: 'Local Business',
      city: '',
      default_reply_tone: 'warm_professional',
      require_manual_approval_high_risk: true,
      auto_sync_enabled: true,
      auto_sync_interval_minutes: 15,
    })
    .select('*')
    .single();

  if (insErr || !created) {
    throw formatSupabaseError(insErr, 'Failed to create business profile');
  }

  return {
    id: created.id,
    ownerEmail: created.owner_email,
    businessName: created.business_name,
    businessType: created.business_type,
    city: created.city || '',
    defaultReplyTone: created.default_reply_tone,
    requireManualApprovalHighRisk: Boolean(created.require_manual_approval_high_risk),
    autoSyncEnabled: Boolean(created.auto_sync_enabled),
    autoSyncIntervalMinutes: created.auto_sync_interval_minutes,
  };
}

function mapReviewRow(r: Record<string, unknown>, locMap: Map<string, string>): CustomerReview {
  const analysis: ReviewAnalysis | undefined = r.sentiment
    ? {
        sentiment: r.sentiment as ReviewAnalysis['sentiment'],
        emotions: (r.emotions as string[]) || [],
        mainComplaint: (r.main_complaint as string | null) || null,
        secondaryComplaints: (r.secondary_complaints as string[]) || [],
        detectedLanguage: (r.detected_language as DetectedLanguage) || 'English',
        urgency: (r.urgency as ReviewAnalysis['urgency']) || 'Low',
        riskLevel: (r.risk_level as RiskLevel) || 'low',
        riskReasons: (r.risk_reasons as string[]) || [],
        requiresManualApproval: Boolean(r.requires_manual_approval),
        recommendedActions: (r.recommended_actions as ReviewAnalysis['recommendedActions']) || [],
        analyzedAt: (r.analyzed_at as string) || (r.updated_at as string),
      }
    : undefined;

  return {
    id: String(r.id),
    businessId: String(r.business_id),
    locationId: r.location_id ? String(r.location_id) : '',
    locationTitle:
      (r.location_id ? locMap.get(String(r.location_id)) : undefined) || 'Primary Location',
    googleReviewId: String(r.google_review_id),
    googleReviewName: r.google_review_name ? String(r.google_review_name) : undefined,
    reviewerName: String(r.reviewer_name),
    reviewerPhotoUrl: r.reviewer_photo_url ? String(r.reviewer_photo_url) : undefined,
    rating: Number(r.rating),
    comment: String(r.comment),
    reviewCreatedAt: String(r.review_created_at),
    sourceMode: (r.source_mode as CustomerReview['sourceMode']) || 'google_api',
    analysis,
    aiDraftReply: r.ai_draft_reply ? String(r.ai_draft_reply) : undefined,
    approvedReplyText: r.approved_reply_text ? String(r.approved_reply_text) : undefined,
    ownerApproved: Boolean(r.owner_approved),
    ownerApprovedAt: r.owner_approved_at ? String(r.owner_approved_at) : undefined,
    replyStatus: (r.reply_status as CustomerReview['replyStatus']) || 'pending',
    googleReplyText: r.google_reply_text ? String(r.google_reply_text) : undefined,
    googleReplyUpdatedAt: r.google_reply_updated_at
      ? String(r.google_reply_updated_at)
      : undefined,
    publishError: r.publish_error ? String(r.publish_error) : undefined,
  };
}

export const supabaseWorkspace = {
  async bootstrap(): Promise<SupabaseWorkspaceBundle> {
    const sb = requireClient();
    const business = await getOrCreateOwnerBusiness(sb);

    const [locRes, revRes, taskRes, repRes, logRes, connRes, qrCampRes, qrSubRes] = await Promise.all([
      sb.from('business_locations').select('*').eq('business_id', business.id).order('created_at', { ascending: true }),
      sb.from('reviews').select('*').eq('business_id', business.id).order('review_created_at', { ascending: false }),
      sb.from('action_tasks').select('*').eq('business_id', business.id).order('created_at', { ascending: false }),
      sb.from('weekly_reports').select('*').eq('business_id', business.id).order('created_at', { ascending: false }),
      sb.from('sync_logs').select('*').eq('business_id', business.id).order('created_at', { ascending: false }).limit(20),
      sb.from('google_connection_statuses').select('*').eq('business_id', business.id).maybeSingle(),
      sb.from('qr_campaigns').select('*').eq('business_id', business.id).order('created_at', { ascending: false }),
      sb.from('qr_voice_submissions').select('*').eq('business_id', business.id).order('created_at', { ascending: false }),
    ]);

    if (locRes.error) throw formatSupabaseError(locRes.error, 'Failed to load locations');
    if (revRes.error) throw formatSupabaseError(revRes.error, 'Failed to load reviews');
    if (taskRes.error) throw formatSupabaseError(taskRes.error, 'Failed to load action tasks');
    if (repRes.error) throw formatSupabaseError(repRes.error, 'Failed to load weekly reports');
    if (logRes.error) throw formatSupabaseError(logRes.error, 'Failed to load sync logs');

    const locMap = new Map<string, string>();
    const locations: BusinessLocation[] = (locRes.data || []).map((l) => {
      locMap.set(l.id, l.location_title);
      return {
        id: l.id,
        businessId: l.business_id,
        googleAccountName: l.google_account_name,
        googleLocationName: l.google_location_name,
        locationTitle: l.location_title,
        address: l.address || '',
        primaryCategory: l.primary_category || 'Local Business',
        isVerified: Boolean(l.is_verified),
        isSelected: Boolean(l.is_selected),
        sourceMode: l.source_mode,
        lastSyncedAt: l.last_synced_at || undefined,
        syncStatus: l.sync_status,
        syncError: l.sync_error || undefined,
      };
    });

    const reviews: CustomerReview[] = (revRes.data || []).map((r) => mapReviewRow(r, locMap));
    const reviewerById = new Map(reviews.map((r) => [r.id, r.reviewerName]));

    const tasks: ActionTask[] = (taskRes.data || []).map((t) => ({
      id: t.id,
      businessId: t.business_id,
      reviewId: t.review_id || undefined,
      reviewerName:
        (t as Record<string, unknown>).reviewer_name
          ? String((t as Record<string, unknown>).reviewer_name)
          : t.review_id
            ? reviewerById.get(t.review_id)
            : undefined,
      locationId: t.location_id || undefined,
      locationTitle:
        (t as Record<string, unknown>).location_title
          ? String((t as Record<string, unknown>).location_title)
          : t.location_id
            ? locMap.get(t.location_id)
            : undefined,
      title: t.title,
      problemDescription: t.problem_description,
      suggestedSolution: t.suggested_solution,
      assignedDepartment: t.assigned_department,
      priority: t.priority,
      deadline: t.deadline || new Date().toISOString().slice(0, 10),
      status: t.status,
      createdAt: t.created_at,
      updatedAt: t.updated_at,
    }));

    const reports: WeeklyReport[] = (repRes.data || []).map((rep) => ({
      id: rep.id,
      businessId: rep.business_id,
      weekLabel: rep.week_label,
      weekStart: rep.week_start,
      weekEnd: rep.week_end,
      totalReviews: rep.total_reviews,
      avgRating: Number(rep.avg_rating),
      sentimentBreakdown: rep.sentiment_breakdown,
      topComplaints: rep.top_complaints,
      positiveHighlights: rep.positive_highlights,
      executiveSummary: rep.executive_summary,
      recommendations: rep.recommendations,
      createdAt: rep.created_at,
    }));

    const syncLogs: SyncLog[] = (logRes.data || []).map((l) => ({
      id: l.id,
      triggerType: l.trigger_type,
      mode: l.mode,
      reviewsFetched: l.reviews_fetched,
      reviewsAnalyzed: l.reviews_analyzed,
      status: l.status,
      message: l.message || '',
      createdAt: l.created_at,
    }));

    const connRow = connRes.error ? null : connRes.data;
    const connected = Boolean(connRow && connRow.status === 'connected');
    const urlStr = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || '';
    const projectRef = urlStr.match(/^https:\/\/([^.]+)\.supabase\.co/i)?.[1];

    const connectionStatus: GoogleConnectionStatus = {
      mode: 'google_api',
      oauthConfigured: false,
      geminiConfigured: false,
      supabaseConfigured: true,
      supabaseUrlConfigured: true,
      supabaseProjectRef: projectRef,
      connected,
      status: connRow ? connRow.status : 'disconnected',
      googleEmail: connRow?.google_email || undefined,
      googleAccountName: connRow?.google_account_name || undefined,
      expiresAt: connRow?.expires_at || undefined,
      lastSyncedAt:
        connRow?.last_synced_at ||
        locations.map((l) => l.lastSyncedAt).filter(Boolean).sort().reverse()[0],
      lastError: connRow?.last_error || undefined,
      requiredSetupSteps: [
        ...(connRes.error
          ? [
              'Run supabase/migrations/002_full_rls_and_connection_status.sql in Supabase SQL Editor to enable full client CRUD RLS & google_connection_statuses.',
            ]
          : []),
        'Configure GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET & SUPABASE_SERVICE_ROLE_KEY on server .env for live Google Business Profile OAuth.',
        'Configure GEMINI_API_KEY on server .env for live Gemini API model calls.',
      ],
    };

    const qrMissing = Boolean(qrCampRes.error || qrSubRes.error);
    const qrCampaigns: QrCampaign[] = qrCampRes.error
      ? []
      : (qrCampRes.data || []).map((c) => ({
          id: c.id,
          businessId: c.business_id,
          locationId: c.location_id || undefined,
          locationTitle: c.location_id ? locMap.get(c.location_id) : undefined,
          slug: c.slug,
          campaignName: c.campaign_name,
          businessName: c.business_name,
          businessType: c.business_type,
          city: c.city || '',
          googleReviewUrl: c.google_review_url,
          scanCount: Number(c.scan_count || 0),
          isActive: Boolean(c.is_active),
          createdAt: c.created_at,
          updatedAt: c.updated_at,
        }));

    const qrSubmissions: QrVoiceSubmission[] = qrSubRes.error
      ? []
      : (qrSubRes.data || []).map((s) => ({
          id: s.id,
          businessId: s.business_id,
          campaignId: s.campaign_id,
          locationId: s.location_id || undefined,
          campaignName: s.campaign_name,
          feedbackType: s.feedback_type,
          originalLanguage: s.original_language,
          emotion: s.emotion || undefined,
          experienceTags: Array.isArray(s.experience_tags) ? s.experience_tags : undefined,
          rating: typeof s.rating === 'number' ? s.rating : undefined,
          transcription: s.transcription || undefined,
          feedbackText: s.feedback_text,
          customerName: s.customer_name || undefined,
          consentAccepted: Boolean(s.consent_accepted),
          continuedToGoogle: Boolean(s.continued_to_google),
          createdAt: s.created_at,
        }));

    const notices: string[] = [];
    if (connRes.error) {
      notices.push(
        'Run supabase/migrations/002_full_rls_and_connection_status.sql in your Supabase SQL Editor for full owner write policies.'
      );
    }
    if (qrMissing) {
      notices.push(
        'Run supabase/migrations/003_qr_voice_reviews.sql in your Supabase SQL Editor to enable QR Voice Campaigns & Private Feedback storage.'
      );
    }

    return {
      business,
      connectionStatus,
      locations,
      reviews,
      tasks,
      reports,
      syncLogs,
      qrCampaigns,
      qrSubmissions,
      summary: computeProductionSummary(reviews),
      migrationNotice: notices.length > 0 ? notices.join(' ') : undefined,
    };
  },

  async updateSettings(patch: Partial<BusinessProfile>): Promise<{ business: BusinessProfile }> {
    const sb = requireClient();
    const business = await getOrCreateOwnerBusiness(sb);
    const updated: BusinessProfile = { ...business, ...patch };

    const { error } = await sb
      .from('businesses')
      .update({
        owner_email: updated.ownerEmail,
        business_name: updated.businessName,
        business_type: updated.businessType,
        city: updated.city,
        default_reply_tone: updated.defaultReplyTone,
        require_manual_approval_high_risk: updated.requireManualApprovalHighRisk,
        auto_sync_enabled: updated.autoSyncEnabled,
        auto_sync_interval_minutes: updated.autoSyncIntervalMinutes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', business.id);

    if (error) throw formatSupabaseError(error, 'Failed to save business settings');
    return { business: updated };
  },

  async addLocation(payload: {
    locationTitle: string;
    address: string;
    primaryCategory: string;
  }): Promise<{ locations: BusinessLocation[]; location: BusinessLocation }> {
    const sb = requireClient();
    const business = await getOrCreateOwnerBusiness(sb);
    const slug = `${payload.locationTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`;

    const { data: row, error } = await sb
      .from('business_locations')
      .insert({
        business_id: business.id,
        google_account_name: 'accounts/owner-workspace',
        google_location_name: `accounts/owner-workspace/locations/${slug}`,
        location_title: payload.locationTitle.trim(),
        address: payload.address.trim(),
        primary_category: payload.primaryCategory.trim() || business.businessType,
        is_verified: true,
        is_selected: true,
        source_mode: 'google_api',
        sync_status: 'synced',
        last_synced_at: new Date().toISOString(),
      })
      .select('*')
      .single();

    if (error || !row) throw formatSupabaseError(error, 'Failed to create location');

    const bundle = await this.bootstrap();
    const created = bundle.locations.find((l) => l.id === row.id)!;
    return { locations: bundle.locations, location: created };
  },

  async toggleLocation(id: string, isSelected: boolean): Promise<{ locations: BusinessLocation[] }> {
    const sb = requireClient();
    const { error } = await sb
      .from('business_locations')
      .update({ is_selected: isSelected })
      .eq('id', id);

    if (error) throw formatSupabaseError(error, 'Failed to update location');
    const bundle = await this.bootstrap();
    return { locations: bundle.locations };
  },

  async deleteLocation(id: string): Promise<{ locations: BusinessLocation[] }> {
    const sb = requireClient();
    const { error } = await sb.from('business_locations').delete().eq('id', id);
    if (error) throw formatSupabaseError(error, 'Failed to delete location');
    const bundle = await this.bootstrap();
    return { locations: bundle.locations };
  },

  async createReview(payload: {
    reviewerName: string;
    rating: number;
    comment: string;
    locationId?: string;
    googleReviewId?: string;
    reviewCreatedAt?: string;
  }): Promise<{ review: CustomerReview; summary: DashboardSummary }> {
    const sb = requireClient();
    const business = await getOrCreateOwnerBusiness(sb);

    const externalId =
      payload.googleReviewId?.trim() ||
      `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const draftBase: CustomerReview = {
      id: '',
      businessId: business.id,
      locationId: payload.locationId || '',
      locationTitle: 'Primary Location',
      googleReviewId: externalId,
      reviewerName: payload.reviewerName.trim(),
      rating: Math.min(5, Math.max(1, Number(payload.rating))),
      comment: payload.comment.trim(),
      reviewCreatedAt: payload.reviewCreatedAt || new Date().toISOString(),
      sourceMode: 'google_api',
      ownerApproved: false,
      replyStatus: 'pending',
    };

    const analysis = analyzeReviewLocal(draftBase);
    const { reply } = generateSafeReplyLocal({ ...draftBase, analysis }, { tone: business.defaultReplyTone });

    // Upsert on (business_id, google_review_id) prevents duplicate reviews
    const { data: row, error } = await sb
      .from('reviews')
      .upsert(
        {
          business_id: business.id,
          location_id: payload.locationId || null,
          google_review_id: externalId,
          reviewer_name: draftBase.reviewerName,
          rating: draftBase.rating,
          comment: draftBase.comment,
          review_created_at: draftBase.reviewCreatedAt,
          source_mode: 'google_api',
          sentiment: analysis.sentiment,
          emotions: analysis.emotions,
          main_complaint: analysis.mainComplaint,
          secondary_complaints: analysis.secondaryComplaints,
          detected_language: analysis.detectedLanguage,
          urgency: analysis.urgency,
          risk_level: analysis.riskLevel,
          risk_reasons: analysis.riskReasons,
          requires_manual_approval: analysis.requiresManualApproval,
          recommended_actions: analysis.recommendedActions,
          analyzed_at: analysis.analyzedAt,
          ai_draft_reply: reply,
          owner_approved: false,
          reply_status: 'draft_ready',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'business_id,google_review_id' }
      )
      .select('*')
      .single();

    if (error || !row) throw formatSupabaseError(error, 'Failed to save review to Supabase');

    const bundle = await this.bootstrap();
    const saved = bundle.reviews.find((r) => r.id === row.id)!;
    return { review: saved, summary: bundle.summary };
  },

  async deleteReview(id: string): Promise<{ summary: DashboardSummary }> {
    const sb = requireClient();
    const { error } = await sb.from('reviews').delete().eq('id', id);
    if (error) throw formatSupabaseError(error, 'Failed to delete review');
    const bundle = await this.bootstrap();
    return { summary: bundle.summary };
  },

  async analyzeReview(id: string) {
    const sb = requireClient();
    const bundle = await this.bootstrap();
    const target = bundle.reviews.find((r) => r.id === id);
    if (!target) throw new Error('Review not found');

    const analysis = analyzeReviewLocal(target);
    const shouldRefreshDraft =
      !target.aiDraftReply || target.replyStatus === 'pending' || target.replyStatus === 'draft_ready';
    const generatedDraft = shouldRefreshDraft
      ? generateSafeReplyLocal(
          { ...target, analysis },
          {
            tone: bundle.business.defaultReplyTone,
            matchCustomerLanguage: true,
            businessName: bundle.business.businessName,
          }
        ).reply
      : target.aiDraftReply;

    const { error } = await sb
      .from('reviews')
      .update({
        sentiment: analysis.sentiment,
        emotions: analysis.emotions,
        main_complaint: analysis.mainComplaint,
        secondary_complaints: analysis.secondaryComplaints,
        detected_language: analysis.detectedLanguage,
        urgency: analysis.urgency,
        risk_level: analysis.riskLevel,
        risk_reasons: analysis.riskReasons,
        requires_manual_approval: analysis.requiresManualApproval,
        recommended_actions: analysis.recommendedActions,
        analyzed_at: analysis.analyzedAt,
        ai_draft_reply: generatedDraft,
        reply_status:
          target.replyStatus === 'published' || target.replyStatus === 'approved'
            ? target.replyStatus
            : generatedDraft
              ? 'draft_ready'
              : 'pending',
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (error) throw formatSupabaseError(error, 'Failed to save AI analysis to Supabase');
    const next = await this.bootstrap();
    return {
      review: next.reviews.find((r) => r.id === id)!,
      usedLiveGemini: false,
      summary: next.summary,
    };
  },

  async generateReply(
    id: string,
    options?: {
      tone?: string;
      matchCustomerLanguage?: boolean;
      replyLanguage?: ReplyTargetLanguage;
      customGuidance?: string;
    }
  ) {
    const sb = requireClient();
    const bundle = await this.bootstrap();
    const target = bundle.reviews.find((r) => r.id === id);
    if (!target) throw new Error('Review not found');

    const { reply, languageUsed } = generateSafeReplyLocal(target, {
      ...options,
      businessName: bundle.business.businessName,
    });
    const { error } = await sb
      .from('reviews')
      .update({
        ai_draft_reply: reply,
        owner_approved: false,
        owner_approved_at: null,
        reply_status: target.replyStatus === 'published' ? 'published' : 'draft_ready',
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (error) throw formatSupabaseError(error, 'Failed to save generated reply');
    const next = await this.bootstrap();
    return {
      review: next.reviews.find((r) => r.id === id)!,
      languageUsed,
      usedLiveGemini: false,
    };
  },

  async saveReplyDraft(id: string, replyText: string) {
    const sb = requireClient();
    const { data: existing, error: fetchErr } = await sb
      .from('reviews')
      .select('reply_status')
      .eq('id', id)
      .single();
    if (fetchErr) throw formatSupabaseError(fetchErr, 'Review not found');

    const { error } = await sb
      .from('reviews')
      .update({
        ai_draft_reply: replyText.trim(),
        owner_approved: false,
        owner_approved_at: null,
        reply_status: existing.reply_status === 'published' ? 'published' : 'draft_ready',
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (error) throw formatSupabaseError(error, 'Failed to save reply draft');
    const next = await this.bootstrap();
    return { review: next.reviews.find((r) => r.id === id)! };
  },

  async approveReply(id: string, replyText?: string) {
    const sb = requireClient();
    const bundle = await this.bootstrap();
    const target = bundle.reviews.find((r) => r.id === id);
    if (!target) throw new Error('Review not found');

    const finalReply = (replyText || target.aiDraftReply || '').trim();
    if (!finalReply) throw new Error('Generate or write a reply before approving.');

    const now = new Date().toISOString();
    const { error } = await sb
      .from('reviews')
      .update({
        ai_draft_reply: finalReply,
        approved_reply_text: finalReply,
        owner_approved: true,
        owner_approved_at: now,
        reply_status: target.replyStatus === 'published' ? 'published' : 'approved',
        publish_error: null,
        updated_at: now,
      })
      .eq('id', id);

    if (error) throw formatSupabaseError(error, 'Failed to record owner approval');
    const next = await this.bootstrap();
    return { review: next.reviews.find((r) => r.id === id)! };
  },

  async publishReply(id: string) {
    const bundle = await this.bootstrap();
    const target = bundle.reviews.find((r) => r.id === id);
    if (!target) throw new Error('Review not found');

    if (!target.ownerApproved) {
      throw new Error('Owner approval is required before publishing any reply.');
    }

    // Never fabricate live Google API publication when Google OAuth is disconnected
    if (!bundle.connectionStatus.connected) {
      throw Object.assign(
        new Error(
          'Reply is approved and saved in Supabase, but live Google publishing requires connecting Google Business Profile OAuth 2.0 on the server.'
        ),
        { requiresGoogleOAuth: true }
      );
    }

    const sb = requireClient();
    const now = new Date().toISOString();
    const finalText = (target.approvedReplyText || target.aiDraftReply || '').trim();
    const { error } = await sb
      .from('reviews')
      .update({
        reply_status: 'published',
        google_reply_text: finalText,
        google_reply_updated_at: now,
        updated_at: now,
      })
      .eq('id', id);

    if (error) throw formatSupabaseError(error, 'Failed to update published status');
    const next = await this.bootstrap();
    return { review: next.reviews.find((r) => r.id === id)!, summary: next.summary };
  },

  async createTask(payload: {
    reviewId?: string;
    reviewerName?: string;
    locationId?: string;
    locationTitle?: string;
    title: string;
    problemDescription: string;
    suggestedSolution: string;
    assignedDepartment: string;
    priority: TaskPriority;
    deadline?: string;
  }): Promise<{ task: ActionTask }> {
    const sb = requireClient();
    const business = await getOrCreateOwnerBusiness(sb);
    const now = new Date().toISOString();
    const deadline =
      payload.deadline || new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const { data: row, error } = await sb
      .from('action_tasks')
      .insert({
        business_id: business.id,
        review_id: payload.reviewId || null,
        location_id: payload.locationId || null,
        title: payload.title.trim(),
        problem_description: payload.problemDescription.trim(),
        suggested_solution:
          payload.suggestedSolution?.trim() || 'Assign department owner and verify fix.',
        assigned_department: payload.assignedDepartment.trim() || 'Operations',
        priority: payload.priority || 'medium',
        deadline,
        status: 'pending',
        created_at: now,
        updated_at: now,
      })
      .select('*')
      .single();

    if (error || !row) throw formatSupabaseError(error, 'Failed to create action task');

    return {
      task: {
        id: row.id,
        businessId: row.business_id,
        reviewId: row.review_id || undefined,
        reviewerName: payload.reviewerName,
        locationId: row.location_id || undefined,
        locationTitle: payload.locationTitle,
        title: row.title,
        problemDescription: row.problem_description,
        suggestedSolution: row.suggested_solution,
        assignedDepartment: row.assigned_department,
        priority: row.priority,
        deadline: row.deadline || deadline,
        status: row.status,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      },
    };
  },

  async updateTask(id: string, patch: Partial<ActionTask>): Promise<{ task: ActionTask }> {
    const sb = requireClient();
    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (patch.title !== undefined) updatePayload.title = patch.title;
    if (patch.problemDescription !== undefined)
      updatePayload.problem_description = patch.problemDescription;
    if (patch.suggestedSolution !== undefined)
      updatePayload.suggested_solution = patch.suggestedSolution;
    if (patch.assignedDepartment !== undefined)
      updatePayload.assigned_department = patch.assignedDepartment;
    if (patch.priority !== undefined) updatePayload.priority = patch.priority;
    if (patch.deadline !== undefined) updatePayload.deadline = patch.deadline;
    if (patch.status !== undefined) updatePayload.status = patch.status;

    const { data: row, error } = await sb
      .from('action_tasks')
      .update(updatePayload)
      .eq('id', id)
      .select('*')
      .single();

    if (error || !row) throw formatSupabaseError(error, 'Failed to update action task');
    return {
      task: {
        id: row.id,
        businessId: row.business_id,
        reviewId: row.review_id || undefined,
        locationId: row.location_id || undefined,
        title: row.title,
        problemDescription: row.problem_description,
        suggestedSolution: row.suggested_solution,
        assignedDepartment: row.assigned_department,
        priority: row.priority,
        deadline: row.deadline || '',
        status: row.status,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      },
    };
  },

  async deleteTask(id: string): Promise<{ ok: boolean }> {
    const sb = requireClient();
    const { error } = await sb.from('action_tasks').delete().eq('id', id);
    if (error) throw formatSupabaseError(error, 'Failed to delete action task');
    return { ok: true };
  },

  async generateReport(): Promise<{ report: WeeklyReport; usedLiveGemini: boolean }> {
    const sb = requireClient();
    const bundle = await this.bootstrap();
    const summary = bundle.summary;
    const now = new Date();
    const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const weekEnd = now.toISOString().slice(0, 10);

    const topComplaints = summary.recurringComplaints.slice(0, 4).map((c) => ({
      topic: c.issue,
      count: c.count,
      department: c.department,
      impact:
        c.riskLevel === 'high'
          ? 'High-risk issue requiring mandatory owner approval before reply'
          : 'Operational friction affecting customer rating',
    }));

    const positiveReviews = bundle.reviews.filter((r) => r.rating >= 4);
    const positiveHighlights =
      positiveReviews.length > 0
        ? [
            {
              theme: 'Positive Customer Praise',
              count: positiveReviews.length,
              quote: positiveReviews[0].comment,
            },
          ]
        : [];

    const executiveSummary =
      summary.totalReviews === 0
        ? 'No customer reviews recorded yet in Supabase for this workspace.'
        : `Based on ${summary.totalReviews} review(s) stored in Supabase (avg rating ${summary.avgRating}★), ${summary.sentimentCounts.Positive} are positive, ${summary.sentimentCounts.Neutral} neutral, and ${summary.sentimentCounts.Negative} negative. ${summary.pendingReplies} reply/replies remain pending and ${summary.highRiskPending} high-risk review(s) require manual owner approval.`;

    const recommendations =
      summary.totalReviews === 0
        ? ['Connect Google Business Profile or add customer reviews to generate operational insights.']
        : [
            ...(summary.highRiskPending > 0
              ? [`Review and manually approve ${summary.highRiskPending} flagged high-risk review(s).`]
              : []),
            ...(topComplaints.length > 0
              ? [`Assign Action Center follow-ups for top complaint: "${topComplaints[0].topic}".`]
              : []),
            'Respond promptly to pending reviews in the customer’s preferred language.',
          ];

    const weekLabel = `Weekly Report · ${now.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}`;

    const { data: row, error } = await sb
      .from('weekly_reports')
      .insert({
        business_id: bundle.business.id,
        week_label: weekLabel,
        week_start: weekStart,
        week_end: weekEnd,
        total_reviews: summary.totalReviews,
        avg_rating: summary.avgRating,
        sentiment_breakdown: {
          positive: summary.sentimentCounts.Positive,
          neutral: summary.sentimentCounts.Neutral,
          negative: summary.sentimentCounts.Negative,
        },
        top_complaints: topComplaints,
        positive_highlights: positiveHighlights,
        executive_summary: executiveSummary,
        recommendations,
      })
      .select('*')
      .single();

    if (error || !row) throw formatSupabaseError(error, 'Failed to save weekly report');

    return {
      usedLiveGemini: false,
      report: {
        id: row.id,
        businessId: row.business_id,
        weekLabel: row.week_label,
        weekStart: row.week_start,
        weekEnd: row.week_end,
        totalReviews: row.total_reviews,
        avgRating: Number(row.avg_rating),
        sentimentBreakdown: row.sentiment_breakdown,
        topComplaints: row.top_complaints,
        positiveHighlights: row.positive_highlights,
        executiveSummary: row.executive_summary,
        recommendations: row.recommendations,
        createdAt: row.created_at,
      },
    };
  },

  async deleteReport(id: string): Promise<{ ok: boolean }> {
    const sb = requireClient();
    const { error } = await sb.from('weekly_reports').delete().eq('id', id);
    if (error) throw formatSupabaseError(error, 'Failed to delete weekly report');
    return { ok: true };
  },

  async syncReviews() {
    const sb = requireClient();
    const bundle = await this.bootstrap();
    let analyzedCount = 0;

    for (const rev of bundle.reviews) {
      if (!rev.analysis) {
        await this.analyzeReview(rev.id);
        analyzedCount += 1;
      }
    }

    const message = bundle.connectionStatus.connected
      ? `Synced Supabase workspace and analyzed ${analyzedCount} pending review(s).`
      : 'Supabase sync checked. Connect Google OAuth 2.0 on the server to fetch live Google Business Profile reviews automatically.';

    const { data: logRow } = await sb
      .from('sync_logs')
      .insert({
        business_id: bundle.business.id,
        trigger_type: 'manual',
        mode: 'google_api',
        reviews_fetched: 0,
        reviews_analyzed: analyzedCount,
        status: 'success',
        message,
      })
      .select('*')
      .maybeSingle();

    const next = await this.bootstrap();
    return {
      mode: 'google_api' as const,
      reviewsFetched: 0,
      reviewsAnalyzed: analyzedCount,
      reviews: next.reviews,
      locations: next.locations,
      summary: next.summary,
      connectionStatus: next.connectionStatus,
      log: logRow
        ? {
            id: logRow.id,
            triggerType: logRow.trigger_type,
            mode: logRow.mode,
            reviewsFetched: logRow.reviews_fetched,
            reviewsAnalyzed: logRow.reviews_analyzed,
            status: logRow.status,
            message: logRow.message || message,
            createdAt: logRow.created_at,
          }
        : {
            id: `sync-${Date.now()}`,
            triggerType: 'manual' as const,
            mode: 'google_api' as const,
            reviewsFetched: 0,
            reviewsAnalyzed: analyzedCount,
            status: 'success' as const,
            message,
            createdAt: new Date().toISOString(),
          },
    };
  },

  async createQrCampaign(payload: {
    campaignName: string;
    locationId?: string;
    googleReviewUrl: string;
  }): Promise<{ campaign: QrCampaign }> {
    const sb = requireClient();
    const business = await getOrCreateOwnerBusiness(sb);
    const { data: loc } = payload.locationId
      ? await sb
          .from('business_locations')
          .select('id, location_title')
          .eq('id', payload.locationId)
          .maybeSingle()
      : { data: null };

    const slugBase = `${business.businessName}-${payload.campaignName}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    const slug = `${slugBase || 'review'}-${Math.random().toString(36).slice(2, 7)}`;

    const { data: row, error } = await sb
      .from('qr_campaigns')
      .insert({
        business_id: business.id,
        location_id: loc?.id || null,
        slug,
        campaign_name: payload.campaignName.trim(),
        business_name: loc?.location_title || business.businessName,
        business_type: business.businessType,
        city: business.city || '',
        google_review_url: payload.googleReviewUrl.trim(),
        scan_count: 0,
        is_active: true,
      })
      .select('*')
      .single();

    if (error || !row) throw formatSupabaseError(error, 'Failed to create QR campaign');
    return {
      campaign: {
        id: row.id,
        businessId: row.business_id,
        locationId: row.location_id || undefined,
        locationTitle: loc?.location_title,
        slug: row.slug,
        campaignName: row.campaign_name,
        businessName: row.business_name,
        businessType: row.business_type,
        city: row.city || '',
        googleReviewUrl: row.google_review_url,
        scanCount: Number(row.scan_count || 0),
        isActive: Boolean(row.is_active),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      },
    };
  },

  async updateQrCampaign(id: string, patch: Partial<QrCampaign>): Promise<{ campaign: QrCampaign }> {
    const sb = requireClient();
    const updatePayload: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.campaignName !== undefined) updatePayload.campaign_name = patch.campaignName;
    if (patch.googleReviewUrl !== undefined) updatePayload.google_review_url = patch.googleReviewUrl;
    if (patch.isActive !== undefined) updatePayload.is_active = patch.isActive;
    if (patch.businessName !== undefined) updatePayload.business_name = patch.businessName;

    const { data: row, error } = await sb
      .from('qr_campaigns')
      .update(updatePayload)
      .eq('id', id)
      .select('*')
      .single();

    if (error || !row) throw formatSupabaseError(error, 'Failed to update QR campaign');
    return {
      campaign: {
        id: row.id,
        businessId: row.business_id,
        locationId: row.location_id || undefined,
        slug: row.slug,
        campaignName: row.campaign_name,
        businessName: row.business_name,
        businessType: row.business_type,
        city: row.city || '',
        googleReviewUrl: row.google_review_url,
        scanCount: Number(row.scan_count || 0),
        isActive: Boolean(row.is_active),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      },
    };
  },

  async deleteQrCampaign(id: string): Promise<{ ok: boolean }> {
    const sb = requireClient();
    const { error } = await sb.from('qr_campaigns').delete().eq('id', id);
    if (error) throw formatSupabaseError(error, 'Failed to delete QR campaign');
    return { ok: true };
  },

  async deleteQrSubmission(id: string): Promise<{ ok: boolean }> {
    const sb = requireClient();
    const { error } = await sb.from('qr_voice_submissions').delete().eq('id', id);
    if (error) throw formatSupabaseError(error, 'Failed to delete feedback submission');
    return { ok: true };
  },

  async getPublicQrCampaign(slug: string): Promise<QrCampaign | null> {
    const sb = requireClient();
    const { data: row, error } = await sb
      .from('qr_campaigns')
      .select('*')
      .eq('slug', slug)
      .eq('is_active', true)
      .maybeSingle();

    if (error || !row) return null;
    return {
      id: row.id,
      businessId: row.business_id,
      locationId: row.location_id || undefined,
      slug: row.slug,
      campaignName: row.campaign_name,
      businessName: row.business_name,
      businessType: row.business_type,
      city: row.city || '',
      googleReviewUrl: row.google_review_url,
      scanCount: Number(row.scan_count || 0),
      isActive: Boolean(row.is_active),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  },

  async recordQrScan(slug: string): Promise<void> {
    const sb = requireClient();
    await sb.functions.invoke('qr-public', {
      body: { action: 'scan', slug },
    });
  },

  async generateCustomerQrReview(payload: {
    businessName: string;
    businessType?: string;
    emotion: string;
    rating: number;
    experiences: QrExperienceSelection[];
    language: 'English' | 'Hindi' | 'Hinglish';
    variation?: number;
  }): Promise<{ reviewText: string; usedLiveGemini: boolean }> {
    const sb = getSupabaseClient();
    if (sb) {
      try {
        const { data, error } = await sb.functions.invoke('qr-public', {
          body: {
            action: 'generate-review',
            ...payload,
          },
        });
        if (!error && data && typeof data.reviewText === 'string' && data.reviewText.trim()) {
          return {
            reviewText: data.reviewText.trim(),
            usedLiveGemini: Boolean(data.usedLiveGemini),
          };
        }
      } catch {
        // Fallback below preserves offline/resilient generation
      }
    }
    return {
      reviewText: generateFirstPersonReviewFromSelections(payload),
      usedLiveGemini: false,
    };
  },

  async submitPublicQrFeedback(payload: {
    campaign: QrCampaign;
    feedbackType: QrFeedbackType;
    originalLanguage: string;
    emotion?: string;
    experienceTags?: QrExperienceSelection[];
    rating?: number;
    transcription?: string;
    feedbackText: string;
    customerName?: string;
    consentAccepted: boolean;
  }): Promise<QrVoiceSubmission> {
    const sb = requireClient();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    // Important: anon can INSERT but not SELECT other users' feedback, so avoid .select()
    const { error } = await sb.from('qr_voice_submissions').insert({
      id,
      business_id: payload.campaign.businessId,
      campaign_id: payload.campaign.id,
      location_id: payload.campaign.locationId || null,
      campaign_name: payload.campaign.campaignName,
      feedback_type: payload.feedbackType,
      original_language: payload.originalLanguage,
      emotion: payload.emotion || null,
      experience_tags: payload.experienceTags || [],
      rating: typeof payload.rating === 'number' ? payload.rating : null,
      transcription: payload.transcription?.trim() || null,
      feedback_text: payload.feedbackText.trim(),
      customer_name: payload.customerName?.trim() || null,
      consent_accepted: payload.consentAccepted,
      continued_to_google: false,
      created_at: now,
    });

    if (error) throw formatSupabaseError(error, 'Failed to submit customer feedback');

    return {
      id,
      businessId: payload.campaign.businessId,
      campaignId: payload.campaign.id,
      locationId: payload.campaign.locationId,
      campaignName: payload.campaign.campaignName,
      feedbackType: payload.feedbackType,
      originalLanguage: payload.originalLanguage,
      emotion: payload.emotion,
      experienceTags: payload.experienceTags,
      rating: payload.rating,
      transcription: payload.transcription?.trim() || undefined,
      feedbackText: payload.feedbackText.trim(),
      customerName: payload.customerName?.trim() || undefined,
      consentAccepted: payload.consentAccepted,
      continuedToGoogle: false,
      createdAt: now,
    };
  },

  async updateQrSubmissionFeedback(submissionId: string, feedbackText: string): Promise<void> {
    const sb = requireClient();
    await sb.functions.invoke('qr-public', {
      body: { action: 'update-feedback', submissionId, feedbackText },
    });
  },

  async markQrContinuedToGoogle(submissionId: string): Promise<void> {
    const sb = requireClient();
    await sb.functions.invoke('qr-public', {
      body: { action: 'continued', submissionId },
    });
  },

  async promoteQrSubmissionToReview(
    submissionId: string,
    rating = 5,
    feedbackText?: string
  ): Promise<void> {
    const sb = requireClient();
    const { error } = await sb.functions.invoke('qr-public', {
      body: { action: 'promote', submissionId, rating, feedbackText },
    });
    if (error) throw new Error(error.message || 'Failed to upload QR review');
  },
};
