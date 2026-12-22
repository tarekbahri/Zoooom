import React, { useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, GripHorizontal, Layers, Plus } from 'lucide-react';
import type { AppLanguage } from '../i18n/translations';
import {
  CUE_PALETTE_CATEGORIES,
  getCueEnvelopeSvgPaths,
  getPaletteItemsByCategory,
  type CuePaletteItem,
  type PaletteCategoryId,
} from '../stage/timecodePalette';

interface TimecodeCuePaletteProps {
  language: AppLanguage;
  orientation: 'portrait' | 'landscape';
  collapsed: boolean;
  onToggleCollapse: () => void;
  onQuickAddItem: (item: CuePaletteItem) => void;
  onStartDragItem: (item: CuePaletteItem, pointerEvent: React.PointerEvent<HTMLElement>) => void;
}

export const TimecodeCuePalette: React.FC<TimecodeCuePaletteProps> = ({
  language,
  orientation,
  collapsed,
  onToggleCollapse,
  onQuickAddItem,
  onStartDragItem,
}) => {
  const [activeCategory, setActiveCategory] = useState<PaletteCategoryId>('laser_beams');
  const didDragRef = useRef<boolean>(false);

  const items = useMemo(() => getPaletteItemsByCategory(activeCategory), [activeCategory]);
  const isPortrait = orientation === 'portrait';

  const getCatLabel = (cat: (typeof CUE_PALETTE_CATEGORIES)[number]) =>
    language === 'ar' ? cat.labelAr : language === 'fr' ? cat.labelFr : cat.label;

  const getItemTitle = (item: CuePaletteItem) =>
    language === 'ar' ? item.titleAr : item.title;

  const renderCard = (item: CuePaletteItem) => {
    const env = getCueEnvelopeSvgPaths(item.envelope);
    const title = getItemTitle(item);
    return (
      <button
        key={item.id}
        type="button"
        draggable={false}
        data-testid={`tc-palette-item-${item.id}`}
        onDragStart={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          didDragRef.current = false;
          const startX = e.clientX;
          const startY = e.clientY;
          const needsDirectionalIntent = isPortrait && e.pointerType !== 'mouse';

          if (!needsDirectionalIntent) {
            const onMoveCheck = (ev: PointerEvent) => {
              if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 6) {
                didDragRef.current = true;
                window.removeEventListener('pointermove', onMoveCheck);
              }
            };
            const onUpCheck = () => {
              window.removeEventListener('pointermove', onMoveCheck);
              window.removeEventListener('pointerup', onUpCheck);
              window.removeEventListener('pointercancel', onUpCheck);
            };
            window.addEventListener('pointermove', onMoveCheck);
            window.addEventListener('pointerup', onUpCheck);
            window.addEventListener('pointercancel', onUpCheck);
            onStartDragItem(item, e);
            return;
          }

          // Portrait touch: let horizontal swipes scroll the palette naturally,
          // and start drag-to-timeline when the finger moves vertically upward/out.
          const syntheticEvt = e;
          let decided: 'scroll' | 'drag' | null = null;
          const onMove = (ev: PointerEvent) => {
            if (decided) return;
            const dx = ev.clientX - startX;
            const dy = ev.clientY - startY;
            if (Math.hypot(dx, dy) < 8) return;
            if (Math.abs(dy) >= Math.abs(dx) * 0.85 && dy < 0) {
              decided = 'drag';
              didDragRef.current = true;
              cleanup();
              onStartDragItem(item, syntheticEvt);
            } else {
              decided = 'scroll';
              cleanup();
            }
          };
          const cleanup = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', cleanup);
            window.removeEventListener('pointercancel', cleanup);
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', cleanup);
          window.addEventListener('pointercancel', cleanup);
        }}
        onClick={() => {
          if (didDragRef.current) {
            didDragRef.current = false;
            return;
          }
          onQuickAddItem(item);
        }}
        title={`${item.shortCode} · ${title} (${item.defaultDurationSec}s) — Drag onto any track or tap to add`}
        className={`group relative rounded-[6px] border border-[#2a3142] hover:border-cyan-400/70 bg-[#141923] hover:bg-[#19202e] text-left cursor-grab active:cursor-grabbing transition-colors tc-no-callout overflow-hidden flex flex-col justify-between ${
          isPortrait
            ? 'w-[126px] h-[58px] shrink-0 p-1.5 touch-pan-x'
            : 'w-full h-[58px] shrink-0 p-1.5 touch-none'
        }`}
      >
        <div
          aria-hidden="true"
          className="absolute left-0 top-0 bottom-0 w-[3px]"
          style={{ backgroundColor: item.color }}
        />

        <div className="flex items-center justify-between gap-1 min-w-0 pl-1">
          <span
            className="font-mono-tabular text-[8.5px] font-bold px-1 py-px rounded-[3px] leading-none shrink-0 text-slate-950"
            style={{ backgroundColor: item.color }}
          >
            {item.shortCode}
          </span>
          <span className="text-[9px] font-mono-tabular font-semibold text-slate-400 whitespace-nowrap">
            {item.defaultDurationSec}s
          </span>
        </div>

        <div className="flex items-center justify-between gap-1 min-w-0 pl-1">
          <span className="text-[10px] font-bold text-slate-100 truncate leading-tight">
            {title}
          </span>
          <GripHorizontal className="w-3 h-3 text-slate-500 group-hover:text-cyan-300 shrink-0" />
        </div>

        {/* Mini SVG envelope preview */}
        <svg
          aria-hidden="true"
          viewBox="0 0 100 24"
          preserveAspectRatio="none"
          className="w-full h-2.5 pl-1 opacity-90 pointer-events-none"
        >
          <polygon points={env.fill} fill={item.color} fillOpacity="0.28" />
          <polyline
            points={env.line}
            fill="none"
            stroke={item.color}
            strokeWidth="1.6"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </button>
    );
  };

  if (isPortrait) {
    return (
      <aside
        data-testid="tc-cue-palette"
        aria-label="Cue and Effect Palette"
        className="shrink-0 bg-[#0e121a] border-t border-[#252b38] flex flex-col tc-no-callout overscroll-none"
      >
        <div className="h-7 px-2 bg-[#121620] flex items-center justify-between gap-2 border-b border-[#252b38]">
          <button
            type="button"
            data-testid="tc-palette-toggle"
            onClick={onToggleCollapse}
            aria-expanded={!collapsed}
            className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-200 hover:text-cyan-300 cursor-pointer whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5 text-cyan-400" />
            <span>{language === 'ar' ? 'مكتبة التأثيرات' : 'Cue Palette'}</span>
            {collapsed ? (
              <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>
          <span className="text-[9px] font-medium text-slate-400 truncate">
            {language === 'ar' ? 'اسحب لأعلى على أي مسار' : 'Drag up to track'}
          </span>
        </div>

        {!collapsed && (
          <div className="p-1.5 flex flex-col gap-1.5">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar touch-pan-x">
              {CUE_PALETTE_CATEGORIES.map((cat) => {
                const active = cat.id === activeCategory;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    data-testid={`tc-palette-cat-${cat.id}`}
                    aria-pressed={active}
                    onClick={() => setActiveCategory(cat.id)}
                    className={`h-6 px-2 rounded border text-[9.5px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors flex items-center gap-1.5 ${
                      active
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                        : 'bg-[#151a24] border-[#262d3d] text-slate-300 hover:bg-[#1c2331]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: cat.accent }}
                    />
                    <span>{getCatLabel(cat)}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 touch-pan-x">
              {items.map(renderCard)}
            </div>
          </div>
        )}
      </aside>
    );
  }

  // Landscape Right-Side Docked Cue Palette
  return (
    <aside
      data-testid="tc-cue-palette"
      aria-label="Cue and Effect Palette"
      className={`shrink-0 bg-[#0e121a] border-l border-[#252b38] flex flex-col min-h-0 tc-no-callout overscroll-none transition-[width] duration-150 ${
        collapsed ? 'w-8' : 'w-[218px] xl:w-[244px]'
      }`}
    >
      {collapsed ? (
        <button
          type="button"
          data-testid="tc-palette-toggle"
          onClick={onToggleCollapse}
          aria-expanded={false}
          title="Expand Cue Palette"
          aria-label="Expand Cue Palette"
          className="h-full w-full bg-[#121620] hover:bg-[#181e2c] flex flex-col items-center justify-center gap-2 text-slate-300 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4 text-cyan-400" />
          <span
            className="text-[9.5px] font-bold uppercase tracking-widest whitespace-nowrap"
            style={{ writingMode: 'vertical-rl' }}
          >
            Cue Palette
          </span>
        </button>
      ) : (
        <>
          <div className="h-[30px] px-2 bg-[#121620] flex items-center justify-between gap-2 border-b border-[#252b38] shrink-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <Layers className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-100 truncate">
                {language === 'ar' ? 'مكتبة التأثيرات' : 'Cue Palette'}
              </span>
            </div>
            <button
              type="button"
              data-testid="tc-palette-toggle"
              onClick={onToggleCollapse}
              aria-expanded={true}
              aria-label="Collapse Cue Palette"
              className="w-5 h-5 rounded hover:bg-[#232a3a] text-slate-400 hover:text-slate-100 flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-1.5 bg-[#0b0e15] border-b border-[#252b38] grid grid-cols-2 gap-1 shrink-0">
            {CUE_PALETTE_CATEGORIES.map((cat) => {
              const active = cat.id === activeCategory;
              return (
                <button
                  key={cat.id}
                  type="button"
                  data-testid={`tc-palette-cat-${cat.id}`}
                  aria-pressed={active}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`h-6 px-1.5 rounded border text-[9px] font-bold cursor-pointer transition-colors flex items-center gap-1 min-w-0 ${
                    active
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-[#141923] border-[#262d3d] text-slate-300 hover:bg-[#1c2331]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: cat.accent }}
                  />
                  <span className="truncate">{getCatLabel(cat)}</span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto console-scroll p-1.5 bg-[#0e121a] flex flex-col gap-1">
            {items.map(renderCard)}
            <div className="mt-1 px-2 py-1.5 rounded border border-dashed border-[#2a3142] bg-[#121620] text-[9px] font-medium text-slate-400 flex items-center gap-1.5">
              <Plus className="w-3 h-3 text-cyan-400 shrink-0" />
              <span>
                {language === 'ar'
                  ? 'اسحب أي تأثير فوق مسار.'
                  : 'Drag cue onto any lane to snap.'}
              </span>
            </div>
          </div>
        </>
      )}
    </aside>
  );
};
