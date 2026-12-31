import 'server-only';
import crypto from 'crypto';
import { formatScratchCode, maskScratchCode, normalizeScratchCode } from './validation';

/**
 * Safe alphabet of 32 unambiguous characters.
 * Excludes confusing characters: O, 0, I, 1.
 * Entropy for 12 chars = 32^12 = 2^60 (~1.15 quintillion combinations).
 */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 12;

export function generateRawScratchCode(): string {
  const bytes = crypto.randomBytes(CODE_LENGTH);
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    // 256 is an exact multiple of 32, so zero modulo bias!
    code += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return code;
}

export function hashScratchCode(rawCode: string): string {
  const normalized = normalizeScratchCode(rawCode);
  return crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
}

function getEncryptionKey(): Buffer {
  const raw = process.env.SCRATCH_CODE_ENCRYPTION_KEY || process.env.SESSION_SECRET || '';
  if (!raw || raw.length < 16) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('SCRATCH_CODE_ENCRYPTION_KEY is required in production.');
    }
    return crypto.createHash('sha256').update('dev-only-scratch-encryption-key').digest();
  }
  // Support 64-char hex key directly, otherwise derive 32-byte key via SHA-256
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
}

export function encryptScratchCode(rawCode: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const normalized = normalizeScratchCode(rawCode);
  const encrypted = Buffer.concat([cipher.update(normalized, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptScratchCode(payload: string): string {
  const parts = payload.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted code format.');
  }
  const [ivB64, tagB64, dataB64] = parts;
  const key = getEncryptionKey();
  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(tagB64, 'base64');
  const encrypted = Buffer.from(dataB64, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return formatScratchCode(decrypted.toString('utf8'));
}

export function generateScratchCodeRecord() {
  const raw = generateRawScratchCode();
  return {
    raw,
    formatted: formatScratchCode(raw),
    masked: maskScratchCode(raw),
    code_hash: hashScratchCode(raw),
    code_encrypted: encryptScratchCode(raw),
  };
}
