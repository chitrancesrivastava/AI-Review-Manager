import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config, isGoogleOAuthConfigured } from './config.js';
import { createOAuthStateToken } from './crypto.js';
import {
  analyzeReviewWithGemini,
  generateReplyWithGemini,
  generateWeeklyReportWithGemini,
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
  saveBusinessProfile,
  saveOAuthTokens,
  saveWeeklyReport,
  updateActionTask,
  updateLocationSelection,
  upsertReview,
} from './store.js';
import type { CustomerReview } from '../shared/types.js';
import {
  cleanText,
  isValidUuid,
  validateBusinessSettingsInput,
  validateTaskInput,
  TASK_STATUSES,
  TASK_PRIORITIES,
} from '../shared/validation.js';

interface AuthenticatedRequest extends Request {
  authUserId?: string;
  authEmail?: string;
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(cors({ origin: config.appUrl, credentials: true }));
app.use(express.json({ limit: '512kb' }));

// Security headers & cache prevention on API responses
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), geolocation=()');
  res.setHeader('Cache-Control', 'no-store');
  if (config.isProduction || req.secure) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// Enforce HTTPS in production
app.use((req, res, next) => {
  if (!config.isProduction) return next();
  const proto = req.headers['x-forwarded-proto'];
  if (req.secure || proto === 'https') return next();
  if (req.method === 'GET' || req.method === 'HEAD') {
    const host = req.headers.host;
    if (host) {
      return res.redirect(301, `https://${host}${req.originalUrl}`);
    }
  }
  return res.status(426).json({ error: 'HTTPS is required.' });
});

