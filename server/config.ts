import fs from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

export const config = {
  port: Number(process.env.PORT || 8787),
  appUrl: process.env.APP_URL || 'http://localhost:5173',
  tokenEncryptionKey:
    process.env.TOKEN_ENCRYPTION_KEY || 'dev-local-fallback-encryption-key-32b',
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim(),
  googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
  googleClientSecret: (process.env.GOOGLE_CLIENT_SECRET || '').trim(),
  googleRedirectUri: (
    process.env.GOOGLE_REDIRECT_URI || 'http://localhost:8787/api/google/oauth/callback'
  ).trim(),
  supabaseUrl: (process.env.SUPABASE_URL || '').trim(),
  supabaseServiceRoleKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
  autoSyncIntervalMinutes: Math.max(5, Number(process.env.AUTO_SYNC_INTERVAL_MINUTES || 15)),
};

export function refreshConfigInMemory(): void {
  config.geminiApiKey = (process.env.GEMINI_API_KEY || '').trim();
  config.geminiModel = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  config.googleClientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  config.googleClientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  config.googleRedirectUri = (
    process.env.GOOGLE_REDIRECT_URI || 'http://localhost:8787/api/google/oauth/callback'
  ).trim();
  config.supabaseUrl = (process.env.SUPABASE_URL || '').trim();
  config.supabaseServiceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
}

export async function persistEnvUpdates(updates: Record<string, string>): Promise<void> {
  const envPath = path.resolve(process.cwd(), '.env');
  let raw = '';
  try {
    raw = await fs.readFile(envPath, 'utf8');
  } catch {
    const examplePath = path.resolve(process.cwd(), '.env.example');
    raw = await fs.readFile(examplePath, 'utf8').catch(() => '');
  }

  const lines = raw.split(/\r?\n/);
  const applied = new Set<string>();

  const nextLines = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return line;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) return line;
    const key = line.slice(0, eqIdx).trim();
    if (Object.prototype.hasOwnProperty.call(updates, key)) {
      applied.add(key);
      return `${key}=${updates[key]}`;
    }
    return line;
  });

  for (const [k, v] of Object.entries(updates)) {
    if (!applied.has(k)) {
      nextLines.push(`${k}=${v}`);
    }
  }

  await fs.writeFile(envPath, nextLines.join('\n'), 'utf8');
  for (const [k, v] of Object.entries(updates)) {
    process.env[k] = v;
  }
  refreshConfigInMemory();
}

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
    steps.push('Add Google OAuth 2.0 Client ID & Secret for live Google Business Profile sync.');
  }
  if (!isGeminiConfigured()) {
    steps.push('Add your Gemini API key for live AI review analysis and Hinglish reply drafting.');
  }
  if (!isSupabaseConfigured()) {
    steps.push('Add your Supabase Service Role key to persist live data in PostgreSQL.');
  }
  return steps;
}
