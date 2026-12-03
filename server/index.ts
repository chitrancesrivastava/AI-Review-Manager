import express from 'express';
import cors from 'cors';
import { config, isGoogleOAuthConfigured, persistEnvUpdates } from './config.js';
import { createOAuthStateToken } from './crypto.js';
import {
  analyzeReviewWithGemini,
  generateReplyWithGemini,
  generateWeeklyReportWithGemini,
  resetGeminiClient,
} from './services/geminiService.js';
import {
  buildGoogleAuthUrl,
  exchangeCodeForTokens,
  fetchGoogleAccounts,
  fetchGoogleLocationReviews,
  fetchGoogleLocationsForAccount,
  fetchGoogleUserEmail,
  publishReplyToGoogleApi,
} from './services/googleBusinessService.js';
import {
  appendSyncLog,
  buildConnectionStatus,
  clearOAuthConnection,
  computeDashboardSummary,
  createActionTask,
  deleteActionTask,
  getValidGoogleAccessToken,
  getWorkspaceState,
  markLocationSynced,
  replaceLocationsFromGoogle,
  resetSupabaseClient,
  saveBusinessProfile,
  saveOAuthTokens,
  saveWeeklyReport,
  updateActionTask,
  updateLocationSelection,
  upsertReview,
} from './store.js';
import type { CustomerReview } from '../shared/types.js';

const app = express();
app.use(cors({ origin: config.appUrl, credentials: true }));
app.use(express.json({ limit: '1mb' }));

// In-memory CSRF state map with 10-minute TTL
const pendingOAuthStates = new Map<string, number>();

function cleanExpiredStates() {
  const now = Date.now();
  for (const [k, exp] of pendingOAuthStates.entries()) {
    if (exp < now) pendingOAuthStates.delete(k);
  }
}

async function runReviewSync(triggerType: 'manual' | 'periodic' | 'oauth_initial') {
  const state = await getWorkspaceState();
  const conn = buildConnectionStatus(state);

  if (!conn.connected) {
    // Demo mode: analyze any unanalyzed demo reviews honestly without fabricating Google API fetches
    let analyzedCount = 0;
    for (const review of state.reviews) {
      if (!review.analysis) {
        const { analysis } = await analyzeReviewWithGemini(review, state.business);
        await upsertReview({ ...review, analysis });
        analyzedCount += 1;
      }
    }
    const log = await appendSyncLog({
      triggerType,
      mode: 'demo',
      reviewsFetched: 0,
      reviewsAnalyzed: analyzedCount,
      status: 'success',
      message:
        'Demo mode active: Google Business Profile API is not connected. Verified existing demo reviews and AI analysis.',
    });
    return { mode: 'demo' as const, reviewsFetched: 0, reviewsAnalyzed: analyzedCount, log };
  }

  const accessToken = await getValidGoogleAccessToken();
  const selectedLocations = state.locations.filter((l) => l.isSelected);
  let totalFetched = 0;
  let totalAnalyzed = 0;

  for (const loc of selectedLocations) {
    try {
      await markLocationSynced(loc.id, 'syncing');
      const rawReviews = await fetchGoogleLocationReviews(accessToken, loc.googleLocationName);
      totalFetched += rawReviews.length;

      for (const raw of rawReviews) {
        const existing = state.reviews.find((r) => r.googleReviewId === raw.googleReviewId);
        const baseReview: CustomerReview = {
          id: existing?.id || crypto.randomUUID(),
          businessId: state.business.id,
          locationId: loc.id,
          locationTitle: loc.locationTitle,
          googleReviewId: raw.googleReviewId,
          googleReviewName: raw.googleReviewName,
          reviewerName: raw.reviewerName,
          reviewerPhotoUrl: raw.reviewerPhotoUrl,
          rating: raw.rating,
          comment: raw.comment,
          reviewCreatedAt: raw.createTime,
          sourceMode: 'google_api',
          analysis: existing?.analysis,
          aiDraftReply: existing?.aiDraftReply,
          approvedReplyText: existing?.approvedReplyText,
          ownerApproved: existing?.ownerApproved ?? false,
          ownerApprovedAt: existing?.ownerApprovedAt,
          replyStatus: raw.replyText
            ? 'published'
            : existing?.replyStatus || 'pending',
          googleReplyText: raw.replyText || existing?.googleReplyText,
          googleReplyUpdatedAt: raw.replyUpdateTime || existing?.googleReplyUpdatedAt,
        };

        if (!baseReview.analysis) {
          const { analysis } = await analyzeReviewWithGemini(baseReview, state.business);
          baseReview.analysis = analysis;
          totalAnalyzed += 1;
        }
        if (!baseReview.aiDraftReply && baseReview.replyStatus === 'pending') {
          const { reply } = await generateReplyWithGemini(baseReview, state.business);
          baseReview.aiDraftReply = reply;
          baseReview.replyStatus = 'draft_ready';
        }

        await upsertReview(baseReview);
      }

      await markLocationSynced(loc.id, 'synced');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Location sync failed';
      await markLocationSynced(loc.id, 'error', msg);
    }
  }

  const log = await appendSyncLog({
    triggerType,
    mode: 'google_api',
    reviewsFetched: totalFetched,
    reviewsAnalyzed: totalAnalyzed,
    status: 'success',
    message: `Synced ${totalFetched} reviews across ${selectedLocations.length} Google Business location(s); AI-analyzed ${totalAnalyzed} new review(s).`,
  });

  return {
    mode: 'google_api' as const,
    reviewsFetched: totalFetched,
    reviewsAnalyzed: totalAnalyzed,
    log,
  };
}

