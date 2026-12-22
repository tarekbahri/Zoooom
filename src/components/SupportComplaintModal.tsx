import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mail,
  MessageCircle,
  MessageSquarePlus,
  Send,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { AppLanguage } from '../i18n/translations';
import {
  MAX_FEEDBACK_MESSAGE_LENGTH,
  MAX_FEEDBACK_SUBJECT_LENGTH,
  MAX_SENDER_LABEL_LENGTH,
  MIN_FEEDBACK_MESSAGE_LENGTH,
  buildSafeMailtoHref,
  buildSafeWhatsAppHref,
  validateFeedbackInput,
  type FeedbackCategory,
} from '../lib/adminConfig';
import { submitVisitorFeedback } from '../lib/studioAdminStore';
import { getAppTheme, type AppThemeId } from '../theme/appTheme';

interface SupportComplaintModalProps {
  open: boolean;
  onClose: () => void;
  appTheme: AppThemeId;
  supportEmail: string;
  supportWhatsApp: string;
}

const SUPPORT_COPY: Record<
  AppLanguage,
  {
    title: string;
    subtitle: string;
    categoryLabel: string;
    categories: Record<FeedbackCategory, string>;
    senderLabel: string;
    senderPlaceholder: string;
    subjectLabel: string;
    subjectPlaceholder: string;
    messageLabel: string;
    messagePlaceholder: string;
    sendBtn: string;
    sendingBtn: string;
    cancelBtn: string;
    closeLabel: string;
    directLabel: string;
    emailBtn: string;
    whatsappBtn: string;
    successTitle: string;
    successBody: string;
    sendAnother: string;
    doneBtn: string;
    errors: {
      sender_too_long: string;
      message_required: string;
      message_too_short: string;
      message_too_long: string;
      subject_too_long: string;
      too_many_requests: string;
      generic: string;
    };
  }
