import * as THREE from 'three';
import type { ConsoleState } from '../types/stage';
import {
  createBrushedMetalBumpTexture,
  createCrowdContactShadowTexture,
  createCrowdFabricBumpTexture,
  createDiamondPlateTextureSet,
  createHeatsinkFinBumpTexture,
  createHexGrilleTextures,
  createLaserHazardLabelTexture,
  createLedCabinetRearTextures,
  createPolyureaBumpTexture,
  createPowderCoatBumpTexture,
  createStageDeckBumpTexture,
  createStageDeckTexture,
  createWoodGrainTextureSet,
} from './stageTextures';

// Shared unit hitbox & wireframe geometries (NEVER disposed by individual block instances)
export const SHARED_UNIT_BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
export const SHARED_UNIT_WIRE_GEO = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));

// Shared procedural hardware surface maps
const _polyureaBump = createPolyureaBumpTexture(4);
const _hexGrille = createHexGrilleTextures(4);
const _brushedBump = createBrushedMetalBumpTexture(4);
const _powderCoatBump = createPowderCoatBumpTexture(4);
const _heatsinkBump = createHeatsinkFinBumpTexture(4);
const _stageDeckMap = createStageDeckTexture(4);
const _stageDeckBump = createStageDeckBumpTexture(4);
const _laserHazardMap = createLaserHazardLabelTexture(4);
const _roeRear = createLedCabinetRearTextures(4);
const _woodSet = createWoodGrainTextureSet(4);
const _diamondSet = createDiamondPlateTextureSet(4);
const _crowdFabricBump = createCrowdFabricBumpTexture(4);
const _crowdShadowMap = createCrowdContactShadowTexture();

// Shared PBR materials across all repeated stage, truss, speaker, laser housing, and barrier blocks
export const SHARED_ALUMINUM_TRUSS_MAT = new THREE.MeshStandardMaterial({
  color: 0xdce4ee,
  metalness: 0.36,
  roughness: 0.34,
  bumpMap: _brushedBump,
  bumpScale: 0.008,
});

export const SHARED_BRUSHED_ALU_MAT = new THREE.MeshStandardMaterial({
  color: 0xcbd5e1,
  metalness: 0.42,
  roughness: 0.3,
  bumpMap: _brushedBump,
  bumpScale: 0.01,
});

export const SHARED_STEEL_MAT = new THREE.MeshStandardMaterial({
  color: 0x7c8b9e,
  metalness: 0.44,
  roughness: 0.38,
  bumpMap: _brushedBump,
  bumpScale: 0.009,
});

export const SHARED_POWDER_COAT_MAT = new THREE.MeshStandardMaterial({
  color: 0x1e2430,
  metalness: 0.2,
  roughness: 0.56,
  bumpMap: _powderCoatBump,
  bumpScale: 0.014,
});

export const SHARED_ANODIZED_BLACK_MAT = new THREE.MeshStandardMaterial({
  color: 0x10131a,
  metalness: 0.72,
  roughness: 0.34,
  bumpMap: _brushedBump,
  bumpScale: 0.008,
});

export const SHARED_HEATSINK_MAT = new THREE.MeshStandardMaterial({
  color: 0x1b202a,
  metalness: 0.82,
  roughness: 0.36,
  bumpMap: _heatsinkBump,
  bumpScale: 0.04,
});

export const SHARED_RUBBER_MAT = new THREE.MeshStandardMaterial({
  color: 0x0b0c0f,
  metalness: 0.04,
  roughness: 0.9,
});

export const SHARED_BRASS_MAT = new THREE.MeshStandardMaterial({
  color: 0xd4a437,
  metalness: 0.92,
  roughness: 0.22,
  bumpMap: _brushedBump,
  bumpScale: 0.006,
});

export const SHARED_COPPER_MAT = new THREE.MeshStandardMaterial({
  color: 0xc87544,
  metalness: 0.9,
  roughness: 0.26,
});

export const SHARED_CHROME_REFLECTOR_MAT = new THREE.MeshStandardMaterial({
  color: 0xf1f5f9,
  metalness: 0.98,
  roughness: 0.07,
  envMapIntensity: 1.85,
  side: THREE.DoubleSide,
});

export const SHARED_DICHROIC_GLASS_MAT = new THREE.MeshStandardMaterial({
  color: 0x164e63,
  emissive: 0x083344,
  emissiveIntensity: 0.28,
  metalness: 0.28,
  roughness: 0.06,
  envMapIntensity: 1.9,
  transparent: true,
  opacity: 0.72,
  depthWrite: false,
});

export const SHARED_LASER_HAZARD_MAT = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  map: _laserHazardMap,
  roughness: 0.42,
  metalness: 0.14,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
});

