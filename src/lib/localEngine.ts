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
  SentimentType,
  SyncLog,
  TaskPriority,
  UrgencyLevel,
  WeeklyReport,
} from '../../shared/types';
import {
  analyzeReviewText,
  detectLanguage as sharedDetectLanguage,
  generateFirstPersonReviewFromSelections,
  generateSafeReviewReply,
  type ReplyTargetLanguage,
} from '../../shared/reviewAnalyzer';
import {
  DEMO_BUSINESS_ID,
  incomingSyncBatch,
  initialDemoBusiness,
  initialDemoLocations,
  initialDemoQrCampaigns,
  initialDemoQrSubmissions,
  initialDemoReports,
  initialDemoReviews,
  initialDemoSyncLogs,
  initialDemoTasks,
} from './demoDataset';

export interface LocalWorkspaceState {
  business: BusinessProfile;
  connectionStatus: GoogleConnectionStatus;
  locations: BusinessLocation[];
  reviews: CustomerReview[];
  tasks: ActionTask[];
  reports: WeeklyReport[];
  syncLogs: SyncLog[];
  qrCampaigns: QrCampaign[];
  qrSubmissions: QrVoiceSubmission[];
  syncCursor: number;
}

const STORAGE_KEY = 'ai_review_manager_workspace_v2';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function detectLanguage(text: string): DetectedLanguage {
  return sharedDetectLanguage(text);
}

export function analyzeReviewLocal(review: CustomerReview): ReviewAnalysis {
  return analyzeReviewText(review);
}

export function generateSafeReplyLocal(
  review: CustomerReview,
  options?: {
    tone?: string;
    matchCustomerLanguage?: boolean;
    replyLanguage?: ReplyTargetLanguage;
    businessName?: string;
    customGuidance?: string;
  }
): { reply: string; languageUsed: DetectedLanguage } {
  const { reply, languageUsed } = generateSafeReviewReply(review, options);
  return { reply, languageUsed };
}

export function computeSummary(reviews: CustomerReview[]): DashboardSummary {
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
  const issueMap = new Map<string, { issue: string; count: number; department: string; riskLevel: RiskLevel }>();

  for (const r of reviews) {
    const s =
      r.analysis?.sentiment || (r.rating >= 4 ? 'Positive' : r.rating <= 2 ? 'Negative' : 'Neutral');
    sentimentCounts[s] += 1;

    const lang = r.analysis?.detectedLanguage || 'English';
    languageCounts[lang] += 1;

    if (r.analysis?.mainComplaint && r.rating <= 3) {
      const key = r.analysis.mainComplaint;
      const existing = issueMap.get(key);
      const dept = r.analysis.recommendedActions?.[0]?.department || 'Operations';
      if (existing) {
        existing.count += 1;
      } else {
        issueMap.set(key, {
          issue: key,
          count: 1,
          department: dept,
          riskLevel: r.analysis.riskLevel,
        });
      }
    }
  }

  const recurringComplaints = Array.from(issueMap.values()).sort((a, b) => b.count - a.count);

  const positiveThemes = [
    { theme: 'Signature Food & Taste Quality', count: reviews.filter((r) => r.rating >= 4).length },
    { theme: 'Attentive Staff & Hospitality', count: Math.max(1, reviews.filter((r) => r.rating === 5).length) },
    { theme: 'Cleanliness & Ambience', count: Math.max(1, Math.floor(reviews.length / 3)) },
  ];

  const monthlyTrend = [
    { month: 'Jul', reviews: 18, avgRating: 4.1, positive: 13, negative: 3 },
    { month: 'Aug', reviews: 22, avgRating: 4.2, positive: 16, negative: 3 },
    { month: 'Sep', reviews: 25, avgRating: 4.3, positive: 19, negative: 4 },
    { month: 'Oct', reviews: 21, avgRating: 4.0, positive: 14, negative: 5 },
    { month: 'Nov', reviews: 29, avgRating: 4.4, positive: 23, negative: 3 },
    {
      month: 'Dec',
      reviews: totalReviews + 24,
      avgRating: avgRating || 4.2,
      positive: sentimentCounts.Positive + 16,
      negative: sentimentCounts.Negative + 2,
      isCurrent: true,
    },
  ];

  return {
    totalReviews,
    totalReviewsDeltaPct: 18.4,
    avgRating,
    avgRatingDeltaPct: 6.2,
    pendingReplies,
    highRiskPending,
    sentimentCounts,
    languageCounts,
    monthlyTrend,
    recurringComplaints,
    positiveThemes,
  };
}

