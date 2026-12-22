import { CATALOG_ITEMS, createDefaultCalibration, type BlockType, type VoxelBlock } from '../types/stage';
import type { StagePlotReport } from './stagePlotReport';
import type { FocusPoint } from './focusPoints';
import { formatTimecode, sortTimelineCues, type TimecodeShow } from './timecodeEngine';

function escapeXml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeCsvCell(raw: string | number | undefined): string {
  const s = raw === undefined || raw === null ? '' : String(raw);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

const VALID_BLOCK_TYPES = new Set<string>(CATALOG_ITEMS.map((c) => c.type));
const LABEL_TO_BLOCK_TYPE = new Map<string, BlockType>();
for (const c of CATALOG_ITEMS) {
  LABEL_TO_BLOCK_TYPE.set(c.type.toLowerCase(), c.type);
  if (c.label) LABEL_TO_BLOCK_TYPE.set(c.label.toLowerCase(), c.type);
  if (c.shortLabel) LABEL_TO_BLOCK_TYPE.set(c.shortLabel.toLowerCase(), c.type);
}

function resolveBlockTypeFromToken(token: string): BlockType {
  const clean = token.trim().toLowerCase();
  if (VALID_BLOCK_TYPES.has(clean)) return clean as BlockType;
  const exact = LABEL_TO_BLOCK_TYPE.get(clean);
  if (exact) return exact;
  if (clean.includes('laser') || clean.includes('kvant') || clean.includes('clubmax')) {
    return 'kvant_spectrum';
  }
  if (clean.includes('blinder') || clean.includes('strobe')) return 'blinder';
  if (clean.includes('wash')) return 'wash_mover';
  if (clean.includes('truss')) return 'truss_horizontal';
  if (clean.includes('led') || clean.includes('screen') || clean.includes('wall')) {
    return 'led_wall';
  }
  if (clean.includes('sub')) return 'subwoofer';
  if (clean.includes('line array') || clean.includes('pa ')) return 'line_array';
  return 'beam_mover';
}

function parseMatrixTranslation(matrixText: string): { x: number; y: number; z: number } | null {
  // MVR format: "{ux,uy,uz}{vx,vy,vz}{wx,wy,wz}{tx,ty,tz}"
  const groups = matrixText.match(/\{[^}]+\}/g);
  if (!groups || groups.length < 4) return null;
  const nums = groups[3]
    .replace(/[{}]/g, '')
    .split(',')
    .map((s) => Number(s.trim()));
  if (nums.length < 3 || nums.some((n) => !Number.isFinite(n))) return null;
  return { x: nums[0], y: nums[1], z: nums[2] };
}

/**
 * Generates DIN SPEC 15801 compatible MVR GeneralSceneDescription XML
 * preserving fixture transforms, DMX Universe/Address patching, GDTF references, and Focus Points.
 */
