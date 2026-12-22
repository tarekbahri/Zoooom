import React, { Suspense, useEffect, useRef, useState } from 'react';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import { ChunkLoadBoundary } from './ChunkLoadBoundary';
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  Compass,
  Download,
  Maximize2,
  MessageSquarePlus,
  Share,
  ShieldCheck,
  X,
} from 'lucide-react';
import promoHardwareImg from '../assets/images/promo_hardware_dj_rig_1796579951259.jpg';
import promoLedWallsImg from '../assets/images/promo_led_video_walls_1796581198218.jpg';
import promoTimecodeImg from '../assets/images/promo_timecode_previs_1796579951656.jpg';
import promoSunsetLagoonImg from '../assets/images/promo_sunset_lagoon_1796432520181.jpg';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useI18n } from '../i18n/I18nContext';
import { SUPPORTED_LANGUAGES } from '../i18n/translations';
import { APP_THEMES, getAppTheme, type AppThemeId } from '../theme/appTheme';
import type { AppMode, BlockType } from '../types/stage';
import { AnnouncementBanner } from './AnnouncementBanner';
import { LANDING_COPY } from './authCopy';
import {
  ContinuousFilmstripSection,
  FullscreenPromoTheater,
  HeroReelDirectorBar,
  HeroShowreelBackdrop,
  PROMO_REEL_FRAMES,
  PROMO_SCENE_DURATION_MS,
  useLandingBgmState,
} from './LandingPromoReel';
import { PrivacyPolicyModal } from './PrivacyPolicyModal';
import { QuickUserGuideModal } from './QuickUserGuideModal';

const LazyEquipmentCatalogBookModal = lazyWithRetry(
  () =>
    import('./EquipmentCatalogBookModal').then((m) => ({
      default: m.EquipmentCatalogBookModal,
    })),
  'equipment-catalog-book'
);

interface AuthLandingPageProps {
  appTheme: AppThemeId;
  announcement: string;
  supportEmail?: string;
  onChangeAppTheme: (theme: AppThemeId) => void;
  onLaunchStudio: (initialMode?: AppMode, initialPiece?: BlockType) => void;
  onPreloadStudio?: () => void;
  onOpenFeedback: () => void;
  onLogoTap: () => void;
}

const CAPABILITY_IMAGES = [
  promoHardwareImg,
  promoLedWallsImg,
  promoTimecodeImg,
  promoSunsetLagoonImg,
];

const HERO_SCENE_COUNT = 6;

