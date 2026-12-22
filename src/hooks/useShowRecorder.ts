import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { AudioEngine } from '../audio/AudioEngine';
import type { StageCanvasHandle } from '../stage/StageCanvas';
import {
  sanitizeDownloadName,
  startCanvasShowRecording,
  triggerBlobDownload,
  type ActiveRecordingHandle,
} from '../utils/showRecorder';

export interface UseShowRecorderParams {
  stageCanvasHandleRef: RefObject<StageCanvasHandle | null>;
  audioEngine: AudioEngine;
  activeProjectName: string;
  hudHidden: boolean;
  setHudHidden: (hidden: boolean) => void;
  flashStatus: (msg: string, durationMs?: number) => void;
}

export function useShowRecorder({
  stageCanvasHandleRef,
  audioEngine,
  activeProjectName,
  hudHidden,
  setHudHidden,
  flashStatus,
}: UseShowRecorderParams) {
  const [recorderOpen, setRecorderOpen] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [recorderLastMsg, setRecorderLastMsg] = useState<string | null>(null);
  const [recorderError, setRecorderError] = useState<string | null>(null);

  const activeRecordingRef = useRef<ActiveRecordingHandle | null>(null);
  const recordingHudRestoreRef = useRef<boolean>(false);

  useEffect(() => {
    if (!isRecording) return undefined;
    const iv = window.setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(iv);
  }, [isRecording]);

  const handleStartRecording = useCallback(
    (opts: { includeAudio: boolean; hideHud: boolean; bitrateMbps: number }) => {
      setRecorderError(null);
      setRecorderLastMsg(null);
      const canvas = stageCanvasHandleRef.current?.getCanvas() ?? null;
      if (!canvas) {
        setRecorderError('Open 3D Builder or FX Setup view so the 3D stage canvas is visible.');
        return;
      }
      try {
        const audioStream = opts.includeAudio ? audioEngine.getOutboundStream() : null;
        const handle = startCanvasShowRecording({
          canvas,
          audioStream,
          fps: 30,
          videoBitsPerSecond: opts.bitrateMbps * 1_000_000,
          projectName: activeProjectName || 'beyond3d-show',
        });
        activeRecordingRef.current = handle;
        setRecordingSeconds(0);
        setIsRecording(true);
        setRecorderOpen(false);
        if (opts.hideHud && !hudHidden) {
          recordingHudRestoreRef.current = true;
          setHudHidden(true);
        } else {
          recordingHudRestoreRef.current = false;
        }
        flashStatus(`Recording (${handle.extension.toUpperCase()}) started`);
      } catch (err) {
        setRecorderError(err instanceof Error ? err.message : 'Unable to start recording.');
      }
    },
    [stageCanvasHandleRef, audioEngine, activeProjectName, hudHidden, setHudHidden, flashStatus]
  );

  const handleStopRecording = useCallback(async () => {
    const active = activeRecordingRef.current;
    activeRecordingRef.current = null;
    setIsRecording(false);
    if (recordingHudRestoreRef.current) {
      recordingHudRestoreRef.current = false;
      setHudHidden(false);
    }
    if (!active) return;
    try {
      const result = await active.stop();
      triggerBlobDownload(result.blob, result.filename);
      setRecorderLastMsg(`Saved ${result.filename}`);
      flashStatus(`Saved video: ${result.filename}`);
    } catch (err) {
      setRecorderError(err instanceof Error ? err.message : 'Failed to save video file.');
    }
  }, [setHudHidden, flashStatus]);

  const handleCaptureSnapshot = useCallback(
    async (scale: 1 | 2) => {
      setRecorderError(null);
      const handle = stageCanvasHandleRef.current;
      if (!handle) {
        setRecorderError('Open 3D Builder or FX Setup view to render a snapshot.');
        return;
      }
      try {
        const dataUrl = await handle.captureSnapshot(scale);
        if (!dataUrl) {
          setRecorderError('Snapshot capture returned empty frame.');
          return;
        }
        const a = document.createElement('a');
        const base = sanitizeDownloadName(activeProjectName || 'beyond3d-stage');
        const tag = scale === 2 ? '4k' : 'hd';
        const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
        const filename = `${base}-${tag}-${stamp}.png`;
        a.href = dataUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => a.remove(), 500);
        setRecorderLastMsg(`Saved ${filename}`);
        flashStatus(`Saved ${tag.toUpperCase()} PNG render`);
      } catch (err) {
        setRecorderError(err instanceof Error ? err.message : 'Snapshot capture failed.');
      }
    },
    [stageCanvasHandleRef, activeProjectName, flashStatus]
  );

  return {
    recorderOpen,
    setRecorderOpen,
    isRecording,
    recordingSeconds,
    recorderLastMsg,
    recorderError,
    handleStartRecording,
    handleStopRecording,
    handleCaptureSnapshot,
  };
}
