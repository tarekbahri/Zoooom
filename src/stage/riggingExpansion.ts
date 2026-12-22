import * as THREE from 'three';
import type { RiggingHardwareId, VoxelBlock } from '../types/stage';
import type { VoxelBlockInstance } from './fixtureBuilders';
import {
  attachTouringSideHandles,
  computeSolidLocalBoxAccurate,
  createBeveledChassisGeometry,
  SHARED_ANODIZED_BLACK_MAT,
  SHARED_BRASS_MAT,
  SHARED_BRUSHED_ALU_MAT,
  SHARED_POWDER_COAT_MAT,
} from './hardwareReplicas';
import {
  SHARED_ALUMINUM_TRUSS_MAT,
  SHARED_BODY_MAT,
  SHARED_CANOPY_WHITE_MAT,
  SHARED_CONCRETE_MAT,
  SHARED_DARK_MAT,
  SHARED_DIAMOND_TREAD_MAT,
  SHARED_HEATSINK_MAT,
  SHARED_ORANGE_CASTER_MAT,
  SHARED_STEEL_MAT,
  SHARED_TOURING_RED_MAT,
  SHARED_UNIT_BOX_GEO,
  SHARED_UNIT_WIRE_GEO,
  SHARED_WOOD_MAT,
} from './sharedMaterials';
import {
  createAmpLa12xTexture,
  createDistro220MeterTexture,
  createProcessorP1Texture,
} from './stageTextures';

// Shared distinct PBR rigging hardware finishes (varied roughness & metalness)
const SAFETY_YELLOW_MAT = new THREE.MeshStandardMaterial({
  color: 0xeab308,
  roughness: 0.42,
  metalness: 0.22,
});
const SAFETY_ORANGE_MAT = new THREE.MeshStandardMaterial({
  color: 0xea580c,
  roughness: 0.4,
  metalness: 0.32,
});
const GALV_STEEL_MAT = new THREE.MeshStandardMaterial({
  color: 0x94a3b8,
  roughness: 0.36,
  metalness: 0.84,
});
const RUBBER_MAT = new THREE.MeshStandardMaterial({
  color: 0x16181d,
  roughness: 0.88,
  metalness: 0.05,
});
const CANVAS_BAG_MAT = new THREE.MeshStandardMaterial({
  color: 0x1f242c,
  roughness: 0.92,
  metalness: 0.02,
});
const IBC_TANK_MAT = new THREE.MeshStandardMaterial({
  color: 0xdbeafe,
  roughness: 0.44,
  metalness: 0.04,
  transparent: true,
  opacity: 0.44,
  depthWrite: false,
});
const IBC_BLUE_CORE_MAT = new THREE.MeshStandardMaterial({
  color: 0x2563eb,
  roughness: 0.38,
  metalness: 0.06,
});
const WOOD_PALLET_MAT = SHARED_WOOD_MAT;
const ORANGE_CASTER_MAT = SHARED_ORANGE_CASTER_MAT;
const FLIGHT_CASE_MAT = SHARED_POWDER_COAT_MAT;

export function getRiggingHardwareDims(type: RiggingHardwareId): { w: number; h: number; d: number } {
  switch (type) {
    case 'rig_sleeve_block':
      return { w: 0.92, h: 0.78, d: 0.92 };
    case 'rig_top_head_block':
      return { w: 0.78, h: 0.95, d: 0.78 };
    case 'rig_outrigger_base':
      return { w: 2.35, h: 0.48, d: 2.35 };
    case 'rig_water_ballast':
      return { w: 1.25, h: 1.18, d: 1.08 };
    case 'rig_genie_lift':
      return { w: 1.65, h: 4.2, d: 1.65 };
    case 'rig_spreader_beam':
      return { w: 2.65, h: 0.62, d: 0.34 };
    case 'rig_bridle_apex':
      return { w: 2.2, h: 1.45, d: 0.3 };
    case 'rig_pa_bumper':
      return { w: 1.4, h: 0.42, d: 1.1 };
    case 'rig_chain_bag':
      return { w: 1.15, h: 1.15, d: 0.52 };
    case 'rig_scaff_tower':
      return { w: 2.1, h: 3.2, d: 1.6 };
    case 'rig_cable_bridge':
      return { w: 1.1, h: 0.12, d: 0.62 };
    case 'rig_catwalk_grate':
      return { w: 3.0, h: 1.15, d: 0.96 };
    case 'rig_gantry_goal':
      return { w: 3.6, h: 3.25, d: 1.5 };
    case 'rig_clamp_t_bar':
      return { w: 1.85, h: 1.55, d: 0.32 };
    case 'rig_distro_rack':
      return { w: 0.88, h: 1.38, d: 0.76 };
    case 'rig_flight_case':
      return { w: 1.48, h: 1.18, d: 0.74 };
    case 'rig_concrete_ballast':
      return { w: 1.24, h: 0.62, d: 1.24 };
  }
}

function addPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  px = 0,
  py = 0,
  pz = 0,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(px, py, pz);
  mesh.rotation.set(rx, ry, rz);
  parent.add(mesh);
  disposables.push(geo);
  return mesh;
}

function addBeamBetween(
  parent: THREE.Object3D,
  a: THREE.Vector3,
  b: THREE.Vector3,
  r: number,
  mat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  segs = 7
) {
  const dir = b.clone().sub(a);
  const len = dir.length();
  if (len < 0.005) return;
  const geo = new THREE.CylinderGeometry(r, r, len, segs);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(mesh);
  disposables.push(geo);
}

