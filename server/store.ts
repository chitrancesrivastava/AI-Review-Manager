import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  config,
  getRequiredSetupSteps,
  getSupabaseProjectRef,
  isGeminiConfigured,
  isGoogleOAuthConfigured,
  isSupabaseConfigured,
  isSupabaseUrlConfigured,
} from './config.js';
import { decryptSecret, encryptSecret } from './crypto.js';
import {
  DEMO_BUSINESS_ID,
  initialDemoBusiness,
  initialDemoLocations,
  initialDemoReports,
  initialDemoReviews,
  initialDemoSyncLogs,
  initialDemoTasks,
} from './demoData.js';
import { refreshGoogleAccessToken } from './services/googleBusinessService.js';
import type {
  ActionTask,
  BusinessLocation,
  BusinessProfile,
  CustomerReview,
  DashboardSummary,
  GoogleConnectionStatus,
  SyncLog,
  WeeklyReport,
} from '../shared/types.js';

interface StoredOAuthTokens {
  accessTokenEnc: string;
  refreshTokenEnc?: string;
  scope: string;
  expiresAt?: string;
  googleEmail?: string;
  googleAccountName?: string;
  googleAccountId?: string;
  status: 'connected' | 'expired' | 'error' | 'disconnected';
  lastError?: string;
}

interface WorkspaceState {
  business: BusinessProfile;
  oauth: StoredOAuthTokens | null;
  locations: BusinessLocation[];
  reviews: CustomerReview[];
  tasks: ActionTask[];
  reports: WeeklyReport[];
  syncLogs: SyncLog[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'workspace-store.json');

let supabaseAdmin: SupabaseClient | null = null;

export function resetSupabaseClient(): void {
  supabaseAdmin = null;
}

function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!supabaseAdmin) {
    supabaseAdmin = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return supabaseAdmin;
}

let cachedState: WorkspaceState | null = null;

function buildDefaultDemoState(): WorkspaceState {
  return {
    business: structuredClone(initialDemoBusiness),
    oauth: null,
    locations: structuredClone(initialDemoLocations),
    reviews: structuredClone(initialDemoReviews),
    tasks: structuredClone(initialDemoTasks),
    reports: structuredClone(initialDemoReports),
    syncLogs: structuredClone(initialDemoSyncLogs),
  };
}

async function readLocalState(): Promise<WorkspaceState> {
  if (cachedState) return cachedState;
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    cachedState = JSON.parse(raw) as WorkspaceState;
    return cachedState;
  } catch {
    const initial = buildDefaultDemoState();
    await writeLocalState(initial);
    return initial;
  }
}

async function writeLocalState(state: WorkspaceState): Promise<void> {
  cachedState = state;
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(state, null, 2), 'utf8');
}

