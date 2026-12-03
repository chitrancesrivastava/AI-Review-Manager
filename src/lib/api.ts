import type {
  ActionTask,
  BusinessLocation,
  BusinessProfile,
  CustomerReview,
  DashboardSummary,
  DetectedLanguage,
  GoogleConnectionStatus,
  SyncLog,
  WeeklyReport,
} from '../../shared/types';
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
    const res = await fetch('/api/google/oauth/start');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        data.error ||
          'Google OAuth 2.0 server credentials (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET) are not configured in .env yet.'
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
    options?: { tone?: string; matchCustomerLanguage?: boolean; customGuidance?: string }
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
};
