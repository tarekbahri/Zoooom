import React, { useState } from 'react';
import { RefreshCw, Wrench } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { SUPPORTED_LANGUAGES, type AppLanguage } from '../i18n/translations';
import { getAppTheme, type AppThemeId } from '../theme/appTheme';
import { AnnouncementBanner } from './AnnouncementBanner';

const GATE_COPY: Record<
  AppLanguage,
  {
    maintenanceTitle: string;
    maintenanceBody: string;
    retryBtn: string;
  }
> = {
  en: {
    maintenanceTitle: 'The app is currently under maintenance. We will be back soon.',
    maintenanceBody:
      'We are applying scheduled updates to CDBPRO. Please check back in a few moments.',
    retryBtn: 'Check status again',
  },
  ar: {
    maintenanceTitle: 'التطبيق تحت الصيانة حالياً، سنعود قريباً',
    maintenanceBody:
      'نقوم حالياً بإجراء تحديثات وتحسينات على استوديو CDBPRO. يُرجى المحاولة مجدداً بعد قليل.',
    retryBtn: 'إعادة التحقق',
  },
  fr: {
    maintenanceTitle: 'L’application est en maintenance. Nous revenons bientôt.',
    maintenanceBody:
      'Nous effectuons des mises à jour sur CDBPRO. Merci de réessayer dans quelques instants.',
    retryBtn: 'Vérifier à nouveau',
  },
  de: {
    maintenanceTitle: 'Die App befindet sich derzeit in Wartung. Wir sind bald zurück.',
    maintenanceBody:
      'Wir führen geplante Updates für CDBPRO durch. Bitte versuche es in Kürze erneut.',
    retryBtn: 'Status erneut prüfen',
  },
};

interface MaintenanceScreenProps {
  appTheme: AppThemeId;
  announcement: string;
  onRefreshStatus: () => Promise<void>;
  onLogoTap: () => void;
}

export const MaintenanceScreen: React.FC<MaintenanceScreenProps> = ({
  appTheme,
  announcement,
  onRefreshStatus,
  onLogoTap,
}) => {
  const { language, setLanguage } = useI18n();
  const copy = GATE_COPY[language] ?? GATE_COPY.en;
  const theme = getAppTheme(appTheme);
  const isLight = theme.isLight;
  const isRtl = language === 'ar';

  const [checking, setChecking] = useState(false);

  const handleRecheck = async () => {
    setChecking(true);
    try {
      await onRefreshStatus();
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      data-testid="maintenance-screen"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="w-screen h-dvh flex flex-col overflow-y-auto"
      style={{
        backgroundColor: theme.bgHex,
        color: isLight ? '#0f172a' : '#f1f5f9',
      }}
    >
      <AnnouncementBanner message={announcement} appTheme={appTheme} />

      <header
        className="w-full px-5 sm:px-8 h-14 flex items-center justify-between gap-4 border-b shrink-0"
        style={{
          borderColor: isLight ? 'rgba(15,23,42,0.1)' : 'rgba(255,255,255,0.08)',
        }}
      >
        <button
          type="button"
          data-testid="maintenance-logo-btn"
          onClick={onLogoTap}
          dir="ltr"
          className="font-display text-lg font-bold tracking-wider whitespace-nowrap cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-4 rounded"
        >
          CDB<span style={{ color: theme.accentHex }}>PRO</span>
        </button>

        <div
          role="group"
          aria-label="Language"
          className={`flex items-center p-0.5 rounded-lg border ${
            isLight ? 'bg-slate-100 border-slate-200' : 'bg-white/5 border-white/10'
          }`}
        >
          {SUPPORTED_LANGUAGES.map((lang) => {
            const active = lang.code === language;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => setLanguage(lang.code)}
                aria-pressed={active}
                className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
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
                {lang.shortLabel}
              </button>
            );
          })}
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div
          className={`w-full max-w-lg rounded-2xl border p-6 sm:p-8 space-y-6 ${
            isLight ? 'bg-white border-slate-200' : 'bg-[#0b101a] border-white/12'
          }`}
        >
          <div className="flex flex-col items-center text-center space-y-4">
            <div
              className={`w-14 h-14 rounded-xl border flex items-center justify-center ${
                isLight
                  ? 'bg-amber-50 border-amber-200 text-amber-700'
                  : 'bg-amber-500/12 border-amber-400/35 text-amber-300'
              }`}
            >
              <Wrench className="w-6 h-6" aria-hidden="true" />
            </div>

            <div className="space-y-2">
              <h1 className="font-display text-xl sm:text-2xl font-bold leading-snug [text-wrap:balance]">
                {copy.maintenanceTitle}
              </h1>
              <p
                className={`text-sm leading-relaxed ${
                  isLight ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                {copy.maintenanceBody}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => void handleRecheck()}
              disabled={checking}
              className="h-10 px-5 rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-60"
              style={{ backgroundColor: theme.accentHex, color: theme.accentFgHex }}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{copy.retryBtn}</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