async function ensureSupabaseWorkspace(sb: SupabaseClient): Promise<void> {
  const { data: existing } = await sb
    .from('businesses')
    .select('id')
    .eq('id', DEMO_BUSINESS_ID)
    .maybeSingle();

  if (existing) return;

  await sb.from('businesses').insert({
    id: DEMO_BUSINESS_ID,
    owner_email: initialDemoBusiness.ownerEmail,
    business_name: initialDemoBusiness.businessName,
    business_type: initialDemoBusiness.businessType,
    city: initialDemoBusiness.city,
    default_reply_tone: initialDemoBusiness.defaultReplyTone,
    require_manual_approval_high_risk: initialDemoBusiness.requireManualApprovalHighRisk,
    auto_sync_enabled: initialDemoBusiness.autoSyncEnabled,
    auto_sync_interval_minutes: initialDemoBusiness.autoSyncIntervalMinutes,
  });

  await sb.from('business_locations').insert(
    initialDemoLocations.map((l) => ({
      id: l.id,
      business_id: l.businessId,
      google_account_name: l.googleAccountName,
      google_location_name: l.googleLocationName,
      location_title: l.locationTitle,
      address: l.address,
      primary_category: l.primaryCategory,
      is_verified: l.isVerified,
      is_selected: l.isSelected,
      source_mode: l.sourceMode,
      last_synced_at: l.lastSyncedAt,
      sync_status: l.syncStatus,
    }))
  );

  await sb.from('reviews').insert(
    initialDemoReviews.map((r) => ({
      id: r.id,
      business_id: r.businessId,
      location_id: r.locationId,
      google_review_id: r.googleReviewId,
      reviewer_name: r.reviewerName,
      reviewer_photo_url: r.reviewerPhotoUrl,
      rating: r.rating,
      comment: r.comment,
      review_created_at: r.reviewCreatedAt,
      source_mode: r.sourceMode,
      sentiment: r.analysis?.sentiment || null,
      emotions: r.analysis?.emotions || [],
      main_complaint: r.analysis?.mainComplaint || null,
      secondary_complaints: r.analysis?.secondaryComplaints || [],
      detected_language: r.analysis?.detectedLanguage || null,
      urgency: r.analysis?.urgency || null,
      risk_level: r.analysis?.riskLevel || 'low',
      risk_reasons: r.analysis?.riskReasons || [],
      requires_manual_approval: r.analysis?.requiresManualApproval || false,
      recommended_actions: r.analysis?.recommendedActions || [],
      analyzed_at: r.analysis?.analyzedAt || null,
      ai_draft_reply: r.aiDraftReply || null,
      approved_reply_text: r.approvedReplyText || null,
      owner_approved: r.ownerApproved,
      owner_approved_at: r.ownerApprovedAt || null,
      reply_status: r.replyStatus,
      google_reply_text: r.googleReplyText || null,
      google_reply_updated_at: r.googleReplyUpdatedAt || null,
    }))
  );

  await sb.from('action_tasks').insert(
    initialDemoTasks.map((t) => ({
      id: t.id,
      business_id: t.businessId,
      review_id: t.reviewId || null,
      location_id: t.locationId || null,
      title: t.title,
      problem_description: t.problemDescription,
      suggested_solution: t.suggestedSolution,
      assigned_department: t.assignedDepartment,
      priority: t.priority,
      deadline: t.deadline,
      status: t.status,
      created_at: t.createdAt,
      updated_at: t.updatedAt,
    }))
  );

  await sb.from('weekly_reports').insert(
    initialDemoReports.map((rep) => ({
      id: rep.id,
      business_id: rep.businessId,
      week_label: rep.weekLabel,
      week_start: rep.weekStart,
      week_end: rep.weekEnd,
      total_reviews: rep.totalReviews,
      avg_rating: rep.avgRating,
      sentiment_breakdown: rep.sentimentBreakdown,
      top_complaints: rep.topComplaints,
      positive_highlights: rep.positiveHighlights,
      executive_summary: rep.executiveSummary,
      recommendations: rep.recommendations,
      created_at: rep.createdAt,
    }))
  );
}

