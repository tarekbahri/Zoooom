import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_SUPPORT_EMAIL,
  MAX_ANNOUNCEMENT_LENGTH,
  MAX_FEEDBACK_MESSAGE_LENGTH,
  MAX_FEEDBACK_SUBJECT_LENGTH,
  MAX_SENDER_LABEL_LENGTH,
  normalizeFeedbackCategory,
  normalizeFeedbackStatus,
  sanitizeAnnouncementText,
  sanitizeSupportEmail,
  sanitizeWhatsAppNumber,
  validateAdminPasscodeInput,
  validateFeedbackInput,
  type AppSettingsRecord,
  type FeedbackCategory,
  type FeedbackMessageRecord,
  type FeedbackStatus,
} from './adminConfig';

const STORAGE_SETTINGS_KEY = 'cdbpro_local_settings_v2';
const STORAGE_MESSAGES_KEY = 'cdbpro_local_messages_v2';
const STORAGE_PASSCODE_HASH_KEY = 'cdbpro_local_owner_hash_v2';

const PBKDF2_ITERATIONS = 120_000;

export type AdminPasscodeSource = 'env' | 'stored' | 'unconfigured';
export type AdminStorageMode = 'server' | 'browser';

export interface AdminAuthStatus {
  configured: boolean;
  source: AdminPasscodeSource;
  unlocked: boolean;
  storageMode: AdminStorageMode;
}

export interface ServiceResult<T = undefined> {
  ok: boolean;
  data?: T;
  error?: string;
  storageMode?: AdminStorageMode;
}

interface StoredBrowserHash {
  saltHex: string;
  hashHex: string;
  iterations: number;
  updatedAt: string;
}

// Keep admin session token strictly in JS/React memory (never in localStorage/sessionStorage)
let inMemoryAdminToken: string | null = null;
let inMemoryBrowserUnlocked = false;
let cachedBackendMode: AdminStorageMode | null = null;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function derivePbkdf2Hash(
  passcode: string,
  salt: Uint8Array,
  iterations: number
): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    toArrayBuffer(encoder.encode(passcode)),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  return new Uint8Array(bits);
}

function readBrowserSettings(): AppSettingsRecord {
  try {
    const raw = window.localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_APP_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettingsRecord>;
    const supportEmail =
      typeof parsed.support_email === 'string'
        ? parsed.support_email.trim() === ''
          ? ''
          : sanitizeSupportEmail(parsed.support_email) || DEFAULT_SUPPORT_EMAIL
        : DEFAULT_SUPPORT_EMAIL;
    return {
      announcement: sanitizeAnnouncementText(parsed.announcement),
      maintenance_mode: Boolean(parsed.maintenance_mode),
      support_email: supportEmail,
      support_whatsapp: sanitizeWhatsAppNumber(parsed.support_whatsapp),
      updated_at: typeof parsed.updated_at === 'string' ? parsed.updated_at : undefined,
    };
  } catch {
    return { ...DEFAULT_APP_SETTINGS };
  }
}

function writeBrowserSettings(settings: AppSettingsRecord): void {
  try {
    window.localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

function readBrowserMessages(): FeedbackMessageRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_MESSAGES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is Record<string, unknown> =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as Record<string, unknown>).id === 'string' &&
          typeof (item as Record<string, unknown>).message === 'string' &&
          typeof (item as Record<string, unknown>).created_at === 'string'
      )
      .map((item) => ({
        id: String(item.id),
        sender:
          typeof item.sender === 'string'
            ? item.sender.trim().slice(0, MAX_SENDER_LABEL_LENGTH)
            : '',
        subject:
          typeof item.subject === 'string'
            ? item.subject.trim().slice(0, MAX_FEEDBACK_SUBJECT_LENGTH)
            : '',
        message: String(item.message).trim().slice(0, MAX_FEEDBACK_MESSAGE_LENGTH),
        category: normalizeFeedbackCategory(item.category),
        status: normalizeFeedbackStatus(item.status),
        created_at: String(item.created_at),
      }))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  } catch {
    return [];
  }
}

function writeBrowserMessages(messages: FeedbackMessageRecord[]): void {
  try {
    window.localStorage.setItem(STORAGE_MESSAGES_KEY, JSON.stringify(messages.slice(0, 300)));
  } catch {
    // Ignore storage quota errors
  }
}