export const AuthLandingPage: React.FC<AuthLandingPageProps> = ({
  appTheme,
  announcement,
  supportEmail,
  onChangeAppTheme,
  onLaunchStudio,
  onPreloadStudio,
  onOpenFeedback,
  onLogoTap,
}) => {
  const { language, setLanguage, t } = useI18n();
  const bgmState = useLandingBgmState();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const copy = LANDING_COPY[language] ?? LANDING_COPY.en;
  const theme = getAppTheme(appTheme);
  const isLight = theme.isLight;
  const isAr = language === 'ar';

  const [activeScene, setActiveScene] = useState(0);
  const [sceneCycleKey, setSceneCycleKey] = useState(0);
  const [reelPaused, setReelPaused] = useState(false);
  const [theaterOpen, setTheaterOpen] = useState(false);
  const [theaterStartIndex, setTheaterStartIndex] = useState(0);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [catalogBookOpen, setCatalogBookOpen] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  const privacyLabel =
    language === 'ar'
      ? 'الخصوصية'
      : language === 'fr'
      ? 'Confidentialité'
      : language === 'de'
      ? 'Datenschutz'
      : 'Privacy Policy';

  const installAppLabel =
    language === 'ar'
      ? 'تثبيت التطبيق'
      : language === 'fr'
      ? 'Installer l’app'
      : language === 'de'
      ? 'App installieren'
      : 'Install App';

  const canPromptInstall = !isInstalled && (isInstallable || isIOS);

  const handleInstallAction = () => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      setIosGuideOpen(true);
    }
  };

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // Automatic Ken Burns promotional film cycling synced to PROMO_SCENE_DURATION_MS
  useEffect(() => {
    if (reelPaused || theaterOpen) return undefined;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return undefined;
    }
    const id = window.setInterval(() => {
      setActiveScene((prev) => (prev + 1) % HERO_SCENE_COUNT);
      setSceneCycleKey((k) => k + 1);
    }, PROMO_SCENE_DURATION_MS);
    return () => window.clearInterval(id);
  }, [reelPaused, theaterOpen]);

  const handleSelectScene = (index: number) => {
    setActiveScene(index % HERO_SCENE_COUNT);
    setSceneCycleKey((k) => k + 1);
  };

  const openTheaterAt = (frameIndex: number) => {
    setTheaterStartIndex(frameIndex);
    setTheaterOpen(true);
  };

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const markImageBroken = (key: string) => {
    setBrokenImages((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  };

  const borderColor = isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.11)';
  const subtleBorder = isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.08)';
  const mutedText = isLight ? 'text-slate-600' : 'text-slate-400';
  const bodyText = isLight ? 'text-slate-700' : 'text-slate-300';
  const headingText = isLight ? 'text-slate-950' : 'text-white';

  const currentHeroFrame = PROMO_REEL_FRAMES[activeScene] ?? PROMO_REEL_FRAMES[0];
  const currentHeroCopy = currentHeroFrame.copy[language] ?? currentHeroFrame.copy.en;

  return (
    <div
      ref={scrollContainerRef}
      data-testid="welcome-landing-page"
      className="w-full h-dvh overflow-y-auto overflow-x-hidden console-scroll select-text"
      style={{
        backgroundColor: theme.bgHex,
        color: isLight ? '#0f172a' : '#f1f5f9',
      }}
    >
      <AnnouncementBanner message={announcement} appTheme={appTheme} />

      {/* Clean Single-Row 3-Zone Opaque Top Navigation Bar */}
      <header
        className="sticky top-0 z-30 w-full border-b safe-area-header"
        style={{
          backgroundColor: isLight ? '#f8fafc' : '#070a12',
          borderColor,
        }}
      >
        <div className="max-w-7xl mx-auto h-14 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
          {/* Zone 1: Single-line Brand Wordmark (supports triple-click secret admin trigger) */}
          <button
            type="button"
            data-testid="landing-logo-btn"
            onClick={() => {
              scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
              onLogoTap();
            }}
            dir="ltr"
            className={`font-display text-lg sm:text-xl font-bold tracking-wider whitespace-nowrap shrink-0 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-4 rounded ${headingText}`}
          >
            CDB<span style={{ color: theme.accentHex }}>PRO</span>
          </button>

          {/* Zone 2: 4 Clean Single-Line Text Links */}
          <nav
            aria-label="Landing Navigation"
            className={`hidden md:flex items-center gap-7 text-sm font-medium ${mutedText}`}
          >
            <button
              type="button"
              onClick={() => scrollToSection('showcase')}
              className="hover:underline underline-offset-4 hover:text-current transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copy.navShowcase}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('gallery')}
              className="hover:underline underline-offset-4 hover:text-current transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copy.navGallery}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('capabilities')}
              className="hover:underline underline-offset-4 hover:text-current transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copy.navCapabilities}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('workflow')}
              className="hover:underline underline-offset-4 hover:text-current transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copy.navWorkflow}
            </button>
          </nav>

          {/* Zone 3: Language Switcher + Primary Direct Launch CTA */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 min-w-0">
            <div
              role="group"
              aria-label="Language"
              className={`flex items-center p-0.5 rounded-lg border ${
                isLight ? 'bg-slate-100 border-slate-300' : 'bg-white/5 border-white/12'
              }`}
            >
              {SUPPORTED_LANGUAGES.map((item) => {
                const active = language === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setLanguage(item.code)}
                    aria-pressed={active}
                    aria-label={item.nativeName}
                    className={`px-1.5 sm:px-2 h-7 rounded-md text-[10px] sm:text-[11px] font-display font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? ''
                        : isLight
                        ? 'text-slate-600 hover:text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                    style={
                      active
                        ? { backgroundColor: theme.accentHex, color: theme.accentFgHex }
                        : undefined
                    }
                  >
                    {item.shortLabel}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              data-testid="header-launch-studio-btn"
              data-bgm-suppress-unlock="true"
              onPointerEnter={() => onPreloadStudio?.()}
              onTouchStart={() => onPreloadStudio?.()}
              onClick={() => onLaunchStudio('builder')}
              className="inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 h-8 rounded-lg text-[11px] sm:text-xs font-display font-bold transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                backgroundColor: theme.accentHex,
                color: theme.accentFgHex,
              }}
            >
              <span className="max-w-[96px] sm:max-w-none truncate">{copy.navLaunchCta}</span>
              <ArrowRight className={`w-3.5 h-3.5 shrink-0 ${isAr ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* FULL-BLEED CINEMATIC MOTION SHOWREEL HERO */}
        <section id="showcase" className="relative w-full overflow-hidden text-white">
          {/* Living Full-Bleed Ken Burns Concert Showreel Background */}
          <HeroShowreelBackdrop
            activeIndex={activeScene}
            isPaused={reelPaused || theaterOpen}
            accentHex={theme.accentHex}
            brokenImages={brokenImages}
            onImageError={markImageBroken}
          />

          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 lg:min-h-[calc(100dvh-3.5rem)] flex flex-col justify-center">
            <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-6 lg:gap-10">
              {/* Left Column: Monumental Typography + Animated Cinema Reel + Director Controller */}
              <div className="lg:col-span-7 flex flex-col gap-4 sm:gap-5 min-w-0">
                <div className="space-y-2.5 sm:space-y-3">
                  <p className="flex flex-wrap items-center gap-2 text-xs sm:text-[13px] font-medium text-slate-200">
                    <span
                      className="font-semibold"
                      style={{ color: isLight ? '#38bdf8' : theme.accentHex }}
                    >
                      {copy.kickerLeft}
                    </span>
                    <span aria-hidden="true" className="text-slate-400">
                      ·
                    </span>
                    <span className="text-slate-300">{copy.kickerRight}</span>
                  </p>

                  <h1
                    className="font-display font-bold tracking-tight [text-wrap:balance] max-w-2xl text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.45)]"
                    style={{
                      fontSize: 'clamp(1.95rem, 3.25vw, 3.05rem)',
                      lineHeight: isAr ? 1.2 : 1.07,
                    }}
                  >
                    {copy.heroTitle}
                  </h1>

                  <p className="text-sm sm:text-[15px] leading-relaxed max-w-2xl text-slate-200/90">
                    {copy.heroSubtitle}
                  </p>

                  {/* Above-the-fold Mobile Primary Launch CTA */}
                  <div className="flex flex-wrap items-center gap-2.5 pt-1 lg:hidden">
                    <button
                      type="button"
                      data-testid="mobile-hero-launch-btn"
                      data-bgm-suppress-unlock="true"
                      onPointerEnter={() => onPreloadStudio?.()}
                      onTouchStart={() => onPreloadStudio?.()}
                      onClick={() => onLaunchStudio('builder')}
                      className="flex-1 min-w-[200px] h-11 px-5 rounded-lg font-display text-sm font-bold tracking-wide flex items-center justify-center gap-2 transition-opacity hover:opacity-92 active:scale-[0.99] cursor-pointer whitespace-nowrap shadow-lg"
                      style={{
                        backgroundColor: theme.accentHex,
                        color: theme.accentFgHex,
                      }}
                    >
                      <span>{copy.launchPrimaryCta}</span>
                      <ArrowRight
                        className={`w-4 h-4 shrink-0 ${isAr ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                    {canPromptInstall && (
                      <button
                        type="button"
                        data-testid="mobile-install-app-btn"
                        onClick={handleInstallAction}
                        className="h-11 px-3.5 rounded-lg border border-white/25 bg-black/55 hover:bg-black/75 text-white text-xs font-display font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        {isIOS && !isInstallable ? (
                          <Share className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>{installAppLabel}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Focused Widescreen Promo Reel Frame */}
                <button
                  type="button"
                  onClick={() => openTheaterAt(activeScene)}
                  aria-label={`${currentHeroCopy.title} — ${copy.navShowcase}`}
                  className="group relative w-full aspect-[16/9] max-h-[210px] sm:max-h-[265px] lg:max-h-[285px] rounded-xl overflow-hidden border border-white/22 bg-black/55 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white shadow-[0_20px_56px_rgba(0,0,0,0.62)]"
                >
                  {PROMO_REEL_FRAMES.slice(0, HERO_SCENE_COUNT).map((frame, idx) => {
                    const key = `card-${frame.id}`;
                    const isActive = idx === activeScene;
                    const frameCopy = frame.copy[language] ?? frame.copy.en;
                    if (brokenImages[key]) {
                      return isActive ? (
                        <div
                          key={key}
                          className="absolute inset-0 flex items-center justify-center p-6"
                          style={{
                            background: `linear-gradient(135deg, #070b14, ${theme.accentHex}30)`,
                          }}
                        >
                          <span className="font-display text-base font-bold text-white">
                            {frameCopy.title}
                          </span>
                        </div>
                      ) : null;
                    }
                    return (
                      <div
                        key={key}
                        className={`absolute inset-0 transition-opacity duration-900 ease-out ${
                          isActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
                        }`}
                      >
                        <img
                          key={isActive ? `card-${frame.id}-${sceneCycleKey}` : frame.id}
                          src={frame.src}
                          alt={frameCopy.title}
                          referrerPolicy="no-referrer"
                          onError={() => markImageBroken(key)}
                          className={`w-full h-full object-cover ${
                            isActive
                              ? `cdbpro-kb-active cdbpro-kb-${frame.motionVariant}`
                              : 'scale-105'
                          } ${reelPaused || theaterOpen ? 'cdbpro-kb-paused' : ''}`}
                        />
                      </div>
                    );
                  })}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-black/72 via-transparent to-black/20"
                  />
                  <span className="absolute top-3 right-3 w-9 h-9 rounded-lg bg-black/55 border border-white/25 text-white flex items-center justify-center opacity-85 group-hover:opacity-100 group-hover:scale-105 transition-all">
                    <Maximize2 className="w-4 h-4" aria-hidden="true" />
                  </span>
                </button>

                {/* Synced Director's Reel Controller Bar */}
                <HeroReelDirectorBar
                  language={language}
                  activeIndex={activeScene}
                  sceneCycleKey={sceneCycleKey}
                  isPaused={reelPaused || theaterOpen}
                  accentHex={isLight ? '#38bdf8' : theme.accentHex}
                  bgmState={bgmState}
                  onSelectScene={handleSelectScene}
                  onTogglePause={() => setReelPaused((p) => !p)}
                  onOpenFullscreen={() => openTheaterAt(activeScene)}
                />
              </div>

              {/* Right Column: Elevated Instant Studio Launch Card (Zero Login / Zero Supabase) */}
              <div className="lg:col-span-5 flex flex-col justify-center">
                <div
                  className={`w-full rounded-xl border p-6 sm:p-8 flex flex-col gap-6 backdrop-blur-xl shadow-[0_24px_64px_rgba(0,0,0,0.55)] ${
                    isLight
                      ? 'bg-white/96 text-slate-900 border-white/80'
                      : 'bg-[#080c16]/88 text-slate-100 border-white/15'
                  }`}
                >
                  <div className="space-y-2">
                    <p
                      className="text-xs font-semibold tracking-wide"
                      style={{ color: theme.accentHex }}
                    >
                      {copy.launchCardEyebrow}
                    </p>
                    <h2
                      className={`font-display text-2xl sm:text-[1.65rem] font-bold tracking-tight [text-wrap:balance] ${headingText}`}
                    >
                      {copy.launchCardTitle}
                    </h2>
                    <p className={`text-sm leading-relaxed ${mutedText}`}>
                      {copy.launchCardSubtitle}
                    </p>
                  </div>

                  {/* Single Dominant Primary Launch CTA */}
                  <button
                    type="button"
                    data-testid="launch-studio-btn"
                    data-bgm-suppress-unlock="true"
                    onClick={() => onLaunchStudio('builder')}
                    className="w-full h-12 px-5 rounded-lg font-display text-sm sm:text-[15px] font-bold tracking-wide flex items-center justify-center gap-2.5 transition-all duration-150 hover:opacity-92 active:scale-[0.99] cursor-pointer whitespace-nowrap shadow-lg"
                    style={{
                      backgroundColor: theme.accentHex,
                      color: theme.accentFgHex,
                    }}
                  >
                    <span>{copy.launchPrimaryCta}</span>
                    <ArrowRight
                      className={`w-4 h-4 shrink-0 ${isAr ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>

                  {/* Clean Hairline-Separated Direct Mode Shortcuts (no nested card borders) */}
                  <div
                    className="pt-5 border-t space-y-2"
                    style={{ borderColor: subtleBorder }}
                  >
                    <p className={`text-xs font-medium ${mutedText}`}>
                      {copy.launchQuickHeading}
                    </p>
                    <div
                      className="divide-y"
                      style={{
                        borderColor: subtleBorder,
                      }}
                    >
                      {copy.launchModes.map((item) => (
                        <button
                          key={item.mode}
                          type="button"
                          data-bgm-suppress-unlock="true"
                          onClick={() => onLaunchStudio(item.mode)}
                          className={`group w-full py-3 flex items-center justify-between gap-3 text-start transition-colors cursor-pointer ${
                            isLight ? 'hover:text-slate-950' : 'hover:text-white'
                          }`}
                          style={{ borderColor: subtleBorder }}
                        >
                          <div className="flex items-baseline gap-3 min-w-0">
                            <span
                              dir="ltr"
                              className="font-mono-tabular text-xs font-semibold shrink-0"
                              style={{ color: theme.accentHex }}
                            >
                              {item.num}
                            </span>
                            <div className="min-w-0">
                              <div
                                className={`font-display text-sm font-bold leading-snug ${headingText}`}
                              >
                                {item.title}
                              </div>
                              <div className={`text-xs leading-snug mt-0.5 ${mutedText}`}>
                                {item.desc}
                              </div>
                            </div>
                          </div>
                          <ChevronRight
                            className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                              isAr
                                ? 'rotate-180 group-hover:-translate-x-0.5'
                                : 'group-hover:translate-x-0.5'
                            } ${mutedText}`}
                            aria-hidden="true"
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quiet unboxed footnote + subtle contact / install controls */}
                  <div
                    className="pt-4 border-t flex flex-col items-center gap-2 text-center"
                    style={{ borderColor: subtleBorder }}
                  >
                    <p className={`text-[11px] leading-relaxed ${mutedText}`}>
                      {copy.launchFootnote}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-4">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          data-testid="landing-guide-btn"
                          onClick={() => setGuideOpen(true)}
                          className={`inline-flex items-center gap-1.5 text-xs font-medium underline underline-offset-4 transition-colors cursor-pointer ${
                            isLight
                              ? 'text-slate-600 hover:text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{t.guideBtn}</span>
                        </button>
                        <button
                          type="button"
                          data-testid="landing-catalog-book-btn"
                          onClick={() => setCatalogBookOpen(true)}
                          title={t.piecesBookBtn}
                          aria-label={t.piecesBookBtn}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                            isLight
                              ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                              : 'bg-white/8 border-white/15 text-slate-200 hover:bg-white/15 hover:text-white'
                          }`}
                        >
                          <BookOpen
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: theme.accentHex }}
                            aria-hidden="true"
                          />
                          <span>{t.piecesBookBtn}</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={onOpenFeedback}
                        className={`inline-flex items-center gap-1.5 text-xs font-medium underline underline-offset-4 transition-colors cursor-pointer ${
                          isLight
                            ? 'text-slate-600 hover:text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        <MessageSquarePlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{copy.footerContactCta}</span>
                      </button>
                      {canPromptInstall && (
                        <button
                          type="button"
                          data-testid="card-install-app-btn"
                          onClick={handleInstallAction}
                          className="inline-flex items-center gap-1.5 text-xs font-display font-bold underline underline-offset-4 transition-opacity hover:opacity-85 cursor-pointer"
                          style={{ color: theme.accentHex }}
                        >
                          {isIOS && !isInstallable ? (
                            <Share className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span>{installAppLabel}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Full-Width 4-Column Quantitative Specs Strip Directly Below Hero Split */}
        <section
          aria-label="Studio Specifications"
          className="border-t"
          style={{
            backgroundColor: theme.panelHex,
            borderColor: subtleBorder,
          }}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-8 grid grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
            {copy.stats.map((stat) => (
              <div key={stat.label} className="min-w-0">
                <div
                  dir="ltr"
                  className={`font-mono-tabular text-2xl sm:text-3xl font-semibold tracking-tight ${
                    isAr ? 'text-right' : 'text-left'
                  } ${headingText}`}
                >
                  {stat.value}
                </div>
                <div className={`text-xs sm:text-sm mt-1 ${mutedText}`}>{stat.label}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Continuous Horizontal Moving Promotional Filmstrip */}
        <ContinuousFilmstripSection
          language={language}
          isLight={isLight}
          accentHex={theme.accentHex}
          panelHex={theme.panelHex}
          borderColor={borderColor}
          subtleBorder={subtleBorder}
          brokenImages={brokenImages}
          onImageError={markImageBroken}
          onOpenFrame={openTheaterAt}
        />

        {/* Asymmetric 4-Card Editorial Capabilities Bento Grid */}
        <section
          id="capabilities"
          className="border-t py-14 sm:py-20"
          style={{ borderColor: subtleBorder }}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-2xl space-y-2">
              <h2
                className={`font-display text-2xl sm:text-3xl font-bold tracking-tight [text-wrap:balance] ${headingText}`}
              >
                {copy.capabilitiesTitle}
              </h2>
              <p className={`text-sm sm:text-[15px] leading-relaxed ${mutedText}`}>
                {copy.capabilitiesSubtitle}
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {copy.capabilities.map((cap, idx) => {
                const key = `cap-${idx}`;
                const spanClass =
                  idx === 0 || idx === 3 ? 'lg:col-span-7' : 'lg:col-span-5';
                return (
                  <article
                    key={cap.num}
                    className={`group ${spanClass} rounded-xl border overflow-hidden flex flex-col justify-between`}
                    style={{
                      backgroundColor: theme.panelHex,
                      borderColor,
                    }}
                  >
                    <div className="relative w-full aspect-[16/9] lg:h-72 lg:aspect-auto overflow-hidden bg-black/40">
                      {brokenImages[key] ? (
                        <div
                          className="w-full h-full flex items-center justify-center p-4 text-center"
                          style={{
                            background: `linear-gradient(135deg, ${theme.panelAltHex}, ${theme.accentHex}20)`,
                          }}
                        >
                          <span className="font-display text-sm font-semibold">
                            {cap.title}
                          </span>
                        </div>
                      ) : (
                        <img
                          src={CAPABILITY_IMAGES[idx]}
                          alt={cap.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() => markImageBroken(key)}
                          className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                        />
                      )}
                    </div>
                    <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-2">
                        <h3
                          className={`font-display text-lg sm:text-xl font-bold ${headingText}`}
                        >
                          <span
                            className="font-mono-tabular me-1.5"
                            style={{ color: theme.accentHex }}
                          >
                            {cap.num}
                          </span>{' '}
                          {cap.title}
                        </h3>
                        <p className={`text-sm leading-relaxed ${bodyText}`}>{cap.body}</p>
                      </div>
                      <p
                        className={`text-xs pt-3 border-t ${mutedText}`}
                        style={{ borderColor: subtleBorder }}
                      >
                        {cap.detail}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Three-Step Workflow Strip */}
        <section
          id="workflow"
          className="border-t py-14 sm:py-18"
          style={{ borderColor: subtleBorder }}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <h2
              className={`font-display text-2xl sm:text-3xl font-bold tracking-tight [text-wrap:balance] ${headingText}`}
            >
              {copy.workflowTitle}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
              {copy.workflowSteps.map((step) => (
                <div
                  key={step.num}
                  className="pt-4 border-t space-y-2"
                  style={{ borderColor }}
                >
                  <div
                    dir="ltr"
                    className={`font-mono-tabular text-xs font-semibold ${
                      isAr ? 'text-right' : 'text-left'
                    }`}
                    style={{ color: theme.accentHex }}
                  >
                    {step.num}
                  </div>
                  <h3 className={`font-display text-lg font-bold ${headingText}`}>
                    {step.title}
                  </h3>
                  <p className={`text-sm leading-relaxed ${mutedText}`}>{step.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Quiet Closing Conversion Band */}
        <section
          className="border-t py-14 sm:py-16"
          style={{
            backgroundColor: theme.panelAltHex,
            borderColor: subtleBorder,
          }}
        >
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-xl">
              <h2
                className={`font-display text-2xl sm:text-3xl font-bold tracking-tight [text-wrap:balance] ${headingText}`}
              >
                {copy.closingTitle}
              </h2>
              <p className={`text-sm sm:text-[15px] leading-relaxed ${mutedText}`}>
                {copy.closingBody}
              </p>
            </div>
            <button
              type="button"
              data-bgm-suppress-unlock="true"
              onClick={() => onLaunchStudio('builder')}
              className="h-11 px-6 rounded-lg font-display text-sm font-bold tracking-wide inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-90 self-start sm:self-auto"
              style={{
                backgroundColor: theme.accentHex,
                color: theme.accentFgHex,
              }}
            >
              <span>{copy.closingCta}</span>
              <ArrowRight className={`w-4 h-4 shrink-0 ${isAr ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </section>
      </main>

      {/* Quiet Studio Footer (padded below on mobile so corner lock & audio buttons never overlap links) */}
      <footer
        className="border-t pt-8 pb-16 sm:py-8 safe-area-bottom"
        style={{
          backgroundColor: theme.panelHex,
          borderColor,
        }}
      >
        <div className="max-w-7xl mx-auto px-12 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className={`text-xs text-center sm:text-start ${mutedText}`}>
            {copy.footerRights}
          </div>

          {/* 5 Studio Theme Swatches */}
          <div
            role="group"
            aria-label={copy.footerThemeLabel}
            className="flex items-center gap-2"
          >
            <span className={`text-xs ${mutedText}`}>{copy.footerThemeLabel}</span>
            {APP_THEMES.map((item) => {
              const active = item.id === appTheme;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeAppTheme(item.id)}
                  aria-pressed={active}
                  aria-label={isAr ? item.labelAr : item.label}
                  title={isAr ? item.labelAr : item.label}
                  className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                    active ? 'scale-110' : 'opacity-75 hover:opacity-100 hover:scale-105'
                  }`}
                  style={{
                    background: item.swatch,
                    border: '1px solid rgba(255,255,255,0.45)',
                    boxShadow: active ? `0 0 0 2px ${item.accentHex}` : undefined,
                  }}
                />
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <div className="inline-flex items-center gap-2">
              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                className={`inline-flex items-center gap-1 text-xs font-medium hover:underline underline-offset-4 cursor-pointer whitespace-nowrap ${mutedText}`}
              >
                <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t.guideBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => setCatalogBookOpen(true)}
                title={t.piecesBookBtn}
                aria-label={t.piecesBookBtn}
                className={`inline-flex items-center gap-1 text-xs font-semibold hover:underline underline-offset-4 cursor-pointer whitespace-nowrap ${mutedText}`}
              >
                <BookOpen
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: theme.accentHex }}
                  aria-hidden="true"
                />
                <span>{t.piecesBookBtn}</span>
              </button>
            </div>
            <button
              type="button"
              data-testid="footer-privacy-btn"
              onClick={() => setPrivacyOpen(true)}
              className={`inline-flex items-center gap-1 text-xs font-medium hover:underline underline-offset-4 cursor-pointer whitespace-nowrap ${mutedText}`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{privacyLabel}</span>
            </button>
            <button
              type="button"
              onClick={onOpenFeedback}
              className={`text-xs font-medium hover:underline underline-offset-4 cursor-pointer whitespace-nowrap ${mutedText}`}
            >
              {copy.footerContactCta}
            </button>
            <button
              type="button"
              data-bgm-suppress-unlock="true"
              onClick={() => onLaunchStudio('builder')}
              className="text-xs font-display font-bold underline underline-offset-4 cursor-pointer whitespace-nowrap"
              style={{ color: theme.accentHex }}
            >
              {copy.footerCta}
            </button>
          </div>
        </div>
      </footer>

      {/* Distraction-Free Fullscreen Promotional Showreel Theater */}
      <FullscreenPromoTheater
        open={theaterOpen}
        initialIndex={theaterStartIndex}
        language={language}
        accentHex={isLight ? '#38bdf8' : theme.accentHex}
        accentFgHex={isLight ? '#020617' : theme.accentFgHex}
        bgmState={bgmState}
        onClose={() => setTheaterOpen(false)}
        onStartBuilding={() => {
          setTheaterOpen(false);
          onLaunchStudio('builder');
        }}
      />

      <PrivacyPolicyModal
        open={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
        appTheme={appTheme}
        supportEmail={supportEmail}
      />

      <QuickUserGuideModal
        open={guideOpen}
        appTheme={appTheme}
        onClose={() => setGuideOpen(false)}
        onOpenCatalogBook={() => setCatalogBookOpen(true)}
        onLaunchBuilder={() => onLaunchStudio('builder')}
      />

      {catalogBookOpen && (
        <ChunkLoadBoundary
          appTheme={appTheme}
          title="Gear Catalog"
          quietModalFallback
          onBack={() => setCatalogBookOpen(false)}
          backLabel="Close"
        >
          <Suspense fallback={null}>
            <LazyEquipmentCatalogBookModal
              open={catalogBookOpen}
              appTheme={appTheme}
              onClose={() => setCatalogBookOpen(false)}
              onSelectPiece={(piece) => {
                setCatalogBookOpen(false);
                onLaunchStudio('builder', piece);
              }}
            />
          </Suspense>
        </ChunkLoadBoundary>
      )}

      {iosGuideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
          onClick={() => setIosGuideOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-2xl border p-5 shadow-2xl ${
              isLight
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-[#0d1018] border-cyan-400/35 text-slate-100'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className={`font-display text-base font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                {installAppLabel}
              </h3>
              <button
                type="button"
                onClick={() => setIosGuideOpen(false)}
                className={`p-1 rounded-lg cursor-pointer ${
                  isLight
                    ? 'bg-slate-100 text-slate-600 hover:text-slate-900'
                    : 'bg-white/8 text-slate-300 hover:text-white'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
              {language === 'ar'
                ? 'اضغط على زر المشاركة في متصفح Safari ثم اختر "إضافة إلى الشاشة الرئيسية" لفتح التطبيق بوضع ملء الشاشة.'
                : 'Tap Share in Safari, then choose "Add to Home Screen" to launch CDBPRO in full-screen standalone mode.'}
            </p>
            <button
              type="button"
              onClick={() => setIosGuideOpen(false)}
              className="mt-4 w-full py-2 rounded-lg font-display text-xs font-bold cursor-pointer"
              style={{
                backgroundColor: theme.accentHex,
                color: theme.accentFgHex,
              }}
            >
              OK
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
