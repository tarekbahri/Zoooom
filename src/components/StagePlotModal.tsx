import React, { useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Printer,
  Scale,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { AppLanguage } from '../i18n/translations';
import type { VoxelBlock } from '../types/stage';
import {
  BUILDER_LAYERS,
  classifyBlockLayer,
  type BuilderLayerId,
  type BuilderLayerMeta,
} from '../utils/builderProTools';
import {
  buildDmxPatchCsv,
  buildPrintableStagePlotHtml,
  buildStagePlotReport,
  type TechnicalRiderMeta,
} from '../utils/stagePlotReport';
import {
  buildGdtfFixtureTypeXml,
  buildMvrSceneDescriptionXml,
  parseDmxPatchCsvToBlocks,
  parseMvrXmlToBlocks,
} from '../utils/mvrInterop';
import {
  DEFAULT_FOCUS_POINTS,
  aimBlockAtFocusPoint,
  type FocusPoint,
} from '../utils/focusPoints';
import { sanitizeDownloadName, triggerBlobDownload } from '../utils/showRecorder';

interface StagePlotModalProps {
  open: boolean;
  blocks: readonly VoxelBlock[];
  projectName: string;
  djName: string;
  onClose: () => void;
  onImportBlocks?: (blocks: VoxelBlock[]) => void;
  onUpdateBlocks?: (updater: (prev: VoxelBlock[]) => VoxelBlock[] | null) => void;
}

type PlotTab = 'top' | 'front' | 'patch' | 'power' | 'focus';

const LAYER_COLORS: Record<BuilderLayerId, string> = {
  stage_led: '#38bdf8',
  rigging: '#94a3b8',
  lasers: '#22d3ee',
  lighting_fx: '#f59e0b',
  audio: '#a78bfa',
  crowd: '#34d399',
  custom_3d: '#f472b6',
};

const STAGE_PLOT_COPY: Record<
  AppLanguage,
  {
    title: string;
    closeAria: string;
    topSvgLabel: string;
    frontSvgLabel: string;
    upstageAxis: string;
    frontAxis: string;
    audienceAxis: string;
    downloadedHtml: string;
    downloadedCsv: string;
    printOpened: string;
    tabTop: string;
    tabFront: string;
    tabPatch: (n: number) => string;
    tabPower: string;
    printPdf: string;
    totalFixtures: string;
    flown: string;
    powerLoad: string;
    rigWeight: string;
    dmxUniverses: string;
    patched: string;
    emptyPlot: string;
    fixtureCol: string;
    dmxAddressCol: string;
    modeCol: string;
    coordsCol: string;
    loadCol: string;
    emptyDmx: string;
    threePhaseLabel: string;
    singlePhaseEuLabel: string;
    singlePhaseUsLabel: string;
    perPhase: string;
    equipmentCol: string;
    qtyCol: string;
    unitWattsCol: string;
    totalKwCol: string;
    totalKgCol: string;
    disclaimer: string;
  }
> = {
  en: {
    title: 'Technical Production Sheet & Stage Plot',
    closeAria: 'Close Stage Plot',
    topSvgLabel: '2D Top Stage Plan',
    frontSvgLabel: '2D Front Elevation Plan',
    upstageAxis: 'UPSTAGE / BACKDROP (-Z)',
    frontAxis: 'FRONT ELEVATION — TRIM HEIGHTS (Y)',
    audienceAxis: 'AUDIENCE / FOH (+Z)',
    downloadedHtml: 'Downloaded printable technical sheet (.html).',
    downloadedCsv: 'Downloaded DMX patch list (.csv).',
    printOpened: 'Print dialog opened — choose "Save as PDF".',
    tabTop: '2D Top Plan',
    tabFront: 'Front Elevation',
    tabPatch: (n) => `DMX Patch (${n})`,
    tabPower: 'Power & Weight',
    printPdf: 'Print / PDF',
    totalFixtures: 'Total Fixtures',
    flown: 'flown',
    powerLoad: 'Est. Power Load',
    rigWeight: 'Est. Rig Weight',
    dmxUniverses: 'DMX Universes',
    patched: 'patched',
    emptyPlot: 'No fixtures placed yet — load a Stage Set or place blocks in Builder to populate the plot.',
    fixtureCol: 'Fixture',
    dmxAddressCol: 'DMX Address',
    modeCol: 'Mode',
    coordsCol: 'Stage Coords',
    loadCol: 'Load',
    emptyDmx: 'No DMX-addressable fixtures placed yet.',
    threePhaseLabel: '400V / 230V 3-Phase (PF 0.92)',
    singlePhaseEuLabel: '230V Single-Phase (EU/TN)',
    singlePhaseUsLabel: '120V Single-Phase (US)',
    perPhase: 'A / phase',
    equipmentCol: 'Equipment',
    qtyCol: 'Qty',
    unitWattsCol: 'Unit W',
    totalKwCol: 'Total kW',
    totalKgCol: 'Total kg',
    disclaimer:
      'Note: Power and rigging load figures are touring-grade planning estimates; verify final safety factors with a certified rigger.',
  },
  fr: {
    title: 'Fiche technique de production & Stage Plot',
    closeAria: 'Fermer le plan de scène',
    topSvgLabel: 'Plan de scène 2D (dessus)',
    frontSvgLabel: 'Élévation frontale 2D',
    upstageAxis: 'FOND DE SCÈNE (-Z)',
    frontAxis: 'ÉLÉVATION FRONTALE — HAUTEURS (Y)',
    audienceAxis: 'PUBLIC / RÉGIE FOH (+Z)',
    downloadedHtml: 'Fiche technique imprimable téléchargée (.html).',
    downloadedCsv: 'Liste de patch DMX téléchargée (.csv).',
    printOpened: 'Fenêtre d’impression ouverte — choisissez « Enregistrer en PDF ».',
    tabTop: 'Plan 2D Dessus',
    tabFront: 'Vue de face',
    tabPatch: (n) => `Patch DMX (${n})`,
    tabPower: 'Puissance & Poids',
    printPdf: 'Imprimer / PDF',
    totalFixtures: 'Total Équipements',
    flown: 'accrochés',
    powerLoad: 'Charge électrique est.',
    rigWeight: 'Poids total est.',
    dmxUniverses: 'Univers DMX',
    patched: 'patchés',
    emptyPlot: 'Aucun équipement placé — chargez un set ou placez des éléments dans le Builder pour remplir le plan.',
    fixtureCol: 'Projecteur / Module',
    dmxAddressCol: 'Adresse DMX',
    modeCol: 'Canaux',
    coordsCol: 'Position scène',
    loadCol: 'Charge',
    emptyDmx: 'Aucun équipement adressable en DMX pour le moment.',
    threePhaseLabel: '400V / 230V Triphasé (PF 0,92)',
    singlePhaseEuLabel: '230V Monophasé (EU/TN)',
    singlePhaseUsLabel: '120V Monophasé (US)',
    perPhase: 'A / phase',
    equipmentCol: 'Équipement',
    qtyCol: 'Qté',
    unitWattsCol: 'W / unité',
    totalKwCol: 'Total kW',
    totalKgCol: 'Total kg',
    disclaimer:
      'Note : Les valeurs de puissance et de charge sont des estimations de tournée ; faites valider les coefficients de sécurité par un rigger certifié.',
  },
  de: {
    title: 'Technisches Produktionsblatt & Stage Plot',
    closeAria: 'Stage Plot schließen',
    topSvgLabel: '2D-Draufsicht (Bühnenplan)',
    frontSvgLabel: '2D-Frontansicht (Höhenplan)',
    upstageAxis: 'BÜHNENHINTERGRUND (-Z)',
    frontAxis: 'FRONTANSICHT — TRIMMHÖHEN (Y)',
    audienceAxis: 'PUBLIKUM / FOH (+Z)',
    downloadedHtml: 'Druckbares Technikblatt heruntergeladen (.html).',
    downloadedCsv: 'DMX-Patchliste heruntergeladen (.csv).',
    printOpened: 'Druckdialog geöffnet — wählen Sie „Als PDF speichern“.',
    tabTop: '2D-Draufsicht',
    tabFront: 'Frontansicht',
    tabPatch: (n) => `DMX-Patch (${n})`,
    tabPower: 'Strom & Gewicht',
    printPdf: 'Drucken / PDF',
    totalFixtures: 'Geräte gesamt',
    flown: 'geflogen',
    powerLoad: 'Gesch. Stromlast',
    rigWeight: 'Gesch. Rig-Gewicht',
    dmxUniverses: 'DMX-Universen',
    patched: 'gepatcht',
    emptyPlot: 'Noch keine Geräte platziert — laden Sie ein Stage-Set oder platzieren Sie Elemente im Builder.',
    fixtureCol: 'Gerät',
    dmxAddressCol: 'DMX-Adresse',
    modeCol: 'Kanäle',
    coordsCol: 'Bühnenkoordinaten',
    loadCol: 'Last',
    emptyDmx: 'Noch keine DMX-fähigen Geräte platziert.',
    threePhaseLabel: '400V / 230V Drehstrom (PF 0,92)',
    singlePhaseEuLabel: '230V Wechselstrom (EU/TN)',
    singlePhaseUsLabel: '120V Wechselstrom (US)',
    perPhase: 'A / Phase',
    equipmentCol: 'Gerät',
    qtyCol: 'Anz.',
    unitWattsCol: 'W / Stk.',
    totalKwCol: 'Gesamt kW',
    totalKgCol: 'Gesamt kg',
    disclaimer:
      'Hinweis: Leistungs- und Gewichtswerte sind Richtwerte für die Tourplanung; lassen Sie Sicherheitsfaktoren immer durch zertifizierte Rigger prüfen.',
  },
  ar: {
    title: 'الدوسيي التقني ومخطط المسرح (Stage Plot)',
    closeAria: 'إغلاق مخطط المسرح',
    topSvgLabel: 'مخطط علوي 2D للمسرح',
    frontSvgLabel: 'واجهة أمامية 2D والارتفاعات',
    upstageAxis: 'خلفية المسرح / UPSTAGE (-Z)',
    frontAxis: 'الواجهة الأمامية — الارتفاعات (Y)',
    audienceAxis: 'الجمهور / FOH (+Z)',
    downloadedHtml: 'تم تحميل الملف التقني بنجاح',
    downloadedCsv: 'تم تحميل جدول DMX بصيغة CSV',
    printOpened: 'تم فتح نافذة الطباعة / حفظ PDF',
    tabTop: 'مخطط علوي 2D',
    tabFront: 'واجهة أمامية 2D',
    tabPatch: (n) => `جدول DMX (${n})`,
    tabPower: 'الكهرباء والوزن',
    printPdf: 'طباعة / PDF',
    totalFixtures: 'مجموع المعدّات',
    flown: 'معلّق',
    powerLoad: 'استهلاك الكهرباء',
    rigWeight: 'الوزن التقريبي',
    dmxUniverses: 'عالم الـDMX',
    patched: 'مرقّم',
    emptyPlot: 'المسرح فارغ حالياً — ضع بعض المعدّات أو حمّل ستيج جاهز ليظهر المخطط.',
    fixtureCol: 'المعدّة',
    dmxAddressCol: 'عنوان DMX',
    modeCol: 'قنوات',
    coordsCol: 'الموقع',
    loadCol: 'طاقة',
    emptyDmx: 'لا توجد أجهزة DMX مضافة بعد.',
    threePhaseLabel: '400V / 230V 3-Phase (PF 0.92)',
    singlePhaseEuLabel: '230V Single-Phase (EU/TN)',
    singlePhaseUsLabel: '120V Single-Phase (US)',
    perPhase: 'A / فاز',
    equipmentCol: 'المعدّة',
    qtyCol: 'العدد',
    unitWattsCol: 'واط/قطعة',
    totalKwCol: 'المجموع kW',
    totalKgCol: 'الوزن kg',
    disclaimer:
      'ملاحظة: حسابات الكهرباء والوزن تقديرية للتخطيط الأولي — تأكّد دائماً مع مهندس تقني معتمد قبل التركيب الفعلي.',
  },
};

function getLayerLabel(layer: BuilderLayerMeta, language: AppLanguage): string {
  if (language === 'fr') return layer.labelFr;
  if (language === 'de') return layer.labelDe;
  if (language === 'ar') return layer.labelAr;
  return layer.label;
}

const InteractiveStagePlotSvg: React.FC<{
  blocks: readonly VoxelBlock[];
  view: 'top' | 'front';
  language: AppLanguage;
}> = ({ blocks, view, language }) => {
  const copy = STAGE_PLOT_COPY[language] ?? STAGE_PLOT_COPY.en;
  const W = 760;
  const H = 370;
  const pad = 42;

  const halfX = Math.max(14, ...blocks.map((b) => Math.abs(b.gx) + 3));
  const minZ = Math.min(-12, ...blocks.map((b) => b.gz - 3));
  const maxZ = Math.max(12, ...blocks.map((b) => b.gz + 3));
  const maxY = Math.max(12, ...blocks.map((b) => b.gy + 3));

  const mapX = (x: number) => pad + ((x + halfX) / (halfX * 2)) * (W - pad * 2);
  const mapZ = (z: number) => pad + ((z - minZ) / Math.max(1, maxZ - minZ)) * (H - pad * 2);
  const mapY = (y: number) => H - pad - (y / Math.max(1, maxY)) * (H - pad * 2);

  const xTicks: number[] = [];
  for (let gx = -Math.ceil(halfX / 4) * 4; gx <= halfX; gx += 4) xTicks.push(gx);

  const vTicks: number[] = [];
  if (view === 'top') {
    for (let gz = Math.ceil(minZ / 4) * 4; gz <= maxZ; gz += 4) vTicks.push(gz);
  } else {
    for (let gy = 0; gy <= maxY; gy += 3) vTicks.push(gy);
  }

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-auto rounded-lg border border-slate-300 bg-slate-50"
      role="img"
      aria-label={view === 'top' ? copy.topSvgLabel : copy.frontSvgLabel}
    >
      <rect x={pad} y={pad} width={W - pad * 2} height={H - pad * 2} fill="#ffffff" stroke="rgba(14,165,233,0.45)" strokeWidth={1} />
      {xTicks.map((gx) => {
        const px = mapX(gx);
        const isCenter = gx === 0;
        return (
          <g key={`x-${gx}`}>
            <line
              x1={px}
              y1={pad}
              x2={px}
              y2={H - pad}
              stroke={isCenter ? 'rgba(2,132,199,0.55)' : 'rgba(148,163,184,0.28)'}
              strokeWidth={isCenter ? 1.4 : 0.8}
              strokeDasharray={isCenter ? '5 4' : undefined}
            />
            <text x={px} y={H - pad + 14} textAnchor="middle" fontSize={9} fontFamily="monospace" fill="#475569">
              {gx}m
            </text>
          </g>
        );
      })}
      {vTicks.map((val) => {
        const py = view === 'top' ? mapZ(val) : mapY(val);
        const isZero = val === 0;
        return (
          <g key={`v-${val}`}>
            <line
              x1={pad}
              y1={py}
              x2={W - pad}
              y2={py}
              stroke={isZero ? 'rgba(2,132,199,0.6)' : 'rgba(148,163,184,0.28)'}
              strokeWidth={isZero ? 1.5 : 0.8}
            />
            <text x={pad - 6} y={py + 3} textAnchor="end" fontSize={9} fontFamily="monospace" fill="#475569">
              {val}m
            </text>
          </g>
        );
      })}
      <text x={W / 2} y={pad - 14} textAnchor="middle" fontSize={10} fontWeight="bold" fill="#334155">
        {view === 'top' ? copy.upstageAxis : copy.frontAxis}
      </text>
      {view === 'top' && (
        <text x={W / 2} y={H - 8} textAnchor="middle" fontSize={10} fontWeight="bold" fill="#334155">
          {copy.audienceAxis}
        </text>
      )}
      {blocks.map((b) => {
        const layer = classifyBlockLayer(b.type);
        const col = LAYER_COLORS[layer];
        const px = mapX(b.gx);
        const py = view === 'top' ? mapZ(b.gz) : mapY(b.gy);
        const tip = `${b.type} (X:${b.gx.toFixed(1)}m Y:${b.gy.toFixed(1)}m Z:${b.gz.toFixed(1)}m)`;
        if (layer === 'lasers') {
          return (
            <polygon
              key={b.id}
              points={`${px},${py - 5.5} ${px + 5.5},${py + 4.5} ${px - 5.5},${py + 4.5}`}
              fill={col}
              fillOpacity={0.95}
              stroke="#0f172a"
              strokeWidth={0.9}
            >
              <title>{tip}</title>
            </polygon>
          );
        }
        if (layer === 'stage_led') {
          const rw = b.type === 'stage_block' ? 14 : 11;
          const rh = b.type === 'stage_block' ? 10 : 6;
          return (
            <rect
              key={b.id}
              x={px - rw / 2}
              y={py - rh / 2}
              width={rw}
              height={rh}
              rx={1.5}
              fill={col}
              fillOpacity={0.85}
              stroke="#0284c7"
              strokeWidth={1}
            >
              <title>{tip}</title>
            </rect>
          );
        }
        if (layer === 'rigging') {
          return (
            <rect
              key={b.id}
              x={px - 4}
              y={py - 4}
              width={8}
              height={8}
              fill="none"
              stroke="#475569"
              strokeWidth={1.5}
            >
              <title>{tip}</title>
            </rect>
          );
        }
        return (
          <circle
            key={b.id}
            cx={px}
            cy={py}
            r={layer === 'crowd' ? 3.2 : 4.2}
            fill={col}
            fillOpacity={0.95}
            stroke="#0f172a"
            strokeWidth={0.8}
          >
            <title>{tip}</title>
          </circle>
        );
      })}
    </svg>
  );
};

