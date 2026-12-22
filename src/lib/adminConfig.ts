export const DEFAULT_SUPPORT_EMAIL = 'tarekbahri706@gmail.com';

export const MAX_ANNOUNCEMENT_LENGTH = 500;
export const MAX_SENDER_LABEL_LENGTH = 80;
export const MAX_FEEDBACK_SUBJECT_LENGTH = 120;
export const MAX_FEEDBACK_MESSAGE_LENGTH = 2000;
export const MIN_FEEDBACK_MESSAGE_LENGTH = 5;
export const MIN_ADMIN_PASSCODE_LENGTH = 6;
export const MAX_ADMIN_PASSCODE_LENGTH = 128;

export const SECRET_LOGO_TAP_COUNT = 3;
export const SECRET_LOGO_TAP_WINDOW_MS = 900;

export type FeedbackStatus = 'pending' | 'resolved';
export type FeedbackCategory = 'suggestion' | 'bug' | 'question' | 'other';
export type FeedbackFilterMode = 'all' | 'pending' | 'resolved';

export interface AppSettingsRecord {
  announcement: string;
  maintenance_mode: boolean;
  support_email: string;
  support_whatsapp: string;
  updated_at?: string;
}

export interface FeedbackMessageRecord {
  id: string;
  sender: string;
  subject: string;
  message: string;
  category: FeedbackCategory;
  status: FeedbackStatus;
  created_at: string;
}

export const DEFAULT_APP_SETTINGS: AppSettingsRecord = {
  announcement: '',
  maintenance_mode: false,
  support_email: DEFAULT_SUPPORT_EMAIL,
  support_whatsapp: '',
};

export function sanitizeAnnouncementText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_ANNOUNCEMENT_LENGTH);
}

export function sanitizeSupportEmail(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const clean = raw.trim().toLowerCase();
  if (!clean) return '';
  if (clean.length > 120) return '';
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(clean) ? clean : '';
}

export function sanitizeWhatsAppNumber(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const digits = raw.replace(/\D+/g, '');
  if (digits.length < 7 || digits.length > 15) return '';
  return digits;
}

export function normalizeFeedbackStatus(raw: unknown): FeedbackStatus {
  return raw === 'resolved' ? 'resolved' : 'pending';
}

export function normalizeFeedbackCategory(raw: unknown): FeedbackCategory {
  if (raw === 'suggestion' || raw === 'bug' || raw === 'question' || raw === 'other') {
    return raw;
  }
  return 'other';
}

export interface FeedbackValidationResult {
  valid: boolean;
  sender: string;
  subject: string;
  message: string;
  category: FeedbackCategory;
  errorCode?:
    | 'sender_too_long'
    | 'subject_too_long'
    | 'message_required'
    | 'message_too_short'
    | 'message_too_long';
}

export function validateFeedbackInput(input: {
  sender?: unknown;
  subject?: unknown;
  message?: unknown;
  category?: unknown;
}): FeedbackValidationResult {
  const sender = typeof input.sender === 'string' ? input.sender.trim() : '';
  const subject = typeof input.subject === 'string' ? input.subject.trim() : '';
  const message = typeof input.message === 'string' ? input.message.trim() : '';
  const category = normalizeFeedbackCategory(input.category);

  if (sender.length > MAX_SENDER_LABEL_LENGTH) {
    return { valid: false, sender, subject, message, category, errorCode: 'sender_too_long' };
  }
  if (subject.length > MAX_FEEDBACK_SUBJECT_LENGTH) {
    return { valid: false, sender, subject, message, category, errorCode: 'subject_too_long' };
  }
  if (!message) {
    return { valid: false, sender, subject, message, category, errorCode: 'message_required' };
  }
  if (message.length < MIN_FEEDBACK_MESSAGE_LENGTH) {
    return { valid: false, sender, subject, message, category, errorCode: 'message_too_short' };
  }
  if (message.length > MAX_FEEDBACK_MESSAGE_LENGTH) {
    return { valid: false, sender, subject, message, category, errorCode: 'message_too_long' };
  }
  return { valid: true, sender, subject, message, category };
}

