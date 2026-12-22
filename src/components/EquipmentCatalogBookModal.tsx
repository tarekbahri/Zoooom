import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Hammer, Search, Speaker, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { computeCategoryCounts, filterCatalogItems } from '../stage/catalogBrowser';
import { getCachedCatalogThumbnail, buildThumbnailKey, useCatalogThumbnail } from '../stage/catalogThumbnails';
import { getBlockDimensions } from '../stage/fixtureBuilders';
import { getAppTheme, type AppThemeId } from '../theme/appTheme';
import {
  CATALOG_ITEMS,
  type BlockType,
  type BuilderCategory,
  type CatalogItem,
} from '../types/stage';

const BOOK_CATEGORIES: Array<'All' | BuilderCategory> = [
  'All',
  'Stage & LED',
  'Rigging',
  'Pro Audio',
  'Pro Lasers',
  'Lighting & FX',
  'Control Hubs',
  'Crowd & Barriers',
];

interface EquipmentCatalogBookModalProps {
  open: boolean;
  appTheme: AppThemeId;
  onClose: () => void;
  onSelectPiece?: (type: BlockType) => void;
}

const LazyCatalogThumbnailLoader: React.FC<{
  type: BlockType;
  label: string;
}> = ({ type, label }) => {
  const thumbUrl = useCatalogThumbnail(type);
  if (!thumbUrl) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#f1f5f9] text-slate-400">
        <Speaker className="w-7 h-7 opacity-45" aria-hidden="true" />
      </div>
    );
  }
  return (
    <img
      src={thumbUrl}
      alt={label}
      className="w-full h-full object-contain select-none"
      draggable={false}
    />
  );
};

