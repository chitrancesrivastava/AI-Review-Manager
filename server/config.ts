import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';
const PLACEHOLDER_KEY = 'replace-with-a-strong-32-char-random-secret';

function resolveEncryptionKey(): string {
  const configured = (process.env.TOKEN_ENCRYPTION_KEY || '').trim();
  if (configured && configured !== PLACEHOLDER_KEY && configured.length >= 32) {
    return configured;
  }
  if (isProduction) {
    throw new Error(
      'TOKEN_ENCRYPTION_KEY must be configured with at least 32 characters in production.'
    );
  }
  // Ephemeral key for local dev when TOKEN_ENCRYPTION_KEY is omitted
  return crypto.randomBytes(32).toString('hex');
}

export const config = {
  isProduction,
  port: Number(process.env.PORT || 8787),
  appUrl: (process.env.APP_URL || 'http://localhost:5173').trim(),
  tokenEncryptionKey: resolveEncryptionKey(),
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim(),
  googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
  googleClientSecret: (process.env.GOOGLE_CLIENT_SECRET || '').trim(),
  googleRedirectUri: (
    process.env.GOOGLE_REDIRECT_URI || 'http://localhost:8787/api/google/oauth/callback'
  ).trim(),
  supabaseUrl: (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim(),
  supabaseAnonKey: (process.env.VITE_SUPABASE_ANON_KEY || '').trim(),
  supabaseServiceRoleKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
  autoSyncIntervalMinutes: Math.max(5, Number(process.env.AUTO_SYNC_INTERVAL_MINUTES || 15)),
};

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(config.googleClientId && config.googleClientSecret && config.googleRedirectUri);
}

export function isGeminiConfigured(): boolean {
  return Boolean(config.geminiApiKey);
}

export function isSupabaseConfigured(): boolean {
  return Boolean(config.supabaseUrl && config.supabaseServiceRoleKey);
}

export function isSupabaseUrlConfigured(): boolean {
  return Boolean(config.supabaseUrl);
}

export function getSupabaseProjectRef(): string | undefined {
  if (!config.supabaseUrl) return undefined;
  const match = config.supabaseUrl.match(/^https:\/\/([^.]+)\.supabase\.co/i);
  return match?.[1];
}

export function getRequiredSetupSteps(): string[] {
  const steps: string[] = [];
  if (!isGoogleOAuthConfigured()) {
    steps.push('Configure Google OAuth 2.0 credentials on the server.');
  }
  if (!isGeminiConfigured()) {
    steps.push('Configure server-side Gemini API key for live AI processing.');
  }
  if (!isSupabaseConfigured()) {
    steps.push('Configure Supabase Service Role key on the server for PostgreSQL persistence.');
  }
  return steps;
}
