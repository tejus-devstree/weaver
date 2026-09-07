import type { Project } from './ast.ts';

const PROVIDER_KEYS: Record<string, string[]> = {
  sendgrid: ['EMAIL_FROM', 'SENDGRID_API_KEY'],
  nodemailer: ['EMAIL_FROM', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS'],
  twilio: ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM'],
  firebase: ['FIREBASE_SERVICE_ACCOUNT'],
  s3: ['AWS_REGION', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'S3_BUCKET'],
};

export function integrationEnvLines(p: Project): string[] {
  const lines: string[] = [];
  for (const i of p.integrations) {
    if (i.capability === 'webhook') continue;
    lines.push(`${i.capability.toUpperCase()}_PROVIDER=${i.provider}`);
    for (const k of PROVIDER_KEYS[i.provider] ?? []) lines.push(`${k}=`);
  }
  return lines;
}

export async function writeIntegrationEnv(targetDir: string, p: Project): Promise<void> {
  const { readFile, writeFile } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const lines = integrationEnvLines(p);
  if (!lines.length) return;
  const path = join(targetDir, '.env');
  let current = '';
  try { current = await readFile(path, 'utf8'); } catch {
    // No .env yet: start from .env.example so the app still has DB_* and friends.
    // Without this the generated project writes an .env holding ONLY integration
    // keys, and boot dies on "DB_HOST is required".
    try { current = await readFile(join(targetDir, '.env.example'), 'utf8'); } catch { /* no example either */ }
  }
  const have = new Set(current.split('\n').map((l) => l.split('=')[0].trim()));
  const fresh = lines.filter((l) => !have.has(l.split('=')[0]));
  if (!fresh.length) return;
  const block = ['', '# --- Weaver integrations ---', ...fresh, ''].join('\n');
  await writeFile(path, current + block);
}