export const SHARED_ROE_REAR_MAT = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  map: _roeRear.map,
  bumpMap: _roeRear.bumpMap,
  bumpScale: 0.036,
  metalness: 0.64,
  roughness: 0.42,
});

export const SHARED_STAGE_DECK_MAT = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  map: _stageDeckMap,
  bumpMap: _stageDeckBump,
  bumpScale: 0.022,
  roughness: 0.34,
  metalness: 0.14,
  envMapIntensity: 1.15,
});

export const SHARED_BODY_MAT = new THREE.MeshStandardMaterial({
  color: 0x15181e,
  roughness: 0.56,
  metalness: 0.28,
  bumpMap: _powderCoatBump,
  bumpScale: 0.01,
});

export const SHARED_DARK_MAT = new THREE.MeshStandardMaterial({
  color: 0x0b0c10,
  roughness: 0.78,
  metalness: 0.14,
});

// Pro Touring Speaker Enclosure (L-Acoustics / d&b matte-black textured polyurea)
export const SHARED_POLYUREA_MAT = new THREE.MeshStandardMaterial({
  color: 0x121418,
  roughness: 0.74,
  metalness: 0.14,
  bumpMap: _polyureaBump,
  bumpScale: 0.018,
});

// Stage Lab Crimson Touring Speaker Enclosure (signature deep red cabinet shell)
export const SHARED_TOURING_RED_MAT = new THREE.MeshStandardMaterial({
  color: 0xb91c1c,
  roughness: 0.48,
  metalness: 0.1,
  bumpMap: _polyureaBump,
  bumpScale: 0.016,
});

// High-Visibility Orange Polyurethane Caster Wheels
export const SHARED_ORANGE_CASTER_MAT = new THREE.MeshStandardMaterial({
  color: 0xf97316,
  roughness: 0.36,
  metalness: 0.1,
});

// Copper-Orange Speakon NL4 Jumper Cable Jacket
export const SHARED_COPPER_CABLE_MAT = new THREE.MeshStandardMaterial({
  color: 0xea580c,
  roughness: 0.34,
  metalness: 0.28,
});

// Precast Structural Concrete Ballast Material
export const SHARED_CONCRETE_MAT = new THREE.MeshStandardMaterial({
  color: 0x94a3b8,
  roughness: 0.92,
  metalness: 0.04,
  bumpMap: _powderCoatBump,
  bumpScale: 0.025,
});

// Perforated Hex-Mesh Steel Speaker Grille
export const SHARED_HEX_GRILLE_MAT = new THREE.MeshStandardMaterial({
  color: 0x9ca3af,
  map: _hexGrille.map,
  bumpMap: _hexGrille.bumpMap,
  bumpScale: 0.032,
  metalness: 0.72,
  roughness: 0.38,
});

// Optical Glass Output Lens Window (fast PBR Standard material without heavy clearcoat shader overhead)
export const SHARED_OPTICAL_GLASS_MAT = new THREE.MeshStandardMaterial({
  color: 0x38bdf8,
  roughness: 0.06,
  metalness: 0.22,
  envMapIntensity: 1.75,
  transparent: true,
  opacity: 0.56,
  depthWrite: false,
});

// Subtle Touring Speaker Status LED (green/cyan glow when POWER ON)
export const SHARED_SPEAKER_LED_MAT = new THREE.MeshStandardMaterial({
  color: 0x052e16,
  emissive: 0x000000,
  emissiveIntensity: 0,
  roughness: 0.35,
  metalness: 0.1,
});

export const SHARED_CANOPY_WHITE_MAT = new THREE.MeshStandardMaterial({
  color: 0xf8fafc,
  roughness: 0.58,
  metalness: 0.05,
  side: THREE.DoubleSide,
});

export const SHARED_CANOPY_DARK_MAT = new THREE.MeshStandardMaterial({
  color: 0x1e2430,
  roughness: 0.76,
  metalness: 0.12,
});

export const SHARED_MOJO_ALU_MAT = new THREE.MeshStandardMaterial({
  color: 0xdbe2eb,
  roughness: 0.34,
  metalness: 0.62,
});

export const SHARED_MOJO_TREAD_MAT = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  map: _diamondSet.map,
  bumpMap: _diamondSet.bumpMap,
  bumpScale: 0.022,
  roughness: 0.56,
  metalness: 0.42,
});

export const SHARED_MOJO_PIN_MAT = new THREE.MeshStandardMaterial({
  color: 0x0c0e12,
  roughness: 0.65,
  metalness: 0.4,
});

