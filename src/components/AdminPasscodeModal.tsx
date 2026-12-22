import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Eye, EyeOff, KeyRound, Loader2, Lock, Unlock, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { AppLanguage } from '../i18n/translations';
import { MIN_ADMIN_PASSCODE_LENGTH, validateAdminPasscodeInput } from '../lib/adminConfig';
import {
  fetchAdminAuthStatus,
  setupAdminPasscode,
  unlockAdminWithPasscode,
  type AdminPasscodeSource,
  type AdminStorageMode,
} from '../lib/studioAdminStore';
import { getAppTheme, type AppThemeId } from '../theme/appTheme';

const PASSCODE_COPY: Record<
  AppLanguage,
  {
    lockBtnAria: string;
    lockBtnUnlockedAria: string;
    unlockTitle: string;
    unlockSubtitle: string;
    setupTitle: string;
    setupSubtitle: string;
    setupNote: string;
    passcodeLabel: string;
    newPasscodeLabel: string;
    confirmLabel: string;
    passcodePlaceholder: string;
    confirmPlaceholder: string;
    unlockCta: string;
    unlockingCta: string;
    setupCta: string;
    settingUpCta: string;
    cancelBtn: string;
    closeAria: string;
    showPw: string;
    hidePw: string;
    loadingStatus: string;
    errors: {
      passcode_required: string;
      passcode_too_short: string;
      passcode_too_long: string;
      mismatch: string;
      invalid_passcode: string;
      too_many_requests: string;
      already_configured: string;
      generic: string;
    };
  }