export function buildRiggingHardwareInstance(
  type: RiggingHardwareId,
  data: VoxelBlock
): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.order = 'YXZ';
  root.rotation.set(data.rotX ?? 0, data.rotY, data.rotZ ?? 0);

  const disposables: Array<{ dispose: () => void }> = [];
  const dims = getRiggingHardwareDims(type);
  let onUpdate: VoxelBlockInstance['update'] = () => {};

  switch (type) {
    // 1. Tower Sleeve Block (rolling 4-sided steel carriage + nylon guide rollers + face couplers)
    case 'rig_sleeve_block': {
      const s = 0.64;
      const h = 0.72;
      // 4 corner steel channel columns
      for (const sx of [-s / 2, s / 2]) {
        for (const sz of [-s / 2, s / 2]) {
          addPart(root, new THREE.BoxGeometry(0.09, h, 0.09), SHARED_DARK_MAT, disposables, sx, h / 2, sz);
          // Upper & lower nylon guide roller wheels
          for (const ry of [0.12, h - 0.12]) {
            addPart(root, new THREE.CylinderGeometry(0.045, 0.045, 0.05, 10), SAFETY_YELLOW_MAT, disposables, sx * 0.78, ry, sz * 0.78, 0, 0, Math.PI / 2);
          }
        }
      }
      // Top & bottom welded perimeter plates
      for (const py of [0.06, h - 0.06]) {
        addPart(root, new THREE.BoxGeometry(s + 0.1, 0.055, 0.08), SHARED_STEEL_MAT, disposables, 0, py, -s / 2);
        addPart(root, new THREE.BoxGeometry(s + 0.1, 0.055, 0.08), SHARED_STEEL_MAT, disposables, 0, py, s / 2);
        addPart(root, new THREE.BoxGeometry(0.08, 0.055, s + 0.1), SHARED_STEEL_MAT, disposables, -s / 2, py, 0);
        addPart(root, new THREE.BoxGeometry(0.08, 0.055, s + 0.1), SHARED_STEEL_MAT, disposables, s / 2, py, 0);
      }
      // 4-face truss receiver bolts + Stage Lab diamond/ring gusset plates + brass & orange lock pins
      for (let f = 0; f < 4; f++) {
        const a = (f * Math.PI) / 2;
        const g = new THREE.Group();
        g.rotation.y = a;
        root.add(g);
        addPart(g, new THREE.BoxGeometry(0.56, 0.56, 0.04), SHARED_BODY_MAT, disposables, 0, h / 2, s / 2 + 0.02);
        // Stage Lab perforated diamond X-gusset plate & center aluminum boss ring
        addPart(g, new THREE.BoxGeometry(0.32, 0.32, 0.026), SHARED_STEEL_MAT, disposables, 0, h / 2, s / 2 + 0.044, 0, 0, Math.PI / 4);
        addPart(g, new THREE.CylinderGeometry(0.085, 0.085, 0.032, 12), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0, h / 2, s / 2 + 0.046, Math.PI / 2, 0, 0);
        for (const ox of [-0.19, 0.19]) {
          for (const oy of [-0.19, 0.19]) {
            addPart(g, new THREE.CylinderGeometry(0.032, 0.024, 0.11, 8), SHARED_ALUMINUM_TRUSS_MAT, disposables, ox, h / 2 + oy, s / 2 + 0.09, Math.PI / 2, 0, 0);
            addPart(g, new THREE.CylinderGeometry(0.008, 0.008, 0.06, 6), SHARED_BRASS_MAT, disposables, ox, h / 2 + oy, s / 2 + 0.095, 0, 0, Math.PI / 2);
          }
        }
        addPart(g, new THREE.CylinderGeometry(0.016, 0.016, 0.16, 6), SAFETY_ORANGE_MAT, disposables, 0, h / 2, s / 2 + 0.064, 0, 0, Math.PI / 2);
      }
      break;
    }

    // 2. Pulley Top-Section Head Block
    case 'rig_top_head_block': {
      // Base adapter plate + 4 conical socket legs
      addPart(root, new THREE.BoxGeometry(0.62, 0.06, 0.62), GALV_STEEL_MAT, disposables, 0, 0.03, 0);
      for (const sx of [-0.22, 0.22]) {
        for (const sz of [-0.22, 0.22]) {
          addPart(root, new THREE.CylinderGeometry(0.035, 0.035, 0.56, 8), SHARED_ALUMINUM_TRUSS_MAT, disposables, sx, 0.34, sz);
          addPart(root, new THREE.CylinderGeometry(0.009, 0.009, 0.09, 6), SHARED_BRASS_MAT, disposables, sx, 0.09, sz, 0, 0, Math.PI / 2);
        }
      }
      // Twin side cheek plates + Stage Lab diamond/ring gusset collars
      for (const sz of [-0.14, 0.14]) {
        addPart(root, new THREE.BoxGeometry(0.74, 0.34, 0.035), SHARED_DARK_MAT, disposables, 0, 0.72, sz);
        addPart(root, new THREE.BoxGeometry(0.24, 0.24, 0.025), SHARED_STEEL_MAT, disposables, 0, 0.72, sz + (sz < 0 ? -0.015 : 0.015), 0, 0, Math.PI / 4);
        addPart(root, new THREE.CylinderGeometry(0.068, 0.068, 0.03, 10), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0, 0.72, sz + (sz < 0 ? -0.018 : 0.018), Math.PI / 2, 0, 0);
      }
      // Dual heavy machined hoist sheaves (pulley wheels) + steel axle shafts + brass keeper pins
      for (const sx of [-0.2, 0.2]) {
        addPart(root, new THREE.TorusGeometry(0.125, 0.032, 8, 18), SAFETY_YELLOW_MAT, disposables, sx, 0.72, 0);
        addPart(root, new THREE.CylinderGeometry(0.09, 0.09, 0.07, 12), GALV_STEEL_MAT, disposables, sx, 0.72, 0, Math.PI / 2, 0, 0);
        addPart(root, new THREE.CylinderGeometry(0.024, 0.024, 0.36, 8), SAFETY_ORANGE_MAT, disposables, sx, 0.72, 0, Math.PI / 2, 0, 0);
        addPart(root, new THREE.CylinderGeometry(0.01, 0.01, 0.4, 6), SHARED_BRASS_MAT, disposables, sx, 0.72, 0, Math.PI / 2, 0, 0);
      }
      // Load chain loop over top sheaves
      addPart(root, new THREE.BoxGeometry(0.42, 0.025, 0.025), SHARED_STEEL_MAT, disposables, 0, 0.87, 0);
      addPart(root, new THREE.CylinderGeometry(0.015, 0.015, 0.68, 6), SHARED_STEEL_MAT, disposables, -0.32, 0.38, 0);
      addPart(root, new THREE.CylinderGeometry(0.015, 0.015, 0.68, 6), SHARED_STEEL_MAT, disposables, 0.32, 0.38, 0);
      break;
    }

    // 3. Steel Outrigger Tower Base (4 telescoping stabilizer legs + concrete ballast pads + screw jacks)
    case 'rig_outrigger_base': {
      addPart(root, new THREE.BoxGeometry(0.76, 0.14, 0.76), SHARED_DARK_MAT, disposables, 0, 0.1, 0);
      addPart(root, new THREE.BoxGeometry(0.62, 0.05, 0.62), GALV_STEEL_MAT, disposables, 0, 0.19, 0);
      // 4 truss spigot stubs pointing up with brass locking pins
      for (const sx of [-0.22, 0.22]) {
        for (const sz of [-0.22, 0.22]) {
          addPart(root, new THREE.CylinderGeometry(0.028, 0.036, 0.22, 8), SHARED_ALUMINUM_TRUSS_MAT, disposables, sx, 0.32, sz);
          addPart(root, new THREE.CylinderGeometry(0.009, 0.009, 0.09, 6), SHARED_BRASS_MAT, disposables, sx, 0.34, sz, 0, 0, Math.PI / 2);
        }
      }
      // 4 diagonal outrigger stabilizer arms + screw jacks + precast foot ballast weights
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        const g = new THREE.Group();
        g.rotation.y = a;
        root.add(g);
        addPart(g, new THREE.BoxGeometry(1.15, 0.09, 0.09), SHARED_BODY_MAT, disposables, 0.86, 0.13, 0);
        addPart(g, new THREE.BoxGeometry(0.32, 0.098, 0.098), SAFETY_YELLOW_MAT, disposables, 1.24, 0.13, 0);
        // Vertical screw jack spindle + wing handle + concrete pad
        addPart(g, new THREE.CylinderGeometry(0.022, 0.022, 0.42, 8), GALV_STEEL_MAT, disposables, 1.44, 0.22, 0);
        addPart(g, new THREE.CylinderGeometry(0.014, 0.014, 0.22, 6), SAFETY_ORANGE_MAT, disposables, 1.44, 0.41, 0, 0, 0, Math.PI / 2);
        addPart(g, new THREE.BoxGeometry(0.28, 0.045, 0.28), SHARED_CONCRETE_MAT, disposables, 1.44, 0.0225, 0);
      }
      break;
    }

    // 4. IBC Water / Concrete Festival Ballast Tank on Wooden Euro Pallet (1000kg counterweight)
    case 'rig_water_ballast': {
      // Slatted wooden Euro-pallet base with 3 stringer runners + fork pockets
      for (const sx of [-0.5, 0, 0.5]) {
        for (const sz of [-0.42, 0, 0.42]) {
          addPart(root, new THREE.BoxGeometry(0.14, 0.09, 0.14), WOOD_PALLET_MAT, disposables, sx, 0.045, sz);
        }
        addPart(root, new THREE.BoxGeometry(0.14, 0.026, 1.04), WOOD_PALLET_MAT, disposables, sx, 0.103, 0);
      }
      for (let p = -2; p <= 2; p++) {
        addPart(root, new THREE.BoxGeometry(1.22, 0.026, 0.15), WOOD_PALLET_MAT, disposables, 0, 0.129, p * 0.215);
      }
      // Inner blue ballast fluid volume + outer translucent HDPE tank + top screw fill cap
      addPart(root, new THREE.BoxGeometry(1.04, 0.84, 0.86), IBC_BLUE_CORE_MAT, disposables, 0, 0.58, 0);
      addPart(root, new THREE.BoxGeometry(1.12, 0.95, 0.94), IBC_TANK_MAT, disposables, 0, 0.62, 0);
      addPart(root, new THREE.CylinderGeometry(0.11, 0.11, 0.07, 12), IBC_BLUE_CORE_MAT, disposables, 0, 1.12, 0);
      // Galvanized steel grid cage rails
      for (const py of [0.24, 0.48, 0.74, 1.0, 1.11]) {
        addPart(root, new THREE.BoxGeometry(1.18, 0.024, 0.024), GALV_STEEL_MAT, disposables, 0, py, -0.5);
        addPart(root, new THREE.BoxGeometry(1.18, 0.024, 0.024), GALV_STEEL_MAT, disposables, 0, py, 0.5);
        addPart(root, new THREE.BoxGeometry(0.024, 0.024, 1.02), GALV_STEEL_MAT, disposables, -0.58, py, 0);
        addPart(root, new THREE.BoxGeometry(0.024, 0.024, 1.02), GALV_STEEL_MAT, disposables, 0.58, py, 0);
      }
      for (const sx of [-0.58, -0.29, 0, 0.29, 0.58]) {
        for (const sz of [-0.5, 0.5]) {
          addPart(root, new THREE.BoxGeometry(0.024, 0.98, 0.024), GALV_STEEL_MAT, disposables, sx, 0.63, sz);
        }
      }
      // Yellow ratchet tie-down straps & front ID placard
      addPart(root, new THREE.BoxGeometry(0.07, 1.02, 1.05), SAFETY_YELLOW_MAT, disposables, -0.35, 0.64, 0);
      addPart(root, new THREE.BoxGeometry(0.07, 1.02, 1.05), SAFETY_YELLOW_MAT, disposables, 0.35, 0.64, 0);
      addPart(root, new THREE.BoxGeometry(0.42, 0.26, 0.02), SHARED_BODY_MAT, disposables, 0, 0.67, 0.515);
      // Drain valve
      addPart(root, new THREE.CylinderGeometry(0.04, 0.04, 0.14, 8), SHARED_DARK_MAT, disposables, 0, 0.22, 0.54, Math.PI / 2, 0, 0);
      break;
    }

    // 5. Telescopic Crank Lift Tower (Genie ST-style 4.2m multi-stage aluminum mast)
    case 'rig_genie_lift': {
      // Base carriage + 4 angled telescoping stabilizer legs
      addPart(root, new THREE.BoxGeometry(0.46, 0.28, 0.46), SHARED_DARK_MAT, disposables, 0, 0.18, 0);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        const g = new THREE.Group();
        g.rotation.y = a;
        root.add(g);
        addBeamBetween(g, new THREE.Vector3(0.18, 0.45, 0), new THREE.Vector3(0.95, 0.06, 0), 0.032, SHARED_STEEL_MAT, disposables);
        addPart(g, new THREE.BoxGeometry(0.88, 0.055, 0.055), SHARED_BODY_MAT, disposables, 0.55, 0.08, 0);
        addPart(g, new THREE.BoxGeometry(0.18, 0.035, 0.18), RUBBER_MAT, disposables, 0.98, 0.018, 0);
      }
      // 4 nested telescoping aluminum mast sections
      const stages = [
        { s: 0.26, y0: 0.2, h: 1.3 },
        { s: 0.21, y0: 1.4, h: 1.15 },
        { s: 0.16, y0: 2.45, h: 1.0 },
        { s: 0.12, y0: 3.35, h: 0.78 },
      ];
      for (const st of stages) {
        addPart(root, new THREE.BoxGeometry(st.s, st.h, st.s), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0, st.y0 + st.h / 2, 0);
        addPart(root, new THREE.BoxGeometry(st.s + 0.04, 0.07, st.s + 0.04), SAFETY_YELLOW_MAT, disposables, 0, st.y0 + st.h, 0);
      }
      // Hand crank winch drum + handle
      addPart(root, new THREE.BoxGeometry(0.24, 0.24, 0.22), SHARED_DARK_MAT, disposables, 0, 1.05, 0.24);
      addPart(root, new THREE.CylinderGeometry(0.085, 0.085, 0.14, 12), GALV_STEEL_MAT, disposables, 0, 1.05, 0.34, 0, 0, Math.PI / 2);
      addPart(root, new THREE.BoxGeometry(0.03, 0.28, 0.03), SAFETY_ORANGE_MAT, disposables, 0.15, 1.14, 0.34);
      addPart(root, new THREE.CylinderGeometry(0.018, 0.018, 0.12, 8), RUBBER_MAT, disposables, 0.21, 1.26, 0.34, 0, 0, Math.PI / 2);
      // Top T-fork truss cradle
      addPart(root, new THREE.BoxGeometry(0.72, 0.07, 0.16), SHARED_DARK_MAT, disposables, 0, 4.14, 0);
      addPart(root, new THREE.BoxGeometry(0.06, 0.14, 0.18), SAFETY_ORANGE_MAT, disposables, -0.32, 4.19, 0);
      addPart(root, new THREE.BoxGeometry(0.06, 0.14, 0.18), SAFETY_ORANGE_MAT, disposables, 0.32, 4.19, 0);
      break;
    }

    // 6. Safety-Yellow Steel Spreader Lifting Beam (2.6m H-beam + forged bow shackles)
    case 'rig_spreader_beam': {
      // H-beam flanges + central web
      addPart(root, new THREE.BoxGeometry(2.56, 0.036, 0.22), SAFETY_YELLOW_MAT, disposables, 0, 0.42, 0);
      addPart(root, new THREE.BoxGeometry(2.56, 0.036, 0.22), SAFETY_YELLOW_MAT, disposables, 0, 0.22, 0);
      addPart(root, new THREE.BoxGeometry(2.56, 0.18, 0.045), SAFETY_YELLOW_MAT, disposables, 0, 0.32, 0);
      // Black industrial hazard stiffener ribs
      for (const sx of [-1.1, -0.55, 0, 0.55, 1.1]) {
        addPart(root, new THREE.BoxGeometry(0.04, 0.21, 0.23), SHARED_DARK_MAT, disposables, sx, 0.32, 0);
      }
      // Top center + twin lower forged bow shackles (orange pins)
      for (const [sx, sy] of [
        [-0.95, 0.48],
        [0, 0.48],
        [0.95, 0.48],
        [-1.18, 0.14],
        [1.18, 0.14],
      ]) {
        addPart(root, new THREE.BoxGeometry(0.12, 0.09, 0.04), SHARED_DARK_MAT, disposables, sx, sy, 0);
        addPart(root, new THREE.TorusGeometry(0.055, 0.016, 7, 14), GALV_STEEL_MAT, disposables, sx, sy + (sy > 0.3 ? 0.06 : -0.06), 0);
        addPart(root, new THREE.CylinderGeometry(0.013, 0.013, 0.11, 6), SAFETY_ORANGE_MAT, disposables, sx, sy + (sy > 0.3 ? 0.02 : -0.02), 0, Math.PI / 2, 0, 0);
      }
      break;
    }

    // 7. V-Bridle Steel Wire-Rope Sling
    case 'rig_bridle_apex': {
      const apex = new THREE.Vector3(0, 1.28, 0);
      const left = new THREE.Vector3(-1.02, 0.12, 0);
      const right = new THREE.Vector3(1.02, 0.12, 0);
      addBeamBetween(root, apex, left, 0.018, GALV_STEEL_MAT, disposables);
      addBeamBetween(root, apex, right, 0.018, GALV_STEEL_MAT, disposables);
      // Forged master O-ring + steel deck plate at apex
      addPart(root, new THREE.TorusGeometry(0.095, 0.024, 8, 18), SAFETY_ORANGE_MAT, disposables, 0, 1.36, 0);
      addPart(root, new THREE.BoxGeometry(0.18, 0.14, 0.06), SHARED_DARK_MAT, disposables, 0, 1.23, 0);
      // Lower turnbuckles + bow shackles
      for (const sx of [-1.02, 1.02]) {
        addPart(root, new THREE.CylinderGeometry(0.032, 0.032, 0.16, 8), SHARED_DARK_MAT, disposables, sx * 0.85, 0.28, 0, 0, 0, sx < 0 ? -0.68 : 0.68);
        addPart(root, new THREE.TorusGeometry(0.062, 0.018, 7, 14), GALV_STEEL_MAT, disposables, sx, 0.09, 0);
        addPart(root, new THREE.CylinderGeometry(0.015, 0.015, 0.12, 6), SAFETY_ORANGE_MAT, disposables, sx, 0.05, 0, Math.PI / 2, 0, 0);
      }
      break;
    }

    // 8. Line Array Fly Bumper Frame (touring PA rigging grid with crimson end-cheeks & brass safety pins)
    case 'rig_pa_bumper': {
      addPart(root, new THREE.BoxGeometry(1.36, 0.09, 0.12), SHARED_DARK_MAT, disposables, 0, 0.16, -0.46);
      addPart(root, new THREE.BoxGeometry(1.36, 0.09, 0.12), SHARED_DARK_MAT, disposables, 0, 0.16, 0.46);
      addPart(root, new THREE.BoxGeometry(0.12, 0.09, 1.04), SHARED_TOURING_RED_MAT, disposables, -0.62, 0.16, 0);
      addPart(root, new THREE.BoxGeometry(0.12, 0.09, 1.04), SHARED_TOURING_RED_MAT, disposables, 0.62, 0.16, 0);
      // Central perforated angle-adjustment pickup spine
      addPart(root, new THREE.BoxGeometry(0.075, 0.2, 1.06), SHARED_BODY_MAT, disposables, 0, 0.24, 0);
      for (let i = -4; i <= 4; i++) {
        addPart(root, new THREE.CylinderGeometry(0.016, 0.016, 0.1, 6), GALV_STEEL_MAT, disposables, 0, 0.29, i * 0.1, 0, 0, Math.PI / 2);
      }
      // Dual pickup shackles & corner quick-lock brass/orange safety pins
      for (const pz of [-0.32, 0.32]) {
        addPart(root, new THREE.TorusGeometry(0.052, 0.015, 7, 14), SAFETY_YELLOW_MAT, disposables, 0, 0.36, pz, 0, Math.PI / 2, 0);
        addPart(root, new THREE.CylinderGeometry(0.012, 0.012, 0.12, 6), SHARED_BRASS_MAT, disposables, 0, 0.33, pz, 0, 0, Math.PI / 2);
      }
      for (const sx of [-0.62, 0.62]) {
        for (const sz of [-0.42, 0.42]) {
          addPart(root, new THREE.BoxGeometry(0.07, 0.16, 0.07), GALV_STEEL_MAT, disposables, sx, 0.07, sz);
          addPart(root, new THREE.CylinderGeometry(0.014, 0.014, 0.12, 6), SHARED_BRASS_MAT, disposables, sx, 0.04, sz, 0, 0, Math.PI / 2);
        }
      }
      break;
    }

    // 9. Dual 2-Ton Motor & Canvas Chain Collection Bags
    case 'rig_chain_bag': {
      // Twin spreader bar header
      addPart(root, new THREE.BoxGeometry(1.12, 0.08, 0.14), SHARED_BRUSHED_ALU_MAT, disposables, 0, 1.04, 0);
      for (const sx of [-0.36, 0.36]) {
        // Vertical load chain
        addPart(root, new THREE.CylinderGeometry(0.016, 0.016, 0.44, 8), SHARED_STEEL_MAT, disposables, sx, 0.82, 0);
        // Lodestar-style ribbed electric chain hoist housing
        addPart(root, new THREE.CylinderGeometry(0.145, 0.145, 0.38, 14), SHARED_HEATSINK_MAT, disposables, sx, 0.56, 0, 0, 0, Math.PI / 2);
        addPart(root, new THREE.BoxGeometry(0.24, 0.28, 0.26), SHARED_POWDER_COAT_MAT, disposables, sx, 0.56, 0);
        addPart(root, new THREE.BoxGeometry(0.18, 0.05, 0.28), SAFETY_YELLOW_MAT, disposables, sx, 0.65, 0);
        // Hanging heavy canvas chain bag
        addPart(root, new THREE.CylinderGeometry(0.12, 0.16, 0.38, 10), CANVAS_BAG_MAT, disposables, sx + (sx < 0 ? -0.14 : 0.14), 0.26, 0);
        // Lower forged brass/steel load hook
        addPart(root, new THREE.TorusGeometry(0.055, 0.017, 7, 14, Math.PI * 1.45), SHARED_BRASS_MAT, disposables, sx, 0.28, 0, 0, 0, Math.PI * 0.75);
      }
      break;
    }

    // 10. Layher Modular Galvanized Scaffold Bay (3.2m tall)
    case 'rig_scaff_tower': {
      const hw = 0.96;
      const hd = 0.72;
      const H = 3.15;
      // 4 vertical standards with rosette discs every 0.75m
      for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
          addPart(root, new THREE.BoxGeometry(0.18, 0.035, 0.18), SHARED_DARK_MAT, disposables, sx, 0.018, sz);
          addPart(root, new THREE.CylinderGeometry(0.028, 0.028, H, 8), GALV_STEEL_MAT, disposables, sx, H / 2, sz);
          for (let ry = 0.3; ry <= H; ry += 0.75) {
            addPart(root, new THREE.CylinderGeometry(0.062, 0.062, 0.016, 10), SHARED_STEEL_MAT, disposables, sx, ry, sz);
          }
        }
      }
      // Horizontal ledgers + checkered aluminum steel deck at mid & top
      for (const py of [0.3, 1.8, 3.05]) {
        addPart(root, new THREE.CylinderGeometry(0.022, 0.022, hw * 2, 7), GALV_STEEL_MAT, disposables, 0, py, -hd, 0, 0, Math.PI / 2);
        addPart(root, new THREE.CylinderGeometry(0.022, 0.022, hw * 2, 7), GALV_STEEL_MAT, disposables, 0, py, hd, 0, 0, Math.PI / 2);
        addPart(root, new THREE.CylinderGeometry(0.022, 0.022, hd * 2, 7), GALV_STEEL_MAT, disposables, -hw, py, 0, Math.PI / 2, 0, 0);
        addPart(root, new THREE.CylinderGeometry(0.022, 0.022, hd * 2, 7), GALV_STEEL_MAT, disposables, hw, py, 0, Math.PI / 2, 0, 0);
      }
      addPart(root, new THREE.BoxGeometry(hw * 1.94, 0.055, hd * 1.92), SHARED_DIAMOND_TREAD_MAT, disposables, 0, 1.84, 0);
      addPart(root, new THREE.BoxGeometry(hw * 1.94, 0.055, hd * 1.92), SHARED_DIAMOND_TREAD_MAT, disposables, 0, 3.08, 0);
      // Diagonal ledger braces
      addBeamBetween(root, new THREE.Vector3(-hw, 0.3, -hd), new THREE.Vector3(hw, 1.8, -hd), 0.019, GALV_STEEL_MAT, disposables);
      addBeamBetween(root, new THREE.Vector3(hw, 1.8, -hd), new THREE.Vector3(-hw, 3.05, -hd), 0.019, GALV_STEEL_MAT, disposables);
      addBeamBetween(root, new THREE.Vector3(-hw, 0.3, hd), new THREE.Vector3(-hw, 1.8, -hd), 0.019, GALV_STEEL_MAT, disposables);
      addBeamBetween(root, new THREE.Vector3(hw, 0.3, -hd), new THREE.Vector3(hw, 1.8, hd), 0.019, GALV_STEEL_MAT, disposables);
      // Yellow toe kick-boards on top deck + safety access ladder rungs + orange wedge pins
      addPart(root, new THREE.BoxGeometry(hw * 1.98, 0.12, 0.025), SAFETY_YELLOW_MAT, disposables, 0, 3.16, -hd);
      for (let r = 0; r < 8; r++) {
        addPart(root, new THREE.BoxGeometry(0.44, 0.026, 0.026), SAFETY_YELLOW_MAT, disposables, 0, 0.38 + r * 0.34, -hd - 0.02);
      }
      for (const sx of [-hw, hw]) {
        for (const sz of [-hd, hd]) {
          for (const py of [0.3, 1.8, 3.05]) {
            addPart(root, new THREE.BoxGeometry(0.024, 0.055, 0.024), SAFETY_ORANGE_MAT, disposables, sx, py + 0.02, sz);
          }
        }
      }
      break;
    }

    // 11. 5-Channel Heavy Floor Cable Ramp (Yellow Jacket style)
    case 'rig_cable_bridge': {
      // Base rubber tray
      addPart(root, createBeveledChassisGeometry(1.06, 0.065, 0.34, 0.01), RUBBER_MAT, disposables, 0, 0.033, 0);
      // Sloped side tread ramps
      for (const sz of [-0.23, 0.23]) {
        addPart(root, new THREE.BoxGeometry(1.06, 0.044, 0.19), SHARED_DIAMOND_TREAD_MAT, disposables, 0, 0.044, sz, sz < 0 ? 0.22 : -0.22, 0, 0);
      }
      // Safety-yellow hinged lid with raised traction diamond ribs
      addPart(root, new THREE.BoxGeometry(1.04, 0.026, 0.32), SAFETY_YELLOW_MAT, disposables, 0, 0.078, 0);
      for (let i = -4; i <= 4; i++) {
        addPart(root, new THREE.BoxGeometry(0.035, 0.008, 0.28), SHARED_DARK_MAT, disposables, i * 0.11, 0.092, 0);
      }
      // Interlocking T-connectors on ends
      for (const sz of [-0.12, 0.12]) {
        addPart(root, new THREE.BoxGeometry(0.08, 0.04, 0.07), RUBBER_MAT, disposables, 0.56, 0.025, sz);
      }
      break;
    }

    // 12. Overhead Perforated Rigging Catwalk (3m walkway + safety handrails)
    case 'rig_catwalk_grate': {
      const len = 3.0;
      const w = 0.88;
      // Twin side stringer I-beams + perforated deck slats
      for (const sz of [-w / 2, w / 2]) {
        addPart(root, new THREE.BoxGeometry(len, 0.12, 0.05), GALV_STEEL_MAT, disposables, 0, 0.08, sz);
        // Yellow toe kick-plate
        addPart(root, new THREE.BoxGeometry(len, 0.12, 0.022), SAFETY_YELLOW_MAT, disposables, 0, 0.2, sz * 0.98);
        // Top & mid tubular safety handrails
        addPart(root, new THREE.CylinderGeometry(0.02, 0.02, len, 7), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0, 1.08, sz, 0, 0, Math.PI / 2);
        addPart(root, new THREE.CylinderGeometry(0.017, 0.017, len, 7), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0, 0.62, sz, 0, 0, Math.PI / 2);
        // Vertical stanchions
        for (const sx of [-1.42, -0.48, 0.48, 1.42]) {
          addPart(root, new THREE.CylinderGeometry(0.02, 0.02, 1.04, 7), GALV_STEEL_MAT, disposables, sx, 0.58, sz);
        }
      }
      // Diamond-tread catwalk planks
      for (let i = -7; i <= 7; i++) {
        addPart(root, new THREE.BoxGeometry(0.14, 0.028, w - 0.04), SHARED_DIAMOND_TREAD_MAT, disposables, i * 0.195, 0.13, 0);
      }
      break;
    }

    // 13. Motorized Steel A-Frame Lift Gantry (3.6m span + chain trolley)
    case 'rig_gantry_goal': {
      const span = 3.45;
      const H = 3.1;
      for (const sx of [-span / 2, span / 2]) {
        // Wheeled base beam with bright orange polyurethane locking casters & steel forks
        addPart(root, new THREE.BoxGeometry(0.16, 0.12, 1.42), SAFETY_YELLOW_MAT, disposables, sx, 0.16, 0);
        for (const sz of [-0.58, 0.58]) {
          addPart(root, new THREE.CylinderGeometry(0.075, 0.075, 0.055, 12), ORANGE_CASTER_MAT, disposables, sx, 0.075, sz, 0, 0, Math.PI / 2);
          addPart(root, new THREE.BoxGeometry(0.09, 0.08, 0.09), GALV_STEEL_MAT, disposables, sx, 0.11, sz);
        }
        // A-frame angled legs
        addBeamBetween(root, new THREE.Vector3(sx, 0.2, -0.58), new THREE.Vector3(sx, H, -0.06), 0.046, SAFETY_YELLOW_MAT, disposables);
        addBeamBetween(root, new THREE.Vector3(sx, 0.2, 0.58), new THREE.Vector3(sx, H, 0.06), 0.046, SAFETY_YELLOW_MAT, disposables);
        addPart(root, new THREE.BoxGeometry(0.12, 0.06, 0.68), SHARED_DARK_MAT, disposables, sx, 1.5, 0);
      }
      // Top I-beam runway
      addPart(root, new THREE.BoxGeometry(span + 0.36, 0.04, 0.24), SAFETY_YELLOW_MAT, disposables, 0, H + 0.14, 0);
      addPart(root, new THREE.BoxGeometry(span + 0.36, 0.04, 0.24), SAFETY_YELLOW_MAT, disposables, 0, H - 0.08, 0);
      addPart(root, new THREE.BoxGeometry(span + 0.36, 0.2, 0.045), SHARED_DARK_MAT, disposables, 0, H + 0.03, 0);
      // Center geared chain trolley + hook
      addPart(root, new THREE.BoxGeometry(0.32, 0.26, 0.32), SHARED_DARK_MAT, disposables, 0, H - 0.06, 0);
      addPart(root, new THREE.CylinderGeometry(0.016, 0.016, 0.65, 6), GALV_STEEL_MAT, disposables, 0, H - 0.5, 0);
      addPart(root, new THREE.TorusGeometry(0.065, 0.02, 7, 14, Math.PI * 1.45), SAFETY_ORANGE_MAT, disposables, 0, H - 0.86, 0, 0, 0, Math.PI * 0.75);
      break;
    }

    // 14. Schedule-40 Drop Pipe & 6-Way T-Bar
    case 'rig_clamp_t_bar': {
      // Vertical Schedule-40 pipe
      addPart(root, new THREE.CylinderGeometry(0.026, 0.026, 1.44, 10), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0, 0.78, 0);
      // Heavy top swivel half-coupler clamp
      addPart(root, new THREE.TorusGeometry(0.048, 0.016, 7, 14), GALV_STEEL_MAT, disposables, 0, 1.5, 0, Math.PI / 2, 0, 0);
      addPart(root, new THREE.BoxGeometry(0.09, 0.08, 0.09), SHARED_DARK_MAT, disposables, 0, 1.45, 0);
      // Horizontal 6-point fixture T-bar + wingnut mounts
      addPart(root, new THREE.CylinderGeometry(0.026, 0.026, 1.82, 10), SHARED_DARK_MAT, disposables, 0, 0.14, 0, 0, 0, Math.PI / 2);
      addPart(root, new THREE.BoxGeometry(0.14, 0.12, 0.1), GALV_STEEL_MAT, disposables, 0, 0.14, 0);
      for (let i = 0; i < 6; i++) {
        const x = -0.78 + i * 0.312;
        addPart(root, new THREE.CylinderGeometry(0.036, 0.036, 0.055, 8), SHARED_ALUMINUM_TRUSS_MAT, disposables, x, 0.14, 0, 0, 0, Math.PI / 2);
        addPart(root, new THREE.CylinderGeometry(0.012, 0.012, 0.08, 6), SAFETY_ORANGE_MAT, disposables, x, 0.09, 0);
      }
      // Safety bond wire loop
      addPart(root, new THREE.TorusGeometry(0.08, 0.008, 6, 14), GALV_STEEL_MAT, disposables, 0.06, 1.38, 0);
      break;
    }

    // 15. Stage Lab Open-Bay 220V Distro & Dual LA12X Amp Touring Rack (orange casters, P1, 220V meters, open mid bay)
    case 'rig_distro_rack': {
      // Heavy-duty dolly board + 4 orange polyurethane touring casters + galvanized forks
      addPart(root, new THREE.BoxGeometry(0.86, 0.036, 0.74), SHARED_DARK_MAT, disposables, 0, 0.15, 0);
      for (const sx of [-0.34, 0.34]) {
        for (const sz of [-0.27, 0.27]) {
          addPart(root, new THREE.CylinderGeometry(0.056, 0.056, 0.044, 12), ORANGE_CASTER_MAT, disposables, sx, 0.056, sz, 0, 0, Math.PI / 2);
          addPart(root, new THREE.BoxGeometry(0.068, 0.072, 0.072), GALV_STEEL_MAT, disposables, sx, 0.098, sz);
        }
      }
      // Open-bay shock-rack enclosure: outer walls + top + floor + rear wall (hollow center cavity!)
      addPart(root, new THREE.BoxGeometry(0.042, 1.16, 0.72), FLIGHT_CASE_MAT, disposables, -0.4, 0.76, 0);
      addPart(root, new THREE.BoxGeometry(0.042, 1.16, 0.72), FLIGHT_CASE_MAT, disposables, 0.4, 0.76, 0);
      addPart(root, new THREE.BoxGeometry(0.84, 0.045, 0.72), FLIGHT_CASE_MAT, disposables, 0, 1.32, 0);
      addPart(root, new THREE.BoxGeometry(0.84, 0.045, 0.72), FLIGHT_CASE_MAT, disposables, 0, 0.19, 0);
      addPart(root, new THREE.BoxGeometry(0.76, 1.12, 0.04), SHARED_BODY_MAT, disposables, 0, 0.76, -0.34);
      // Inner mid shelf above the two bottom LA12X amplifiers (visible inside the open upper bay!)
      addPart(root, new THREE.BoxGeometry(0.75, 0.026, 0.66), SHARED_ANODIZED_BLACK_MAT, disposables, 0, 0.59, -0.01);
      attachTouringSideHandles(root, 0.42, 0.76, 0);

      // Aluminum corner extrusion rails & 19" front rack strips
      for (const sx of [-0.42, 0.42]) {
        for (const sz of [-0.36, 0.36]) {
          addPart(root, new THREE.BoxGeometry(0.042, 1.19, 0.042), SHARED_BRUSHED_ALU_MAT, disposables, sx, 0.76, sz);
        }
      }
      for (const py of [0.17, 1.34]) {
        addPart(root, new THREE.BoxGeometry(0.87, 0.036, 0.75), SHARED_BRUSHED_ALU_MAT, disposables, 0, py, 0);
      }
      for (const sx of [-0.36, 0.36]) {
        addPart(root, new THREE.BoxGeometry(0.036, 1.1, 0.028), SHARED_BRUSHED_ALU_MAT, disposables, sx, 0.76, 0.345);
      }

      // Top 1U P1 AVB Processor chassis + faceplate
      const p1Tex = createProcessorP1Texture();
      const p1Mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: p1Tex,
        emissiveMap: p1Tex,
        emissive: 0x1e293b,
        emissiveIntensity: 0.45,
        roughness: 0.24,
        metalness: 0.25,
      });
      disposables.push(p1Tex, p1Mat);
      addPart(root, new THREE.BoxGeometry(0.68, 0.11, 0.54), SHARED_ANODIZED_BLACK_MAT, disposables, 0, 1.23, 0.06);
      addPart(root, new THREE.PlaneGeometry(0.67, 0.105), p1Mat, disposables, 0, 1.23, 0.333);

      // 2U 220V 3-Phase Distro Panel: MCB breakers on left + glowing red '220 220 220' voltmeters
      addPart(root, new THREE.BoxGeometry(0.68, 0.17, 0.46), SHARED_ANODIZED_BLACK_MAT, disposables, 0, 1.05, 0.1);
      // 6 tactile MCB breakers (white housings + red/white toggle levers)
      for (let b = 0; b < 6; b++) {
        const bx = -0.28 + b * 0.042;
        addPart(root, new THREE.BoxGeometry(0.036, 0.095, 0.035), SHARED_BRUSHED_ALU_MAT, disposables, bx, 1.05, 0.34);
        const toggleMat = b < 4 ? SAFETY_ORANGE_MAT : SHARED_CANOPY_WHITE_MAT;
        addPart(root, new THREE.BoxGeometry(0.022, 0.026, 0.028), toggleMat, disposables, bx, 1.06, 0.362, -0.35, 0, 0);
      }
      const distro220Tex = createDistro220MeterTexture();
      const distro220Mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: distro220Tex,
        emissiveMap: distro220Tex,
        emissive: 0xef4444,
        emissiveIntensity: 0.85,
        roughness: 0.18,
      });
      disposables.push(distro220Tex, distro220Mat);
      addPart(root, new THREE.PlaneGeometry(0.41, 0.115), distro220Mat, disposables, 0.125, 1.05, 0.333);

      // Bottom Dual LA12X Amplified Controllers (sitting below the open shelf)
      const la12xTex = createAmpLa12xTexture();
      const la12xMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: la12xTex,
        emissiveMap: la12xTex,
        emissive: 0x22c55e,
        emissiveIntensity: 0.35,
        roughness: 0.26,
        metalness: 0.24,
      });
      disposables.push(la12xTex, la12xMat);
      for (const ay of [0.295, 0.48]) {
        addPart(root, new THREE.BoxGeometry(0.68, 0.165, 0.62), SHARED_ANODIZED_BLACK_MAT, disposables, 0, ay, 0.02);
        addPart(root, new THREE.PlaneGeometry(0.67, 0.16), la12xMat, disposables, 0, ay, 0.333);
      }

      onUpdate = (time, _d, cs, audio) => {
        const powerOn = cs.masterPower && !cs.momentaryBlackoutHold;
        p1Mat.emissive.setHex(powerOn ? 0x38bdf8 : 0x090d14);
        p1Mat.emissiveIntensity = powerOn ? 0.65 : 0.12;
        distro220Mat.emissiveIntensity = powerOn
          ? 0.95 + 0.15 * Math.sin(time * 5.0)
          : 0.25;
        la12xMat.emissive.setHex(powerOn ? 0x22c55e : 0x052e16);
        la12xMat.emissiveIntensity = powerOn ? 0.42 + audio.bass * 0.75 : 0.08;
      };
      break;
    }

    // 16. Touring Double-Bay Flight Case / Amp Rack Stack (Stage Lab orange-caster touring case)
    case 'rig_flight_case': {
      // Heavy caster dolly board + 6 bright orange polyurethane swivel wheels with galvanized yokes
      addPart(root, new THREE.BoxGeometry(1.44, 0.038, 0.7), SHARED_DARK_MAT, disposables, 0, 0.15, 0);
      for (const sx of [-0.6, 0, 0.6]) {
        for (const sz of [-0.26, 0.26]) {
          addPart(root, new THREE.CylinderGeometry(0.062, 0.062, 0.044, 12), ORANGE_CASTER_MAT, disposables, sx, 0.062, sz, 0, 0, Math.PI / 2);
          addPart(root, new THREE.BoxGeometry(0.072, 0.072, 0.075), GALV_STEEL_MAT, disposables, sx, 0.102, sz);
        }
      }
      // Twin stacked road-case shells separated by silver aluminum lid/edge extrusions & steel ball corners
      for (const bayX of [-0.36, 0.36]) {
        addPart(root, createBeveledChassisGeometry(0.68, 0.96, 0.68, 0.012), FLIGHT_CASE_MAT, disposables, bayX, 0.66, 0);
        // 4 vertical aluminum corner angle extrusions + top/mid/bottom silver trim + steel ball corners
        for (const ex of [-0.33, 0.33]) {
          for (const ez of [-0.33, 0.33]) {
            addPart(root, new THREE.BoxGeometry(0.042, 0.98, 0.042), SHARED_BRUSHED_ALU_MAT, disposables, bayX + ex, 0.66, ez);
            for (const by of [0.19, 1.14]) {
              addPart(root, new THREE.SphereGeometry(0.036, 8, 6), GALV_STEEL_MAT, disposables, bayX + ex * 1.06, by, ez * 1.06);
            }
          }
        }
        for (const py of [0.19, 0.66, 1.14]) {
          addPart(root, new THREE.BoxGeometry(0.72, 0.036, 0.72), SHARED_BRUSHED_ALU_MAT, disposables, bayX, py, 0);
        }
        // Recessed rack amp faceplates & ventilation slots on front (+Z)
        for (let r = 0; r < 4; r++) {
          const ry = 0.29 + r * 0.21;
          addPart(root, new THREE.BoxGeometry(0.58, 0.16, 0.024), SHARED_ANODIZED_BLACK_MAT, disposables, bayX, ry, 0.342);
          addPart(root, new THREE.BoxGeometry(0.46, 0.05, 0.028), SHARED_HEATSINK_MAT, disposables, bayX, ry, 0.348);
          addPart(root, new THREE.BoxGeometry(0.04, 0.018, 0.028), SAFETY_ORANGE_MAT, disposables, bayX + 0.21, ry + 0.04, 0.348);
        }
        // Butterfly twist latches & recessed spring handles on sides & rear
        for (const ly of [0.38, 0.94]) {
          addPart(root, new THREE.BoxGeometry(0.09, 0.11, 0.028), SHARED_BRUSHED_ALU_MAT, disposables, bayX - 0.33, ly, 0.338);
          addPart(root, new THREE.BoxGeometry(0.09, 0.11, 0.028), SHARED_BRUSHED_ALU_MAT, disposables, bayX + 0.33, ly, 0.338);
        }
      }
      // Side recessed flip handles on outer flanks
      attachTouringSideHandles(root, 0.72, 0.66, 0);
      break;
    }

    // 17. Precast Structural Concrete Truss Ballast Block (1500kg counterweight with fork slots & shackles)
    case 'rig_concrete_ballast': {
      // Three concrete runner feet leaving authentic dual forklift pockets at base (y = 0..0.11)
      for (const sx of [-0.46, 0, 0.46]) {
        addPart(root, new THREE.BoxGeometry(0.24, 0.11, 1.18), SHARED_CONCRETE_MAT, disposables, sx, 0.055, 0);
      }
      // Main chamfered precast concrete ballast block mass
      addPart(root, createBeveledChassisGeometry(1.2, 0.44, 1.2, 0.025), SHARED_CONCRETE_MAT, disposables, 0, 0.33, 0);
      // Recessed top cast concrete collar & steel tie-down bars
      addPart(root, new THREE.BoxGeometry(0.86, 0.035, 0.86), SHARED_DARK_MAT, disposables, 0, 0.54, 0);
      addPart(root, new THREE.BoxGeometry(1.22, 0.04, 0.06), GALV_STEEL_MAT, disposables, 0, 0.42, 0.59);
      addPart(root, new THREE.BoxGeometry(1.22, 0.04, 0.06), GALV_STEEL_MAT, disposables, 0, 0.42, -0.59);
      // Corner hazard warning bumpers & top galvanized hoist lifting shackles
      for (const sx of [-0.54, 0.54]) {
        for (const sz of [-0.54, 0.54]) {
          addPart(root, new THREE.BoxGeometry(0.14, 0.18, 0.14), SAFETY_YELLOW_MAT, disposables, sx, 0.22, sz);
          addPart(root, new THREE.BoxGeometry(0.08, 0.04, 0.08), GALV_STEEL_MAT, disposables, sx * 0.72, 0.55, sz * 0.72);
          addPart(root, new THREE.TorusGeometry(0.044, 0.014, 7, 14), GALV_STEEL_MAT, disposables, sx * 0.72, 0.585, sz * 0.72);
        }
      }
      // Central heavy D-ring tie-down anchor for PA tower guy-wires
      addPart(root, new THREE.TorusGeometry(0.065, 0.018, 8, 16), SAFETY_ORANGE_MAT, disposables, 0, 0.585, 0);
      break;
    }
  }

  root.userData.localSolidBox = computeSolidLocalBoxAccurate(root);

  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitBox = new THREE.Mesh(SHARED_UNIT_BOX_GEO, hitMat);
  hitBox.scale.set(dims.w, dims.h, dims.d);
  hitBox.position.set(0, dims.h / 2, 0);
  hitBox.userData.blockId = data.id;
  hitBox.userData.isCollider = true;
  hitBox.userData.excludeFromBounds = true;
  root.add(hitBox);

  const wireMat = new THREE.LineBasicMaterial({
    color: 0xf43f5e,
    transparent: true,
    opacity: 0.95,
  });
  const highlightWire = new THREE.LineSegments(SHARED_UNIT_WIRE_GEO, wireMat);
  highlightWire.scale.set(dims.w * 1.02, dims.h * 1.02, dims.d * 1.02);
  highlightWire.position.set(0, dims.h / 2, 0);
  highlightWire.visible = false;
  highlightWire.userData.excludeFromBounds = true;
  root.add(highlightWire);
  disposables.push(hitMat, wireMat);

  return {
    data,
    root,
    hitBox,
    highlightWire,
    boxW: dims.w,
    boxH: dims.h,
    boxD: dims.d,
    setEraserHover(hovered) {
      highlightWire.visible = hovered;
    },
    update: onUpdate,
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