> = {
  en: {
    title: 'Contact & Send Feedback',
    subtitle: 'Send a note, bug report, or feature idea — saved locally for the app owner.',
    categoryLabel: 'Topic',
    categories: {
      suggestion: 'Suggestion',
      bug: 'Bug / Issue',
      question: 'Question',
      other: 'Other',
    },
    senderLabel: 'Your name or contact (optional)',
    senderPlaceholder: 'e.g. Alex or email@example.com',
    subjectLabel: 'Subject (optional)',
    subjectPlaceholder: 'Short summary of your note',
    messageLabel: 'Message',
    messagePlaceholder: 'Write your message, complaint, or suggestion clearly...',
    sendBtn: 'Save & Send Note',
    sendingBtn: 'Sending...',
    cancelBtn: 'Cancel',
    closeLabel: 'Close contact dialog',
    directLabel: 'Or send directly via',
    emailBtn: 'Email',
    whatsappBtn: 'WhatsApp',
    successTitle: 'Message saved',
    successBody: 'Thank you — your note has been recorded and can be reviewed in the owner dashboard.',
    sendAnother: 'Send another',
    doneBtn: 'Close',
    errors: {
      sender_too_long: `Contact field cannot exceed ${MAX_SENDER_LABEL_LENGTH} characters.`,
      message_required: 'Please write your message before sending.',
      message_too_short: `Please enter at least ${MIN_FEEDBACK_MESSAGE_LENGTH} characters.`,
      message_too_long: `Message cannot exceed ${MAX_FEEDBACK_MESSAGE_LENGTH} characters.`,
      subject_too_long: `Subject cannot exceed ${MAX_FEEDBACK_SUBJECT_LENGTH} characters.`,
      too_many_requests: 'Too many messages sent. Please wait a minute.',
      generic: 'Could not save your message right now. Please try again.',
    },
  },
  ar: {
    title: 'تواصل معنا / إرسال ملاحظة',
    subtitle: 'أرسل رسالة أو شكوى أو اقتراحاً — تُحفظ مباشرة لمالك التطبيق بدون الحاجة لتسجيل الدخول.',
    categoryLabel: 'النوع',
    categories: {
      suggestion: 'اقتراح',
      bug: 'مشكلة تقنية',
      question: 'استفسار',
      other: 'أخرى',
    },
    senderLabel: 'الاسم أو وسيلة التواصل (اختياري)',
    senderPlaceholder: 'مثال: أحمد أو بريدك الإلكتروني',
    subjectLabel: 'العنوان (اختياري)',
    subjectPlaceholder: 'ملخص قصير للملاحظة',
    messageLabel: 'نص الرسالة',
    messagePlaceholder: 'اكتب ملاحظتك أو شكواك أو اقتراحك بوضوح...',
    sendBtn: 'إرسال الملاحظة',
    sendingBtn: 'جاري الحفظ...',
    cancelBtn: 'إلغاء',
    closeLabel: 'إغلاق نافذة التواصل',
    directLabel: 'أو تواصل مباشرة عبر',
    emailBtn: 'البريد الإلكتروني',
    whatsappBtn: 'واتساب',
    successTitle: 'تم استلام ملاحظتك بنجاح',
    successBody: 'شكراً لك — تم حفظ الرسالة بنجاح ويمكن لمالك التطبيق مراجعتها من لوحة الإدارة.',
    sendAnother: 'إرسال ملاحظة أخرى',
    doneBtn: 'إغلاق',
    errors: {
      sender_too_long: `حقل الاسم أطول من الحد المسموح (${MAX_SENDER_LABEL_LENGTH} حرف).`,
      message_required: 'يرجى كتابة نص الرسالة قبل الإرسال.',
      message_too_short: `يجب أن تحتوي الرسالة على ${MIN_FEEDBACK_MESSAGE_LENGTH} أحرف على الأقل.`,
      message_too_long: `الرسالة أطول من الحد المسموح (${MAX_FEEDBACK_MESSAGE_LENGTH} حرف).`,
      subject_too_long: `العنوان أطول من الحد المسموح (${MAX_FEEDBACK_SUBJECT_LENGTH} حرف).`,
      too_many_requests: 'أرسلت عدة رسائل بسرعة. يرجى الانتظار دقيقة.',
      generic: 'تعذّر حفظ الرسالة حالياً. يرجى المحاولة مرة أخرى.',
    },
  },
  fr: {
    title: 'Contact / Envoyer un avis',
    subtitle: 'Envoyez une remarque, un bug ou une idée — enregistré localement pour le propriétaire.',
    categoryLabel: 'Catégorie',
    categories: {
      suggestion: 'Suggestion',
      bug: 'Problème',
      question: 'Question',
      other: 'Autre',
    },
    senderLabel: 'Nom ou contact (optionnel)',
    senderPlaceholder: 'Ex. Sam ou e-mail',
    subjectLabel: 'Objet (optionnel)',
    subjectPlaceholder: 'Résumé court',
    messageLabel: 'Message',
    messagePlaceholder: 'Décrivez clairement votre remarque ou suggestion...',
    sendBtn: 'Envoyer',
    sendingBtn: 'Envoi...',
    cancelBtn: 'Annuler',
    closeLabel: 'Fermer la fenêtre de contact',
    directLabel: 'Ou contacter directement par',
    emailBtn: 'E-mail',
    whatsappBtn: 'WhatsApp',
    successTitle: 'Message enregistré',
    successBody: 'Merci — votre remarque a bien été enregistrée pour l’administrateur.',
    sendAnother: 'Nouveau message',
    doneBtn: 'Fermer',
    errors: {
      sender_too_long: `Maximum ${MAX_SENDER_LABEL_LENGTH} caractères.`,
      message_required: 'Veuillez saisir votre message.',
      message_too_short: `Saisissez au moins ${MIN_FEEDBACK_MESSAGE_LENGTH} caractères.`,
      message_too_long: `Maximum ${MAX_FEEDBACK_MESSAGE_LENGTH} caractères.`,
      subject_too_long: `Objet limité à ${MAX_FEEDBACK_SUBJECT_LENGTH} caractères.`,
      too_many_requests: 'Trop de messages envoyés. Patientez une minute.',
      generic: 'Enregistrement impossible pour le moment.',
    },
  },
  de: {
    title: 'Kontakt / Feedback senden',
    subtitle: 'Sende eine Notiz, einen Fehlerbericht oder eine Idee — lokal gespeichert.',
    categoryLabel: 'Kategorie',
    categories: {
      suggestion: 'Vorschlag',
      bug: 'Problem',
      question: 'Frage',
      other: 'Sonstiges',
    },
    senderLabel: 'Name oder Kontakt (optional)',
    senderPlaceholder: 'z. B. Max oder E-Mail',
    subjectLabel: 'Betreff (optional)',
    subjectPlaceholder: 'Kurze Zusammenfassung',
    messageLabel: 'Nachricht',
    messagePlaceholder: 'Beschreibe dein Anliegen oder deine Idee...',
    sendBtn: 'Absenden',
    sendingBtn: 'Wird gespeichert...',
    cancelBtn: 'Abbrechen',
    closeLabel: 'Kontakt-Dialog schließen',
    directLabel: 'Oder direkt senden per',
    emailBtn: 'E-Mail',
    whatsappBtn: 'WhatsApp',
    successTitle: 'Nachricht gespeichert',
    successBody: 'Danke — dein Feedback wurde für den Eigentümer gespeichert.',
    sendAnother: 'Weitere senden',
    doneBtn: 'Schließen',
    errors: {
      sender_too_long: `Maximal ${MAX_SENDER_LABEL_LENGTH} Zeichen erlaubt.`,
      message_required: 'Bitte gib eine Nachricht ein.',
      message_too_short: `Mindestens ${MIN_FEEDBACK_MESSAGE_LENGTH} Zeichen erforderlich.`,
      message_too_long: `Maximal ${MAX_FEEDBACK_MESSAGE_LENGTH} Zeichen erlaubt.`,
      subject_too_long: `Betreff darf maximal ${MAX_FEEDBACK_SUBJECT_LENGTH} Zeichen enthalten.`,
      too_many_requests: 'Zu viele Nachrichten. Bitte kurz warten.',
      generic: 'Nachricht konnte nicht gespeichert werden.',
    },
  },
};