> = {
  en: {
    lockBtnAria: 'Owner Admin Access',
    lockBtnUnlockedAria: 'Open Admin Dashboard (Unlocked)',
    unlockTitle: 'Admin Access',
    unlockSubtitle: 'Enter the secret owner password to open the CDBPRO control panel.',
    setupTitle: 'Set Owner Password',
    setupSubtitle:
      'First-time setup: choose your secret admin password. It will be stored hashed and locked permanently after saving.',
    setupNote:
      'You can also override this at any time by setting ADMIN_PASSCODE in your server environment secrets.',
    passcodeLabel: 'Secret password',
    newPasscodeLabel: 'New admin password',
    confirmLabel: 'Confirm password',
    passcodePlaceholder: 'Enter admin password',
    confirmPlaceholder: 'Repeat admin password',
    unlockCta: 'Unlock Dashboard',
    unlockingCta: 'Verifying...',
    setupCta: 'Save & Open Dashboard',
    settingUpCta: 'Saving...',
    cancelBtn: 'Cancel',
    closeAria: 'Close admin password dialog',
    showPw: 'Show password',
    hidePw: 'Hide password',
    loadingStatus: 'Checking lock status...',
    errors: {
      passcode_required: 'Please enter the admin password.',
      passcode_too_short: `Password must be at least ${MIN_ADMIN_PASSCODE_LENGTH} characters.`,
      passcode_too_long: 'Password is too long.',
      mismatch: 'Passwords do not match.',
      invalid_passcode: 'Incorrect admin password. Please try again.',
      too_many_requests: 'Too many attempts. Please wait a minute before trying again.',
      already_configured: 'An admin password is already set. Please enter it below.',
      generic: 'Could not verify right now. Please try again.',
    },
  },
  ar: {
    lockBtnAria: 'دخول الإدارة السري',
    lockBtnUnlockedAria: 'فتح لوحة الإدارة (مفتوحة)',
    unlockTitle: 'دخول مالك التطبيق',
    unlockSubtitle: 'أدخل كلمة مرور المدير السرية لفتح لوحة التحكم في CDBPRO.',
    setupTitle: 'تعيين كلمة مرور المدير لأول مرة',
    setupSubtitle:
      'أول تشغيل: أدخل كلمة المرور السرية الخاصة بك ليتم حفظها مشفّرة وإغلاق شاشة الإعداد تلقائياً.',
    setupNote:
      'يمكنك أيضاً تعيين المتغير ADMIN_PASSCODE في إعدادات الاستضافة (Secrets) ليكون كلمة المرور المعتمدة دائماً.',
    passcodeLabel: 'كلمة المرور السرية',
    newPasscodeLabel: 'كلمة مرور المدير الجديدة',
    confirmLabel: 'تأكيد كلمة المرور',
    passcodePlaceholder: 'أدخل كلمة مرور المدير',
    confirmPlaceholder: 'أعد إدخال كلمة المرور',
    unlockCta: 'فتح لوحة الإدارة',
    unlockingCta: 'جارٍ التحقق...',
    setupCta: 'حفظ ودخول اللوحة',
    settingUpCta: 'جارٍ الحفظ...',
    cancelBtn: 'إلغاء',
    closeAria: 'إغلاق نافذة كلمة مرور المدير',
    showPw: 'إظهار كلمة المرور',
    hidePw: 'إخفاء كلمة المرور',
    loadingStatus: 'جارٍ التحقق من حالة القفل...',
    errors: {
      passcode_required: 'يرجى إدخال كلمة مرور المدير.',
      passcode_too_short: `يجب أن تتكوّن كلمة المرور من ${MIN_ADMIN_PASSCODE_LENGTH} أحرف على الأقل.`,
      passcode_too_long: 'كلمة المرور طويلة جداً.',
      mismatch: 'كلمتا المرور غير متطابقتين.',
      invalid_passcode: 'كلمة مرور المدير غير صحيحة. حاول مرة أخرى.',
      too_many_requests: 'محاولات كثيرة متتالية. يُرجى الانتظار دقيقة ثم المحاولة مجدداً.',
      already_configured: 'كلمة مرور المدير مضبوطة مسبقاً. أدخلها أدناه للدخول.',
      generic: 'تعذّر التحقق حالياً. حاول مرة أخرى.',
    },
  },
  fr: {
    lockBtnAria: 'Accès administrateur secret',
    lockBtnUnlockedAria: 'Ouvrir le panneau Admin (déverrouillé)',
    unlockTitle: 'Accès Administrateur',
    unlockSubtitle: 'Saisissez le mot de passe secret du propriétaire pour ouvrir la console CDBPRO.',
    setupTitle: 'Définir le mot de passe Admin',
    setupSubtitle:
      'Première configuration : choisissez votre mot de passe secret. Il sera enregistré sous forme chiffrée.',
    setupNote:
      'Vous pouvez également définir ADMIN_PASSCODE dans les variables secrètes du serveur.',
    passcodeLabel: 'Mot de passe secret',
    newPasscodeLabel: 'Nouveau mot de passe',
    confirmLabel: 'Confirmer le mot de passe',
    passcodePlaceholder: 'Saisir le mot de passe admin',
    confirmPlaceholder: 'Répéter le mot de passe',
    unlockCta: 'Déverrouiller',
    unlockingCta: 'Vérification...',
    setupCta: 'Enregistrer & Ouvrir',
    settingUpCta: 'Enregistrement...',
    cancelBtn: 'Annuler',
    closeAria: 'Fermer la fenêtre admin',
    showPw: 'Afficher',
    hidePw: 'Masquer',
    loadingStatus: 'Vérification du verrou...',
    errors: {
      passcode_required: 'Veuillez saisir le mot de passe.',
      passcode_too_short: `Au moins ${MIN_ADMIN_PASSCODE_LENGTH} caractères requis.`,
      passcode_too_long: 'Mot de passe trop long.',
      mismatch: 'Les mots de passe ne correspondent pas.',
      invalid_passcode: 'Mot de passe incorrect.',
      too_many_requests: 'Trop de tentatives. Réessayez dans une minute.',
      already_configured: 'Un mot de passe est déjà configuré. Saisissez-le ci-dessous.',
      generic: 'Erreur de vérification. Veuillez réessayer.',
    },
  },
  de: {
    lockBtnAria: 'Geheimer Admin-Zugang',
    lockBtnUnlockedAria: 'Admin-Dashboard öffnen (entsperrt)',
    unlockTitle: 'Admin-Zugang',
    unlockSubtitle: 'Gib das geheime Eigentümer-Passwort ein, um das CDBPRO-Panel zu öffnen.',
    setupTitle: 'Admin-Passwort festlegen',
    setupSubtitle:
      'Ersteinrichtung: Wähle dein geheimes Admin-Passwort. Es wird sicher gehasht gespeichert.',
    setupNote:
      'Optional kannst du ADMIN_PASSCODE in den Server-Umgebungsvariablen festlegen.',
    passcodeLabel: 'Geheimes Passwort',
    newPasscodeLabel: 'Neues Admin-Passwort',
    confirmLabel: 'Passwort bestätigen',
    passcodePlaceholder: 'Admin-Passwort eingeben',
    confirmPlaceholder: 'Passwort wiederholen',
    unlockCta: 'Entsperren',
    unlockingCta: 'Prüfe...',
    setupCta: 'Speichern & Öffnen',
    settingUpCta: 'Speichere...',
    cancelBtn: 'Abbrechen',
    closeAria: 'Admin-Dialog schließen',
    showPw: 'Anzeigen',
    hidePw: 'Verbergen',
    loadingStatus: 'Status wird geprüft...',
    errors: {
      passcode_required: 'Bitte Passwort eingeben.',
      passcode_too_short: `Mindestens ${MIN_ADMIN_PASSCODE_LENGTH} Zeichen erforderlich.`,
      passcode_too_long: 'Passwort ist zu lang.',
      mismatch: 'Passwörter stimmen nicht überein.',
      invalid_passcode: 'Falsches Admin-Passwort.',
      too_many_requests: 'Zu viele Versuche. Bitte kurz warten.',
      already_configured: 'Ein Passwort ist bereits gesetzt. Bitte unten eingeben.',
      generic: 'Prüfung fehlgeschlagen. Bitte erneut versuchen.',
    },
  },
};

