import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  Copy,
  Crosshair,
  Eraser,
  Eye,
  FlipVertical,
  FolderOpen,
  Grid3x3,
  Home,
  Layers,
  Lightbulb,
  Magnet,
  Map as MapIcon,
  MousePointer,
  MousePointer2,
  Move,
  Power,
  Redo2,
  RotateCw,
  Save,
  Search,
  Sliders,
  Sparkles,
  Trash2,
  Undo2,
  X,
  Zap,
  ZoomIn,
} from 'lucide-react';
import {
  CATALOG_ITEMS,
  isTrussType,
  type AppMode,
  type BlockType,
  type BuilderCategory,
  type CameraPresetId,
  type LedWallConfig,
  type StageBlockConfig,
  type StageHeightScale,
  type StageShape,
  type StageWidthScale,
  type TrussConfig,
  type TrussSpanLength,
  type VoxelBlock,
} from '../types/stage';
import {
  filterCatalogItems,
  loadRecentGearTypes,
  pushRecentGearType,
  saveRecentGearTypes,
  type CatalogQuickFilter,
} from '../stage/catalogBrowser';
import { useCatalogThumbnail } from '../stage/catalogThumbnails';
import { getRemoteCategoryColors } from '../utils/remoteBuilderGrid';
import {
  applyTrackpadCursorDelta,
  computeTwoFingerCameraDelta,
  type NormalizedCursor,
  type RemoteCameraDelta,
} from '../utils/remoteTrackpadMath';
import {
  clampRepeatCount,
  getDefaultRepeatDirection,
  type RepeatDirection,
} from '../stage/builderArrayTools';
import { isRfxConfigurableType } from '../stage/fxSetupHelpers';

interface RemoteTrackpadDeckProps {
  blocks: VoxelBlock[];
  selectedBlockType: BlockType;
  stageConfig: StageBlockConfig;
  ledConfig: LedWallConfig;
  trussConfig: TrussConfig;
  buildRotY: number;
  workLightEnabled: boolean;
  smartSnapEnabled: boolean;
  mirrorBuild: boolean;
  eraserMode: boolean;
  selectMode: boolean;
  selectedBlockIds: string[];
  canUndo: boolean;
  canRedo: boolean;
  dualRoomCode: string;
  masterPower: boolean;
  activeCamPreset: CameraPresetId;
  cinemaOrbit: boolean;
  builderFloorMode: 'cad_grid' | 'venue_floor';
  cadOutlinesEnabled: boolean;
  onSelectBlockType: (type: BlockType) => void;
  onChangeStageConfig: (next: StageBlockConfig) => void;
  onChangeLedConfig: (patch: Partial<LedWallConfig>) => void;
  onChangeTrussConfig: (next: TrussConfig) => void;
  onTogglePower: () => void;
  onToggleWorkLight: () => void;
  onToggleSmartSnap: () => void;
  onToggleMirrorBuild: () => void;
  onToggleEraser: () => void;
  onToggleSelectMode: () => void;
  onRotate45: () => void;
  onCyclePitchFlip: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onDuplicateGroup: () => void;
  onDeleteSelected: () => void;
  onNudgeGroup: (dx: number, dy: number, dz: number) => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onSelectCameraPreset: (id: CameraPresetId) => void;
  onToggleCinemaOrbit: () => void;
  onToggleBuilderFloorMode: () => void;
  onToggleCadOutlines: () => void;
  onOpenStageSets: () => void;
  onSaveStage: () => void;
  onLoadStage: () => void;
  onOpenDualScreen: () => void;
  onOpenHome: () => void;
  onChangeMode: (mode: AppMode) => void;
  onSwitchToBlueprint: () => void;
  onSwitchTo3dPeek: () => void;
  onRemoteCursorMove: (
    nx: number,
    ny: number,
    visible: boolean,
    brushSelect?: boolean
  ) => void;
  onRemoteCursorClick: (nx: number, ny: number, button: 'left' | 'right') => void;
  onRemoteCameraOrbit: (delta: RemoteCameraDelta) => void;
  activeTargetBlock?: VoxelBlock | null;
  rfxWindowOpen?: boolean;
  onToggleRfx?: (targetBlockId?: string) => void;
  onApplyArrayRepeat?: (sourceId: string, direction: RepeatDirection, count: number) => void;
}

const CATEGORIES: Array<'All' | BuilderCategory> = [
  'All',
  'Stage & LED',
  'Rigging',
  'Pro Audio',
  'Pro Lasers',
  'Lighting & FX',
  'Control Hubs',
  'Crowd & Barriers',
];

const CAM_BUTTONS: Array<{ id: CameraPresetId; label: string; keyNum: string }> = [
  { id: 'front', label: 'Front', keyNum: '1' },
  { id: 'crowd', label: 'Crowd', keyNum: '2' },
  { id: 'dj', label: 'DJ', keyNum: '3' },
  { id: 'top', label: 'Top', keyNum: '4' },
];

const STAGE_SHAPES: Array<{ id: StageShape; label: string }> = [
  { id: 'cube', label: 'Cube' },
  { id: 'wedge', label: 'Wedge' },
  { id: 'ramp', label: 'Ramp' },
  { id: 'cylinder', label: 'Cyl' },
  { id: 'triangle', label: 'Tri' },
];

const WIDTH_SCALES: StageWidthScale[] = [1, 2, 4];
const HEIGHT_SCALES: StageHeightScale[] = [0.5, 1, 2];
const TRUSS_SPANS: TrussSpanLength[] = [1, 2, 4];

const REPEAT_DIRECTIONS: Array<{
  id: RepeatDirection;
  label: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'up', label: 'Up', title: 'Stack Up (+Y)', icon: ArrowUp },
  { id: 'down', label: 'Down', title: 'Stack Down (-Y)', icon: ArrowDown },
  { id: 'left', label: 'Left', title: 'Repeat Left (-X)', icon: ArrowLeft },
  { id: 'right', label: 'Right', title: 'Repeat Right (+X)', icon: ArrowRight },
  { id: 'forward', label: 'Fwd', title: 'Repeat Forward (-Z)', icon: ArrowUp },
  { id: 'back', label: 'Back', title: 'Repeat Back (+Z)', icon: ArrowDown },
];

const REPEAT_QUICK_COUNTS = [2, 4, 6, 9, 10] as const;

