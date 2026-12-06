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
  SyncLog,
  WeeklyReport,
} from '../../shared/types';
import type { ReplyTargetLanguage } from '../../shared/reviewAnalyzer';
import { localEngine } from './localEngine';
import { getSupabaseClient } from './supabaseClient';
import { supabaseWorkspace } from './supabaseWorkspace';

export interface WorkspaceBootstrap {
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

async function isSupabaseSessionActive(): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb) return false;
  const { data } = await sb.auth.getSession();
  return Boolean(data.session?.user);
}

export const api = {
  bootstrap: async (): Promise<WorkspaceBootstrap> => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.bootstrap();
    }
    return localEngine.bootstrap();
  },

  resetDemoData: () => localEngine.resetDemoData(),

  connectDemoGoogle: (email?: string) => localEngine.connectDemoGoogleProfile(email),

  addDemoLocation: async (payload: {
    locationTitle: string;
    address: string;
    primaryCategory: string;
  }) => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.addLocation(payload);
    }
    return localEngine.addDemoLocation(payload);
  },

  deleteLocation: async (id: string) => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.deleteLocation(id);
    }
    return localEngine.deleteLocation(id);
  },

  createReview: async (payload: {
    reviewerName: string;
    rating: number;
    comment: string;
    locationId?: string;
    googleReviewId?: string;
    reviewCreatedAt?: string;
  }) => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.createReview(payload);
    }
    return localEngine.createReview(payload);
  },

  deleteReview: async (id: string) => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.deleteReview(id);
    }
    return localEngine.deleteReview(id);
  },

  startGoogleOAuth: async () => {
    const sb = getSupabaseClient();
    const { data: sessionData } = sb ? await sb.auth.getSession() : { data: { session: null } };
    const token = sessionData.session?.access_token;
    const res = await fetch('/api/google/oauth/start', {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        data.error || 'Google OAuth configuration is incomplete or requires an active sign-in.'
      );
    }
    return data as { authUrl: string };
  },

  disconnectGoogle: async () => {
    if (await isSupabaseSessionActive()) {
      const sb = getSupabaseClient()!;
      const bundle = await supabaseWorkspace.bootstrap();
      await sb.from('google_connection_statuses').delete().eq('business_id', bundle.business.id);
      return { ok: true };
    }
    return localEngine.disconnectGoogle();
  },

  toggleLocation: async (id: string, isSelected: boolean): Promise<{ locations: BusinessLocation[] }> => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.toggleLocation(id, isSelected);
    }
    return localEngine.toggleLocation(id, isSelected);
  },

  syncReviews: async (): Promise<{
    mode: 'google_api' | 'demo';
    reviewsFetched: number;
    reviewsAnalyzed: number;
    reviews: CustomerReview[];
    locations: BusinessLocation[];
    summary: DashboardSummary;
    connectionStatus: GoogleConnectionStatus;
    log: SyncLog;
  }> => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.syncReviews();
    }
    return localEngine.syncReviews();
  },

  analyzeReview: async (
    id: string
  ): Promise<{ review: CustomerReview; usedLiveGemini: boolean; summary: DashboardSummary }> => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.analyzeReview(id);
    }
    return localEngine.analyzeReview(id);
  },

  generateReply: async (
    id: string,
    options?: {
      tone?: string;
      matchCustomerLanguage?: boolean;
      replyLanguage?: ReplyTargetLanguage;
      customGuidance?: string;
    }
  ): Promise<{ review: CustomerReview; languageUsed: DetectedLanguage; usedLiveGemini: boolean }> => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.generateReply(id, options);
    }
    return localEngine.generateReply(id, options);
  },

  saveReplyDraft: async (id: string, replyText: string): Promise<{ review: CustomerReview }> => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.saveReplyDraft(id, replyText);
    }
    return localEngine.saveReplyDraft(id, replyText);
  },

  approveReply: async (id: string, replyText?: string): Promise<{ review: CustomerReview }> => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.approveReply(id, replyText);
    }
    return localEngine.approveReply(id, replyText);
  },

  publishReply: async (
    id: string
  ): Promise<{ review: CustomerReview; summary: DashboardSummary; demoModeNotice?: string }> => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.publishReply(id);
    }
    return localEngine.publishReply(id);
  },

  createTask: async (payload: {
    reviewId?: string;
    reviewerName?: string;
    locationId?: string;
    locationTitle?: string;
    title: string;
    problemDescription: string;
    suggestedSolution: string;
    assignedDepartment: string;
    priority: ActionTask['priority'];
    deadline?: string;
  }): Promise<{ task: ActionTask }> => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.createTask(payload);
    }
    return localEngine.createTask(payload);
  },

  updateTask: async (id: string, patch: Partial<ActionTask>): Promise<{ task: ActionTask }> => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.updateTask(id, patch);
    }
    return localEngine.updateTask(id, patch);
  },

  deleteTask: async (id: string): Promise<{ ok: boolean }> => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.deleteTask(id);
    }
    return localEngine.deleteTask(id);
  },

  generateReport: async (): Promise<{ report: WeeklyReport; usedLiveGemini: boolean }> => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.generateReport();
    }
    return localEngine.generateReport();
  },

  deleteReport: async (id: string): Promise<{ ok: boolean }> => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.deleteReport(id);
    }
    return localEngine.deleteReport(id);
  },

  updateSettings: async (patch: Partial<BusinessProfile>): Promise<{ business: BusinessProfile }> => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.updateSettings(patch);
    }
    return localEngine.updateSettings(patch);
  },

  createQrCampaign: async (payload: {
    campaignName: string;
    locationId?: string;
    googleReviewUrl: string;
  }): Promise<{ campaign: QrCampaign }> => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.createQrCampaign(payload);
    }
    return localEngine.createQrCampaign(payload);
  },

  updateQrCampaign: async (id: string, patch: Partial<QrCampaign>): Promise<{ campaign: QrCampaign }> => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.updateQrCampaign(id, patch);
    }
    return localEngine.updateQrCampaign(id, patch);
  },

  deleteQrCampaign: async (id: string): Promise<{ ok: boolean }> => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.deleteQrCampaign(id);
    }
    return localEngine.deleteQrCampaign(id);
  },

  deleteQrSubmission: async (id: string): Promise<{ ok: boolean }> => {
    if (await isSupabaseSessionActive()) {
      return supabaseWorkspace.deleteQrSubmission(id);
    }
    return localEngine.deleteQrSubmission(id);
  },

  // Public customer-facing QR endpoints (work unauthenticated for QR scanners)
  getPublicQrCampaign: async (slug: string): Promise<QrCampaign | null> => {
    if (slug.startsWith('demo-') || !getSupabaseClient()) {
      return localEngine.getPublicQrCampaign(slug);
    }
    const sbFound = await supabaseWorkspace.getPublicQrCampaign(slug);
    if (sbFound) return sbFound;
    return localEngine.getPublicQrCampaign(slug);
  },

  recordQrScan: async (slug: string): Promise<void> => {
    if (slug.startsWith('demo-') || !getSupabaseClient()) {
      return localEngine.recordQrScan(slug);
    }
    return supabaseWorkspace.recordQrScan(slug);
  },

  generateCustomerQrReview: async (payload: {
    slug: string;
    businessName: string;
    businessType?: string;
    emotion: string;
    rating: number;
    experiences: QrExperienceSelection[];
    language: 'English' | 'Hindi' | 'Hinglish';
    variation?: number;
  }): Promise<{ reviewText: string; usedLiveGemini: boolean }> => {
    if (payload.slug.startsWith('demo-') || !getSupabaseClient()) {
      return localEngine.generateCustomerQrReview(payload);
    }
    return supabaseWorkspace.generateCustomerQrReview(payload);
  },

  submitPublicQrFeedback: async (payload: {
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
  }): Promise<QrVoiceSubmission> => {
    if (payload.campaign.slug.startsWith('demo-') || !getSupabaseClient()) {
      return localEngine.submitPublicQrFeedback(payload);
    }
    return supabaseWorkspace.submitPublicQrFeedback(payload);
  },

  updateQrSubmissionFeedback: async (
    slug: string,
    submissionId: string,
    feedbackText: string
  ): Promise<void> => {
    if (slug.startsWith('demo-') || !getSupabaseClient()) {
      return localEngine.updateQrSubmissionFeedback(submissionId, feedbackText);
    }
    return supabaseWorkspace.updateQrSubmissionFeedback(submissionId, feedbackText);
  },

  markQrContinuedToGoogle: async (slug: string, submissionId: string): Promise<void> => {
    if (slug.startsWith('demo-') || !getSupabaseClient()) {
      return localEngine.markQrContinuedToGoogle(submissionId);
    }
    return supabaseWorkspace.markQrContinuedToGoogle(submissionId);
  },

  promoteQrSubmissionToReview: async (
    slug: string,
    submissionId: string,
    rating = 5,
    feedbackText?: string
  ): Promise<void> => {
    if (slug.startsWith('demo-') || !getSupabaseClient()) {
      await localEngine.promoteQrSubmissionToReview(submissionId, rating, feedbackText);
      return;
    }
    await supabaseWorkspace.promoteQrSubmissionToReview(submissionId, rating, feedbackText);
  },
};
