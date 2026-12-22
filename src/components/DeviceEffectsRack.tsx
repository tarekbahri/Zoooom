import React, { useMemo } from 'react';
import {
  Activity,
  CloudFog,
  Flame,
  Gauge,
  Power,
  Sparkles,
  Sun,
  Wind,
  Zap,
} from 'lucide-react';
import {
  LASER_COLOR_BANKS,
  type ConsoleState,
  type LaserColorBankId,
  type MovementPreset,
} from '../types/stage';
import { ESSENTIAL_LASER_PATTERNS } from '../stage/laserPatterns';

interface DeviceEffectsRackProps {
  consoleState: ConsoleState;
  bpm: number;
  isPlaying: boolean;
  onPatchConsole: (patch: Partial<ConsoleState>) => void;
}

const RACK_LASER_COLORS: LaserColorBankId[] = [
  'cyber_cyan',
  'toxic_green',
  'crimson_red',
  'royal_blue',
  'uv_purple',
  'gold',
  'white',
];

const RACK_MOVEMENTS: Array<{ id: MovementPreset; label: string }> = [
  { id: 'sweep', label: 'SWP' },
  { id: 'circle', label: 'CIR' },
  { id: 'tilt_wave', label: 'WAV' },
  { id: 'strobe_blast', label: 'BST' },
  { id: 'center_focus', label: 'CTR' },
];

/**
 * Horizontal Ableton Live 12–inspired dark modular Device / Effects Rack.
 * Every control is live-wired to CDBPRO's ConsoleState via onPatchConsole.
 */