export const SHARED_WOOD_MAT = new THREE.MeshStandardMaterial({
  color: 0xd9c2a3,
  map: _woodSet.map,
  bumpMap: _woodSet.bumpMap,
  bumpScale: 0.024,
  roughness: 0.84,
  metalness: 0.03,
});

export const SHARED_DIAMOND_TREAD_MAT = new THREE.MeshStandardMaterial({
  color: 0xcbd5e1,
  map: _diamondSet.map,
  bumpMap: _diamondSet.bumpMap,
  bumpScale: 0.028,
  roughness: 0.42,
  metalness: 0.72,
});

// Shared Crowd Rim-Light + Subsurface Scattering + GPU Skeletal Animation Uniforms
export const SHARED_CROWD_RIM_UNIFORMS = {
  uCrowdRimColor: { value: new THREE.Color(0x000000) },
  uCrowdRimStrength: { value: 0.0 },
};

export const SHARED_CROWD_ANIM_UNIFORMS = {
  uCrowdTime: { value: 0.0 },
  uCrowdBpmScale: { value: 1.0 },
  uCrowdEnergy: { value: 0.32 },
  uCrowdDropBoost: { value: 0.0 },
};

const CROWD_VERTEX_COMMON_GLSL = `
attribute vec4 aPartInfo;
#ifdef USE_INSTANCING
  attribute vec4 aCrowdAnim;
#endif
uniform float uCrowdTime;
uniform float uCrowdBpmScale;
uniform float uCrowdEnergy;
uniform float uCrowdDropBoost;
varying vec3 vCrowdViewPos;
varying vec3 vCrowdWorldPos;

mat3 crowdRotX(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat3(
    vec3(1.0, 0.0, 0.0),
    vec3(0.0, c, s),
    vec3(0.0, -s, c)
  );
}
mat3 crowdRotY(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat3(
    vec3(c, 0.0, -s),
    vec3(0.0, 1.0, 0.0),
    vec3(s, 0.0, c)
  );
}
mat3 crowdRotZ(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat3(
    vec3(c, s, 0.0),
    vec3(-s, c, 0.0),
    vec3(0.0, 0.0, 1.0)
  );
}
`;

const CROWD_VERTEX_SETUP_GLSL = `
#ifdef USE_INSTANCING
  float crPhase = aCrowdAnim.x;
  float crSpd = aCrowdAnim.y * uCrowdBpmScale;
  float crPoseInt = aCrowdAnim.z;
  float crFront = aCrowdAnim.w;
#else
  float crPhase = 0.0;
  float crSpd = 1.6;
  float crPoseInt = 0.4;
  float crFront = 0.0;
#endif
float crBeat = sin(uCrowdTime * crSpd * 2.0 + crPhase);
float crGroove = sin(uCrowdTime * crSpd + crPhase);
float crArmLWave = sin(uCrowdTime * crSpd * 1.65 + crPhase * 1.37);
float crArmRWave = sin(uCrowdTime * crSpd * 1.65 + crPhase * 1.37 + 0.55);
float crEnergy = clamp(0.28 + uCrowdEnergy * 0.72 + uCrowdDropBoost * 0.78 + crFront * 0.36, 0.24, 1.95);
float crJumpWeight = clamp((crPoseInt - 0.72) * 3.5, 0.0, 1.0) * (0.35 + 0.65 * crFront) + uCrowdDropBoost * (0.45 + 0.45 * crFront);
float crJumpWave = pow(max(0.0, sin(uCrowdTime * crSpd * 2.05 + crPhase)), 3.0);
float crJumpY = crJumpWave * (0.08 + uCrowdEnergy * 0.075 + uCrowdDropBoost * 0.115) * clamp(crJumpWeight, 0.0, 1.25);
float crBobY = abs(crBeat) * 0.022 * crEnergy;
float crLeanX = -(crFront * 0.13 + crPoseInt * 0.04 + uCrowdDropBoost * 0.05) + 0.025 * cos(uCrowdTime * 1.15 + crPhase);
float crSwayZ = crGroove * (0.036 + 0.022 * crEnergy);
float crNodX = crBeat * (0.045 + 0.055 * crEnergy) - crFront * 0.045;
mat3 crHipM = crowdRotZ(crSwayZ * 0.25);
mat3 crTorsoM = crowdRotY(crSwayZ * 0.45) * crowdRotZ(crSwayZ) * crowdRotX(crLeanX);
mat3 crHeadM = crowdRotX(crNodX);
float crArmLRotX = crArmLWave * (0.14 + 0.16 * crPoseInt) * crEnergy;
float crArmLRotZ = crSwayZ * 1.3 + (0.08 * sin(uCrowdTime * crSpd * 1.8 + crPhase) * crPoseInt);
float crArmRRotX = crArmRWave * (0.14 + 0.16 * crPoseInt) * crEnergy;
float crArmRRotZ = crSwayZ * 1.3 - (0.08 * sin(uCrowdTime * crSpd * 1.8 + crPhase + 0.7) * crPoseInt);
mat3 crArmLM = crowdRotZ(crArmLRotZ) * crowdRotX(crArmLRotX);
mat3 crArmRM = crowdRotZ(crArmRRotZ) * crowdRotX(crArmRRotX);
float crZone = aPartInfo.x;
`;

