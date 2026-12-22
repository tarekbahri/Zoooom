import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download,
  ListMusic,
  Play,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  COLOR_PALETTES,
  LASER_COLOR_BANKS,
  type CueSnapshot,
} from '../types/stage';
import {
  clampCueFadeSec,
  normalizeCueName,
  parseCueShowFile,
  reorderCueList,
  serializeCueShowFile,
} from '../utils/cueShowFile';
import { sanitizeDownloadName, triggerBlobDownload } from '../utils/showRecorder';

interface CueProgrammerModalProps {
  open: boolean;
  projectName: string;
  cues: readonly CueSnapshot[];
  activeCueId: number | null;
  defaultFadeSec: number;
  onChangeDefaultFadeSec: (sec: number) => void;
  onClose: () => void;
  onLoadCue: (cue: CueSnapshot) => void;
  onSaveCue: (slotId: number, name: string, fadeSec?: number) => void;
  onAddCue: (name: string, fadeSec: number) => void;
  onClearCue: (slotId: number) => void;
  onReplaceCues: (nextCues: CueSnapshot[], nextDefaultFadeSec?: number) => void;
  onGoNextCue: () => void;
  onGoPrevCue: () => void;
}

export const CueProgrammerModal: React.FC<CueProgrammerModalProps> = ({
  open,
  projectName,
  cues,
  activeCueId,
  defaultFadeSec,
  onChangeDefaultFadeSec,
  onClose,
  onLoadCue,
  onSaveCue,
  onAddCue,
  onClearCue,
  onReplaceCues,
  onGoNextCue,
  onGoPrevCue,
}) => {
  const importRef = useRef<HTMLInputElement | null>(null);
  const [newCueName, setNewCueName] = useState('');
  const [newCueFade, setNewCueFade] = useState<number>(defaultFadeSec);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!open) return null;

  const occupiedCount = cues.filter((c) => c.occupied).length;

  const flash = (msg: string) => {
    setFeedback(msg);
  };

  const handleRename = (slotId: number, nextName: string) => {
    const next = cues.map((c) =>
      c.id === slotId ? { ...c, name: nextName } : c
    );
    onReplaceCues(next);
  };

  const handleBlurRename = (slotId: number, rawName: string) => {
    const normalized = normalizeCueName(rawName, slotId);
    const next = cues.map((c) =>
      c.id === slotId ? { ...c, name: normalized } : c
    );
    onReplaceCues(next);
  };

  const handleChangeFade = (slotId: number, rawVal: string) => {
    const parsed = clampCueFadeSec(parseFloat(rawVal), defaultFadeSec);
    const next = cues.map((c) =>
      c.id === slotId ? { ...c, fadeSec: parsed } : c
    );
    onReplaceCues(next);
  };

  const handleMove = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= cues.length) return;
    onReplaceCues(reorderCueList(cues, fromIdx, toIdx));
  };

  const handleExportJson = () => {
    const json = serializeCueShowFile({
      projectName,
      defaultFadeSec,
      cues,
    });
    const base = sanitizeDownloadName(projectName || 'cdbpro-show');
    triggerBlobDownload(
      new Blob([json], { type: 'application/json;charset=utf-8' }),
      `${base}-cues.json`
    );
    flash(`Exported ${occupiedCount} cues to ${base}-cues.json`);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseCueShowFile(text);
      if (!parsed.ok) {
        flash(`Import failed: ${parsed.error}`);
        return;
      }
      onReplaceCues(parsed.cues, parsed.defaultFadeSec);
      flash(`Imported "${parsed.projectName}" (${parsed.occupiedCount} active cues)`);
    } catch {
      flash('Could not read cue show file.');
    }
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const label = normalizeCueName(newCueName, cues.length + 1);
    onAddCue(label, clampCueFadeSec(newCueFade, defaultFadeSec));
    setNewCueName('');
    flash(`Stored "${label}"`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="FOH Cue List & Show Programmer"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[88dvh] rounded-2xl bg-[#0a0f18] border border-cyan-500/30 text-slate-100 shadow-[0_24px_80px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden"
      >
        {/* grandMA3 / BEYOND Dark Hardware Header */}
        <div className="px-4 sm:px-5 py-3 bg-[#0f1624] border-b border-white/10 flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <h2 className="font-display text-sm sm:text-base font-bold tracking-wider uppercase text-white flex items-center gap-2">
              <ListMusic className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>FOH Cue List &amp; Show Programmer</span>
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {occupiedCount} active scene{occupiedCount === 1 ? '' : 's'} · Press{' '}
              <kbd className="px-1 py-0.5 rounded bg-slate-800 border border-slate-600 font-mono-tabular text-[10px] text-cyan-300">
                Space
              </kbd>{' '}
              live for GO / Next Cue
            </p>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={onGoPrevCue}
              aria-label="Previous Cue"
              className="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
            <button
              type="button"
              data-testid="cue-programmer-go-btn"
              onClick={onGoNextCue}
              className="h-8 px-3.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-display font-bold tracking-wider flex items-center gap-1 cursor-pointer shadow-[0_0_16px_rgba(16,185,129,0.35)]"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>GO / NEXT</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Cue Programmer"
              className="h-8 w-8 rounded-lg bg-slate-800 hover:bg-rose-500/20 border border-white/10 text-slate-300 hover:text-rose-300 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Store / Import / Export Bar */}
        <div className="px-4 sm:px-5 py-2.5 bg-[#0d1320] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <form onSubmit={handleAddSubmit} className="flex items-center gap-1.5 flex-1 min-w-[240px]">
            <input
              type="text"
              maxLength={40}
              value={newCueName}
              onChange={(e) => setNewCueName(e.target.value)}
              placeholder="e.g. Cue 1: Intro Wash"
              aria-label="New cue name"
              className="flex-1 min-w-[140px] h-8 px-2.5 rounded-lg bg-[#05080f] border border-white/15 focus:border-cyan-400 text-xs text-white placeholder:text-slate-500 outline-none"
            />
            <label className="flex items-center gap-1 text-[10.5px] text-slate-400 shrink-0">
              <span>Fade</span>
              <input
                type="number"
                min={0}
                max={10}
                step={0.1}
                value={newCueFade}
                onChange={(e) => setNewCueFade(clampCueFadeSec(parseFloat(e.target.value), 1.5))}
                aria-label="New cue fade seconds"
                className="w-14 h-8 px-1.5 rounded-lg bg-[#05080f] border border-white/15 font-mono-tabular text-xs text-cyan-300 text-right outline-none focus:border-cyan-400"
              />
              <span>s</span>
            </label>
            <button
              type="submit"
              data-testid="cue-programmer-add-btn"
              className="h-8 px-3 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Store Look</span>
            </button>
          </form>

          <div className="flex items-center gap-1.5 flex-wrap">
            <label className="flex items-center gap-1 text-[10.5px] text-slate-400 mr-1">
              <span>Default Fade</span>
              <input
                type="number"
                min={0}
                max={10}
                step={0.1}
                value={defaultFadeSec}
                onChange={(e) => onChangeDefaultFadeSec(clampCueFadeSec(parseFloat(e.target.value), 1.5))}
                aria-label="Default fade seconds"
                className="w-14 h-8 px-1.5 rounded-lg bg-[#05080f] border border-white/15 font-mono-tabular text-xs text-amber-300 text-right outline-none focus:border-amber-400"
              />
              <span>s</span>
            </label>
            <button
              type="button"
              data-testid="cue-export-json-btn"
              onClick={handleExportJson}
              className="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              className="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-amber-400" />
              <span>Import JSON</span>
            </button>
            <input
              ref={importRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => void handleImportJson(e)}
            />
          </div>
        </div>

        {feedback && (
          <div className="px-4 sm:px-5 py-1.5 bg-cyan-500/10 border-b border-cyan-500/20 text-[11px] font-medium text-cyan-200">
            {feedback}
          </div>
        )}

        {/* Cue Stack Table */}
        <div className="flex-1 min-h-0 overflow-y-auto console-scroll p-3 sm:p-4 space-y-1.5 bg-[#070b12]">
          {cues.map((cue, idx) => {
            const isActive = cue.occupied && activeCueId === cue.id;
            const swatch = cue.laserColorPalette
              ? LASER_COLOR_BANKS[cue.laserColorPalette]?.primary ?? '#22d3ee'
              : cue.colorPalette === 'custom'
              ? cue.customColor
              : COLOR_PALETTES[cue.colorPalette]?.primary ?? '#22d3ee';
            const fadeVal = cue.fadeSec ?? defaultFadeSec;

            return (
              <div
                key={cue.id}
                className={`px-3 py-2 rounded-xl border flex flex-wrap sm:flex-nowrap items-center gap-2 transition-colors ${
                  isActive
                    ? 'bg-emerald-500/12 border-emerald-400/60 shadow-[0_0_18px_rgba(16,185,129,0.12)]'
                    : cue.occupied
                    ? 'bg-[#0f1624] border-white/10 hover:border-cyan-500/35'
                    : 'bg-[#0a0f18] border-white/5 opacity-75'
                }`}
              >
                <span className="w-7 text-center font-mono-tabular text-xs font-bold text-slate-400 shrink-0">
                  #{cue.id}
                </span>
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: cue.occupied ? swatch : '#334155' }}
                />

                <input
                  type="text"
                  maxLength={40}
                  value={cue.name}
                  onChange={(e) => handleRename(cue.id, e.target.value)}
                  onBlur={(e) => handleBlurRename(cue.id, e.target.value)}
                  aria-label={`Cue ${cue.id} name`}
                  className="flex-1 min-w-[140px] h-7 px-2 rounded-md bg-transparent hover:bg-black/30 focus:bg-[#05080f] border border-transparent focus:border-cyan-400/60 text-xs font-semibold text-white outline-none"
                />

                <span className="hidden md:inline-block text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-black/40 border border-white/10 text-slate-300 uppercase shrink-0">
                  {cue.occupied ? cue.laserPattern.replace(/_/g, ' ') : 'EMPTY'}
                </span>

                <label className="flex items-center gap-1 text-[10.5px] text-slate-400 shrink-0">
                  <span>Fade</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step={0.1}
                    value={fadeVal}
                    onChange={(e) => handleChangeFade(cue.id, e.target.value)}
                    aria-label={`Cue ${cue.id} fade seconds`}
                    className="w-12 h-7 px-1 rounded bg-[#05080f] border border-white/15 font-mono-tabular text-[11px] text-cyan-300 text-right outline-none focus:border-cyan-400"
                  />
                  <span>s</span>
                </label>

                <div className="flex items-center gap-1 shrink-0 ms-auto">
                  <button
                    type="button"
                    onClick={() => onLoadCue(cue)}
                    disabled={!cue.occupied}
                    title={`Fire ${cue.name}`}
                    className={`h-7 px-2 rounded-md text-[10.5px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                      isActive
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/40 text-cyan-200'
                    }`}
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>{isActive ? 'LIVE' : 'GO'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSaveCue(cue.id, cue.name, fadeVal);
                      flash(`Updated Cue #${cue.id} "${cue.name}"`);
                    }}
                    title="Overwrite with current console look"
                    aria-label={`Overwrite Cue ${cue.id}`}
                    className="h-7 w-7 rounded-md bg-slate-800 hover:bg-violet-500/30 border border-white/10 text-violet-300 flex items-center justify-center cursor-pointer"
                  >
                    <Save className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMove(idx, idx - 1)}
                    disabled={idx === 0}
                    aria-label={`Move Cue ${cue.id} up`}
                    className="h-7 w-6 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-25 border border-white/10 text-slate-300 flex items-center justify-center cursor-pointer"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMove(idx, idx + 1)}
                    disabled={idx === cues.length - 1}
                    aria-label={`Move Cue ${cue.id} down`}
                    className="h-7 w-6 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-25 border border-white/10 text-slate-300 flex items-center justify-center cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClearCue(cue.id);
                      flash(`Cleared Cue #${cue.id}`);
                    }}
                    disabled={!cue.occupied}
                    aria-label={`Clear Cue ${cue.id}`}
                    className="h-7 w-7 rounded-md bg-slate-800 hover:bg-rose-500/25 disabled:opacity-25 border border-white/10 text-rose-300 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
