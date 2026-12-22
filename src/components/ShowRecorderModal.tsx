import React, { useState } from 'react';
import {
  Camera,
  CheckCircle2,
  CircleDot,
  Square,
  Video,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { AppLanguage } from '../i18n/translations';
import { formatRecordingClock, pickSupportedVideoFormat } from '../utils/showRecorder';

interface ShowRecorderModalProps {
  open: boolean;
  isRecording: boolean;
  recordingSeconds: number;
  lastSavedMessage: string | null;
  errorMessage: string | null;
  onClose: () => void;
  onStartRecording: (opts: { includeAudio: boolean; hideHud: boolean; bitrateMbps: number }) => void;
  onStopRecording: () => void;
  onCaptureSnapshot: (scale: 1 | 2) => void;
}

const RECORDER_COPY: Record<
  AppLanguage,
  {
    title: string;
    closeAria: string;
    videoTitle: string;
    includeAudio: string;
    hideHud: string;
    bitrate: string;
    stopSave: string;
    startRec: string;
    snapshotTitle: string;
    snapshotDesc: string;
    hdBtn: string;
    uhdBtn: string;
  }
> = {
  en: {
    title: 'Show Recorder & Render Export',
    closeAria: 'Close Recorder',
    videoTitle: 'Clean 3D Video Capture',
    includeAudio: 'Include track / mic audio',
    hideHud: 'Auto-hide Builder HUD while recording',
    bitrate: 'Video Bitrate',
    stopSave: 'STOP & SAVE VIDEO',
    startRec: 'START RECORDING',
    snapshotTitle: 'Clean Stage Render Snapshot (PNG)',
    snapshotDesc: 'Captures directly from the 3D WebGL frame with zero UI overlays, ready for client pitches.',
    hdBtn: 'HD Render (1×)',
    uhdBtn: 'Hi-Res 4K (2×)',
  },
  fr: {
    title: 'Enregistreur vidéo & Rendu client',
    closeAria: 'Fermer l’enregistreur',
    videoTitle: 'Capture vidéo 3D propre',
    includeAudio: 'Inclure l’audio du morceau / micro',
    hideHud: 'Masquer l’interface pendant l’enregistrement',
    bitrate: 'Qualité vidéo',
    stopSave: 'ARRÊTER & ENREGISTRER',
    startRec: 'DÉMARRER L’ENREGISTREMENT',
    snapshotTitle: 'Capture rendu scène sans interface (PNG)',
    snapshotDesc: 'Capture directe du rendu 3D WebGL sans boutons superposés, prête pour vos présentations clients.',
    hdBtn: 'Rendu HD (1×)',
    uhdBtn: 'Rendu 4K (2×)',
  },
  de: {
    title: 'Show-Recorder & Render-Export',
    closeAria: 'Recorder schließen',
    videoTitle: 'Saubere 3D-Videoaufnahme',
    includeAudio: 'Track- / Mikrofon-Audio einbinden',
    hideHud: 'Builder-HUD während Aufnahme ausblenden',
    bitrate: 'Video-Bitrate',
    stopSave: 'STOPP & VIDEO SPEICHERN',
    startRec: 'AUFNAHME STARTEN',
    snapshotTitle: 'Sauberer Bühnen-Snapshot (PNG)',
    snapshotDesc: 'Erfasst direkt aus dem 3D-WebGL-Frame ohne störende Menüs – ideal für Kundenpräsentationen.',
    hdBtn: 'HD-Render (1×)',
    uhdBtn: '4K-Render (2×)',
  },
  ar: {
    title: 'تسجيل العرض وصور رندر للعملاء',
    closeAria: 'إغلاق مسجّل العرض',
    videoTitle: 'تسجيل فيديو 3D نظيف',
    includeAudio: 'تضمين صوت الأغنية / المايك',
    hideHud: 'إخفاء أزرار الواجهة أثناء التسجيل',
    bitrate: 'جودة الفيديو',
    stopSave: 'إيقاف وحفظ الفيديو',
    startRec: 'بدء تسجيل الفيديو',
    snapshotTitle: 'صورة رندر نظيفة بلا أزرار (PNG)',
    snapshotDesc: 'يلتقط صورة صافية مباشرة من مشهد الـ3D مع الإضاءة والليزر جاهزة للعملاء.',
    hdBtn: 'صورة HD (1×)',
    uhdBtn: 'صورة 4K (2×)',
  },
};

export const ShowRecorderModal: React.FC<ShowRecorderModalProps> = ({
  open,
  isRecording,
  recordingSeconds,
  lastSavedMessage,
  errorMessage,
  onClose,
  onStartRecording,
  onStopRecording,
  onCaptureSnapshot,
}) => {
  const { language } = useI18n();
  const copy = RECORDER_COPY[language] ?? RECORDER_COPY.en;
  const [includeAudio, setIncludeAudio] = useState(true);
  const [hideHud, setHideHud] = useState(true);
  const [bitrateMbps, setBitrateMbps] = useState<number>(10);

  if (!open) return null;

  const fmt = pickSupportedVideoFormat();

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
        className="w-full max-w-md rounded-2xl bg-white border border-slate-200 text-slate-900 shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
            <Video className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{copy.title}</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.closeAria}
            className="h-8 w-8 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 text-slate-600 hover:text-rose-700 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4 bg-white">
          {/* Video Recorder Section */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-display font-bold uppercase tracking-wider text-slate-800">
                {copy.videoTitle}
              </span>
              <span dir="ltr" className="text-[10.5px] font-mono-tabular text-sky-700 font-semibold">
                .{fmt.extension.toUpperCase()} · 30fps
              </span>
            </div>

            <div className="flex flex-col gap-2 text-xs text-slate-700">
              <label className="flex items-center justify-between cursor-pointer">
                <span>{copy.includeAudio}</span>
                <input
                  type="checkbox"
                  checked={includeAudio}
                  disabled={isRecording}
                  onChange={(e) => setIncludeAudio(e.target.checked)}
                  className="accent-sky-600 w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>{copy.hideHud}</span>
                <input
                  type="checkbox"
                  checked={hideHud}
                  disabled={isRecording}
                  onChange={(e) => setHideHud(e.target.checked)}
                  className="accent-sky-600 w-4 h-4"
                />
              </label>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span>{copy.bitrate}</span>
                <div className="flex items-center gap-1" dir="ltr">
                  {[
                    { mbps: 5, label: '720p' },
                    { mbps: 10, label: '1080p' },
                    { mbps: 18, label: 'Ultra' },
                  ].map((opt) => (
                    <button
                      key={opt.mbps}
                      type="button"
                      disabled={isRecording}
                      onClick={() => setBitrateMbps(opt.mbps)}
                      className={`px-2 py-1 rounded text-[10.5px] font-bold border cursor-pointer ${
                        bitrateMbps === opt.mbps
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {isRecording ? (
              <button
                type="button"
                onClick={onStopRecording}
                className="w-full h-10 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-display font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>
                  {copy.stopSave} ({formatRecordingClock(recordingSeconds)})
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onStartRecording({ includeAudio, hideHud, bitrateMbps });
                  onClose();
                }}
                className="w-full h-10 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-display font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <CircleDot className="w-4 h-4" />
                <span>{copy.startRec}</span>
              </button>
            )}
          </div>

          {/* Clean Still Render Section */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-col gap-2.5">
            <span className="text-xs font-display font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5 text-sky-600" />
              <span>{copy.snapshotTitle}</span>
            </span>
            <p className="text-[11px] text-slate-600">{copy.snapshotDesc}</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onCaptureSnapshot(1)}
                className="h-9 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-bold cursor-pointer"
              >
                {copy.hdBtn}
              </button>
              <button
                type="button"
                onClick={() => onCaptureSnapshot(2)}
                className="h-9 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
              >
                {copy.uhdBtn}
              </button>
            </div>
          </div>

          {lastSavedMessage && (
            <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{lastSavedMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {errorMessage}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