export const RemoteTrackpadDeck: React.FC<RemoteTrackpadDeckProps> = ({
  blocks,
  selectedBlockType,
  stageConfig,
  ledConfig,
  trussConfig,
  buildRotY,
  workLightEnabled,
  smartSnapEnabled,
  mirrorBuild,
  eraserMode,
  selectMode,
  selectedBlockIds,
  canUndo,
  canRedo,
  dualRoomCode,
  masterPower,
  activeCamPreset,
  cinemaOrbit,
  builderFloorMode,
  cadOutlinesEnabled,
  onSelectBlockType,
  onChangeStageConfig,
  onChangeLedConfig,
  onChangeTrussConfig,
  onTogglePower,
  onToggleWorkLight,
  onToggleSmartSnap,
  onToggleMirrorBuild,
  onToggleEraser,
  onToggleSelectMode,
  onRotate45,
  onCyclePitchFlip,
  onUndo,
  onRedo,
  onDuplicateGroup,
  onDeleteSelected,
  onNudgeGroup,
  onSelectAll,
  onDeselectAll,
  onSelectCameraPreset,
  onToggleCinemaOrbit,
  onToggleBuilderFloorMode,
  onToggleCadOutlines,
  onOpenStageSets,
  onSaveStage,
  onLoadStage,
  onOpenDualScreen,
  onOpenHome,
  onChangeMode,
  onSwitchToBlueprint,
  onSwitchTo3dPeek,
  onRemoteCursorMove,
  onRemoteCursorClick,
  onRemoteCameraOrbit,
  activeTargetBlock = null,
  rfxWindowOpen = false,
  onToggleRfx,
  onApplyArrayRepeat,
}) => {
  const [activeCategory, setActiveCategory] = useState<'All' | BuilderCategory>('All');
  const [quickFilter, setQuickFilter] = useState<CatalogQuickFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [recentTypes, setRecentTypes] = useState<BlockType[]>(() => loadRecentGearTypes());
  const [arrayOpen, setArrayOpen] = useState(false);
  const [repeatDir, setRepeatDir] = useState<RepeatDirection>('up');
  const [repeatCount, setRepeatCount] = useState<number>(4);

  useEffect(() => {
    if (!activeTargetBlock) {
      setArrayOpen(false);
      return;
    }
    const defDir = getDefaultRepeatDirection(activeTargetBlock.type);
    setRepeatDir(defDir);
    setRepeatCount(defDir === 'up' ? 9 : 4);
  }, [activeTargetBlock?.id, activeTargetBlock?.type]);

  const targetPieceLabel = useMemo(() => {
    if (!activeTargetBlock) return '';
    return (
      CATALOG_ITEMS.find((item) => item.type === activeTargetBlock.type)?.shortLabel ??
      activeTargetBlock.type
    );
  }, [activeTargetBlock]);
  const targetCanRfx = activeTargetBlock ? isRfxConfigurableType(activeTargetBlock.type) : false;

  const [cursor, setCursor] = useState<NormalizedCursor>({ nx: 0.5, ny: 0.5 });
  const cursorRef = useRef<NormalizedCursor>({ nx: 0.5, ny: 0.5 });
  const [sensitivity, setSensitivity] = useState<1 | 1.4 | 1.9>(1.4);
  const [twoFingerMode, setTwoFingerMode] = useState<'orbit' | 'pan'>('orbit');
  const [gestureLabel, setGestureLabel] = useState<'idle' | 'cursor' | 'zoom_orbit'>('idle');
  const [clickPulse, setClickPulse] = useState<'left' | 'right' | null>(null);
  const [selectHoldActive, setSelectHoldActive] = useState<boolean>(false);

  const trackpadRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const lastCursorEmitMsRef = useRef(0);
  const lastCameraEmitMsRef = useRef(0);
  const selectHoldActiveRef = useRef<boolean>(false);
  const leftHoldBrushRef = useRef<boolean>(false);
  const wasSelectBeforeHoldRef = useRef<boolean>(false);
  const selectHoldDidBrushRef = useRef<boolean>(false);
  const selectModeRef = useRef<boolean>(selectMode);
  selectModeRef.current = selectMode;
  const pendingCamDeltaRef = useRef<RemoteCameraDelta>({
    dAzimuth: 0,
    dPolar: 0,
    dZoom: 0,
    dPanX: 0,
    dPanY: 0,
  });

  // Track touch gestures (1-finger trackpad vs 2-finger pinch-zoom & orbit)
  const touchStateRef = useRef<{
    mode: 'none' | 'one' | 'two';
    startX: number;
    startY: number;
    startTime: number;
    lastX: number;
    lastY: number;
    moved: boolean;
    prevDist: number;
    prevMidX: number;
    prevMidY: number;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    startTime: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
    prevDist: 0,
    prevMidX: 0,
    prevMidY: 0,
  });

  // Mouse/pen pointer support (for desktop testing or stylus on Huawei)
  const pointerDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    startTime: number;
    moved: boolean;
  } | null>(null);

  const filteredItems = useMemo(
    () =>
      filterCatalogItems({
        activeCategory,
        activeSubGroup: 'All',
        searchQuery,
        quickFilter,
        recentTypes,
      }),
    [activeCategory, searchQuery, quickFilter, recentTypes]
  );

  const activeItem = useMemo(
    () => CATALOG_ITEMS.find((i) => i.type === selectedBlockType) ?? CATALOG_ITEMS[0],
    [selectedBlockType]
  );

  const degY = Math.round(((buildRotY * 180) / Math.PI) % 360);

  // Sync initial cursor visibility onto iPhone when deck mounts
  useEffect(() => {
    onRemoteCursorMove(cursorRef.current.nx, cursorRef.current.ny, true);
    return () => {
      onRemoteCursorMove(cursorRef.current.nx, cursorRef.current.ny, false);
    };
  }, [onRemoteCursorMove]);

  const isBrushSelecting = useCallback(
    () =>
      selectHoldActiveRef.current ||
      (leftHoldBrushRef.current && selectModeRef.current),
    []
  );

  const emitCursorThrottled = useCallback(
    (next: NormalizedCursor, force = false) => {
      cursorRef.current = next;
      setCursor(next);
      const brush = isBrushSelecting();
      if (brush) {
        selectHoldDidBrushRef.current = true;
      }
      const now = performance.now();
      if (force || now - lastCursorEmitMsRef.current >= 24) {
        lastCursorEmitMsRef.current = now;
        onRemoteCursorMove(next.nx, next.ny, true, brush);
      }
    },
    [isBrushSelecting, onRemoteCursorMove]
  );

  const flushCameraDelta = useCallback(
    (force = false) => {
      const now = performance.now();
      if (!force && now - lastCameraEmitMsRef.current < 24) return;
      const p = pendingCamDeltaRef.current;
      if (
        Math.abs(p.dAzimuth) < 1e-5 &&
        Math.abs(p.dPolar) < 1e-5 &&
        Math.abs(p.dZoom) < 1e-5 &&
        Math.abs(p.dPanX) < 1e-5 &&
        Math.abs(p.dPanY) < 1e-5
      ) {
        return;
      }
      lastCameraEmitMsRef.current = now;
      onRemoteCameraOrbit({ ...p });
      pendingCamDeltaRef.current = {
        dAzimuth: 0,
        dPolar: 0,
        dZoom: 0,
        dPanX: 0,
        dPanY: 0,
      };
    },
    [onRemoteCameraOrbit]
  );

  const triggerClick = useCallback(
    (button: 'left' | 'right') => {
      setClickPulse(button);
      window.setTimeout(() => setClickPulse(null), 220);
      onRemoteCursorClick(cursorRef.current.nx, cursorRef.current.ny, button);
    },
    [onRemoteCursorClick]
  );

  const handlePickItem = useCallback(
    (type: BlockType) => {
      onSelectBlockType(type);
      setRecentTypes((prev) => {
        const next = pushRecentGearType(prev, type);
        saveRecentGearTypes(next);
        return next;
      });
    },
    [onSelectBlockType]
  );

  const enterPlaceMode = useCallback(() => {
    if (eraserMode) onToggleEraser();
    if (selectMode) onToggleSelectMode();
  }, [eraserMode, selectMode, onToggleEraser, onToggleSelectMode]);

  // Real physical / Bluetooth keyboard support on Huawei
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        if (ev.key === 'Escape') {
          target.blur();
        }
        return;
      }
      const key = ev.key.toLowerCase();
      if ((ev.ctrlKey || ev.metaKey) && key === 'z') {
        ev.preventDefault();
        if (ev.shiftKey) onRedo();
        else onUndo();
        return;
      }
      if ((ev.ctrlKey || ev.metaKey) && key === 'y') {
        ev.preventDefault();
        onRedo();
        return;
      }
      if ((ev.ctrlKey || ev.metaKey) && key === 'd') {
        ev.preventDefault();
        onDuplicateGroup();
        return;
      }
      if (key === '/') {
        ev.preventDefault();
        searchInputRef.current?.focus();
      } else if (key === 'escape') {
        enterPlaceMode();
        if (selectedBlockIds.length > 0) onDeselectAll();
      } else if (key === 'r') {
        onRotate45();
      } else if (key === 'f') {
        onCyclePitchFlip();
      } else if (key === 'v') {
        if (!ev.repeat && !selectHoldActiveRef.current) {
          wasSelectBeforeHoldRef.current = selectModeRef.current;
          selectHoldDidBrushRef.current = false;
          selectHoldActiveRef.current = true;
          setSelectHoldActive(true);
          if (!selectModeRef.current) {
            onToggleSelectMode();
          }
          onRemoteCursorMove(cursorRef.current.nx, cursorRef.current.ny, true, true);
        }
      } else if (key === 'x') {
        onToggleEraser();
      } else if (key === 'm') {
        onToggleMirrorBuild();
      } else if (key === 'g') {
        onToggleSmartSnap();
      } else if (key === 'l') {
        onToggleWorkLight();
      } else if (key === 'e') {
        if (activeTargetBlock && targetCanRfx && onToggleRfx) {
          ev.preventDefault();
          setArrayOpen(false);
          onToggleRfx(activeTargetBlock.id);
        }
      } else if (key === ' ') {
        ev.preventDefault();
        onTogglePower();
      } else if (key === 'enter') {
        ev.preventDefault();
        triggerClick('left');
      } else if (key === 'delete' || key === 'backspace') {
        ev.preventDefault();
        if (selectedBlockIds.length > 0) onDeleteSelected();
        else triggerClick('right');
      } else if (ev.key === 'ArrowLeft') {
        ev.preventDefault();
        onNudgeGroup(-0.5, 0, 0);
      } else if (ev.key === 'ArrowRight') {
        ev.preventDefault();
        onNudgeGroup(0.5, 0, 0);
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        if (ev.shiftKey) onNudgeGroup(0, 0.5, 0);
        else onNudgeGroup(0, 0, -0.5);
      } else if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        if (ev.shiftKey) onNudgeGroup(0, -0.5, 0);
        else onNudgeGroup(0, 0, 0.5);
      } else if (key === '1') {
        onSelectCameraPreset('front');
      } else if (key === '2') {
        onSelectCameraPreset('crowd');
      } else if (key === '3') {
        onSelectCameraPreset('dj');
      } else if (key === '4') {
        onSelectCameraPreset('top');
      }
    };
    const onKeyUp = (ev: KeyboardEvent) => {
      if (ev.key.toLowerCase() === 'v' && selectHoldActiveRef.current) {
        const didBrush = selectHoldDidBrushRef.current;
        const wasActive = wasSelectBeforeHoldRef.current;
        selectHoldActiveRef.current = false;
        setSelectHoldActive(false);
        if (wasActive && !didBrush && selectModeRef.current) {
          onToggleSelectMode();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    enterPlaceMode,
    onCyclePitchFlip,
    onDeleteSelected,
    onDeselectAll,
    onDuplicateGroup,
    onNudgeGroup,
    onRedo,
    onRemoteCursorMove,
    onRotate45,
    onSelectCameraPreset,
    onToggleEraser,
    onToggleMirrorBuild,
    onTogglePower,
    onToggleSelectMode,
    onToggleSmartSnap,
    onToggleWorkLight,
    onUndo,
    activeTargetBlock,
    targetCanRfx,
    onToggleRfx,
    selectedBlockIds.length,
    triggerClick,
  ]);

  // Multi-touch handlers on Trackpad (targetTouches isolates pad touches from held Select/mouse buttons)
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.targetTouches;
    const st = touchStateRef.current;
    if (t.length === 1) {
      st.mode = 'one';
      st.startX = t[0].clientX;
      st.startY = t[0].clientY;
      st.lastX = t[0].clientX;
      st.lastY = t[0].clientY;
      st.startTime = performance.now();
      st.moved = false;
      setGestureLabel('cursor');
      if (isBrushSelecting()) {
        selectHoldDidBrushRef.current = true;
        onRemoteCursorMove(cursorRef.current.nx, cursorRef.current.ny, true, true);
      }
    } else if (t.length >= 2) {
      const dx = t[1].clientX - t[0].clientX;
      const dy = t[1].clientY - t[0].clientY;
      st.mode = 'two';
      st.moved = true;
      st.prevDist = Math.hypot(dx, dy);
      st.prevMidX = (t[0].clientX + t[1].clientX) / 2;
      st.prevMidY = (t[0].clientY + t[1].clientY) / 2;
      setGestureLabel('zoom_orbit');
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const pad = trackpadRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const t = e.targetTouches;
    const st = touchStateRef.current;

    if (t.length >= 2) {
      const dx = t[1].clientX - t[0].clientX;
      const dy = t[1].clientY - t[0].clientY;
      const nextDist = Math.hypot(dx, dy);
      const midX = (t[0].clientX + t[1].clientX) / 2;
      const midY = (t[0].clientY + t[1].clientY) / 2;

      if (st.mode !== 'two') {
        st.mode = 'two';
        st.prevDist = nextDist;
        st.prevMidX = midX;
        st.prevMidY = midY;
        st.moved = true;
        setGestureLabel('zoom_orbit');
        return;
      }

      const camDelta = computeTwoFingerCameraDelta({
        prevDistPx: st.prevDist,
        nextDistPx: nextDist,
        midDxPx: midX - st.prevMidX,
        midDyPx: midY - st.prevMidY,
        padWidthPx: rect.width,
        padHeightPx: rect.height,
        twoFingerMode,
      });

      st.prevDist = nextDist;
      st.prevMidX = midX;
      st.prevMidY = midY;

      pendingCamDeltaRef.current.dAzimuth += camDelta.dAzimuth;
      pendingCamDeltaRef.current.dPolar += camDelta.dPolar;
      pendingCamDeltaRef.current.dZoom += camDelta.dZoom;
      pendingCamDeltaRef.current.dPanX += camDelta.dPanX;
      pendingCamDeltaRef.current.dPanY += camDelta.dPanY;
      flushCameraDelta(false);
      return;
    }

    if (t.length === 1 && st.mode === 'one') {
      const cx = t[0].clientX;
      const cy = t[0].clientY;
      if (Math.hypot(cx - st.startX, cy - st.startY) > 6) {
        st.moved = true;
      }
      const dx = cx - st.lastX;
      const dy = cy - st.lastY;
      st.lastX = cx;
      st.lastY = cy;
      const next = applyTrackpadCursorDelta(
        cursorRef.current,
        dx,
        dy,
        rect.width,
        rect.height,
        sensitivity
      );
      emitCursorThrottled(next);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const st = touchStateRef.current;
    if (st.mode === 'two') {
      flushCameraDelta(true);
    } else if (st.mode === 'one' && !st.moved && performance.now() - st.startTime < 260) {
      if (isBrushSelecting()) {
        emitCursorThrottled(cursorRef.current, true);
      } else {
        triggerClick('left');
      }
    } else if (st.mode === 'one' && st.moved) {
      emitCursorThrottled(cursorRef.current, true);
    }

    if (e.targetTouches.length === 0) {
      st.mode = 'none';
      setGestureLabel('idle');
    } else if (e.targetTouches.length === 1) {
      // Transition cleanly back if user lifts one of two fingers
      st.mode = 'none';
      setGestureLabel('idle');
    }
  };

  // Mouse / pen fallback for non-touch pointers (browser QA or stylus)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      startTime: performance.now(),
      moved: false,
    };
    setGestureLabel('cursor');
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const op = pointerDragRef.current;
    if (!op || op.pointerId !== e.pointerId) return;
    const pad = trackpadRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    if (Math.hypot(e.clientX - op.startX, e.clientY - op.startY) > 5) {
      op.moved = true;
    }
    const dx = e.clientX - op.lastX;
    const dy = e.clientY - op.lastY;
    op.lastX = e.clientX;
    op.lastY = e.clientY;
    const next = applyTrackpadCursorDelta(
      cursorRef.current,
      dx,
      dy,
      rect.width,
      rect.height,
      sensitivity
    );
    emitCursorThrottled(next);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const op = pointerDragRef.current;
    pointerDragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setGestureLabel('idle');
    if (!op) return;
    if (!op.moved && performance.now() - op.startTime < 260) {
      triggerClick(e.button === 2 ? 'right' : 'left');
    } else {
      emitCursorThrottled(cursorRef.current, true);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    onRemoteCameraOrbit({
      dAzimuth: 0,
      dPolar: 0,
      dZoom: Math.max(-0.35, Math.min(0.35, e.deltaY * 0.0022)),
      dPanX: 0,
      dPanY: 0,
    });
  };

  const activeToolLabel = eraserMode
    ? 'Eraser'
    : selectMode
    ? `Select (${selectedBlockIds.length})`
    : activeItem.shortLabel;

  return (
    <div
      data-testid="remote-trackpad-deck"
      className="w-full h-full flex flex-col bg-[#070b14] text-slate-100 select-none overflow-hidden"
    >
      {/* Top Compact Studio Bar */}
      <div className="shrink-0 h-10 px-2.5 border-b border-slate-800/90 bg-[#0b111f] flex items-center justify-between gap-2 overflow-x-auto console-scroll">
        <div className="flex items-center gap-1.5 min-w-0 shrink-0">
          <button
            type="button"
            onClick={onOpenHome}
            className="h-7 px-2 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center gap-1 text-[10.5px] font-display font-bold cursor-pointer whitespace-nowrap shrink-0"
            title="Home Dashboard"
          >
            <Home className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Home</span>
          </button>
          <button
            type="button"
            onClick={onOpenDualScreen}
            className="h-7 flex items-center gap-1.5 px-2 rounded-md bg-emerald-950/70 border border-emerald-500/40 text-[11px] font-display font-bold text-emerald-300 cursor-pointer whitespace-nowrap shrink-0"
            title="Dual-Screen Connection Settings"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <span>iPhone {dualRoomCode || '----'}</span>
          </button>
          <span className="text-[11px] font-mono-tabular text-slate-300 whitespace-nowrap shrink-0">
            {blocks.length} pcs · {activeToolLabel} · {degY}°
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Camera quick presets */}
          <div className="flex items-center gap-0.5 bg-slate-950 border border-slate-800 rounded-md p-0.5">
            <Camera className="w-3 h-3 text-slate-400 mx-1" />
            {CAM_BUTTONS.map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => onSelectCameraPreset(cam.id)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                  activeCamPreset === cam.id && !cinemaOrbit
                    ? 'bg-cyan-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {cam.label}
              </button>
            ))}
            <button
              type="button"
              onClick={onToggleCinemaOrbit}
              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                cinemaOrbit ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              Orbit
            </button>
          </div>

          <button
            type="button"
            onClick={onTogglePower}
            className={`h-7 px-2 rounded-md border text-[10.5px] font-display font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
              masterPower
                ? 'bg-emerald-600 border-emerald-400 text-white'
                : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
            }`}
          >
            {masterPower ? <Zap className="w-3 h-3 fill-current" /> : <Power className="w-3 h-3" />}
            <span>{masterPower ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={onSwitchToBlueprint}
            className="h-7 px-2 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10.5px] font-semibold text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            title="Switch to 2D Top-Down Blueprint Pad"
          >
            <MapIcon className="w-3 h-3 text-sky-400" />
            <span>2D Map</span>
          </button>

          <button
            type="button"
            onClick={onSwitchTo3dPeek}
            className="h-7 px-2 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10.5px] font-semibold text-sky-300 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            title="Local 3D Peek"
          >
            <Eye className="w-3 h-3" />
            <span>3D</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeMode('console')}
            className="h-7 px-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10.5px] font-display font-bold cursor-pointer whitespace-nowrap shrink-0"
          >
            Live
          </button>
        </div>
      </div>

      {/* Landscape Split Workstation: Left = All Components & Env | Right = PC Trackpad + Keyboard */}
      <div className="flex-1 min-h-0 flex flex-col min-[560px]:flex-row overflow-hidden">
        {/* LEFT PANE: ALL DESIGN & BUILDING COMPONENTS */}
        <section
          aria-label="Design and Building Components"
          className="h-[46%] min-[560px]:h-full min-[560px]:w-[46%] border-b min-[560px]:border-b-0 min-[560px]:border-r border-slate-800/90 bg-[#0a0f1c] flex flex-col min-h-0"
        >
          {/* Search + Quick Sets/Save/Load */}
          <div className="shrink-0 p-1.5 border-b border-slate-800/80 flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search gear (EN / AR)..."
                aria-label="Search building components"
                className="w-full h-7 pl-7 pr-6 rounded-md bg-slate-900 border border-slate-700/90 text-[11px] text-slate-100 placeholder:text-slate-500 outline-none focus:border-cyan-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenStageSets}
              className="h-7 px-2 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10.5px] font-semibold text-cyan-300 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3 h-3" />
              <span>Sets</span>
            </button>
            <button
              type="button"
              onClick={onSaveStage}
              aria-label="Save Stage"
              className="h-7 w-7 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onLoadStage}
              aria-label="Load Stage"
              className="h-7 w-7 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
            >
              <FolderOpen className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Quick Filters & Categories */}
          <div className="shrink-0 px-1.5 py-1 border-b border-slate-800/70 flex items-center gap-1 overflow-x-auto console-scroll">
            {(['all', 'essentials', 'recent'] as CatalogQuickFilter[]).map((qf) => (
              <button
                key={qf}
                type="button"
                onClick={() => setQuickFilter(qf)}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold capitalize cursor-pointer whitespace-nowrap shrink-0 ${
                  quickFilter === qf
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                {qf}
              </button>
            ))}
            <span className="text-slate-700 px-0.5" aria-hidden="true">
              |
            </span>
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setActiveCategory(cat);
                  setQuickFilter('all');
                }}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                  activeCategory === cat && quickFilter === 'all'
                    ? 'bg-cyan-600 text-white'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Component Grid with 3D Thumbnails */}
          <div className="flex-1 min-h-0 overflow-y-auto console-scroll p-1.5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 content-start">
            {filteredItems.map((item) => {
              const isSelected = selectedBlockType === item.type && !eraserMode && !selectMode;
              const colors = getRemoteCategoryColors(item.type);
              return (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => handlePickItem(item.type)}
                  className={`min-h-[78px] p-1.5 rounded-lg border text-left flex flex-col justify-between gap-1 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-cyan-950/85 border-cyan-400 shadow-[0_0_0_1px_rgba(34,211,238,0.5)]'
                      : 'bg-slate-900/90 hover:bg-slate-800/95 border-slate-800'
                  }`}
                >
                  <RemoteCatalogThumb
                    type={item.type}
                    label={item.shortLabel}
                    stageConfig={item.type === 'stage_block' ? stageConfig : undefined}
                    ledConfig={item.type === 'led_wall' ? ledConfig : undefined}
                    trussConfig={isTrussType(item.type) ? trussConfig : undefined}
                    accentColor={colors.stroke}
                    badge={item.badge || item.category.split(' ')[0]}
                  />
                  <div className="text-[10.5px] font-display font-bold text-slate-100 truncate w-full px-0.5">
                    {item.shortLabel}
                  </div>
                </button>
              );
            })}
            {filteredItems.length === 0 && (
              <div className="col-span-full py-6 text-center text-xs text-slate-400">
                No matching components
              </div>
            )}
          </div>

          {/* Contextual Piece Options + Environment Strip */}
          <div className="shrink-0 px-1.5 py-1 border-t border-slate-800/80 bg-[#080d18] flex items-center justify-between gap-1.5 overflow-x-auto console-scroll">
            {selectedBlockType === 'stage_block' && (
              <div className="flex items-center gap-1 shrink-0">
                {STAGE_SHAPES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onChangeStageConfig({ ...stageConfig, shape: s.id })}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                      stageConfig.shape === s.id
                        ? 'bg-cyan-600 text-white'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
                {WIDTH_SCALES.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => onChangeStageConfig({ ...stageConfig, scaleW: w })}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular cursor-pointer ${
                      stageConfig.scaleW === w
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {w}x
                  </button>
                ))}
                {HEIGHT_SCALES.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => onChangeStageConfig({ ...stageConfig, scaleH: h })}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular cursor-pointer ${
                      stageConfig.scaleH === h
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    H{h}
                  </button>
                ))}
              </div>
            )}

            {selectedBlockType === 'led_wall' && (
              <div className="flex items-center gap-1 shrink-0 text-[10px] font-mono-tabular">
                <span className="text-slate-400">LED</span>
                {[1, 2, 4, 6].map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => onChangeLedConfig({ width: w as LedWallConfig['width'] })}
                    className={`px-1.5 py-0.5 rounded cursor-pointer ${
                      ledConfig.width === w ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    W{w}
                  </button>
                ))}
                {[1, 2, 3, 4].map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => onChangeLedConfig({ height: h as LedWallConfig['height'] })}
                    className={`px-1.5 py-0.5 rounded cursor-pointer ${
                      ledConfig.height === h
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    H{h}
                  </button>
                ))}
              </div>
            )}

            {selectedBlockType === 'truss_horizontal' && (
              <div className="flex items-center gap-1 shrink-0 text-[10px] font-mono-tabular">
                <span className="text-slate-400">Span</span>
                {TRUSS_SPANS.map((len) => (
                  <button
                    key={len}
                    type="button"
                    onClick={() => onChangeTrussConfig({ ...trussConfig, spanLength: len })}
                    className={`px-1.5 py-0.5 rounded cursor-pointer ${
                      trussConfig.spanLength === len
                        ? 'bg-cyan-600 text-white'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {len}m
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-1 ml-auto shrink-0">
              <button
                type="button"
                onClick={onToggleBuilderFloorMode}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer whitespace-nowrap inline-flex items-center gap-1 ${
                  builderFloorMode === 'venue_floor'
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                <Grid3x3 className="w-3 h-3" />
                <span>{builderFloorMode === 'venue_floor' ? 'Venue Floor' : 'CAD Grid'}</span>
              </button>
              <button
                type="button"
                onClick={onToggleCadOutlines}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                  cadOutlinesEnabled ? 'bg-cyan-700 text-white' : 'bg-slate-800 text-slate-400'
                }`}
              >
                Outlines
              </button>
            </div>
          </div>
        </section>

        {/* RIGHT PANE: PRECISION PC TRACKPAD + MOUSE BUTTONS + BUILDER KEYBOARD */}
        <section
          aria-label="PC Trackpad and Builder Keyboard"
          className="h-[54%] min-[560px]:h-full min-[560px]:w-[54%] flex flex-col min-h-0 p-1.5 gap-1.5 bg-[#070b14]"
        >
          {/* Precision Multi-Touch Trackpad */}
          <div className="flex-1 min-h-[110px] flex flex-col gap-1">
            <div
              ref={trackpadRef}
              data-testid="remote-pc-trackpad"
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              onTouchCancel={handleTouchEnd}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onWheel={handleWheel}
              onContextMenu={(e) => e.preventDefault()}
              className="relative flex-1 min-h-0 rounded-xl bg-gradient-to-br from-[#0e1628] to-[#0a101e] border border-slate-700/90 shadow-inner overflow-hidden touch-none cursor-crosshair"
            >
              {/* Subtle precision grid lines */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(56,189,248,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.22) 1px, transparent 1px)',
                  backgroundSize: '28px 28px',
                }}
              />

              {/* Mirror of cursor position on pad */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-[left,top] duration-75"
                style={{
                  left: `${cursor.nx * 100}%`,
                  top: `${cursor.ny * 100}%`,
                }}
              >
                <div
                  className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                    clickPulse
                      ? 'scale-125 border-white bg-cyan-400/35'
                      : 'border-cyan-400/75 bg-cyan-400/10'
                  } transition-transform duration-100`}
                >
                  <div className="w-1.5 h-1.5 rounded-full bg-cyan-300" />
                </div>
              </div>

              {/* Top-left Trackpad guidance */}
              <div className="pointer-events-none absolute top-2 left-2.5 right-2.5 flex items-center justify-between gap-2 text-[10px]">
                <span className="font-display font-semibold text-slate-300 flex items-center gap-1.5">
                  <MousePointer2
                    className={`w-3 h-3 ${selectHoldActive ? 'text-sky-300' : 'text-cyan-400'}`}
                  />
                  <span className={selectHoldActive ? 'text-sky-200 font-bold' : undefined}>
                    {selectHoldActive
                      ? 'Hold Select: Swipe Trackpad to Pick'
                      : gestureLabel === 'zoom_orbit'
                      ? '2-Finger Zoom & Orbit'
                      : gestureLabel === 'cursor'
                      ? 'Moving iPhone Cursor'
                      : '1F Move & Tap · 2F Pinch Zoom & Orbit'}
                  </span>
                </span>
                <span className="font-mono-tabular text-cyan-300/90">
                  {Math.round(cursor.nx * 100)}% , {Math.round(cursor.ny * 100)}%
                </span>
              </div>
            </div>

            {/* Active Target Piece Bar: Edit (RFX) + Upward-Opening Repeat (+*|) */}
            <div
              data-testid="remote-trackpad-piece-bar"
              className="relative shrink-0 h-8 px-1.5 rounded-lg bg-[#0d1526] border border-slate-700/90 flex items-center justify-between gap-1.5"
            >
              {arrayOpen && activeTargetBlock && onApplyArrayRepeat && (
                <div
                  data-testid="remote-trackpad-array-popover"
                  role="dialog"
                  aria-label="Quick Stack and Repeat Array"
                  className="absolute right-0 bottom-full mb-1.5 z-40 w-[min(calc(100vw-24px),260px)] rounded-xl bg-white border border-slate-200 shadow-[0_18px_42px_rgba(15,23,42,0.45)] p-2.5 flex flex-col gap-2 text-slate-900"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-display font-bold text-slate-900 truncate">
                      Stack / Repeat {targetPieceLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => setArrayOpen(false)}
                      aria-label="Close repeat menu"
                      className="w-5 h-5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {REPEAT_DIRECTIONS.map((opt) => {
                      const Icon = opt.icon;
                      const active = repeatDir === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setRepeatDir(opt.id)}
                          title={opt.title}
                          className={`h-7 px-1.5 rounded-lg border text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                            active
                              ? 'bg-sky-600 border-sky-700 text-white'
                              : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                          }`}
                        >
                          <Icon className="w-3 h-3 shrink-0" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {REPEAT_QUICK_COUNTS.map((preset) => {
                      const active = repeatCount === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setRepeatCount(preset)}
                          className={`h-7 px-2 rounded-lg border text-[10.5px] font-mono-tabular font-bold cursor-pointer ${
                            active
                              ? 'bg-violet-600 border-violet-700 text-white'
                              : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                          }`}
                        >
                          +{preset}
                        </button>
                      );
                    })}
                    <input
                      type="number"
                      min={1}
                      max={24}
                      value={repeatCount}
                      onChange={(e) => setRepeatCount(clampRepeatCount(Number(e.target.value)))}
                      aria-label="Custom repeat count"
                      className="w-14 h-7 px-1.5 rounded-lg bg-slate-50 border border-slate-200 focus:border-sky-500 text-[11px] font-mono-tabular font-bold text-slate-900 text-center outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    data-testid="remote-trackpad-array-apply-btn"
                    onClick={() => {
                      onApplyArrayRepeat(activeTargetBlock.id, repeatDir, clampRepeatCount(repeatCount));
                      setArrayOpen(false);
                    }}
                    className="w-full h-8 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-display text-xs font-bold cursor-pointer shadow-sm"
                  >
                    Add {repeatCount} (Total {repeatCount + 1})
                  </button>
                </div>
              )}

              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    activeTargetBlock ? 'bg-violet-400' : 'bg-slate-600'
                  }`}
                />
                <span className="text-[10.5px] font-display font-semibold text-slate-200 truncate">
                  {activeTargetBlock ? targetPieceLabel : 'Pick / hover piece on iPhone'}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  data-testid="remote-trackpad-rfx-btn"
                  disabled={!activeTargetBlock || !targetCanRfx || !onToggleRfx}
                  onClick={() => {
                    if (!activeTargetBlock || !onToggleRfx) return;
                    setArrayOpen(false);
                    onToggleRfx(activeTargetBlock.id);
                  }}
                  title={
                    !activeTargetBlock
                      ? 'Select, place, or hover a piece to edit its FX'
                      : !targetCanRfx
                      ? 'This structural block has no FX controls'
                      : 'Edit FX & Lighting (Shortcut: E)'
                  }
                  className={`h-6 px-2 rounded-md border text-[10.5px] font-display font-bold flex items-center gap-1 transition-colors whitespace-nowrap ${
                    !activeTargetBlock || !targetCanRfx || !onToggleRfx
                      ? 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
                      : rfxWindowOpen
                      ? 'bg-violet-600 border-violet-400 text-white cursor-pointer shadow-sm'
                      : 'bg-violet-950/90 hover:bg-violet-900 border-violet-500/60 text-violet-200 cursor-pointer'
                  }`}
                >
                  <Sliders className="w-3 h-3 shrink-0" />
                  <span>Edit / FX</span>
                </button>
                <button
                  type="button"
                  data-testid="remote-trackpad-array-btn"
                  disabled={!activeTargetBlock || !onApplyArrayRepeat}
                  onClick={() => setArrayOpen((v) => !v)}
                  aria-expanded={arrayOpen}
                  title="Stack or Repeat selected piece (+*|)"
                  className={`h-6 px-2 rounded-md border text-[10.5px] font-mono-tabular font-bold flex items-center gap-1 transition-colors whitespace-nowrap ${
                    !activeTargetBlock || !onApplyArrayRepeat
                      ? 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
                      : arrayOpen
                      ? 'bg-sky-600 border-sky-400 text-white cursor-pointer shadow-sm'
                      : 'bg-sky-950/90 hover:bg-sky-900 border-sky-500/60 text-sky-200 cursor-pointer'
                  }`}
                >
                  <Layers className="w-3 h-3 shrink-0" />
                  <span>+*|</span>
                </button>
              </div>
            </div>

            {/* Physical Mouse Buttons + Trackpad Options Row */}
            <div className="shrink-0 flex items-center gap-1">
              <button
                type="button"
                onPointerDown={() => {
                  leftHoldBrushRef.current = true;
                  if (selectModeRef.current) {
                    setSelectHoldActive(true);
                    onRemoteCursorMove(cursorRef.current.nx, cursorRef.current.ny, true, true);
                  }
                }}
                onPointerUp={() => {
                  const brushed = selectHoldDidBrushRef.current && selectModeRef.current;
                  leftHoldBrushRef.current = false;
                  if (!selectHoldActiveRef.current) {
                    setSelectHoldActive(false);
                  }
                  if (!brushed) {
                    triggerClick('left');
                  }
                  selectHoldDidBrushRef.current = false;
                }}
                onPointerCancel={() => {
                  leftHoldBrushRef.current = false;
                  if (!selectHoldActiveRef.current) setSelectHoldActive(false);
                  selectHoldDidBrushRef.current = false;
                }}
                className={`flex-1 h-8 rounded-lg border text-[11px] font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors touch-none ${
                  clickPulse === 'left'
                    ? 'bg-cyan-400 border-cyan-200 text-slate-950'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-100'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5 text-cyan-400" />
                <span>Left Click ({eraserMode ? 'Erase' : selectMode ? 'Select' : 'Place'})</span>
              </button>

              <button
                type="button"
                onClick={() => triggerClick('right')}
                className={`h-8 px-3 rounded-lg border text-[11px] font-display font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  clickPulse === 'right'
                    ? 'bg-rose-500 border-rose-300 text-white'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-rose-300'
                }`}
                title="Delete hovered block"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Right Click</span>
              </button>

              <button
                type="button"
                onClick={() => setTwoFingerMode((m) => (m === 'orbit' ? 'pan' : 'orbit'))}
                className={`h-8 px-2 rounded-lg border text-[10px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                  twoFingerMode === 'pan'
                    ? 'bg-sky-600 border-sky-400 text-white'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
                title="2-finger drag action (Pinch always zooms)"
              >
                <ZoomIn className="w-3 h-3 text-cyan-400" />
                <span>2F: {twoFingerMode === 'orbit' ? 'Orbit' : 'Pan'}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setSensitivity((s) => (s === 1 ? 1.4 : s === 1.4 ? 1.9 : 1))
                }
                className="h-8 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] font-mono-tabular text-slate-300 cursor-pointer whitespace-nowrap shrink-0"
                title="Trackpad Cursor Speed"
              >
                {sensitivity}x
              </button>

              <button
                type="button"
                onClick={() => emitCursorThrottled({ nx: 0.5, ny: 0.5 }, true)}
                className="h-8 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] font-semibold text-slate-300 cursor-pointer whitespace-nowrap shrink-0"
                title="Center cursor on iPhone"
              >
                Center
              </button>
            </div>
          </div>

          {/* Tactile PC Builder Keyboard / Shortcut Deck */}
          <div
            aria-label="PC Builder Shortcut Keyboard"
            className="shrink-0 rounded-xl bg-[#0b111f] border border-slate-800 p-1.5 flex flex-col gap-1"
          >
            {/* Row 1: Modes & Transform Keycaps */}
            <div className="grid grid-cols-8 gap-1">
              <KeyCap
                kbd="ESC"
                label="Place"
                active={!eraserMode && !selectMode}
                onClick={enterPlaceMode}
              />
              <KeyCap
                kbd="V"
                label={selectHoldActive ? 'Hold' : 'Select'}
                active={selectMode || selectHoldActive}
                accent="sky"
                icon={<MousePointer className="w-3 h-3" />}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  wasSelectBeforeHoldRef.current = selectModeRef.current;
                  selectHoldDidBrushRef.current = false;
                  selectHoldActiveRef.current = true;
                  setSelectHoldActive(true);
                  if (!selectModeRef.current) {
                    onToggleSelectMode();
                  }
                  onRemoteCursorMove(cursorRef.current.nx, cursorRef.current.ny, true, true);
                }}
                onPointerUp={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                  const didBrush = selectHoldDidBrushRef.current;
                  const wasActive = wasSelectBeforeHoldRef.current;
                  selectHoldActiveRef.current = false;
                  setSelectHoldActive(false);
                  if (wasActive && !didBrush && selectModeRef.current) {
                    onToggleSelectMode();
                  }
                }}
                onPointerCancel={() => {
                  selectHoldActiveRef.current = false;
                  setSelectHoldActive(false);
                }}
              />
              <KeyCap
                kbd="X"
                label="Erase"
                active={eraserMode}
                accent="rose"
                icon={<Eraser className="w-3 h-3" />}
                onClick={onToggleEraser}
              />
              <KeyCap
                kbd="R"
                label="Rot 45°"
                icon={<RotateCw className="w-3 h-3" />}
                onClick={onRotate45}
              />
              <KeyCap
                kbd="F"
                label="Flip"
                icon={<FlipVertical className="w-3 h-3" />}
                onClick={onCyclePitchFlip}
              />
              <KeyCap
                kbd="M"
                label="Mirror"
                active={mirrorBuild}
                accent="cyan"
                onClick={onToggleMirrorBuild}
              />
              <KeyCap
                kbd="G"
                label="Snap"
                active={smartSnapEnabled}
                accent="emerald"
                icon={<Magnet className="w-3 h-3" />}
                onClick={onToggleSmartSnap}
              />
              <KeyCap
                kbd="L"
                label="Light"
                active={workLightEnabled}
                accent="amber"
                icon={<Lightbulb className="w-3 h-3" />}
                onClick={onToggleWorkLight}
              />
            </div>

            {/* Row 2: Edit Actions + Nudge Arrows */}
            <div className="grid grid-cols-10 gap-1">
              <KeyCap
                kbd="Z"
                label="Undo"
                disabled={!canUndo}
                icon={<Undo2 className="w-3 h-3" />}
                onClick={onUndo}
              />
              <KeyCap
                kbd="Y"
                label="Redo"
                disabled={!canRedo}
                icon={<Redo2 className="w-3 h-3" />}
                onClick={onRedo}
              />
              <KeyCap
                kbd="D"
                label="Dup"
                disabled={selectedBlockIds.length === 0}
                icon={<Copy className="w-3 h-3" />}
                onClick={onDuplicateGroup}
              />
              <KeyCap
                kbd="DEL"
                label="Del"
                accent="rose"
                disabled={selectedBlockIds.length === 0}
                icon={<Trash2 className="w-3 h-3" />}
                onClick={onDeleteSelected}
              />
              <KeyCap
                kbd="A"
                label={selectedBlockIds.length > 0 ? 'None' : 'All'}
                icon={<Layers className="w-3 h-3" />}
                onClick={selectedBlockIds.length > 0 ? onDeselectAll : onSelectAll}
              />
              <KeyCap
                kbd="←"
                label="X-"
                disabled={selectedBlockIds.length === 0}
                icon={<ArrowLeft className="w-3 h-3" />}
                onClick={() => onNudgeGroup(-0.5, 0, 0)}
              />
              <KeyCap
                kbd="↑"
                label="Z-"
                disabled={selectedBlockIds.length === 0}
                icon={<ArrowUp className="w-3 h-3" />}
                onClick={() => onNudgeGroup(0, 0, -0.5)}
              />
              <KeyCap
                kbd="↓"
                label="Z+"
                disabled={selectedBlockIds.length === 0}
                icon={<ArrowDown className="w-3 h-3" />}
                onClick={() => onNudgeGroup(0, 0, 0.5)}
              />
              <KeyCap
                kbd="→"
                label="X+"
                disabled={selectedBlockIds.length === 0}
                icon={<ArrowRight className="w-3 h-3" />}
                onClick={() => onNudgeGroup(0.5, 0, 0)}
              />
              <KeyCap
                kbd="Y±"
                label="Lift"
                disabled={selectedBlockIds.length === 0}
                icon={<Move className="w-3 h-3" />}
                onClick={() => onNudgeGroup(0, 0.5, 0)}
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