export function validateAdminPasscodeInput(raw: unknown): {
  valid: boolean;
  value: string;
  errorCode?: 'passcode_required' | 'passcode_too_short' | 'passcode_too_long';
} {
  if (typeof raw !== 'string' || raw.length === 0) {
    return { valid: false, value: '', errorCode: 'passcode_required' };
  }
  if (raw.length < MIN_ADMIN_PASSCODE_LENGTH) {
    return { valid: false, value: raw, errorCode: 'passcode_too_short' };
  }
  if (raw.length > MAX_ADMIN_PASSCODE_LENGTH) {
    return { valid: false, value: raw, errorCode: 'passcode_too_long' };
  }
  return { valid: true, value: raw };
}

export type StudioViewGate = 'maintenance' | 'landing' | 'studio';

export function resolveStudioGate(input: {
  inStudio: boolean;
  maintenanceMode: boolean;
  isAdminUnlocked: boolean;
}): StudioViewGate {
  if (input.maintenanceMode && !input.isAdminUnlocked) {
    return 'maintenance';
  }
  return input.inStudio ? 'studio' : 'landing';
}

export function filterFeedbackMessages(
  messages: readonly FeedbackMessageRecord[],
  query: string,
  mode: FeedbackFilterMode
): FeedbackMessageRecord[] {
  const q = query.trim().toLowerCase();
  return messages.filter((item) => {
    if (mode === 'pending' && item.status !== 'pending') return false;
    if (mode === 'resolved' && item.status !== 'resolved') return false;
    if (
      q &&
      !item.sender.toLowerCase().includes(q) &&
      !item.subject.toLowerCase().includes(q) &&
      !item.message.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });
}

export interface FeedbackMetrics {
  total: number;
  pending: number;
  resolved: number;
}

export function computeFeedbackMetrics(
  messages: readonly FeedbackMessageRecord[]
): FeedbackMetrics {
  let resolved = 0;
  for (const item of messages) {
    if (item.status === 'resolved') resolved += 1;
  }
  return {
    total: messages.length,
    pending: messages.length - resolved,
    resolved,
  };
}

export function buildSafeMailtoHref(input: {
  email: string;
  subject?: string;
  body?: string;
}): string | null {
  const cleanEmail = sanitizeSupportEmail(input.email);
  if (!cleanEmail) return null;
  const params: string[] = [];
  const cleanSubject = (input.subject ?? '').trim().slice(0, MAX_FEEDBACK_SUBJECT_LENGTH);
  const cleanBody = (input.body ?? '').trim().slice(0, MAX_FEEDBACK_MESSAGE_LENGTH);
  if (cleanSubject) params.push(`subject=${encodeURIComponent(cleanSubject)}`);
  if (cleanBody) params.push(`body=${encodeURIComponent(cleanBody)}`);
  return params.length > 0 ? `mailto:${cleanEmail}?${params.join('&')}` : `mailto:${cleanEmail}`;
}

export function buildSafeWhatsAppHref(input: {
  phone: string;
  text?: string;
}): string | null {
  const digits = sanitizeWhatsAppNumber(input.phone);
  if (!digits) return null;
  const cleanText = (input.text ?? '').trim().slice(0, 1000);
  return cleanText
    ? `https://wa.me/${digits}?text=${encodeURIComponent(cleanText)}`
    : `https://wa.me/${digits}`;
}

export interface LogoTapState {
  timestamps: number[];
}

export function recordLogoTap(
  state: LogoTapState,
  nowMs: number,
  requiredTaps: number = SECRET_LOGO_TAP_COUNT,
  windowMs: number = SECRET_LOGO_TAP_WINDOW_MS
): { triggered: boolean; nextState: LogoTapState } {
  const recent = state.timestamps.filter((t) => nowMs - t >= 0 && nowMs - t <= windowMs);
  recent.push(nowMs);
  if (recent.length >= requiredTaps) {
    return { triggered: true, nextState: { timestamps: [] } };
  }
  return { triggered: false, nextState: { timestamps: recent } };
}
