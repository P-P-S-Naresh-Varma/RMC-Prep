import crypto from 'node:crypto';

const EPHEMERAL_FALLBACK = crypto.randomBytes(32);

function getCipherKey(): Buffer {
  const secretSource =
    process.env.ANSWER_ENCRYPTION_KEY && process.env.ANSWER_ENCRYPTION_KEY.trim();

  if (!secretSource) {
    return EPHEMERAL_FALLBACK;
  }
  return crypto.createHash('sha256').update(`rmc-exam-accel::${secretSource}`).digest();
}

export function sealExamSessionVault(vault: Record<string, unknown>): string {
  const key = getCipherKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(vault), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function unsealExamSessionVault<T>(token: string): T {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid exam session vault');
  }
  const [ivB64, tagB64, cipherB64] = parts;
  const key = getCipherKey();
  const iv = Buffer.from(ivB64, 'base64url');
  const tag = Buffer.from(tagB64, 'base64url');
  const ciphertext = Buffer.from(cipherB64, 'base64url');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return JSON.parse(decrypted.toString('utf8')) as T;
}