export function buildMvrSceneDescriptionXml(
  report: StagePlotReport,
  blocks: readonly VoxelBlock[],
  focusPoints: readonly FocusPoint[] = []
): string {
  const blockMap = new Map<string, VoxelBlock>();
  for (const b of blocks) blockMap.set(b.id, b);

  const patchByBlockId = new Map(report.dmxPatch.map((row) => [row.id, row]));

  const fixtureNodes = blocks
    .map((b, idx) => {
      const patch = patchByBlockId.get(b.id);
      const label = patch?.label ?? b.type;
      const gdtfSpec = `CDBPRO@${b.type}.gdtf`;
      const rad = ((b.rotY ?? 0) * Math.PI) / 180;
      const c = Math.cos(rad).toFixed(4);
      const s = Math.sin(rad).toFixed(4);
      const matrix = `{${c},0,${s}}{0,1,0}{${(-Number(s)).toFixed(4)},0,${c}}{${b.gx.toFixed(3)},${b.gy.toFixed(3)},${b.gz.toFixed(3)}}`;
      const universe = patch?.universe ?? 1;
      const channel = patch?.channel ?? 1;
      const addrBlock = patch
        ? `\n        <Addresses>\n          <Address break="0">${(universe - 1) * 512 + channel}</Address>\n        </Addresses>`
        : '';
      return `      <Fixture name="${escapeXml(label)}" uuid="${escapeXml(b.id)}">
        <Matrix>${matrix}</Matrix>
        <GDTFSpec>${escapeXml(gdtfSpec)}</GDTFSpec>
        <GDTFMode>Standard</GDTFMode>
        <FixtureID>${idx + 1}</FixtureID>
        <CustomId>${escapeXml(b.type)}</CustomId>${addrBlock}
      </Fixture>`;
    })
    .join('\n');

  const fpNodes = focusPoints
    .map(
      (fp) => `      <FocusPoint name="${escapeXml(fp.name)}" uuid="${escapeXml(fp.id)}">
        <Matrix>{1,0,0}{0,1,0}{0,0,1}{${fp.x.toFixed(3)},${fp.y.toFixed(3)},${fp.z.toFixed(3)}}</Matrix>
      </FocusPoint>`
    )
    .join('\n');

  const fpSection = fpNodes
    ? `\n    <FocusPoints>\n${fpNodes}\n    </FocusPoints>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<GeneralSceneDescription verMajor="1" verMinor="6" provider="CDBPRO Concert Design Builder Pro">
  <UserData>
    <Data provider="CDBPRO" ver="2.0" project="${escapeXml(report.projectName)}" dj="${escapeXml(report.djName)}" />
  </UserData>
  <Scene>
    <Layers>
      <Layer name="CDBPRO Stage &amp; Fixtures" uuid="cdbpro-layer-main">
        <ChildList>
${fixtureNodes}
        </ChildList>
      </Layer>
    </Layers>${fpSection}
  </Scene>
</GeneralSceneDescription>
`;
}

/**
 * Generates a GDTF-compliant FixtureType XML specification including
 * Pan/Tilt limits, Dimmer, Color, Gobo, Prism, Zoom, and Iris channels.
 */