function defaultState(): LocalWorkspaceState {
  return {
    business: { ...initialDemoBusiness },
    connectionStatus: {
      mode: 'demo',
      oauthConfigured: false,
      geminiConfigured: false,
      supabaseConfigured: false,
      supabaseUrlConfigured: false,
      connected: false,
      status: 'demo',
      lastSyncedAt: new Date(Date.now() - 8 * 60 * 1000).toISOString(),
      requiredSetupSteps: [
        'Frontend Demo Mode active — backend server intentionally decoupled.',
        'When ready to go live: connect Node/Express API with Google Cloud OAuth 2.0 (GBP APIs), Gemini API key, and Supabase Postgres.',
      ],
    },
    locations: structuredClone(initialDemoLocations),
    reviews: structuredClone(initialDemoReviews),
    tasks: structuredClone(initialDemoTasks),
    reports: structuredClone(initialDemoReports),
    syncLogs: structuredClone(initialDemoSyncLogs),
    qrCampaigns: structuredClone(initialDemoQrCampaigns),
    qrSubmissions: structuredClone(initialDemoQrSubmissions),
    syncCursor: 0,
  };
}

function loadState(): LocalWorkspaceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = defaultState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<LocalWorkspaceState>;
    const hydrated: LocalWorkspaceState = {
      ...defaultState(),
      ...parsed,
      qrCampaigns:
        Array.isArray(parsed.qrCampaigns) && parsed.qrCampaigns.length > 0
          ? parsed.qrCampaigns
          : structuredClone(initialDemoQrCampaigns),
      qrSubmissions:
        Array.isArray(parsed.qrSubmissions) && parsed.qrSubmissions.length > 0
          ? parsed.qrSubmissions
          : structuredClone(initialDemoQrSubmissions),
    };
    return hydrated;
  } catch {
    return defaultState();
  }
}

function saveState(state: LocalWorkspaceState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota issues
  }
}