function injectCrowdVertexAnimation(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.uniforms.uCrowdTime = SHARED_CROWD_ANIM_UNIFORMS.uCrowdTime;
  shader.uniforms.uCrowdBpmScale = SHARED_CROWD_ANIM_UNIFORMS.uCrowdBpmScale;
  shader.uniforms.uCrowdEnergy = SHARED_CROWD_ANIM_UNIFORMS.uCrowdEnergy;
  shader.uniforms.uCrowdDropBoost = SHARED_CROWD_ANIM_UNIFORMS.uCrowdDropBoost;

  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
${CROWD_VERTEX_COMMON_GLSL}`
    )
    .replace(
      '#include <beginnormal_vertex>',
      `#include <beginnormal_vertex>
${CROWD_VERTEX_SETUP_GLSL}
if (crZone > 0.5 && crZone < 1.5) {
  objectNormal = normalize(crHipM * objectNormal);
} else if (crZone >= 1.5 && crZone < 2.5) {
  objectNormal = normalize(crTorsoM * objectNormal);
} else if (crZone >= 2.5 && crZone < 3.5) {
  objectNormal = normalize(crTorsoM * (crHeadM * objectNormal));
} else if (crZone >= 3.5 && crZone < 4.5) {
  objectNormal = normalize(crTorsoM * (crArmLM * objectNormal));
} else if (crZone >= 4.5 && crZone < 5.5) {
  objectNormal = normalize(crTorsoM * (crArmRM * objectNormal));
}`
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
if (crZone > 5.5) {
  transformed.xz *= (1.0 - clamp(crJumpY * 1.5, 0.0, 0.34));
} else if (crZone < 0.5) {
  transformed.y += crJumpY;
} else if (crZone < 1.5) {
  transformed = crHipM * (transformed - vec3(0.0, 0.45, 0.0)) + vec3(0.0, 0.45 + crJumpY * 0.92, 0.0);
} else if (crZone < 2.5) {
  transformed = crTorsoM * (transformed - vec3(0.0, 0.92, 0.0)) + vec3(0.0, 0.92 + crJumpY + crBobY * 0.72, 0.0);
} else if (crZone < 3.5) {
  vec3 crPHead = crHeadM * (transformed - vec3(0.0, 1.48, 0.0)) + vec3(0.0, 1.48, 0.0);
  transformed = crTorsoM * (crPHead - vec3(0.0, 0.92, 0.0)) + vec3(0.0, 0.92 + crJumpY + crBobY * 0.72, 0.0);
} else if (crZone < 5.5) {
  vec3 crPiv = aPartInfo.yzw;
  mat3 crArmM = crZone < 4.5 ? crArmLM : crArmRM;
  vec3 crPArm = crArmM * (transformed - crPiv) + crPiv;
  transformed = crTorsoM * (crPArm - vec3(0.0, 0.92, 0.0)) + vec3(0.0, 0.92 + crJumpY + crBobY * 0.72, 0.0);
}`
    );
}

function createCrowdRimMaterial(options: {
  color: number;
  roughness: number;
  metalness: number;
  rimPower: number;
  rimGain: number;
  sssStrength?: number;
  fabricMicroSheen?: boolean;
  bumpMap?: THREE.Texture;
  bumpScale?: number;
  cacheTag: string;
}): THREE.MeshStandardMaterial {
  const {
    color,
    roughness,
    metalness,
    rimPower,
    rimGain,
    sssStrength = 0,
    fabricMicroSheen = false,
    bumpMap,
    bumpScale = 0.008,
    cacheTag,
  } = options;

  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    ...(bumpMap ? { bumpMap, bumpScale } : {}),
    emissive: 0x000000,
    emissiveIntensity: 0,
  });

  mat.customProgramCacheKey = () => `crowd-gpu-rim-${cacheTag}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCrowdRimColor = SHARED_CROWD_RIM_UNIFORMS.uCrowdRimColor;
    shader.uniforms.uCrowdRimStrength = SHARED_CROWD_RIM_UNIFORMS.uCrowdRimStrength;

    injectCrowdVertexAnimation(shader);

    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
vCrowdViewPos = -mvPosition.xyz;
vec4 crowdWp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  crowdWp = instanceMatrix * crowdWp;
#endif
vCrowdWorldPos = (modelMatrix * crowdWp).xyz;`
    );

    const fabricSnippet = fabricMicroSheen
      ? `float clothRipple = fract(sin(dot(floor(vCrowdWorldPos.xz * 48.0), vec2(12.9898, 78.233))) * 43758.5453);
float sheenMod = mix(0.88, 1.16, clothRipple);`
      : `float sheenMod = 1.0;`;

    const sssSnippet =
      sssStrength > 0
        ? `float sssWrap = pow(clamp(0.45 + 0.55 * normalize(vNormal).z, 0.0, 1.0), 1.6);
vec3 sssTint = mix(uCrowdRimColor, vec3(1.0, 0.36, 0.18), 0.45);
gl_FragColor.rgb += sssTint * (sssWrap * uCrowdRimStrength * ${sssStrength.toFixed(2)});`
        : '';

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uCrowdRimColor;
uniform float uCrowdRimStrength;
varying vec3 vCrowdViewPos;
varying vec3 vCrowdWorldPos;`
      )
      .replace(
        '#include <dithering_fragment>',
        `float crowdNdv = clamp(abs(dot(normalize(vNormal), normalize(vCrowdViewPos))), 0.0, 1.0);