interface SecretAdminLockButtonProps {
  unlocked: boolean;
  appTheme: AppThemeId;
  onClick: () => void;
}

/**
 * Discreet tiny lock button pinned to the bottom-left corner (opposite the bottom-right music control).
 * Almost invisible to regular visitors yet always clickable by the app owner — including during Maintenance Mode.
 */
export const SecretAdminLockButton: React.FC<SecretAdminLockButtonProps> = ({
  unlocked,
  appTheme,
  onClick,
}) => {
  const { language } = useI18n();
  const copy = PASSCODE_COPY[language] ?? PASSCODE_COPY.en;
  const isLight = getAppTheme(appTheme).isLight;

  return (
    <button
      type="button"
      data-testid="secret-admin-lock-btn"
      data-bgm-suppress-unlock="true"
      onClick={onClick}
      aria-label={unlocked ? copy.lockBtnUnlockedAria : copy.lockBtnAria}
      title={unlocked ? copy.lockBtnUnlockedAria : copy.lockBtnAria}
      className={`fixed bottom-[max(0.6rem,env(safe-area-inset-bottom,0px))] left-[max(0.6rem,env(safe-area-inset-left,0px))] z-40 w-7 h-7 rounded-md flex items-center justify-center transition-opacity duration-200 cursor-pointer focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 ${
        unlocked
          ? 'opacity-70 hover:opacity-100 bg-amber-500/20 border border-amber-400/50 text-amber-300 focus-visible:outline-amber-400'
          : isLight
          ? 'opacity-22 hover:opacity-80 text-slate-700 hover:bg-slate-900/10 focus-visible:outline-slate-900'
          : 'opacity-22 hover:opacity-80 text-slate-300 hover:bg-white/10 focus-visible:outline-cyan-400'
      }`}
    >
      {unlocked ? (
        <Unlock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      )}
    </button>
  );
};

interface AdminPasscodeModalProps {
  open: boolean;
  appTheme: AppThemeId;
  onClose: () => void;
  onUnlocked: (meta: { source: AdminPasscodeSource; storageMode: AdminStorageMode }) => void;
}