app.get('/api/health', async (_req, res) => {
  const state = await getWorkspaceState();
  res.json({
    ok: true,
    connectionStatus: buildConnectionStatus(state),
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/workspace/bootstrap', async (_req, res) => {
  try {
    const state = await getWorkspaceState();
    const connectionStatus = buildConnectionStatus(state);
    const summary = computeDashboardSummary(state.reviews);
    res.json({
      business: state.business,
      connectionStatus,
      locations: state.locations,
      reviews: state.reviews,
      tasks: state.tasks,
      reports: state.reports,
      syncLogs: state.syncLogs,
      summary,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load workspace' });
  }
});

// --- Google OAuth 2.0 Flow ---
app.get('/api/google/oauth/start', (_req, res) => {
  if (!isGoogleOAuthConfigured()) {
    return res.status(400).json({
      error:
        'Google OAuth 2.0 credentials are not configured on the server. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI in .env.',
    });
  }
  cleanExpiredStates();
  const stateToken = createOAuthStateToken();
  pendingOAuthStates.set(stateToken, Date.now() + 10 * 60 * 1000);
  const authUrl = buildGoogleAuthUrl(stateToken);
  return res.json({ authUrl });
});

app.get('/api/google/oauth/callback', async (req, res) => {
  const { code, state, error } = req.query as Record<string, string | undefined>;
  const settingsUrl = `${config.appUrl}/app/settings`;

  if (error) {
    return res.redirect(`${settingsUrl}?oauth=error&reason=${encodeURIComponent(error)}`);
  }
  if (!code || !state || !pendingOAuthStates.has(state)) {
    return res.redirect(
      `${settingsUrl}?oauth=error&reason=${encodeURIComponent('Invalid or expired OAuth state token')}`
    );
  }
  pendingOAuthStates.delete(state);

  try {
    const tokens = await exchangeCodeForTokens(code);
    const email = await fetchGoogleUserEmail(tokens.access_token);
    const accounts = await fetchGoogleAccounts(tokens.access_token);
    const primaryAccount = accounts[0];

    await saveOAuthTokens({
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresIn: tokens.expires_in,
      scope: tokens.scope,
      googleEmail: email,
      googleAccountName: primaryAccount?.accountName,
      googleAccountId: primaryAccount?.name,
    });

    const workspace = await getWorkspaceState();
    const discoveredLocations = [];
    for (const acc of accounts) {
      const locs = await fetchGoogleLocationsForAccount(tokens.access_token, acc.name);
      for (const l of locs) {
        discoveredLocations.push({
          businessId: workspace.business.id,
          googleAccountName: l.accountName,
          googleLocationName: l.resourceName,
          locationTitle: l.title,
          address: l.address,
          primaryCategory: l.primaryCategory,
          isVerified: l.isVerified,
          isSelected: l.isVerified,
          sourceMode: 'google_api' as const,
          syncStatus: 'idle' as const,
        });
      }
    }

    if (discoveredLocations.length > 0) {
      await replaceLocationsFromGoogle(discoveredLocations);
      await runReviewSync('oauth_initial');
    }

    return res.redirect(`${settingsUrl}?oauth=success`);
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Google OAuth connection failed';
    return res.redirect(`${settingsUrl}?oauth=error&reason=${encodeURIComponent(reason)}`);
  }
});

app.post('/api/google/disconnect', async (_req, res) => {
  try {
    await clearOAuthConnection();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Disconnect failed' });
  }
});

app.post('/api/locations/:id/select', async (req, res) => {
  try {
    const { isSelected } = req.body as { isSelected: boolean };
    const locations = await updateLocationSelection(req.params.id, Boolean(isSelected));
    res.json({ locations });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update location' });
  }
});

app.post('/api/sync', async (_req, res) => {
  try {
    const result = await runReviewSync('manual');
    const state = await getWorkspaceState();
    res.json({
      ...result,
      reviews: state.reviews,
      locations: state.locations,
      summary: computeDashboardSummary(state.reviews),
      connectionStatus: buildConnectionStatus(state),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Sync failed';
    await appendSyncLog({
      triggerType: 'manual',
      mode: 'google_api',
      reviewsFetched: 0,
      reviewsAnalyzed: 0,
      status: 'error',
      message,
    });
    res.status(500).json({ error: message });
  }
});

// --- AI Review Analysis & Safe Reply Endpoints ---
app.post('/api/reviews/:id/analyze', async (req, res) => {
  try {
    const state = await getWorkspaceState();
    const review = state.reviews.find((r) => r.id === req.params.id);
    if (!review) return res.status(404).json({ error: 'Review not found' });

    const { analysis, usedLiveGemini } = await analyzeReviewWithGemini(review, state.business);
    const updated = await upsertReview({ ...review, analysis });
    res.json({
      review: updated,
      usedLiveGemini,
      summary: computeDashboardSummary((await getWorkspaceState()).reviews),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Analysis failed' });
  }
});

app.post('/api/reviews/:id/reply/generate', async (req, res) => {
  try {
    const state = await getWorkspaceState();
    const review = state.reviews.find((r) => r.id === req.params.id);
    if (!review) return res.status(404).json({ error: 'Review not found' });

    const { tone, matchCustomerLanguage, customGuidance } = (req.body || {}) as {
      tone?: string;
      matchCustomerLanguage?: boolean;
      customGuidance?: string;
    };

    const { reply, languageUsed, usedLiveGemini } = await generateReplyWithGemini(
      review,
      state.business,
      { tone, matchCustomerLanguage, customGuidance }
    );

    const updated = await upsertReview({
      ...review,
      aiDraftReply: reply,
      ownerApproved: false,
      ownerApprovedAt: undefined,
      replyStatus: review.replyStatus === 'published' ? 'published' : 'draft_ready',
    });

    res.json({ review: updated, languageUsed, usedLiveGemini });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Reply generation failed' });
  }
});

app.post('/api/reviews/:id/reply/save', async (req, res) => {
  try {
    const state = await getWorkspaceState();
    const review = state.reviews.find((r) => r.id === req.params.id);
    if (!review) return res.status(404).json({ error: 'Review not found' });

    const { replyText } = req.body as { replyText: string };
    if (!replyText || !replyText.trim()) {
      return res.status(400).json({ error: 'Reply text cannot be empty' });
    }

    const updated = await upsertReview({
      ...review,
      aiDraftReply: replyText.trim(),
      ownerApproved: false,
      ownerApprovedAt: undefined,
      replyStatus: review.replyStatus === 'published' ? 'published' : 'draft_ready',
    });

    res.json({ review: updated });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save draft' });
  }
});

app.post('/api/reviews/:id/reply/approve', async (req, res) => {
  try {
    const state = await getWorkspaceState();
    const review = state.reviews.find((r) => r.id === req.params.id);
    if (!review) return res.status(404).json({ error: 'Review not found' });

    const { replyText } = (req.body || {}) as { replyText?: string };
    const finalReply = (replyText || review.aiDraftReply || '').trim();
    if (!finalReply) {
      return res.status(400).json({ error: 'Generate or write a reply before approving.' });
    }

    const updated = await upsertReview({
      ...review,
      aiDraftReply: finalReply,
      approvedReplyText: finalReply,
      ownerApproved: true,
      ownerApprovedAt: new Date().toISOString(),
      replyStatus: review.replyStatus === 'published' ? 'published' : 'approved',
      publishError: undefined,
    });

    res.json({ review: updated });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Approval failed' });
  }
});

app.post('/api/reviews/:id/reply/publish', async (req, res) => {
  try {
    const state = await getWorkspaceState();
    const review = state.reviews.find((r) => r.id === req.params.id);
    if (!review) return res.status(404).json({ error: 'Review not found' });

    const replyToPublish = (review.approvedReplyText || review.aiDraftReply || '').trim();
    if (!review.ownerApproved || !replyToPublish) {
      return res.status(403).json({
        error:
          'Owner approval is strictly required before publishing. Click "Approve Reply" first.',
      });
    }

    if (
      (review.analysis?.riskLevel === 'high' || review.analysis?.requiresManualApproval) &&
      !review.ownerApproved
    ) {
      return res.status(403).json({
        error:
          'High-risk review flagged by Smart Risk Detection. Manual owner approval is mandatory.',
      });
    }

    const conn = buildConnectionStatus(state);
    if (!conn.connected || review.sourceMode !== 'google_api' || !review.googleReviewName) {
      // Never fabricate Google Business Profile publishing success when Google OAuth is disconnected
      return res.status(412).json({
        error:
          'Reply is approved and saved, but live Google publishing requires a connected Google Business Profile OAuth 2.0 account and GBP API access.',
        requiresGoogleOAuth: true,
        review,
      });
    }

    const accessToken = await getValidGoogleAccessToken();
    const published = await publishReplyToGoogleApi(
      accessToken,
      review.googleReviewName,
      replyToPublish
    );

    const updated = await upsertReview({
      ...review,
      replyStatus: 'published',
      googleReplyText: published.comment,
      googleReplyUpdatedAt: published.updateTime,
      publishError: undefined,
    });

    res.json({
      review: updated,
      summary: computeDashboardSummary((await getWorkspaceState()).reviews),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to publish to Google';
    const state = await getWorkspaceState();
    const review = state.reviews.find((r) => r.id === req.params.id);
    if (review) {
      await upsertReview({ ...review, replyStatus: 'failed', publishError: msg });
    }
    res.status(500).json({ error: msg });
  }
});

// --- Action Center Tasks ---
app.post('/api/tasks', async (req, res) => {
  try {
    const state = await getWorkspaceState();
    const body = req.body as {
      reviewId?: string;
      reviewerName?: string;
      locationId?: string;
      locationTitle?: string;
      title: string;
      problemDescription: string;
      suggestedSolution: string;
      assignedDepartment: string;
      priority: 'critical' | 'high' | 'medium' | 'low';
      deadline?: string;
    };

    if (!body.title || !body.problemDescription) {
      return res.status(400).json({ error: 'Task title and problem description are required' });
    }

    const task = await createActionTask({
      businessId: state.business.id,
      reviewId: body.reviewId,
      reviewerName: body.reviewerName,
      locationId: body.locationId,
      locationTitle: body.locationTitle,
      title: body.title,
      problemDescription: body.problemDescription,
      suggestedSolution: body.suggestedSolution || 'Assign department owner and verify fix.',
      assignedDepartment: body.assignedDepartment || 'Operations',
      priority: body.priority || 'medium',
      deadline:
        body.deadline || new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      status: 'pending',
    });

    res.status(201).json({ task });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create task' });
  }
});

app.patch('/api/tasks/:id', async (req, res) => {
  try {
    const updated = await updateActionTask(req.params.id, req.body);
    if (!updated) return res.status(404).json({ error: 'Task not found' });
    res.json({ task: updated });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update task' });
  }
});

app.delete('/api/tasks/:id', async (req, res) => {
  try {
    await deleteActionTask(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete task' });
  }
});

// --- Weekly Reports ---
app.post('/api/reports/generate', async (_req, res) => {
  try {
    const state = await getWorkspaceState();
    const { report, usedLiveGemini } = await generateWeeklyReportWithGemini(
      state.reviews,
      state.business
    );
    const saved = await saveWeeklyReport(report);
    res.status(201).json({ report: saved, usedLiveGemini });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Report generation failed' });
  }
});

// --- Business Settings ---
app.patch('/api/settings', async (req, res) => {
  try {
    const business = await saveBusinessProfile(req.body);
    res.json({ business });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save settings' });
  }
});

// --- Server-Side Credential Configuration (Local .env Persistence) ---
app.post('/api/system/configure', async (req, res) => {
  try {
    const body = (req.body || {}) as {
      geminiApiKey?: string;
      googleClientId?: string;
      googleClientSecret?: string;
      googleRedirectUri?: string;
      supabaseServiceRoleKey?: string;
    };

    const updates: Record<string, string> = {};
    if (body.geminiApiKey?.trim()) updates.GEMINI_API_KEY = body.geminiApiKey.trim();
    if (body.googleClientId?.trim()) updates.GOOGLE_CLIENT_ID = body.googleClientId.trim();
    if (body.googleClientSecret?.trim()) updates.GOOGLE_CLIENT_SECRET = body.googleClientSecret.trim();
    if (body.googleRedirectUri?.trim()) updates.GOOGLE_REDIRECT_URI = body.googleRedirectUri.trim();
    if (body.supabaseServiceRoleKey?.trim()) {
      updates.SUPABASE_SERVICE_ROLE_KEY = body.supabaseServiceRoleKey.trim();
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'Provide at least one key or credential to save.' });
    }

    await persistEnvUpdates(updates);
    if (updates.GEMINI_API_KEY) resetGeminiClient();
    if (updates.SUPABASE_SERVICE_ROLE_KEY) resetSupabaseClient();

    const state = await getWorkspaceState();
    res.json({
      ok: true,
      connectionStatus: buildConnectionStatus(state),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to save credentials',
    });
  }
});

// Periodic automatic review sync scheduler
let lastAutoSyncAt = Date.now();
setInterval(async () => {
  try {
    const state = await getWorkspaceState();
    if (!state.business.autoSyncEnabled) return;
    const conn = buildConnectionStatus(state);
    if (!conn.connected) return;
    const intervalMs = Math.max(5, state.business.autoSyncIntervalMinutes) * 60 * 1000;
    if (Date.now() - lastAutoSyncAt >= intervalMs) {
      lastAutoSyncAt = Date.now();
      await runReviewSync('periodic');
    }
  } catch (err) {
    console.error('Periodic sync error:', err);
  }
}, 60_000);

app.listen(config.port, () => {
  console.log(`AI Review Manager API listening on http://localhost:${config.port}`);
});
