import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Inbox,
  KeyRound,
  Loader2,
  Lock,
  Megaphone,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { AppLanguage } from '../i18n/translations';
import {
  MAX_ANNOUNCEMENT_LENGTH,
  MIN_ADMIN_PASSCODE_LENGTH,
  computeFeedbackMetrics,
  filterFeedbackMessages,
  validateAdminPasscodeInput,
  type AppSettingsRecord,
  type FeedbackCategory,
  type FeedbackFilterMode,
  type FeedbackMessageRecord,
} from '../lib/adminConfig';
import {
  changeAdminPasscode,
  deleteAdminFeedbackMessage,
  fetchAdminFeedbackMessages,
  saveAdminAppSettings,
  updateAdminFeedbackStatus,
  type AdminPasscodeSource,
  type AdminStorageMode,
} from '../lib/studioAdminStore';
import { getAppTheme, type AppThemeId } from '../theme/appTheme';

type AdminTab = 'settings' | 'messages';

interface AdminDashboardModalProps {
  open: boolean;
  appTheme: AppThemeId;
  appSettings: AppSettingsRecord;
  passcodeSource: AdminPasscodeSource;
  storageMode: AdminStorageMode;
  onSettingsUpdated: (next: AppSettingsRecord) => void;
  onSessionExpired: () => void;
  onLockNow: () => void;
  onClose: () => void;
}

const ADMIN_COPY: Record<
  AppLanguage,
  {
    title: string;
    subtitle: string;
    storageServer: string;
    storageBrowser: string;
    tabSettings: string;
    tabMessages: string;
    maintenanceStatusPrefix: string;
    statusOn: string;
    statusOff: string;
    lockNowBtn: string;
    closeAria: string;
    refreshBtn: string;
    // Settings tab
    announcementTitle: string;
    announcementDesc: string;
    announcementPlaceholder: string;
    announcementPreview: string;
    saveAnnouncementBtn: string;
    clearAnnouncementBtn: string;
    savingBtn: string;
    announcementSaved: string;
    announcementCleared: string;
    maintenanceTitle: string;
    maintenanceDesc: string;
    maintenanceActiveNote: string;
    maintenanceEnableBtn: string;
    maintenanceDisableBtn: string;
    maintenanceSavedOn: string;
    maintenanceSavedOff: string;
    contactTitle: string;
    contactDesc: string;
    emailLabel: string;
    emailPlaceholder: string;
    whatsappLabel: string;
    whatsappPlaceholder: string;
    whatsappHint: string;
    saveContactBtn: string;
    contactSaved: string;
    passcodeTitle: string;
    passcodeDesc: string;
    passcodeEnvNote: string;
    currentPwLabel: string;
    newPwLabel: string;
    confirmPwLabel: string;
    updatePwBtn: string;
    pwUpdated: string;
    showPw: string;
    hidePw: string;
    // Messages tab
    statTotal: string;
    statPending: string;
    statResolved: string;
    searchPlaceholder: string;
    filterAll: string;
    filterPending: string;
    filterResolved: string;
    emptyTitle: string;
    emptyBody: string;
    emptyFiltered: string;
    anonymousSender: string;
    statusPending: string;
    statusResolved: string;
    markResolvedBtn: string;
    reopenBtn: string;
    deleteBtn: string;
    confirmDeleteBtn: string;
    cancelBtn: string;
    categories: Record<FeedbackCategory, string>;
    errors: {
      invalid_email: string;
      invalid_whatsapp: string;
      invalid_passcode: string;
      passcode_short: string;
      passcode_mismatch: string;
      load_failed: string;
      save_failed: string;
    };
  }
