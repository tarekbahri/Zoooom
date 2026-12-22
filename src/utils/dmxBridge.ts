import {
  COLOR_PALETTES,
  LASER_COLOR_BANKS,
  LIGHT_COLOR_BANKS,
  type ConsoleState,
  type VoxelBlock,
} from '../types/stage';
import { computeDmxPatchMap, type DmxPatchAssignment } from '../stage/fxSetupHelpers';
import { buildArtDmxPacket, type ArtNetConfig } from './showControlProtocols';

export interface DmxBridgeStatus {
  state: 'disconnected' | 'connecting' | 'connected' | 'error';
  wsUrl: string;
  framesSent: number;
  lastError: string | null;
  lastSentAtMs: number;
}

export interface DmxBridgePatchRow {
  blockId: string;
  type: VoxelBlock['type'];
  universe: number;
  channel: number;
  footprint: number;
  formatted: string;
  previewRgb: [number, number, number];
  dimmer: number;
  pan: number;
  tilt: number;
  strobe: number;
}

function hexToRgbTuple(hex: string | undefined): [number, number, number] {
  if (!hex || typeof hex !== 'string') return [255, 255, 255];
  const clean = hex.trim().replace('#', '');
  const expanded =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) return [255, 255, 255];
  return [
    parseInt(expanded.slice(0, 2), 16),
    parseInt(expanded.slice(2, 4), 16),
    parseInt(expanded.slice(4, 6), 16),
  ];
}

function clampByte(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(255, Math.round(n)));
}

function resolveFixtureRgb(block: VoxelBlock, cs: ConsoleState): [number, number, number] {
  const s = block.type as string;
  if (s.includes('laser') || s.includes('ivl') || s.includes('halo')) {
    const bank = cs.laserColorPalette ? LASER_COLOR_BANKS[cs.laserColorPalette] : undefined;
    const hex =
      bank?.primary ??
      (cs.colorPalette === 'custom' ? cs.customColor : COLOR_PALETTES[cs.colorPalette]?.primary);
    return hexToRgbTuple(hex);
  }
  const lightBank = cs.lightColorPalette ? LIGHT_COLOR_BANKS[cs.lightColorPalette] : undefined;
  const hex =
    lightBank?.primary ??
    (cs.colorPalette === 'custom' ? cs.customColor : COLOR_PALETTES[cs.colorPalette]?.primary);
  return hexToRgbTuple(hex);
}

/**
 * Encodes live CDBPRO ConsoleState into spec-compliant DMX512 512-channel universe frames
 * mapped to the exact fixture patch assignments from `computeDmxPatchMap`.
 *
 * Standard per-fixture channel layout (within footprint):
 *  +0 Dimmer (0..255)
 *  +1 Strobe / Shutter (0..255)
 *  +2 Red (0..255)
 *  +3 Green (0..255)
 *  +4 Blue (0..255)
 *  +5 Pan Coarse (0..255, centered at 128)
 *  +6 Tilt Coarse (0..255, centered at 128)
 *  +7 Zoom / Beam Spread (0..255)
 *  +8 Mode / Speed / Macro (0..255)
 */
export function buildDmxUniverseFrames(
  blocks: readonly VoxelBlock[],
  cs: ConsoleState,
  options?: { pulseBoost?: number; baseUniverseOffset?: number }
): {
  universes: Map<number, Uint8Array>;
  rows: DmxBridgePatchRow[];
  universeCount: number;
} {
  const patchMap = computeDmxPatchMap([...blocks]);
  const blockById = new Map(blocks.map((b) => [b.id, b]));
  const universes = new Map<number, Uint8Array>();
  const rows: DmxBridgePatchRow[] = [];

  const pulse = Math.max(0, Math.min(1, options?.pulseBoost ?? 0));
  const master = cs.masterPower ? Math.max(0, Math.min(1, cs.masterDimmer)) : 0;
  const panByte = clampByte(((cs.moverPanOffset ?? 0) * 0.5 + 0.5) * 255);
  const tiltByte = clampByte(((cs.moverTiltOffset ?? 0) * 0.5 + 0.5) * 255);
  const strobeByte = cs.masterPower && (cs.manualStrobeHold || cs.chopShutter) ? 245 : 0;
  const spreadByte = clampByte((cs.beamSpread ?? 0.5) * 255);
  const speedByte = clampByte((cs.movementSpeed ?? 0.45) * 255);

  let maxUniverse = 0;

  for (const [id, assign] of patchMap.entries() as Iterable<[string, DmxPatchAssignment]>) {
    const block = blockById.get(id);
    if (!block) continue;

    const u = Math.max(1, assign.universe + (options?.baseUniverseOffset ?? 0));
    if (u > maxUniverse) maxUniverse = u;

    let slots = universes.get(u);
    if (!slots) {
      slots = new Uint8Array(512);
      universes.set(u, slots);
    }

    const baseIdx = Math.max(0, Math.min(511, assign.channel - 1));
    const rgb = resolveFixtureRgb(block, cs);
    const localDim = clampByte(master * (0.82 + pulse * 0.18) * 255);

    const write = (offset: number, val: number) => {
      if (offset < assign.footprint && baseIdx + offset < 512) {
        slots![baseIdx + offset] = clampByte(val);
      }
    };

    write(0, localDim);
    write(1, strobeByte);
    write(2, rgb[0]);
    write(3, rgb[1]);
    write(4, rgb[2]);
    write(5, panByte);
    write(6, tiltByte);
    write(7, spreadByte);
    write(8, speedByte);

    rows.push({
      blockId: id,
      type: block.type,
      universe: u,
      channel: assign.channel,
      footprint: assign.footprint,
      formatted: `U${u}.${String(assign.channel).padStart(3, '0')}`,
      previewRgb: rgb,
      dimmer: localDim,
      pan: panByte,
      tilt: tiltByte,
      strobe: strobeByte,
    });
  }

  return { universes, rows, universeCount: maxUniverse };
}

export function serializeDmxBridgeEnvelope(options: {
  universe: number;
  artNet: ArtNetConfig;
  dmxSlots: Uint8Array;
  sequence: number;
}): { json: string; artNetPacket: Uint8Array } {
  const artNetPacket = buildArtDmxPacket(
    { ...options.artNet, universe: Math.max(0, Math.min(15, options.universe - 1)) },
    options.dmxSlots,
    options.sequence
  );
  const json = JSON.stringify({
    type: 'artnet_dmx',
    protocol: 'Art-Net4',
    targetIp: options.artNet.targetIp,
    port: options.artNet.port,
    net: options.artNet.net,
    subNet: options.artNet.subNet,
    universe: options.universe,
    sequence: options.sequence & 0xff,
    channels: Array.from(options.dmxSlots),
  });
  return { json, artNetPacket };
}

export function isValidWebSocketUrl(url: string): boolean {
  const trimmed = String(url ?? '').trim();
  return /^wss?:\/\/[^\s/$.?#].[^\s]*$/i.test(trimmed);
}
