import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config();

const TABLES = [
  'businesses',
  'business_locations',
  'reviews',
  'action_tasks',
  'weekly_reports',
  'sync_logs',
  'google_connection_statuses',
  'qr_campaigns',
  'qr_voice_submissions',
];

async function runBackup() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const encSecret = (process.env.TOKEN_ENCRYPTION_KEY || '').trim();

  if (!url || !serviceKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in .env to run encrypted backups.');
  }
  if (!encSecret || encSecret.length < 32 || encSecret === 'replace-with-a-strong-32-char-random-secret') {
    throw new Error('TOKEN_ENCRYPTION_KEY (32+ chars) is required in .env so backups stay encrypted at rest.');
  }

  const sb = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const snapshot = {
    createdAt: new Date().toISOString(),
    tables: {},
  };

  for (const table of TABLES) {
    const { data, error } = await sb.from(table).select('*');
    if (error) throw new Error(`Failed reading ${table}: ${error.message}`);
    snapshot.tables[table] = data || [];
  }

  const key = crypto.createHash('sha256').update(encSecret).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plain = Buffer.from(JSON.stringify(snapshot), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();

  const outDir = path.resolve(process.cwd(), '.backups');
  await fs.mkdir(outDir, { recursive: true });
  const dateStamp = new Date().toISOString().slice(0, 10);
  const outFile = path.join(outDir, `supabase-backup-${dateStamp}.enc.json`);

  await fs.writeFile(
    outFile,
    JSON.stringify(
      {
        alg: 'aes-256-gcm',
        iv: iv.toString('base64'),
        tag: tag.toString('base64'),
        ciphertext: encrypted.toString('base64'),
      },
      null,
      2
    ),
    'utf8'
  );

  // Enforce 30-day local retention
  const files = await fs.readdir(outDir);
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  for (const f of files) {
    if (!f.startsWith('supabase-backup-') || !f.endsWith('.enc.json')) continue;
    const stat = await fs.stat(path.join(outDir, f));
    if (stat.mtimeMs < cutoff) {
      await fs.unlink(path.join(outDir, f));
    }
  }

  console.log(`Encrypted backup written to ${outFile}`);
}

runBackup().catch((err) => {
  console.error(err instanceof Error ? err.message : 'Backup failed');
  process.exit(1);
});
