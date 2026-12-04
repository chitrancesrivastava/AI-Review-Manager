import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, type WorkspaceBootstrap } from '../lib/api';
import { computeSummary } from '../lib/localEngine';
import { computeProductionSummary } from '../lib/supabaseWorkspace';
import { getSupabaseClient } from '../lib/supabaseClient';
import type {
  ActionTask,
  BusinessProfile,
  CustomerReview,
  QrCampaign,
} from '../../shared/types';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}

export interface AuthSession {
  email: string;
  name: string;
  mode: 'supabase' | 'demo';
}

interface WorkspaceContextValue {
  data: WorkspaceBootstrap | null;
  loading: boolean;
  syncing: boolean;
  error: string | null;
  authUser: AuthSession | null;
  authInitialized: boolean;
  isProductionMode: boolean;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  selectedLocationId: string;
  setSelectedLocationId: (id: string) => void;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  refresh: () => Promise<void>;
  syncNow: () => Promise<void>;
  connectDemoGoogle: (email?: string) => Promise<void>;
  resetDemo: () => Promise<void>;
  demoTourOpen: boolean;
  setDemoTourOpen: (open: boolean) => void;
  demoTourStep: number;
  setDemoTourStep: (step: number) => void;
  updateReviewInState: (review: CustomerReview) => void;
  addReviewInState: (review: CustomerReview) => void;
  removeReviewInState: (reviewId: string) => void;
  addTaskInState: (task: ActionTask) => void;
  updateTaskInState: (task: ActionTask) => void;
  removeTaskInState: (taskId: string) => void;
  removeReportInState: (reportId: string) => void;
  updateBusinessInState: (business: BusinessProfile) => void;
  addQrCampaignInState: (campaign: QrCampaign) => void;
  updateQrCampaignInState: (campaign: QrCampaign) => void;
  removeQrCampaignInState: (campaignId: string) => void;
  removeQrSubmissionInState: (submissionId: string) => void;
  loginAsDemo: (email?: string, name?: string) => void;
  loginWithSupabase: (email: string, name?: string) => void;
  logout: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(undefined);

const AUTH_STORAGE_KEY = 'arm_auth_session_v1';

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<WorkspaceBootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [selectedLocationId, setSelectedLocationId] = useState<string>('all');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [demoTourOpen, setDemoTourOpen] = useState(false);
  const [demoTourStep, setDemoTourStep] = useState(0);
  const [authInitialized, setAuthInitialized] = useState(false);
  const [authUser, setAuthUser] = useState<AuthSession | null>(() => {
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<AuthSession>;
      if (
        (parsed.mode === 'demo' || parsed.mode === 'supabase') &&
        typeof parsed.email === 'string' &&
        typeof parsed.name === 'string'
      ) {
        return { email: parsed.email, name: parsed.name, mode: parsed.mode };
      }
      localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    } catch {
      return null;
    }
  });

  const isProductionMode = authUser?.mode === 'supabase';

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refresh = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.bootstrap();
      setData(res);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load workspace';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const sb = getSupabaseClient();
    if (!sb) {
      setAuthInitialized(true);
      void refresh();
      return;
    }

    sb.auth
      .getSession()
      .then(({ data: sessionData }) => {
        const user = sessionData.session?.user;
        if (user?.email) {
          const name =
            (user.user_metadata?.full_name as string) ||
            (user.user_metadata?.name as string) ||
            user.email.split('@')[0];
          const session: AuthSession = { email: user.email, name, mode: 'supabase' };
          localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
          setAuthUser(session);
        } else {
          setAuthUser((prev) => {
            if (prev?.mode === 'supabase') {
              localStorage.removeItem(AUTH_STORAGE_KEY);
              return null;
            }
            return prev;
          });
        }
        setAuthInitialized(true);
        void refresh();
      })
      .catch(() => {
        setAuthInitialized(true);
        void refresh();
      });

    const { data: listener } = sb.auth.onAuthStateChange((event, session) => {
      if (session?.user?.email) {
        const name =
          (session.user.user_metadata?.full_name as string) ||
          (session.user.user_metadata?.name as string) ||
          session.user.email.split('@')[0];
        const authSession: AuthSession = { email: session.user.email, name, mode: 'supabase' };
        localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(authSession));
        setAuthUser(authSession);
        if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
          void refresh();
        }
      } else if (event === 'SIGNED_OUT') {
        localStorage.removeItem(AUTH_STORAGE_KEY);
        setAuthUser(null);
        void refresh();
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, [refresh]);

  const syncNow = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await api.syncReviews();
      setData((prev) =>
        prev
          ? {
              ...prev,
              reviews: res.reviews,
              locations: res.locations,
              summary: res.summary,
              connectionStatus: res.connectionStatus,
              syncLogs: [res.log, ...prev.syncLogs],
            }
          : prev
      );
      pushToast({
        type: res.mode === 'google_api' ? 'success' : 'info',
        title:
          res.mode === 'google_api'
            ? res.reviewsFetched > 0
              ? `Synced ${res.reviewsFetched} Google review(s)`
              : 'Supabase Sync Completed'
            : 'Demo sync completed',
        description: res.log.message,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Sync failed',
        description: err instanceof Error ? err.message : 'Could not sync reviews',
      });
    } finally {
      setSyncing(false);
    }
  }, [pushToast]);

  const connectDemoGoogle = useCallback(
    async (email?: string) => {
      if (isProductionMode) {
        pushToast({
          type: 'info',
          title: 'Production Mode Active',
          description: 'Demo OAuth is disabled for Supabase production accounts.',
        });
        return;
      }
      const res = await api.connectDemoGoogle(email);
      setData((prev) =>
        prev
          ? {
              ...prev,
              connectionStatus: res.connectionStatus,
              syncLogs: res.syncLogs,
            }
          : prev
      );
      pushToast({
        type: 'success',
        title: 'Demo Google Business Profile Connected',
        description: `Linked ${res.connectionStatus.googleEmail} with ${data?.locations.length || 3} verified locations.`,
      });
    },
    [data?.locations.length, isProductionMode, pushToast]
  );

  const resetDemo = useCallback(async () => {
    if (isProductionMode) return;
    const fresh = await api.resetDemoData();
    setData(fresh);
    setDemoTourStep(0);
    pushToast({
      type: 'info',
      title: 'Demo Workspace Reset',
      description: 'Restored initial Hinglish, Hindi & High-Risk review dataset.',
    });
  }, [isProductionMode, pushToast]);

  const recompute = useCallback(
    (reviews: CustomerReview[]) =>
      isProductionMode ? computeProductionSummary(reviews) : computeSummary(reviews),
    [isProductionMode]
  );

  const updateReviewInState = useCallback(
    (review: CustomerReview) => {
      setData((prev) => {
        if (!prev) return prev;
        const reviews = prev.reviews.map((r) => (r.id === review.id ? review : r));
        return { ...prev, reviews, summary: recompute(reviews) };
      });
    },
    [recompute]
  );

  const addReviewInState = useCallback(
    (review: CustomerReview) => {
      setData((prev) => {
        if (!prev) return prev;
        const exists = prev.reviews.some((r) => r.id === review.id);
        const reviews = exists
          ? prev.reviews.map((r) => (r.id === review.id ? review : r))
          : [review, ...prev.reviews];
        return { ...prev, reviews, summary: recompute(reviews) };
      });
    },
    [recompute]
  );

  const removeReviewInState = useCallback(
    (reviewId: string) => {
      setData((prev) => {
        if (!prev) return prev;
        const reviews = prev.reviews.filter((r) => r.id !== reviewId);
        return { ...prev, reviews, summary: recompute(reviews) };
      });
    },
    [recompute]
  );

  const addTaskInState = useCallback((task: ActionTask) => {
    setData((prev) => (prev ? { ...prev, tasks: [task, ...prev.tasks] } : prev));
  }, []);

  const updateTaskInState = useCallback((task: ActionTask) => {
    setData((prev) =>
      prev ? { ...prev, tasks: prev.tasks.map((t) => (t.id === task.id ? task : t)) } : prev
    );
  }, []);

  const removeTaskInState = useCallback((taskId: string) => {
    setData((prev) =>
      prev ? { ...prev, tasks: prev.tasks.filter((t) => t.id !== taskId) } : prev
    );
  }, []);

  const removeReportInState = useCallback((reportId: string) => {
    setData((prev) =>
      prev ? { ...prev, reports: prev.reports.filter((r) => r.id !== reportId) } : prev
    );
  }, []);

  const updateBusinessInState = useCallback((business: BusinessProfile) => {
    setData((prev) => (prev ? { ...prev, business } : prev));
  }, []);

  const addQrCampaignInState = useCallback((campaign: QrCampaign) => {
    setData((prev) =>
      prev ? { ...prev, qrCampaigns: [campaign, ...prev.qrCampaigns] } : prev
    );
  }, []);

  const updateQrCampaignInState = useCallback((campaign: QrCampaign) => {
    setData((prev) =>
      prev
        ? {
            ...prev,
            qrCampaigns: prev.qrCampaigns.map((c) => (c.id === campaign.id ? campaign : c)),
          }
        : prev
    );
  }, []);

  const removeQrCampaignInState = useCallback((campaignId: string) => {
    setData((prev) =>
      prev
        ? {
            ...prev,
            qrCampaigns: prev.qrCampaigns.filter((c) => c.id !== campaignId),
          }
        : prev
    );
  }, []);

  const removeQrSubmissionInState = useCallback((submissionId: string) => {
    setData((prev) =>
      prev
        ? {
            ...prev,
            qrSubmissions: prev.qrSubmissions.filter((s) => s.id !== submissionId),
          }
        : prev
    );
  }, []);

  const loginAsDemo = useCallback(
    (email = 'aarav.mehta@spicegarden.in', name = 'Aarav Mehta') => {
      const sb = getSupabaseClient();
      if (sb) {
        void sb.auth.signOut();
      }
      const session: AuthSession = { email, name, mode: 'demo' };
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
      setAuthUser(session);
      void refresh();
    },
    [refresh]
  );

  const loginWithSupabase = useCallback(
    (email: string, name?: string) => {
      const session: AuthSession = { email, name: name || email.split('@')[0], mode: 'supabase' };
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
      setAuthUser(session);
      void refresh();
    },
    [refresh]
  );

  const logout = useCallback(async () => {
    const sb = getSupabaseClient();
    if (sb) await sb.auth.signOut();
    localStorage.removeItem(AUTH_STORAGE_KEY);
    setAuthUser(null);
    await refresh();
  }, [refresh]);

  return (
    <WorkspaceContext.Provider
      value={{
        data,
        loading,
        syncing,
        error,
        authUser,
        authInitialized,
        isProductionMode,
        globalSearch,
        setGlobalSearch,
        selectedLocationId,
        setSelectedLocationId,
        toasts,
        pushToast,
        dismissToast,
        refresh,
        syncNow,
        connectDemoGoogle,
        resetDemo,
        demoTourOpen,
        setDemoTourOpen,
        demoTourStep,
        setDemoTourStep,
        updateReviewInState,
        addReviewInState,
        removeReviewInState,
        addTaskInState,
        updateTaskInState,
        removeTaskInState,
        removeReportInState,
        updateBusinessInState,
        addQrCampaignInState,
        updateQrCampaignInState,
        removeQrCampaignInState,
        removeQrSubmissionInState,
        loginAsDemo,
        loginWithSupabase,
        logout,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used within WorkspaceProvider');
  return ctx;
}