const CATEGORY_ORDER: FeedbackCategory[] = ['suggestion', 'bug', 'question', 'other'];

export const SupportComplaintModal: React.FC<SupportComplaintModalProps> = ({
  open,
  onClose,
  appTheme,
  supportEmail,
  supportWhatsApp,
}) => {
  const { language } = useI18n();
  const copy = SUPPORT_COPY[language] ?? SUPPORT_COPY.en;
  const theme = getAppTheme(appTheme);
  const isLight = theme.isLight;
  const isRtl = language === 'ar';

  const [category, setCategory] = useState<FeedbackCategory>('suggestion');
  const [sender, setSender] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  useEffect(() => {
    if (!open) {
      setErrorMsg(null);
      setSubmitted(false);
    }
  }, [open]);

  if (!open) return null;

  const mailtoHref = buildSafeMailtoHref({
    email: supportEmail,
    subject: subject.trim() || `CDBPRO — ${copy.categories[category]}`,
    body: [sender.trim() ? `From: ${sender.trim()}` : '', message.trim()]
      .filter(Boolean)
      .join('\n\n'),
  });

  const whatsappHref = buildSafeWhatsAppHref({
    phone: supportWhatsApp,
    text: [
      `CDBPRO (${copy.categories[category]})`,
      subject.trim(),
      message.trim(),
      sender.trim() ? `— ${sender.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
  });

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);

    const check = validateFeedbackInput({ sender, subject, message, category });
    if (!check.valid) {
      const code = check.errorCode;
      setErrorMsg(code ? copy.errors[code] : copy.errors.generic);
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitVisitorFeedback({
        sender: check.sender,
        subject: check.subject,
        message: check.message,
        category: check.category,
      });
      if (!res.ok) {
        if (
          res.error === 'sender_too_long' ||
          res.error === 'message_required' ||
          res.error === 'message_too_short' ||
          res.error === 'message_too_long' ||
          res.error === 'subject_too_long' ||
          res.error === 'too_many_requests'
        ) {
          setErrorMsg(copy.errors[res.error]);
        } else {
          setErrorMsg(copy.errors.generic);
        }
        return;
      }
      setSender('');
      setSubject('');
      setMessage('');
      setSubmitted(true);
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setSubmitted(false);
    setErrorMsg(null);
    setSender('');
    setSubject('');
    setMessage('');
    setCategory('suggestion');
  };

  const inputClass = isLight
    ? 'bg-slate-50 border-slate-300 text-slate-950 placeholder:text-slate-400 focus:border-slate-900'
    : 'bg-[#070b12] border-white/14 text-white placeholder:text-slate-500 focus:border-cyan-400';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="support-modal-title"
      data-testid="support-complaint-modal"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        className={`w-full max-w-lg max-h-[92dvh] flex flex-col rounded-2xl border overflow-hidden ${
          isLight
            ? 'bg-white border-slate-200 text-slate-950'
            : 'bg-[#0b101a] border-white/14 text-slate-100'
        }`}
      >
        <div
          className={`px-5 py-4 border-b flex items-start justify-between gap-3 shrink-0 ${
            isLight ? 'border-slate-200' : 'border-white/10'
          }`}
        >
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
              style={{
                backgroundColor: `${theme.accentHex}1f`,
                color: theme.accentHex,
              }}
            >
              <MessageSquarePlus className="w-4.5 h-4.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="support-modal-title" className="font-display text-base sm:text-lg font-bold">
                {copy.title}
              </h2>
              <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                {copy.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label={copy.closeLabel}
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              isLight
                ? 'text-slate-500 hover:text-slate-950 hover:bg-slate-100'
                : 'text-slate-400 hover:text-white hover:bg-white/10'
            }`}
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto console-scroll">
          {submitted ? (
            <div className="p-6 text-center space-y-4">
              <div
                className={`w-12 h-12 mx-auto rounded-xl border flex items-center justify-center ${
                  isLight
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-emerald-500/12 border-emerald-400/35 text-emerald-300'
                }`}
              >
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-lg font-bold">{copy.successTitle}</h3>
                <p className={`text-sm ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  {copy.successBody}
                </p>
              </div>
              <div className="flex items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={resetForm}
                  className={`h-10 px-4 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                    isLight
                      ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                      : 'border-white/15 text-slate-200 hover:bg-white/8'
                  }`}
                >
                  {copy.sendAnother}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 px-5 rounded-lg text-xs font-display font-bold cursor-pointer transition-opacity hover:opacity-90"
                  style={{ backgroundColor: theme.accentHex, color: theme.accentFgHex }}
                >
                  {copy.doneBtn}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="p-5 space-y-4">
              {errorMsg && (
                <div
                  role="alert"
                  className={`rounded-lg border px-3 py-2.5 text-xs flex items-start gap-2 ${
                    isLight
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : 'bg-rose-500/12 border-rose-400/35 text-rose-200'
                  }`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <span className="block text-xs font-medium">{copy.categoryLabel}</span>
                <div
                  role="group"
                  aria-label={copy.categoryLabel}
                  className={`grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-lg border ${
                    isLight ? 'bg-slate-100 border-slate-200' : 'bg-[#070b12] border-white/10'
                  }`}
                >
                  {CATEGORY_ORDER.map((cat) => {
                    const active = cat === category;
                    return (
                      <button
                        key={cat}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setCategory(cat)}
                        className={`h-8 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap truncate ${
                          active
                            ? ''
                            : isLight
                            ? 'text-slate-600 hover:text-slate-950'
                            : 'text-slate-400 hover:text-white'
                        }`}
                        style={
                          active
                            ? { backgroundColor: theme.accentHex, color: theme.accentFgHex }
                            : undefined
                        }
                      >
                        {copy.categories[cat]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="support-sender" className="block text-xs font-medium">
                    {copy.senderLabel}
                  </label>
                  <input
                    id="support-sender"
                    type="text"
                    maxLength={MAX_SENDER_LABEL_LENGTH}
                    value={sender}
                    onChange={(e) => setSender(e.target.value)}
                    placeholder={copy.senderPlaceholder}
                    className={`w-full h-10 px-3 rounded-lg border text-sm outline-none ${inputClass}`}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="support-subject" className="text-xs font-medium">
                      {copy.subjectLabel}
                    </label>
                    <span
                      dir="ltr"
                      className={`text-[11px] font-mono-tabular ${
                        isLight ? 'text-slate-500' : 'text-slate-400'
                      }`}
                    >
                      {subject.length}/{MAX_FEEDBACK_SUBJECT_LENGTH}
                    </span>
                  </div>
                  <input
                    id="support-subject"
                    type="text"
                    maxLength={MAX_FEEDBACK_SUBJECT_LENGTH}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder={copy.subjectPlaceholder}
                    className={`w-full h-10 px-3 rounded-lg border text-sm outline-none ${inputClass}`}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="support-message" className="text-xs font-medium">
                    {copy.messageLabel}
                  </label>
                  <span
                    dir="ltr"
                    className={`text-[11px] font-mono-tabular ${
                      isLight ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    {message.length} / {MAX_FEEDBACK_MESSAGE_LENGTH}
                  </span>
                </div>
                <textarea
                  id="support-message"
                  rows={4}
                  required
                  maxLength={MAX_FEEDBACK_MESSAGE_LENGTH}
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder={copy.messagePlaceholder}
                  className={`w-full p-3 rounded-lg border text-sm leading-relaxed outline-none resize-y min-h-[108px] ${inputClass}`}
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className={`h-10 px-4 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                    isLight
                      ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                      : 'border-white/15 text-slate-200 hover:bg-white/8'
                  }`}
                >
                  {copy.cancelBtn}
                </button>
                <button
                  type="submit"
                  data-testid="support-submit-btn"
                  disabled={submitting}
                  className="h-10 px-4 rounded-lg text-xs font-display font-bold flex items-center gap-2 cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
                  style={{ backgroundColor: theme.accentHex, color: theme.accentFgHex }}
                >
                  {submitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{submitting ? copy.sendingBtn : copy.sendBtn}</span>
                </button>
              </div>

              {(mailtoHref || whatsappHref) && (
                <div
                  className={`pt-3.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs ${
                    isLight ? 'border-slate-200 text-slate-600' : 'border-white/10 text-slate-400'
                  }`}
                >
                  <span>{copy.directLabel}</span>
                  <div className="flex items-center gap-2">
                    {mailtoHref && (
                      <a
                        href={mailtoHref}
                        data-testid="direct-email-link"
                        className={`h-8 px-3 rounded-lg border inline-flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          isLight
                            ? 'border-slate-300 text-slate-800 hover:bg-slate-100'
                            : 'border-white/15 text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{copy.emailBtn}</span>
                      </a>
                    )}
                    {whatsappHref && (
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid="direct-whatsapp-link"
                        className={`h-8 px-3 rounded-lg border inline-flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          isLight
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            : 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/20'
                        }`}
                      >
                        <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{copy.whatsappBtn}</span>
                      </a>
                    )}
                  </div>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
