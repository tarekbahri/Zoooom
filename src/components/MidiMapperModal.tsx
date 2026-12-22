import React, { useMemo, useState } from 'react';
import {
  Cable,
  Download,
  Keyboard,
  Network,
  Play,
  Radio,
  RotateCcw,
  Usb,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { AppLanguage } from '../i18n/translations';
import {
  formatMidiAddress,
  isWebMidiSupported,
  type MidiBinding,
  type MidiTargetAction,
} from '../utils/midiController';
import {
  DEFAULT_ARTNET_CONFIG,
  DEFAULT_SACN_CONFIG,
  buildArtDmxPacket,
  buildNetworkPatchProfileJson,
  computeArtNetPortAddress,
  encodeMtcQuarterFrames,
  formatPacketHexPreview,
  getSacnMulticastIp,
  type ArtNetConfig,
  type MtcFrameRate,
  type SacnConfig,
} from '../utils/showControlProtocols';
import { triggerBlobDownload } from '../utils/showRecorder';
import type { DmxBridgePatchRow, DmxBridgeStatus } from '../utils/dmxBridge';

export interface DmxBridgePanelProps {
  wsUrl: string;
  setWsUrl: (next: string) => void;
  rateHz: number;
  setRateHz: (next: number) => void;
  sendBinary: boolean;
  setSendBinary: (next: boolean) => void;
  status: DmxBridgeStatus;
  patchRows: DmxBridgePatchRow[];
  universeCount: number;
  connect: () => void;
  disconnect: () => void;
}

interface MidiMapperModalProps {
  open: boolean;
  connectedDevices: string[];
  midiError: string | null;
  midiConnected: boolean;
  bindings: readonly MidiBinding[];
  learningAction: MidiTargetAction | null;
  lastMidiMessageLabel: string | null;
  onClose: () => void;
  onConnectMidi: () => void;
  onStartLearn: (action: MidiTargetAction | null) => void;
  onResetDefaults: () => void;
  onTestAction: (action: MidiTargetAction) => void;
  dmxBridge?: DmxBridgePanelProps;
}

const MIDI_COPY: Record<
  AppLanguage,
  {
    title: string;
    subtitle: string;
    closeAria: string;
    unavailable: string;
    connected: (n: number) => string;
    connect: string;
    listening: string;
    reset: string;
    learnPrompt: string;
    learn: string;
    cancel: string;
    testTrigger: string;
    shortcutsTitle: string;
  }
> = {
  en: {
    title: 'Web MIDI Hardware Controller',
    subtitle: 'Plug in Akai APC Mini, Launchpad, or any USB-MIDI console and map faders & pads with MIDI Learn.',
    closeAria: 'Close MIDI Setup',
    unavailable: 'Web MIDI Unavailable',
    connected: (n) => `Connected (${n})`,
    connect: 'Connect USB-MIDI',
    listening: 'Listening — plug in a USB-MIDI controller',
    reset: 'Reset',
    learnPrompt: 'Move a fader or press a pad...',
    learn: 'Learn',
    cancel: 'Cancel',
    testTrigger: 'Test Trigger',
    shortcutsTitle: 'Pro Keyboard Shortcuts',
  },
  fr: {
    title: 'Contrôleur matériel Web MIDI',
    subtitle: 'Branchez un Akai APC Mini, Launchpad ou toute console USB-MIDI et assignez faders et pads via MIDI Learn.',
    closeAria: 'Fermer la configuration MIDI',
    unavailable: 'Web MIDI indisponible',
    connected: (n) => `Connecté (${n})`,
    connect: 'Connecter USB-MIDI',
    listening: 'En écoute — branchez un contrôleur USB-MIDI',
    reset: 'Réinitialiser',
    learnPrompt: 'Bougez un fader ou pressez un pad...',
    learn: 'Assigner',
    cancel: 'Annuler',
    testTrigger: 'Tester',
    shortcutsTitle: 'Raccourcis clavier Pro',
  },
  de: {
    title: 'Web-MIDI-Hardware-Controller',
    subtitle: 'Schließen Sie Akai APC Mini, Launchpad oder beliebige USB-MIDI-Konsolen an und belegen Sie Fader & Pads per MIDI Learn.',
    closeAria: 'MIDI-Setup schließen',
    unavailable: 'Web MIDI nicht verfügbar',
    connected: (n) => `Verbunden (${n})`,
    connect: 'USB-MIDI verbinden',
    listening: 'Bereit — USB-MIDI-Controller anschließen',
    reset: 'Zurücksetzen',
    learnPrompt: 'Fader bewegen oder Pad drücken...',
    learn: 'Lernen',
    cancel: 'Abbrechen',
    testTrigger: 'Testen',
    shortcutsTitle: 'Pro-Tastenkürzel',
  },
  ar: {
    title: 'ربط كونسول MIDI حقيقي (USB)',
    subtitle: 'اربط Akai APC Mini أو Launchpad أو Pioneer وخصّص الفيدرات والأزرار بضغطة واحدة.',
    closeAria: 'إغلاق إعدادات MIDI',
    unavailable: 'المتصفح لا يدعم Web MIDI',
    connected: (n) => `متصل (${n})`,
    connect: 'اتصال بجهاز USB-MIDI',
    listening: 'جاهز — أوصل جهاز MIDI بالـUSB ليظهر فوراً',
    reset: 'الإعداد الافتراضي',
    learnPrompt: 'حرّك فيدر أو اضغط زر في الجهاز...',
    learn: 'تخصيص',
    cancel: 'إلغاء',
    testTrigger: 'تجربة فورية',
    shortcutsTitle: 'اختصارات لوحة المفاتيح السريعة',
  },
};

const ACTION_LABELS_EXTRA: Record<MidiTargetAction, { fr: string; de: string }> = {
  master_dimmer: { fr: 'Dimmer général', de: 'Master-Dimmer' },
  beam_spread: { fr: 'Ouverture des faisceaux', de: 'Laser-Streuung' },
  movement_speed: { fr: 'Vitesse de mouvement', de: 'Bewegungsgeschwindigkeit' },
  haze_density: { fr: 'Densité du brouillard', de: 'Haze-Dichte' },
  bloom_strength: { fr: 'Intensité du halo', de: 'Bloom-Leuchten' },
  led_brightness: { fr: 'Luminosité mur LED', de: 'LED-Wand-Dimmer' },
  blackout_toggle: { fr: 'Allumage / Blackout', de: 'Power / Blackout' },
  strobe_hold: { fr: 'Strobe (maintien)', de: 'Strobe (Halten)' },
  fireworks: { fr: 'Salve feux d’artifice', de: 'Feuerwerk-Salve' },
  pyro_burst: { fr: 'Jets de flammes', de: 'Flammenstöße' },
  cryo_burst: { fr: 'Jet CO2 Cryo', de: 'CO2-Cryo-Jet' },
  streamers: { fr: 'Canon à serpentins', de: 'Streamer-Kanone' },
  confetti: { fr: 'Tir de confettis', de: 'Konfetti-Schuss' },
  waterfall_toggle: { fr: 'Cascade pyro', de: 'Pyro-Wasserfall' },
  cue_go_next: { fr: 'Cue suivante (GO)', de: 'Cue-Liste: Weiter (GO)' },
  auto_dj_toggle: { fr: 'Synchro Auto-DJ', de: 'Auto-DJ-Sync' },
};

const SHORTCUTS: Array<{
  key: string;
  en: string;
  fr: string;
  de: string;
  ar: string;
}> = [
  {
    key: 'P / Space',
    en: 'Power ON / Blackout (in console)',
    fr: 'Allumer / Blackout (en console)',
    de: 'Power EIN / Blackout (in Konsole)',
    ar: 'تشغيل / إطفاء الإضاءة',
  },
  {
    key: 'H',
    en: 'Hide / Show Builder HUD',
    fr: 'Masquer / Afficher l’interface',
    de: 'Builder-HUD aus-/einblenden',
    ar: 'إخفاء / إظهار أزرار البناء',
  },
  {
    key: 'R',
    en: 'Rotate next block +45°',
    fr: 'Pivoter l’élément +45°',
    de: 'Nächstes Element +45° drehen',
    ar: 'تدوير القطعة +45°',
  },
  {
    key: 'M',
    en: 'Toggle Mirror Build (L↔R)',
    fr: 'Activer / couper le mode Miroir (G↔D)',
    de: 'Spiegelbau umschalten (L↔R)',
    ar: 'تفعيل البناء المتناظر',
  },
  {
    key: 'G',
    en: 'Toggle 3D Move Gizmo',
    fr: 'Afficher le gizmo 3D',
    de: '3D-Verschiebe-Gizmo umschalten',
    ar: 'تفعيل أسهم التحريك 3D',
  },
  {
    key: 'Ctrl + Z',
    en: 'Undo last stage edit',
    fr: 'Annuler la dernière action',
    de: 'Letzte Bühnenänderung rückgängig',
    ar: 'تراجع عن آخر تعديل',
  },
];

export const MidiMapperModal: React.FC<MidiMapperModalProps> = ({
  open,
  connectedDevices,
  midiError,
  midiConnected,
  bindings,
  learningAction,
  lastMidiMessageLabel,
  onClose,
  onConnectMidi,
  onStartLearn,
  onResetDefaults,
  onTestAction,
  dmxBridge,
}) => {
  const { language } = useI18n();
  const copy = MIDI_COPY[language] ?? MIDI_COPY.en;
  const supported = isWebMidiSupported();
  const [activeTab, setActiveTab] = useState<'midi' | 'protocols'>('midi');
  const [artNet, setArtNet] = useState<ArtNetConfig>(DEFAULT_ARTNET_CONFIG);
  const [sacn, setSacn] = useState<SacnConfig>(DEFAULT_SACN_CONFIG);
  const [mtcFps, setMtcFps] = useState<MtcFrameRate>(30);
  const [protoNotice, setProtoNotice] = useState<string | null>(null);

  const artNetPortAddr = useMemo(
    () => computeArtNetPortAddress(artNet.net, artNet.subNet, artNet.universe),
    [artNet.net, artNet.subNet, artNet.universe]
  );
  const artNetHex = useMemo(
    () => formatPacketHexPreview(buildArtDmxPacket(artNet, new Uint8Array([255, 192, 128, 0]), 1), 18),
    [artNet]
  );
  const sacnMulticastIp = useMemo(() => getSacnMulticastIp(sacn.universe), [sacn.universe]);
  const mtcQuarterFrames = useMemo(
    () => encodeMtcQuarterFrames(65.5, mtcFps).map((pair) => `${pair[0].toString(16).toUpperCase()} ${pair[1].toString(16).toUpperCase().padStart(2, '0')}`),
    [mtcFps]
  );

  if (!open) return null;

  const handleExportNetworkProfile = () => {
    const json = buildNetworkPatchProfileJson({
      projectName: 'CDBPRO Show Control',
      artNet,
      sacn,
      mtcFps,
      universeCount: Math.max(1, sacn.universe),
    });
    triggerBlobDownload(
      new Blob([json], { type: 'application/json;charset=utf-8' }),
      'cdbpro-network-protocols.json'
    );
    setProtoNotice('Exported Art-Net / sACN / MTC profile (.json).');
  };

  const getBindingLabel = (b: MidiBinding): string => {
    if (language === 'ar') return b.labelAr;
    if (language === 'fr') return ACTION_LABELS_EXTRA[b.action]?.fr ?? b.label;
    if (language === 'de') return ACTION_LABELS_EXTRA[b.action]?.de ?? b.label;
    return b.label;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={copy.title}
      dir={language === 'ar' ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[88dvh] rounded-2xl bg-white border border-slate-200 text-slate-900 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <Usb className="w-4 h-4 text-sky-600 shrink-0" />
              <span>{copy.title}</span>
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">{copy.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.closeAria}
            className="h-8 w-8 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 text-slate-600 hover:text-rose-700 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="px-4 sm:px-6 pt-2 flex items-center gap-1.5 border-b border-slate-200 bg-white">
          <button
            type="button"
            data-testid="midi-tab-usb"
            onClick={() => setActiveTab('midi')}
            className={`px-3 py-2 text-xs font-display font-bold border-b-2 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'midi'
                ? 'border-sky-600 text-sky-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Usb className="w-3.5 h-3.5" />
            <span>USB MIDI</span>
          </button>
          <button
            type="button"
            data-testid="midi-tab-protocols"
            onClick={() => setActiveTab('protocols')}
            className={`px-3 py-2 text-xs font-display font-bold border-b-2 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'protocols'
                ? 'border-cyan-600 text-cyan-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Network className="w-3.5 h-3.5" />
            <span>Art-Net / sACN / MTC</span>
          </button>
        </div>

        {activeTab === 'midi' && (
          <>
        {/* Connect Bar */}
        <div className="px-4 sm:px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <button
              type="button"
              onClick={onConnectMidi}
              disabled={!supported}
              className={`h-8 px-3 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                !supported
                  ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  : midiConnected
                    ? 'bg-emerald-50 border border-emerald-300 text-emerald-700'
                    : 'bg-sky-600 hover:bg-sky-500 text-white'
              }`}
            >
              <Cable className="w-3.5 h-3.5" />
              <span>
                {!supported
                  ? copy.unavailable
                  : midiConnected
                    ? copy.connected(connectedDevices.length)
                    : copy.connect}
              </span>
            </button>

            {connectedDevices.length > 0 && (
              <span className="text-emerald-700 font-medium truncate max-w-[260px]">
                {connectedDevices.join(', ')}
              </span>
            )}
            {midiConnected && connectedDevices.length === 0 && (
              <span className="text-amber-700">{copy.listening}</span>
            )}
            {lastMidiMessageLabel && (
              <span dir="ltr" className="font-mono-tabular text-[11px] px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200">
                IN: {lastMidiMessageLabel}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onResetDefaults}
            className="h-8 px-2.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{copy.reset}</span>
          </button>
        </div>

        {midiError && (
          <div className="px-4 sm:px-6 py-2 bg-rose-50 border-b border-rose-200 text-xs text-rose-800">
            {midiError}
          </div>
        )}

        {/* Mappings List */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 flex flex-col gap-5 console-scroll bg-white">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {bindings.map((b) => {
              const isLearning = learningAction === b.action;
              const label = getBindingLabel(b);
              return (
                <div
                  key={b.action}
                  className={`px-3 py-2 rounded-lg border flex items-center justify-between gap-2 transition-colors ${
                    isLearning
                      ? 'bg-amber-50 border-amber-400 text-slate-900'
                      : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">{label}</div>
                    <div className="text-[10.5px] font-mono-tabular text-slate-500 mt-0.5" dir="ltr">
                      {isLearning ? copy.learnPrompt : formatMidiAddress(b)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onStartLearn(isLearning ? null : b.action)}
                      className={`h-7 px-2 rounded text-[10.5px] font-bold flex items-center gap-1 cursor-pointer border ${
                        isLearning
                          ? 'bg-amber-500 text-white border-amber-500'
                          : 'bg-white hover:bg-sky-50 border-slate-200 text-sky-700'
                      }`}
                    >
                      <Radio className="w-3 h-3" />
                      <span>{isLearning ? copy.cancel : copy.learn}</span>
                    </button>
                    {b.mode !== 'fader' && (
                      <button
                        type="button"
                        onClick={() => onTestAction(b.action)}
                        title={copy.testTrigger}
                        aria-label={`${copy.testTrigger}: ${label}`}
                        className="h-7 w-7 rounded bg-white hover:bg-emerald-50 border border-slate-200 text-emerald-700 flex items-center justify-center cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Keyboard Shortcut Reference */}
          <div className="pt-3 border-t border-slate-200">
            <h3 className="text-xs font-display font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5 mb-2.5">
              <Keyboard className="w-3.5 h-3.5 text-sky-600" />
              <span>{copy.shortcutsTitle}</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
              {SHORTCUTS.map((s) => (
                <div
                  key={s.key}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-slate-50 border border-slate-200"
                >
                  <span className="text-slate-700">{s[language] ?? s.en}</span>
                  <kbd
                    dir="ltr"
                    className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-mono-tabular text-[10.5px] text-sky-700 shrink-0"
                  >
                    {s.key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
          </>
        )}

        {activeTab === 'protocols' && (
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 flex flex-col gap-4 console-scroll bg-white">
            {/* Live WebSocket Art-Net / DMX Output Bridge */}
            {dmxBridge && (
              <div
                data-testid="dmx-bridge-panel"
                className="p-3.5 rounded-xl bg-[#090f1d] border border-cyan-500/35 text-slate-100 space-y-3 shadow-md"
              >
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    {dmxBridge.status.state === 'connected' ? (
                      <Wifi className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <WifiOff className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <h3 className="text-xs font-display font-bold tracking-wide text-white">
                      Live WebSocket DMX / Art-Net Output Bridge
                    </h3>
                  </div>
                  <div className="flex items-center gap-2 text-[10.5px] font-mono-tabular">
                    <span
                      data-testid="dmx-bridge-status"
                      className={`px-2 py-0.5 rounded border font-bold uppercase ${
                        dmxBridge.status.state === 'connected'
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                          : dmxBridge.status.state === 'connecting'
                            ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                            : dmxBridge.status.state === 'error'
                              ? 'bg-rose-500/20 border-rose-400/50 text-rose-300'
                              : 'bg-slate-800 border-slate-600 text-slate-300'
                      }`}
                    >
                      {dmxBridge.status.state}
                    </span>
                    <span className="text-cyan-300">
                      {dmxBridge.universeCount}U · {dmxBridge.patchRows.length} FX · {dmxBridge.status.framesSent} TX
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end text-xs">
                  <label className="sm:col-span-6 flex flex-col gap-1">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      Local Bridge WebSocket URL
                    </span>
                    <input
                      type="text"
                      data-testid="dmx-bridge-url-input"
                      dir="ltr"
                      value={dmxBridge.wsUrl}
                      onChange={(e) => dmxBridge.setWsUrl(e.target.value)}
                      placeholder="ws://localhost:8080"
                      className="h-8 px-2.5 rounded-lg bg-[#050811] border border-slate-700 focus:border-cyan-400 text-cyan-200 font-mono-tabular text-xs outline-none"
                    />
                  </label>
                  <label className="sm:col-span-2 flex flex-col gap-1">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      Rate (Hz)
                    </span>
                    <select
                      aria-label="DMX transmit rate"
                      value={dmxBridge.rateHz}
                      onChange={(e) => dmxBridge.setRateHz(Number(e.target.value))}
                      className="h-8 px-2 rounded-lg bg-[#050811] border border-slate-700 text-slate-100 font-mono-tabular text-xs outline-none cursor-pointer"
                    >
                      {[10, 20, 30, 40].map((hz) => (
                        <option key={hz} value={hz}>
                          {hz} Hz
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="sm:col-span-2 flex items-center gap-1.5 h-8 px-2 rounded-lg bg-[#050811] border border-slate-700 text-[11px] text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={dmxBridge.sendBinary}
                      onChange={(e) => dmxBridge.setSendBinary(e.target.checked)}
                      className="accent-cyan-500"
                    />
                    <span>Binary</span>
                  </label>
                  <button
                    type="button"
                    data-testid="dmx-bridge-connect-btn"
                    onClick={
                      dmxBridge.status.state === 'connected' || dmxBridge.status.state === 'connecting'
                        ? dmxBridge.disconnect
                        : dmxBridge.connect
                    }
                    className={`sm:col-span-2 h-8 px-2.5 rounded-lg text-xs font-display font-bold cursor-pointer transition-colors ${
                      dmxBridge.status.state === 'connected' || dmxBridge.status.state === 'connecting'
                        ? 'bg-rose-600 hover:bg-rose-500 text-white'
                        : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
                    }`}
                  >
                    {dmxBridge.status.state === 'connected' || dmxBridge.status.state === 'connecting'
                      ? 'Stop'
                      : 'Connect'}
                  </button>
                </div>

                {dmxBridge.status.lastError && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-rose-950/60 border border-rose-500/40 text-[11px] text-rose-200">
                    {dmxBridge.status.lastError}
                  </div>
                )}

                {/* Live Patched DMX Channel Monitor */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                    <span>Live DMX512 Channel Monitor (Dim · RGB · Pan · Tilt · Strb)</span>
                    <span className="font-mono-tabular text-cyan-300">{dmxBridge.patchRows.length} patched</span>
                  </div>
                  {dmxBridge.patchRows.length > 0 ? (
                    <div
                      data-testid="dmx-channel-monitor"
                      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-40 overflow-y-auto console-scroll pr-1"
                    >
                      {dmxBridge.patchRows.slice(0, 36).map((row) => (
                        <div
                          key={row.blockId}
                          dir="ltr"
                          className="px-2 py-1.5 rounded-md bg-[#050811] border border-slate-800 flex items-center justify-between gap-2 text-[10.5px] font-mono-tabular"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-xs shrink-0 border border-white/20"
                              style={{
                                backgroundColor: `rgb(${row.previewRgb[0]}, ${row.previewRgb[1]}, ${row.previewRgb[2]})`,
                                opacity: Math.max(0.2, row.dimmer / 255),
                              }}
                            />
                            <span className="text-cyan-300 font-bold shrink-0">{row.formatted}</span>
                            <span className="text-slate-400 truncate">{row.type.replace(/_/g, ' ')}</span>
                          </div>
                          <span className="text-slate-300 shrink-0">
                            D{row.dimmer} P{row.pan} T{row.tilt}
                            {row.strobe > 0 ? ` S${row.strobe}` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="px-3 py-2 rounded-lg bg-[#050811] border border-slate-800 text-[11px] text-slate-400">
                      Place moving heads, lasers, or strobes in the 3D scene to inspect live DMX512 addresses.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Art-Net 4 Card */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="text-xs font-display font-bold text-slate-900 flex items-center gap-1.5">
                  <Network className="w-3.5 h-3.5 text-cyan-600" />
                  <span>Art-Net 4 (UDP :6454)</span>
                </h3>
                <span className="font-mono-tabular text-[11px] px-2 py-0.5 rounded bg-cyan-50 border border-cyan-200 text-cyan-800" dir="ltr">
                  Port-Address: {artNetPortAddr} (0x{artNetPortAddr.toString(16).toUpperCase().padStart(4, '0')})
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] uppercase text-slate-500 font-semibold">Target IP</span>
                  <input
                    type="text"
                    value={artNet.targetIp}
                    onChange={(e) => setArtNet((p) => ({ ...p, targetIp: e.target.value }))}
                    className="h-7 px-2 rounded bg-white border border-slate-300 font-mono-tabular text-xs"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] uppercase text-slate-500 font-semibold">Net (0–127)</span>
                  <input
                    type="number"
                    min={0}
                    max={127}
                    value={artNet.net}
                    onChange={(e) => setArtNet((p) => ({ ...p, net: Math.max(0, Math.min(127, Number(e.target.value) || 0)) }))}
                    className="h-7 px-2 rounded bg-white border border-slate-300 font-mono-tabular text-xs"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] uppercase text-slate-500 font-semibold">Sub-Net (0–15)</span>
                  <input
                    type="number"
                    min={0}
                    max={15}
                    value={artNet.subNet}
                    onChange={(e) => setArtNet((p) => ({ ...p, subNet: Math.max(0, Math.min(15, Number(e.target.value) || 0)) }))}
                    className="h-7 px-2 rounded bg-white border border-slate-300 font-mono-tabular text-xs"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] uppercase text-slate-500 font-semibold">Universe (0–15)</span>
                  <input
                    type="number"
                    min={0}
                    max={15}
                    value={artNet.universe}
                    onChange={(e) => setArtNet((p) => ({ ...p, universe: Math.max(0, Math.min(15, Number(e.target.value) || 0)) }))}
                    className="h-7 px-2 rounded bg-white border border-slate-300 font-mono-tabular text-xs"
                  />
                </label>
              </div>
              <div className="p-2 rounded bg-slate-900 text-cyan-300 font-mono-tabular text-[10.5px] overflow-x-auto whitespace-nowrap" dir="ltr">
                ArtDmx[18B]: {artNetHex}
              </div>
            </div>

            {/* sACN E1.31 Card */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="text-xs font-display font-bold text-slate-900">sACN ANSI E1.31 (UDP :5568)</h3>
                <span data-testid="sacn-multicast-ip" className="font-mono-tabular text-[11px] px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800" dir="ltr">
                  Multicast: {sacnMulticastIp}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] uppercase text-slate-500 font-semibold">Universe (1–63999)</span>
                  <input
                    type="number"
                    min={1}
                    max={63999}
                    value={sacn.universe}
                    onChange={(e) => setSacn((p) => ({ ...p, universe: Math.max(1, Math.min(63999, Number(e.target.value) || 1)) }))}
                    className="h-7 px-2 rounded bg-white border border-slate-300 font-mono-tabular text-xs"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] uppercase text-slate-500 font-semibold">Priority (0–200)</span>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    value={sacn.priority}
                    onChange={(e) => setSacn((p) => ({ ...p, priority: Math.max(0, Math.min(200, Number(e.target.value) || 0)) }))}
                    className="h-7 px-2 rounded bg-white border border-slate-300 font-mono-tabular text-xs"
                  />
                </label>
                <label className="col-span-2 sm:col-span-1 flex flex-col gap-1">
                  <span className="text-[10px] uppercase text-slate-500 font-semibold">Source Name</span>
                  <input
                    type="text"
                    value={sacn.sourceName}
                    onChange={(e) => setSacn((p) => ({ ...p, sourceName: e.target.value }))}
                    className="h-7 px-2 rounded bg-white border border-slate-300 text-xs"
                  />
                </label>
              </div>
            </div>

            {/* MTC Card */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="text-xs font-display font-bold text-slate-900">MIDI Timecode (MTC Quarter-Frame)</h3>
                <div className="flex items-center gap-1">
                  {([24, 25, 30] as const).map((fps) => (
                    <button
                      key={fps}
                      type="button"
                      onClick={() => setMtcFps(fps)}
                      className={`h-6 px-2 rounded text-[11px] font-mono-tabular font-bold border cursor-pointer ${
                        mtcFps === fps
                          ? 'bg-sky-600 border-sky-600 text-white'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {fps} fps
                    </button>
                  ))}
                </div>
              </div>
              <div className="p-2 rounded bg-slate-900 text-amber-300 font-mono-tabular text-[10.5px] overflow-x-auto whitespace-nowrap" dir="ltr">
                MTC QF (00:01:05:15 @ {mtcFps}fps): {mtcQuarterFrames.join(' | ')}
              </div>
            </div>

            <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
              <button
                type="button"
                data-testid="export-network-profile-btn"
                onClick={handleExportNetworkProfile}
                className="h-8 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Network Profile (.json)</span>
              </button>
              {protoNotice && (
                <span className="text-xs font-semibold text-emerald-700">{protoNotice}</span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