> = {
  en: {
    title: 'Admin Dashboard',
    subtitle: 'Local owner control panel — no external database required.',
    storageServer: 'Local Server Storage',
    storageBrowser: 'Browser Local Storage',
    tabSettings: 'App Settings',
    tabMessages: 'Messages & Notes',
    maintenanceStatusPrefix: 'Maintenance:',
    statusOn: 'Active',
    statusOff: 'Off',
    lockNowBtn: 'Lock Panel',
    closeAria: 'Close Admin Dashboard',
    refreshBtn: 'Refresh',
    announcementTitle: 'Global Announcement Banner',
    announcementDesc: 'Shown cleanly at the top of the app for all visitors. Leave blank to hide.',
    announcementPlaceholder: 'e.g. New KVANT laser presets available tonight!',
    announcementPreview: 'Banner preview',
    saveAnnouncementBtn: 'Publish Announcement',
    clearAnnouncementBtn: 'Clear',
    savingBtn: 'Saving...',
    announcementSaved: 'Announcement updated.',
    announcementCleared: 'Announcement cleared.',
    maintenanceTitle: 'Maintenance Mode',
    maintenanceDesc:
      'Temporarily closes the app for regular visitors and displays the maintenance notice. While this panel is unlocked, you can still access the app — click "Lock Panel" to preview as a visitor.',
    maintenanceActiveNote: 'Visitors currently see the maintenance screen.',
    maintenanceEnableBtn: 'Enable Maintenance',
    maintenanceDisableBtn: 'Disable Maintenance',
    maintenanceSavedOn: 'Maintenance mode enabled.',
    maintenanceSavedOff: 'Maintenance mode disabled.',
    contactTitle: 'Direct Contact Links (Optional)',
    contactDesc: 'Shown inside the visitor feedback dialog as quick Email / WhatsApp shortcuts.',
    emailLabel: 'Support email',
    emailPlaceholder: 'you@example.com',
    whatsappLabel: 'WhatsApp number (with country code)',
    whatsappPlaceholder: 'e.g. +216 20 000 000',
    whatsappHint: 'Digits only are used (7–15 digits). Leave empty to hide WhatsApp button.',
    saveContactBtn: 'Save Contact Info',
    contactSaved: 'Direct contact links updated.',
    passcodeTitle: 'Owner Password',
    passcodeDesc: 'Change the secret password used to unlock this control panel.',
    passcodeEnvNote:
      'Managed by the ADMIN_PASSCODE environment variable. Update it in your hosting secrets to change it.',
    currentPwLabel: 'Current password',
    newPwLabel: 'New password',
    confirmPwLabel: 'Confirm new password',
    updatePwBtn: 'Update Password',
    pwUpdated: 'Owner password updated.',
    showPw: 'Show password',
    hidePw: 'Hide password',
    statTotal: 'Total',
    statPending: 'Pending',
    statResolved: 'Resolved',
    searchPlaceholder: 'Search messages, subjects, or senders...',
    filterAll: 'All',
    filterPending: 'Pending',
    filterResolved: 'Resolved',
    emptyTitle: 'No messages yet',
    emptyBody: 'Notes and complaints sent from the Contact / Feedback button will appear here.',
    emptyFiltered: 'No messages match your current filter.',
    anonymousSender: 'Visitor',
    statusPending: 'Pending',
    statusResolved: 'Resolved',
    markResolvedBtn: 'Mark resolved',
    reopenBtn: 'Reopen',
    deleteBtn: 'Delete',
    confirmDeleteBtn: 'Confirm',
    cancelBtn: 'Cancel',
    categories: {
      suggestion: 'Suggestion',
      bug: 'Bug / Issue',
      question: 'Question',
      other: 'Other',
    },
    errors: {
      invalid_email: 'Please enter a valid email address (or leave blank).',
      invalid_whatsapp: 'Please enter 7–15 digits including country code (or leave blank).',
      invalid_passcode: 'Current password is incorrect.',
      passcode_short: `New password must be at least ${MIN_ADMIN_PASSCODE_LENGTH} characters.`,
      passcode_mismatch: 'New passwords do not match.',
      load_failed: 'Could not load messages.',
      save_failed: 'Could not save changes. Please try again.',
    },
  },
  ar: {
    title: 'لوحة الإدارة',
    subtitle: 'لوحة تحكم المالك المحلية — بدون قاعدة بيانات خارجية.',
    storageServer: 'حفظ محلي على الخادم',
    storageBrowser: 'حفظ محلي على المتصفح',
    tabSettings: 'إعدادات التطبيق',
    tabMessages: 'الملاحظات والرسائل',
    maintenanceStatusPrefix: 'وضع الصيانة:',
    statusOn: 'مفعّل',
    statusOff: 'متوقف',
    lockNowBtn: 'قفل اللوحة',
    closeAria: 'إغلاق لوحة الإدارة',
    refreshBtn: 'تحديث',
    announcementTitle: 'الإعلان والتنبيه العام',
    announcementDesc: 'يظهر كشريط أنيق في أعلى التطبيق لجميع الزوار. اتركه فارغاً لإخفائه.',
    announcementPlaceholder: 'مثال: تحديث جديد لأشكال الليزر جاهز الآن...',
    announcementPreview: 'معاينة الشريط',
    saveAnnouncementBtn: 'نشر الإعلان',
    clearAnnouncementBtn: 'مسح',
    savingBtn: 'جارٍ الحفظ...',
    announcementSaved: 'تم تحديث الإعلان العام بنجاح.',
    announcementCleared: 'تم إخفاء الإعلان العام.',
    maintenanceTitle: 'وضع الصيانة',
    maintenanceDesc:
      'يغلق التطبيق مؤقتاً أمام الزوار ويعرض رسالة الصيانة. يمكنك الاستمرار بالوصول ما دامت اللوحة مفتوحة، واضغط «قفل اللوحة» للمعاينة كزائر.',
    maintenanceActiveNote: 'التطبيق مغلق حالياً أمام الزوار بشاشة الصيانة.',
    maintenanceEnableBtn: 'تفعيل وضع الصيانة',
    maintenanceDisableBtn: 'إيقاف وضع الصيانة',
    maintenanceSavedOn: 'تم تفعيل وضع الصيانة.',
    maintenanceSavedOff: 'تم إيقاف وضع الصيانة وإعادة فتح التطبيق.',
    contactTitle: 'روابط التواصل المباشر (اختياري)',
    contactDesc: 'تظهر داخل نافذة «تواصل معنا / إرسال ملاحظة» كاختصارات بريد وواتساب.',
    emailLabel: 'البريد الإلكتروني للتواصل',
    emailPlaceholder: 'name@example.com',
    whatsappLabel: 'رقم واتساب (مع رمز الدولة)',
    whatsappPlaceholder: 'مثال: +216 20 000 000',
    whatsappHint: 'يُقبل من 7 إلى 15 رقماً. اتركه فارغاً لإخفاء زر واتساب.',
    saveContactBtn: 'حفظ بيانات التواصل',
    contactSaved: 'تم حفظ روابط التواصل المباشر.',
    passcodeTitle: 'كلمة مرور المدير',
    passcodeDesc: 'تغيير كلمة المرور السرية المستخدمة لفتح هذه اللوحة.',
    passcodeEnvNote:
      'كلمة المرور مُدارة حالياً عبر المتغير ADMIN_PASSCODE في إعدادات الاستضافة (Secrets).',
    currentPwLabel: 'كلمة المرور الحالية',
    newPwLabel: 'كلمة المرور الجديدة',
    confirmPwLabel: 'تأكيد كلمة المرور الجديدة',
    updatePwBtn: 'تحديث كلمة المرور',
    pwUpdated: 'تم تحديث كلمة مرور المدير بنجاح.',
    showPw: 'إظهار',
    hidePw: 'إخفاء',
    statTotal: 'الإجمالي',
    statPending: 'قيد المراجعة',
    statResolved: 'تمت المعالجة',
    searchPlaceholder: 'ابحث في الرسائل أو العناوين أو المرسلين...',
    filterAll: 'الكل',
    filterPending: 'قيد المراجعة',
    filterResolved: 'تمت المعالجة',
    emptyTitle: 'لا توجد ملاحظات بعد',
    emptyBody: 'ستظهر هنا جميع الرسائل والشكاوى المُرسلة من زر «تواصل معنا / إرسال ملاحظة».',
    emptyFiltered: 'لا توجد نتائج تطابق البحث أو الفلتر الحالي.',
    anonymousSender: 'زائر',
    statusPending: 'قيد المراجعة',
    statusResolved: 'تمت المعالجة',
    markResolvedBtn: 'تمت المعالجة',
    reopenBtn: 'إعادة فتح',
    deleteBtn: 'حذف',
    confirmDeleteBtn: 'تأكيد الحذف',
    cancelBtn: 'إلغاء',
    categories: {
      suggestion: 'اقتراح',
      bug: 'مشكلة تقنية',
      question: 'استفسار',
      other: 'أخرى',
    },
    errors: {
      invalid_email: 'يرجى إدخال بريد إلكتروني صحيح أو تركه فارغاً.',
      invalid_whatsapp: 'يرجى إدخال رقم دولي صحيح (7 إلى 15 رقماً) أو تركه فارغاً.',
      invalid_passcode: 'كلمة المرور الحالية غير صحيحة.',
      passcode_short: `يجب أن تكون كلمة المرور الجديدة ${MIN_ADMIN_PASSCODE_LENGTH} أحرف على الأقل.`,
      passcode_mismatch: 'كلمتا المرور الجديدتان غير متطابقتين.',
      load_failed: 'تعذّر تحميل الرسائل.',
      save_failed: 'تعذّر حفظ التغييرات. حاول مرة أخرى.',
    },
  },
  fr: {
    title: 'Panneau Admin',
    subtitle: 'Console locale du propriétaire — sans base externe.',
    storageServer: 'Stockage serveur local',
    storageBrowser: 'Stockage local navigateur',
    tabSettings: 'Paramètres',
    tabMessages: 'Messages & Avis',
    maintenanceStatusPrefix: 'Maintenance :',
    statusOn: 'Active',
    statusOff: 'Arrêt',
    lockNowBtn: 'Verrouiller',
    closeAria: 'Fermer le panneau admin',
    refreshBtn: 'Actualiser',
    announcementTitle: 'Bandeau d’annonce global',
    announcementDesc: 'Affiché en haut de l’application pour tous les visiteurs.',
    announcementPlaceholder: 'Ex. Nouveaux presets laser disponibles !',
    announcementPreview: 'Aperçu',
    saveAnnouncementBtn: 'Publier',
    clearAnnouncementBtn: 'Effacer',
    savingBtn: 'Enregistrement...',
    announcementSaved: 'Annonce mise à jour.',
    announcementCleared: 'Annonce effacée.',
    maintenanceTitle: 'Mode maintenance',
    maintenanceDesc:
      'Ferme temporairement l’accès aux visiteurs. Cliquez sur « Verrouiller » pour tester l’écran de maintenance.',
    maintenanceActiveNote: 'Les visiteurs voient actuellement l’écran de maintenance.',
    maintenanceEnableBtn: 'Activer',
    maintenanceDisableBtn: 'Désactiver',
    maintenanceSavedOn: 'Mode maintenance activé.',
    maintenanceSavedOff: 'Mode maintenance désactivé.',
    contactTitle: 'Liens de contact direct (optionnel)',
    contactDesc: 'Affichés dans la fenêtre de contact (E-mail / WhatsApp).',
    emailLabel: 'E-mail de support',
    emailPlaceholder: 'vous@exemple.com',
    whatsappLabel: 'Numéro WhatsApp (indicatif inclus)',
    whatsappPlaceholder: 'Ex. +216 20 000 000',
    whatsappHint: '7 à 15 chiffres. Laissez vide pour masquer.',
    saveContactBtn: 'Enregistrer',
    contactSaved: 'Coordonnées mises à jour.',
    passcodeTitle: 'Mot de passe Admin',
    passcodeDesc: 'Modifier le mot de passe secret d’accès.',
    passcodeEnvNote: 'Géré via la variable ADMIN_PASSCODE du serveur.',
    currentPwLabel: 'Mot de passe actuel',
    newPwLabel: 'Nouveau mot de passe',
    confirmPwLabel: 'Confirmer',
    updatePwBtn: 'Mettre à jour',
    pwUpdated: 'Mot de passe mis à jour.',
    showPw: 'Afficher',
    hidePw: 'Masquer',
    statTotal: 'Total',
    statPending: 'En attente',
    statResolved: 'Traités',
    searchPlaceholder: 'Rechercher un message...',
    filterAll: 'Tous',
    filterPending: 'En attente',
    filterResolved: 'Traités',
    emptyTitle: 'Aucun message',
    emptyBody: 'Les avis envoyés depuis le bouton Contact apparaîtront ici.',
    emptyFiltered: 'Aucun résultat pour ce filtre.',
    anonymousSender: 'Visiteur',
    statusPending: 'En attente',
    statusResolved: 'Traité',
    markResolvedBtn: 'Marquer traité',
    reopenBtn: 'Rouvrir',
    deleteBtn: 'Supprimer',
    confirmDeleteBtn: 'Confirmer',
    cancelBtn: 'Annuler',
    categories: {
      suggestion: 'Suggestion',
      bug: 'Problème',
      question: 'Question',
      other: 'Autre',
    },
    errors: {
      invalid_email: 'E-mail invalide.',
      invalid_whatsapp: 'Numéro WhatsApp invalide (7–15 chiffres).',
      invalid_passcode: 'Mot de passe actuel incorrect.',
      passcode_short: `Au moins ${MIN_ADMIN_PASSCODE_LENGTH} caractères requis.`,
      passcode_mismatch: 'Les mots de passe ne correspondent pas.',
      load_failed: 'Impossible de charger les messages.',
      save_failed: 'Échec de l’enregistrement.',
    },
  },
  de: {
    title: 'Admin-Dashboard',
    subtitle: 'Lokale Eigentümer-Konsole — ohne externe Datenbank.',
    storageServer: 'Lokaler Server-Speicher',
    storageBrowser: 'Lokaler Browser-Speicher',
    tabSettings: 'Einstellungen',
    tabMessages: 'Nachrichten',
    maintenanceStatusPrefix: 'Wartung:',
    statusOn: 'Aktiv',
    statusOff: 'Aus',
    lockNowBtn: 'Sperren',
    closeAria: 'Admin-Dashboard schließen',
    refreshBtn: 'Aktualisieren',
    announcementTitle: 'Globales Hinweisbanner',
    announcementDesc: 'Wird oben in der App für alle Besucher angezeigt.',
    announcementPlaceholder: 'z. B. Neue Laser-Presets verfügbar!',
    announcementPreview: 'Vorschau',
    saveAnnouncementBtn: 'Veröffentlichen',
    clearAnnouncementBtn: 'Leeren',
    savingBtn: 'Speichere...',
    announcementSaved: 'Ankündigung gespeichert.',
    announcementCleared: 'Ankündigung entfernt.',
    maintenanceTitle: 'Wartungsmodus',
    maintenanceDesc:
      'Sperrt die App vorübergehend für Besucher. Klicke auf „Sperren“, um die Besucheransicht zu prüfen.',
    maintenanceActiveNote: 'Besucher sehen aktuell den Wartungsbildschirm.',
    maintenanceEnableBtn: 'Aktivieren',
    maintenanceDisableBtn: 'Deaktivieren',
    maintenanceSavedOn: 'Wartungsmodus aktiviert.',
    maintenanceSavedOff: 'Wartungsmodus deaktiviert.',
    contactTitle: 'Direktkontakt-Links (optional)',
    contactDesc: 'Wird im Feedback-Dialog als E-Mail-/WhatsApp-Link angezeigt.',
    emailLabel: 'Support-E-Mail',
    emailPlaceholder: 'du@beispiel.de',
    whatsappLabel: 'WhatsApp-Nummer (mit Landesvorwahl)',
    whatsappPlaceholder: 'z. B. +49 170 000000',
    whatsappHint: '7–15 Ziffern. Leer lassen zum Ausblenden.',
    saveContactBtn: 'Speichern',
    contactSaved: 'Kontaktdaten aktualisiert.',
    passcodeTitle: 'Admin-Passwort',
    passcodeDesc: 'Geheimes Passwort für diese Konsole ändern.',
    passcodeEnvNote: 'Wird über die Umgebungsvariable ADMIN_PASSCODE verwaltet.',
    currentPwLabel: 'Aktuelles Passwort',
    newPwLabel: 'Neues Passwort',
    confirmPwLabel: 'Bestätigen',
    updatePwBtn: 'Aktualisieren',
    pwUpdated: 'Passwort aktualisiert.',
    showPw: 'Anzeigen',
    hidePw: 'Verbergen',
    statTotal: 'Gesamt',
    statPending: 'Offen',
    statResolved: 'Erledigt',
    searchPlaceholder: 'Nachrichten durchsuchen...',
    filterAll: 'Alle',
    filterPending: 'Offen',
    filterResolved: 'Erledigt',
    emptyTitle: 'Noch keine Nachrichten',
    emptyBody: 'Nachrichten aus dem Kontakt-Dialog erscheinen hier.',
    emptyFiltered: 'Keine Treffer für den Filter.',
    anonymousSender: 'Besucher',
    statusPending: 'Offen',
    statusResolved: 'Erledigt',
    markResolvedBtn: 'Erledigt',
    reopenBtn: 'Öffnen',
    deleteBtn: 'Löschen',
    confirmDeleteBtn: 'Bestätigen',
    cancelBtn: 'Abbrechen',
    categories: {
      suggestion: 'Vorschlag',
      bug: 'Problem',
      question: 'Frage',
      other: 'Sonstiges',
    },
    errors: {
      invalid_email: 'Ungültige E-Mail-Adresse.',
      invalid_whatsapp: 'Ungültige WhatsApp-Nummer (7–15 Ziffern).',
      invalid_passcode: 'Aktuelles Passwort ist falsch.',
      passcode_short: `Mindestens ${MIN_ADMIN_PASSCODE_LENGTH} Zeichen erforderlich.`,
      passcode_mismatch: 'Passwörter stimmen nicht überein.',
      load_failed: 'Nachrichten konnten nicht geladen werden.',
      save_failed: 'Speichern fehlgeschlagen.',
    },
  },
};

