import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Eye,
  Hand,
  Layers,
  Minus,
  MousePointer2,
  MousePointerClick,
  Plus,
  Power,
  RotateCcw,
  Smartphone,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CATALOG_ITEMS,
  type AppMode,
  type BlockType,
  type CameraPresetId,
  type LedWallConfig,
  type StageBlockConfig,
  type TrussConfig,
  type VoxelBlock,
} from '../types/stage';
import { getBlockDimensions } from '../stage/fixtureBuilders';
import {
  REMOTE_ELEVATION_PRESETS,
  STAGE_GRID_EXTENT,
  findBlockAtGridPoint,
  getRemoteCategoryColors,
  getRemoteShortLabel,
  pointerToGridCoords,
} from '../utils/remoteBuilderGrid';

interface RemoteBuilderPadProps {
  blocks: VoxelBlock[];
  selectedBlockType: BlockType;
  stageConfig: StageBlockConfig;
  ledConfig: LedWallConfig;
  trussConfig: TrussConfig;
  buildRotX: number;
  buildRotY: number;
  buildRotZ: number;
  eraserMode: boolean;
  selectMode: boolean;
  selectedBlockIds: string[];
  dualRoomCode: string;
  masterPower: boolean;
  activeCamPreset: CameraPresetId;
  cinemaOrbit: boolean;
  onTogglePower: () => void;
  onSelectCameraPreset: (id: CameraPresetId) => void;
  onToggleCinemaOrbit: () => void;
  onPlaceBlock: (gx: number, gy: number, gz: number) => void;
  onDeleteBlock: (id: string) => void;
  onToggleSelectBlock: (id: string) => void;
  onMoveBlock: (id: string, gx: number, gy: number, gz: number) => void;
  onSelectAll?: () => void;
  onDeselectAll?: () => void;
  onEnable3dPeek: () => void;
  onSwitchToTrackpad?: () => void;
  onChangeMode: (mode: AppMode) => void;
}

const CAM_BUTTONS: Array<{ id: CameraPresetId; label: string }> = [
  { id: 'front', label: 'Front' },
  { id: 'crowd', label: 'Crowd' },
  { id: 'dj', label: 'DJ' },
  { id: 'top', label: 'Top' },
];

