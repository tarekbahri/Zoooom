import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_SUPPORT_EMAIL = 'tarekbahri706@gmail.com';
export const MAX_ANNOUNCEMENT_LENGTH = 500;
export const MAX_SENDER_LABEL_LENGTH = 80;
export const MAX_FEEDBACK_SUBJECT_LENGTH = 120;
export const MAX_FEEDBACK_MESSAGE_LENGTH = 2000;
export const MIN_FEEDBACK_MESSAGE_LENGTH = 5;
export const MIN_ADMIN_PASSCODE_LENGTH = 6;
export const MAX_ADMIN_PASSCODE_LENGTH = 128;

const ADMIN_TOKEN_TTL_MS = 8 * 60 * 60 * 1000;
const SCRYPT_KEYLEN = 64;

export type StoredFeedbackStatus = 'pending' | 'resolved';
export type StoredFeedbackCategory = 'suggestion' | 'bug' | 'question' | 'other';

export interface StoredAppSettings {
  announcement: string;
  maintenance_mode: boolean;
  support_email: string;
  support_whatsapp: string;
  updated_at: string;
}

export interface StoredFeedbackMessage {
  id: string;
  sender: string;
  subject: string;
  message: string;
  category: StoredFeedbackCategory;
  status: StoredFeedbackStatus;
  created_at: string;
}

interface StoredPasscodeHash {
  saltHex: string;
  hashHex: string;
  updatedAt: string;
}

interface PersistedAdminState {
  settings: StoredAppSettings;
  messages: StoredFeedbackMessage[];
  passcodeHash?: StoredPasscodeHash | null;
}

export interface AdminStoreOptions {
  dataFilePath?: string;
  envPasscode?: string;
  now?: () => number;
}

export type PasscodeConfigSource = 'env' | 'stored' | 'unconfigured';

interface ActiveSession {
  tokenHashHex: string;
  expiresAt: number;
}

function normalizeCategory(raw: unknown): StoredFeedbackCategory {
  if (raw === 'suggestion' || raw === 'bug' || raw === 'question' || raw === 'other') {
    return raw;
  }
  return 'other';
}

function normalizeStatus(raw: unknown): StoredFeedbackStatus | null {
  if (raw === 'pending' || raw === 'resolved') return raw;
  return null;
}

function sanitizeEmail(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const clean = raw.trim().toLowerCase();
  if (!clean || clean.length > 120) return '';
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(clean) ? clean : '';
}

function sanitizeWhatsApp(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const digits = raw.replace(/\D+/g, '');
  if (digits.length < 7 || digits.length > 15) return '';
  return digits;
}