function formatDateTime(iso: string, language: AppLanguage): string {
  try {
    const locale =
      language === 'ar'
        ? 'ar-TN'
        : language === 'fr'
        ? 'fr-FR'
        : language === 'de'
        ? 'de-DE'
        : 'en-US';
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

export const AdminDashboardModal: React.FC<AdminDashboardModalProps> = ({
  open,
  appTheme,
  appSettings,
  passcodeSource,
  storageMode,
  onSettingsUpdated,
  onSessionExpired,
  onLockNow,
  onClose,
}) => {
  const { language } = useI18n();
  const copy = ADMIN_COPY[language] ?? ADMIN_COPY.en;
  const theme = getAppTheme(appTheme);
  const isLight = theme.isLight;
  const isRtl = language === 'ar';

  const [tab, setTab] = useState<AdminTab>('settings');

  // Messages state
  const [messages, setMessages] = useState<FeedbackMessageRecord[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FeedbackFilterMode>('all');
  const [busyMessageId, setBusyMessageId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Settings drafts
  const [announcementDraft, setAnnouncementDraft] = useState(appSettings.announcement);
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);
  const [savingMaintenance, setSavingMaintenance] = useState(false);
  const [emailDraft, setEmailDraft] = useState(appSettings.support_email);
  const [whatsappDraft, setWhatsappDraft] = useState(appSettings.support_whatsapp);
  const [savingContact, setSavingContact] = useState(false);

  // Passcode rotation form
  const [currentPw, setCurrentPw] = useState('');
  const [nextPw, setNextPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [savingPw, setSavingPw] = useState(false);

  // Inline feedback banner
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setAnnouncementDraft(appSettings.announcement);
    setEmailDraft(appSettings.support_email);
    setWhatsappDraft(appSettings.support_whatsapp);
  }, [appSettings.announcement, appSettings.support_email, appSettings.support_whatsapp, open]);

  const loadMessages = useCallback(async () => {
    setLoadingMessages(true);
    setMessagesError(null);
    const res = await fetchAdminFeedbackMessages();
    setLoadingMessages(false);
    if (!res.ok) {
      if (res.error === 'unauthorized') {
        onSessionExpired();
        return;
      }
      setMessagesError(copy.errors.load_failed);
      return;
    }
    setMessages(res.data ?? []);
  }, [copy.errors.load_failed, onSessionExpired]);

  useEffect(() => {
    if (!open) {
      setNotice(null);
      setConfirmDeleteId(null);
      setCurrentPw('');
      setNextPw('');
      setConfirmPw('');
      return;
    }
    void loadMessages();
  }, [open, loadMessages]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const metrics = useMemo(() => computeFeedbackMetrics(messages), [messages]);
  const filteredMessages = useMemo(
    () => filterFeedbackMessages(messages, searchQuery, filterMode),
    [messages, searchQuery, filterMode]
  );

  if (!open) return null;

  const borderLine = isLight ? 'border-slate-200' : 'border-white/10';
  const muted = isLight ? 'text-slate-600' : 'text-slate-400';
  const surfacePanel = isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#070b12] border-white/10';
  const inputClass = isLight
    ? 'bg-white border-slate-300 text-slate-950 placeholder:text-slate-400 focus:border-slate-900'
    : 'bg-[#050810] border-white/15 text-white placeholder:text-slate-500 focus:border-cyan-400';

  const handleSaveAnnouncement = async (value: string, isClear = false) => {
    setSavingAnnouncement(true);
    setNotice(null);
    try {
      const res = await saveAdminAppSettings({ announcement: value });
      if (!res.ok || !res.data) {
        if (res.error === 'unauthorized') {
          onSessionExpired();
          return;
        }
        setNotice({ kind: 'error', text: copy.errors.save_failed });
        return;
      }
      setAnnouncementDraft(res.data.announcement);
      onSettingsUpdated(res.data);
      setNotice({
        kind: 'success',
        text: isClear ? copy.announcementCleared : copy.announcementSaved,
      });
    } finally {
      setSavingAnnouncement(false);
    }
  };

  const handleToggleMaintenance = async () => {
    setSavingMaintenance(true);
    setNotice(null);
    const nextVal = !appSettings.maintenance_mode;
    try {
      const res = await saveAdminAppSettings({ maintenance_mode: nextVal });
      if (!res.ok || !res.data) {
        if (res.error === 'unauthorized') {
          onSessionExpired();
          return;
        }
        setNotice({ kind: 'error', text: copy.errors.save_failed });
        return;
      }
      onSettingsUpdated(res.data);
      setNotice({
        kind: 'success',
        text: res.data.maintenance_mode ? copy.maintenanceSavedOn : copy.maintenanceSavedOff,
      });
    } finally {
      setSavingMaintenance(false);
    }
  };

  const handleSaveContact = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSavingContact(true);
    setNotice(null);
    try {
      const res = await saveAdminAppSettings({
        support_email: emailDraft,
        support_whatsapp: whatsappDraft,
      });
      if (!res.ok || !res.data) {
        if (res.error === 'unauthorized') {
          onSessionExpired();
          return;
        }
        if (res.error === 'invalid_support_email') {
          setNotice({ kind: 'error', text: copy.errors.invalid_email });
        } else if (res.error === 'invalid_support_whatsapp') {
          setNotice({ kind: 'error', text: copy.errors.invalid_whatsapp });
        } else {
          setNotice({ kind: 'error', text: copy.errors.save_failed });
        }
        return;
      }
      onSettingsUpdated(res.data);
      setEmailDraft(res.data.support_email);
      setWhatsappDraft(res.data.support_whatsapp);
      setNotice({ kind: 'success', text: copy.contactSaved });
    } finally {
      setSavingContact(false);
    }
  };

  const handleChangePasscode = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setNotice(null);
    const check = validateAdminPasscodeInput(nextPw);
    if (!check.valid) {
      setNotice({ kind: 'error', text: copy.errors.passcode_short });
      return;
    }
    if (nextPw !== confirmPw) {
      setNotice({ kind: 'error', text: copy.errors.passcode_mismatch });
      return;
    }
    setSavingPw(true);
    try {
      const res = await changeAdminPasscode(currentPw, nextPw);
      if (!res.ok) {
        if (res.error === 'unauthorized') {
          onSessionExpired();
          return;
        }
        if (res.error === 'invalid_passcode') {
          setNotice({ kind: 'error', text: copy.errors.invalid_passcode });
        } else {
          setNotice({ kind: 'error', text: copy.errors.save_failed });
        }
        return;
      }
      setCurrentPw('');
      setNextPw('');
      setConfirmPw('');
      setNotice({ kind: 'success', text: copy.pwUpdated });
    } finally {
      setSavingPw(false);
    }
  };

  const handleToggleMessageStatus = async (item: FeedbackMessageRecord) => {
    setBusyMessageId(item.id);
    const nextStatus = item.status === 'resolved' ? 'pending' : 'resolved';
    try {
      const res = await updateAdminFeedbackStatus(item.id, nextStatus);
      if (!res.ok || !res.data) {
        if (res.error === 'unauthorized') {
          onSessionExpired();
          return;
        }
        setNotice({ kind: 'error', text: copy.errors.save_failed });
        return;
      }
      setMessages((prev) => prev.map((m) => (m.id === item.id ? res.data! : m)));
    } finally {
      setBusyMessageId(null);
    }
  };

  const handleDeleteMessage = async (id: string) => {
    setBusyMessageId(id);
    try {
      const res = await deleteAdminFeedbackMessage(id);
      if (!res.ok) {
        if (res.error === 'unauthorized') {
          onSessionExpired();
          return;
        }
        setNotice({ kind: 'error', text: copy.errors.save_failed });
        return;
      }
      setMessages((prev) => prev.filter((m) => m.id !== id));
      setConfirmDeleteId(null);
    } finally {
      setBusyMessageId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-dashboard-title"
      data-testid="admin-dashboard-modal"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-black/78 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full max-w-5xl h-[92dvh] max-h-[820px] rounded-2xl border overflow-hidden flex flex-col md:flex-row shadow-2xl ${
          isLight
            ? 'bg-white border-slate-200 text-slate-950'
            : 'bg-[#0b101a] border-white/14 text-slate-100'
        }`}
      >
        {/* Left / Start Sidebar */}
        <aside
          className={`w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-e flex flex-col justify-between ${borderLine} ${
            isLight ? 'bg-slate-50/90' : 'bg-[#070b12]'
          }`}
        >
          <div className="p-4 sm:p-5 space-y-5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: `${theme.accentHex}20`,
                    color: theme.accentHex,
                  }}
                >
                  <ShieldCheck className="w-4.5 h-4.5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="admin-dashboard-title"
                    className="font-display text-base font-bold leading-tight truncate"
                  >
                    {copy.title}
                  </h2>
                  <p className={`text-[11px] truncate ${muted}`}>
                    {storageMode === 'server' ? copy.storageServer : copy.storageBrowser}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={copy.closeAria}
                className={`md:hidden w-8 h-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer ${
                  isLight ? 'text-slate-600 hover:bg-slate-200' : 'text-slate-400 hover:bg-white/10'
                }`}
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <nav aria-label="Admin Sections" className="grid grid-cols-2 md:grid-cols-1 gap-1.5">
              <button
                type="button"
                data-testid="admin-tab-settings"
                aria-current={tab === 'settings' ? 'page' : undefined}
                onClick={() => {
                  setTab('settings');
                  setNotice(null);
                }}
                className={`h-10 px-3 rounded-lg text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap ${
                  tab === 'settings'
                    ? 'shadow-sm'
                    : isLight
                    ? 'text-slate-700 hover:bg-slate-200/70'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
                style={
                  tab === 'settings'
                    ? { backgroundColor: theme.accentHex, color: theme.accentFgHex }
                    : undefined
                }
              >
                <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{copy.tabSettings}</span>
              </button>

              <button
                type="button"
                data-testid="admin-tab-messages"
                aria-current={tab === 'messages' ? 'page' : undefined}
                onClick={() => {
                  setTab('messages');
                  setNotice(null);
                }}
                className={`h-10 px-3 rounded-lg text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                  tab === 'messages'
                    ? 'shadow-sm'
                    : isLight
                    ? 'text-slate-700 hover:bg-slate-200/70'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
                style={
                  tab === 'messages'
                    ? { backgroundColor: theme.accentHex, color: theme.accentFgHex }
                    : undefined
                }
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{copy.tabMessages}</span>
                </span>
                <span dir="ltr" className="font-mono-tabular text-[11px] font-bold opacity-85">
                  {metrics.pending > 0 ? metrics.pending : metrics.total}
                </span>
              </button>
            </nav>
          </div>

          <div
            className={`hidden md:flex flex-col gap-3 p-4 sm:p-5 border-t ${borderLine}`}
          >
            <div className="flex items-center justify-between text-xs">
              <span className={muted}>{copy.maintenanceStatusPrefix}</span>
              <span
                className={`font-semibold ${
                  appSettings.maintenance_mode
                    ? isLight
                      ? 'text-amber-700'
                      : 'text-amber-300'
                    : isLight
                    ? 'text-emerald-700'
                    : 'text-emerald-300'
                }`}
              >
                {appSettings.maintenance_mode ? copy.statusOn : copy.statusOff}
              </span>
            </div>

            <button
              type="button"
              data-testid="admin-lock-now-btn"
              onClick={onLockNow}
              className={`w-full h-9 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap ${
                isLight
                  ? 'border-slate-300 text-slate-700 hover:bg-slate-200/80'
                  : 'border-white/15 text-slate-200 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{copy.lockNowBtn}</span>
            </button>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <header
            className={`h-14 px-5 border-b flex items-center justify-between gap-3 shrink-0 ${borderLine}`}
          >
            <div className="min-w-0">
              <h3 className="font-display text-sm sm:text-base font-bold truncate">
                {tab === 'settings' ? copy.tabSettings : copy.tabMessages}
              </h3>
              <p className={`text-[11px] truncate hidden sm:block ${muted}`}>{copy.subtitle}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {tab === 'messages' && (
                <button
                  type="button"
                  onClick={() => void loadMessages()}
                  disabled={loadingMessages}
                  className={`h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60 ${
                    isLight
                      ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                      : 'border-white/15 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${loadingMessages ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span className="hidden sm:inline">{copy.refreshBtn}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onLockNow}
                className={`md:hidden h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  isLight
                    ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'border-white/15 text-slate-200 hover:bg-white/10'
                }`}
              >
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{copy.lockNowBtn}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label={copy.closeAria}
                className={`hidden md:flex w-8 h-8 rounded-lg items-center justify-center cursor-pointer transition-colors ${
                  isLight
                    ? 'text-slate-500 hover:text-slate-950 hover:bg-slate-100'
                    : 'text-slate-400 hover:text-white hover:bg-white/10'
                }`}
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          <div className="flex-1 overflow-y-auto console-scroll p-5 space-y-6">
            {notice && (
              <div
                role={notice.kind === 'error' ? 'alert' : 'status'}
                data-testid="admin-notice-banner"
                className={`rounded-lg border px-3.5 py-2.5 text-xs flex items-center gap-2 ${
                  notice.kind === 'error'
                    ? isLight
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : 'bg-rose-500/12 border-rose-400/35 text-rose-200'
                    : isLight
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200'
                }`}
              >
                {notice.kind === 'error' ? (
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>{notice.text}</span>
              </div>
            )}

            {tab === 'settings' ? (
              <div className="space-y-6">
                {/* 1. Global Announcement */}
                <section className={`rounded-xl border p-5 space-y-4 ${surfacePanel}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <Megaphone
                        className="w-5 h-5 shrink-0 mt-0.5"
                        style={{ color: theme.accentHex }}
                        aria-hidden="true"
                      />
                      <div>
                        <h4 className="font-display text-sm sm:text-base font-bold">
                          {copy.announcementTitle}
                        </h4>
                        <p className={`text-xs mt-0.5 leading-relaxed ${muted}`}>
                          {copy.announcementDesc}
                        </p>
                      </div>
                    </div>
                    <span dir="ltr" className={`font-mono-tabular text-xs shrink-0 ${muted}`}>
                      {announcementDraft.length}/{MAX_ANNOUNCEMENT_LENGTH}
                    </span>
                  </div>

                  <textarea
                    id="admin-announcement-input"
                    data-testid="admin-announcement-input"
                    rows={3}
                    maxLength={MAX_ANNOUNCEMENT_LENGTH}
                    value={announcementDraft}
                    onChange={(e) => setAnnouncementDraft(e.target.value)}
                    placeholder={copy.announcementPlaceholder}
                    className={`w-full p-3 rounded-lg border text-sm leading-relaxed outline-none resize-y ${inputClass}`}
                  />

                  {announcementDraft.trim().length > 0 && (
                    <div
                      className={`px-3.5 py-2 rounded-lg border text-xs flex items-center gap-2 ${
                        isLight
                          ? 'bg-amber-50 border-amber-300/80 text-amber-950'
                          : 'bg-[#121622] border-amber-400/35 text-amber-50'
                      }`}
                    >
                      <span className="font-semibold text-amber-400 shrink-0">
                        {copy.announcementPreview}:
                      </span>
                      <span className="truncate">{announcementDraft.trim()}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid="admin-save-announcement-btn"
                      disabled={savingAnnouncement}
                      onClick={() => void handleSaveAnnouncement(announcementDraft, false)}
                      className="h-9 px-4 rounded-lg text-xs font-display font-bold flex items-center gap-2 cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
                      style={{ backgroundColor: theme.accentHex, color: theme.accentFgHex }}
                    >
                      {savingAnnouncement ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {savingAnnouncement ? copy.savingBtn : copy.saveAnnouncementBtn}
                      </span>
                    </button>

                    {(announcementDraft.trim().length > 0 ||
                      appSettings.announcement.trim().length > 0) && (
                      <button
                        type="button"
                        data-testid="admin-clear-announcement-btn"
                        disabled={savingAnnouncement}
                        onClick={() => void handleSaveAnnouncement('', true)}
                        className={`h-9 px-3.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors disabled:opacity-60 ${
                          isLight
                            ? 'border-slate-300 text-slate-700 hover:bg-slate-200/70'
                            : 'border-white/15 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {copy.clearAnnouncementBtn}
                      </button>
                    )}
                  </div>
                </section>

                {/* 2. Maintenance Mode */}
                <section className={`rounded-xl border p-5 space-y-4 ${surfacePanel}`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <Wrench
                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                          appSettings.maintenance_mode
                            ? 'text-amber-400'
                            : isLight
                            ? 'text-slate-500'
                            : 'text-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h4 className="font-display text-sm sm:text-base font-bold">
                            {copy.maintenanceTitle}
                          </h4>
                          <span aria-hidden="true" className={muted}>
                            ·
                          </span>
                          <span
                            data-testid="admin-maintenance-status"
                            className={`text-xs font-semibold ${
                              appSettings.maintenance_mode
                                ? isLight
                                  ? 'text-amber-700'
                                  : 'text-amber-300'
                                : isLight
                                ? 'text-emerald-700'
                                : 'text-emerald-300'
                            }`}
                          >
                            {appSettings.maintenance_mode ? copy.statusOn : copy.statusOff}
                          </span>
                        </div>
                        <p className={`text-xs leading-relaxed max-w-xl ${muted}`}>
                          {copy.maintenanceDesc}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid="admin-toggle-maintenance-btn"
                      disabled={savingMaintenance}
                      onClick={() => void handleToggleMaintenance()}
                      className={`h-10 px-4 rounded-lg text-xs font-display font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 ${
                        appSettings.maintenance_mode
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                      }`}
                    >
                      {savingMaintenance && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>
                        {appSettings.maintenance_mode
                          ? copy.maintenanceDisableBtn
                          : copy.maintenanceEnableBtn}
                      </span>
                    </button>
                  </div>

                  {appSettings.maintenance_mode && (
                    <p
                      className={`text-xs pt-3 border-t ${borderLine} ${
                        isLight ? 'text-amber-800' : 'text-amber-200'
                      }`}
                    >
                      {copy.maintenanceActiveNote}
                    </p>
                  )}
                </section>

                {/* 3. Direct Contact Links (Optional Email / WhatsApp) */}
                <form
                  onSubmit={handleSaveContact}
                  className={`rounded-xl border p-5 space-y-4 ${surfacePanel}`}
                >
                  <div>
                    <h4 className="font-display text-sm sm:text-base font-bold">
                      {copy.contactTitle}
                    </h4>
                    <p className={`text-xs mt-0.5 ${muted}`}>{copy.contactDesc}</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                      <label htmlFor="admin-support-email" className="block text-xs font-medium">
                        {copy.emailLabel}
                      </label>
                      <input
                        id="admin-support-email"
                        type="email"
                        dir="ltr"
                        value={emailDraft}
                        onChange={(e) => setEmailDraft(e.target.value)}
                        placeholder={copy.emailPlaceholder}
                        className={`w-full h-10 px-3 rounded-lg border text-sm outline-none ${inputClass}`}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="admin-support-wa" className="block text-xs font-medium">
                        {copy.whatsappLabel}
                      </label>
                      <input
                        id="admin-support-wa"
                        type="tel"
                        dir="ltr"
                        value={whatsappDraft}
                        onChange={(e) => setWhatsappDraft(e.target.value)}
                        placeholder={copy.whatsappPlaceholder}
                        className={`w-full h-10 px-3 rounded-lg border text-sm outline-none ${inputClass}`}
                      />
                      <p className={`text-[11px] ${muted}`}>{copy.whatsappHint}</p>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingContact}
                    className={`h-9 px-4 rounded-lg border text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-60 ${
                      isLight
                        ? 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                        : 'border-white/15 bg-white/5 text-white hover:bg-white/10'
                    }`}
                  >
                    {savingContact ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{savingContact ? copy.savingBtn : copy.saveContactBtn}</span>
                  </button>
                </form>

                {/* 4. Owner Password Rotation */}
                <section className={`rounded-xl border p-5 space-y-4 ${surfacePanel}`}>
                  <div className="flex items-start gap-3">
                    <KeyRound
                      className="w-5 h-5 shrink-0 mt-0.5"
                      style={{ color: theme.accentHex }}
                      aria-hidden="true"
                    />
                    <div>
                      <h4 className="font-display text-sm sm:text-base font-bold">
                        {copy.passcodeTitle}
                      </h4>
                      <p className={`text-xs mt-0.5 leading-relaxed ${muted}`}>
                        {passcodeSource === 'env' ? copy.passcodeEnvNote : copy.passcodeDesc}
                      </p>
                    </div>
                  </div>

                  {passcodeSource !== 'env' && (
                    <form onSubmit={handleChangePasscode} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <label htmlFor="admin-cur-pw" className="block text-xs font-medium">
                            {copy.currentPwLabel}
                          </label>
                          <input
                            id="admin-cur-pw"
                            type={showPw ? 'text' : 'password'}
                            dir="ltr"
                            autoComplete="current-password"
                            value={currentPw}
                            onChange={(e) => setCurrentPw(e.target.value)}
                            className={`w-full h-9 px-3 rounded-lg border text-sm outline-none ${inputClass}`}
                          />
                        </div>
                        <div className="space-y-1">
                          <label htmlFor="admin-new-pw" className="block text-xs font-medium">
                            {copy.newPwLabel}
                          </label>
                          <input
                            id="admin-new-pw"
                            type={showPw ? 'text' : 'password'}
                            dir="ltr"
                            autoComplete="new-password"
                            value={nextPw}
                            onChange={(e) => setNextPw(e.target.value)}
                            className={`w-full h-9 px-3 rounded-lg border text-sm outline-none ${inputClass}`}
                          />
                        </div>
                        <div className="space-y-1">
                          <label htmlFor="admin-confirm-pw" className="block text-xs font-medium">
                            {copy.confirmPwLabel}
                          </label>
                          <input
                            id="admin-confirm-pw"
                            type={showPw ? 'text' : 'password'}
                            dir="ltr"
                            autoComplete="new-password"
                            value={confirmPw}
                            onChange={(e) => setConfirmPw(e.target.value)}
                            className={`w-full h-9 px-3 rounded-lg border text-sm outline-none ${inputClass}`}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          disabled={savingPw || !currentPw || !nextPw}
                          className={`h-9 px-4 rounded-lg border text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-50 ${
                            isLight
                              ? 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                              : 'border-white/15 bg-white/5 text-white hover:bg-white/10'
                          }`}
                        >
                          {savingPw && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>{copy.updatePwBtn}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowPw((v) => !v)}
                          className={`h-9 px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer ${muted} hover:text-current`}
                        >
                          {showPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          <span>{showPw ? copy.hidePw : copy.showPw}</span>
                        </button>
                      </div>
                    </form>
                  )}
                </section>
              </div>
            ) : (
              <div className="space-y-5">
                {/* 3-Column Tabular Metrics Strip */}
                <div
                  className={`grid grid-cols-3 divide-x ${
                    isRtl ? 'divide-x-reverse' : ''
                  } rounded-xl border ${borderLine} ${surfacePanel}`}
                >
                  <div className="p-4">
                    <div
                      dir="ltr"
                      className={`font-mono-tabular text-2xl font-bold ${
                        isRtl ? 'text-right' : 'text-left'
                      }`}
                    >
                      {metrics.total}
                    </div>
                    <div className={`text-xs mt-0.5 ${muted}`}>{copy.statTotal}</div>
                  </div>
                  <div className="p-4">
                    <div
                      dir="ltr"
                      className={`font-mono-tabular text-2xl font-bold text-amber-400 ${
                        isRtl ? 'text-right' : 'text-left'
                      }`}
                    >
                      {metrics.pending}
                    </div>
                    <div className={`text-xs mt-0.5 ${muted}`}>{copy.statPending}</div>
                  </div>
                  <div className="p-4">
                    <div
                      dir="ltr"
                      className={`font-mono-tabular text-2xl font-bold text-emerald-400 ${
                        isRtl ? 'text-right' : 'text-left'
                      }`}
                    >
                      {metrics.resolved}
                    </div>
                    <div className={`text-xs mt-0.5 ${muted}`}>{copy.statResolved}</div>
                  </div>
                </div>

                {/* Search & Segmented Status Filter */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="relative flex-1 min-w-0">
                    <Search
                      className={`w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none ${muted}`}
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={copy.searchPlaceholder}
                      className={`w-full h-9 ps-9 pe-3 rounded-lg border text-xs sm:text-sm outline-none ${inputClass}`}
                    />
                  </div>
                  <div
                    role="group"
                    aria-label="Filter messages"
                    className={`flex items-center p-0.5 rounded-lg border shrink-0 ${borderLine} ${
                      isLight ? 'bg-slate-100' : 'bg-[#070b12]'
                    }`}
                  >
                    {(['all', 'pending', 'resolved'] as FeedbackFilterMode[]).map((mode) => {
                      const active = filterMode === mode;
                      const label =
                        mode === 'all'
                          ? copy.filterAll
                          : mode === 'pending'
                          ? copy.filterPending
                          : copy.filterResolved;
                      return (
                        <button
                          key={mode}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setFilterMode(mode)}
                          className={`h-8 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {messagesError && (
                  <div
                    role="alert"
                    className={`rounded-lg border px-3.5 py-2.5 text-xs flex items-center gap-2 ${
                      isLight
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-rose-500/12 border-rose-400/35 text-rose-200'
                    }`}
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{messagesError}</span>
                  </div>
                )}

                {loadingMessages ? (
                  <div className="py-14 flex items-center justify-center gap-2 text-xs text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin" style={{ color: theme.accentHex }} />
                    <span>{copy.refreshBtn}...</span>
                  </div>
                ) : messages.length === 0 ? (
                  <div className={`rounded-xl border p-10 text-center space-y-2 ${surfacePanel}`}>
                    <Inbox className={`w-8 h-8 mx-auto opacity-55 ${muted}`} aria-hidden="true" />
                    <h4 className="font-display text-sm font-bold">{copy.emptyTitle}</h4>
                    <p className={`text-xs max-w-sm mx-auto leading-relaxed ${muted}`}>
                      {copy.emptyBody}
                    </p>
                  </div>
                ) : filteredMessages.length === 0 ? (
                  <div className={`rounded-xl border p-8 text-center text-xs ${surfacePanel} ${muted}`}>
                    {copy.emptyFiltered}
                  </div>
                ) : (
                  <div className={`rounded-xl border divide-y ${borderLine} ${surfacePanel}`}>
                    {filteredMessages.map((item) => {
                      const isBusy = busyMessageId === item.id;
                      const isConfirming = confirmDeleteId === item.id;
                      return (
                        <article
                          key={item.id}
                          data-testid={`admin-message-row-${item.id}`}
                          className="p-4 sm:p-5 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-semibold">
                                  {item.sender || copy.anonymousSender}
                                </span>
                                <span aria-hidden="true" className={muted}>
                                  ·
                                </span>
                                <span className={muted}>{copy.categories[item.category]}</span>
                                <span aria-hidden="true" className={muted}>
                                  ·
                                </span>
                                <span className={`font-mono-tabular ${muted}`}>
                                  {formatDateTime(item.created_at, language)}
                                </span>
                              </div>
                              {item.subject && (
                                <h5 className="font-display text-sm font-bold pt-0.5">
                                  {item.subject}
                                </h5>
                              )}
                            </div>

                            <span
                              className={`text-xs font-semibold whitespace-nowrap ${
                                item.status === 'resolved'
                                  ? isLight
                                    ? 'text-emerald-700'
                                    : 'text-emerald-300'
                                  : isLight
                                  ? 'text-amber-700'
                                  : 'text-amber-300'
                              }`}
                            >
                              {item.status === 'resolved' ? copy.statusResolved : copy.statusPending}
                            </span>
                          </div>

                          <p
                            className={`text-sm leading-relaxed whitespace-pre-wrap break-words ${
                              isLight ? 'text-slate-700' : 'text-slate-200'
                            }`}
                          >
                            {item.message}
                          </p>

                          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleToggleMessageStatus(item)}
                              className={`h-8 px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                                item.status === 'resolved'
                                  ? isLight
                                    ? 'border-slate-300 text-slate-700 hover:bg-slate-200/70'
                                    : 'border-white/15 text-slate-300 hover:bg-white/10'
                                  : isLight
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                  : 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/20'
                              }`}
                            >
                              {item.status === 'resolved' ? (
                                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              <span>
                                {item.status === 'resolved'
                                  ? copy.reopenBtn
                                  : copy.markResolvedBtn}
                              </span>
                            </button>

                            {isConfirming ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleDeleteMessage(item.id)}
                                  className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  {copy.confirmDeleteBtn}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className={`h-8 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                                    isLight
                                      ? 'border-slate-300 text-slate-600'
                                      : 'border-white/15 text-slate-300'
                                  }`}
                                >
                                  {copy.cancelBtn}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteId(item.id)}
                                className={`h-8 px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                                  isLight
                                    ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                                    : 'border-rose-400/30 text-rose-300 hover:bg-rose-500/12'
                                }`}
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{copy.deleteBtn}</span>
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