function readBrowserPasscodeHash(): StoredBrowserHash | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_PASSCODE_HASH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredBrowserHash>;
    if (
      typeof parsed.saltHex === 'string' &&
      typeof parsed.hashHex === 'string' &&
      typeof parsed.iterations === 'number' &&
      parsed.iterations >= 10_000
    ) {
      return {
        saltHex: parsed.saltHex,
        hashHex: parsed.hashHex,
        iterations: parsed.iterations,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeBrowserPasscodeHash(record: StoredBrowserHash): void {
  window.localStorage.setItem(STORAGE_PASSCODE_HASH_KEY, JSON.stringify(record));
}

function generateLocalId(): string {
  if (typeof window !== 'undefined' && window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }
  return `msg_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

async function fetchJsonApi<T>(
  url: string,
  init: RequestInit = {}
): Promise<
  | { reachable: true; status: number; body: T & { ok?: boolean; error?: string } }
  | { reachable: false }
> {
  try {
    const headers = new Headers(init.headers);
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (inMemoryAdminToken && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${inMemoryAdminToken}`);
    }
    const res = await fetch(url, {
      ...init,
      cache: 'no-store',
      headers,
    });
    const contentType = res.headers.get('content-type') ?? '';
    // Static SPA hosts (e.g., Vercel static deployment) serve index.html or 404/405 for /api/*
    if (!contentType.includes('application/json')) {
      return { reachable: false };
    }
    const body = (await res.json()) as T & { ok?: boolean; error?: string };
    cachedBackendMode = 'server';
    return { reachable: true, status: res.status, body };
  } catch {
    return { reachable: false };
  }
}

function shouldTryServer(): boolean {
  return cachedBackendMode !== 'browser';
}

export async function fetchPublicAppSettings(): Promise<AppSettingsRecord> {
  if (shouldTryServer()) {
    const res = await fetchJsonApi<{ settings?: Partial<AppSettingsRecord> }>('/api/app-settings');
    if (res.reachable && res.status === 200 && res.body.ok && res.body.settings) {
      const s = res.body.settings;
      return {
        announcement: sanitizeAnnouncementText(s.announcement).slice(0, MAX_ANNOUNCEMENT_LENGTH),
        maintenance_mode: Boolean(s.maintenance_mode),
        support_email:
          typeof s.support_email === 'string'
            ? s.support_email.trim() === ''
              ? ''
              : sanitizeSupportEmail(s.support_email) || DEFAULT_SUPPORT_EMAIL
            : DEFAULT_SUPPORT_EMAIL,
        support_whatsapp: sanitizeWhatsAppNumber(s.support_whatsapp),
        updated_at: typeof s.updated_at === 'string' ? s.updated_at : undefined,
      };
    }
    if (!res.reachable) {
      cachedBackendMode = 'browser';
    }
  }
  return readBrowserSettings();
}

export async function fetchAdminAuthStatus(): Promise<AdminAuthStatus> {
  if (shouldTryServer()) {
    const res = await fetchJsonApi<{
      configured?: boolean;
      source?: AdminPasscodeSource;
      unlocked?: boolean;
    }>('/api/admin/status');
    if (res.reachable && res.status === 200 && res.body.ok) {
      const unlocked = Boolean(res.body.unlocked);
      if (!unlocked) {
        inMemoryAdminToken = null;
      }
      return {
        configured: Boolean(res.body.configured),
        source: res.body.source ?? (res.body.configured ? 'stored' : 'unconfigured'),
        unlocked,
        storageMode: 'server',
      };
    }
    if (!res.reachable) {
      cachedBackendMode = 'browser';
    }
  }
  const hasHash = Boolean(readBrowserPasscodeHash());
  return {
    configured: hasHash,
    source: hasHash ? 'stored' : 'unconfigured',
    unlocked: hasHash && inMemoryBrowserUnlocked,
    storageMode: 'browser',
  };
}