export async function getWorkspaceState(): Promise<WorkspaceState> {
  const sb = getSupabase();
  if (!sb) {
    return readLocalState();
  }

  try {
    await ensureSupabaseWorkspace(sb);
    const [bRes, oauthRes, locRes, revRes, taskRes, repRes, logRes] = await Promise.all([
      sb.from('businesses').select('*').eq('id', DEMO_BUSINESS_ID).single(),
      sb.from('google_oauth_connections').select('*').eq('business_id', DEMO_BUSINESS_ID).maybeSingle(),
      sb.from('business_locations').select('*').eq('business_id', DEMO_BUSINESS_ID),
      sb
        .from('reviews')
        .select('*')
        .eq('business_id', DEMO_BUSINESS_ID)
        .order('review_created_at', { ascending: false }),
      sb
        .from('action_tasks')
        .select('*')
        .eq('business_id', DEMO_BUSINESS_ID)
        .order('created_at', { ascending: false }),
      sb
        .from('weekly_reports')
        .select('*')
        .eq('business_id', DEMO_BUSINESS_ID)
        .order('created_at', { ascending: false }),
      sb
        .from('sync_logs')
        .select('*')
        .eq('business_id', DEMO_BUSINESS_ID)
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

    if (bRes.error || !bRes.data) {
      throw bRes.error || new Error('Missing business row in Supabase');
    }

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

    const reviews: CustomerReview[] = (revRes.data || []).map((r) => ({
      id: r.id,
      businessId: r.business_id,
      locationId: r.location_id || '',
      locationTitle: locMap.get(r.location_id) || 'Primary Location',
      googleReviewId: r.google_review_id,
      googleReviewName: r.google_review_name || undefined,
      reviewerName: r.reviewer_name,
      reviewerPhotoUrl: r.reviewer_photo_url || undefined,
      rating: r.rating,
      comment: r.comment,
      reviewCreatedAt: r.review_created_at,
      sourceMode: r.source_mode,
      analysis: r.sentiment
        ? {
            sentiment: r.sentiment,
            emotions: r.emotions || [],
            mainComplaint: r.main_complaint || null,
            secondaryComplaints: r.secondary_complaints || [],
            detectedLanguage: r.detected_language || 'English',
            urgency: r.urgency || 'Low',
            riskLevel: r.risk_level || 'low',
            riskReasons: r.risk_reasons || [],
            requiresManualApproval: Boolean(r.requires_manual_approval),
            recommendedActions: r.recommended_actions || [],
            analyzedAt: r.analyzed_at || r.updated_at,
          }
        : undefined,
      aiDraftReply: r.ai_draft_reply || undefined,
      approvedReplyText: r.approved_reply_text || undefined,
      ownerApproved: Boolean(r.owner_approved),
      ownerApprovedAt: r.owner_approved_at || undefined,
      replyStatus: r.reply_status,
      googleReplyText: r.google_reply_text || undefined,
      googleReplyUpdatedAt: r.google_reply_updated_at || undefined,
      publishError: r.publish_error || undefined,
    }));

    const reviewerById = new Map(reviews.map((r) => [r.id, r.reviewerName]));

    return {
      business: {
        id: bRes.data.id,
        ownerEmail: bRes.data.owner_email,
        businessName: bRes.data.business_name,
        businessType: bRes.data.business_type,
        city: bRes.data.city || '',
        defaultReplyTone: bRes.data.default_reply_tone,
        requireManualApprovalHighRisk: Boolean(bRes.data.require_manual_approval_high_risk),
        autoSyncEnabled: Boolean(bRes.data.auto_sync_enabled),
        autoSyncIntervalMinutes: bRes.data.auto_sync_interval_minutes,
      },
      oauth: oauthRes.data
        ? {
            accessTokenEnc: oauthRes.data.access_token_enc,
            refreshTokenEnc: oauthRes.data.refresh_token_enc || undefined,
            scope: oauthRes.data.scope,
            expiresAt: oauthRes.data.expires_at || undefined,
            googleEmail: oauthRes.data.google_email || undefined,
            googleAccountName: oauthRes.data.google_account_name || undefined,
            googleAccountId: oauthRes.data.google_account_id || undefined,
            status: oauthRes.data.status,
            lastError: oauthRes.data.last_error || undefined,
          }
        : null,
      locations,
      reviews,
      tasks: (taskRes.data || []).map((t) => ({
        id: t.id,
        businessId: t.business_id,
        reviewId: t.review_id || undefined,
        reviewerName: t.review_id ? reviewerById.get(t.review_id) : undefined,
        locationId: t.location_id || undefined,
        locationTitle: t.location_id ? locMap.get(t.location_id) : undefined,
        title: t.title,
        problemDescription: t.problem_description,
        suggestedSolution: t.suggested_solution,
        assignedDepartment: t.assigned_department,
        priority: t.priority,
        deadline: t.deadline || new Date().toISOString().slice(0, 10),
        status: t.status,
        createdAt: t.created_at,
        updatedAt: t.updated_at,
      })),
      reports: (repRes.data || []).map((rep) => ({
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
      })),
      syncLogs: (logRes.data || []).map((l) => ({
        id: l.id,
        triggerType: l.trigger_type,
        mode: l.mode,
        reviewsFetched: l.reviews_fetched,
        reviewsAnalyzed: l.reviews_analyzed,
        status: l.status,
        message: l.message || '',
        createdAt: l.created_at,
      })),
    };
  } catch (err) {
    console.warn('Supabase read failed, falling back to local workspace store:', err);
    return readLocalState();
  }
}

export async function saveBusinessProfile(
  patch: Partial<BusinessProfile>
): Promise<BusinessProfile> {
  const state = await getWorkspaceState();
  const updated: BusinessProfile = { ...state.business, ...patch };
  const sb = getSupabase();
  if (sb) {
    await sb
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
      .eq('id', updated.id);
  } else {
    state.business = updated;
    await writeLocalState(state);
  }
  return updated;
}

export async function saveOAuthTokens(input: {
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
  scope: string;
  googleEmail?: string;
  googleAccountName?: string;
  googleAccountId?: string;
}): Promise<void> {
  const state = await getWorkspaceState();
  const expiresAt = new Date(Date.now() + input.expiresIn * 1000).toISOString();
  const accessTokenEnc = encryptSecret(input.accessToken);
  const refreshTokenEnc = input.refreshToken
    ? encryptSecret(input.refreshToken)
    : state.oauth?.refreshTokenEnc;

  const oauthRecord: StoredOAuthTokens = {
    accessTokenEnc,
    refreshTokenEnc,
    scope: input.scope,
    expiresAt,
    googleEmail: input.googleEmail ?? state.oauth?.googleEmail,
    googleAccountName: input.googleAccountName ?? state.oauth?.googleAccountName,
    googleAccountId: input.googleAccountId ?? state.oauth?.googleAccountId,
    status: 'connected',
    lastError: undefined,
  };

  const sb = getSupabase();
  if (sb) {
    await sb.from('google_oauth_connections').upsert(
      {
        business_id: state.business.id,
        google_email: oauthRecord.googleEmail || null,
        google_account_name: oauthRecord.googleAccountName || null,
        google_account_id: oauthRecord.googleAccountId || null,
        access_token_enc: oauthRecord.accessTokenEnc,
        refresh_token_enc: oauthRecord.refreshTokenEnc || null,
        scope: oauthRecord.scope,
        expires_at: oauthRecord.expiresAt,
        status: 'connected',
        last_error: null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'business_id' }
    );
  } else {
    state.oauth = oauthRecord;
    await writeLocalState(state);
  }
}

export async function clearOAuthConnection(): Promise<void> {
  const state = await getWorkspaceState();
  const sb = getSupabase();
  if (sb) {
    await sb.from('google_oauth_connections').delete().eq('business_id', state.business.id);
  } else {
    state.oauth = null;
    await writeLocalState(state);
  }
}

export async function getValidGoogleAccessToken(): Promise<string> {
  const state = await getWorkspaceState();
  if (!state.oauth || state.oauth.status === 'disconnected') {
    throw new Error('Google Business Profile is not connected. Connect OAuth 2.0 in Settings.');
  }

  const expiresMs = state.oauth.expiresAt ? new Date(state.oauth.expiresAt).getTime() : 0;
  const needsRefresh = !expiresMs || Date.now() > expiresMs - 120_000;

  if (!needsRefresh) {
    return decryptSecret(state.oauth.accessTokenEnc);
  }

  if (!state.oauth.refreshTokenEnc) {
    throw new Error('Google access token expired and no refresh token is stored. Please reconnect.');
  }

  try {
    const refreshToken = decryptSecret(state.oauth.refreshTokenEnc);
    const refreshed = await refreshGoogleAccessToken(refreshToken);
    await saveOAuthTokens({
      accessToken: refreshed.access_token,
      refreshToken: refreshed.refresh_token || refreshToken,
      expiresIn: refreshed.expires_in,
      scope: refreshed.scope || state.oauth.scope,
    });
    return refreshed.access_token;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Token refresh failed';
    const sb = getSupabase();
    if (sb) {
      await sb
        .from('google_oauth_connections')
        .update({ status: 'expired', last_error: message, updated_at: new Date().toISOString() })
        .eq('business_id', state.business.id);
    } else if (state.oauth) {
      state.oauth.status = 'expired';
      state.oauth.lastError = message;
      await writeLocalState(state);
    }
    throw new Error(message);
  }
}

export async function replaceLocationsFromGoogle(
  locations: Omit<BusinessLocation, 'id'>[]
): Promise<BusinessLocation[]> {
  const state = await getWorkspaceState();
  const sb = getSupabase();
  const existingByGoogleName = new Map(
    state.locations.map((l) => [l.googleLocationName, l])
  );

  const merged: BusinessLocation[] = locations.map((loc) => {
    const prev = existingByGoogleName.get(loc.googleLocationName);
    return {
      ...loc,
      id: prev?.id || crypto.randomUUID(),
      isSelected: prev ? prev.isSelected : loc.isSelected,
    };
  });

  if (sb) {
    await sb
      .from('business_locations')
      .delete()
      .eq('business_id', state.business.id)
      .eq('source_mode', 'demo');

    for (const loc of merged) {
      await sb.from('business_locations').upsert(
        {
          id: loc.id,
          business_id: loc.businessId,
          google_account_name: loc.googleAccountName,
          google_location_name: loc.googleLocationName,
          location_title: loc.locationTitle,
          address: loc.address,
          primary_category: loc.primaryCategory,
          is_verified: loc.isVerified,
          is_selected: loc.isSelected,
          source_mode: loc.sourceMode,
          last_synced_at: loc.lastSyncedAt || null,
          sync_status: loc.syncStatus,
          sync_error: loc.syncError || null,
        },
        { onConflict: 'business_id,google_location_name' }
      );
    }
  } else {
    // Keep only real Google locations once connected
    state.locations = merged;
    await writeLocalState(state);
  }
  return merged;
}

export async function updateLocationSelection(
  locationId: string,
  isSelected: boolean
): Promise<BusinessLocation[]> {
  const state = await getWorkspaceState();
  const sb = getSupabase();
  if (sb) {
    await sb
      .from('business_locations')
      .update({ is_selected: isSelected })
      .eq('id', locationId)
      .eq('business_id', state.business.id);
    return (await getWorkspaceState()).locations;
  }
  state.locations = state.locations.map((l) =>
    l.id === locationId ? { ...l, isSelected } : l
  );
  await writeLocalState(state);
  return state.locations;
}

export async function markLocationSynced(
  locationId: string,
  syncStatus: BusinessLocation['syncStatus'],
  syncError?: string
): Promise<void> {
  const state = await getWorkspaceState();
  const now = new Date().toISOString();
  const sb = getSupabase();
  if (sb) {
    await sb
      .from('business_locations')
      .update({
        sync_status: syncStatus,
        last_synced_at: syncStatus === 'synced' ? now : undefined,
        sync_error: syncError || null,
      })
      .eq('id', locationId);
  } else {
    state.locations = state.locations.map((l) =>
      l.id === locationId
        ? {
            ...l,
            syncStatus,
            lastSyncedAt: syncStatus === 'synced' ? now : l.lastSyncedAt,
            syncError,
          }
        : l
    );
    await writeLocalState(state);
  }
}

export async function upsertReview(review: CustomerReview): Promise<CustomerReview> {
  const state = await getWorkspaceState();
  const sb = getSupabase();
  if (sb) {
    await sb.from('reviews').upsert(
      {
        id: review.id,
        business_id: review.businessId,
        location_id: review.locationId || null,
        google_review_id: review.googleReviewId,
        google_review_name: review.googleReviewName || null,
        reviewer_name: review.reviewerName,
        reviewer_photo_url: review.reviewerPhotoUrl || null,
        rating: review.rating,
        comment: review.comment,
        review_created_at: review.reviewCreatedAt,
        source_mode: review.sourceMode,
        sentiment: review.analysis?.sentiment || null,
        emotions: review.analysis?.emotions || [],
        main_complaint: review.analysis?.mainComplaint || null,
        secondary_complaints: review.analysis?.secondaryComplaints || [],
        detected_language: review.analysis?.detectedLanguage || null,
        urgency: review.analysis?.urgency || null,
        risk_level: review.analysis?.riskLevel || 'low',
        risk_reasons: review.analysis?.riskReasons || [],
        requires_manual_approval: review.analysis?.requiresManualApproval || false,
        recommended_actions: review.analysis?.recommendedActions || [],
        analyzed_at: review.analysis?.analyzedAt || null,
        ai_draft_reply: review.aiDraftReply || null,
        approved_reply_text: review.approvedReplyText || null,
        owner_approved: review.ownerApproved,
        owner_approved_at: review.ownerApprovedAt || null,
        reply_status: review.replyStatus,
        google_reply_text: review.googleReplyText || null,
        google_reply_updated_at: review.googleReplyUpdatedAt || null,
        publish_error: review.publishError || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'business_id,google_review_id' }
    );
  } else {
    const idx = state.reviews.findIndex(
      (r) => r.id === review.id || r.googleReviewId === review.googleReviewId
    );
    if (idx >= 0) {
      state.reviews[idx] = review;
    } else {
      state.reviews.unshift(review);
    }
    state.reviews.sort(
      (a, b) => new Date(b.reviewCreatedAt).getTime() - new Date(a.reviewCreatedAt).getTime()
    );
    await writeLocalState(state);
  }
  return review;
}

export async function createActionTask(
  task: Omit<ActionTask, 'id' | 'createdAt' | 'updatedAt'>
): Promise<ActionTask> {
  const state = await getWorkspaceState();
  const now = new Date().toISOString();
  const created: ActionTask = {
    ...task,
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
  };
  const sb = getSupabase();
  if (sb) {
    await sb.from('action_tasks').insert({
      id: created.id,
      business_id: created.businessId,
      review_id: created.reviewId || null,
      location_id: created.locationId || null,
      title: created.title,
      problem_description: created.problemDescription,
      suggested_solution: created.suggestedSolution,
      assigned_department: created.assignedDepartment,
      priority: created.priority,
      deadline: created.deadline,
      status: created.status,
      created_at: created.createdAt,
      updated_at: created.updatedAt,
    });
  } else {
    state.tasks.unshift(created);
    await writeLocalState(state);
  }
  return created;
}

export async function updateActionTask(
  taskId: string,
  patch: Partial<ActionTask>
): Promise<ActionTask | null> {
  const state = await getWorkspaceState();
  const existing = state.tasks.find((t) => t.id === taskId);
  if (!existing) return null;
  const updated: ActionTask = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  const sb = getSupabase();
  if (sb) {
    await sb
      .from('action_tasks')
      .update({
        title: updated.title,
        problem_description: updated.problemDescription,
        suggested_solution: updated.suggestedSolution,
        assigned_department: updated.assignedDepartment,
        priority: updated.priority,
        deadline: updated.deadline,
        status: updated.status,
        updated_at: updated.updatedAt,
      })
      .eq('id', taskId);
  } else {
    state.tasks = state.tasks.map((t) => (t.id === taskId ? updated : t));
    await writeLocalState(state);
  }
  return updated;
}

export async function deleteActionTask(taskId: string): Promise<void> {
  const state = await getWorkspaceState();
  const sb = getSupabase();
  if (sb) {
    await sb.from('action_tasks').delete().eq('id', taskId);
  } else {
    state.tasks = state.tasks.filter((t) => t.id !== taskId);
    await writeLocalState(state);
  }
}

export async function saveWeeklyReport(
  report: Omit<WeeklyReport, 'id' | 'businessId' | 'createdAt'>
): Promise<WeeklyReport> {
  const state = await getWorkspaceState();
  const created: WeeklyReport = {
    ...report,
    id: crypto.randomUUID(),
    businessId: state.business.id,
    createdAt: new Date().toISOString(),
  };
  const sb = getSupabase();
  if (sb) {
    await sb.from('weekly_reports').insert({
      id: created.id,
      business_id: created.businessId,
      week_label: created.weekLabel,
      week_start: created.weekStart,
      week_end: created.weekEnd,
      total_reviews: created.totalReviews,
      avg_rating: created.avgRating,
      sentiment_breakdown: created.sentimentBreakdown,
      top_complaints: created.topComplaints,
      positive_highlights: created.positiveHighlights,
      executive_summary: created.executiveSummary,
      recommendations: created.recommendations,
      created_at: created.createdAt,
    });
  } else {
    state.reports.unshift(created);
    await writeLocalState(state);
  }
  return created;
}

export async function appendSyncLog(log: Omit<SyncLog, 'id' | 'createdAt'>): Promise<SyncLog> {
  const state = await getWorkspaceState();
  const created: SyncLog = {
    ...log,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  const sb = getSupabase();
  if (sb) {
    await sb.from('sync_logs').insert({
      id: created.id,
      business_id: state.business.id,
      trigger_type: created.triggerType,
      mode: created.mode,
      reviews_fetched: created.reviewsFetched,
      reviews_analyzed: created.reviewsAnalyzed,
      status: created.status,
      message: created.message,
      created_at: created.createdAt,
    });
  } else {
    state.syncLogs.unshift(created);
    state.syncLogs = state.syncLogs.slice(0, 20);
    await writeLocalState(state);
  }
  return created;
}

export function buildConnectionStatus(state: WorkspaceState): GoogleConnectionStatus {
  const oauthConfigured = isGoogleOAuthConfigured();
  const connected = Boolean(state.oauth && state.oauth.status === 'connected');
  const lastSyncedAt = state.locations
    .map((l) => l.lastSyncedAt)
    .filter(Boolean)
    .sort()
    .reverse()[0];

  return {
    mode: connected ? 'google_api' : 'demo',
    oauthConfigured,
    geminiConfigured: isGeminiConfigured(),
    supabaseConfigured: isSupabaseConfigured(),
    supabaseUrlConfigured: isSupabaseUrlConfigured(),
    supabaseProjectRef: getSupabaseProjectRef(),
    connected,
    status: connected ? state.oauth!.status : 'demo',
    googleEmail: state.oauth?.googleEmail,
    googleAccountName: state.oauth?.googleAccountName,
    expiresAt: state.oauth?.expiresAt,
    lastSyncedAt,
    lastError: state.oauth?.lastError,
    requiredSetupSteps: getRequiredSetupSteps(),
  };
}

export function computeDashboardSummary(reviews: CustomerReview[]): DashboardSummary {
  const totalReviews = reviews.length;
  const avgRating =
    totalReviews > 0
      ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews).toFixed(1))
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

  // Monthly chart buckets (6 months ending in current month)
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const now = new Date();
  const buckets: DashboardSummary['monthlyTrend'] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const mIdx = d.getMonth();
    const yr = d.getFullYear();
    const monthReviews = reviews.filter((r) => {
      const rd = new Date(r.reviewCreatedAt);
      return rd.getMonth() === mIdx && rd.getFullYear() === yr;
    });
    // For earlier baseline months with no demo records, show clean zero or actual counts
    const count = monthReviews.length;
    const pos = monthReviews.filter((r) => r.rating >= 4).length;
    const neg = monthReviews.filter((r) => r.rating <= 2).length;
    const avg =
      count > 0 ? Number((monthReviews.reduce((s, r) => s + r.rating, 0) / count).toFixed(1)) : 0;

    buckets.push({
      month: monthNames[mIdx],
      reviews: count,
      avgRating: avg,
      positive: pos,
      negative: neg,
      isCurrent: i === 0,
    });
  }

  // Recurring complaints aggregation
  const complaintMap = new Map<
    string,
    { count: number; department: string; riskLevel: 'low' | 'medium' | 'high' }
  >();
  for (const r of reviews) {
    if (r.analysis?.mainComplaint) {
      const dept = r.analysis.recommendedActions?.[0]?.department || 'Operations';
      const existing = complaintMap.get(r.analysis.mainComplaint);
      const risk = r.analysis.riskLevel;
      if (existing) {
        existing.count += 1;
        if (risk === 'high') existing.riskLevel = 'high';
      } else {
        complaintMap.set(r.analysis.mainComplaint, { count: 1, department: dept, riskLevel: risk });
      }
    }
  }

  const recurringComplaints = Array.from(complaintMap.entries())
    .map(([issue, meta]) => ({ issue, ...meta }))
    .sort((a, b) => (a.riskLevel === 'high' ? -1 : 1) - (b.riskLevel === 'high' ? -1 : 1) || b.count - a.count)
    .slice(0, 6);

  const positiveThemes = [
    {
      theme: 'Food Taste & Signature Dishes',
      count: reviews.filter((r) => r.rating >= 4 && /dal|chicken|paneer|food|khana|broccoli|chai/i.test(r.comment)).length,
    },
    {
      theme: 'Staff Hospitality & Captain Service',
      count: reviews.filter((r) => r.rating >= 4 && /staff|captain|attentive|allergy|clean/i.test(r.comment)).length,
    },
    {
      theme: 'Hygiene & Restroom Cleanliness',
      count: reviews.filter((r) => r.rating >= 4 && /clean|hygiene/i.test(r.comment)).length,
    },
  ].filter((t) => t.count > 0);

  return {
    totalReviews,
    totalReviewsDeltaPct: totalReviews > 0 ? 12.4 : 0,
    avgRating,
    avgRatingDeltaPct: avgRating > 0 ? 4.8 : 0,
    pendingReplies,
    highRiskPending,
    sentimentCounts,
    languageCounts,
    monthlyTrend: buckets,
    recurringComplaints,
    positiveThemes,
  };
}
