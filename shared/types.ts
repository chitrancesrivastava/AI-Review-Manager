export type BusinessType = 'Restaurant' | 'Hotel' | 'Clinic' | 'Salon' | 'Local Business';
export type SentimentType = 'Positive' | 'Negative' | 'Neutral';
export type DetectedLanguage = 'English' | 'Hindi' | 'Hinglish';
export type UrgencyLevel = 'Low' | 'Medium' | 'High' | 'Critical';
export type RiskLevel = 'low' | 'medium' | 'high';
export type ReplyStatus = 'pending' | 'draft_ready' | 'approved' | 'published' | 'failed';
export type TaskPriority = 'critical' | 'high' | 'medium' | 'low';
export type TaskStatus = 'pending' | 'in_progress' | 'completed';
export type SourceMode = 'google_api' | 'demo';

export interface BusinessProfile {
  id: string;
  ownerEmail: string;
  businessName: string;
  businessType: BusinessType;
  city: string;
  defaultReplyTone: 'warm_professional' | 'empathetic_apology' | 'concise_polite';
  requireManualApprovalHighRisk: boolean;
  autoSyncEnabled: boolean;
  autoSyncIntervalMinutes: number;
}

export interface GoogleConnectionStatus {
  mode: SourceMode;
  oauthConfigured: boolean;
  geminiConfigured: boolean;
  supabaseConfigured: boolean;
  supabaseUrlConfigured: boolean;
  supabaseProjectRef?: string;
  connected: boolean;
  status: 'connected' | 'expired' | 'error' | 'disconnected' | 'demo';
  googleEmail?: string;
  googleAccountName?: string;
  expiresAt?: string;
  lastSyncedAt?: string;
  lastError?: string;
  requiredSetupSteps: string[];
}

export interface BusinessLocation {
  id: string;
  businessId: string;
  googleAccountName: string;
  googleLocationName: string;
  locationTitle: string;
  address: string;
  primaryCategory: string;
  isVerified: boolean;
  isSelected: boolean;
  sourceMode: SourceMode;
  lastSyncedAt?: string;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  syncError?: string;
}

export interface ReviewAnalysis {
  sentiment: SentimentType;
  emotions: string[];
  mainComplaint: string | null;
  secondaryComplaints: string[];
  detectedLanguage: DetectedLanguage;
  urgency: UrgencyLevel;
  riskLevel: RiskLevel;
  riskReasons: string[];
  requiresManualApproval: boolean;
  recommendedActions: Array<{
    problemDescription: string;
    suggestedSolution: string;
    department: string;
    priority: TaskPriority;
  }>;
  analyzedAt: string;
}

export interface CustomerReview {
  id: string;
  businessId: string;
  locationId: string;
  locationTitle: string;
  googleReviewId: string;
  googleReviewName?: string;
  reviewerName: string;
  reviewerPhotoUrl?: string;
  rating: number;
  comment: string;
  reviewCreatedAt: string;
  sourceMode: SourceMode;
  analysis?: ReviewAnalysis;
  aiDraftReply?: string;
  approvedReplyText?: string;
  ownerApproved: boolean;
  ownerApprovedAt?: string;
  replyStatus: ReplyStatus;
  googleReplyText?: string;
  googleReplyUpdatedAt?: string;
  publishError?: string;
}

export interface ActionTask {
  id: string;
  businessId: string;
  reviewId?: string;
  reviewerName?: string;
  locationId?: string;
  locationTitle?: string;
  title: string;
  problemDescription: string;
  suggestedSolution: string;
  assignedDepartment: string;
  priority: TaskPriority;
  deadline: string;
  status: TaskStatus;
  createdAt: string;
  updatedAt: string;
}

export interface WeeklyReport {
  id: string;
  businessId: string;
  weekLabel: string;
  weekStart: string;
  weekEnd: string;
  totalReviews: number;
  avgRating: number;
  sentimentBreakdown: {
    positive: number;
    neutral: number;
    negative: number;
  };
  topComplaints: Array<{
    topic: string;
    count: number;
    department: string;
    impact: string;
  }>;
  positiveHighlights: Array<{
    theme: string;
    count: number;
    quote: string;
  }>;
  executiveSummary: string;
  recommendations: string[];
  createdAt: string;
}

export interface SyncLog {
  id: string;
  triggerType: 'manual' | 'periodic' | 'oauth_initial';
  mode: SourceMode;
  reviewsFetched: number;
  reviewsAnalyzed: number;
  status: 'success' | 'error';
  message: string;
  createdAt: string;
}

export interface DashboardSummary {
  totalReviews: number;
  totalReviewsDeltaPct: number;
  avgRating: number;
  avgRatingDeltaPct: number;
  pendingReplies: number;
  highRiskPending: number;
  sentimentCounts: {
    Positive: number;
    Neutral: number;
    Negative: number;
  };
  languageCounts: {
    English: number;
    Hindi: number;
    Hinglish: number;
  };
  monthlyTrend: Array<{
    month: string;
    reviews: number;
    avgRating: number;
    positive: number;
    negative: number;
    isCurrent?: boolean;
  }>;
  recurringComplaints: Array<{
    issue: string;
    count: number;
    department: string;
    riskLevel: RiskLevel;
  }>;
  positiveThemes: Array<{
    theme: string;
    count: number;
  }>;
}

export type QrFeedbackType = 'voice' | 'written' | 'guided';

export interface QrExperienceSelection {
  label: string;
  sentiment: 'positive' | 'neutral' | 'negative';
}

export interface QrCampaign {
  id: string;
  businessId: string;
  locationId?: string;
  locationTitle?: string;
  slug: string;
  campaignName: string;
  businessName: string;
  businessType: BusinessType;
  city: string;
  googleReviewUrl: string;
  scanCount: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface QrVoiceSubmission {
  id: string;
  businessId: string;
  campaignId: string;
  locationId?: string;
  campaignName: string;
  feedbackType: QrFeedbackType;
  originalLanguage: string;
  emotion?: string;
  experienceTags?: QrExperienceSelection[];
  rating?: number;
  transcription?: string;
  feedbackText: string;
  customerName?: string;
  consentAccepted: boolean;
  continuedToGoogle: boolean;
  createdAt: string;
}