export const localEngine = {
  async bootstrap() {
    await wait(120);
    const state = loadState();
    return {
      business: state.business,
      connectionStatus: state.connectionStatus,
      locations: state.locations,
      reviews: state.reviews,
      tasks: state.tasks,
      reports: state.reports,
      syncLogs: state.syncLogs,
      qrCampaigns: state.qrCampaigns,
      qrSubmissions: state.qrSubmissions,
      summary: computeSummary(state.reviews),
    };
  },

  async resetDemoData() {
    await wait(150);
    const fresh = defaultState();
    saveState(fresh);
    return {
      ...fresh,
      summary: computeSummary(fresh.reviews),
    };
  },

  async connectDemoGoogleProfile(googleEmail = 'aarav.mehta@spicegarden.in') {
    await wait(450);
    const state = loadState();
    state.connectionStatus = {
      ...state.connectionStatus,
      mode: 'demo',
      connected: true,
      status: 'demo',
      googleEmail,
      googleAccountName: 'accounts/demo-10849201',
      lastSyncedAt: new Date().toISOString(),
    };
    state.syncLogs = [
      {
        id: `sync-${Date.now()}`,
        triggerType: 'oauth_initial',
        mode: 'demo',
        reviewsFetched: state.reviews.length,
        reviewsAnalyzed: state.reviews.filter((r) => Boolean(r.analysis)).length,
        status: 'success',
        message: `Connected ${googleEmail} in Demo OAuth Mode. Verified ${state.locations.length} business locations ready for sync.`,
        createdAt: new Date().toISOString(),
      },
      ...state.syncLogs,
    ];
    saveState(state);
    return { connectionStatus: state.connectionStatus, syncLogs: state.syncLogs };
  },

  async disconnectGoogle() {
    await wait(200);
    const state = loadState();
    state.connectionStatus = {
      ...state.connectionStatus,
      connected: false,
      status: 'demo',
      googleEmail: undefined,
    };
    saveState(state);
    return { ok: true };
  },

  async toggleLocation(id: string, isSelected: boolean) {
    await wait(120);
    const state = loadState();
    state.locations = state.locations.map((loc) =>
      loc.id === id ? { ...loc, isSelected } : loc
    );
    saveState(state);
    return { locations: state.locations };
  },

  async addDemoLocation(payload: { locationTitle: string; address: string; primaryCategory: string }) {
    await wait(200);
    const state = loadState();
    const loc: BusinessLocation = {
      id: `loc-${Date.now()}`,
      businessId: DEMO_BUSINESS_ID,
      googleAccountName: 'accounts/demo-10849201',
      googleLocationName: `accounts/demo-10849201/locations/${Date.now()}`,
      locationTitle: payload.locationTitle,
      address: payload.address,
      primaryCategory: payload.primaryCategory,
      isVerified: true,
      isSelected: true,
      sourceMode: 'demo',
      lastSyncedAt: new Date().toISOString(),
      syncStatus: 'synced',
    };
    state.locations = [...state.locations, loc];
    saveState(state);
    return { locations: state.locations, location: loc };
  },

  async deleteLocation(id: string) {
    await wait(150);
    const state = loadState();
    state.locations = state.locations.filter((l) => l.id !== id);
    saveState(state);
    return { locations: state.locations };
  },

  async createReview(payload: {
    reviewerName: string;
    rating: number;
    comment: string;
    locationId?: string;
    googleReviewId?: string;
    reviewCreatedAt?: string;
  }) {
    await wait(250);
    const state = loadState();
    const loc = state.locations.find((l) => l.id === payload.locationId) || state.locations[0];
    const externalId = payload.googleReviewId?.trim() || `demo-rev-${Date.now()}`;
    const existing = state.reviews.find((r) => r.googleReviewId === externalId);
    const base: CustomerReview = {
      id: existing?.id || `rev-${Date.now()}`,
      businessId: DEMO_BUSINESS_ID,
      locationId: loc?.id || '',
      locationTitle: loc?.locationTitle || 'Primary Location',
      googleReviewId: externalId,
      reviewerName: payload.reviewerName.trim(),
      rating: Math.min(5, Math.max(1, Number(payload.rating))),
      comment: payload.comment.trim(),
      reviewCreatedAt: payload.reviewCreatedAt || new Date().toISOString(),
      sourceMode: 'demo',
      ownerApproved: false,
      replyStatus: 'pending',
    };
    const analysis = analyzeReviewLocal(base);
    const { reply } = generateSafeReplyLocal({ ...base, analysis });
    const enriched: CustomerReview = {
      ...base,
      analysis,
      aiDraftReply: reply,
      replyStatus: 'draft_ready',
    };
    if (existing) {
      state.reviews = state.reviews.map((r) => (r.id === existing.id ? enriched : r));
    } else {
      state.reviews = [enriched, ...state.reviews];
    }
    saveState(state);
    return { review: enriched, summary: computeSummary(state.reviews) };
  },

  async deleteReview(id: string) {
    await wait(150);
    const state = loadState();
    state.reviews = state.reviews.filter((r) => r.id !== id);
    saveState(state);
    return { summary: computeSummary(state.reviews) };
  },

  async deleteReport(id: string) {
    await wait(150);
    const state = loadState();
    state.reports = state.reports.filter((r) => r.id !== id);
    saveState(state);
    return { ok: true };
  },

  async syncReviews() {
    await wait(550);
    const state = loadState();
    let added = 0;

    if (state.syncCursor < incomingSyncBatch.length) {
      const next = incomingSyncBatch[state.syncCursor];
      const baseReview: CustomerReview = {
        ...next,
        reviewCreatedAt: new Date().toISOString(),
      };
      const analysis = analyzeReviewLocal(baseReview);
      const { reply } = generateSafeReplyLocal({ ...baseReview, analysis });
      const enriched: CustomerReview = {
        ...baseReview,
        analysis,
        aiDraftReply: reply,
        replyStatus: 'draft_ready',
      };
      state.reviews = [enriched, ...state.reviews];
      state.syncCursor += 1;
      added = 1;
    }

    const now = new Date().toISOString();
    state.locations = state.locations.map((l) =>
      l.isSelected ? { ...l, lastSyncedAt: now, syncStatus: 'synced' } : l
    );
    state.connectionStatus = {
      ...state.connectionStatus,
      lastSyncedAt: now,
    };

    const log: SyncLog = {
      id: `sync-${Date.now()}`,
      triggerType: 'manual',
      mode: 'demo',
      reviewsFetched: added > 0 ? added : state.reviews.length,
      reviewsAnalyzed: added > 0 ? added : 0,
      status: 'success',
      message:
        added > 0
          ? `Fetched 1 new customer review in Demo Mode, ran multilingual AI analysis, and drafted a safe reply.`
          : `All ${state.locations.filter((l) => l.isSelected).length} selected locations are up to date (Demo Mode).`,
      createdAt: now,
    };

    state.syncLogs = [log, ...state.syncLogs];
    saveState(state);

    return {
      mode: 'demo' as const,
      reviewsFetched: log.reviewsFetched,
      reviewsAnalyzed: log.reviewsAnalyzed,
      reviews: state.reviews,
      locations: state.locations,
      summary: computeSummary(state.reviews),
      connectionStatus: state.connectionStatus,
      log,
    };
  },

  async analyzeReview(id: string) {
    await wait(450);
    const state = loadState();
    const target = state.reviews.find((r) => r.id === id);
    if (!target) throw new Error('Review not found');

    const analysis = analyzeReviewLocal(target);
    const updated: CustomerReview = { ...target, analysis };
    state.reviews = state.reviews.map((r) => (r.id === id ? updated : r));
    saveState(state);

    return {
      review: updated,
      usedLiveGemini: false,
      summary: computeSummary(state.reviews),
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
    await wait(500);
    const state = loadState();
    const target = state.reviews.find((r) => r.id === id);
    if (!target) throw new Error('Review not found');

    const { reply, languageUsed } = generateSafeReplyLocal(target, {
      ...options,
      businessName: state.business.businessName,
    });
    const updated: CustomerReview = {
      ...target,
      aiDraftReply: reply,
      replyStatus: target.ownerApproved ? 'approved' : 'draft_ready',
    };
    state.reviews = state.reviews.map((r) => (r.id === id ? updated : r));
    saveState(state);

    return { review: updated, languageUsed, usedLiveGemini: false };
  },

  async saveReplyDraft(id: string, replyText: string) {
    await wait(150);
    const state = loadState();
    const target = state.reviews.find((r) => r.id === id);
    if (!target) throw new Error('Review not found');

    const updated: CustomerReview = {
      ...target,
      aiDraftReply: replyText,
      approvedReplyText: target.ownerApproved ? replyText : target.approvedReplyText,
      replyStatus: target.ownerApproved ? 'approved' : 'draft_ready',
    };
    state.reviews = state.reviews.map((r) => (r.id === id ? updated : r));
    saveState(state);
    return { review: updated };
  },

  async approveReply(id: string, replyText?: string) {
    await wait(250);
    const state = loadState();
    const target = state.reviews.find((r) => r.id === id);
    if (!target) throw new Error('Review not found');

    const finalText = (replyText || target.aiDraftReply || '').trim();
    if (!finalText) throw new Error('Reply text cannot be empty');

    const updated: CustomerReview = {
      ...target,
      aiDraftReply: finalText,
      approvedReplyText: finalText,
      ownerApproved: true,
      ownerApprovedAt: new Date().toISOString(),
      replyStatus: 'approved',
    };
    state.reviews = state.reviews.map((r) => (r.id === id ? updated : r));
    saveState(state);
    return { review: updated };
  },

  async publishReply(id: string) {
    await wait(450);
    const state = loadState();
    const target = state.reviews.find((r) => r.id === id);
    if (!target) throw new Error('Review not found');

    if (!target.ownerApproved) {
      throw new Error('Owner approval is required before publishing any reply.');
    }

    const finalText = (target.approvedReplyText || target.aiDraftReply || '').trim();
    if (!finalText) throw new Error('Approved reply text is missing.');

    const updated: CustomerReview = {
      ...target,
      replyStatus: 'published',
      googleReplyText: finalText,
      googleReplyUpdatedAt: new Date().toISOString(),
    };
    state.reviews = state.reviews.map((r) => (r.id === id ? updated : r));
    saveState(state);

    return {
      review: updated,
      summary: computeSummary(state.reviews),
      demoModeNotice:
        'Demo Mode: Reply recorded as published locally. Live Google Maps posting activates once you connect Google OAuth 2.0 backend.',
    };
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
  }) {
    await wait(200);
    const state = loadState();
    const now = new Date().toISOString();
    const task: ActionTask = {
      id: `task-${Date.now()}`,
      businessId: DEMO_BUSINESS_ID,
      reviewId: payload.reviewId,
      reviewerName: payload.reviewerName,
      locationId: payload.locationId,
      locationTitle: payload.locationTitle,
      title: payload.title,
      problemDescription: payload.problemDescription,
      suggestedSolution: payload.suggestedSolution,
      assignedDepartment: payload.assignedDepartment,
      priority: payload.priority,
      deadline:
        payload.deadline || new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
    state.tasks = [task, ...state.tasks];
    saveState(state);
    return { task };
  },

  async updateTask(id: string, patch: Partial<ActionTask>) {
    await wait(150);
    const state = loadState();
    let updatedTask: ActionTask | null = null;
    state.tasks = state.tasks.map((t) => {
      if (t.id !== id) return t;
      updatedTask = { ...t, ...patch, updatedAt: new Date().toISOString() };
      return updatedTask;
    });
    if (!updatedTask) throw new Error('Task not found');
    saveState(state);
    return { task: updatedTask };
  },

  async deleteTask(id: string) {
    await wait(150);
    const state = loadState();
    state.tasks = state.tasks.filter((t) => t.id !== id);
    saveState(state);
    return { ok: true };
  },

  async generateReport() {
    await wait(550);
    const state = loadState();
    const summary = computeSummary(state.reviews);
    const now = new Date();
    const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const weekEnd = now.toISOString().slice(0, 10);

    const report: WeeklyReport = {
      id: `rep-${Date.now()}`,
      businessId: DEMO_BUSINESS_ID,
      weekLabel: `Weekly Pulse · ${now.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}`,
      weekStart,
      weekEnd,
      totalReviews: summary.totalReviews,
      avgRating: summary.avgRating,
      sentimentBreakdown: {
        positive: summary.sentimentCounts.Positive,
        neutral: summary.sentimentCounts.Neutral,
        negative: summary.sentimentCounts.Negative,
      },
      topComplaints: summary.recurringComplaints.slice(0, 3).map((c) => ({
        topic: c.issue,
        count: c.count,
        department: c.department,
        impact:
          c.riskLevel === 'high'
            ? 'Critical owner escalation required before public reply'
            : 'Impacts weekend conversion and repeat visits',
      })),
      positiveHighlights: [
        {
          theme: 'Consistent Food & Hospitality Praise',
          count: summary.sentimentCounts.Positive,
          quote:
            state.reviews.find((r) => r.rating >= 4)?.comment ||
            'Great service and quality!',
        },
      ],
      executiveSummary: `Across ${summary.totalReviews} analyzed customer reviews (English: ${summary.languageCounts.English}, Hinglish: ${summary.languageCounts.Hinglish}, Hindi: ${summary.languageCounts.Hindi}), your average rating stands at ${summary.avgRating}★ with ${summary.pendingReplies} replies awaiting final review and ${summary.highRiskPending} high-risk alert(s) gated for manual approval.`,
      recommendations: [
        'Prioritize closing open Critical & High tasks in Action Center within 24 hours.',
        'Keep weekend pass-checkers active to prevent 30–45 minute starter delays.',
        'Approve pending Hinglish replies to boost responsiveness and Google local ranking.',
      ],
      createdAt: now.toISOString(),
    };

    state.reports = [report, ...state.reports];
    saveState(state);
    return { report, usedLiveGemini: false };
  },

  async updateSettings(patch: Partial<BusinessProfile>) {
    await wait(180);
    const state = loadState();
    state.business = { ...state.business, ...patch };
    saveState(state);
    return { business: state.business };
  },

  async createQrCampaign(payload: {
    campaignName: string;
    locationId?: string;
    googleReviewUrl: string;
  }) {
    await wait(200);
    const state = loadState();
    const loc = state.locations.find((l) => l.id === payload.locationId);
    const baseSlug = `${state.business.businessName}-${payload.campaignName}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    const slug = `demo-${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    const campaign: QrCampaign = {
      id: `qr-${Date.now()}`,
      businessId: state.business.id,
      locationId: loc?.id,
      locationTitle: loc?.locationTitle,
      slug,
      campaignName: payload.campaignName.trim(),
      businessName: loc?.locationTitle || state.business.businessName,
      businessType: state.business.businessType,
      city: state.business.city,
      googleReviewUrl: payload.googleReviewUrl.trim(),
      scanCount: 0,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    state.qrCampaigns = [campaign, ...state.qrCampaigns];
    saveState(state);
    return { campaign };
  },

  async updateQrCampaign(id: string, patch: Partial<QrCampaign>) {
    await wait(150);
    const state = loadState();
    let updated: QrCampaign | null = null;
    state.qrCampaigns = state.qrCampaigns.map((c) => {
      if (c.id !== id) return c;
      updated = { ...c, ...patch, updatedAt: new Date().toISOString() };
      return updated;
    });
    if (!updated) throw new Error('QR campaign not found');
    saveState(state);
    return { campaign: updated };
  },

  async deleteQrCampaign(id: string) {
    await wait(150);
    const state = loadState();
    state.qrCampaigns = state.qrCampaigns.filter((c) => c.id !== id);
    saveState(state);
    return { ok: true };
  },

  async deleteQrSubmission(id: string) {
    await wait(150);
    const state = loadState();
    state.qrSubmissions = state.qrSubmissions.filter((s) => s.id !== id);
    saveState(state);
    return { ok: true };
  },

  async getPublicQrCampaign(slug: string): Promise<QrCampaign | null> {
    await wait(120);
    const state = loadState();
    return state.qrCampaigns.find((c) => c.slug === slug && c.isActive) || null;
  },

  async recordQrScan(slug: string) {
    const state = loadState();
    state.qrCampaigns = state.qrCampaigns.map((c) =>
      c.slug === slug && c.isActive ? { ...c, scanCount: c.scanCount + 1 } : c
    );
    saveState(state);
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
    await wait(250);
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
    await wait(250);
    const state = loadState();
    const created: QrVoiceSubmission = {
      id: `qr-sub-${Date.now()}`,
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
      createdAt: new Date().toISOString(),
    };
    state.qrSubmissions = [created, ...state.qrSubmissions];
    saveState(state);
    return created;
  },

  async updateQrSubmissionFeedback(submissionId: string, feedbackText: string) {
    const state = loadState();
    state.qrSubmissions = state.qrSubmissions.map((s) =>
      s.id === submissionId ? { ...s, feedbackText: feedbackText.trim() } : s
    );
    saveState(state);
  },

  async markQrContinuedToGoogle(submissionId: string) {
    const state = loadState();
    state.qrSubmissions = state.qrSubmissions.map((s) =>
      s.id === submissionId ? { ...s, continuedToGoogle: true } : s
    );
    saveState(state);
  },

  async promoteQrSubmissionToReview(
    submissionId: string,
    rating = 5,
    feedbackText?: string
  ) {
    const state = loadState();
    const sub = state.qrSubmissions.find((s) => s.id === submissionId);
    if (!sub) return null;
    if (feedbackText?.trim()) {
      sub.feedbackText = feedbackText.trim();
    }
    const resolvedRating = Math.min(5, Math.max(1, sub.rating ?? rating));
    const extId = `qr-${sub.id}`;
    const existing = state.reviews.find((r) => r.googleReviewId === extId);
    if (existing) {
      if (feedbackText?.trim()) {
        existing.comment = sub.feedbackText;
        existing.rating = resolvedRating;
        existing.analysis = analyzeReviewLocal(existing);
        existing.aiDraftReply = generateSafeReplyLocal(existing, {
          businessName: state.business.businessName,
        }).reply;
        saveState(state);
      }
      return existing;
    }

    const loc = state.locations.find((l) => l.id === sub.locationId);
    const base: CustomerReview = {
      id: `rev-${Date.now()}`,
      businessId: sub.businessId,
      locationId: sub.locationId || loc?.id || '',
      locationTitle: loc?.locationTitle || sub.campaignName,
      googleReviewId: extId,
      reviewerName: sub.customerName || 'QR Customer',
      rating: resolvedRating,
      comment: sub.feedbackText,
      reviewCreatedAt: sub.createdAt,
      sourceMode: 'demo',
      ownerApproved: false,
      replyStatus: 'pending',
    };
    const analysis = analyzeReviewLocal(base);
    const { reply } = generateSafeReplyLocal(
      { ...base, analysis },
      { businessName: state.business.businessName }
    );
    const enriched: CustomerReview = {
      ...base,
      analysis,
      aiDraftReply: reply,
      replyStatus: 'draft_ready',
    };
    state.reviews = [enriched, ...state.reviews];
    saveState(state);
    return enriched;
  },
};
