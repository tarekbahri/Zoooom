import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ConsoleState, VoxelBlock } from '../types/stage';
import {
  buildDmxUniverseFrames,
  isValidWebSocketUrl,
  serializeDmxBridgeEnvelope,
  type DmxBridgePatchRow,
  type DmxBridgeStatus,
} from '../utils/dmxBridge';
import { DEFAULT_ARTNET_CONFIG, type ArtNetConfig } from '../utils/showControlProtocols';

const DMX_WS_URL_KEY = 'cdbpro_dmx_bridge_ws_url_v1';

function loadSavedWsUrl(): string {
  try {
    const raw = window.localStorage.getItem(DMX_WS_URL_KEY);
    if (raw && raw.trim()) return raw.trim();
  } catch {
    // ignore storage errors
  }
  return 'ws://localhost:8080';
}

export interface UseDmxBridgeOptions {
  blocks: readonly VoxelBlock[];
  consoleState: ConsoleState;
  consoleStateRef: React.RefObject<ConsoleState>;
  enabled?: boolean;
}

export interface UseDmxBridgeResult {
  wsUrl: string;
  setWsUrl: (next: string) => void;
  rateHz: number;
  setRateHz: (next: number) => void;
  sendBinary: boolean;
  setSendBinary: (next: boolean) => void;
  artNetConfig: ArtNetConfig;
  setArtNetConfig: React.Dispatch<React.SetStateAction<ArtNetConfig>>;
  status: DmxBridgeStatus;
  patchRows: DmxBridgePatchRow[];
  universeCount: number;
  connect: () => void;
  disconnect: () => void;
}

/**
 * Client-side WebSocket bridge that streams live DMX512 / Art-Net 4 frames
 * built from CDBPRO's ConsoleState + fixture patch map to a local DMX node.
 */
export function useDmxBridge({
  blocks,
  consoleState,
  consoleStateRef,
}: UseDmxBridgeOptions): UseDmxBridgeResult {
  const [wsUrl, setWsUrlState] = useState<string>(loadSavedWsUrl);
  const [rateHz, setRateHzState] = useState<number>(20);
  const [sendBinary, setSendBinary] = useState<boolean>(false);
  const [artNetConfig, setArtNetConfig] = useState<ArtNetConfig>(DEFAULT_ARTNET_CONFIG);
  const [status, setStatus] = useState<DmxBridgeStatus>(() => ({
    state: 'disconnected',
    wsUrl: loadSavedWsUrl(),
    framesSent: 0,
    lastError: null,
    lastSentAtMs: 0,
  }));

  const socketRef = useRef<WebSocket | null>(null);
  const seqRef = useRef<number>(1);
  const framesSentRef = useRef<number>(0);
  const lastUiSyncRef = useRef<number>(0);
  const blocksRef = useRef<readonly VoxelBlock[]>(blocks);
  const artNetRef = useRef<ArtNetConfig>(artNetConfig);
  const sendBinaryRef = useRef<boolean>(sendBinary);

  blocksRef.current = blocks;
  artNetRef.current = artNetConfig;
  sendBinaryRef.current = sendBinary;

  const setWsUrl = useCallback((next: string) => {
    setWsUrlState(next);
    try {
      window.localStorage.setItem(DMX_WS_URL_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const setRateHz = useCallback((next: number) => {
    const clamped = Math.max(10, Math.min(40, Math.round(next || 20)));
    setRateHzState(clamped);
  }, []);

  const disconnect = useCallback(() => {
    const ws = socketRef.current;
    socketRef.current = null;
    if (ws) {
      try {
        ws.onopen = null;
        ws.onclose = null;
        ws.onerror = null;
        ws.close();
      } catch {
        // ignore close errors
      }
    }
    setStatus((prev) => ({
      ...prev,
      state: 'disconnected',
      lastError: null,
    }));
  }, []);

  const connect = useCallback(() => {
    const target = wsUrl.trim();
    if (!isValidWebSocketUrl(target)) {
      setStatus((prev) => ({
        ...prev,
        state: 'error',
        wsUrl: target,
        lastError: 'Enter a valid ws:// or wss:// WebSocket bridge URL (e.g. ws://localhost:8080).',
      }));
      return;
    }

    disconnect();
    framesSentRef.current = 0;
    setStatus({
      state: 'connecting',
      wsUrl: target,
      framesSent: 0,
      lastError: null,
      lastSentAtMs: 0,
    });

    try {
      const ws = new WebSocket(target);
      ws.binaryType = 'arraybuffer';
      socketRef.current = ws;

      ws.onopen = () => {
        if (socketRef.current !== ws) return;
        setStatus((prev) => ({
          ...prev,
          state: 'connected',
          wsUrl: target,
          lastError: null,
        }));
      };

      ws.onerror = () => {
        if (socketRef.current !== ws) return;
        setStatus((prev) => ({
          ...prev,
          state: 'error',
          lastError: 'Could not reach the local Art-Net/DMX WebSocket bridge.',
        }));
      };

      ws.onclose = (ev) => {
        if (socketRef.current !== ws) return;
        socketRef.current = null;
        setStatus((prev) =>
          prev.state === 'error'
            ? prev
            : {
                ...prev,
                state: 'disconnected',
                lastError:
                  ev.wasClean || ev.code === 1000
                    ? null
                    : `Bridge closed (code ${ev.code}).`,
              }
        );
      };
    } catch (err) {
      socketRef.current = null;
      setStatus((prev) => ({
        ...prev,
        state: 'error',
        lastError: err instanceof Error ? err.message : 'Failed to open WebSocket.',
      }));
    }
  }, [disconnect, wsUrl]);

  // Transmit DMX512 frames at configured rate when connected
  useEffect(() => {
    if (status.state !== 'connected') return;
    const intervalMs = Math.max(25, Math.round(1000 / Math.max(10, Math.min(40, rateHz))));

    const timer = window.setInterval(() => {
      const ws = socketRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;

      const { universes } = buildDmxUniverseFrames(blocksRef.current, consoleStateRef.current);
      if (universes.size === 0) return;

      for (const [universe, dmxSlots] of universes.entries()) {
        const seq = seqRef.current;
        seqRef.current = (seq % 255) + 1;
        const { json, artNetPacket } = serializeDmxBridgeEnvelope({
          universe,
          artNet: artNetRef.current,
          dmxSlots,
          sequence: seq,
        });
        try {
          ws.send(sendBinaryRef.current ? artNetPacket.slice().buffer : json);
          framesSentRef.current += 1;
        } catch {
          // ignore transient send errors
        }
      }

      const now = performance.now();
      if (now - lastUiSyncRef.current >= 500) {
        lastUiSyncRef.current = now;
        setStatus((prev) =>
          prev.state === 'connected'
            ? {
                ...prev,
                framesSent: framesSentRef.current,
                lastSentAtMs: Date.now(),
              }
            : prev
        );
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [status.state, rateHz, consoleStateRef]);

  useEffect(() => {
    return () => {
      const ws = socketRef.current;
      socketRef.current = null;
      if (ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  // Recompute patch preview rows when blocks or lighting console state changes
  const { rows: patchRows, universeCount } = useMemo(
    () => buildDmxUniverseFrames(blocks, consoleState),
    [blocks, consoleState]
  );

  return {
    wsUrl,
    setWsUrl,
    rateHz,
    setRateHz,
    sendBinary,
    setSendBinary,
    artNetConfig,
    setArtNetConfig,
    status,
    patchRows,
    universeCount,
    connect,
    disconnect,
  };
}
