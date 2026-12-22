import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { shouldShowLandingMusic } from './audio/backgroundMusic';
import { MaintenanceScreen } from './components/AccessGateScreens';
import {
  AdminPasscodeModal,
  SecretAdminLockButton,
} from './components/AdminPasscodeModal';
import { AuthLandingPage } from './components/AuthLandingPage';
import { BackgroundMusicPlayer } from './components/BackgroundMusicPlayer';
import { ChunkLoadBoundary } from './components/ChunkLoadBoundary';
import {
  DEFAULT_APP_SETTINGS,
  recordLogoTap,
  resolveStudioGate,
  type AppSettingsRecord,
  type LogoTapState,
} from './lib/adminConfig';
import {
  fetchPublicAppSettings,
  lockAdminSession,
  type AdminPasscodeSource,
  type AdminStorageMode,
} from './lib/studioAdminStore';
import {
  applyAppThemeToDocument,
  getAppTheme,
  loadStoredAppTheme,
  normalizeAppTheme,
  saveStoredAppTheme,
  type AppThemeId,
} from './theme/appTheme';
import { loadAppAudioSettings } from './audio/appAudioSettings';
import { playBuilderWelcomeVoice } from './audio/welcomeAudio';
import type { AppMode, BlockType } from './types/stage';
import { exitLiveScreenMode } from './utils/liveScreenMode';
import { lazyWithRetry } from './utils/lazyWithRetry';

const LazyStudioWorkspaceApp = lazyWithRetry(
  () => import('./StudioWorkspaceApp'),
  'studio-workspace'
);
const LazySupportComplaintModal = lazyWithRetry(
  () =>
    import('./components/SupportComplaintModal').then((m) => ({
      default: m.SupportComplaintModal,
    })),
  'support-modal'
);
const LazyAdminDashboardModal = lazyWithRetry(
  () =>
    import('./components/AdminDashboardModal').then((m) => ({
      default: m.AdminDashboardModal,
    })),
  'admin-modal'
);

function StudioLoadingFallback({ appTheme }: { appTheme: AppThemeId }) {
  const theme = getAppTheme(appTheme);
  return (
    <div
      className={`min-h-screen w-full flex flex-col items-center justify-center gap-3 ${
        theme.isLight ? 'bg-slate-50 text-slate-900' : 'bg-[#05080f] text-white'
      }`}
    >
      <div
        className="w-9 h-9 rounded-full border-2 border-t-transparent animate-spin"
        style={{
          borderColor: `${theme.accentHex} transparent ${theme.accentHex} ${theme.accentHex}`,
        }}
      />
      <span className="font-display text-xs tracking-widest uppercase opacity-75">
        CDBPRO Studio
      </span>
    </div>
  );
}