float crowdFresnel = pow(1.0 - crowdNdv, ${rimPower.toFixed(2)});
${fabricSnippet}
gl_FragColor.rgb += uCrowdRimColor * (crowdFresnel * uCrowdRimStrength * ${rimGain.toFixed(2)} * sheenMod);
${sssSnippet}
#include <dithering_fragment>`
      );
  };

  return mat;
}

export const SHARED_CROWD_CLOTH_MAT = createCrowdRimMaterial({
  color: 0xffffff,
  roughness: 0.82,
  metalness: 0.05,
  rimPower: 2.0,
  rimGain: 1.14,
  fabricMicroSheen: true,
  bumpMap: _crowdFabricBump,
  bumpScale: 0.01,
  cacheTag: 'cloth',
});

export const SHARED_CROWD_PANTS_MAT = createCrowdRimMaterial({
  color: 0xffffff,
  roughness: 0.88,
  metalness: 0.03,
  rimPower: 2.3,
  rimGain: 0.82,
  fabricMicroSheen: true,
  bumpMap: _crowdFabricBump,
  bumpScale: 0.012,
  cacheTag: 'pants',
});

export const SHARED_CROWD_SKIN_MAT = createCrowdRimMaterial({
  color: 0xffffff,
  roughness: 0.48,
  metalness: 0.02,
  rimPower: 1.95,
  rimGain: 0.96,
  sssStrength: 0.34,
  cacheTag: 'skin',
});

export const SHARED_CROWD_HAIR_MAT = createCrowdRimMaterial({
  color: 0xffffff,
  roughness: 0.58,
  metalness: 0.1,
  rimPower: 1.85,
  rimGain: 1.18,
  cacheTag: 'hair',
});

export const SHARED_CROWD_SHOE_MAT = createCrowdRimMaterial({
  color: 0xffffff,
  roughness: 0.4,
  metalness: 0.16,
  rimPower: 2.2,
  rimGain: 0.8,
  cacheTag: 'shoe',
});

export const SHARED_CROWD_GLASSES_MAT = new THREE.MeshStandardMaterial({
  color: 0x080c14,
  roughness: 0.1,
  metalness: 0.84,
  envMapIntensity: 1.5,
});
SHARED_CROWD_GLASSES_MAT.customProgramCacheKey = () => 'crowd-gpu-glasses';
SHARED_CROWD_GLASSES_MAT.onBeforeCompile = (shader) => {
  injectCrowdVertexAnimation(shader);
};

export const SHARED_CROWD_WRISTBAND_MAT = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  emissive: 0xffffff,
  emissiveIntensity: 0.32,
  roughness: 0.24,
  metalness: 0.12,
  toneMapped: false,
});
SHARED_CROWD_WRISTBAND_MAT.customProgramCacheKey = () => 'crowd-gpu-wristband';
SHARED_CROWD_WRISTBAND_MAT.onBeforeCompile = (shader) => {
  injectCrowdVertexAnimation(shader);
};

