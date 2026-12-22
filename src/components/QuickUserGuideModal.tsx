import React, { useEffect } from 'react';
import { BookOpen, Compass, Hammer, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { getAppTheme, type AppThemeId } from '../theme/appTheme';

interface QuickUserGuideModalProps {
  open: boolean;
  appTheme: AppThemeId;
  onClose: () => void;
  onOpenCatalogBook?: () => void;
  onLaunchBuilder?: () => void;
}

export const QuickUserGuideModal: React.FC<QuickUserGuideModalProps> = ({
  open,
  appTheme,
  onClose,
  onOpenCatalogBook,
  onLaunchBuilder,
}) => {
  const { language, t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const theme = getAppTheme(appTheme);
  const isLight = theme.isLight;
  const isAr = language === 'ar';

  const steps = [
    { title: t.guideStep1Title, body: t.guideStep1Body },
    { title: t.guideStep2Title, body: t.guideStep2Body },
    { title: t.guideStep3Title, body: t.guideStep3Body },
    { title: t.guideStep4Title, body: t.guideStep4Body },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.guideTitle}
      data-testid="quick-user-guide-modal"
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-5 bg-black/80"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-2xl max-h-[86vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
          isLight ? 'bg-slate-50 text-slate-900 border-slate-300' : 'text-slate-100 border-white/15'
        }`}
        style={!isLight ? { backgroundColor: theme.panelHex } : undefined}
      >
        <div
          className="px-5 py-4 border-b flex items-center justify-between gap-3"
          style={{
            borderColor: isLight ? 'rgba(15,23,42,0.1)' : 'rgba(255,255,255,0.1)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Compass className="w-5 h-5 shrink-0" style={{ color: theme.accentHex }} />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold">{t.guideTitle}</h2>
              <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                {t.guideIntro}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className={`p-2 rounded-lg border transition-colors cursor-pointer shrink-0 ${
              isLight
                ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                : 'bg-white/6 border-white/12 text-slate-300 hover:text-white hover:bg-white/12'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto console-scroll p-5 space-y-3">
          {steps.map((step) => (
            <div
              key={step.title}
              className={`rounded-xl border p-3.5 ${
                isLight ? 'bg-white border-slate-200' : 'bg-white/[0.04] border-white/10'
              }`}
            >
              <h3 className="font-display text-sm font-bold" style={{ color: theme.accentHex }}>
                {step.title}
              </h3>
              <p
                className={`text-xs leading-relaxed mt-1 ${
                  isLight ? 'text-slate-700' : 'text-slate-300'
                }`}
              >
                {step.body}
              </p>
            </div>
          ))}
        </div>

        <div
          className="px-5 py-3.5 border-t flex flex-wrap items-center justify-end gap-2.5"
          style={{
            borderColor: isLight ? 'rgba(15,23,42,0.1)' : 'rgba(255,255,255,0.1)',
          }}
        >
          {onOpenCatalogBook && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCatalogBook();
              }}
              className={`px-3.5 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                  : 'bg-white/6 border-white/15 text-slate-100 hover:bg-white/12'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" style={{ color: theme.accentHex }} />
              <span>{t.piecesBookBtn}</span>
            </button>
          )}
          {onLaunchBuilder && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onLaunchBuilder();
              }}
              className="px-4 py-2 rounded-lg text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90"
              style={{
                backgroundColor: theme.accentHex,
                color: theme.accentFgHex,
              }}
            >
              <Hammer className="w-3.5 h-3.5" />
              <span>{t.card1Action}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
