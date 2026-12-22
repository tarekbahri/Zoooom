import React, { useEffect, useState } from 'react';
import { Monitor, Radio, Sliders, Smartphone, Wifi, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { DualConnectionStatus, DualScreenRole } from '../sync/DualScreenPeer';

interface DualScreenModalProps {
  open: boolean;
  role: DualScreenRole;
  status: DualConnectionStatus;
  roomCode: string;
  error: string | null;
  onClose: () => void;
  onStartDisplay: () => void;
  onConnectController: (code: string) => void;
  onDisconnect: () => void;
}

export const DualScreenModal: React.FC<DualScreenModalProps> = ({
  open,
  role,
  status,
  roomCode,
  error,
  onClose,
  onStartDisplay,
  onConnectController,
  onDisconnect,
}) => {
  const { t } = useI18n();
  const [inputCode, setInputCode] = useState('');

  useEffect(() => {
    if (open && role === 'controller' && roomCode) {
      setInputCode(roomCode);
    }
  }, [open, role, roomCode]);

  if (!open) return null;

  const isBusy = status === 'initializing' || status === 'connecting';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConnectController(inputCode);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Dual-Screen Link"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 text-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-sky-600" />
            <h2 className="font-display text-sm sm:text-base font-bold tracking-wide text-slate-900">
              {t.dualTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white hover:bg-slate-200 border border-slate-200 text-slate-600 hover:text-slate-900 cursor-pointer"
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 bg-white">
          <p className="text-xs text-slate-600 leading-relaxed">{t.dualDesc}</p>

          {error && (
            <div
              role="alert"
              className={`p-2.5 rounded-xl border text-xs ${
                status === 'connecting'
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Mode A: Stage Display (iPhone Receiver) */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-sky-700 font-display text-sm font-bold">
                  <Monitor className="w-4 h-4" />
                  <span>Stage Display</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-600 leading-snug">
                  iPhone Receiver. Acts as a full-screen 3D Builder Monitor (live remote cursor) and
                  Live Show Display with a 4-digit Room Code.
                </p>
              </div>

              <button
                type="button"
                data-testid="dual-start-display-btn"
                onClick={onStartDisplay}
                disabled={isBusy}
                className="w-full py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Radio className="w-3.5 h-3.5" />
                <span>{status === 'initializing' ? '...' : t.dualStartDisplay}</span>
              </button>
            </div>

            {/* Mode B: Remote Controller (Huawei Sender) */}
            <form
              onSubmit={handleSubmit}
              className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2 text-amber-700 font-display text-sm font-bold">
                  <Sliders className="w-4 h-4" />
                  <span>Remote Controller</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-600 leading-snug">
                  Huawei Sender. Landscape PC Trackpad (2-finger zoom), Shortcut Keyboard &amp;
                  Components Deck for building, plus Pro Live Lighting Console.
                </p>
              </div>

              <div className="space-y-2">
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={4}
                  value={inputCode}
                  onChange={(e) => setInputCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="4-digit code (e.g. 5924)"
                  aria-label="4-digit Room Code"
                  className="w-full h-10 px-3 rounded-xl bg-white border border-slate-300 text-center font-mono-tabular text-base font-bold tracking-[0.3em] text-slate-900 placeholder:text-slate-400 placeholder:text-xs placeholder:tracking-normal outline-none focus:border-amber-500"
                />
                <button
                  type="submit"
                  data-testid="dual-connect-btn"
                  disabled={inputCode.length !== 4 || isBusy}
                  className="w-full py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Wifi className="w-3.5 h-3.5" />
                  <span>{status === 'connecting' ? '...' : t.dualConnect}</span>
                </button>
              </div>
            </form>
          </div>

          {role !== 'none' && (
            <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
              <span className="text-xs text-slate-600 font-mono-tabular">
                Active: {role === 'display' ? 'Stage Display' : 'Remote Controller'} · Room{' '}
                {roomCode || '----'} ({status})
              </span>
              <button
                type="button"
                onClick={onDisconnect}
                className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-xs font-semibold text-rose-700 cursor-pointer"
              >
                {isBusy ? 'Cancel' : 'Disconnect'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