const CatalogBookThumbnail: React.FC<{ item: CatalogItem }> = ({ item }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const cachedInitial = getCachedCatalogThumbnail(buildThumbnailKey(item.type));
  const [shouldLoad, setShouldLoad] = useState<boolean>(Boolean(cachedInitial));

  useEffect(() => {
    if (shouldLoad) return;
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: '280px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [shouldLoad]);

  return (
    <div
      ref={hostRef}
      className="w-full aspect-[7/5] rounded-lg overflow-hidden border border-slate-300/60 bg-[#f1f5f9] flex items-center justify-center"
    >
      {shouldLoad ? (
        <LazyCatalogThumbnailLoader type={item.type} label={item.label} />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-slate-400">
          <Speaker className="w-6 h-6 opacity-35" aria-hidden="true" />
        </div>
      )}
    </div>
  );
};

export const EquipmentCatalogBookModal: React.FC<EquipmentCatalogBookModalProps> = ({
  open,
  appTheme,
  onClose,
  onSelectPiece,
}) => {
  const { language, t } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'All' | BuilderCategory>('All');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const categoryCounts = useMemo(() => computeCategoryCounts(CATALOG_ITEMS), []);

  const filteredItems = useMemo(
    () =>
      filterCatalogItems({
        activeCategory,
        activeSubGroup: 'All',
        searchQuery,
        quickFilter: 'all',
        items: CATALOG_ITEMS,
      }),
    [activeCategory, searchQuery]
  );

  if (!open) return null;

  const theme = getAppTheme(appTheme);
  const isLight = theme.isLight;
  const isAr = language === 'ar';

  const categoryLabel = (cat: 'All' | BuilderCategory): string => {
    switch (cat) {
      case 'All':
        return t.catAll;
      case 'Stage & LED':
        return t.catStageLed;
      case 'Rigging':
        return t.catRigging;
      case 'Pro Audio':
        return t.catProAudio;
      case 'Pro Lasers':
        return t.catProLasers;
      case 'Lighting & FX':
        return t.catLightingFx;
      case 'Control Hubs':
        return t.catControlHubs;
      case 'Crowd & Barriers':
        return t.catCrowdBarriers;
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.piecesBookTitle}
      data-testid="equipment-catalog-book-modal"
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-5 bg-black/80"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-6xl h-[88vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
          isLight ? 'bg-slate-50 text-slate-900 border-slate-300' : 'text-slate-100 border-white/15'
        }`}
        style={!isLight ? { backgroundColor: theme.panelHex } : undefined}
      >
        {/* Header */}
        <div
          className="px-4 sm:px-6 py-4 border-b flex flex-wrap items-center justify-between gap-3 shrink-0"
          style={{
            borderColor: isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.1)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border"
              style={{
                backgroundColor: `${theme.accentHex}1f`,
                borderColor: `${theme.accentHex}55`,
              }}
            >
              <BookOpen className="w-5 h-5" style={{ color: theme.accentHex }} />
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <h2 className="font-display text-base sm:text-lg font-bold tracking-wide">
                  {t.piecesBookTitle}
                </h2>
                <span className="font-mono-tabular text-xs font-semibold opacity-75">
                  {filteredItems.length} / {CATALOG_ITEMS.length} {t.items}
                </span>
              </div>
              <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                {t.piecesBookSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className={`p-2 rounded-lg border transition-colors cursor-pointer shrink-0 ${
              isLight
                ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                : 'bg-white/6 border-white/12 text-slate-300 hover:text-white hover:bg-white/12'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Category Filter Bar */}
        <div
          className="px-4 sm:px-6 py-3 border-b flex flex-col gap-2.5 shrink-0"
          style={{
            borderColor: isLight ? 'rgba(15,23,42,0.09)' : 'rgba(255,255,255,0.08)',
            backgroundColor: isLight ? '#ffffff' : 'rgba(0,0,0,0.18)',
          }}
        >
          <div className="relative">
            <Search
              className={`w-4 h-4 absolute top-1/2 -translate-y-1/2 ${
                isAr ? 'right-3' : 'left-3'
              } ${isLight ? 'text-slate-400' : 'text-slate-500'}`}
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.piecesBookSearchPlaceholder}
              className={`w-full py-2 rounded-lg border text-xs sm:text-sm outline-none transition-colors ${
                isAr ? 'pr-9 pl-9' : 'pl-9 pr-9'
              } ${
                isLight
                  ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-slate-500'
                  : 'bg-white/6 border-white/15 text-white placeholder:text-slate-500 focus:border-cyan-400/60'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className={`p-1 rounded absolute top-1/2 -translate-y-1/2 cursor-pointer ${
                  isAr ? 'left-2' : 'right-2'
                } ${isLight ? 'text-slate-500 hover:text-slate-900' : 'text-slate-400 hover:text-white'}`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {BOOK_CATEGORIES.map((cat) => {
              const active = activeCategory === cat && !searchQuery.trim();
              const count = categoryCounts[cat] ?? 0;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveCategory(cat);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                    active
                      ? 'border-transparent shadow-sm'
                      : isLight
                        ? 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                        : 'bg-white/6 border-white/10 text-slate-300 hover:bg-white/12 hover:text-white'
                  }`}
                  style={
                    active
                      ? {
                          backgroundColor: theme.accentHex,
                          color: theme.accentFgHex,
                        }
                      : undefined
                  }
                >
                  {categoryLabel(cat)} · {count}
                </button>
              );
            })}
          </div>
        </div>

        {/* Equipment Picture Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto console-scroll p-4 sm:p-6">
          {filteredItems.length === 0 ? (
            <div className="h-48 flex flex-col items-center justify-center gap-2 text-center opacity-75">
              <Speaker className="w-8 h-8 opacity-50" />
              <p className="text-sm font-medium">{t.piecesBookEmpty}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredItems.map((item) => {
                const dims = getBlockDimensions(item.type);
                return (
                  <div
                    key={item.type}
                    className={`rounded-xl border p-3 flex flex-col gap-2.5 transition-colors ${
                      isLight
                        ? 'bg-white border-slate-200 hover:border-slate-300'
                        : 'bg-white/[0.04] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <CatalogBookThumbnail item={item} />

                    <div className="flex-1 flex flex-col gap-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-sm font-bold leading-snug">
                          {item.label}
                        </h3>
                        <span
                          dir="ltr"
                          className={`font-mono-tabular text-[11px] shrink-0 ${
                            isLight ? 'text-slate-500' : 'text-slate-400'
                          }`}
                        >
                          {dims.w.toFixed(2)}×{dims.h.toFixed(2)}×{dims.d.toFixed(2)}m
                        </span>
                      </div>

                      <div
                        className="text-[11px] font-semibold tracking-wide"
                        style={{ color: theme.accentHex }}
                      >
                        {categoryLabel(item.category)}
                        {item.subGroup ? ` · ${item.subGroup}` : ''}
                      </div>

                      <p
                        className={`text-xs leading-relaxed ${
                          isLight ? 'text-slate-600' : 'text-slate-300'
                        }`}
                      >
                        {item.description}
                      </p>
                    </div>

                    {onSelectPiece && (
                      <button
                        type="button"
                        onClick={() => onSelectPiece(item.type)}
                        className="mt-auto w-full py-1.5 px-3 rounded-lg text-xs font-display font-bold flex items-center justify-center gap-1.5 transition-opacity hover:opacity-90 cursor-pointer"
                        style={{
                          backgroundColor: theme.accentHex,
                          color: theme.accentFgHex,
                        }}
                      >
                        <Hammer className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.piecesBookUseBtn}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