interface RemoteCatalogThumbProps {
  type: BlockType;
  label: string;
  stageConfig?: StageBlockConfig;
  ledConfig?: LedWallConfig;
  trussConfig?: TrussConfig;
  accentColor: string;
  badge: string;
}

const RemoteCatalogThumb: React.FC<RemoteCatalogThumbProps> = ({
  type,
  label,
  stageConfig,
  ledConfig,
  trussConfig,
  accentColor,
  badge,
}) => {
  const thumbUrl = useCatalogThumbnail(type, stageConfig, ledConfig, trussConfig);
  return (
    <div className="relative w-full h-11 rounded-md bg-[#f1f5f9] border border-slate-300/75 overflow-hidden flex items-center justify-center">
      {thumbUrl ? (
        <img
          src={thumbUrl}
          alt={label}
          draggable={false}
          className="w-full h-full object-contain pointer-events-none select-none"
        />
      ) : (
        <div
          className="w-5 h-5 rounded-md opacity-80 border border-slate-400/50"
          style={{ backgroundColor: accentColor }}
        />
      )}
      <span className="pointer-events-none absolute top-0.5 right-0.5 px-1 rounded bg-slate-900/75 text-[8px] font-mono-tabular font-bold text-slate-200 leading-tight">
        {badge}
      </span>
    </div>
  );
};