export const DeviceEffectsRack: React.FC<DeviceEffectsRackProps> = ({
  consoleState,
  bpm,
  isPlaying,
  onPatchConsole,
}) => {
  const meterBars = useMemo(() => {
    const dim = consoleState.masterPower ? consoleState.masterDimmer : 0;
    const spd = consoleState.movementSpeed ?? 0.45;
    const haze = consoleState.hazeDensity ?? 0.4;
    const led = consoleState.ledBrightness ?? 0.85;
    return [
      { label: 'DIM', value: dim, color: '#00E5FF' },
      { label: 'LSR', value: consoleState.masterPower ? Math.min(1, dim * 0.92 + 0.08) : 0, color: '#22D3EE' },
      { label: 'MOV', value: consoleState.masterPower ? spd : 0, color: '#FFAB00' },
      { label: 'HAZ', value: haze, color: '#B8FF6B' },
      { label: 'LED', value: consoleState.masterPower ? led : 0, color: '#4ADE80' },
      { label: 'STR', value: consoleState.manualStrobeHold ? 1 : consoleState.chopShutter ? 0.65 : 0.08, color: '#FF6B8A' },
    ];
  }, [consoleState]);

  const DeviceShell: React.FC<{
    title: string;
    active: boolean;
    accent?: 'cyan' | 'amber';
    icon: React.ReactNode;
    onToggle?: () => void;
    widthClass?: string;
    children: React.ReactNode;
  }> = ({ title, active, accent = 'cyan', icon, onToggle, widthClass = 'w-[200px]', children }) => (
    <div
      className={`${widthClass} shrink-0 h-full bg-[#303030] border border-[#3A3A3A] flex flex-col overflow-hidden`}
    >
      <div className="h-[22px] px-2 bg-[#262626] border-b border-[#3A3A3A] flex items-center justify-between gap-1.5 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onToggle}
            aria-pressed={active}
            title={onToggle ? `Toggle ${title}` : title}
            className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
              onToggle ? 'cursor-pointer' : 'cursor-default'
            } ${
              active
                ? accent === 'amber'
                  ? 'bg-[#FFAB00] border-[#FFE082] shadow-[0_0_8px_rgba(255,171,0,0.85)]'
                  : 'bg-[#00E5FF] border-[#80F3FF] shadow-[0_0_8px_rgba(0,229,255,0.85)]'
                : 'bg-[#1a1a1a] border-[#525252]'
            }`}
          />
          <span className="text-[10px] font-bold tracking-wide text-[#f0f0f0] truncate uppercase">
            {title}
          </span>
        </div>
        <span className="text-[#9e9e9e] shrink-0">{icon}</span>
      </div>
      <div className="flex-1 min-h-0 p-2 flex flex-col justify-between gap-1.5 text-[10px] text-[#e5e5e5]">
        {children}
      </div>
    </div>
  );

  return (
    <div
      data-testid="device-effects-rack"
      className="h-full w-full bg-[#262626] p-1.5 flex items-stretch gap-1.5 overflow-x-auto console-scroll"
      dir="ltr"
    >
      {/* 1. Master Output / Power Device */}
      <DeviceShell
        title="Master Output"
        active={consoleState.masterPower}
        accent="amber"
        icon={<Power className="w-3 h-3" />}
        onToggle={() => onPatchConsole({ masterPower: !consoleState.masterPower })}
        widthClass="w-[188px]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[9.5px] uppercase text-[#a3a3a3]">Dimmer</span>
          <span className="abl-tabular text-[11px] font-bold text-[#00E5FF]">
            {Math.round(consoleState.masterDimmer * 100)}%
          </span>
        </div>
        <input
          type="range"
          aria-label="Rack Master Dimmer"
          min={0}
          max={1}
          step={0.01}
          value={consoleState.masterDimmer}
          onChange={(e) => onPatchConsole({ masterDimmer: Number(e.target.value) })}
          className="abl-fader w-full h-4"
        />
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => onPatchConsole({ masterPower: !consoleState.masterPower })}
            title="Toggle Master Power (Arm Live Output / Blackout)"
            className={`h-6 rounded-[2px] border text-[9.5px] font-bold uppercase cursor-pointer transition-colors ${
              consoleState.masterPower
                ? 'bg-[#FFAB00] border-[#FFE082] text-[#111111]'
                : 'bg-[#1f1f1f] border-[#444444] text-[#b5b5b5] hover:border-[#FFAB00] hover:text-[#FFAB00]'
            }`}
          >
            {consoleState.masterPower ? 'Live ON' : 'Blackout'}
          </button>
          <button
            type="button"
            onClick={() => onPatchConsole({ laserOverdriveHold: !consoleState.laserOverdriveHold })}
            className={`h-6 rounded-[2px] border text-[9.5px] font-bold uppercase cursor-pointer transition-colors ${
              consoleState.laserOverdriveHold
                ? 'bg-[#00E5FF] border-[#80F3FF] text-[#111111]'
                : 'bg-[#1f1f1f] border-[#444444] text-[#b5b5b5] hover:bg-[#383838]'
            }`}
          >
            Drive
          </button>
        </div>
        <div className="flex items-center justify-between text-[9px] text-[#9e9e9e] abl-tabular border-t border-[#3a3a3a] pt-1">
          <span>CLOCK</span>
          <span className={isPlaying ? 'text-[#00E5FF] font-bold' : 'text-[#d4d4d4]'}>
            {Math.round(bpm)} BPM {isPlaying ? 'RUN' : 'IDLE'}
          </span>
        </div>
      </DeviceShell>

      {/* 2. Beam & Mover Dynamics */}
      <DeviceShell
        title="Beam Dynamics"
        active={consoleState.masterPower}
        accent="cyan"
        icon={<Gauge className="w-3 h-3" />}
        widthClass="w-[218px]"
      >
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[9px] uppercase text-[#a3a3a3]">Move Speed</span>
            <span className="abl-tabular text-[10px] font-bold text-[#00E5FF]">
              {Math.round((consoleState.movementSpeed ?? 0.45) * 100)}%
            </span>
          </div>
          <input
            type="range"
            aria-label="Rack Movement Speed"
            min={0.05}
            max={1}
            step={0.01}
            value={consoleState.movementSpeed ?? 0.45}
            onChange={(e) => onPatchConsole({ movementSpeed: Number(e.target.value) })}
            className="abl-fader w-full h-3.5"
          />
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[9px] uppercase text-[#a3a3a3]">Beam Spread</span>
            <span className="abl-tabular text-[10px] font-bold text-[#FFAB00]">
              {Math.round((consoleState.beamSpread ?? 0.5) * 100)}%
            </span>
          </div>
          <input
            type="range"
            aria-label="Rack Beam Spread"
            min={0}
            max={1}
            step={0.01}
            value={consoleState.beamSpread ?? 0.5}
            onChange={(e) => onPatchConsole({ beamSpread: Number(e.target.value) })}
            className="abl-fader abl-fader-amber w-full h-3.5"
          />
        </div>
        <div className="grid grid-cols-5 gap-0.5 pt-0.5">
          {RACK_MOVEMENTS.map((m) => {
            const active = consoleState.movementPreset === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onPatchConsole({ movementPreset: m.id })}
                className={`h-5 rounded-[2px] border text-[8.5px] font-bold cursor-pointer ${
                  active
                    ? 'bg-[#00E5FF] border-[#80F3FF] text-[#111111]'
                    : 'bg-[#1e1e1e] border-[#424242] text-[#bdbdbd] hover:bg-[#3a3a3a]'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </DeviceShell>

      {/* 3. Laser Scan Engine */}
      <DeviceShell
        title="Laser Scan Engine"
        active={consoleState.masterPower}
        accent="cyan"
        icon={<Zap className="w-3 h-3" />}
        widthClass="w-[238px]"
      >
        <div className="grid grid-cols-4 gap-0.5">
          {ESSENTIAL_LASER_PATTERNS.slice(0, 8).map((pat, idx) => {
            const active = consoleState.laserPattern === pat.id;
            return (
              <button
                key={pat.id}
                type="button"
                title={pat.label}
                onClick={() => onPatchConsole({ laserPattern: pat.id })}
                className={`h-5 rounded-[2px] border text-[8.5px] abl-tabular font-bold cursor-pointer ${
                  active
                    ? 'bg-[#00E5FF] border-[#80F3FF] text-[#111111]'
                    : 'bg-[#1e1e1e] border-[#424242] text-[#c4c4c4] hover:bg-[#3b3b3b]'
                }`}
              >
                P{idx + 1}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1 pt-0.5">
          {RACK_LASER_COLORS.map((cid) => {
            const hex = LASER_COLOR_BANKS[cid]?.primary ?? '#00E5FF';
            const active = consoleState.laserColorPalette === cid;
            return (
              <button
                key={cid}
                type="button"
                title={cid.replace(/_/g, ' ')}
                aria-label={`Laser color ${cid}`}
                onClick={() => onPatchConsole({ laserColorPalette: cid })}
                style={{ backgroundColor: hex }}
                className={`flex-1 h-4 rounded-[2px] border cursor-pointer ${
                  active ? 'border-white ring-1 ring-[#00E5FF]' : 'border-[#111111]'
                }`}
              />
            );
          })}
        </div>
        <div className="flex items-center justify-between text-[9px] text-[#9e9e9e] abl-tabular">
          <span>ROTATION</span>
          <input
            type="range"
            aria-label="Rack Pattern Rotation"
            min={0}
            max={1}
            step={0.01}
            value={consoleState.patternRotate ?? 0}
            onChange={(e) => onPatchConsole({ patternRotate: Number(e.target.value) })}
            className="abl-fader w-28 h-3"
          />
        </div>
      </DeviceShell>

      {/* 4. Strobe & Pyro Gate */}
      <DeviceShell
        title="Strobe & Pyro Gate"
        active={Boolean(
          consoleState.manualStrobeHold ||
            consoleState.chopShutter ||
            consoleState.flamesBurst ||
            consoleState.cryoBurst
        )}
        accent="amber"
        icon={<Flame className="w-3 h-3" />}
        widthClass="w-[214px]"
      >
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => onPatchConsole({ manualStrobeHold: !consoleState.manualStrobeHold })}
            className={`h-7 rounded-[2px] border text-[9.5px] font-bold uppercase cursor-pointer ${
              consoleState.manualStrobeHold
                ? 'bg-[#FFAB00] border-[#FFE082] text-[#111111]'
                : 'bg-[#1e1e1e] border-[#424242] text-[#d4d4d4] hover:bg-[#3a3a3a]'
            }`}
          >
            Strobe
          </button>
          <button
            type="button"
            onClick={() => onPatchConsole({ chopShutter: !consoleState.chopShutter })}
            className={`h-7 rounded-[2px] border text-[9.5px] font-bold uppercase cursor-pointer ${
              consoleState.chopShutter
                ? 'bg-[#00E5FF] border-[#80F3FF] text-[#111111]'
                : 'bg-[#1e1e1e] border-[#424242] text-[#d4d4d4] hover:bg-[#3a3a3a]'
            }`}
          >
            Chop
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => onPatchConsole({ flamesBurst: !consoleState.flamesBurst })}
            className={`h-7 rounded-[2px] border text-[9px] font-bold flex items-center justify-center gap-0.5 cursor-pointer ${
              consoleState.flamesBurst
                ? 'bg-[#ff6b4a] border-[#ff9b85] text-[#111111]'
                : 'bg-[#1e1e1e] border-[#424242] text-[#ffb199] hover:bg-[#3a3a3a]'
            }`}
          >
            <Flame className="w-2.5 h-2.5" />
            <span>Fire</span>
          </button>
          <button
            type="button"
            onClick={() => onPatchConsole({ cryoBurst: !consoleState.cryoBurst })}
            className={`h-7 rounded-[2px] border text-[9px] font-bold flex items-center justify-center gap-0.5 cursor-pointer ${
              consoleState.cryoBurst
                ? 'bg-[#00E5FF] border-[#80F3FF] text-[#111111]'
                : 'bg-[#1e1e1e] border-[#424242] text-[#8eeeff] hover:bg-[#3a3a3a]'
            }`}
          >
            <Wind className="w-2.5 h-2.5" />
            <span>Cryo</span>
          </button>
          <button
            type="button"
            onClick={() => onPatchConsole({ sparksBurst: !consoleState.sparksBurst })}
            className={`h-7 rounded-[2px] border text-[9px] font-bold flex items-center justify-center gap-0.5 cursor-pointer ${
              consoleState.sparksBurst
                ? 'bg-[#FFAB00] border-[#FFE082] text-[#111111]'
                : 'bg-[#1e1e1e] border-[#424242] text-[#ffd470] hover:bg-[#3a3a3a]'
            }`}
          >
            <Sparkles className="w-2.5 h-2.5" />
            <span>Spk</span>
          </button>
        </div>
      </DeviceShell>

      {/* 5. Atmos Haze & Bloom */}
      <DeviceShell
        title="Atmos Haze / Bloom"
        active={(consoleState.hazeDensity ?? 0) > 0.05 || (consoleState.bloomStrength ?? 0) > 0.05}
        accent="cyan"
        icon={<CloudFog className="w-3 h-3" />}
        widthClass="w-[214px]"
      >
        <div className="space-y-0.5">
          <div className="flex justify-between">
            <span className="text-[9px] uppercase text-[#a3a3a3]">Haze</span>
            <span className="abl-tabular text-[10px] font-bold text-[#B8FF6B]">
              {Math.round((consoleState.hazeDensity ?? 0.4) * 100)}%
            </span>
          </div>
          <input
            type="range"
            aria-label="Rack Haze Density"
            min={0}
            max={1}
            step={0.01}
            value={consoleState.hazeDensity ?? 0.4}
            onChange={(e) => onPatchConsole({ hazeDensity: Number(e.target.value) })}
            className="abl-fader w-full h-3.5"
          />
        </div>
        <div className="space-y-0.5">
          <div className="flex justify-between">
            <span className="text-[9px] uppercase text-[#a3a3a3]">Bloom</span>
            <span className="abl-tabular text-[10px] font-bold text-[#00E5FF]">
              {Math.round((consoleState.bloomStrength ?? 0.65) * 100)}%
            </span>
          </div>
          <input
            type="range"
            aria-label="Rack Bloom Strength"
            min={0}
            max={1}
            step={0.01}
            value={consoleState.bloomStrength ?? 0.65}
            onChange={(e) => onPatchConsole({ bloomStrength: Number(e.target.value) })}
            className="abl-fader w-full h-3.5"
          />
        </div>
        <div className="space-y-0.5">
          <div className="flex justify-between items-center">
            <span className="text-[9px] uppercase text-[#a3a3a3] flex items-center gap-1">
              <Sun className="w-2.5 h-2.5" /> LED Wall
            </span>
            <span className="abl-tabular text-[10px] font-bold text-[#FFAB00]">
              {Math.round((consoleState.ledBrightness ?? 0.85) * 100)}%
            </span>
          </div>
          <input
            type="range"
            aria-label="Rack LED Brightness"
            min={0}
            max={1}
            step={0.01}
            value={consoleState.ledBrightness ?? 0.85}
            onChange={(e) => onPatchConsole({ ledBrightness: Number(e.target.value) })}
            className="abl-fader abl-fader-amber w-full h-3.5"
          />
        </div>
      </DeviceShell>

      {/* 6. Output Meters Bus */}
      <DeviceShell
        title="DMX Output Meters"
        active={consoleState.masterPower}
        accent="cyan"
        icon={<Activity className="w-3 h-3" />}
        widthClass="w-[166px]"
      >
        <div className="flex-1 min-h-0 flex items-end justify-between gap-1.5 bg-[#1b1b1b] border border-[#3a3a3a] px-2 py-1.5">
          {meterBars.map((bar) => (
            <div key={bar.label} className="flex-1 h-full flex flex-col items-center justify-end gap-1">
              <div className="w-full flex-1 bg-[#111111] border border-[#2d2d2d] flex items-end overflow-hidden">
                <div
                  className="w-full transition-all duration-100"
                  style={{
                    height: `${Math.max(4, Math.round(bar.value * 100))}%`,
                    background: `linear-gradient(to top, #16a34a 0%, #84cc16 60%, ${bar.color} 100%)`,
                  }}
                />
              </div>
              <span className="text-[7.5px] abl-tabular font-bold text-[#a3a3a3] leading-none">
                {bar.label}
              </span>
            </div>
          ))}
        </div>
      </DeviceShell>
    </div>
  );
};