export const AdminPasscodeModal: React.FC<AdminPasscodeModalProps> = ({
  open,
  appTheme,
  onClose,
  onUnlocked,
}) => {
  const { language } = useI18n();
  const copy = PASSCODE_COPY[language] ?? PASSCODE_COPY.en;
  const theme = getAppTheme(appTheme);
  const isLight = theme.isLight;
  const isRtl = language === 'ar';

  const [checking, setChecking] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [storageMode, setStorageMode] = useState<AdminStorageMode>('server');
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setPasscode('');
      setConfirmPasscode('');
      setShowPw(false);
      setErrorMsg(null);
      return undefined;
    }

    let cancelled = false;
    setChecking(true);
    setErrorMsg(null);

    void fetchAdminAuthStatus().then((status) => {
      if (cancelled) return;
      setStorageMode(status.storageMode);
      if (status.unlocked) {
        onUnlocked({ source: status.source, storageMode: status.storageMode });
        return;
      }
      setConfigured(status.configured);
      setChecking(false);
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 40);
    });

    return () => {
      cancelled = true;
    };
  }, [open, onUnlocked]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const isSetup = !configured;

  const mapError = (code?: string): string => {
    if (code === 'passcode_required') return copy.errors.passcode_required;
    if (code === 'passcode_too_short') return copy.errors.passcode_too_short;
    if (code === 'passcode_too_long') return copy.errors.passcode_too_long;
    if (code === 'invalid_passcode') return copy.errors.invalid_passcode;
    if (code === 'too_many_requests') return copy.errors.too_many_requests;
    if (code === 'passcode_already_configured') return copy.errors.already_configured;
    return copy.errors.generic;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting || checking) return;
    setErrorMsg(null);

    if (isSetup) {
      const check = validateAdminPasscodeInput(passcode);
      if (!check.valid) {
        setErrorMsg(mapError(check.errorCode));
        return;
      }
      if (passcode !== confirmPasscode) {
        setErrorMsg(copy.errors.mismatch);
        return;
      }
      setSubmitting(true);
      try {
        const res = await setupAdminPasscode(passcode);
        if (!res.ok) {
          if (res.error === 'passcode_already_configured') {
            setConfigured(true);
            setConfirmPasscode('');
          }
          setErrorMsg(mapError(res.error));
          return;
        }
        setPasscode('');
        setConfirmPasscode('');
        onUnlocked({
          source: res.data?.source ?? 'stored',
          storageMode: res.storageMode ?? storageMode,
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!passcode) {
      setErrorMsg(copy.errors.passcode_required);
      return;
    }

    setSubmitting(true);
    try {
      const res = await unlockAdminWithPasscode(passcode);
      if (!res.ok) {
        if (res.error === 'passcode_not_configured') {
          setConfigured(false);
          setErrorMsg(null);
          return;
        }
        setErrorMsg(mapError(res.error));
        return;
      }
      setPasscode('');
      onUnlocked({
        source: res.data?.source ?? 'stored',
        storageMode: res.storageMode ?? storageMode,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass = isLight
    ? 'bg-slate-50 border-slate-300 text-slate-950 placeholder:text-slate-400 focus:border-slate-900'
    : 'bg-[#070b12] border-white/15 text-white placeholder:text-slate-500 focus:border-cyan-400';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-passcode-title"
      data-testid="admin-passcode-modal"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        className={`w-full max-w-md rounded-2xl border overflow-hidden shadow-2xl ${
          isLight
            ? 'bg-white border-slate-200 text-slate-950'
            : 'bg-[#0b101a] border-white/14 text-slate-100'
        }`}
      >
        <div
          className={`px-5 py-4 border-b flex items-start justify-between gap-3 ${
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
              {isSetup ? (
                <KeyRound className="w-4.5 h-4.5" aria-hidden="true" />
              ) : (
                <Lock className="w-4.5 h-4.5" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <h2 id="admin-passcode-title" className="font-display text-base sm:text-lg font-bold">
                {checking ? copy.unlockTitle : isSetup ? copy.setupTitle : copy.unlockTitle}
              </h2>
              <p className={`text-xs mt-0.5 leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                {checking
                  ? copy.loadingStatus
                  : isSetup
                  ? copy.setupSubtitle
                  : copy.unlockSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label={copy.closeAria}
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              isLight
                ? 'text-slate-500 hover:text-slate-950 hover:bg-slate-100'
                : 'text-slate-400 hover:text-white hover:bg-white/10'
            }`}
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {checking ? (
          <div className="p-8 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin" style={{ color: theme.accentHex }} />
            <span>{copy.loadingStatus}</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            {errorMsg && (
              <div
                role="alert"
                data-testid="admin-passcode-error"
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
              <label htmlFor="admin-secret-passcode" className="block text-xs font-semibold">
                {isSetup ? copy.newPasscodeLabel : copy.passcodeLabel}
              </label>
              <div className="relative">
                <input
                  ref={inputRef}
                  id="admin-secret-passcode"
                  type={showPw ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete={isSetup ? 'new-password' : 'current-password'}
                  disabled={submitting}
                  value={passcode}
                  onChange={(e) => {
                    setPasscode(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder={copy.passcodePlaceholder}
                  className={`w-full h-11 px-3.5 pe-11 rounded-lg border text-sm outline-none transition-colors ${inputClass}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? copy.hidePw : copy.showPw}
                  className={`absolute inset-y-0 end-0 px-3 flex items-center cursor-pointer ${
                    isLight
                      ? 'text-slate-500 hover:text-slate-900'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {isSetup && (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="admin-secret-confirm" className="block text-xs font-semibold">
                    {copy.confirmLabel}
                  </label>
                  <input
                    id="admin-secret-confirm"
                    type={showPw ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="new-password"
                    disabled={submitting}
                    value={confirmPasscode}
                    onChange={(e) => {
                      setConfirmPasscode(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder={copy.confirmPlaceholder}
                    className={`w-full h-11 px-3.5 rounded-lg border text-sm outline-none transition-colors ${inputClass}`}
                  />
                </div>
                <p
                  className={`text-[11px] leading-relaxed ${
                    isLight ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  {copy.setupNote}
                </p>
              </>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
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
                data-testid="admin-passcode-submit-btn"
                disabled={submitting}
                className="h-10 px-5 rounded-lg text-xs font-display font-bold flex items-center gap-2 cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
                style={{ backgroundColor: theme.accentHex, color: theme.accentFgHex }}
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {isSetup
                    ? submitting
                      ? copy.settingUpCta
                      : copy.setupCta
                    : submitting
                    ? copy.unlockingCta
                    : copy.unlockCta}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