export async function setupAdminPasscode(
  passcode: string
): Promise<ServiceResult<{ source: AdminPasscodeSource }>> {
  const check = validateAdminPasscodeInput(passcode);
  if (!check.valid) {
    return { ok: false, error: check.errorCode ?? 'passcode_required' };
  }

  if (shouldTryServer()) {
    const res = await fetchJsonApi<{ token?: string; source?: AdminPasscodeSource }>(
      '/api/admin/setup',
      {
        method: 'POST',
        body: JSON.stringify({ passcode: check.value }),
      }
    );
    if (res.reachable) {
      if (res.body.ok && typeof res.body.token === 'string') {
        inMemoryAdminToken = res.body.token;
        inMemoryBrowserUnlocked = false;
        return {
          ok: true,
          data: { source: res.body.source ?? 'stored' },
          storageMode: 'server',
        };
      }
      return {
        ok: false,
        error: res.body.error ?? 'setup_failed',
        storageMode: 'server',
      };
    }
    cachedBackendMode = 'browser';
  }

  if (readBrowserPasscodeHash()) {
    return { ok: false, error: 'passcode_already_configured', storageMode: 'browser' };
  }
  if (!window.crypto?.subtle) {
    return { ok: false, error: 'crypto_unavailable', storageMode: 'browser' };
  }
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const derived = await derivePbkdf2Hash(check.value, salt, PBKDF2_ITERATIONS);
  writeBrowserPasscodeHash({
    saltHex: bytesToHex(salt),
    hashHex: bytesToHex(derived),
    iterations: PBKDF2_ITERATIONS,
    updatedAt: new Date().toISOString(),
  });
  inMemoryBrowserUnlocked = true;
  return { ok: true, data: { source: 'stored' }, storageMode: 'browser' };
}

export async function unlockAdminWithPasscode(
  passcode: string
): Promise<ServiceResult<{ source: AdminPasscodeSource }>> {
  if (!passcode) {
    return { ok: false, error: 'passcode_required' };
  }

  if (shouldTryServer()) {
    const res = await fetchJsonApi<{ token?: string; source?: AdminPasscodeSource }>(
      '/api/admin/unlock',
      {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      }
    );
    if (res.reachable) {
      if (res.body.ok && typeof res.body.token === 'string') {
        inMemoryAdminToken = res.body.token;
        inMemoryBrowserUnlocked = false;
        return {
          ok: true,
          data: { source: res.body.source ?? 'stored' },
          storageMode: 'server',
        };
      }
      return {
        ok: false,
        error: res.body.error ?? 'invalid_passcode',
        storageMode: 'server',
      };
    }
    cachedBackendMode = 'browser';
  }

  const stored = readBrowserPasscodeHash();
  if (!stored) {
    return { ok: false, error: 'passcode_not_configured', storageMode: 'browser' };
  }
  if (!window.crypto?.subtle) {
    return { ok: false, error: 'crypto_unavailable', storageMode: 'browser' };
  }
  const salt = hexToBytes(stored.saltHex);
  const expected = hexToBytes(stored.hashHex);
  if (!salt || !expected) {
    return { ok: false, error: 'invalid_passcode', storageMode: 'browser' };
  }
  const actual = await derivePbkdf2Hash(passcode, salt, stored.iterations);
  if (!constantTimeEqual(actual, expected)) {
    return { ok: false, error: 'invalid_passcode', storageMode: 'browser' };
  }
  inMemoryBrowserUnlocked = true;
  return { ok: true, data: { source: 'stored' }, storageMode: 'browser' };
}