// Zero-dependency sliding-window rate limiter
function createRateLimiter(options: { windowMs: number; max: number; keyPrefix: string }) {
  const hits = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.keyPrefix}:${ip}`;
    const cutoff = now - options.windowMs;
    const recent = (hits.get(key) || []).filter((ts) => ts > cutoff);

    if (recent.length >= options.max) {
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: 'Too many requests. Please wait a moment before trying again.',
      });
    }

    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 5000) {
      for (const [k, list] of hits.entries()) {
        if (list.every((ts) => ts <= cutoff)) hits.delete(k);
      }
    }
    return next();
  };
}

const apiLimiter = createRateLimiter({ windowMs: 60_000, max: 120, keyPrefix: 'api' });
const oauthLimiter = createRateLimiter({ windowMs: 15 * 60_000, max: 15, keyPrefix: 'oauth' });
const aiLimiter = createRateLimiter({ windowMs: 5 * 60_000, max: 30, keyPrefix: 'ai' });

app.use('/api', apiLimiter);

// Supabase JWT verification client
let authVerifierClient: SupabaseClient | null = null;
function getAuthVerifier(): SupabaseClient | null {
  const key = config.supabaseServiceRoleKey || config.supabaseAnonKey;
  if (!config.supabaseUrl || !key) return null;
  if (!authVerifierClient) {
    authVerifierClient = createClient(config.supabaseUrl, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return authVerifierClient;
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  const verifier = getAuthVerifier();
  if (!verifier) {
    return res.status(503).json({ error: 'Authentication service is not configured.' });
  }

  try {
    const { data, error } = await verifier.auth.getUser(token);
    if (error || !data.user) {
      return res.status(401).json({ error: 'Invalid or expired session token.' });
    }
    req.authUserId = data.user.id;
    req.authEmail = data.user.email || undefined;
    return next();
  } catch {
    return res.status(401).json({ error: 'Authentication verification failed.' });
  }
}

// In-memory CSRF state map with 10-minute TTL bound to the initiating user
const pendingOAuthStates = new Map<string, { expiresAt: number; userId: string }>();

function cleanExpiredStates() {
  const now = Date.now();
  for (const [k, entry] of pendingOAuthStates.entries()) {
    if (entry.expiresAt < now) pendingOAuthStates.delete(k);
  }
}

function sendSafeServerError(res: Response, status = 500, publicMessage = 'Request failed.') {
  return res.status(status).json({ error: publicMessage });
}

async function runReviewSync(triggerType: 'manual' | 'periodic' | 'oauth_initial') {
  const state = await getWorkspaceState();
  const conn = buildConnectionStatus(state);

  if (!conn.connected) {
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
      message: 'Verified existing workspace reviews and AI analysis.',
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
          replyStatus: raw.replyText ? 'published' : existing?.replyStatus || 'pending',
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
    } catch {
      await markLocationSynced(loc.id, 'error', 'Location sync failed.');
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

// Minimal unauthenticated health probe (no internal metadata)
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    timestamp: new Date().toISOString(),
  });
});

// Protected workspace routes
app.get('/api/workspace/bootstrap', requireAuth, async (_req, res) => {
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
  } catch {
    sendSafeServerError(res, 500, 'Failed to load workspace.');
  }
});

// --- Google OAuth 2.0 Flow (Protected & Rate-Limited) ---
app.get('/api/google/oauth/start', oauthLimiter, requireAuth, (req: AuthenticatedRequest, res) => {
  if (!isGoogleOAuthConfigured()) {
    return res.status(400).json({
      error: 'Google OAuth 2.0 integration is not configured on the server.',
    });
  }
  if (!req.authUserId) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  cleanExpiredStates();
  const stateToken = createOAuthStateToken();
  pendingOAuthStates.set(stateToken, {
    expiresAt: Date.now() + 10 * 60 * 1000,
    userId: req.authUserId,
  });
  const authUrl = buildGoogleAuthUrl(stateToken);
  return res.json({ authUrl });
});

app.get('/api/google/oauth/callback', oauthLimiter, async (req, res) => {
  const { code, state, error } = req.query as Record<string, string | undefined>;
  const settingsUrl = `${config.appUrl}/app/settings`;

  if (error) {
    return res.redirect(`${settingsUrl}?oauth=error&reason=access_denied`);
  }
  if (!code || !state || !pendingOAuthStates.has(state)) {
    return res.redirect(`${settingsUrl}?oauth=error&reason=invalid_state`);
  }
  const stateMeta = pendingOAuthStates.get(state)!;
  pendingOAuthStates.delete(state);
  if (stateMeta.expiresAt < Date.now()) {
    return res.redirect(`${settingsUrl}?oauth=error&reason=expired_state`);
  }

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
  } catch {
    return res.redirect(`${settingsUrl}?oauth=error&reason=connection_failed`);
  }
});

app.post('/api/google/disconnect', requireAuth, async (_req, res) => {
  try {
    await clearOAuthConnection();
    res.json({ ok: true });
  } catch {
    sendSafeServerError(res, 500, 'Could not disconnect Google profile.');
  }
});

app.post('/api/locations/:id/select', requireAuth, async (req, res) => {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid location identifier.' });
  }
  try {
    const isSelected = Boolean((req.body as { isSelected?: unknown })?.isSelected);
    const locations = await updateLocationSelection(req.params.id, isSelected);
    return res.json({ locations });
  } catch {
    return sendSafeServerError(res, 500, 'Failed to update location.');
  }
});

app.post('/api/sync', aiLimiter, requireAuth, async (_req, res) => {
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
  } catch {
    await appendSyncLog({
      triggerType: 'manual',
      mode: 'google_api',
      reviewsFetched: 0,
      reviewsAnalyzed: 0,
      status: 'error',
      message: 'Review synchronization failed.',
    });
    sendSafeServerError(res, 500, 'Synchronization failed.');
  }
});

// --- AI Review Analysis & Safe Reply Endpoints ---
app.post('/api/reviews/:id/analyze', aiLimiter, requireAuth, async (req, res) => {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid review identifier.' });
  }
  try {
    const state = await getWorkspaceState();
    const review = state.reviews.find((r) => r.id === req.params.id);
    if (!review) return res.status(404).json({ error: 'Review not found.' });

    const { analysis, usedLiveGemini } = await analyzeReviewWithGemini(review, state.business);
    const updated = await upsertReview({ ...review, analysis });
    return res.json({
      review: updated,
      usedLiveGemini,
      summary: computeDashboardSummary((await getWorkspaceState()).reviews),
    });
  } catch {
    return sendSafeServerError(res, 500, 'Analysis failed.');
  }
});

app.post('/api/reviews/:id/reply/generate', aiLimiter, requireAuth, async (req, res) => {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid review identifier.' });
  }
  try {
    const state = await getWorkspaceState();
    const review = state.reviews.find((r) => r.id === req.params.id);
    if (!review) return res.status(404).json({ error: 'Review not found.' });

    const rawBody = (req.body || {}) as {
      tone?: unknown;
      matchCustomerLanguage?: unknown;
      customGuidance?: unknown;
    };

    const tone = cleanText(rawBody.tone, 40) || undefined;
    const matchCustomerLanguage =
      typeof rawBody.matchCustomerLanguage === 'boolean' ? rawBody.matchCustomerLanguage : true;
    const customGuidance = cleanText(rawBody.customGuidance, 300) || undefined;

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

    return res.json({ review: updated, languageUsed, usedLiveGemini });
  } catch {
    return sendSafeServerError(res, 500, 'Reply generation failed.');
  }
});

app.post('/api/reviews/:id/reply/save', requireAuth, async (req, res) => {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid review identifier.' });
  }
  try {
    const state = await getWorkspaceState();
    const review = state.reviews.find((r) => r.id === req.params.id);
    if (!review) return res.status(404).json({ error: 'Review not found.' });

    const replyText = cleanText((req.body as { replyText?: unknown })?.replyText, 2000);
    if (!replyText) {
      return res.status(400).json({ error: 'Reply text cannot be empty.' });
    }

    const updated = await upsertReview({
      ...review,
      aiDraftReply: replyText,
      ownerApproved: false,
      ownerApprovedAt: undefined,
      replyStatus: review.replyStatus === 'published' ? 'published' : 'draft_ready',
    });

    return res.json({ review: updated });
  } catch {
    return sendSafeServerError(res, 500, 'Failed to save draft.');
  }
});

app.post('/api/reviews/:id/reply/approve', requireAuth, async (req, res) => {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid review identifier.' });
  }
  try {
    const state = await getWorkspaceState();
    const review = state.reviews.find((r) => r.id === req.params.id);
    if (!review) return res.status(404).json({ error: 'Review not found.' });

    const incoming = cleanText((req.body as { replyText?: unknown })?.replyText, 2000);
    const finalReply = incoming || (review.aiDraftReply || '').trim();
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

    return res.json({ review: updated });
  } catch {
    return sendSafeServerError(res, 500, 'Approval failed.');
  }
});

app.post('/api/reviews/:id/reply/publish', requireAuth, async (req, res) => {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid review identifier.' });
  }
  try {
    const state = await getWorkspaceState();
    const review = state.reviews.find((r) => r.id === req.params.id);
    if (!review) return res.status(404).json({ error: 'Review not found.' });

    const replyToPublish = (review.approvedReplyText || review.aiDraftReply || '').trim();
    if (!review.ownerApproved || !replyToPublish) {
      return res.status(403).json({
        error: 'Owner approval is strictly required before publishing.',
      });
    }

    const conn = buildConnectionStatus(state);
    if (!conn.connected || review.sourceMode !== 'google_api' || !review.googleReviewName) {
      return res.status(412).json({
        error: 'Live Google publishing requires a connected Google Business Profile OAuth account.',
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

    return res.json({
      review: updated,
      summary: computeDashboardSummary((await getWorkspaceState()).reviews),
    });
  } catch {
    const state = await getWorkspaceState();
    const review = state.reviews.find((r) => r.id === req.params.id);
    if (review) {
      await upsertReview({
        ...review,
        replyStatus: 'failed',
        publishError: 'Publishing to Google Business Profile failed.',
      });
    }
    return sendSafeServerError(res, 500, 'Failed to publish reply to Google.');
  }
});

// --- Action Center Tasks ---
app.post('/api/tasks', requireAuth, async (req, res) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const checked = validateTaskInput({
    title: body.title,
    problemDescription: body.problemDescription,
    suggestedSolution: body.suggestedSolution,
    assignedDepartment: body.assignedDepartment,
    priority: body.priority,
    deadline: body.deadline,
  });
  if (!checked.valid || !checked.data) {
    return res.status(400).json({ error: checked.error || 'Invalid task input.' });
  }

  try {
    const state = await getWorkspaceState();
    const task = await createActionTask({
      businessId: state.business.id,
      reviewId: isValidUuid(body.reviewId) ? body.reviewId : undefined,
      reviewerName: cleanText(body.reviewerName, 100) || undefined,
      locationId: isValidUuid(body.locationId) ? body.locationId : undefined,
      locationTitle: cleanText(body.locationTitle, 140) || undefined,
      title: checked.data.title,
      problemDescription: checked.data.problemDescription,
      suggestedSolution: checked.data.suggestedSolution,
      assignedDepartment: checked.data.assignedDepartment,
      priority: checked.data.priority,
      deadline:
        checked.data.deadline ||
        new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      status: 'pending',
    });

    return res.status(201).json({ task });
  } catch {
    return sendSafeServerError(res, 500, 'Failed to create task.');
  }
});

app.patch('/api/tasks/:id', requireAuth, async (req, res) => {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid task identifier.' });
  }
  const raw = (req.body || {}) as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  if (
    typeof raw.status === 'string' &&
    TASK_STATUSES.includes(raw.status as (typeof TASK_STATUSES)[number])
  ) {
    patch.status = raw.status;
  }
  if (
    typeof raw.priority === 'string' &&
    TASK_PRIORITIES.includes(raw.priority as (typeof TASK_PRIORITIES)[number])
  ) {
    patch.priority = raw.priority;
  }
  if (typeof raw.title === 'string' && cleanText(raw.title, 160)) {
    patch.title = cleanText(raw.title, 160);
  }
  if (typeof raw.assignedDepartment === 'string' && cleanText(raw.assignedDepartment, 100)) {
    patch.assignedDepartment = cleanText(raw.assignedDepartment, 100);
  }
  if (Object.keys(patch).length === 0) {
    return res.status(400).json({ error: 'No valid fields provided to update.' });
  }

  try {
    const updated = await updateActionTask(req.params.id, patch);
    if (!updated) return res.status(404).json({ error: 'Task not found.' });
    return res.json({ task: updated });
  } catch {
    return sendSafeServerError(res, 500, 'Failed to update task.');
  }
});

app.delete('/api/tasks/:id', requireAuth, async (req, res) => {
  if (!isValidUuid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid task identifier.' });
  }
  try {
    await deleteActionTask(req.params.id);
    return res.json({ ok: true });
  } catch {
    return sendSafeServerError(res, 500, 'Failed to delete task.');
  }
});

// --- Weekly Reports ---
app.post('/api/reports/generate', aiLimiter, requireAuth, async (_req, res) => {
  try {
    const state = await getWorkspaceState();
    const { report, usedLiveGemini } = await generateWeeklyReportWithGemini(
      state.reviews,
      state.business
    );
    const saved = await saveWeeklyReport(report);
    res.status(201).json({ report: saved, usedLiveGemini });
  } catch {
    sendSafeServerError(res, 500, 'Report generation failed.');
  }
});

// --- Business Settings ---
app.patch('/api/settings', requireAuth, async (req, res) => {
  const raw = (req.body || {}) as Record<string, unknown>;
  const checked = validateBusinessSettingsInput({
    businessName: raw.businessName,
    businessType: raw.businessType,
    city: raw.city,
    defaultReplyTone: raw.defaultReplyTone,
    autoSyncIntervalMinutes: raw.autoSyncIntervalMinutes,
  });
  if (!checked.valid) {
    return res.status(400).json({ error: checked.error || 'Invalid settings payload.' });
  }

  try {
    const safePatch: Record<string, unknown> = {};
    if (raw.businessName !== undefined) safePatch.businessName = cleanText(raw.businessName, 140);
    if (raw.businessType !== undefined) safePatch.businessType = raw.businessType;
    if (raw.city !== undefined) safePatch.city = cleanText(raw.city, 100);
    if (raw.defaultReplyTone !== undefined) safePatch.defaultReplyTone = raw.defaultReplyTone;
    if (typeof raw.autoSyncEnabled === 'boolean') safePatch.autoSyncEnabled = raw.autoSyncEnabled;
    if (raw.autoSyncIntervalMinutes !== undefined) {
      safePatch.autoSyncIntervalMinutes = Number(raw.autoSyncIntervalMinutes);
    }

    const business = await saveBusinessProfile(safePatch);
    return res.json({ business });
  } catch {
    return sendSafeServerError(res, 500, 'Failed to save settings.');
  }
});

// Global error handler (hides stack traces and internal diagnostics)
app.use((_err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  res.status(500).json({ error: 'An unexpected server error occurred.' });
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
  } catch {
    if (!config.isProduction) {
      console.error('Periodic review sync failed.');
    }
  }
}, 60_000);

app.listen(config.port, () => {
  if (!config.isProduction) {
    console.log(`AI Review Manager API listening on http://localhost:${config.port}`);
  }
});