export default function App() {
  const [appTheme, setAppTheme] = useState<AppThemeId>(() => loadStoredAppTheme());
  const [inStudio, setInStudio] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  });
  const [launchMode, setLaunchMode] = useState<AppMode>('builder');
  const [launchSelectedBlockType, setLaunchSelectedBlockType] = useState<BlockType | undefined>(
    undefined
  );
  const [appSettings, setAppSettings] = useState<AppSettingsRecord>(DEFAULT_APP_SETTINGS);

  // Admin unlock state lives strictly in React memory (never localStorage/sessionStorage)
  const [isAdminUnlocked, setIsAdminUnlocked] = useState<boolean>(false);
  const [adminPasscodeSource, setAdminPasscodeSource] =
    useState<AdminPasscodeSource>('unconfigured');
  const [adminStorageMode, setAdminStorageMode] = useState<AdminStorageMode>('server');
  const [passcodeModalOpen, setPasscodeModalOpen] = useState<boolean>(false);
  const [adminDashboardOpen, setAdminDashboardOpen] = useState<boolean>(false);
  const [supportModalOpen, setSupportModalOpen] = useState<boolean>(false);

  const logoTapRef = useRef<LogoTapState>({ timestamps: [] });

  useEffect(() => {
    applyAppThemeToDocument(appTheme);
    saveStoredAppTheme(appTheme);
  }, [appTheme]);

  const refreshAppSettings = useCallback(async () => {
    const next = await fetchPublicAppSettings();
    setAppSettings(next);
  }, []);

  useEffect(() => {
    void refreshAppSettings();
  }, [refreshAppSettings]);

  const preloadStudioWorkspace = useCallback(() => {
    void LazyStudioWorkspaceApp.preload();
  }, []);

  const handleChangeAppTheme = useCallback((next: AppThemeId) => {
    setAppTheme(normalizeAppTheme(next));
  }, []);

  const handleLaunchStudio = useCallback(
    (nextMode: AppMode = 'builder', initialPiece?: BlockType) => {
      setLaunchMode(nextMode);
      setLaunchSelectedBlockType(initialPiece);
      setInStudio(true);
      if (nextMode === 'builder' && loadAppAudioSettings().startupSoundEnabled) {
        playBuilderWelcomeVoice({ force: true, withChime: true });
      }
    },
    []
  );

  const handleReturnToLanding = useCallback(() => {
    exitLiveScreenMode();
    setInStudio(false);
  }, []);

  const handleTriggerSecretAdmin = useCallback(() => {
    if (isAdminUnlocked) {
      setAdminDashboardOpen(true);
    } else {
      setPasscodeModalOpen(true);
    }
  }, [isAdminUnlocked]);

  const handleLogoTap = useCallback(() => {
    const result = recordLogoTap(logoTapRef.current, Date.now());
    logoTapRef.current = result.nextState;
    if (result.triggered) {
      handleTriggerSecretAdmin();
    }
  }, [handleTriggerSecretAdmin]);

  const handleAdminUnlocked = useCallback(
    (meta: { source: AdminPasscodeSource; storageMode: AdminStorageMode }) => {
      setAdminPasscodeSource(meta.source);
      setAdminStorageMode(meta.storageMode);
      setIsAdminUnlocked(true);
      setPasscodeModalOpen(false);
      setAdminDashboardOpen(true);
    },
    []
  );

  const handleLockAdminNow = useCallback(() => {
    setIsAdminUnlocked(false);
    setAdminDashboardOpen(false);
    void lockAdminSession();
  }, []);

  const handleAdminSessionExpired = useCallback(() => {
    setIsAdminUnlocked(false);
    setAdminDashboardOpen(false);
    setPasscodeModalOpen(true);
  }, []);

  const gate = resolveStudioGate({
    inStudio,
    maintenanceMode: appSettings.maintenance_mode,
    isAdminUnlocked,
  });

  const content =
    gate === 'maintenance' ? (
      <MaintenanceScreen
        appTheme={appTheme}
        announcement={appSettings.announcement}
        onRefreshStatus={refreshAppSettings}
        onLogoTap={handleLogoTap}
      />
    ) : gate === 'landing' ? (
      <AuthLandingPage
        appTheme={appTheme}
        announcement={appSettings.announcement}
        supportEmail={appSettings.support_email}
        onChangeAppTheme={handleChangeAppTheme}
        onLaunchStudio={handleLaunchStudio}
        onPreloadStudio={preloadStudioWorkspace}
        onOpenFeedback={() => setSupportModalOpen(true)}
        onLogoTap={handleLogoTap}
      />
    ) : (
      <ChunkLoadBoundary
        appTheme={appTheme}
        title="CDBPRO Studio"
        onBack={handleReturnToLanding}
        backLabel="Back to Home"
      >
        <Suspense fallback={<StudioLoadingFallback appTheme={appTheme} />}>
          <LazyStudioWorkspaceApp
            initialMode={launchMode}
            initialSelectedBlockType={launchSelectedBlockType}
            announcement={appSettings.announcement}
            supportEmail={appSettings.support_email}
            isAdminUnlocked={isAdminUnlocked}
            onOpenAdmin={() => setAdminDashboardOpen(true)}
            onOpenSupport={() => setSupportModalOpen(true)}
            onLogoTap={handleLogoTap}
            onReturnToLanding={handleReturnToLanding}
            appTheme={appTheme}
            onChangeAppTheme={handleChangeAppTheme}
          />
        </Suspense>
      </ChunkLoadBoundary>
    );

  return (
    <>
      {content}
      <BackgroundMusicPlayer
        appTheme={appTheme}
        active={shouldShowLandingMusic({
          inStudio: gate === 'studio',
          maintenanceBlocked: gate === 'maintenance',
        })}
      />
      {gate !== 'studio' && (
        <SecretAdminLockButton
          unlocked={isAdminUnlocked}
          appTheme={appTheme}
          onClick={handleTriggerSecretAdmin}
        />
      )}
      {supportModalOpen && (
        <ChunkLoadBoundary
          appTheme={appTheme}
          title="Support"
          quietModalFallback
          onBack={() => setSupportModalOpen(false)}
          backLabel="Close"
        >
          <Suspense fallback={null}>
            <LazySupportComplaintModal
              open={supportModalOpen}
              onClose={() => setSupportModalOpen(false)}
              appTheme={appTheme}
              supportEmail={appSettings.support_email}
              supportWhatsApp={appSettings.support_whatsapp}
            />
          </Suspense>
        </ChunkLoadBoundary>
      )}
      {passcodeModalOpen && (
        <AdminPasscodeModal
          open={passcodeModalOpen}
          appTheme={appTheme}
          onClose={() => setPasscodeModalOpen(false)}
          onUnlocked={handleAdminUnlocked}
        />
      )}
      {isAdminUnlocked && adminDashboardOpen && (
        <ChunkLoadBoundary
          appTheme={appTheme}
          title="Admin Dashboard"
          quietModalFallback
          onBack={() => setAdminDashboardOpen(false)}
          backLabel="Close"
        >
          <Suspense fallback={null}>
            <LazyAdminDashboardModal
              open={adminDashboardOpen}
              appTheme={appTheme}
              appSettings={appSettings}
              passcodeSource={adminPasscodeSource}
              storageMode={adminStorageMode}
              onSettingsUpdated={setAppSettings}
              onSessionExpired={handleAdminSessionExpired}
              onLockNow={handleLockAdminNow}
              onClose={() => setAdminDashboardOpen(false)}
            />
          </Suspense>
        </ChunkLoadBoundary>
      )}
    </>
  );
}