export async function lockAdminSession(): Promise<void> {
  const token = inMemoryAdminToken;
  inMemoryAdminToken = null;
  inMemoryBrowserUnlocked = false;
  if (token && cachedBackendMode === 'server') {
    try {
      await fetch('/api/admin/lock', {
        method: 'POST',
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // Ignore network errors on lock
    }
  }
}

export async function changeAdminPasscode(
  currentPasscode: string,
  nextPasscode: string
): Promise<ServiceResult> {
  const check = validateAdminPasscodeInput(nextPasscode);
  if (!check.valid) {
    return { ok: false, error: check.errorCode ?? 'passcode_too_short' };
  }

  if (cachedBackendMode !== 'browser') {
    const res = await fetchJsonApi('/api/admin/change-passcode', {
      method: 'POST',
      body: JSON.stringify({ currentPasscode, nextPasscode: check.value }),
    });
    if (res.reachable) {
      if (res.status === 401 && res.body.error === 'unauthorized') {
        inMemoryAdminToken = null;
      }
      return res.body.ok
        ? { ok: true, storageMode: 'server' }
        : { ok: false, error: res.body.error ?? 'update_failed', storageMode: 'server' };
    }
    cachedBackendMode = 'browser';
  }

  if (!inMemoryBrowserUnlocked) {
    return { ok: false, error: 'unauthorized', storageMode: 'browser' };
  }
  const stored = readBrowserPasscodeHash();
  if (!stored || !window.crypto?.subtle) {
    return { ok: false, error: 'passcode_not_configured', storageMode: 'browser' };
  }
  const salt = hexToBytes(stored.saltHex);
  const expected = hexToBytes(stored.hashHex);
  if (!salt || !expected) {
    return { ok: false, error: 'invalid_passcode', storageMode: 'browser' };
  }
  const actual = await derivePbkdf2Hash(currentPasscode, salt, stored.iterations);
  if (!constantTimeEqual(actual, expected)) {
    return { ok: false, error: 'invalid_passcode', storageMode: 'browser' };
  }
  const nextSalt = window.crypto.getRandomValues(new Uint8Array(16));
  const nextDerived = await derivePbkdf2Hash(check.value, nextSalt, PBKDF2_ITERATIONS);
  writeBrowserPasscodeHash({
    saltHex: bytesToHex(nextSalt),
    hashHex: bytesToHex(nextDerived),
    iterations: PBKDF2_ITERATIONS,
    updatedAt: new Date().toISOString(),
  });
  return { ok: true, storageMode: 'browser' };
}

export async function submitVisitorFeedback(input: {
  sender: string;
  subject: string;
  message: string;
  category: FeedbackCategory;
}): Promise<ServiceResult<{ id: string }>> {
  const check = validateFeedbackInput(input);
  if (!check.valid) {
    return { ok: false, error: check.errorCode ?? 'message_required' };
  }

  if (shouldTryServer()) {
    const res = await fetchJsonApi<{ id?: string }>('/api/messages', {
      method: 'POST',
      body: JSON.stringify({
        sender: check.sender,
        subject: check.subject,
        message: check.message,
        category: check.category,
      }),
    });
    if (res.reachable) {
      if (res.body.ok && res.body.id) {
        return { ok: true, data: { id: res.body.id }, storageMode: 'server' };
      }
      return { ok: false, error: res.body.error ?? 'submit_failed', storageMode: 'server' };
    }
    cachedBackendMode = 'browser';
  }

  const item: FeedbackMessageRecord = {
    id: generateLocalId(),
    sender: check.sender,
    subject: check.subject,
    message: check.message,
    category: check.category,
    status: 'pending',
    created_at: new Date().toISOString(),
  };
  const next = [item, ...readBrowserMessages()];
  writeBrowserMessages(next);
  return { ok: true, data: { id: item.id }, storageMode: 'browser' };
}

export async function fetchAdminFeedbackMessages(): Promise<
  ServiceResult<FeedbackMessageRecord[]>
> {
  if (cachedBackendMode !== 'browser') {
    const res = await fetchJsonApi<{ messages?: FeedbackMessageRecord[] }>('/api/admin/messages');
    if (res.reachable) {
      if (res.status === 401) {
        inMemoryAdminToken = null;
        return { ok: false, error: 'unauthorized', storageMode: 'server' };
      }
      if (res.body.ok && Array.isArray(res.body.messages)) {
        return { ok: true, data: res.body.messages, storageMode: 'server' };
      }
      return { ok: false, error: res.body.error ?? 'load_failed', storageMode: 'server' };
    }
    cachedBackendMode = 'browser';
  }

  if (!inMemoryBrowserUnlocked) {
    return { ok: false, error: 'unauthorized', storageMode: 'browser' };
  }
  return { ok: true, data: readBrowserMessages(), storageMode: 'browser' };
}

export async function updateAdminFeedbackStatus(
  id: string,
  status: FeedbackStatus
): Promise<ServiceResult<FeedbackMessageRecord>> {
  if (cachedBackendMode !== 'browser') {
    const res = await fetchJsonApi<{ item?: FeedbackMessageRecord }>(
      `/api/admin/messages/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    );
    if (res.reachable) {
      if (res.status === 401) {
        inMemoryAdminToken = null;
        return { ok: false, error: 'unauthorized', storageMode: 'server' };
      }
      if (res.body.ok && res.body.item) {
        return { ok: true, data: res.body.item, storageMode: 'server' };
      }
      return { ok: false, error: res.body.error ?? 'update_failed', storageMode: 'server' };
    }
    cachedBackendMode = 'browser';
  }

  if (!inMemoryBrowserUnlocked) {
    return { ok: false, error: 'unauthorized', storageMode: 'browser' };
  }
  const list = readBrowserMessages();
  const target = list.find((m) => m.id === id);
  if (!target) return { ok: false, error: 'not_found', storageMode: 'browser' };
  target.status = status;
  writeBrowserMessages(list);
  return { ok: true, data: { ...target }, storageMode: 'browser' };
}

export async function deleteAdminFeedbackMessage(id: string): Promise<ServiceResult> {
  if (cachedBackendMode !== 'browser') {
    const res = await fetchJsonApi(`/api/admin/messages/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.reachable) {
      if (res.status === 401) {
        inMemoryAdminToken = null;
        return { ok: false, error: 'unauthorized', storageMode: 'server' };
      }
      return res.body.ok
        ? { ok: true, storageMode: 'server' }
        : { ok: false, error: res.body.error ?? 'delete_failed', storageMode: 'server' };
    }
    cachedBackendMode = 'browser';
  }

  if (!inMemoryBrowserUnlocked) {
    return { ok: false, error: 'unauthorized', storageMode: 'browser' };
  }
  const list = readBrowserMessages();
  const next = list.filter((m) => m.id !== id);
  if (next.length === list.length) {
    return { ok: false, error: 'not_found', storageMode: 'browser' };
  }
  writeBrowserMessages(next);
  return { ok: true, storageMode: 'browser' };
}

export async function saveAdminAppSettings(patch: {
  announcement?: string;
  maintenance_mode?: boolean;
  support_email?: string;
  support_whatsapp?: string;
}): Promise<ServiceResult<AppSettingsRecord>> {
  if (cachedBackendMode !== 'browser') {
    const res = await fetchJsonApi<{ settings?: AppSettingsRecord }>('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    if (res.reachable) {
      if (res.status === 401) {
        inMemoryAdminToken = null;
        return { ok: false, error: 'unauthorized', storageMode: 'server' };
      }
      if (res.body.ok && res.body.settings) {
        return { ok: true, data: res.body.settings, storageMode: 'server' };
      }
      return { ok: false, error: res.body.error ?? 'save_failed', storageMode: 'server' };
    }
    cachedBackendMode = 'browser';
  }

  if (!inMemoryBrowserUnlocked) {
    return { ok: false, error: 'unauthorized', storageMode: 'browser' };
  }
  const current = readBrowserSettings();
  let nextEmail = current.support_email;
  if (patch.support_email !== undefined) {
    const trimmed = patch.support_email.trim();
    if (!trimmed) {
      nextEmail = '';
    } else {
      const clean = sanitizeSupportEmail(trimmed);
      if (!clean) return { ok: false, error: 'invalid_support_email', storageMode: 'browser' };
      nextEmail = clean;
    }
  }
  let nextWhatsApp = current.support_whatsapp;
  if (patch.support_whatsapp !== undefined) {
    const trimmed = patch.support_whatsapp.trim();
    if (!trimmed) {
      nextWhatsApp = '';
    } else {
      const digits = sanitizeWhatsAppNumber(trimmed);
      if (!digits) return { ok: false, error: 'invalid_support_whatsapp', storageMode: 'browser' };
      nextWhatsApp = digits;
    }
  }
  const next: AppSettingsRecord = {
    announcement:
      patch.announcement !== undefined
        ? sanitizeAnnouncementText(patch.announcement)
        : current.announcement,
    maintenance_mode:
      patch.maintenance_mode !== undefined ? Boolean(patch.maintenance_mode) : current.maintenance_mode,
    support_email: nextEmail,
    support_whatsapp: nextWhatsApp,
    updated_at: new Date().toISOString(),
  };
  writeBrowserSettings(next);
  return { ok: true, data: next, storageMode: 'browser' };
}
