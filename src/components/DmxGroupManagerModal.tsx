import React, { useMemo, useState } from 'react';
import { Check, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { AppLanguage } from '../i18n/translations';
import {
  CATALOG_ITEMS,
  isAnyLedWallType,
  isProLaserType,
  type BlockType,
  type ConsoleState,
  type FixtureCalibration,
  type VoxelBlock,
} from '../types/stage';
import {
  DMX_GROUP_COLOR_PALETTE,
  MAX_DMX_GROUPS,
  MIN_DMX_GROUPS,
  buildGroupAssignmentPatch,
  buildReassignRemovedGroupPatch,
  countMembersPerDmxGroup,
  createNextDmxGroup,
  ensureDmxGroupsActiveMap,
  recolorDmxGroup,
  removeDmxGroup,
  renameDmxGroup,
  resolveBlockDmxGroup,
  resolveDmxGroupDefs,
} from '../stage/dmxGroups';
import { isAtmosFxType, isPyroFxTabType, isRfxConfigurableType } from '../stage/fxSetupHelpers';

interface DmxGroupManagerModalProps {
  open: boolean;
  blocks: VoxelBlock[];
  consoleState: ConsoleState;
  onClose: () => void;
  onChangeConsole: (patch: Partial<ConsoleState>) => void;
  onBatchUpdateBlockCalibrations?: (updates: Record<string, Partial<FixtureCalibration>>) => void;
  initialGroupId?: string;
}

const CATALOG_LABEL_MAP = new Map<BlockType, string>(
  CATALOG_ITEMS.map((c) => [c.type, c.shortLabel])
);

function getCopy(lang: AppLanguage) {
  if (lang === 'ar') {
    return {
      title: 'إدارة ڨروبات DMX',
      subtitle: 'اختار قداش من ڨروب تحب، سمّيهم، واختار شنوا تحط في كل ڨروب',
      addGroup: 'زيد ڨروب',
      done: 'تم',
      namePlaceholder: 'اسم الڨروب',
      color: 'اللون',
      fixturesInStage: 'القطع على المسرح',
      selectedCount: (n: number) => `${n} قطعة`,
      quickAdd: 'إضافة سريعة:',
      allLasers: 'كل الليزر',
      allLights: 'كل الإضاءة',
      allLed: 'الشاشات',
      allPyro: 'الناريات',
      resetDefault: '4 افتراضية',
      noFixtures: 'ما فماش أجهزة قابلة للتحكم على المسرح بعد. زيدهم من Builder.',
      searchPlaceholder: 'لوج على قطعة...',
      inGroup: 'موجود',
      on: 'مشتغل',
      off: 'مطفي',
    };
  }
  if (lang === 'fr') {
    return {
      title: 'Groupes DMX',
      subtitle: 'Choisissez le nombre de groupes et les appareils de chaque groupe',
      addGroup: 'Nouveau groupe',
      done: 'Terminé',
      namePlaceholder: 'Nom du groupe',
      color: 'Couleur',
      fixturesInStage: 'Appareils sur scène',
      selectedCount: (n: number) => `${n} app.`,
      quickAdd: 'Ajout rapide :',
      allLasers: 'Lasers',
      allLights: 'Lumières',
      allLed: 'Écrans LED',
      allPyro: 'Pyro / FX',
      resetDefault: '4 par défaut',
      noFixtures: 'Aucun appareil configurable sur la scène.',
      searchPlaceholder: 'Rechercher...',
      inGroup: 'Dedans',
      on: 'ON',
      off: 'OFF',
    };
  }
  return {
    title: 'DMX Group Manager',
    subtitle: 'Choose how many groups you want and pick which fixtures go inside each',
    addGroup: 'Add Group',
    done: 'Done',
    namePlaceholder: 'Group name',
    color: 'Color',
    fixturesInStage: 'Stage Fixtures',
    selectedCount: (n: number) => `${n} ${n === 1 ? 'unit' : 'units'}`,
    quickAdd: 'Quick add:',
    allLasers: 'All Lasers',
    allLights: 'All Lights',
    allLed: 'LED Screens',
    allPyro: 'All Pyro',
    resetDefault: 'Reset 4',
    noFixtures: 'No controllable fixtures on stage yet. Add them in Builder.',
    searchPlaceholder: 'Filter fixtures...',
    inGroup: 'In group',
    on: 'ON',
    off: 'OFF',
  };
}

function getFixtureDisplayName(block: VoxelBlock, index: number): string {
  const base = CATALOG_LABEL_MAP.get(block.type) ?? block.type;
  return `${base} #${index + 1}`;
}

export const DmxGroupManagerModal: React.FC<DmxGroupManagerModalProps> = ({
  open,
  blocks,
  consoleState,
  onClose,
  onChangeConsole,
  onBatchUpdateBlockCalibrations,
  initialGroupId,
}) => {
  const { language } = useI18n();
  const c = getCopy(language);
  const defs = useMemo(() => resolveDmxGroupDefs(consoleState), [consoleState]);
  const [selectedId, setSelectedId] = useState<string>(() =>
    initialGroupId && defs.some((g) => g.id === initialGroupId) ? initialGroupId : defs[0]?.id ?? 'A'
  );
  const [search, setSearch] = useState('');

  const activeGroup = defs.find((g) => g.id === selectedId) ?? defs[0];

  const configurableBlocks = useMemo(() => {
    const typeCounts = new Map<BlockType, number>();
    return blocks
      .filter((b) => isRfxConfigurableType(b.type))
      .map((b) => {
        const idx = typeCounts.get(b.type) ?? 0;
        typeCounts.set(b.type, idx + 1);
        return {
          block: b,
          displayName: getFixtureDisplayName(b, idx),
        };
      });
  }, [blocks]);

  const memberCounts = useMemo(
    () => countMembersPerDmxGroup(blocks, defs, consoleState.modelCalibrations),
    [blocks, defs, consoleState.modelCalibrations]
  );

  const filteredFixtures = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return configurableBlocks;
    return configurableBlocks.filter(
      (item) =>
        item.displayName.toLowerCase().includes(q) ||
        item.block.type.toLowerCase().includes(q)
    );
  }, [configurableBlocks, search]);

  if (!open || !activeGroup) return null;

  const groupDefMap = new Map(defs.map((g) => [g.id, g]));

  const handleAddGroup = () => {
    const res = createNextDmxGroup(defs);
    if (!res) return;
    onChangeConsole({
      dmxGroupDefs: res.defs,
      dmxGroups: ensureDmxGroupsActiveMap(res.defs, consoleState.dmxGroups),
    });
    setSelectedId(res.created.id);
  };

  const handleDeleteGroup = (id: string) => {
    const res = removeDmxGroup(defs, id, consoleState.dmxGroups);
    if (!res) return;
    const reassign = buildReassignRemovedGroupPatch(
      blocks,
      id,
      res.fallbackId,
      consoleState.modelCalibrations
    );
    if (onBatchUpdateBlockCalibrations && Object.keys(reassign).length > 0) {
      onBatchUpdateBlockCalibrations(reassign);
    }
    onChangeConsole({
      dmxGroupDefs: res.defs,
      dmxGroups: res.dmxGroups,
    });
    if (selectedId === id) {
      setSelectedId(res.fallbackId);
    }
  };

  const handleRename = (id: string, nextLabel: string) => {
    onChangeConsole({
      dmxGroupDefs: renameDmxGroup(defs, id, nextLabel),
    });
  };

  const handleRecolor = (id: string, color: string) => {
    onChangeConsole({
      dmxGroupDefs: recolorDmxGroup(defs, id, color),
    });
  };

  const handleToggleGroupPower = (id: string) => {
    const cur = consoleState.dmxGroups?.[id] !== false;
    onChangeConsole({
      dmxGroups: {
        ...ensureDmxGroupsActiveMap(defs, consoleState.dmxGroups),
        [id]: !cur,
      },
    });
  };

  const handleToggleBlockInActiveGroup = (block: VoxelBlock) => {
    if (!onBatchUpdateBlockCalibrations) return;
    const curGroup = resolveBlockDmxGroup(block, defs, consoleState.modelCalibrations);
    if (curGroup === activeGroup.id) {
      const other = defs.find((g) => g.id !== activeGroup.id);
      if (!other) return;
      onBatchUpdateBlockCalibrations(buildGroupAssignmentPatch([block.id], other.id));
    } else {
      onBatchUpdateBlockCalibrations(buildGroupAssignmentPatch([block.id], activeGroup.id));
    }
  };

  const handleBulkAssign = (category: 'lasers' | 'lights' | 'led' | 'pyro') => {
    if (!onBatchUpdateBlockCalibrations) return;
    const ids = configurableBlocks
      .filter(({ block }) => {
        if (category === 'lasers') return isProLaserType(block.type);
        if (category === 'led') return isAnyLedWallType(block.type);
        if (category === 'pyro') return isPyroFxTabType(block.type) || isAtmosFxType(block.type);
        return (
          !isProLaserType(block.type) &&
          !isAnyLedWallType(block.type) &&
          !isPyroFxTabType(block.type) &&
          !isAtmosFxType(block.type)
        );
      })
      .map((item) => item.block.id);
    if (ids.length === 0) return;
    onBatchUpdateBlockCalibrations(buildGroupAssignmentPatch(ids, activeGroup.id));
  };

  const handleResetDefaults = () => {
    if (onBatchUpdateBlockCalibrations) {
      const keep = new Set(['A', 'B', 'C', 'D']);
      const orphanedIds = blocks
        .filter((b) => !keep.has(resolveBlockDmxGroup(b, defs, consoleState.modelCalibrations)))
        .map((b) => b.id);
      if (orphanedIds.length > 0) {
        onBatchUpdateBlockCalibrations(buildGroupAssignmentPatch(orphanedIds, 'A'));
      }
    }
    onChangeConsole({
      dmxGroupDefs: undefined,
      dmxGroups: { A: true, B: true, C: true, D: true },
    });
    setSelectedId('A');
  };

  const activeIsOn = consoleState.dmxGroups?.[activeGroup.id] !== false;

  return (
    <div
      data-testid="dmx-group-manager-modal"
      role="dialog"
      aria-modal="true"
      aria-label={c.title}
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/55 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[86dvh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-[0_28px_80px_rgba(15,23,42,0.35)] text-slate-900 overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-sm font-bold text-slate-900 truncate">
                {c.title}
              </h2>
              <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-mono-tabular font-bold">
                {defs.length} / {MAX_DMX_GROUPS}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 truncate">{c.subtitle}</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="h-8 px-2.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-600 flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span className="hidden sm:inline">{c.resetDefault}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close DMX Group Manager"
              className="h-8 w-8 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 text-slate-600 hover:text-rose-700 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
          {/* Left: Dynamic Groups List */}
          <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-slate-200 p-3 flex flex-col gap-2 bg-slate-50/60 overflow-y-auto console-scroll max-h-[34dvh] md:max-h-none">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="dmx-add-group-btn"
                onClick={handleAddGroup}
                disabled={defs.length >= MAX_DMX_GROUPS}
                className="flex-1 h-9 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>{c.addGroup}</span>
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              {defs.map((grp) => {
                const isSelected = grp.id === activeGroup.id;
                const isOn = consoleState.dmxGroups?.[grp.id] !== false;
                const count = memberCounts[grp.id] ?? 0;
                return (
                  <div
                    key={grp.id}
                    data-testid={`dmx-group-row-${grp.id}`}
                    onClick={() => setSelectedId(grp.id)}
                    className={`p-2 rounded-xl border flex items-center gap-2 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-white border-sky-500 ring-2 ring-sky-500/20 shadow-xs'
                        : 'bg-white/80 hover:bg-white border-slate-200'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/10"
                      style={{ backgroundColor: grp.color }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {grp.label}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono-tabular">
                        {c.selectedCount(count)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleGroupPower(grp.id);
                      }}
                      className={`h-6 px-2 rounded-md text-[10px] font-bold cursor-pointer border ${
                        isOn
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                          : 'bg-slate-100 border-slate-300 text-slate-500'
                      }`}
                    >
                      {isOn ? c.on : c.off}
                    </button>
                    {defs.length > MIN_DMX_GROUPS && (
                      <button
                        type="button"
                        data-testid={`dmx-delete-group-${grp.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteGroup(grp.id);
                        }}
                        aria-label={`Delete ${grp.label}`}
                        className="h-6 w-6 rounded-md bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Active Group Editor & Fixture Picker */}
          <div className="md:col-span-7 p-3 flex flex-col gap-3 min-h-0 overflow-hidden">
            {/* Rename + Color + Power */}
            <div className="flex flex-col gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  data-testid="dmx-group-name-input"
                  value={activeGroup.label}
                  maxLength={22}
                  onChange={(e) => handleRename(activeGroup.id, e.target.value)}
                  placeholder={c.namePlaceholder}
                  aria-label={c.namePlaceholder}
                  className="flex-1 h-9 px-3 rounded-xl bg-slate-50 border border-slate-300 focus:border-sky-500 text-xs font-bold text-slate-900 outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleToggleGroupPower(activeGroup.id)}
                  className={`h-9 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                    activeIsOn
                      ? 'bg-emerald-600 border-emerald-700 text-white'
                      : 'bg-slate-100 border-slate-300 text-slate-600'
                  }`}
                >
                  {activeIsOn ? c.on : c.off}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-500">{c.color}</span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {DMX_GROUP_COLOR_PALETTE.map((hex) => {
                    const active = activeGroup.color.toLowerCase() === hex.toLowerCase();
                    return (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => handleRecolor(activeGroup.id, hex)}
                        aria-label={`Color ${hex}`}
                        className={`w-6 h-6 rounded-full border cursor-pointer transition-transform ${
                          active ? 'scale-110 ring-2 ring-slate-900 border-white' : 'border-slate-300'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Quick Category Add */}
            {onBatchUpdateBlockCalibrations && configurableBlocks.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 shrink-0">
                <span className="text-[10.5px] font-bold text-slate-500">{c.quickAdd}</span>
                <button
                  type="button"
                  onClick={() => handleBulkAssign('lasers')}
                  className="h-7 px-2 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-[10.5px] font-bold cursor-pointer"
                >
                  + {c.allLasers}
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkAssign('lights')}
                  className="h-7 px-2 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[10.5px] font-bold cursor-pointer"
                >
                  + {c.allLights}
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkAssign('led')}
                  className="h-7 px-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[10.5px] font-bold cursor-pointer"
                >
                  + {c.allLed}
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkAssign('pyro')}
                  className="h-7 px-2 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-[10.5px] font-bold cursor-pointer"
                >
                  + {c.allPyro}
                </button>
              </div>
            )}

            {/* Fixture Checklist */}
            <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
              <div className="flex items-center justify-between gap-2 shrink-0">
                <span className="text-[11px] font-bold text-slate-700">
                  {c.fixturesInStage} ({configurableBlocks.length})
                </span>
                {configurableBlocks.length > 6 && (
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={c.searchPlaceholder}
                    className="h-7 w-36 sm:w-44 px-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] outline-none focus:border-sky-500"
                  />
                )}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto console-scroll pr-1">
                {configurableBlocks.length === 0 ? (
                  <div className="p-6 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-500">
                    {c.noFixtures}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {filteredFixtures.map(({ block, displayName }) => {
                      const assignedId = resolveBlockDmxGroup(
                        block,
                        defs,
                        consoleState.modelCalibrations
                      );
                      const inActive = assignedId === activeGroup.id;
                      const assignedMeta = groupDefMap.get(assignedId);
                      return (
                        <button
                          key={block.id}
                          type="button"
                          onClick={() => handleToggleBlockInActiveGroup(block)}
                          disabled={!onBatchUpdateBlockCalibrations}
                          className={`px-2.5 py-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors disabled:opacity-60 ${
                            inActive
                              ? 'bg-sky-50 border-sky-400 text-slate-900'
                              : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 ${
                                inActive
                                  ? 'border-transparent text-white'
                                  : 'bg-white border-slate-300'
                              }`}
                              style={inActive ? { backgroundColor: activeGroup.color } : undefined}
                            >
                              {inActive && <Check className="w-3 h-3" />}
                            </span>
                            <span className="text-[11px] font-semibold truncate">
                              {displayName}
                            </span>
                          </div>
                          {!inActive && assignedMeta && (
                            <span
                              className="px-1.5 py-0.5 rounded text-[9px] font-bold text-white shrink-0 truncate max-w-[74px]"
                              style={{ backgroundColor: assignedMeta.color }}
                            >
                              {assignedMeta.label}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
          >
            {c.done}
          </button>
        </div>
      </div>
    </div>
  );
};