export const StagePlotModal: React.FC<StagePlotModalProps> = ({
  open,
  blocks,
  projectName,
  djName,
  onClose,
  onImportBlocks,
  onUpdateBlocks,
}) => {
  const { language } = useI18n();
  const copy = STAGE_PLOT_COPY[language] ?? STAGE_PLOT_COPY.en;
  const [tab, setTab] = useState<PlotTab>('top');
  const [printFeedback, setPrintFeedback] = useState<string | null>(null);
  const [riderMeta, setRiderMeta] = useState<TechnicalRiderMeta>({
    venueName: '',
    eventDate: '',
    clientName: '',
    crewNotes: '',
  });
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const report = useMemo(
    () => buildStagePlotReport({ blocks, projectName, djName }),
    [blocks, projectName, djName]
  );

  if (!open) return null;

  const baseName = sanitizeDownloadName(projectName || 'beyond3d-stage');

  const handleDownloadHtml = () => {
    const html = buildPrintableStagePlotHtml(report, blocks, riderMeta);
    triggerBlobDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), `${baseName}-technical-rider.html`);
    setPrintFeedback(copy.downloadedHtml);
  };

  const handleDownloadCsv = () => {
    const csv = buildDmxPatchCsv(report);
    triggerBlobDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${baseName}-dmx-patch.csv`);
    setPrintFeedback(copy.downloadedCsv);
  };

  const handleDownloadMvr = () => {
    const xml = buildMvrSceneDescriptionXml(report, blocks, DEFAULT_FOCUS_POINTS);
    triggerBlobDownload(
      new Blob([xml], { type: 'application/xml;charset=utf-8' }),
      `${baseName}-GeneralSceneDescription.xml`
    );
    setPrintFeedback('Exported MVR 1.6 XML scene.');
  };

  const handleDownloadGdtf = () => {
    const primary = blocks.find((b) => classifyBlockLayer(b.type) === 'lasers' || classifyBlockLayer(b.type) === 'lighting_fx');
    const xml = buildGdtfFixtureTypeXml({
      type: primary?.type ?? 'beam_mover',
      label: primary ? primary.type.replace(/_/g, ' ').toUpperCase() : 'CDBPRO Beam 350',
      dmxFootprint: 16,
    });
    triggerBlobDownload(
      new Blob([xml], { type: 'application/xml;charset=utf-8' }),
      `${baseName}-${primary?.type ?? 'beam_mover'}.gdtf.xml`
    );
    setPrintFeedback('Exported GDTF 1.2 fixture profile.');
  };

  const handleImportPatchFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const trimmed = text.trim();
      const result =
        trimmed.startsWith('<') || file.name.toLowerCase().endsWith('.xml') || file.name.toLowerCase().endsWith('.mvr')
          ? parseMvrXmlToBlocks(trimmed)
          : parseDmxPatchCsvToBlocks(trimmed);
      if (result.blocks.length === 0) {
        setPrintFeedback('No valid fixtures found in file.');
        return;
      }
      if (onImportBlocks) {
        onImportBlocks(result.blocks);
        setPrintFeedback(`Imported ${result.importedCount} fixture(s) from ${result.format.toUpperCase()}.`);
      } else {
        setPrintFeedback(`Parsed ${result.importedCount} fixture(s) (read-only mode).`);
      }
    } catch {
      setPrintFeedback('Could not parse patch file.');
    }
  };

  const handleAimAllAtFocusPoint = (fp: FocusPoint) => {
    if (!onUpdateBlocks) {
      setPrintFeedback(`Focus target: ${fp.name} (${fp.x}, ${fp.y}, ${fp.z})`);
      return;
    }
    let count = 0;
    onUpdateBlocks((prev) =>
      prev.map((b) => {
        const layer = classifyBlockLayer(b.type);
        if (layer !== 'lasers' && layer !== 'lighting_fx') return b;
        count++;
        return aimBlockAtFocusPoint(b, fp);
      })
    );
    setPrintFeedback(`Aimed ${count} fixture(s) at ${fp.name}.`);
  };

  const handlePrintPdf = () => {
    try {
      const html = buildPrintableStagePlotHtml(report, blocks, riderMeta);
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.setAttribute('aria-hidden', 'true');
      document.body.appendChild(iframe);
      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          handleDownloadHtml();
        }
        setTimeout(() => iframe.remove(), 2500);
      };
      iframe.srcdoc = html;
      setPrintFeedback(copy.printOpened);
    } catch {
      handleDownloadHtml();
    }
  };

  const tabItems: Array<{ id: PlotTab; label: string }> = [
    { id: 'top', label: copy.tabTop },
    { id: 'front', label: copy.tabFront },
    { id: 'patch', label: copy.tabPatch(report.dmxPatch.length) },
    { id: 'power', label: copy.tabPower },
    { id: 'focus', label: 'Focus Points' },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={copy.title}
      dir={language === 'ar' ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[90dvh] rounded-2xl bg-white border border-slate-200 text-slate-900 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-sky-600 shrink-0" />
              <span className="truncate">{copy.title}</span>
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 truncate" dir="ltr">
              {report.projectName} · {report.footprintWidthM}m × {report.footprintDepthM}m · H {report.maxHeightM}m
            </p>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              data-testid="generate-rider-pdf-btn"
              onClick={handlePrintPdf}
              className="h-8 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Generate Technical Rider (PDF)</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="h-8 px-2.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>HTML</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="h-8 px-2.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>DMX CSV</span>
            </button>
            <button
              type="button"
              data-testid="stageplot-export-mvr"
              onClick={handleDownloadMvr}
              className="h-8 px-2.5 rounded-lg bg-white hover:bg-cyan-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5 text-cyan-600" />
              <span>MVR XML</span>
            </button>
            <button
              type="button"
              data-testid="stageplot-export-gdtf"
              onClick={handleDownloadGdtf}
              className="h-8 px-2.5 rounded-lg bg-white hover:bg-violet-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5 text-violet-600" />
              <span>GDTF XML</span>
            </button>
            <button
              type="button"
              data-testid="stageplot-import-patch"
              onClick={() => importInputRef.current?.click()}
              className="h-8 px-2.5 rounded-lg bg-white hover:bg-amber-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-amber-600" />
              <span>Import MVR/CSV</span>
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept=".xml,.mvr,.csv,text/xml,text/csv"
              className="hidden"
              onChange={(e) => void handleImportPatchFile(e)}
            />
            <button
              type="button"
              onClick={onClose}
              aria-label={copy.closeAria}
              className="h-8 w-8 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 text-slate-600 hover:text-rose-700 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* KPI Summary Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 px-4 sm:px-6 py-3 bg-slate-50 border-b border-slate-200">
          <div className="rounded-lg bg-white border border-slate-200 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">
              {copy.totalFixtures}
            </div>
            <div className="font-mono-tabular text-lg font-bold text-slate-900 mt-0.5">
              {report.totalBlocks}{' '}
              <span className="text-[11px] font-normal text-slate-500">
                ({report.riggedCount} {copy.flown})
              </span>
            </div>
          </div>
          <div className="rounded-lg bg-amber-50/70 border border-amber-200 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-amber-700 flex items-center gap-1">
              <Zap className="w-3 h-3" />
              <span>{copy.powerLoad}</span>
            </div>
            <div className="font-mono-tabular text-lg font-bold text-slate-900 mt-0.5" dir="ltr">
              {report.totalKw} kW{' '}
              <span className="text-[11px] font-normal text-amber-700">
                ({report.ampsThreePhase230V}A 3Φ)
              </span>
            </div>
          </div>
          <div className="rounded-lg bg-sky-50/70 border border-sky-200 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-sky-700 flex items-center gap-1">
              <Scale className="w-3 h-3" />
              <span>{copy.rigWeight}</span>
            </div>
            <div className="font-mono-tabular text-lg font-bold text-slate-900 mt-0.5" dir="ltr">
              {report.totalWeightKg} kg{' '}
              <span className="text-[11px] font-normal text-sky-700">
                ({report.suspendedWeightKg} kg↑)
              </span>
            </div>
          </div>
          <div className="rounded-lg bg-sky-50/50 border border-sky-200 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-sky-700">
              {copy.dmxUniverses}
            </div>
            <div className="font-mono-tabular text-lg font-bold text-slate-900 mt-0.5">
              {report.universeCount}{' '}
              <span className="text-[11px] font-normal text-slate-500">
                ({report.dmxPatch.length} {copy.patched})
              </span>
            </div>
          </div>
        </div>

        {/* Technical Rider Details */}
        <div className="px-4 sm:px-6 py-2.5 bg-white border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
          <input
            type="text"
            data-testid="rider-venue-input"
            aria-label="Venue Name"
            placeholder="Venue / Arena name"
            value={riderMeta.venueName ?? ''}
            onChange={(e) => setRiderMeta((p) => ({ ...p, venueName: e.target.value }))}
            className="h-7 px-2.5 rounded-lg bg-slate-50 border border-slate-200 focus:border-sky-500 outline-none text-slate-900 placeholder:text-slate-400"
          />
          <input
            type="text"
            data-testid="rider-date-input"
            aria-label="Event Date"
            placeholder="Event date (e.g. 2026-08-15)"
            value={riderMeta.eventDate ?? ''}
            onChange={(e) => setRiderMeta((p) => ({ ...p, eventDate: e.target.value }))}
            className="h-7 px-2.5 rounded-lg bg-slate-50 border border-slate-200 focus:border-sky-500 outline-none text-slate-900 placeholder:text-slate-400"
          />
          <input
            type="text"
            data-testid="rider-client-input"
            aria-label="Client or Promoter"
            placeholder="Client / Promoter"
            value={riderMeta.clientName ?? ''}
            onChange={(e) => setRiderMeta((p) => ({ ...p, clientName: e.target.value }))}
            className="h-7 px-2.5 rounded-lg bg-slate-50 border border-slate-200 focus:border-sky-500 outline-none text-slate-900 placeholder:text-slate-400"
          />
          <input
            type="text"
            data-testid="rider-notes-input"
            aria-label="Crew Notes"
            placeholder="Crew / Load-in notes"
            value={riderMeta.crewNotes ?? ''}
            onChange={(e) => setRiderMeta((p) => ({ ...p, crewNotes: e.target.value }))}
            className="h-7 px-2.5 rounded-lg bg-slate-50 border border-slate-200 focus:border-sky-500 outline-none text-slate-900 placeholder:text-slate-400"
          />
        </div>

        {/* Tabs */}
        <div className="px-4 sm:px-6 pt-2.5 flex items-center gap-1.5 border-b border-slate-200 bg-white overflow-x-auto no-scrollbar">
          {tabItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-2 text-xs font-display font-bold border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'border-sky-600 text-sky-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          {printFeedback && (
            <span className="ms-auto text-[11px] font-semibold text-emerald-700 whitespace-nowrap pb-1">
              {printFeedback}
            </span>
          )}
        </div>

        {/* Tab Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 console-scroll bg-white">
          {(tab === 'top' || tab === 'front') && (
            <div className="flex flex-col gap-3">
              <InteractiveStagePlotSvg blocks={blocks} view={tab} language={language} />
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-700">
                {BUILDER_LAYERS.map((l) => (
                  <span key={l.id} className="flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: l.dotColor }}
                    />
                    <span>{getLayerLabel(l, language)}</span>
                    <span className="font-mono-tabular text-slate-500">
                      ({report.layerTotals[l.id].count})
                    </span>
                  </span>
                ))}
              </div>
              {blocks.length === 0 && (
                <p className="text-xs text-amber-700">{copy.emptyPlot}</p>
              )}
            </div>
          )}

          {tab === 'patch' && (
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[10.5px] uppercase text-slate-500">
                    <th className="py-2 px-2">#</th>
                    <th className="py-2 px-2">{copy.fixtureCol}</th>
                    <th className="py-2 px-2">{copy.dmxAddressCol}</th>
                    <th className="py-2 px-2 text-end">{copy.modeCol}</th>
                    <th className="py-2 px-2">{copy.coordsCol}</th>
                    <th className="py-2 px-2 text-end">{copy.loadCol}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.dmxPatch.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="py-1.5 px-2 font-mono-tabular text-slate-500">{row.index}</td>
                      <td className="py-1.5 px-2 font-medium text-slate-900">{row.label}</td>
                      <td className="py-1.5 px-2 font-mono-tabular text-sky-700 font-semibold" dir="ltr">
                        {row.formatted}
                      </td>
                      <td className="py-1.5 px-2 font-mono-tabular text-end text-slate-600">
                        {row.footprint}ch
                      </td>
                      <td className="py-1.5 px-2 font-mono-tabular text-slate-500" dir="ltr">
                        {row.posLabel}
                      </td>
                      <td className="py-1.5 px-2 font-mono-tabular text-end text-amber-700" dir="ltr">
                        {row.watts} W
                      </td>
                    </tr>
                  ))}
                  {report.dmxPatch.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        {copy.emptyDmx}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'power' && (
            <div className="flex flex-col gap-4">
              <div
                data-testid="power-distro-recommendation"
                className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                    Recommended Power Distribution (+{report.powerDistro.headroomPct}% headroom)
                  </div>
                  <div className="font-display text-sm font-bold text-slate-900 mt-0.5">
                    {report.powerDistro.label} — {report.powerDistro.breakerSpec}
                  </div>
                </div>
                <div className="px-3 py-1.5 rounded-lg bg-white border border-amber-200 font-mono-tabular font-bold text-amber-900" dir="ltr">
                  Generator: ≥ {report.powerDistro.generatorKva} kVA
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-600">{copy.threePhaseLabel}</div>
                  <div className="font-mono-tabular text-base font-bold text-amber-700 mt-1" dir="ltr">
                    {report.ampsThreePhase230V} {copy.perPhase}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-600">{copy.singlePhaseEuLabel}</div>
                  <div className="font-mono-tabular text-base font-bold text-slate-900 mt-1" dir="ltr">
                    {report.ampsSinglePhase230V} A
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-600">{copy.singlePhaseUsLabel}</div>
                  <div className="font-mono-tabular text-base font-bold text-slate-900 mt-1" dir="ltr">
                    {report.ampsSinglePhase120V} A
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10.5px] uppercase text-slate-500">
                      <th className="py-2 px-2">{copy.equipmentCol}</th>
                      <th className="py-2 px-2 text-end">{copy.qtyCol}</th>
                      <th className="py-2 px-2 text-end">{copy.unitWattsCol}</th>
                      <th className="py-2 px-2 text-end">{copy.totalKwCol}</th>
                      <th className="py-2 px-2 text-end">{copy.totalKgCol}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.inventory.map((row) => (
                      <tr key={row.type} className="hover:bg-slate-50">
                        <td className="py-1.5 px-2 font-medium text-slate-900">{row.label}</td>
                        <td className="py-1.5 px-2 font-mono-tabular text-end text-sky-700 font-bold">
                          ×{row.count}
                        </td>
                        <td className="py-1.5 px-2 font-mono-tabular text-end text-slate-500" dir="ltr">
                          {row.unitWatts} W
                        </td>
                        <td className="py-1.5 px-2 font-mono-tabular text-end text-amber-700" dir="ltr">
                          {(row.totalWatts / 1000).toFixed(2)} kW
                        </td>
                        <td className="py-1.5 px-2 font-mono-tabular text-end text-sky-700" dir="ltr">
                          {row.totalWeightKg} kg
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-slate-500">{copy.disclaimer}</p>
            </div>
          )}

          {tab === 'focus' && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <p className="text-xs text-slate-600">
                  Select a standard stage Focus Point to calibrate Pan/Tilt aiming across all lasers & moving lights (clamped to touring limits ±270° / ±135°).
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {DEFAULT_FOCUS_POINTS.map((fp) => (
                  <div
                    key={fp.id}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-xs font-bold text-slate-900">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: fp.color }}
                        />
                        {fp.name}
                      </span>
                      <Crosshair className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                    <div className="text-[11px] font-mono-tabular text-slate-500" dir="ltr">
                      X {fp.x.toFixed(1)}m · Y {fp.y.toFixed(1)}m · Z {fp.z.toFixed(1)}m
                    </div>
                    <button
                      type="button"
                      data-testid={`focus-aim-${fp.id}`}
                      onClick={() => handleAimAllAtFocusPoint(fp)}
                      className="h-7 px-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Crosshair className="w-3 h-3" />
                      <span>Aim Lasers & Movers</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
