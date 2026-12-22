import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Clock,
  Download,
  Eye,
  FileText,
  FolderOpen,
  Hammer,
  Headphones,
  Home,
  ListMusic,
  Loader2,
  MessageSquarePlus,
  Music,
  Music2,
  Pause,
  Play,
  Power,
  Save,
  Settings,
  ShieldCheck,
  Sliders,
  Smartphone,
  Square,
  Usb,
  Video,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { AppMode, AudioStatus } from '../types/stage';
import type { DualConnectionStatus, DualScreenRole } from '../sync/DualScreenPeer';
import { formatRecordingClock } from '../utils/showRecorder';

interface TopBarProps {
  mode: AppMode;
  masterPower: boolean;
  onTogglePower: () => void;
  onChangeMode: (mode: AppMode) => void;
  dualRole: DualScreenRole;
  dualStatus: DualConnectionStatus;
  dualRoomCode: string;
  onOpenDualScreen: () => void;
  onOpenSaveProject: () => void;
  onOpenLoadProject: () => void;
  onDownloadSingleHtml: () => void;
  isPackagingZip: boolean;
  onDownloadSourceZip: () => void;
  audioStatus: AudioStatus;
  onUploadMusic: (file: File) => void;
  onToggleAudioPlayPause: () => void;
  onStopAudio: () => void;
  djBrandText: string;
  onChangeDjBrand: (text: string) => void;
  ambientMusicEnabled: boolean;
  ambientVolume: number;
  onToggleAmbientMusic: () => void;
  onChangeAmbientVolume: (vol: number) => void;
  crowdSfxEnabled?: boolean;
  crowdSfxVolume?: number;
  onToggleCrowdSfx?: () => void;
  onChangeCrowdSfxVolume?: (vol: number) => void;
  onOpenHome: () => void;
  onOpenSettings: () => void;
  // Pro Suite Tools
  onOpenTimeline?: () => void;
  timelineOpen?: boolean;
  onOpenCueProgrammer?: () => void;
  onOpenStagePlot?: () => void;
  onOpenRecorder?: () => void;
  onOpenMidi?: () => void;
  onEnterClientPreview?: () => void;
  midiConnectedCount?: number;
  isRecording?: boolean;
  recordingSeconds?: number;
  onStopRecording?: () => void;
  // Feedback & Secret Admin Trigger
  isAdminUnlocked?: boolean;
  onOpenAdmin?: () => void;
  onOpenSupport?: () => void;
  onLogoTap?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  mode,
  masterPower,
  onTogglePower,
  onChangeMode,
  dualRole,
  dualStatus,
  dualRoomCode,
  onOpenDualScreen,
  onOpenSaveProject,
  onOpenLoadProject,
  onDownloadSingleHtml,
  isPackagingZip,
  onDownloadSourceZip,
  audioStatus,
  onUploadMusic,
  onToggleAudioPlayPause,
  onStopAudio,
  djBrandText,
  onChangeDjBrand,
  ambientMusicEnabled,
  ambientVolume,
  onToggleAmbientMusic,
  onChangeAmbientVolume,
  crowdSfxEnabled = true,
  crowdSfxVolume = 0.45,
  onToggleCrowdSfx,
  onChangeCrowdSfxVolume,
  onOpenHome,
  onOpenSettings,
  onOpenTimeline,
  timelineOpen = false,
  onOpenCueProgrammer,
  onOpenStagePlot,
  onOpenRecorder,
  onOpenMidi,
  onEnterClientPreview,
  midiConnectedCount = 0,
  isRecording = false,
  recordingSeconds = 0,
  onStopRecording,
  isAdminUnlocked = false,
  onOpenAdmin,
  onOpenSupport,
  onLogoTap,
}) => {
  const { t, language } = useI18n();
  const isAr = language === 'ar';
  const isDualActive = dualRole !== 'none';
  const musicInputRef = useRef<HTMLInputElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setMenuOpen(false);
    };
    const onPointerDown = (ev: PointerEvent) => {
      if (menuRootRef.current && !menuRootRef.current.contains(ev.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [menuOpen]);

  const handleMusicFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUploadMusic(file);
    e.target.value = '';
  };

  const hasAudioTrack = audioStatus.source === 'file' && Boolean(audioStatus.trackName);

  const hiddenMusicInput = (
    <input
      ref={musicInputRef}
      type="file"
      accept=".mp3,.wav,.m4a,.aac,.ogg,audio/mpeg,audio/wav,audio/*"
      onChange={handleMusicFileChange}
      className="hidden"
      aria-label="Upload Music MP3 File"
    />
  );

  return (
    <div ref={menuRootRef} className="fixed top-[calc(env(safe-area-inset-top,0px)+52px)] left-[max(8px,env(safe-area-inset-left,0px))] z-40 inline-flex items-center">
      {hiddenMusicInput}
      <button
        type="button"
        data-testid="topbar-toggle"
        onClick={() => setMenuOpen((v) => !v)}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        aria-label="Studio Control Menu"
        title="CDBPRO Studio Menu"
        className={`relative w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer transition-all shadow-[0_8px_24px_rgba(15,23,42,0.18)] ${
          menuOpen
            ? 'bg-white border-sky-400 text-sky-700 ring-2 ring-sky-500/25 shadow-[0_10px_28px_rgba(15,23,42,0.28)]'
            : 'bg-white/95 hover:bg-white border-slate-200 text-slate-800 hover:text-slate-950'
        }`}
      >
        <Settings className="w-4 h-4 shrink-0" />
          {isRecording && (
            <span
              className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 animate-pulse"
              aria-hidden="true"
            />
          )}
        </button>

        {menuOpen && (
          <div
            role="menu"
            aria-label="Studio Control Menu"
            className="absolute left-full top-0 ml-2 w-[min(calc(100vw-60px),372px)] max-h-[82dvh] overflow-y-auto console-scroll rounded-xl bg-white text-slate-900 border border-slate-200 shadow-[0_18px_46px_rgba(15,23,42,0.24),0_2px_8px_rgba(15,23,42,0.08)] p-2 flex flex-col gap-1.5 z-50"
          >
            {/* Brand Header + Home */}
            <div className="flex items-center justify-between gap-1.5 px-1 pb-1.5 border-b border-slate-100">
              <button
                type="button"
                data-testid="topbar-logo-btn"
                onClick={onLogoTap}
                dir="ltr"
                className="font-display text-sm font-bold tracking-wider text-slate-900 hover:text-sky-700 cursor-pointer select-none"
              >
                CDB<span className="text-sky-600">PRO</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenHome();
                }}
                title={t.homeBtn}
                className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[11px] font-semibold text-slate-800 flex items-center gap-1 cursor-pointer"
              >
                <Home className="w-3 h-3 text-sky-600 shrink-0" />
                <span>{t.homeBtn}</span>
              </button>
            </div>

            {/* DJ Brand + Master Power */}
            <div className="flex items-center gap-1.5">
              <div
                title="Custom DJ Name / Logo Text"
                className="flex-1 min-w-0 flex items-center gap-1.5 px-2 h-8 rounded-lg bg-slate-50 border border-slate-200 focus-within:border-sky-500"
              >
                <Headphones className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <input
                  type="text"
                  maxLength={18}
                  value={djBrandText}
                  onChange={(e) => onChangeDjBrand(e.target.value)}
                  placeholder="DJ Brand"
                  aria-label="DJ Name or Logo Text"
                  className="w-full bg-transparent text-xs font-semibold text-slate-900 placeholder:text-slate-400 outline-none"
                />
              </div>
              <button
                type="button"
                onClick={onTogglePower}
                title={masterPower ? t.powerOn : t.blackout}
                className={`h-8 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 transition-colors ${
                  masterPower
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-700'
                }`}
              >
                {masterPower ? (
                  <Zap className="w-3 h-3 fill-current shrink-0" />
                ) : (
                  <Power className="w-3 h-3 shrink-0" />
                )}
                <span>{masterPower ? t.powerOn : t.blackout}</span>
              </button>
            </div>

            {/* Workspace Modes */}
            <div className="pt-1 border-t border-slate-100 flex flex-col gap-1">
              <span className="px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Mode
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={mode === 'builder'}
                  onClick={() => {
                    onChangeMode('builder');
                    setMenuOpen(false);
                  }}
                  className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    mode === 'builder'
                      ? 'bg-sky-50 border-sky-400 text-sky-900'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Hammer className="w-3.5 h-3.5 shrink-0 text-sky-600" />
                  <span className="truncate">{t.navBuilder}</span>
                </button>
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={mode === 'console'}
                  onClick={() => {
                    onChangeMode('console');
                    setMenuOpen(false);
                  }}
                  className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    mode === 'console'
                      ? 'bg-amber-50 border-amber-400 text-amber-900'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                  <span className="truncate">{t.navLiveConsole}</span>
                </button>
              </div>
            </div>

            {/* Project, Music & Dual Link */}
            <div className="pt-1 border-t border-slate-100 flex flex-col gap-1">
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenSaveProject();
                  }}
                  className="px-2 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11.5px] font-medium text-slate-800 flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="truncate">{t.saveProject}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenLoadProject();
                  }}
                  className="px-2 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11.5px] font-medium text-slate-800 flex items-center gap-1.5 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="truncate">{t.loadProject}</span>
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => musicInputRef.current?.click()}
                  className="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11.5px] font-medium text-slate-800 flex items-center gap-1.5 cursor-pointer"
                >
                  <Music className="w-3.5 h-3.5 text-fuchsia-600 shrink-0" />
                  <span className="truncate">
                    {hasAudioTrack ? audioStatus.trackName : 'Upload Music MP3'}
                  </span>
                </button>
                {hasAudioTrack && (
                  <>
                    <button
                      type="button"
                      onClick={onToggleAudioPlayPause}
                      aria-label={audioStatus.isPlaying ? 'Pause Music' : 'Play Music'}
                      className="w-8 h-8 rounded-lg bg-fuchsia-50 hover:bg-fuchsia-100 border border-fuchsia-200 text-fuchsia-700 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      {audioStatus.isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={onStopAudio}
                      aria-label="Stop Music"
                      className="w-8 h-8 rounded-lg bg-slate-50 hover:bg-rose-50 border border-slate-200 text-slate-500 hover:text-rose-600 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenDualScreen();
                  }}
                  className={`flex-1 px-2 py-1.5 rounded-lg border text-[11.5px] font-medium flex items-center gap-1.5 cursor-pointer ${
                    isDualActive && dualStatus === 'connected'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <span className="truncate">
                    {isDualActive && dualRoomCode ? `Link: ${dualRoomCode}` : t.dualLink}
                  </span>
                </button>

                {mode === 'builder' && (
                  <button
                    type="button"
                    onClick={onToggleAmbientMusic}
                    aria-pressed={ambientMusicEnabled}
                    title={t.ambientMusicTitle}
                    className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 cursor-pointer shrink-0 ${
                      ambientMusicEnabled
                        ? 'bg-sky-50 border-sky-400 text-sky-900'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    <Music2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                    <span>{t.ambientMusic}</span>
                  </button>
                )}
              </div>

              {mode === 'builder' && ambientMusicEnabled && (
                <div className="px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-2">
                  <span className="text-[10px] font-medium text-slate-500 shrink-0">
                    {t.ambientVolume}
                  </span>
                  <input
                    type="range"
                    aria-label={t.ambientVolume}
                    min={0.05}
                    max={1}
                    step={0.05}
                    value={ambientVolume}
                    onChange={(e) => onChangeAmbientVolume(Number(e.target.value))}
                    className="flex-1 h-1.5 accent-sky-600 cursor-pointer"
                  />
                </div>
              )}

              {onToggleCrowdSfx && onChangeCrowdSfxVolume && (
                <div className="px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onToggleCrowdSfx}
                    aria-pressed={crowdSfxEnabled}
                    aria-label="Crowd SFX"
                    className={`px-2 py-1 rounded-md border text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 ${
                      crowdSfxEnabled
                        ? 'bg-emerald-600 border-emerald-700 text-white'
                        : 'bg-white border-slate-300 text-slate-600'
                    }`}
                  >
                    {crowdSfxEnabled ? (
                      <Volume2 className="w-3 h-3 shrink-0" />
                    ) : (
                      <VolumeX className="w-3 h-3 shrink-0" />
                    )}
                    <span>Crowd SFX</span>
                  </button>
                  <input
                    type="range"
                    aria-label="Crowd SFX Volume"
                    min={0}
                    max={1}
                    step={0.05}
                    value={crowdSfxEnabled ? crowdSfxVolume : 0}
                    onChange={(e) => onChangeCrowdSfxVolume(Number(e.target.value))}
                    className="flex-1 h-1.5 accent-emerald-600 cursor-pointer"
                  />
                  <span className="font-mono-tabular text-[10px] font-bold text-slate-600 w-7 text-right shrink-0">
                    {Math.round((crowdSfxEnabled ? crowdSfxVolume : 0) * 100)}%
                  </span>
                </div>
              )}
            </div>

            {/* Pro Studio Tools */}
            {(onOpenTimeline || onOpenCueProgrammer || onOpenStagePlot || onOpenRecorder || onOpenMidi || onEnterClientPreview || isRecording) && (
              <div className="pt-1 border-t border-slate-100 flex flex-col gap-0.5">
                <span className="px-1 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {isAr ? 'أدوات Pro' : 'Pro Tools'}
                </span>
                {onOpenCueProgrammer && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="topbar-cue-programmer-btn"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenCueProgrammer();
                    }}
                    className="w-full px-2 py-1.5 rounded-lg hover:bg-slate-100 text-[11.5px] font-medium text-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <ListMusic className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                    <span>{isAr ? 'قائمة الكيو (FOH)' : 'Cue List Programmer'}</span>
                  </button>
                )}
                {onEnterClientPreview && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="topbar-client-preview-btn"
                    onClick={() => {
                      setMenuOpen(false);
                      onEnterClientPreview();
                    }}
                    className="w-full px-2 py-1.5 rounded-lg hover:bg-cyan-50 text-[11.5px] font-semibold text-cyan-800 flex items-center gap-2 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
                    <span>{isAr ? 'عرض العميل (Preview)' : 'Client Preview Mode'}</span>
                  </button>
                )}
                {isRecording && onStopRecording && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onStopRecording();
                    }}
                    className="w-full px-2 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11.5px] font-bold flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <Square className="w-3 h-3 fill-current" />
                      <span>Stop Recording</span>
                    </span>
                    <span dir="ltr" className="font-mono-tabular">
                      {formatRecordingClock(recordingSeconds)}
                    </span>
                  </button>
                )}
                {onOpenTimeline && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenTimeline();
                    }}
                    className="w-full px-2 py-1.5 rounded-lg hover:bg-slate-100 text-[11.5px] font-medium text-slate-800 flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>{isAr ? 'تايملاين العرض (Timecode)' : 'Timecode Timeline'}</span>
                    </span>
                    {timelineOpen && (
                      <span className="text-[10px] font-bold text-sky-700">ON</span>
                    )}
                  </button>
                )}
                {onOpenStagePlot && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenStagePlot();
                    }}
                    className="w-full px-2 py-1.5 rounded-lg hover:bg-slate-100 text-[11.5px] font-medium text-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>{isAr ? 'الدوسيي التقني / PDF' : 'Stage Plot & PDF Sheet'}</span>
                  </button>
                )}
                {onOpenRecorder && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenRecorder();
                    }}
                    className="w-full px-2 py-1.5 rounded-lg hover:bg-slate-100 text-[11.5px] font-medium text-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <Video className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    <span>{isAr ? 'تسجيل فيديو / صور 4K' : 'Record Video & 4K PNG'}</span>
                  </button>
                )}
                {onOpenMidi && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenMidi();
                    }}
                    className="w-full px-2 py-1.5 rounded-lg hover:bg-slate-100 text-[11.5px] font-medium text-slate-800 flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Usb className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>{isAr ? 'ربط كونسول MIDI' : 'USB MIDI Controller'}</span>
                    </span>
                    {midiConnectedCount > 0 && (
                      <span className="text-[10px] font-mono-tabular font-bold text-emerald-700">
                        {midiConnectedCount}
                      </span>
                    )}
                  </button>
                )}
                <a
                  href="./downloads/beyond3d-promo-media-kit.zip"
                  download="beyond3d-promo-media-kit.zip"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className="w-full px-2 py-1.5 rounded-lg hover:bg-slate-100 text-[11.5px] font-medium text-slate-800 flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Download className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                    <span>{isAr ? 'ملف الترويج و Tutorial' : 'Tutorial & Promo Kit'}</span>
                  </span>
                  <span className="text-[10px] font-mono-tabular font-semibold text-violet-700">
                    ZIP
                  </span>
                </a>
              </div>
            )}

            {/* Settings, Exports & Support */}
            <div className="pt-1 border-t border-slate-100 flex flex-col gap-1">
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenSettings();
                  }}
                  className="px-2 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-800 flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Settings className="w-3 h-3 text-slate-600 shrink-0" />
                  <span className="truncate">{t.settingsBtn}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onDownloadSingleHtml();
                  }}
                  className="px-2 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-800 flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3 text-slate-600 shrink-0" />
                  <span>.HTML</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onDownloadSourceZip();
                  }}
                  disabled={isPackagingZip}
                  className="px-2 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-800 flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  {isPackagingZip ? (
                    <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                  ) : (
                    <Archive className="w-3 h-3 text-sky-600 shrink-0" />
                  )}
                  <span>{isPackagingZip ? 'ZIP...' : 'ZIP'}</span>
                </button>
              </div>

              {(onOpenSupport || (isAdminUnlocked && onOpenAdmin)) && (
                <div className="flex items-center gap-1">
                  {onOpenSupport && (
                    <button
                      type="button"
                      data-testid="topbar-support-btn"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenSupport();
                      }}
                      className="flex-1 px-2 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[11px] font-semibold text-sky-900 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span className="truncate">
                        {isAr ? 'تواصل معنا / ملاحظة' : language === 'fr' ? 'Contact / Avis' : 'Contact / Feedback'}
                      </span>
                    </button>
                  )}
                  {isAdminUnlocked && onOpenAdmin && (
                    <button
                      type="button"
                      data-testid="topbar-admin-btn"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenAdmin();
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>{isAr ? 'الإدارة' : 'Admin'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
};