interface KeyCapProps {
  kbd: string;
  label: string;
  active?: boolean;
  disabled?: boolean;
  accent?: 'cyan' | 'sky' | 'rose' | 'emerald' | 'amber';
  icon?: React.ReactNode;
  onClick?: () => void;
  onPointerDown?: React.PointerEventHandler<HTMLButtonElement>;
  onPointerUp?: React.PointerEventHandler<HTMLButtonElement>;
  onPointerCancel?: React.PointerEventHandler<HTMLButtonElement>;
}

const ACCENT_MAP: Record<NonNullable<KeyCapProps['accent']>, string> = {
  cyan: 'bg-cyan-600/90 border-cyan-400 text-white',
  sky: 'bg-sky-600/90 border-sky-400 text-white',
  rose: 'bg-rose-600/90 border-rose-400 text-white',
  emerald: 'bg-emerald-600/90 border-emerald-400 text-white',
  amber: 'bg-amber-500 border-amber-300 text-slate-950',
};

const KeyCap: React.FC<KeyCapProps> = ({
  kbd,
  label,
  active = false,
  disabled = false,
  accent = 'cyan',
  icon,
  onClick,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
}) => {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      className={`min-h-[38px] px-1 py-0.5 rounded-md border flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-95 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed touch-none select-none ${
        active
          ? ACCENT_MAP[accent]
          : 'bg-slate-900 hover:bg-slate-800 border-slate-700/90 text-slate-200 shadow-[0_2px_0_0_rgba(2,6,23,0.9)]'
      }`}
    >
      <div className="flex items-center gap-0.5">
        {icon}
        <span className="text-[9px] font-mono-tabular font-bold opacity-75">{kbd}</span>
      </div>
      <span className="text-[9.5px] font-display font-semibold leading-none whitespace-nowrap">
        {label}
      </span>
    </button>
  );
};