export const SHARED_CROWD_SHADOW_MAT = new THREE.MeshBasicMaterial({
  color: 0xffffff,
  map: _crowdShadowMap,
  transparent: true,
  opacity: 0.78,
  depthWrite: false,
});
SHARED_CROWD_SHADOW_MAT.customProgramCacheKey = () => 'crowd-gpu-shadow';
SHARED_CROWD_SHADOW_MAT.onBeforeCompile = (shader) => {
  shader.uniforms.uCrowdTime = SHARED_CROWD_ANIM_UNIFORMS.uCrowdTime;
  shader.uniforms.uCrowdBpmScale = SHARED_CROWD_ANIM_UNIFORMS.uCrowdBpmScale;
  shader.uniforms.uCrowdEnergy = SHARED_CROWD_ANIM_UNIFORMS.uCrowdEnergy;
  shader.uniforms.uCrowdDropBoost = SHARED_CROWD_ANIM_UNIFORMS.uCrowdDropBoost;
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
${CROWD_VERTEX_COMMON_GLSL}`
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
${CROWD_VERTEX_SETUP_GLSL}
transformed.xz *= (1.0 - clamp(crJumpY * 1.5, 0.0, 0.34));`
    );
};

export const SHARED_CROWD_PHONE_MAT = new THREE.MeshStandardMaterial({
  color: 0x0b1220,
  emissive: 0x000000,
  emissiveIntensity: 0,
  roughness: 0.16,
  metalness: 0.18,
});
SHARED_CROWD_PHONE_MAT.customProgramCacheKey = () => 'crowd-gpu-phone';
SHARED_CROWD_PHONE_MAT.onBeforeCompile = (shader) => {
  injectCrowdVertexAnimation(shader);
};

// Security Pit Personnel Materials (Dark tactical uniform + Hi-Vis safety vest + reflective striping)
export const SHARED_GUARD_UNIFORM_MAT = new THREE.MeshStandardMaterial({
  color: 0x131822,
  roughness: 0.78,
  metalness: 0.08,
  bumpMap: _crowdFabricBump,
  bumpScale: 0.01,
});

export const SHARED_GUARD_VEST_MAT = new THREE.MeshStandardMaterial({
  color: 0x76c900,
  emissive: 0x2a4a00,
  emissiveIntensity: 0.18,
  roughness: 0.74,
  metalness: 0.04,
  bumpMap: _crowdFabricBump,
  bumpScale: 0.008,
});

export const SHARED_GUARD_REFLECTIVE_MAT = new THREE.MeshStandardMaterial({
  color: 0xdbeafe,
  emissive: 0x475569,
  emissiveIntensity: 0.18,
  roughness: 0.2,
  metalness: 0.85,
  envMapIntensity: 1.5,
});

export const SHARED_GUARD_SKIN_MAT = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.5,
  metalness: 0.02,
});

export const SHARED_GUARD_HAIR_MAT = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.62,
  metalness: 0.08,
});

const _rimCol = new THREE.Color();
const _flameRimCol = new THREE.Color(0xff6b1a);
const _phoneActiveCol = new THREE.Color(0x9be7ff);