function sha256Buffer(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

function hashPasscodeWithScrypt(passcode: string, nowIso: string): StoredPasscodeHash {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(passcode, salt, SCRYPT_KEYLEN);
  return {
    saltHex: salt.toString('hex'),
    hashHex: derived.toString('hex'),
    updatedAt: nowIso,
  };
}

function verifyPasscodeAgainstScrypt(passcode: string, stored: StoredPasscodeHash): boolean {
  try {
    const salt = Buffer.from(stored.saltHex, 'hex');
    const expected = Buffer.from(stored.hashHex, 'hex');
    if (salt.length < 8 || expected.length !== SCRYPT_KEYLEN) return false;
    const actual = crypto.scryptSync(passcode, salt, SCRYPT_KEYLEN);
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function extractBearerToken(authHeader: unknown): string | null {
  if (typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+([A-Za-z0-9._~+/=-]{16,512})$/i);
  return match ? match[1] : null;
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  allow(key: string, nowMs: number = Date.now()): boolean {
    const cutoff = nowMs - this.windowMs;
    const prev = this.buckets.get(key) ?? [];
    const recent = prev.filter((ts) => ts > cutoff);
    if (recent.length >= this.maxRequests) {
      this.buckets.set(key, recent);
      return false;
    }
    recent.push(nowMs);
    this.buckets.set(key, recent);
    if (this.buckets.size > 2048) {
      for (const [k, list] of this.buckets.entries()) {
        if (list.length === 0 || list[list.length - 1] <= cutoff) {
          this.buckets.delete(k);
        }
      }
    }
    return true;
  }
}

export class LocalAdminStore {
  private settings: StoredAppSettings;
  private messages: StoredFeedbackMessage[] = [];
  private passcodeHash: StoredPasscodeHash | null = null;
  private readonly sessions = new Map<string, ActiveSession>();
  private readonly dataFilePath: string | null;
  private readonly envPasscode: string;
  private readonly now: () => number;

  constructor(options: AdminStoreOptions = {}) {
    this.dataFilePath = options.dataFilePath ? path.resolve(options.dataFilePath) : null;
    this.envPasscode = typeof options.envPasscode === 'string' ? options.envPasscode.trim() : '';
    this.now = options.now ?? (() => Date.now());
    this.settings = {
      announcement: '',
      maintenance_mode: false,
      support_email: DEFAULT_SUPPORT_EMAIL,
      support_whatsapp: '',
      updated_at: new Date(this.now()).toISOString(),
    };
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    if (!this.dataFilePath) return;
    try {
      if (!fs.existsSync(this.dataFilePath)) return;
      const raw = fs.readFileSync(this.dataFilePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedAdminState> & {
        complaints?: Array<Record<string, unknown>>;
      };

      if (parsed.settings && typeof parsed.settings === 'object') {
        const announcement =
          typeof parsed.settings.announcement === 'string'
            ? parsed.settings.announcement
                .replace(/\s+/g, ' ')
                .trim()
                .slice(0, MAX_ANNOUNCEMENT_LENGTH)
            : '';
        const supportEmail =
          typeof parsed.settings.support_email === 'string'
            ? parsed.settings.support_email.trim() === ''
              ? ''
              : sanitizeEmail(parsed.settings.support_email) || DEFAULT_SUPPORT_EMAIL
            : DEFAULT_SUPPORT_EMAIL;
        this.settings = {
          announcement,
          maintenance_mode: Boolean(parsed.settings.maintenance_mode),
          support_email: supportEmail,
          support_whatsapp: sanitizeWhatsApp(parsed.settings.support_whatsapp),
          updated_at:
            typeof parsed.settings.updated_at === 'string'
              ? parsed.settings.updated_at
              : new Date(this.now()).toISOString(),
        };
      }

      const rawList = Array.isArray(parsed.messages)
        ? parsed.messages
        : Array.isArray(parsed.complaints)
        ? parsed.complaints
        : [];
      this.messages = rawList
        .filter((item): item is Record<string, unknown> => {
          return (
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as Record<string, unknown>).id === 'string' &&
            typeof (item as Record<string, unknown>).message === 'string' &&
            typeof (item as Record<string, unknown>).created_at === 'string'
          );
        })
        .map((item) => ({
          id: String(item.id),
          sender:
            typeof item.sender === 'string'
              ? item.sender.trim().slice(0, MAX_SENDER_LABEL_LENGTH)
              : typeof item.user_email === 'string'
              ? item.user_email.trim().slice(0, MAX_SENDER_LABEL_LENGTH)
              : '',
          subject:
            typeof item.subject === 'string'
              ? item.subject.trim().slice(0, MAX_FEEDBACK_SUBJECT_LENGTH)
              : '',
          message: String(item.message).trim().slice(0, MAX_FEEDBACK_MESSAGE_LENGTH),
          category: normalizeCategory(item.category),
          status: item.status === 'resolved' ? 'resolved' : 'pending',
          created_at: String(item.created_at),
        }));

      if (
        parsed.passcodeHash &&
        typeof parsed.passcodeHash === 'object' &&
        typeof parsed.passcodeHash.saltHex === 'string' &&
        typeof parsed.passcodeHash.hashHex === 'string'
      ) {
        this.passcodeHash = {
          saltHex: parsed.passcodeHash.saltHex,
          hashHex: parsed.passcodeHash.hashHex,
          updatedAt:
            typeof parsed.passcodeHash.updatedAt === 'string'
              ? parsed.passcodeHash.updatedAt
              : new Date(this.now()).toISOString(),
        };
      }
    } catch {
      // Ignore corrupt store file and keep clean defaults
    }
  }

  private persistToDisk(): void {
    if (!this.dataFilePath) return;
    const dir = path.dirname(this.dataFilePath);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const payload: PersistedAdminState = {
      settings: this.settings,
      messages: this.messages,
      passcodeHash: this.passcodeHash,
    };
    const tmpPath = `${this.dataFilePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, this.dataFilePath);
  }

  getPasscodeSource(): PasscodeConfigSource {
    if (this.envPasscode.length > 0) return 'env';
    if (this.passcodeHash) return 'stored';
    return 'unconfigured';
  }

  getAuthStatus(): { configured: boolean; source: PasscodeConfigSource } {
    const source = this.getPasscodeSource();
    return { configured: source !== 'unconfigured', source };
  }

  private issueSessionToken(): { token: string; expiresAt: string } {
    const nowMs = this.now();
    for (const [k, s] of this.sessions.entries()) {
      if (s.expiresAt <= nowMs) this.sessions.delete(k);
    }
    const token = crypto.randomBytes(32).toString('base64url');
    const tokenHashHex = hashToken(token);
    const expiresAt = nowMs + ADMIN_TOKEN_TTL_MS;
    this.sessions.set(tokenHashHex, { tokenHashHex, expiresAt });
    return { token, expiresAt: new Date(expiresAt).toISOString() };
  }

  verifySessionToken(token: string | null | undefined): boolean {
    if (!token || typeof token !== 'string') return false;
    const tokenHashHex = hashToken(token);
    const session = this.sessions.get(tokenHashHex);
    if (!session) return false;
    if (session.expiresAt <= this.now()) {
      this.sessions.delete(tokenHashHex);
      return false;
    }
    return true;
  }

  revokeSessionToken(token: string | null | undefined): void {
    if (!token || typeof token !== 'string') return;
    this.sessions.delete(hashToken(token));
  }

  /**
   * One-time atomic first-run passcode setup.
   * Locks permanently once claimed or whenever ADMIN_PASSCODE is configured in env.
   */
  setupPasscode(
    rawPasscode: unknown
  ):
    | { ok: true; token: string; expiresAt: string; source: PasscodeConfigSource }
    | { ok: false; status: number; error: string } {
    if (this.getPasscodeSource() !== 'unconfigured') {
      return { ok: false, status: 409, error: 'passcode_already_configured' };
    }
    if (typeof rawPasscode !== 'string' || rawPasscode.length < MIN_ADMIN_PASSCODE_LENGTH) {
      return { ok: false, status: 400, error: 'passcode_too_short' };
    }
    if (rawPasscode.length > MAX_ADMIN_PASSCODE_LENGTH) {
      return { ok: false, status: 400, error: 'passcode_too_long' };
    }

    this.passcodeHash = hashPasscodeWithScrypt(rawPasscode, new Date(this.now()).toISOString());
    try {
      this.persistToDisk();
    } catch {
      // Non-fatal on read-only FS
    }
    const issued = this.issueSessionToken();
    return { ok: true, ...issued, source: 'stored' };
  }

  private matchesConfiguredPasscode(candidate: string): boolean {
    if (this.envPasscode.length > 0) {
      const a = sha256Buffer(candidate);
      const b = sha256Buffer(this.envPasscode);
      return crypto.timingSafeEqual(a, b);
    }
    if (this.passcodeHash) {
      return verifyPasscodeAgainstScrypt(candidate, this.passcodeHash);
    }
    return false;
  }

  unlockWithPasscode(
    rawPasscode: unknown
  ):
    | { ok: true; token: string; expiresAt: string; source: PasscodeConfigSource }
    | { ok: false; status: number; error: string } {
    const source = this.getPasscodeSource();
    if (source === 'unconfigured') {
      return { ok: false, status: 409, error: 'passcode_not_configured' };
    }
    if (
      typeof rawPasscode !== 'string' ||
      rawPasscode.length === 0 ||
      rawPasscode.length > MAX_ADMIN_PASSCODE_LENGTH
    ) {
      return { ok: false, status: 401, error: 'invalid_passcode' };
    }
    if (!this.matchesConfiguredPasscode(rawPasscode)) {
      return { ok: false, status: 401, error: 'invalid_passcode' };
    }
    const issued = this.issueSessionToken();
    return { ok: true, ...issued, source };
  }

  changePasscode(input: {
    currentPasscode: unknown;
    nextPasscode: unknown;
  }): { ok: true } | { ok: false; status: number; error: string } {
    if (this.envPasscode.length > 0) {
      return { ok: false, status: 409, error: 'managed_by_env' };
    }
    if (!this.passcodeHash) {
      return { ok: false, status: 409, error: 'passcode_not_configured' };
    }
    if (
      typeof input.currentPasscode !== 'string' ||
      !verifyPasscodeAgainstScrypt(input.currentPasscode, this.passcodeHash)
    ) {
      return { ok: false, status: 401, error: 'invalid_passcode' };
    }
    if (
      typeof input.nextPasscode !== 'string' ||
      input.nextPasscode.length < MIN_ADMIN_PASSCODE_LENGTH
    ) {
      return { ok: false, status: 400, error: 'passcode_too_short' };
    }
    if (input.nextPasscode.length > MAX_ADMIN_PASSCODE_LENGTH) {
      return { ok: false, status: 400, error: 'passcode_too_long' };
    }
    this.passcodeHash = hashPasscodeWithScrypt(
      input.nextPasscode,
      new Date(this.now()).toISOString()
    );
    try {
      this.persistToDisk();
    } catch {
      // Non-fatal on read-only FS
    }
    return { ok: true };
  }

  getSettings(): StoredAppSettings {
    return { ...this.settings };
  }

  updateSettings(input: {
    announcement?: unknown;
    maintenance_mode?: unknown;
    support_email?: unknown;
    support_whatsapp?: unknown;
  }): { ok: true; settings: StoredAppSettings } | { ok: false; status: number; error: string } {
    let nextAnnouncement = this.settings.announcement;
    let nextMaintenance = this.settings.maintenance_mode;
    let nextEmail = this.settings.support_email;
    let nextWhatsApp = this.settings.support_whatsapp;

    if (input.announcement !== undefined) {
      if (typeof input.announcement !== 'string') {
        return { ok: false, status: 400, error: 'invalid_announcement' };
      }
      nextAnnouncement = input.announcement
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, MAX_ANNOUNCEMENT_LENGTH);
    }

    if (input.maintenance_mode !== undefined) {
      if (typeof input.maintenance_mode !== 'boolean') {
        return { ok: false, status: 400, error: 'invalid_maintenance_mode' };
      }
      nextMaintenance = input.maintenance_mode;
    }

    if (input.support_email !== undefined) {
      if (typeof input.support_email !== 'string') {
        return { ok: false, status: 400, error: 'invalid_support_email' };
      }
      const trimmed = input.support_email.trim();
      if (!trimmed) {
        nextEmail = '';
      } else {
        const clean = sanitizeEmail(trimmed);
        if (!clean) {
          return { ok: false, status: 400, error: 'invalid_support_email' };
        }
        nextEmail = clean;
      }
    }

    if (input.support_whatsapp !== undefined) {
      if (typeof input.support_whatsapp !== 'string') {
        return { ok: false, status: 400, error: 'invalid_support_whatsapp' };
      }
      const trimmed = input.support_whatsapp.trim();
      if (!trimmed) {
        nextWhatsApp = '';
      } else {
        const digits = sanitizeWhatsApp(trimmed);
        if (!digits) {
          return { ok: false, status: 400, error: 'invalid_support_whatsapp' };
        }
        nextWhatsApp = digits;
      }
    }

    this.settings = {
      announcement: nextAnnouncement,
      maintenance_mode: nextMaintenance,
      support_email: nextEmail,
      support_whatsapp: nextWhatsApp,
      updated_at: new Date(this.now()).toISOString(),
    };
    try {
      this.persistToDisk();
    } catch {
      // Non-fatal on read-only FS
    }
    return { ok: true, settings: this.getSettings() };
  }

  listMessages(): StoredFeedbackMessage[] {
    return this.messages
      .slice()
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((item) => ({ ...item }));
  }

  createMessage(input: {
    sender?: unknown;
    subject?: unknown;
    message?: unknown;
    category?: unknown;
  }):
    | { ok: true; item: StoredFeedbackMessage }
    | { ok: false; status: number; error: string } {
    const sender = typeof input.sender === 'string' ? input.sender.trim() : '';
    const subject = typeof input.subject === 'string' ? input.subject.trim() : '';
    const message = typeof input.message === 'string' ? input.message.trim() : '';

    if (sender.length > MAX_SENDER_LABEL_LENGTH) {
      return { ok: false, status: 400, error: 'sender_too_long' };
    }
    if (subject.length > MAX_FEEDBACK_SUBJECT_LENGTH) {
      return { ok: false, status: 400, error: 'subject_too_long' };
    }
    if (!message) {
      return { ok: false, status: 400, error: 'message_required' };
    }
    if (message.length < MIN_FEEDBACK_MESSAGE_LENGTH) {
      return { ok: false, status: 400, error: 'message_too_short' };
    }
    if (message.length > MAX_FEEDBACK_MESSAGE_LENGTH) {
      return { ok: false, status: 400, error: 'message_too_long' };
    }

    const item: StoredFeedbackMessage = {
      id: crypto.randomUUID(),
      sender,
      subject,
      message,
      category: normalizeCategory(input.category),
      status: 'pending',
      created_at: new Date(this.now()).toISOString(),
    };
    this.messages.unshift(item);
    // Cap stored visitor messages to keep local file bounded
    if (this.messages.length > 500) {
      this.messages.length = 500;
    }
    try {
      this.persistToDisk();
    } catch {
      // Non-fatal on read-only FS
    }
    return { ok: true, item: { ...item } };
  }

  updateMessageStatus(
    id: string,
    rawStatus: unknown
  ):
    | { ok: true; item: StoredFeedbackMessage }
    | { ok: false; status: number; error: string } {
    const status = normalizeStatus(rawStatus);
    if (!status) {
      return { ok: false, status: 400, error: 'invalid_status' };
    }
    const target = this.messages.find((m) => m.id === id);
    if (!target) {
      return { ok: false, status: 404, error: 'not_found' };
    }
    target.status = status;
    try {
      this.persistToDisk();
    } catch {
      // Non-fatal on read-only FS
    }
    return { ok: true, item: { ...target } };
  }

  deleteMessage(id: string): { ok: boolean; status: number; error?: string } {
    const idx = this.messages.findIndex((m) => m.id === id);
    if (idx === -1) {
      return { ok: false, status: 404, error: 'not_found' };
    }
    this.messages.splice(idx, 1);
    try {
      this.persistToDisk();
    } catch {
      // Non-fatal on read-only FS
    }
    return { ok: true, status: 200 };
  }
}
