import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileJson,
  FolderOpen,
  Landmark,
  Plus,
  Save,
  Trash2,
  Upload,
  Wifi,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { DualConnectionStatus, DualScreenRole } from '../sync/DualScreenPeer';
import type { SavedStageProject } from '../types/stage';

export type ProjectModalTab = 'save' | 'load';

interface ProjectManagerModalProps {
  open: boolean;
  initialTab: ProjectModalTab;
  projects: SavedStageProject[];
  activeProjectId: string | null;
  activeProjectName: string;
  currentBlockCount: number;
  dualRole?: DualScreenRole;
  dualStatus?: DualConnectionStatus;
  dualRoomCode?: string;
  onClose: () => void;
  onSaveProject: (name: string, overwriteActive: boolean) => void;
  onLoadProject: (project: SavedStageProject) => void;
  onDeleteProject: (projectId: string) => void;
  onExportCurrentJson: (name: string) => void;
  onExportProjectJson: (project: SavedStageProject) => void;
  onImportProjectJson: (file: File) => Promise<void>;
  onSyncStageToRemote?: (nameDraft: string, projectOverride?: SavedStageProject) => void;
  onOpenStageSets?: () => void;
}

function formatDate(ts: number): string {
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const ProjectManagerModal: React.FC<ProjectManagerModalProps> = ({
  open,
  initialTab,
  projects,
  activeProjectId,
  activeProjectName,
  currentBlockCount,
  dualRole = 'none',
  dualStatus = 'idle',
  dualRoomCode = '',
  onClose,
  onSaveProject,
  onLoadProject,
  onDeleteProject,
  onExportCurrentJson,
  onExportProjectJson,
  onImportProjectJson,
  onSyncStageToRemote,
  onOpenStageSets,
}) => {
  const { t } = useI18n();
  const [nameDraft, setNameDraft] = useState(activeProjectName || 'Stage Project 1');
  const [importError, setImportError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ProjectModalTab>(initialTab);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setNameDraft(activeProjectName || `Stage Build ${projects.length + 1}`);
      setImportError(null);
    }
  }, [open, initialTab, activeProjectName, projects.length]);

  if (!open) return null;

  const activeSaved = projects.find((p) => p.id === activeProjectId) ?? null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    try {
      await onImportProjectJson(file);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import JSON project.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Project Manager"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-3"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Import Project JSON File"
      />

      <div className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-2xl bg-white border border-slate-200 text-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <FileJson className="w-4 h-4 text-sky-600" />
            <h2 className="font-display text-sm sm:text-base font-bold tracking-wider text-slate-900 uppercase">
              {t.pmTitle}
            </h2>
            <span className="font-mono-tabular text-[11px] text-slate-500">
              ({currentBlockCount} {t.items})
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="p-1.5 rounded-lg bg-white hover:bg-slate-200 border border-slate-200 text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switch Tabs */}
        <div className="px-4 pt-3 flex items-center gap-2 shrink-0 bg-white">
          <button
            type="button"
            onClick={() => setActiveTab('save')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
              activeTab === 'save'
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            <span>{t.pmSaveTab}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('load')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
              activeTab === 'load'
                ? 'bg-amber-500 border-amber-500 text-white'
                : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>{t.pmLoadTab} ({projects.length})</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto console-scroll p-4 flex flex-col gap-4 bg-white">
          {importError && (
            <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {importError}
            </div>
          )}

          {/* WebRTC Peer Sync Bar + Manual Fallback */}
          {onSyncStageToRemote && (
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Wifi
                  className={`w-4 h-4 shrink-0 ${
                    dualStatus === 'connected' ? 'text-emerald-600' : 'text-sky-600'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                    <span>
                      {dualStatus === 'connected'
                        ? dualRole === 'display'
                          ? `Remote Controller Linked · Room ${dualRoomCode}`
                          : `Stage Display Linked · Room ${dualRoomCode}`
                        : 'WebRTC Remote Stage Sync'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {dualStatus === 'connected'
                      ? 'Saving automatically syncs to the paired device, or push manually anytime.'
                      : 'Pair via 4-digit Room Code to auto-sync saved custom stages to your remote.'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSyncStageToRemote(nameDraft)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer shrink-0 border transition-colors ${
                  dualStatus === 'connected'
                    ? 'bg-sky-600 hover:bg-sky-500 border-sky-600 text-white'
                    : 'bg-white hover:bg-sky-100 border-sky-300 text-sky-700'
                }`}
              >
                <Wifi className="w-3.5 h-3.5" />
                <span>
                  {dualStatus === 'connected' ? 'Sync Stage to Remote' : 'Pair & Sync Stage'}
                </span>
              </button>
            </div>
          )}

          {/* Save Current Build Section */}
          {activeTab === 'save' && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="project-name-input"
                  className="font-display text-[11px] font-bold tracking-wider text-slate-700 uppercase"
                >
                  Project Name
                </label>
                <input
                  id="project-name-input"
                  type="text"
                  maxLength={48}
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  placeholder="Main Stage Build"
                  className="h-10 px-3 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 outline-none focus:border-sky-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeSaved && (
                  <button
                    type="button"
                    onClick={() => onSaveProject(nameDraft, true)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Update "{activeSaved.name}"</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onSaveProject(nameDraft, false)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{activeSaved ? 'Save As New Project' : 'Save to Browser'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onExportCurrentJson(nameDraft)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold cursor-pointer ml-auto"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Project (.json)</span>
                </button>
              </div>

              <p className="text-[11px] text-slate-600">
                Saves all placed trusses, stage shapes, custom LED wall sizes, fixture calibrations,
                user cues, crowd, and barriers.
              </p>
            </div>
          )}

          {/* Pro Stage Sets Quick Launcher in Load Tab */}
          {activeTab === 'load' && onOpenStageSets && (
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-slate-700">
                <span className="font-bold text-sky-700">Pro Pre-Built Concert Stages:</span>{' '}
                Boiler Room Cage, Festival Mega-Rig, Techno Tunnel &amp; Sky Monument
              </div>
              <button
                type="button"
                onClick={onOpenStageSets}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
              >
                <Landmark className="w-3.5 h-3.5" />
                <span>Stage Sets</span>
              </button>
            </div>
          )}

          {/* Import File Bar */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-700">
              Restore or back up a stage build file from phone or computer storage
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onExportCurrentJson(nameDraft)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-indigo-600" />
                <span>Export (.json)</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-white text-xs font-bold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import Project (.json)</span>
              </button>
            </div>
          </div>

          {/* Saved Projects List */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-display text-[11px] font-bold tracking-wider text-slate-600 uppercase">
                Saved Browser Projects ({projects.length})
              </span>
            </div>

            {projects.length === 0 ? (
              <div className="p-6 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-500">
                No projects saved yet. Save your current stage build or import a{' '}
                <span className="font-mono-tabular text-slate-700">.json</span> backup file.
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {projects.map((proj) => {
                  const isActive = proj.id === activeProjectId;
                  return (
                    <div
                      key={proj.id}
                      className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                        isActive
                          ? 'bg-sky-50 border-sky-400'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-slate-900 truncate">
                            {proj.name}
                          </span>
                          {isActive && (
                            <span className="text-[10px] font-mono-tabular font-semibold text-sky-700 uppercase">
                              Active
                            </span>
                          )}
                          {proj.syncedFromDisplay && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-100 border border-sky-300 text-[9.5px] font-semibold text-sky-800">
                              Synced from Display
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono-tabular text-slate-500 mt-0.5">
                          {proj.blocks.length} objects · Saved {formatDate(proj.updatedAt)}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onLoadProject(proj)}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-bold cursor-pointer"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          <span>Load</span>
                        </button>
                        {onSyncStageToRemote && dualStatus === 'connected' && (
                          <button
                            type="button"
                            onClick={() => onSyncStageToRemote(proj.name, proj)}
                            title="Sync this saved stage to connected device"
                            className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 text-xs font-semibold cursor-pointer"
                          >
                            <Wifi className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Sync</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onExportProjectJson(proj)}
                          title="Export this project as .json"
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-indigo-600" />
                          <span className="hidden sm:inline">.json</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProject(proj.id)}
                          title="Delete saved project"
                          aria-label={`Delete ${proj.name}`}
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