export function updateSharedCrowdRimLight(
  consoleState: ConsoleState,
  primaryColor: THREE.Color,
  secondaryColor: THREE.Color,
  wallNow: number,
  audioBass = 0,
  audioBeatPulse = 0
) {
  const bpm = Math.max(60, Math.min(200, consoleState.bpm || 128));
  SHARED_CROWD_ANIM_UNIFORMS.uCrowdTime.value = wallNow;
  SHARED_CROWD_ANIM_UNIFORMS.uCrowdBpmScale.value = bpm / 128;

  const activeOutput =
    consoleState.masterPower &&
    !consoleState.momentaryBlackoutHold &&
    consoleState.masterDimmer > 0.01;

  const beatEnergy = Math.min(1.25, Math.max(0.0, audioBass * 0.72 + audioBeatPulse * 0.65));

  if (!activeOutput) {
    SHARED_CROWD_RIM_UNIFORMS.uCrowdRimStrength.value = 0.0;
    SHARED_CROWD_RIM_UNIFORMS.uCrowdRimColor.value.setHex(0x000000);
    SHARED_CROWD_ANIM_UNIFORMS.uCrowdEnergy.value = 0.18;
    SHARED_CROWD_ANIM_UNIFORMS.uCrowdDropBoost.value = 0.0;
    SHARED_CROWD_PHONE_MAT.emissive.setHex(0x000000);
    SHARED_CROWD_PHONE_MAT.emissiveIntensity = 0;
    SHARED_CROWD_WRISTBAND_MAT.emissiveIntensity = 0.18;
    SHARED_GUARD_REFLECTIVE_MAT.emissive.setHex(0x94a3b8);
    SHARED_GUARD_REFLECTIVE_MAT.emissiveIntensity = 0.28;
    return;
  }

  const blinderBoost = consoleState.manualBlinderHold ? 1.0 : 0.0;
  const overdriveBoost = consoleState.laserOverdriveHold ? 0.55 : 0.0;
  const flameActive = Boolean(consoleState.flamesBurst || consoleState.flameCannonHold);
  const flameBoost = flameActive ? 0.85 : 0.0;
  const ledActive = consoleState.activeGroups?.ledWall ? 0.36 : 0.0;
  const laserActive =
    consoleState.laserPattern !== 'blackout' &&
    (consoleState.activeGroups?.allLasers ||
      consoleState.activeGroups?.ivlCurtains ||
      consoleState.activeGroups?.skyLasers ||
      consoleState.activeGroups?.beamBars)
      ? 0.5
      : 0.0;
  const moverActive = consoleState.activeGroups?.movingHeads ? 0.32 : 0.0;

  const strobeGate = consoleState.manualStrobeHold
    ? Math.sin(wallNow * 44) > 0
      ? 1.35
      : 0.06
    : 1.0;

  const dropBoost = Math.min(
    1.15,
    (consoleState.manualBlinderHold ? 0.65 : 0) +
      (consoleState.manualStrobeHold ? 0.55 : 0) +
      (consoleState.laserOverdriveHold ? 0.5 : 0) +
      (flameActive ? 0.45 : 0) +
      (consoleState.cryoBurst ? 0.35 : 0)
  );
  SHARED_CROWD_ANIM_UNIFORMS.uCrowdEnergy.value =
    0.34 + Math.min(0.65, consoleState.masterDimmer * 0.42 + beatEnergy * 0.52);
  SHARED_CROWD_ANIM_UNIFORMS.uCrowdDropBoost.value = dropBoost;

  _rimCol.copy(primaryColor).lerp(secondaryColor, 0.42);
  if (flameActive) {
    _rimCol.lerp(_flameRimCol, 0.68);
  }
  if (consoleState.manualBlinderHold) {
    _rimCol.lerp(secondaryColor, 0.78);
  }
  SHARED_CROWD_RIM_UNIFORMS.uCrowdRimColor.value.copy(_rimCol);
  SHARED_CROWD_RIM_UNIFORMS.uCrowdRimStrength.value =
    (ledActive + laserActive + moverActive + blinderBoost + overdriveBoost + flameBoost) *
    consoleState.masterDimmer *
    strobeGate *
    0.92;

  // Smartphones recording the show emit crisp camera-screen glow
  const phoneDim = Math.min(1.0, Math.max(0.15, consoleState.masterDimmer));
  SHARED_CROWD_PHONE_MAT.emissive.copy(_phoneActiveCol);
  SHARED_CROWD_PHONE_MAT.emissiveIntensity = 1.65 * phoneDim;

  // LED Festival Wristbands pulse along with show color & master dimmer
  SHARED_CROWD_WRISTBAND_MAT.emissive.copy(_rimCol);
  SHARED_CROWD_WRISTBAND_MAT.emissiveIntensity =
    (0.9 + 0.7 * Math.abs(Math.sin(wallNow * 6.2))) * phoneDim;

  // Reflective strips on security pit vests glint under stage lighting
  SHARED_GUARD_REFLECTIVE_MAT.emissive.copy(_rimCol).lerp(_phoneActiveCol, 0.45);
  SHARED_GUARD_REFLECTIVE_MAT.emissiveIntensity = (0.35 + 0.75 * consoleState.masterDimmer) * strobeGate;
}

export function updateSharedHardwareLeds(consoleState: ConsoleState) {
  const activeOutput =
    consoleState.masterPower &&
    !consoleState.momentaryBlackoutHold &&
    consoleState.masterDimmer > 0.01;
  if (activeOutput) {
    SHARED_SPEAKER_LED_MAT.color.setHex(0x22c55e);
    SHARED_SPEAKER_LED_MAT.emissive.setHex(0x10b981);
    SHARED_SPEAKER_LED_MAT.emissiveIntensity = 1.65;
  } else {
    SHARED_SPEAKER_LED_MAT.color.setHex(0x052e16);
    SHARED_SPEAKER_LED_MAT.emissive.setHex(0x000000);
    SHARED_SPEAKER_LED_MAT.emissiveIntensity = 0;
  }
}

/**
 * Photorealistic additive volumetric cone shader for moving heads, blinders & spots.
 * `uvOriginAtZero`: set true when CylinderGeometry is translated +len/2 (vUv.y = 0 at aperture).
 * Default false matches -len/2 CylinderGeometry or ConeGeometry (vUv.y = 1 at aperture).
 */