export const RemoteBuilderPad: React.FC<RemoteBuilderPadProps> = ({
  blocks,
  selectedBlockType,
  stageConfig,
  ledConfig,
  trussConfig,
  buildRotY,
  eraserMode,
  selectMode,
  selectedBlockIds,
  dualRoomCode,
  masterPower,
  activeCamPreset,
  cinemaOrbit,
  onTogglePower,
  onSelectCameraPreset,
  onToggleCinemaOrbit,
  onPlaceBlock,
  onDeleteBlock,
  onToggleSelectBlock,
  onMoveBlock,
  onSelectAll,
  onDeselectAll,
  onEnable3dPeek,
  onSwitchToTrackpad,
  onChangeMode,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);

  const [layerY, setLayerY] = useState<number>(0);
  const [snapStep, setSnapStep] = useState<0.5 | 1>(1);
  const [zoomHalfSpan, setZoomHalfSpan] = useState<number>(15);
  const [viewCenter, setViewCenter] = useState<{ x: number; z: number }>({ x: 0, z: 0 });
  const [panTool, setPanTool] = useState<boolean>(false);
  const [hoverCell, setHoverCell] = useState<{ gx: number; gz: number } | null>(null);
  const [dragMoveState, setDragMoveState] = useState<{
    blockId: string;
    gy: number;
    gx: number;
    gz: number;
  } | null>(null);

  const pointerOpRef = useRef<{
    pointerId: number;
    kind: 'pan' | 'drag_block' | 'tap';
    startX: number;
    startY: number;
    startCenterX: number;
    startCenterZ: number;
    blockId?: string;
    blockGy?: number;
    moved: boolean;
  } | null>(null);

  const selectedSet = useMemo(() => new Set(selectedBlockIds), [selectedBlockIds]);
  const activePieceLabel = useMemo(
    () => CATALOG_ITEMS.find((i) => i.type === selectedBlockType)?.shortLabel ?? selectedBlockType,
    [selectedBlockType]
  );

  const getSpans = useCallback(
    (rect: { width: number; height: number }) => {
      const aspect = rect.width / Math.max(1, rect.height);
      const halfSpanZ = zoomHalfSpan;
      const halfSpanX = zoomHalfSpan * aspect;
      return { halfSpanX, halfSpanZ };
    },
    [zoomHalfSpan]
  );

  const drawBlueprint = useCallback(() => {
    const canvas = canvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host) return;

    const width = host.clientWidth;
    const height = host.clientHeight;
    if (width <= 0 || height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Deep obsidian blueprint surface
    ctx.fillStyle = '#080d19';
    ctx.fillRect(0, 0, width, height);

    const { halfSpanX, halfSpanZ } = getSpans({ width, height });
    const worldToScreenX = (wx: number) =>
      ((wx - viewCenter.x) / (2 * halfSpanX) + 0.5) * width;
    const worldToScreenZ = (wz: number) =>
      ((wz - viewCenter.z) / (2 * halfSpanZ) + 0.5) * height;
    const pxPerMeter = width / (2 * halfSpanX);

    // Grid bounds visible in viewport
    const minGx = Math.max(-STAGE_GRID_EXTENT, Math.floor(viewCenter.x - halfSpanX));
    const maxGx = Math.min(STAGE_GRID_EXTENT, Math.ceil(viewCenter.x + halfSpanX));
    const minGz = Math.max(-STAGE_GRID_EXTENT, Math.floor(viewCenter.z - halfSpanZ));
    const maxGz = Math.min(STAGE_GRID_EXTENT, Math.ceil(viewCenter.z + halfSpanZ));

    // Stage perimeter highlight box (-24..+24m)
    const stageLeft = worldToScreenX(-STAGE_GRID_EXTENT);
    const stageTop = worldToScreenZ(-STAGE_GRID_EXTENT);
    const stageRight = worldToScreenX(STAGE_GRID_EXTENT);
    const stageBottom = worldToScreenZ(STAGE_GRID_EXTENT);
    ctx.fillStyle = '#0c1426';
    ctx.fillRect(stageLeft, stageTop, stageRight - stageLeft, stageBottom - stageTop);

    // Minor 1m grid lines + major 4m lines
    for (let x = minGx; x <= maxGx; x += 1) {
      const sx = Math.round(worldToScreenX(x)) + 0.5;
      const isAxis = x === 0;
      const isMajor = x % 4 === 0;
      ctx.strokeStyle = isAxis
        ? 'rgba(56, 189, 248, 0.55)'
        : isMajor
        ? 'rgba(148, 163, 184, 0.24)'
        : 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = isAxis ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(sx, stageTop);
      ctx.lineTo(sx, stageBottom);
      ctx.stroke();
    }

    for (let z = minGz; z <= maxGz; z += 1) {
      const sz = Math.round(worldToScreenZ(z)) + 0.5;
      const isAxis = z === 0;
      const isMajor = z % 4 === 0;
      ctx.strokeStyle = isAxis
        ? 'rgba(56, 189, 248, 0.55)'
        : isMajor
        ? 'rgba(148, 163, 184, 0.24)'
        : 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = isAxis ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(stageLeft, sz);
      ctx.lineTo(stageRight, sz);
      ctx.stroke();
    }

    // Outer boundary stroke
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(stageLeft, stageTop, stageRight - stageLeft, stageBottom - stageTop);

    // Orientation guides: BACKSTAGE (-Z) & AUDIENCE (+Z)
    ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
    const cx0 = worldToScreenX(0);
    ctx.fillText('▲ BACKSTAGE (-Z)', cx0, Math.max(70, stageTop + 14));
    ctx.fillText('▼ AUDIENCE (+Z)', cx0, Math.min(height - 140, stageBottom - 8));

    // Render placed fixtures (other layers dimmer, active Y layer sharp)
    const sorted = [...blocks].sort((a, b) => {
      const aSel = selectedSet.has(a.id) ? 1 : 0;
      const bSel = selectedSet.has(b.id) ? 1 : 0;
      if (aSel !== bSel) return aSel - bSel;
      const aMatch = Math.abs(a.gy - layerY) <= 0.75 ? 1 : 0;
      const bMatch = Math.abs(b.gy - layerY) <= 0.75 ? 1 : 0;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return a.gy - b.gy;
    });

    const drawnLabelRects: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];

    for (const block of sorted) {
      const isDraggingThis = dragMoveState?.blockId === block.id;
      const gx = isDraggingThis ? dragMoveState.gx : block.gx;
      const gz = isDraggingThis ? dragMoveState.gz : block.gz;
      const sx = worldToScreenX(gx);
      const sz = worldToScreenZ(gz);

      const dims = getBlockDimensions(block.type, stageConfig, ledConfig, trussConfig);
      const bw = Math.max(12, Math.min(180, dims.w * pxPerMeter));
      const bd = Math.max(12, Math.min(180, dims.d * pxPerMeter));

      const isActiveLayer = Math.abs(block.gy - layerY) <= 0.75;
      const isSelected = selectedSet.has(block.id);
      const colors = getRemoteCategoryColors(block.type);

      ctx.save();
      ctx.translate(sx, sz);
      ctx.globalAlpha = isSelected || isActiveLayer ? 1 : 0.42;

      ctx.save();
      ctx.rotate(-block.rotY);

      ctx.fillStyle = isSelected ? 'rgba(56, 189, 248, 0.38)' : colors.fill;
      ctx.strokeStyle = isSelected ? '#38bdf8' : colors.stroke;
      ctx.lineWidth = isSelected ? 2.4 : isActiveLayer ? 1.5 : 1;

      ctx.beginPath();
      ctx.roundRect(-bw / 2, -bd / 2, bw, bd, 4);
      ctx.fill();
      ctx.stroke();

      // Forward direction arrow (+Z local heading)
      ctx.strokeStyle = isSelected ? '#ffffff' : colors.stroke;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, Math.min(bd * 0.46, 14));
      ctx.stroke();
      ctx.restore();

      // Compact non-overlapping fixture badge
      if (isSelected || ((bw >= 18 || isActiveLayer) && pxPerMeter >= 12)) {
        const ySuffix = Math.abs(block.gy) > 0.1 ? ` ${block.gy}m` : '';
        const rotXDeg = Math.round(((block.rotX ?? 0) * 180) / Math.PI);
        const tiltBadge = rotXDeg !== 0 ? ` ${rotXDeg}°` : '';
        const label = `${getRemoteShortLabel(block.type).slice(0, 9)}${ySuffix}${tiltBadge}`;
        const approxW = Math.max(28, label.length * 5.6);
        const lx = sx - approxW / 2;
        const ly = sz + bd / 2 + 2;
        const box = { x1: lx - 2, y1: ly, x2: lx + approxW + 2, y2: ly + 11 };
        const overlaps =
          !isSelected &&
          drawnLabelRects.some(
            (r) => !(box.x2 < r.x1 || box.x1 > r.x2 || box.y2 < r.y1 || box.y1 > r.y2)
          );
        if (!overlaps) {
          drawnLabelRects.push(box);
          ctx.font = '600 9px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = isSelected ? '#ffffff' : colors.text;
          ctx.fillText(label, 0, bd / 2 + 10);
        }
      }
      ctx.restore();
    }

    // Placement ghost cursor preview
    if (hoverCell && !panTool && !eraserMode && !selectMode) {
      const gx = hoverCell.gx;
      const gz = hoverCell.gz;
      const sx = worldToScreenX(gx);
      const sz = worldToScreenZ(gz);
      const dims = getBlockDimensions(selectedBlockType, stageConfig, ledConfig, trussConfig);
      const bw = Math.max(14, Math.min(180, dims.w * pxPerMeter));
      const bd = Math.max(14, Math.min(180, dims.d * pxPerMeter));

      ctx.save();
      ctx.translate(sx, sz);
      ctx.rotate(-buildRotY);
      ctx.strokeStyle = '#22d3ee';
      ctx.fillStyle = 'rgba(34, 211, 238, 0.16)';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -bd / 2, bw, bd, 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#67e8f9';
      ctx.fillText(`(${gx}m, ${layerY}m, ${gz}m)`, sx + 10, sz - 8);
    }

    ctx.restore();
  }, [
    blocks,
    buildRotY,
    dragMoveState,
    eraserMode,
    getSpans,
    hoverCell,
    layerY,
    ledConfig,
    panTool,
    selectMode,
    selectedBlockType,
    selectedSet,
    stageConfig,
    trussConfig,
    viewCenter.x,
    viewCenter.z,
  ]);

  useEffect(() => {
    drawBlueprint();
  }, [drawBlueprint]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const ro = new ResizeObserver(() => {
      drawBlueprint();
    });
    ro.observe(host);
    return () => ro.disconnect();
  }, [drawBlueprint]);

  const computeGridFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const host = hostRef.current;
      if (!host) return null;
      const rect = host.getBoundingClientRect();
      const { halfSpanX, halfSpanZ } = getSpans(rect);
      return {
        rect,
        halfSpanX,
        halfSpanZ,
        ...pointerToGridCoords({
          clientX,
          clientY,
          rect,
          viewCenterX: viewCenter.x,
          viewCenterZ: viewCenter.z,
          halfSpanX,
          halfSpanZ,
          snapStep,
        }),
      };
    },
    [getSpans, snapStep, viewCenter.x, viewCenter.z]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pos = computeGridFromPointer(e.clientX, e.clientY);
    if (!pos) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setHoverCell({ gx: pos.gx, gz: pos.gz });

    if (panTool || e.button === 1 || e.button === 2) {
      pointerOpRef.current = {
        pointerId: e.pointerId,
        kind: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        startCenterX: viewCenter.x,
        startCenterZ: viewCenter.z,
        moved: false,
      };
      return;
    }

    if (selectMode) {
      const hit = findBlockAtGridPoint(blocks, pos.gx, pos.gz, layerY, Math.max(1.6, zoomHalfSpan * 0.11));
      if (hit) {
        pointerOpRef.current = {
          pointerId: e.pointerId,
          kind: 'drag_block',
          startX: e.clientX,
          startY: e.clientY,
          startCenterX: viewCenter.x,
          startCenterZ: viewCenter.z,
          blockId: hit.id,
          blockGy: hit.gy,
          moved: false,
        };
        return;
      }
    }

    pointerOpRef.current = {
      pointerId: e.pointerId,
      kind: 'tap',
      startX: e.clientX,
      startY: e.clientY,
      startCenterX: viewCenter.x,
      startCenterZ: viewCenter.z,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pos = computeGridFromPointer(e.clientX, e.clientY);
    if (pos) {
      setHoverCell({ gx: pos.gx, gz: pos.gz });
    }
    const op = pointerOpRef.current;
    if (!op || op.pointerId !== e.pointerId || !pos) return;

    const dxPx = e.clientX - op.startX;
    const dyPx = e.clientY - op.startY;
    if (Math.hypot(dxPx, dyPx) > 6) {
      op.moved = true;
    }

    if (op.kind === 'pan' || (op.kind === 'tap' && op.moved)) {
      op.kind = 'pan';
      const deltaX = (dxPx / Math.max(1, pos.rect.width)) * (2 * pos.halfSpanX);
      const deltaZ = (dyPx / Math.max(1, pos.rect.height)) * (2 * pos.halfSpanZ);
      setViewCenter({
        x: Math.max(-STAGE_GRID_EXTENT, Math.min(STAGE_GRID_EXTENT, op.startCenterX - deltaX)),
        z: Math.max(-STAGE_GRID_EXTENT, Math.min(STAGE_GRID_EXTENT, op.startCenterZ - deltaZ)),
      });
    } else if (op.kind === 'drag_block' && op.moved && op.blockId) {
      setDragMoveState({
        blockId: op.blockId,
        gy: op.blockGy ?? layerY,
        gx: pos.gx,
        gz: pos.gz,
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const op = pointerOpRef.current;
    pointerOpRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const pos = computeGridFromPointer(e.clientX, e.clientY);
    if (!op || !pos) {
      setDragMoveState(null);
      return;
    }

    if (op.kind === 'drag_block') {
      if (op.moved && op.blockId) {
        onMoveBlock(op.blockId, pos.gx, op.blockGy ?? layerY, pos.gz);
      } else if (op.blockId) {
        onToggleSelectBlock(op.blockId);
      }
      setDragMoveState(null);
      return;
    }

    if (op.kind === 'tap' && !op.moved) {
      if (eraserMode) {
        const hit = findBlockAtGridPoint(blocks, pos.gx, pos.gz, layerY, Math.max(1.6, zoomHalfSpan * 0.11));
        if (hit) onDeleteBlock(hit.id);
      } else if (selectMode) {
        const hit = findBlockAtGridPoint(blocks, pos.gx, pos.gz, layerY, Math.max(1.6, zoomHalfSpan * 0.11));
        if (hit) onToggleSelectBlock(hit.id);
      } else {
        onPlaceBlock(pos.gx, layerY, pos.gz);
      }
    }
    setDragMoveState(null);
  };

  return (
    <div
      ref={hostRef}
      data-testid="remote-builder-pad"
      className="relative w-full h-full bg-[#080d19] select-none overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          pointerOpRef.current = null;
          setDragMoveState(null);
        }}
        onPointerLeave={() => setHoverCell(null)}
        onContextMenu={(e) => e.preventDefault()}
        className={`block w-full h-full touch-none ${panTool ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'}`}
      />

      {/* TOP SPACIOUS CONTROLLER HEADER BAR (Leaves left rail 52px open, never wraps over right controls) */}
      <div className="pointer-events-none absolute top-2 left-13 right-2 z-20 flex flex-col gap-1">
        <div className="flex items-center justify-between gap-1.5 min-w-0">
          <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl bg-slate-900/95 border border-emerald-500/40 px-2 h-8 shadow-xl min-w-0">
            <span className="inline-flex items-center gap-1 text-[10.5px] font-display font-bold text-emerald-300 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <Smartphone className="w-3 h-3 text-emerald-400" />
              <span className="hidden sm:inline">iPhone LIVE</span>
            </span>
            <span className="px-1 py-0.5 rounded bg-emerald-950 border border-emerald-500/40 font-mono-tabular text-[9.5px] font-bold text-emerald-200 shrink-0">
              {dualRoomCode}
            </span>
            <span className="text-[10px] font-mono-tabular text-slate-300 truncate">
              {blocks.length} <span className="hidden sm:inline">pcs · {activePieceLabel}</span>
            </span>
          </div>

          {/* Right Controls: iPhone Power Test, Camera Presets, 3D Peek & Mode Jump */}
          <div className="pointer-events-auto flex items-center gap-1 rounded-xl bg-slate-900/95 border border-slate-700 px-1.5 h-8 shadow-xl shrink-0">
            <button
              type="button"
              onClick={onTogglePower}
              className={`h-6 px-1.5 sm:px-2 rounded-md border text-[10px] font-display font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                masterPower
                  ? 'bg-emerald-600 border-emerald-400 text-white'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-200'
              }`}
              title="Toggle Master Power on iPhone Stage Display"
            >
              {masterPower ? <Zap className="w-3 h-3 fill-current" /> : <Power className="w-3 h-3" />}
              <span>{masterPower ? 'ON' : 'OFF'}</span>
            </button>

            <div className="hidden md:flex items-center gap-0.5 bg-slate-950/80 border border-slate-700 rounded-md p-0.5">
              <Camera className="w-3 h-3 text-slate-400 mx-1" />
              {CAM_BUTTONS.map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => onSelectCameraPreset(cam.id)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                    activeCamPreset === cam.id && !cinemaOrbit
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
              <button
                type="button"
                onClick={onToggleCinemaOrbit}
                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                  cinemaOrbit ? 'bg-cyan-600 text-white' : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                Orbit
              </button>
            </div>

            {onSwitchToTrackpad && (
              <button
                type="button"
                onClick={onSwitchToTrackpad}
                title="Switch to PC Trackpad + Keyboard Deck"
                className="h-6 px-1.5 sm:px-2 rounded-md bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-500/40 text-[10px] font-semibold text-cyan-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <MousePointer2 className="w-3 h-3" />
                <span>Trackpad</span>
              </button>
            )}

            <button
              type="button"
              onClick={onEnable3dPeek}
              title="Temporarily show local 3D preview on this controller"
              className="h-6 px-1.5 sm:px-2 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] font-semibold text-sky-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-3 h-3" />
              <span>3D</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeMode('console')}
              className="h-6 px-1.5 sm:px-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-display font-bold cursor-pointer whitespace-nowrap"
            >
              Live
            </button>
          </div>
        </div>

        {selectMode && (onSelectAll || onDeselectAll) && (
          <div className="pointer-events-auto self-start flex items-center gap-1 rounded-lg bg-slate-900/95 border border-slate-700 px-1.5 py-1 shadow-lg">
            <span className="text-[10px] font-mono-tabular text-sky-300 px-1">
              {selectedBlockIds.length} sel
            </span>
            {onSelectAll && (
              <button
                type="button"
                onClick={onSelectAll}
                disabled={blocks.length === 0}
                className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-[10px] font-semibold text-white cursor-pointer whitespace-nowrap"
              >
                All
              </button>
            )}
            {onDeselectAll && (
              <button
                type="button"
                onClick={onDeselectAll}
                disabled={selectedBlockIds.length === 0}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-[10px] font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
              >
                Clear
              </button>
            )}
          </div>
        )}
      </div>

      {/* RIGHT FLOATING ELEVATION (Y) & BLUEPRINT ZOOM RAIL (Positioned cleanly below top bar) */}
      <div className="pointer-events-auto fixed right-2 top-[52px] z-20 flex flex-col items-end gap-1.5">
        {/* Active Height Y Layer Selector */}
        <div className="rounded-xl bg-slate-900/95 border border-slate-700 p-1.5 shadow-xl flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="inline-flex items-center gap-1 text-[10px] font-display font-bold text-slate-300 uppercase">
              <Layers className="w-3 h-3 text-sky-400" />
              <span>Height Y</span>
            </span>
            <span className="font-mono-tabular text-[11px] font-bold text-cyan-300">{layerY}m</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setLayerY((y) => Math.max(0, Number((y - 1).toFixed(1))))}
              aria-label="Lower placement height"
              className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setLayerY((y) => Math.min(24, Number((y + 1).toFixed(1))))}
              aria-label="Raise placement height"
              className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {REMOTE_ELEVATION_PRESETS.slice(0, 6).map((presetY) => (
              <button
                key={presetY}
                type="button"
                onClick={() => setLayerY(presetY)}
                className={`h-6 px-1.5 rounded text-[10px] font-mono-tabular font-bold cursor-pointer border ${
                  Math.abs(layerY - presetY) < 0.05
                    ? 'bg-sky-600 border-sky-400 text-white'
                    : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                {presetY}m
              </button>
            ))}
          </div>
        </div>

        {/* Pan / Tap Tool + Snap + Zoom Controls */}
        <div className="rounded-xl bg-slate-900/95 border border-slate-700 p-1.5 shadow-xl flex flex-col gap-1">
          <button
            type="button"
            onClick={() => setPanTool((v) => !v)}
            aria-pressed={panTool}
            title={panTool ? 'Switch to Tap / Place Tool' : 'Switch to Hand Pan Tool'}
            className={`h-7 px-2 rounded-lg border text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
              panTool
                ? 'bg-amber-500 border-amber-300 text-slate-950 font-bold'
                : 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
            }`}
          >
            {panTool ? <Hand className="w-3.5 h-3.5" /> : <MousePointerClick className="w-3.5 h-3.5 text-cyan-400" />}
            <span>{panTool ? 'Pan' : 'Tap'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSnapStep((s) => (s === 1 ? 0.5 : 1))}
            title="Toggle grid placement precision (1.0m vs 0.5m)"
            className="h-7 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] font-mono-tabular font-bold text-cyan-300 cursor-pointer"
          >
            Snap {snapStep}m
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setZoomHalfSpan((z) => Math.max(6, z - 3))}
              aria-label="Zoom In Blueprint"
              className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoomHalfSpan((z) => Math.min(28, z + 3))}
              aria-label="Zoom Out Blueprint"
              className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setViewCenter({ x: 0, z: 0 });
                setZoomHalfSpan(15);
              }}
              aria-label="Reset Blueprint View"
              title="Recenter Stage"
              className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
