import React, { useEffect } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { AppLanguage } from '../i18n/translations';
import { getAppTheme, type AppThemeId } from '../theme/appTheme';

interface PrivacyPolicyModalProps {
  open: boolean;
  onClose: () => void;
  appTheme: AppThemeId;
  supportEmail?: string;
}

interface PrivacyCopy {
  title: string;
  subtitle: string;
  closeLabel: string;
  sections: Array<{ heading: string; body: string }>;
  contactPrefix: string;
  confirmBtn: string;
}

const PRIVACY_COPY: Record<AppLanguage, PrivacyCopy> = {
  en: {
    title: 'Privacy Notice',
    subtitle: 'CDBPRO — Concert Design Builder Pro',
    closeLabel: 'Close privacy notice',
    sections: [
      {
        heading: '1. No Account or Personal Tracking',
        body: 'CDBPRO runs directly in your browser or installed app with zero sign-up, zero advertising trackers, and zero third-party analytics cookies.',
      },
      {
        heading: '2. On-Device Project Storage',
        body: 'Your 3D stages, fixture calibrations, DMX cues, theme, and audio preferences are saved strictly in local browser storage on your device and never transmitted automatically.',
      },
      {
        heading: '3. Local Audio, Video & Mic Processing',
        body: 'Any MP3 tracks, LED video loops, 3D GLB assets, or optional live microphone input are processed locally on your device via Web Audio and WebGL — never uploaded to remote servers.',
      },
      {
        heading: '4. Optional Support & Peer Links',
        body: 'Support notes or Dual-Screen / VJ peer-to-peer sessions only run when you explicitly submit feedback or enter a room code.',
      },
    ],
    contactPrefix: 'Support contact:',
    confirmBtn: 'Got It',
  },
  fr: {
    title: 'Politique de confidentialité',
    subtitle: 'CDBPRO — Concert Design Builder Pro',
    closeLabel: 'Fermer la politique de confidentialité',
    sections: [
      {
        heading: '1. Aucun compte ni suivi publicitaire',
        body: 'CDBPRO fonctionne directement sans inscription, sans traceurs publicitaires et sans cookies d’analyse tiers.',
      },
      {
        heading: '2. Stockage local sur votre appareil',
        body: 'Vos scènes 3D, calibrations, cues DMX, thèmes et préférences audio restent enregistrés localement sur votre appareil et ne sont jamais envoyés automatiquement.',
      },
      {
        heading: '3. Audio, vidéo et microphone locaux',
        body: 'Vos fichiers MP3, boucles vidéo LED, modèles GLB et l’entrée micro facultative sont traités uniquement en local via Web Audio et WebGL.',
      },
      {
        heading: '4. Support et liens Pair-à-Pair facultatifs',
        body: 'L’envoi d’un message de support ou la connexion Double Écran / VJ s’effectue uniquement sur action volontaire de votre part.',
      },
    ],
    contactPrefix: 'Contact support :',
    confirmBtn: 'Compris',
  },
  de: {
    title: 'Datenschutzhinweis',
    subtitle: 'CDBPRO — Concert Design Builder Pro',
    closeLabel: 'Datenschutzhinweis schließen',
    sections: [
      {
        heading: '1. Kein Konto & kein Werbe-Tracking',
        body: 'CDBPRO läuft direkt ohne Registrierung, ohne Werbe-Tracker und ohne Analyse-Cookies von Drittanbietern.',
      },
      {
        heading: '2. Lokale Speicherung auf dem Gerät',
        body: 'Deine 3D-Bühnen, Kalibrierungen, DMX-Cues, Designs und Audio-Einstellungen werden ausschließlich lokal auf deinem Gerät gespeichert.',
      },
      {
        heading: '3. Lokale Audio-, Video- & Mikrofon-Verarbeitung',
        body: 'Hochgeladene MP3s, LED-Videoloops, GLB-Dateien oder optionale Mikrofon-Reaktivität werden ausschließlich lokal per Web Audio und WebGL verarbeitet.',
      },
      {
        heading: '4. Optionaler Support & Peer-Verbindungen',
        body: 'Support-Nachrichten sowie Dual-Screen- oder VJ-Stream-Verbindungen werden nur gestartet, wenn du sie aktiv auslöst.',
      },
    ],
    contactPrefix: 'Support-Kontakt:',
    confirmBtn: 'Verstanden',
  },
  ar: {
    title: 'سياسة الخصوصية',
    subtitle: 'CDBPRO — Concert Design Builder Pro',
    closeLabel: 'إغلاق سياسة الخصوصية',
    sections: [
      {
        heading: '1. بدون حسابات أو تتبع إعلاني',
        body: 'يعمل تطبيق CDBPRO مباشرة بدون تسجيل دخول أو إيميل، ولا يستخدم أي أدوات تتبع إعلانية أو ملفات تعريف ارتباط تحليلية.',
      },
      {
        heading: '2. حفظ المشاريع محلياً على جهازك',
        body: 'تُحفظ جميع تصاميم المسارح وإعدادات الليزر والـ DMX والمظهر محلياً داخل ذاكرة جهازك فقط ولا يتم إرسالها تلقائياً إلى أي خادم خارجي.',
      },
      {
        heading: '3. معالجة محلية للصوت والفيديو والمايكروفون',
        body: 'تتم معالجة ملفات MP3 وفيديوهات الشاشات وملفات GLB وإشارة المايكروفون محلياً بالكامل داخل المتصفح عبر Web Audio و WebGL دون رفعها لأي خادم.',
      },
      {
        heading: '4. الرسائل والربط المباشر عند الطلب فقط',
        body: 'لا يتم فتح أي تواصل دعم أو ربط شاشة ثانية إلا عندما تختار أنت إرسال ملاحظة أو إدخال رمز الربط.',
      },
    ],
    contactPrefix: 'بريد الدعم الفني:',
    confirmBtn: 'حسناً',
  },
};

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({
  open,
  onClose,
  appTheme,
  supportEmail,
}) => {
  const { language } = useI18n();
  const copy = PRIVACY_COPY[language] ?? PRIVACY_COPY.en;
  const theme = getAppTheme(appTheme);
  const isLight = theme.isLight;

  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-policy-title"
      data-testid="privacy-policy-modal"
      dir={language === 'ar' ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-lg max-h-[85dvh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${
          isLight
            ? 'bg-white border-slate-300 text-slate-900'
            : 'bg-[#0b101b] border-white/15 text-slate-100'
        }`}
      >
        <div
          className={`px-5 py-4 border-b flex items-center justify-between gap-3 shrink-0 ${
            isLight ? 'border-slate-200 bg-slate-50' : 'border-white/10 bg-[#080c15]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck
              className="w-5 h-5 shrink-0"
              style={{ color: theme.accentHex }}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h2
                id="privacy-policy-title"
                className="font-display text-base font-bold truncate"
              >
                {copy.title}
              </h2>
              <p
                className={`text-[11px] truncate ${
                  isLight ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                {copy.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.closeLabel}
            className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
              isLight
                ? 'bg-slate-200/70 hover:bg-slate-200 text-slate-700'
                : 'bg-white/8 hover:bg-white/15 text-slate-300 hover:text-white'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto console-scroll p-5 space-y-4">
          {copy.sections.map((section) => (
            <div
              key={section.heading}
              className={`p-3.5 rounded-xl border ${
                isLight
                  ? 'bg-slate-50 border-slate-200'
                  : 'bg-[#101624] border-white/10'
              }`}
            >
              <h3 className="font-display text-xs sm:text-[13px] font-bold mb-1">
                {section.heading}
              </h3>
              <p
                className={`text-xs leading-relaxed ${
                  isLight ? 'text-slate-600' : 'text-slate-300'
                }`}
              >
                {section.body}
              </p>
            </div>
          ))}

          {supportEmail && supportEmail.trim().length > 0 && (
            <p
              className={`text-xs pt-1 ${
                isLight ? 'text-slate-600' : 'text-slate-400'
              }`}
            >
              {copy.contactPrefix}{' '}
              <span dir="ltr" className="font-mono-tabular font-semibold">
                {supportEmail}
              </span>
            </p>
          )}
        </div>

        <div
          className={`px-5 py-3.5 border-t flex justify-end shrink-0 ${
            isLight ? 'border-slate-200 bg-slate-50' : 'border-white/10 bg-[#080c15]'
          }`}
        >
          <button
            type="button"
            data-testid="privacy-policy-close-btn"
            onClick={onClose}
            className="px-5 h-9 rounded-lg font-display text-xs font-bold cursor-pointer transition-opacity hover:opacity-90"
            style={{
              backgroundColor: theme.accentHex,
              color: theme.accentFgHex,
            }}
          >
            {copy.confirmBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