export function buildGdtfFixtureTypeXml(options: {
  type: BlockType;
  label: string;
  dmxFootprint?: number;
  panMinDeg?: number;
  panMaxDeg?: number;
  tiltMinDeg?: number;
  tiltMaxDeg?: number;
}): string {
  const footprint = Math.max(1, Math.round(options.dmxFootprint ?? 16));
  const panMin = options.panMinDeg ?? -270;
  const panMax = options.panMaxDeg ?? 270;
  const tiltMin = options.tiltMinDeg ?? -135;
  const tiltMax = options.tiltMaxDeg ?? 135;

  const channels = [
    { off: 1, attr: 'Pan', label: 'Pan' },
    { off: 2, attr: 'Tilt', label: 'Tilt' },
    { off: 3, attr: 'Dimmer', label: 'Dimmer' },
    { off: 4, attr: 'Shutter1', label: 'Shutter / Strobe' },
    { off: 5, attr: 'ColorRGB_R', label: 'Red' },
    { off: 6, attr: 'ColorRGB_G', label: 'Green' },
    { off: 7, attr: 'ColorRGB_B', label: 'Blue' },
    { off: 8, attr: 'Gobo1', label: 'Gobo Wheel 1' },
    { off: 9, attr: 'Prism1', label: 'Prism' },
    { off: 10, attr: 'Zoom', label: 'Zoom' },
    { off: 11, attr: 'Iris', label: 'Iris' },
  ].filter((ch) => ch.off <= footprint);

  const dmxChannelXml = channels
    .map(
      (ch) => `          <DMXChannel Offset="${ch.off}" InitialFunction="Base_${ch.attr}">
            <LogicalChannel Attribute="${ch.attr}">
              <ChannelFunction Name="${escapeXml(ch.label)}" Attribute="${ch.attr}" DMXFrom="0/1" />
            </LogicalChannel>
          </DMXChannel>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<GDTF DataVersion="1.2">
  <FixtureType Name="${escapeXml(options.label)}" ShortName="${escapeXml(options.type)}" Manufacturer="CDBPRO">
    <Models>
      <Model Name="Body" Length="0.4" Width="0.35" Height="0.55" />
    </Models>
    <Geometries>
      <Geometry Name="Base">
        <Axis Name="Yoke" Position="{1,0,0}{0,1,0}{0,0,1}{0,0,0}" />
        <Geometry Name="Head" Position="{1,0,0}{0,1,0}{0,0,1}{0,0,0}" />
      </Geometry>
    </Geometries>
    <DMXModes>
      <DMXMode Name="Standard (${footprint}ch)" Geometry="Base">
        <DMXChannels>
${dmxChannelXml}
        </DMXChannels>
        <Relations>
          <Relation Name="PanRange" Type="Override" Master="Pan" Follower="${panMin}..${panMax}" />
          <Relation Name="TiltRange" Type="Override" Master="Tilt" Follower="${tiltMin}..${tiltMax}" />
        </Relations>
      </DMXMode>
    </DMXModes>
  </FixtureType>
</GDTF>
`;
}

export interface ImportedPatchResult {
  blocks: VoxelBlock[];
  importedCount: number;
  skippedCount: number;
  format: 'csv' | 'mvr_xml';
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',' || ch === ';') {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

/**
 * Parses a DMX Patch CSV sheet into CDBPRO VoxelBlock entries with optional calibration Universe/Address.
 */
export function parseDmxPatchCsvToBlocks(csvText: string): ImportedPatchResult {
  const rawLines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (rawLines.length < 2) {
    return { blocks: [], importedCount: 0, skippedCount: 0, format: 'csv' };
  }

  const headers = splitCsvLine(rawLines[0]).map((h) => h.toLowerCase());
  const findCol = (...candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h.includes(c)));

  const colType = findCol('type', 'fixture', 'model', 'name');
  const colUni = findCol('universe', 'uni');
  const colAddr = findCol('address', 'addr', 'channel', 'dmx');
  const colX = findCol('pos x', 'x (m)', 'gx', 'x');
  const colY = findCol('pos y', 'y (m)', 'gy', 'height', 'y');
  const colZ = findCol('pos z', 'z (m)', 'gz', 'z');
  const colRot = findCol('rot', 'yaw');

  const blocks: VoxelBlock[] = [];
  let skippedCount = 0;
  const stamp = Date.now();

  for (let i = 1; i < rawLines.length; i++) {
    const cells = splitCsvLine(rawLines[i]);
    if (cells.length === 0) {
      skippedCount++;
      continue;
    }
    const rawType = colType >= 0 ? cells[colType] ?? '' : cells[0] ?? '';
    if (!rawType) {
      skippedCount++;
      continue;
    }
    const resolvedType = resolveBlockTypeFromToken(rawType);
    const colIdx = blocks.length;
    const defaultX = ((colIdx % 6) - 2.5) * 2;
    const defaultZ = Math.floor(colIdx / 6) * -2 - 2;
    const parsedX = colX >= 0 ? Number(cells[colX]) : NaN;
    const parsedY = colY >= 0 ? Number(cells[colY]) : NaN;
    const parsedZ = colZ >= 0 ? Number(cells[colZ]) : NaN;
    const parsedRot = colRot >= 0 ? Number(cells[colRot]) : NaN;
    const parsedUni = colUni >= 0 ? Number(cells[colUni]) : NaN;
    const parsedAddr = colAddr >= 0 ? Number(cells[colAddr]) : NaN;

    const calibration =
      Number.isFinite(parsedUni) || Number.isFinite(parsedAddr)
        ? {
            ...createDefaultCalibration(resolvedType),
            ...(Number.isFinite(parsedUni) && parsedUni >= 1 ? { dmxUniverse: Math.round(parsedUni) } : {}),
            ...(Number.isFinite(parsedAddr) && parsedAddr >= 1 && parsedAddr <= 512
              ? { dmxChannel: Math.round(parsedAddr) }
              : {}),
          }
        : undefined;

    blocks.push({
      id: `imp_csv_${stamp}_${i}`,
      type: resolvedType,
      gx: Number.isFinite(parsedX) ? Math.round(parsedX * 100) / 100 : defaultX,
      gy: Number.isFinite(parsedY) ? Math.max(0, Math.round(parsedY * 100) / 100) : 0,
      gz: Number.isFinite(parsedZ) ? Math.round(parsedZ * 100) / 100 : defaultZ,
      rotY: Number.isFinite(parsedRot) ? parsedRot : 0,
      ...(calibration ? { calibration } : {}),
    });
  }

  return {
    blocks,
    importedCount: blocks.length,
    skippedCount,
    format: 'csv',
  };
}

/**
 * Parses DIN SPEC 15801 MVR XML <Fixture> nodes using pure regex matching
 * so it works identically in both browser and Node.js test environments.
 */
export function parseMvrXmlToBlocks(xmlText: string): ImportedPatchResult {
  const fixtureRegex = /<Fixture\b([^>]*)>([\s\S]*?)<\/Fixture>/gi;
  const blocks: VoxelBlock[] = [];
  let skippedCount = 0;
  const stamp = Date.now();
  let match: RegExpExecArray | null;

  while ((match = fixtureRegex.exec(xmlText)) !== null) {
    const attrs = match[1] ?? '';
    const body = match[2] ?? '';

    const nameMatch = attrs.match(/name="([^"]+)"/i);
    const customIdMatch = body.match(/<CustomId>([^<]+)<\/CustomId>/i);
    const gdtfMatch = body.match(/<GDTFSpec>([^<]+)<\/GDTFSpec>/i);
    const matrixMatch = body.match(/<Matrix>([^<]+)<\/Matrix>/i);
    const addrMatch = body.match(/<Address[^>]*>(\d+)<\/Address>/i);

    const token =
      customIdMatch?.[1] ??
      gdtfMatch?.[1]?.replace(/^CDBPRO@|\.gdtf$/gi, '') ??
      nameMatch?.[1] ??
      '';
    if (!token) {
      skippedCount++;
      continue;
    }

    const pos = matrixMatch?.[1] ? parseMatrixTranslation(matrixMatch[1]) : null;
    const rawAddr = addrMatch ? Number(addrMatch[1]) : NaN;
    const uni = Number.isFinite(rawAddr) && rawAddr >= 1 ? Math.floor((rawAddr - 1) / 512) + 1 : undefined;
    const ch = Number.isFinite(rawAddr) && rawAddr >= 1 ? ((rawAddr - 1) % 512) + 1 : undefined;

    const resolvedType = resolveBlockTypeFromToken(token);
    blocks.push({
      id: `imp_mvr_${stamp}_${blocks.length}`,
      type: resolvedType,
      gx: pos ? Math.round(pos.x * 100) / 100 : (blocks.length % 6 - 2.5) * 2,
      gy: pos ? Math.max(0, Math.round(pos.y * 100) / 100) : 0,
      gz: pos ? Math.round(pos.z * 100) / 100 : -4,
      rotY: 0,
      ...(uni && ch
        ? {
            calibration: {
              ...createDefaultCalibration(resolvedType),
              dmxUniverse: uni,
              dmxChannel: ch,
            },
          }
        : {}),
    });
  }

  return {
    blocks,
    importedCount: blocks.length,
    skippedCount,
    format: 'mvr_xml',
  };
}

/**
 * Exports the Timecode Show Cue Sheet as a spreadsheet-ready CSV for stage managers and FOH operators.
 */
export function buildCueSheetCsv(show: TimecodeShow): string {
  const header = [
    'Cue #',
    'Start (s)',
    'SMPTE',
    'Duration (s)',
    'Fade In (s)',
    'Fade Out (s)',
    'Track',
    'Label',
    'Color',
    'Target Fixture ID',
    'Pattern / Mode',
  ];

  const rows = sortTimelineCues(show.cues).map((cue, idx) => {
    const modeNote =
      cue.pieceFx?.laserPattern ??
      cue.pieceFx?.lightMode ??
      cue.pieceFx?.pyroMode ??
      cue.action;
    return [
      idx + 1,
      cue.timeSec.toFixed(2),
      formatTimecode(cue.timeSec),
      (cue.durationSec ?? 2.5).toFixed(2),
      (cue.fadeSec ?? 0).toFixed(2),
      (cue.fadeOutSec ?? 0).toFixed(2),
      cue.track,
      cue.label,
      cue.color,
      cue.targetBlockId ?? '',
      modeNote,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [header.join(','), ...rows].join('\n');
}