export function createLightweightBeamConeMaterial(
  sharp = true,
  opts?: { uvOriginAtZero?: boolean }
): THREE.ShaderMaterial {
  const uvFromZero = opts?.uvOriginAtZero ? 'vUv.y' : '(1.0 - vUv.y)';
  const axialExtinction = sharp ? '2.25' : '3.15';
  const farPower = sharp ? '1.35' : '1.7';
  const radialPow = sharp ? '2.75' : '1.95';
  const coreBoost = sharp ? '0.46' : '0.28';

  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0x00f0ff) },
      uIntensity: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPosition.xyz;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec2 vUv;
      void main() {
        if (uIntensity <= 0.004) discard;
        float d = clamp(${uvFromZero}, 0.0, 1.0);
        float ndv = clamp(abs(dot(normalize(vNormal), normalize(vViewPos))), 0.0, 1.0);
        float edgeFade = pow(ndv, ${radialPow});
        float coreAxis = pow(ndv, 5.5);

        // Smooth lens aperture ignition + Beer-Lambert atmospheric haze attenuation to zero before far rim
        float lensBloom = smoothstep(0.0, 0.032, d);
        float farAtten = pow(1.0 - smoothstep(0.28, 0.96, d), ${farPower});
        float beerExt = exp(-d * ${axialExtinction});
        float lenFade = lensBloom * farAtten * beerExt;

        // Subtle atmospheric haze shimmer without pixelated facets
        float hazeGrain = 0.92 + 0.08 * sin(d * 18.0 + vUv.x * 12.566);
        float hotAperture = exp(-d * 6.5) * 0.55;

        vec3 beamCol = mix(uColor, vec3(1.0), clamp(coreAxis * ${coreBoost} + hotAperture * edgeFade, 0.0, 0.72));
        float alpha = (edgeFade * 0.85 + coreAxis * 0.25) * lenFade * hazeGrain * uIntensity * 1.35;
        gl_FragColor = vec4(beamCol * (1.05 + hotAperture * 0.65), clamp(alpha, 0.0, 0.86));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * Instanced lightweight laser beam shader supporting per-beam color & intensity via InstancedBufferAttribute.
 * Eliminates 10-26 separate ShaderMaterial draw calls per laser unit -> 1 draw call per laser unit.
 */
export function createInstancedLaserBeamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uHaze: { value: 0.42 },
      uOverdrive: { value: 0.0 },
    },
    vertexShader: `
      attribute vec3 aBeamColor;
      attribute float aBeamIntensity;
      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      varying vec3 vBeamColor;
      varying float vBeamIntensity;

      void main() {
        vUv = uv;
        vBeamColor = aBeamColor;
        vBeamIntensity = aBeamIntensity;
        vec4 worldPos = instanceMatrix * vec4(position, 1.0);
        vec4 mvPos = modelViewMatrix * worldPos;
        mat3 instMat3 = mat3(instanceMatrix);
        vNormalDir = normalize(normalMatrix * (instMat3 * normal));
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uHaze;
      uniform float uOverdrive;
      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      varying vec3 vBeamColor;
      varying float vBeamIntensity;

      void main() {
        if (vBeamIntensity <= 0.005) discard;
        float ndv = clamp(abs(dot(normalize(vNormalDir), normalize(vViewDir))), 0.0, 1.0);
        float coreEdge = pow(ndv, 3.2);
        float hazeScatter = ndv * ndv * (0.28 + uHaze * 1.15);
        float distFade = smoothstep(0.0, 0.025, vUv.y) * (1.0 - smoothstep(0.68, 0.99, vUv.y) * 0.56);
        vec3 hotCore = mix(vBeamColor, vec3(1.0), coreEdge * (0.44 + uOverdrive * 0.46));
        float alpha = (coreEdge * 0.95 + hazeScatter * 0.46) * distFade * vBeamIntensity;
        gl_FragColor = vec4(hotCore * alpha, clamp(alpha, 0.0, 1.0));
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

/**
 * Non-instanced lightweight laser beam shader (used for single sky laser core/halo).
 */
export function createSingleLaserBeamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0x00ff44) },
      uIntensity: { value: 1.0 },
      uHaze: { value: 0.42 },
      uOverdrive: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalDir = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uHaze;
      uniform float uOverdrive;
      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      void main() {
        float ndv = clamp(abs(dot(normalize(vNormalDir), normalize(vViewDir))), 0.0, 1.0);
        float coreEdge = pow(ndv, 3.2);
        float hazeScatter = ndv * ndv * (0.28 + uHaze * 1.15);
        float distFade = smoothstep(0.0, 0.025, vUv.y) * (1.0 - smoothstep(0.68, 0.99, vUv.y) * 0.56);
        vec3 hotCore = mix(uColor, vec3(1.0), coreEdge * (0.44 + uOverdrive * 0.46));
        float alpha = (coreEdge * 0.95 + hazeScatter * 0.46) * distFade * uIntensity;
        gl_FragColor = vec4(hotCore * alpha, clamp(alpha, 0.0, 1.0));
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}
