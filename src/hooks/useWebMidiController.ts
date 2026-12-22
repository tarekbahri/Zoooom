import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { ConsoleState } from '../types/stage';
import {
  DEFAULT_MIDI_BINDINGS,
  formatMidiAddress,
  isWebMidiSupported,
  loadStoredMidiBindings,
  matchMidiBinding,
  midiCcToNormalized,
  parseMidiMessage,
  saveStoredMidiBindings,
  type MidiBinding,
  type MidiTargetAction,
} from '../utils/midiController';

export interface UseWebMidiControllerParams {
  consoleStateRef: RefObject<ConsoleState>;
  handleLiveConsoleChange: (patch: Partial<ConsoleState>) => void;
  handleChangeConsole: (patch: Partial<ConsoleState>) => void;
  handleTogglePower: () => void;
  triggerMomentaryBurst: (
    field: 'flamesBurst' | 'cryoBurst' | 'sparksBurst',
    durationMs?: number
  ) => void;
  handleGoCueStep: (dir: 1 | -1) => void;
  handleToggleAutoDj: () => void | Promise<void>;
  flashStatus: (msg: string, durationMs?: number) => void;
}

export function useWebMidiController({
  consoleStateRef,
  handleLiveConsoleChange,
  handleChangeConsole,
  handleTogglePower,
  triggerMomentaryBurst,
  handleGoCueStep,
  handleToggleAutoDj,
  flashStatus,
}: UseWebMidiControllerParams) {
  const [midiOpen, setMidiOpen] = useState<boolean>(false);
  const [midiConnected, setMidiConnected] = useState<boolean>(false);
  const [midiDevices, setMidiDevices] = useState<string[]>([]);
  const [midiError, setMidiError] = useState<string | null>(null);
  const [midiBindings, setMidiBindings] = useState<MidiBinding[]>(() =>
    loadStoredMidiBindings()
  );
  const [midiLearningAction, setMidiLearningAction] = useState<MidiTargetAction | null>(null);
  const [lastMidiLabel, setLastMidiLabel] = useState<string | null>(null);

  const midiBindingsRef = useRef<MidiBinding[]>(midiBindings);
  midiBindingsRef.current = midiBindings;
  const midiLearningRef = useRef<MidiTargetAction | null>(midiLearningAction);
  midiLearningRef.current = midiLearningAction;
  const strobeTestTimerRef = useRef<number | null>(null);

  useEffect(() => {
    saveStoredMidiBindings(midiBindings);
  }, [midiBindings]);

  useEffect(() => {
    return () => {
      if (strobeTestTimerRef.current !== null) {
        window.clearTimeout(strobeTestTimerRef.current);
      }
    };
  }, []);

  const runMidiAction = useCallback(
    (action: MidiTargetAction, valueNorm: number, isRelease = false) => {
      const curr = consoleStateRef.current;
      switch (action) {
        case 'master_dimmer':
          handleLiveConsoleChange({ masterDimmer: valueNorm });
          break;
        case 'beam_spread':
          handleLiveConsoleChange({ beamSpread: valueNorm });
          break;
        case 'movement_speed':
          handleLiveConsoleChange({ movementSpeed: valueNorm });
          break;
        case 'haze_density':
          handleLiveConsoleChange({ hazeDensity: valueNorm });
          break;
        case 'bloom_strength':
          handleLiveConsoleChange({ bloomStrength: valueNorm });
          break;
        case 'led_brightness':
          handleLiveConsoleChange({ ledBrightness: valueNorm });
          break;
        case 'blackout_toggle':
          if (!isRelease) handleTogglePower();
          break;
        case 'strobe_hold':
          handleChangeConsole({ masterPower: true, manualStrobeHold: !isRelease });
          break;
        case 'fireworks':
          if (!isRelease) {
            handleChangeConsole({
              masterPower: true,
              fireworksSeq: (curr.fireworksSeq ?? 0) + 1,
            });
          }
          break;
        case 'pyro_burst':
          if (!isRelease) triggerMomentaryBurst('flamesBurst', 1400);
          break;
        case 'cryo_burst':
          if (!isRelease) triggerMomentaryBurst('cryoBurst', 1400);
          break;
        case 'streamers':
          if (!isRelease) {
            handleChangeConsole({
              masterPower: true,
              streamersSeq: (curr.streamersSeq ?? 0) + 1,
            });
          }
          break;
        case 'confetti':
          if (!isRelease) {
            triggerMomentaryBurst('sparksBurst', 1400);
            handleChangeConsole({
              masterPower: true,
              streamersSeq: (curr.streamersSeq ?? 0) + 1,
            });
          }
          break;
        case 'waterfall_toggle':
          if (!isRelease) {
            handleChangeConsole({
              masterPower: true,
              waterfallPyroActive: !curr.waterfallPyroActive,
            });
          }
          break;
        case 'cue_go_next':
          if (!isRelease) handleGoCueStep(1);
          break;
        case 'auto_dj_toggle':
          if (!isRelease) void handleToggleAutoDj();
          break;
      }
    },
    [
      consoleStateRef,
      handleLiveConsoleChange,
      handleChangeConsole,
      handleTogglePower,
      triggerMomentaryBurst,
      handleGoCueStep,
      handleToggleAutoDj,
    ]
  );

  const runMidiActionRef = useRef(runMidiAction);
  runMidiActionRef.current = runMidiAction;

  const handleConnectMidi = useCallback(async () => {
    setMidiError(null);
    if (!isWebMidiSupported()) {
      setMidiError('Web MIDI API requires Chrome, Edge, or Opera over HTTPS/localhost.');
      return;
    }
    try {
      const nav = navigator as Navigator & {
        requestMIDIAccess: () => Promise<{
          inputs: Map<
            string,
            {
              name?: string | null;
              onmidimessage: ((ev: { data: Uint8Array | null }) => void) | null;
            }
          >;
          onstatechange: (() => void) | null;
        }>;
      };
      const access = await nav.requestMIDIAccess();

      const bindInputs = () => {
        const names: string[] = [];
        access.inputs.forEach((input) => {
          names.push(input.name || 'USB MIDI Controller');
          input.onmidimessage = (ev) => {
            if (!ev.data) return;
            const parsed = parseMidiMessage(ev.data);
            if (!parsed) return;
            setLastMidiLabel(
              `${formatMidiAddress({
                kind: parsed.kind === 'cc' ? 'cc' : 'note',
                channel: parsed.channel,
                control: parsed.control,
              })} = ${parsed.value}`
            );

            const learnTarget = midiLearningRef.current;
            if (learnTarget && (parsed.kind === 'cc' || parsed.kind === 'note_on')) {
              setMidiBindings((prev) =>
                prev.map((b) =>
                  b.action === learnTarget
                    ? {
                        ...b,
                        kind: parsed.kind === 'cc' ? 'cc' : 'note',
                        channel: parsed.channel,
                        control: parsed.control,
                      }
                    : b
                )
              );
              setMidiLearningAction(null);
              flashStatus(`MIDI learned → ${learnTarget.replace(/_/g, ' ')}`);
              return;
            }

            const matched = matchMidiBinding(midiBindingsRef.current, parsed);
            if (!matched) return;
            if (matched.mode === 'fader') {
              runMidiActionRef.current(matched.action, midiCcToNormalized(parsed.value), false);
            } else if (matched.mode === 'hold') {
              const released =
                parsed.kind === 'note_off' || (parsed.kind === 'cc' && parsed.value < 64);
              runMidiActionRef.current(matched.action, released ? 0 : 1, released);
            } else if (
              parsed.kind === 'note_on' ||
              (parsed.kind === 'cc' && parsed.value >= 64)
            ) {
              runMidiActionRef.current(matched.action, 1, false);
            }
          };
        });
        setMidiDevices(names);
        setMidiConnected(true);
      };

      bindInputs();
      access.onstatechange = bindInputs;
      flashStatus('Web MIDI ready — move a fader or press a pad');
    } catch (err) {
      setMidiError(err instanceof Error ? err.message : 'MIDI permission denied.');
    }
  }, [flashStatus]);

  const resetMidiBindings = useCallback(() => {
    setMidiBindings(DEFAULT_MIDI_BINDINGS.map((b) => ({ ...b })));
    setMidiLearningAction(null);
    flashStatus('MIDI mappings reset to defaults');
  }, [flashStatus]);

  const testMidiAction = useCallback(
    (action: MidiTargetAction) => {
      if (action === 'strobe_hold') {
        runMidiAction(action, 1, false);
        if (strobeTestTimerRef.current !== null) {
          window.clearTimeout(strobeTestTimerRef.current);
        }
        strobeTestTimerRef.current = window.setTimeout(() => {
          strobeTestTimerRef.current = null;
          runMidiAction(action, 0, true);
        }, 650);
      } else {
        runMidiAction(action, 0.85, false);
      }
      flashStatus(`Tested MIDI: ${action.replace(/_/g, ' ')}`);
    },
    [runMidiAction, flashStatus]
  );

  return {
    midiOpen,
    setMidiOpen,
    midiConnected,
    midiDevices,
    midiError,
    midiBindings,
    midiLearningAction,
    setMidiLearningAction,
    lastMidiLabel,
    handleConnectMidi,
    resetMidiBindings,
    testMidiAction,
  };
}
