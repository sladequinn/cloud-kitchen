import * as THREE from 'three';
import { clamp, damp, rng, TAU } from '../core/math';
import { nookSlotsForStage } from '../content';
import type { NookRugId, NookShelfId, NookState } from '../game/state';
import { at, beam, blob, Builder, lathe, plank, softBox, tube } from './geo';
import { BOXES, K, KITCHEN, type Box } from './layout';
import { glowMat, surf, textileTexture } from './materials';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Woven wall tapestry panel hanging softly from its top edge. */
function hanging(w: number, h: number, seed: number, folds = 4, depth = 0.02): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h, 20, 6);
  const p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const d = 0.5 - p.getY(i) / h;
    p.setY(i, p.getY(i) - h / 2);
    p.setZ(i, Math.sin((x / w) * Math.PI * folds + seed) * depth * d);
  }
  g.computeVertexNormals();
  return g;
}

/** Footprints in Kitchen-local space (origin at KITCHEN.x, KITCHEN.y, KITCHEN.z). */
export const NOOK_BOUNDS = {
  x0: 4.22,
  x1: 6.40,
  z0: -2.30,
  z1: 2.26,
  cx: 5.31,
  cz: -0.02,
} as const;

export const onNook = (x: number, z: number) =>
  x >= KITCHEN.x + NOOK_BOUNDS.x0 &&
  x <= KITCHEN.x + NOOK_BOUNDS.x1 &&
  z >= KITCHEN.z + NOOK_BOUNDS.z0 &&
  z <= KITCHEN.z + NOOK_BOUNDS.z1;

const RUG_PALETTES: Record<Exclude<NookRugId, 'none' | 'alpaca'>, string[]> = {
  cochineal: ['#b51932', '#131722', '#f3e6ca', '#c9682e', '#7a0f21', '#233a6b'],
  indigo: ['#233a6b', '#131722', '#f3e6ca', '#3a558c', '#c9682e', '#1a284a'],
  ochre: ['#c9682e', '#96451b', '#f3e6ca', '#131722', '#b51932', '#d99a56'],
  sunweave: ['#131722', '#ffdd1a', '#b026ff', '#233a6b', '#f3e6ca', '#6b11a8'],
};

const PEDESTALS: { x: number; y: number; z: number; minStage: number; grand?: boolean }[] = [
  { x: 4.66, y: 1.40, z: -2.04, minStage: 1 },
  { x: 5.90, y: 1.40, z: -2.04, minStage: 1 },
  { x: 4.86, y: 1.94, z: -2.04, minStage: 2 },
  { x: 5.74, y: 1.94, z: -2.04, minStage: 2 },
  { x: 4.54, y: 0.94, z: -1.78, minStage: 3, grand: true },
];

type CutawayFn = (m: THREE.MeshStandardMaterial, all?: boolean, lift?: number) => void;

/**
 * Expandable Cook's Nook: transforms the open daybed corner east of the kitchen
 * through 4 open-air adobe cottage stages with swappable rugs, shelves, and 3D trophies.
 */
export class CooksNook {
  readonly root = new THREE.Group();
  private stage1 = new THREE.Group();
  private stage2 = new THREE.Group();
  private stage3 = new THREE.Group();
  private stage0Marker = new THREE.Group();

  private rugRoot = new THREE.Group();
  private rugs = new Map<NookRugId, THREE.Group>();

  private shelfRoot = new THREE.Group();
  private shelves = new Map<NookShelfId, THREE.Group>();

  private trophyRoot = new THREE.Group();
  private trophySlots: THREE.Group[] = [];
  private currentTrophyIds: (string | null)[] = [null, null, null, null, null];
  private animatedTrophies: { kind: string; group: THREE.Group }[] = [];

  private lanternHang = new THREE.Group();
  private lanternLight = new THREE.PointLight(0xffb45c, 0, 7.5, 1.5);
  private lanternGlowMat = glowMat(0xffbe64, 0.25);
  private sconceGlowMat = glowMat(0xffc978, 0.2);
  private rareGoldMat: THREE.MeshStandardMaterial;
  private rarePurpleMat: THREE.MeshStandardMaterial;
  private hangingBaskets: THREE.Group[] = [];

  private northWallBox: Box = { x: 9999, z: 9999, hw: 0.1, hd: 0.1 };
  private eastWallBox: Box = { x: 9999, z: 9999, hw: 0.1, hd: 0.1 };
  private credenzaBox: Box = { x: 9999, z: 9999, hw: 0.1, hd: 0.1 };

  private popScale = 1;
  private appliedStage = -1;
  private appliedRug: NookRugId | '' = '';
  private appliedShelf: NookShelfId | '' = '';

  // Shared sculpted materials for trophies & furnishings
  private woodMat: THREE.MeshStandardMaterial;
  private clayMat: THREE.MeshStandardMaterial;
  private stoneMat: THREE.MeshStandardMaterial;
  private plainMat: THREE.MeshStandardMaterial;
  private weaveMat: THREE.MeshStandardMaterial;
  private metalMat: THREE.MeshStandardMaterial;
  private glassMat: THREE.MeshStandardMaterial;

  constructor(cutaway: CutawayFn) {
    const r = rng(412);

    this.woodMat = surf({ kind: 'wood', color: 0xffffff, vertexColors: true, bump: 1.35, roughness: 0.84 });
    this.clayMat = surf({ kind: 'clay', color: 0xffffff, vertexColors: true, scale: 1.05, bump: 1.55, roughness: 0.92 });
    this.stoneMat = surf({ kind: 'stone', color: 0xffffff, vertexColors: true, moss: 0.12, scale: 0.48, bump: 1.25 });
    this.plainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
    this.weaveMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, side: THREE.DoubleSide });
    this.metalMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.72 });
    this.glassMat = new THREE.MeshStandardMaterial({
      color: 0xdcebf4,
      transparent: true,
      opacity: 0.36,
      roughness: 0.14,
      metalness: 0.12,
    });

    // Rare-item exclusive fluorescent electric gold & acid purple materials
    this.rareGoldMat = new THREE.MeshStandardMaterial({
      color: 0xffdd1a,
      emissive: 0xd9a800,
      emissiveIntensity: 0.42,
      roughness: 0.24,
      metalness: 0.78,
    });
    this.rarePurpleMat = new THREE.MeshStandardMaterial({
      color: 0xb026ff,
      emissive: 0x8e12e0,
      emissiveIntensity: 0.65,
      roughness: 0.28,
      metalness: 0.22,
    });

    // Apply kitchen cutaway to upper architectural materials so walking inside never occludes the cook.
    const roofClay = surf({ kind: 'clay', color: 0xffffff, vertexColors: true, scale: 1.1, bump: 1.4, roughness: 0.88 });
    const roofWood = surf({ kind: 'wood', color: 0xffffff, vertexColors: true, bump: 1.3, roughness: 0.84 });
    const skylightMat = new THREE.MeshStandardMaterial({
      color: 0x26447a,
      emissive: 0x3b66b8,
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.78,
      roughness: 0.22,
      metalness: 0.15,
    });
    cutaway(roofClay, true);
    cutaway(roofWood, true);
    cutaway(skylightMat, true);
    cutaway(this.lanternGlowMat, false, 0.35);

    BOXES.push(this.northWallBox, this.eastWallBox, this.credenzaBox);

    this.buildStage0Marker();
    this.buildStage1(r, roofWood);
    this.buildStage2(r, roofClay, roofWood);
    this.buildStage3(r, roofClay, roofWood, skylightMat);
    this.buildRugs();
    this.buildShelves();

    for (const p of PEDESTALS) {
      const slot = new THREE.Group();
      slot.position.set(p.x, p.y, p.z);
      this.trophySlots.push(slot);
      this.trophyRoot.add(slot);
    }

    this.lanternLight.position.set(NOOK_BOUNDS.cx - 0.1, 2.25, -0.35);
    this.stage2.add(this.lanternLight);

    this.root.add(this.stage0Marker, this.stage1, this.stage2, this.stage3, this.rugRoot, this.shelfRoot, this.trophyRoot);
  }

  /** Small architect's stool & rolled parchment blueprint beside the daybed before Stage 1 is built. */
  private buildStage0Marker() {
    const b = new Builder();
    const x = 4.56;
    const z = -1.78;
    // Small stone plinth & cedar stool holding a rolled terracotta-ink blueprint scroll.
    b.add(this.woodMat, at(new THREE.CylinderGeometry(0.22, 0.2, 0.06, 12), x, 0.42, z), 0x8d6240);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.3;
      b.add(this.woodMat, beam(V(x + Math.cos(a) * 0.19, 0, z + Math.sin(a) * 0.19), V(x + Math.cos(a) * 0.11, 0.4, z + Math.sin(a) * 0.11), 0.028, 0.024, { sides: 6 }), 0x6f4a2d);
    }
    // Rolled paper blueprint bound with cochineal cord.
    b.add(this.plainMat, at(new THREE.CylinderGeometry(0.042, 0.042, 0.32, 10), x, 0.49, z, 0.12, 0.45, Math.PI / 2), 0xf3e6ca);
    b.add(this.weaveMat, at(new THREE.TorusGeometry(0.044, 0.01, 6, 12), x, 0.49, z, 0, 0.45, 0), 0xb51932);
    // Small carved stone mallet beside the scroll.
    b.add(this.woodMat, beam(V(x + 0.08, 0.46, z + 0.08), V(x - 0.05, 0.46, z + 0.14), 0.014, 0.012, { sides: 5 }), 0x6c4324);
    b.add(this.stoneMat, at(softBox(0.09, 0.055, 0.055, 0.12), x + 0.09, 0.47, z + 0.07, 0.4), 0x454e63);
    b.build(this.stage0Marker);
  }

  /** Stage 1: Sun-Dried Adobe Alcove — flagstone pad, curved plaster back wall, corner cedar posts, reed pergola, first shelf. */
  private buildStage1(r: () => number, roofWood: THREE.MeshStandardMaterial) {
    const b = new Builder();
    const { x0, x1, z0, z1, cx, cz } = NOOK_BOUNDS;
    const w = x1 - x0;
    const d = z1 - z0;

    // 1. Dressed flagstone & terracotta tile patio pad (top at y = 0.044, zero Z-fighting with ground).
    b.add(this.stoneMat, at(softBox(w + 0.18, 0.10, d + 0.16, 0.06, 2, 0.05, 7), cx, -0.008, cz), 0x6c6b6d, 0.12);
    // Terracotta-ochre inset paver grid.
    const cols = 4;
    const rows = 8;
    const tw = (w - 0.16) / cols;
    const td = (d - 0.16) / rows;
    for (let ix = 0; ix < cols; ix++) {
      for (let iz = 0; iz < rows; iz++) {
        const px = x0 + 0.08 + (ix + 0.5) * tw;
        const pz = z0 + 0.08 + (iz + 0.5) * td;
        const shade = (ix + iz) % 2 === 0 ? 0xb8764c : 0xa1643f;
        b.add(this.clayMat, at(softBox(tw - 0.035, 0.036, td - 0.035, 0.08, 1, 0.04, ix * 11 + iz), px, 0.026, pz), shade, 0.12);
      }
    }

    // 2. Sculpted sun-dried adobe north back wall (z = -2.26, height 1.72m) with terracotta coping & inset alcove.
    const backZ = z0 + 0.06;
    b.add(this.clayMat, at(softBox(w + 0.06, 1.66, 0.24, 0.08, 4, 0.07, 15), cx, 0.85, backZ), 0xd8a87e, 0.14);
    // Warm ochre base plinth along the bottom of the adobe wall.
    b.add(this.stoneMat, at(softBox(w + 0.12, 0.34, 0.30, 0.08, 2, 0.08, 19), cx, 0.18, backZ), 0x5c606d, 0.15);
    // Painted cochineal & glacial indigo risograph dado stripe along the wall face.
    b.add(this.plainMat, at(softBox(w - 0.16, 0.09, 0.03, 0.02), cx, 0.40, backZ + 0.12), 0xb51932);
    b.add(this.plainMat, at(softBox(w - 0.16, 0.05, 0.03, 0.02), cx, 0.50, backZ + 0.12), 0x233a6b);
    // Terracotta coping ledge atop Stage 1 wall.
    b.add(this.clayMat, at(softBox(w + 0.14, 0.09, 0.32, 0.1, 2, 0.05, 22), cx, 1.70, backZ), 0xc46334, 0.12);

    // 3. Four hewn cedar pergola posts with stone bases & cochineal bands.
    const postPts: [number, number][] = [
      [x0 + 0.12, z0 + 0.14],
      [x1 - 0.08, z0 + 0.14],
      [x0 + 0.12, z1 - 0.16],
      [x1 - 0.08, z1 - 0.16],
    ];
    postPts.forEach(([px, pz], i) => {
      b.add(this.woodMat, beam(V(px, 0.02, pz), V(px, 2.48, pz), 0.088, 0.072, { sides: 8, bow: 0.02, seed: 30 + i }), 0x6f492c, 0.25);
      b.add(this.stoneMat, at(blob(0.16, 1, 0.14, 1.5, i + 7), px, 0.07, pz, 0, 0, 0, [1, 0.55, 1]), 0x6e6a64);
      b.add(this.plainMat, at(new THREE.CylinderGeometry(0.086, 0.086, 0.11, 8), px, 1.56, pz), i % 2 === 0 ? 0xb51932 : 0x233a6b);
    });

    // 4. Open-air cedar pergola header beams & reed sun-shade slats (cutaway-enabled!).
    b.add(roofWood, beam(V(x0, 2.46, z0 + 0.14), V(x1 + 0.08, 2.46, z0 + 0.14), 0.072, 0.068, { sides: 7 }), 0x734d2f, 0.2);
    b.add(roofWood, beam(V(x0, 2.46, z1 - 0.16), V(x1 + 0.08, 2.46, z1 - 0.16), 0.072, 0.068, { sides: 7 }), 0x734d2f, 0.2);
    b.add(roofWood, beam(V(x0 + 0.12, 2.52, z0), V(x0 + 0.12, 2.52, z1), 0.064, 0.062, { sides: 7 }), 0x7c5434, 0.2);
    b.add(roofWood, beam(V(x1 - 0.08, 2.52, z0), V(x1 - 0.08, 2.52, z1), 0.064, 0.062, { sides: 7 }), 0x7c5434, 0.2);
    // Dappled reed shade purlins overhead.
    for (let i = 0; i < 11; i++) {
      const rz = z0 + 0.34 + (i / 10) * (d - 0.68);
      b.add(roofWood, beam(V(x0 + 0.04, 2.58, rz), V(x1 - 0.02, 2.58, rz + (r() - 0.5) * 0.04), 0.024, 0.022, { sides: 5, seed: i + 50 }), i % 2 ? 0xc29e62 : 0xa8844c, 0.15);
    }

    // 5. Primary cedar wall shelf mounted cleanly above the daybed (holds shelf props + Trophy Slots 0 & 1).
    b.add(this.woodMat, at(plank(1.86, 0.055, 0.28, 41), cx, 1.37, backZ + 0.22), 0x8c5e38, 0.12);
    for (const bx of [cx - 0.68, cx, cx + 0.68]) {
      b.add(this.woodMat, beam(V(bx, 1.18, backZ + 0.12), V(bx, 1.35, backZ + 0.30), 0.028, 0.024, { sides: 6 }), 0x6a4326);
    }
    // Small carved obsidian trophy pads for Slots 0 & 1 so empty pedestals invite filling.
    for (const p of PEDESTALS.slice(0, 2)) {
      b.add(this.stoneMat, at(new THREE.CylinderGeometry(0.115, 0.13, 0.026, 12), p.x, p.y - 0.012, p.z), 0x242c3e);
    }

    b.build(this.stage1);
  }

  /** Stage 2: Open-Air Adobe Cottage — taller north wall, arched east breeze window wall, pitched terracotta tile roof, hanging gourd lantern, upper brackets & daybed bolsters. */
  private buildStage2(r: () => number, roofClay: THREE.MeshStandardMaterial, roofWood: THREE.MeshStandardMaterial) {
    const b = new Builder();
    const { x0, x1, z0, z1, cx } = NOOK_BOUNDS;
    const w = x1 - x0;
    const backZ = z0 + 0.06;
    const eastX = x1 - 0.06;

    // 1. Upper adobe extension on north back wall (raises wall from 1.70 to 2.55) with carved timber lintel.
    b.add(this.clayMat, at(softBox(w + 0.04, 0.90, 0.23, 0.07, 3, 0.06, 61), cx, 2.12, backZ), 0xdab088, 0.14);
    b.add(this.woodMat, at(plank(w + 0.20, 0.10, 0.30, 62), cx, 2.56, backZ), 0x5c3921, 0.15);

    // 2. Sculpted open-air East Adobe Wall with an arched breeze window facing the Starlight Courtyard!
    // Spans z = -2.26 .. +0.74 (leaving +0.74 .. +2.26 wide open by the wardrobe).
    // Lower knee wall under the window:
    b.add(this.clayMat, at(softBox(0.24, 1.10, 2.98, 0.08, 3, 0.06, 64), eastX, 0.56, -0.76), 0xd8a87e, 0.14);
    b.add(this.stoneMat, at(softBox(0.30, 0.32, 3.04, 0.08, 2, 0.07, 65), eastX, 0.17, -0.76), 0x5c606d, 0.14);
    // North & south piers flanking the breeze window (window opening z = -1.52 .. -0.02):
    b.add(this.clayMat, at(softBox(0.24, 1.48, 0.72, 0.07, 2, 0.05, 66), eastX, 1.82, -1.90), 0xdab088, 0.14);
    b.add(this.clayMat, at(softBox(0.24, 1.48, 0.74, 0.07, 2, 0.05, 67), eastX, 1.82, 0.36), 0xdab088, 0.14);
    // Header & sculpted arch above the window opening:
    b.add(this.clayMat, at(softBox(0.24, 0.44, 1.56, 0.07, 2, 0.05, 68), eastX, 2.34, -0.77), 0xd8a87e, 0.14);
    b.add(this.woodMat, at(plank(0.32, 0.07, 1.62, 69), eastX, 1.12, -0.77), 0x7a4e2c);
    b.add(this.woodMat, at(plank(0.30, 0.08, 1.68, 70), eastX, 2.13, -0.77), 0x5c3921);

    // 3. Terracotta cantuta flower box sitting on the arched breeze window sill!
    b.add(this.clayMat, at(softBox(0.22, 0.16, 1.06, 0.1, 2, 0.04, 71), eastX + 0.05, 1.22, -0.77), 0xc45e30, 0.12);
    for (let i = 0; i < 9; i++) {
      const fz = -1.18 + (i / 8) * 0.82;
      b.add(this.weaveMat, at(blob(0.085, 1, 0.22, 2, 72 + i), eastX + 0.05 + (r() - 0.5) * 0.05, 1.35 + (i % 2) * 0.04, fz), i % 2 ? 0x3b6341 : 0x4e794c);
      if (i % 2 === 0) {
        b.add(this.weaveMat, at(lathe([[0.006, 0], [0.022, -0.032], [0.034, -0.08], [0.024, -0.085], [0.005, -0.02]], 7), eastX + 0.13, 1.40, fz, 0, 0.15, -0.35), i % 4 === 0 ? 0xb51932 : 0xc9682e);
      }
    }

    // 4. Pitched open-air cottage roof (sloping gracefully from kitchen eaves y = 3.16 down to east eaves y = 2.48)
    // Built with cutaway-enabled roofWood & roofClay so the player is NEVER blocked when standing inside!
    const roofMinX = x0 - 0.12;
    const roofMaxX = x1 + 0.34;
    const roofMinZ = z0 - 0.22;
    const roofMaxZ = z1 + 0.24;
    const yWest = 3.16;
    const yEast = 2.48;
    // Cedar rafters sloping west -> east
    for (let i = 0; i < 7; i++) {
      const rz = roofMinZ + 0.18 + (i / 6) * (roofMaxZ - roofMinZ - 0.36);
      b.add(roofWood, beam(V(roofMinX, yWest - 0.06, rz), V(roofMaxX, yEast - 0.06, rz), 0.046, 0.042, { sides: 6, seed: 80 + i }), 0x6f492c, 0.18);
    }
    // Roof deck timber sheathing
    const slopeDx = roofMaxX - roofMinX;
    const slopeDy = yWest - yEast;
    const slopeLen = Math.hypot(slopeDx, slopeDy);
    const slopeAng = -Math.atan2(slopeDy, slopeDx);
    const rMidX = (roofMinX + roofMaxX) / 2;
    const rMidY = (yWest + yEast) / 2;
    const rMidZ = (roofMinZ + roofMaxZ) / 2;
    b.add(roofWood, at(softBox(slopeLen, 0.06, roofMaxZ - roofMinZ, 0.04), rMidX, rMidY, rMidZ, 0, 0, slopeAng), 0x5c3c24);

    // Hand-laid curved terracotta barrel roof tiles (distinctive Andean adobe cottage silhouette!).
    const tileRows = 12;
    const tileCols = 5;
    for (let iz = 0; iz < tileRows; iz++) {
      const tz = roofMinZ + 0.22 + (iz / (tileRows - 1)) * (roofMaxZ - roofMinZ - 0.44);
      for (let ix = 0; ix < tileCols; ix++) {
        const u = (ix + 0.5) / tileCols;
        const tx = roofMinX + u * slopeDx;
        const ty = yWest - u * slopeDy + 0.085;
        const col = (ix + iz) % 3 === 0 ? 0xb54b27 : (ix + iz) % 3 === 1 ? 0xc9682e : 0x9b3e22;
        const barrel = new THREE.CylinderGeometry(0.11, 0.125, slopeLen / tileCols + 0.08, 8, 1, false, 0, Math.PI);
        barrel.rotateZ(Math.PI / 2 + slopeAng);
        b.add(roofClay, at(barrel, tx, ty, tz), col, 0.14);
      }
    }

    // 5. Upper twin wall trophy brackets (Slots 2 & 3) + obsidian plinth pads.
    for (const p of PEDESTALS.slice(2, 4)) {
      b.add(this.woodMat, at(plank(0.56, 0.048, 0.24, 75), p.x, p.y - 0.032, p.z), 0x845733);
      b.add(this.woodMat, beam(V(p.x, p.y - 0.18, backZ + 0.12), V(p.x, p.y - 0.04, p.z + 0.06), 0.024, 0.02, { sides: 5 }), 0x623d22);
      b.add(this.stoneMat, at(new THREE.CylinderGeometry(0.105, 0.12, 0.024, 12), p.x, p.y - 0.008, p.z), 0x242c3e);
    }

    // 6. Plush woven side bolsters on the daybed so the nook looks noticeably cozier!
    const bolsterMat = surf({ kind: 'cloth', color: 0xffffff, map: textileTexture(94, 0.35, RUG_PALETTES.cochineal), bump: 0.9, scale: 1.4 });
    b.add(bolsterMat, at(new THREE.CylinderGeometry(0.115, 0.115, 0.54, 12), K.bed.x + 0.34, 0.69, K.bed.z - 0.18, Math.PI / 2, 0, 0));
    b.add(bolsterMat, at(new THREE.CylinderGeometry(0.105, 0.105, 0.46, 12), K.bed.x - 0.32, 0.68, K.bed.z - 0.35, Math.PI / 2, 0.15, 0));

    b.build(this.stage2);

    // 7. Hanging woven-gourd cottage lantern swaying gently under the ceiling rafters.
    const lb = new Builder();
    lb.add(this.plainMat, beam(V(0, 0, 0), V(0, -0.44, 0), 0.01, 0.01, { sides: 4 }), 0xd9c59d);
    lb.add(this.clayMat, at(lathe([[0.02, 0], [0.16, 0.04], [0.19, 0.11], [0.06, 0.17], [0.02, 0.17]], 14), 0, -0.58, 0), 0x9b4522);
    lb.add(this.lanternGlowMat, at(new THREE.SphereGeometry(0.105, 12, 10), 0, -0.56, 0, 0, 0, 0, [1, 1.15, 1]));
    lb.add(this.metalMat, at(new THREE.TorusGeometry(0.15, 0.014, 6, 16), 0, -0.55, 0, Math.PI / 2, 0, 0), 0x2a2f3d);
    lb.build(this.lanternHang);
    this.lanternHang.position.set(cx - 0.08, 2.74, -0.35);
    this.stage2.add(this.lanternHang);
  }

  /** Stage 3: Cloud-Terrace Sanctuary — carved chakana gable crest, Torito roof guardians, glacial-indigo skylight tiles, twin wall sconces, sanctuary trophy credenza (Slot 4) & swaying herb baskets. */
  private buildStage3(
    _r: () => number,
    roofClay: THREE.MeshStandardMaterial,
    roofWood: THREE.MeshStandardMaterial,
    skylightMat: THREE.MeshStandardMaterial,
  ) {
    const b = new Builder();
    const { x0, x1, z0, z1, cx } = NOOK_BOUNDS;
    const backZ = z0 + 0.06;

    // 1. Carved cedar Sanctuary Trophy Credenza in the northwest alcove (x = 4.54, z = -1.78, holds Grand Slot 4!).
    const grand = PEDESTALS[4]!;
    b.add(this.woodMat, at(softBox(0.60, 0.82, 0.50, 0.05, 2, 0.03, 91), grand.x, 0.45, grand.z), 0x6c4324, 0.12);
    b.add(this.woodMat, at(softBox(0.68, 0.075, 0.56, 0.05, 2, 0.03, 92), grand.x, 0.89, grand.z), 0x875632, 0.1);
    // Decorative obsidian & cochineal front carving on the credenza door.
    b.add(this.plainMat, at(softBox(0.42, 0.52, 0.03, 0.02), grand.x, 0.47, grand.z + 0.25), 0x181e2c);
    b.add(this.plainMat, at(softBox(0.24, 0.24, 0.035, 0.02), grand.x, 0.47, grand.z + 0.26, 0, 0, Math.PI / 4), 0xb51932);
    b.add(this.metalMat, at(new THREE.SphereGeometry(0.028, 8, 6), grand.x, 0.47, grand.z + 0.285), 0xd8a83c);
    // Grand ceremonial stepped obsidian & brass trophy dais on top of the credenza!
    b.add(this.stoneMat, at(new THREE.CylinderGeometry(0.165, 0.19, 0.036, 16), grand.x, grand.y - 0.014, grand.z), 0x171c29);
    b.add(this.metalMat, at(new THREE.TorusGeometry(0.168, 0.012, 6, 20), grand.x, grand.y - 0.005, grand.z, Math.PI / 2, 0, 0), 0xd6a43e);

    // 2. Hand-loomed Sanctuary Wall Tapestry inset behind the trophy wall + framed cedar border.
    const tapMat = surf({ kind: 'cloth', color: 0xffffff, map: textileTexture(108, 0.32, RUG_PALETTES.indigo), side: THREE.DoubleSide, bump: 0.9, scale: 1.4 });
    b.add(this.woodMat, at(plank(1.36, 0.04, 0.06, 93), cx, 2.34, backZ + 0.14), 0x5c3921);
    b.add(tapMat, at(hanging(1.22, 0.72, 17, 4, 0.018), cx, 2.31, backZ + 0.15));

    // 3. Twin warm adobe wall sconces flanking the trophy wall.
    for (const sx of [x0 + 0.32, x1 - 0.28]) {
      b.add(this.clayMat, at(lathe([[0.02, 0], [0.09, 0.04], [0.105, 0.13], [0.08, 0.17], [0.02, 0.14]], 10), sx, 1.56, backZ + 0.19), 0xc45f30);
      b.add(this.sconceGlowMat, at(new THREE.SphereGeometry(0.052, 10, 8), sx, 1.72, backZ + 0.19));
    }

    // 4. Glacial-indigo starlight skylight panel set cleanly into the cottage roof slope.
    const slopeAng = -Math.atan2(3.16 - 2.48, (x1 + 0.34) - (x0 - 0.12));
    b.add(roofWood, at(softBox(0.96, 0.09, 1.38, 0.04), cx + 0.04, 2.91, -0.35, 0, 0, slopeAng), 0x56361e);
    b.add(skylightMat, at(new THREE.BoxGeometry(0.84, 0.05, 1.24), cx + 0.04, 2.94, -0.35, 0, 0, slopeAng));
    // Electric-gold hairline inlay mullion across the skylight.
    b.add(this.metalMat, at(new THREE.BoxGeometry(0.84, 0.065, 0.03), cx + 0.04, 2.95, -0.35, 0, 0, slopeAng), 0xd8a83e);
    b.add(this.metalMat, at(new THREE.BoxGeometry(0.03, 0.065, 1.24), cx + 0.04, 2.95, -0.35, 0, 0, slopeAng), 0xd8a83e);

    // 5. Carved Andean Chakana stepped-fret wooden gable frieze & Torito de Pucará sanctuary guardian on the front eaves!
    const frontZ = z1 + 0.16;
    b.add(roofWood, at(plank(2.30, 0.14, 0.06, 95), cx + 0.06, 2.52, frontZ), 0x5c3820);
    // Stepped chakana crest medallions along the front fascia board.
    for (let i = 0; i < 5; i++) {
      const mx = x0 + 0.25 + i * 0.48;
      b.add(this.plainMat, at(softBox(0.11, 0.11, 0.03, 0.01), mx, 2.52, frontZ + 0.035), i % 2 === 0 ? 0xb51932 : 0x233a6b);
      b.add(this.plainMat, at(softBox(0.05, 0.05, 0.04, 0.01), mx, 2.52, frontZ + 0.045), 0xf3e6ca);
    }
    // Pair of miniature ceramic Toritos de Pucará guarding the cottage eaves.
    for (const s of [-1, 1]) {
      const tx = cx + 0.04 + s * 0.20;
      const ty = 2.94;
      const tz = frontZ - 0.18;
      b.add(roofClay, at(blob(0.095, 2, 0.06), tx, ty + 0.08, tz, 0, 0, 0, [1.3, 0.88, 0.82]), 0xc4582b);
      b.add(roofClay, at(blob(0.062, 2, 0.05), tx + s * 0.12, ty + 0.14, tz), 0xc4582b);
      for (const q of [-1, 1]) {
        b.add(roofClay, beam(V(tx + s * 0.12, ty + 0.17, tz + q * 0.035), V(tx + s * 0.15, ty + 0.24, tz + q * 0.085), 0.014, 0.005, { sides: 5 }), 0xf3e6ca);
      }
    }

    b.build(this.stage3);

    // 6. Swaying hanging macramé cantuta & muña herb baskets under the open-air south eaves!
    for (const [idx, bx] of [x0 + 0.42, x1 - 0.34].entries()) {
      const basketG = new THREE.Group();
      basketG.position.set(bx, 2.48, z1 - 0.12);
      const hb = new Builder();
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * TAU;
        hb.add(this.plainMat, beam(V(0, 0, 0), V(Math.cos(a) * 0.12, -0.44, Math.sin(a) * 0.12), 0.007, 0.007, { sides: 4 }), 0xe8d6b0);
      }
      hb.add(this.clayMat, at(lathe([[0.02, 0], [0.09, 0.01], [0.14, 0.11], [0.12, 0.15], [0.02, 0.12]], 12), 0, -0.56, 0), idx === 0 ? 0xc45f30 : 0x264272);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU + idx;
        hb.add(this.weaveMat, at(blob(0.065, 1, 0.22, 2, k + idx * 9), Math.cos(a) * 0.09, -0.40 + (k % 2) * 0.03, Math.sin(a) * 0.09), k % 2 ? 0x3b6341 : 0x527d4e);
        if (k % 2 === 0) {
          hb.add(this.weaveMat, at(lathe([[0.005, 0], [0.018, -0.028], [0.028, -0.072], [0.02, -0.075], [0.004, -0.02]], 7), Math.cos(a) * 0.14, -0.42, Math.sin(a) * 0.14, a, 0.2, 0.25), 0xb51932);
        }
      }
      hb.build(basketG);
      this.stage3.add(basketG);
      this.hangingBaskets.push(basketG);
    }
  }

  /** Builds all selectable nook rugs resting cleanly over the patio floor. */
  private buildRugs() {
    const cx = 5.26;
    const cz = 0.24;
    const rw = 1.94;
    const rd = 3.42;

    const wovenIds: Exclude<NookRugId, 'none' | 'alpaca'>[] = ['cochineal', 'indigo', 'ochre', 'sunweave'];
    wovenIds.forEach((id, idx) => {
      const g = new THREE.Group();
      const tex = textileTexture(140 + idx * 19, 0.34, RUG_PALETTES[id]);
      tex.repeat.set(1.2, 2.0);
      const mat = surf({
        kind: 'cloth',
        color: 0xffffff,
        map: tex,
        bump: 1.0,
        scale: 1.5,
        roughness: 0.94,
        ...(id === 'sunweave' ? { emissive: 0x320c54, emissiveIntensity: 0.22 } : {}),
      });
      const b = new Builder();
      // Main woven rug body
      b.add(mat, at(softBox(rw, 0.024, rd, 0.08, 4, 0.015, 200 + idx), cx, 0.014, cz));
      // Subtle woven border selvedge
      const borderCol = id === 'sunweave' ? 0xffdd1a : id === 'indigo' ? 0xf3e6ca : id === 'ochre' ? 0x131722 : 0xc9682e;
      for (const sx of [-1, 1]) {
        b.add(this.weaveMat, at(softBox(0.045, 0.026, rd + 0.01, 0.04), cx + sx * (rw / 2 - 0.015), 0.015, cz), borderCol);
      }
      // Hand-knotted tassels along north and south edges
      const fringeCol = id === 'sunweave' ? 0xb026ff : 0xf3e6ca;
      for (const sz of [-1, 1]) {
        for (let i = 0; i < 13; i++) {
          const fx = cx - rw / 2 + 0.10 + (i / 12) * (rw - 0.20);
          b.add(this.weaveMat, at(softBox(0.028, 0.012, 0.11, 0.1), fx, 0.008, cz + sz * (rd / 2 + 0.055)), i % 3 === 0 ? borderCol : fringeCol);
        }
      }
      b.build(g);
      g.visible = false;
      this.rugs.set(id, g);
      this.rugRoot.add(g);
    });

    // Plush Alpaca Fleece Pelt Rug — sculpted organic tufted wool pelt!
    const alpacaG = new THREE.Group();
    const fleeceMat = surf({ kind: 'cloth', color: 0xf4ead3, roughness: 0.98, bump: 1.5, scale: 1.8 });
    const ab = new Builder();
    ab.add(fleeceMat, at(softBox(rw - 0.08, 0.036, rd - 0.24, 0.28, 5, 0.06, 250), cx, 0.02, cz));
    // Scalloped soft wool tufts around the perimeter for a lush, unmistakable alpaca fleece silhouette.
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      const rx = Math.cos(a) * (rw * 0.44);
      const rz = Math.sin(a) * (rd * 0.44);
      ab.add(fleeceMat, at(blob(0.22, 1, 0.22, 2, 260 + i), cx + rx, 0.022, cz + rz, 0, 0, 0, [1.1, 0.2, 1.1]));
    }
    ab.build(alpacaG);
    alpacaG.visible = false;
    this.rugs.set('alpaca', alpacaG);
    this.rugRoot.add(alpacaG);

    // 'none' empty group
    const noneG = new THREE.Group();
    noneG.visible = false;
    this.rugs.set('none', noneG);
    this.rugRoot.add(noneG);
  }

  /** Builds selectable wall shelf arrangements resting along the Stage 1+ north adobe shelf (leaving trophy pedestal slots clear!). */
  private buildShelves() {
    const sy = 1.40;
    const sz = -2.04;
    const cx = NOOK_BOUNDS.cx;

    // 1. Potter's Earthenware (center amphorae, stacked slip bowls & wooden mortar between Slots 0 and 1).
    {
      const g = new THREE.Group();
      const b = new Builder();
      // Tall terracotta & indigo amphora
      b.add(this.clayMat, at(lathe([[0.02, 0], [0.065, 0], [0.095, 0.09], [0.075, 0.19], [0.042, 0.24], [0.055, 0.28], [0.02, 0.26]], 14), cx - 0.24, sy, sz), 0xc45e30);
      // Stacked glacial-indigo glazed bowls
      for (let k = 0; k < 3; k++) {
        b.add(this.clayMat, at(lathe([[0.02, 0], [0.065, 0.01], [0.088, 0.055], [0.075, 0.06], [0.02, 0.02]], 12), cx + 0.02, sy + k * 0.048, sz), k % 2 ? 0x233a6b : 0xf3e6ca);
      }
      // Squat cochineal slip jug & carved mortar
      b.add(this.clayMat, at(lathe([[0.02, 0], [0.055, 0], [0.075, 0.07], [0.045, 0.14], [0.052, 0.16], [0.02, 0.15]], 12), cx + 0.25, sy, sz), 0xb51932);
      b.add(this.woodMat, at(new THREE.CylinderGeometry(0.052, 0.042, 0.07, 10), cx - 0.09, sy + 0.035, sz + 0.06), 0x7c502e);
      b.build(g);
      g.visible = false;
      this.shelves.set('crocks', g);
      this.shelfRoot.add(g);
    }

    // 2. Highland Apothecary (cobalt & amber herb jars, hanging dried muña sprigs & brass spice tins).
    {
      const g = new THREE.Group();
      const b = new Builder();
      const jars: [number, number, number][] = [
        [-0.28, 0.16, 0x233a6b],
        [-0.14, 0.21, 0xc9682e],
        [0.0, 0.14, 0xb51932],
        [0.14, 0.19, 0x2d5478],
        [0.27, 0.15, 0x181f2e],
      ];
      for (const [dx, h, col] of jars) {
        b.add(this.clayMat, at(new THREE.CylinderGeometry(0.042, 0.046, h, 10), cx + dx, sy + h / 2, sz), col);
        b.add(this.woodMat, at(new THREE.CylinderGeometry(0.028, 0.024, 0.032, 8), cx + dx, sy + h + 0.015, sz), 0xa87a4e);
        // Cream paper apothecary label on the front of each bottle
        b.add(this.plainMat, at(softBox(0.052, 0.055, 0.012, 0.01), cx + dx, sy + h * 0.52, sz + 0.042), 0xf3e6ca);
      }
      // Small dried muña bundle tucked beneath the shelf edge
      for (let k = 0; k < 5; k++) {
        b.add(this.weaveMat, at(blob(0.036, 1, 0.2, 2, k + 310), cx - 0.1 + k * 0.05, sy - 0.11, sz + 0.08, 0, 0, 0, [0.8, 1.5, 0.7]), k % 2 ? 0x456944 : 0x62804e);
      }
      b.build(g);
      g.visible = false;
      this.shelves.set('apothecary', g);
      this.shelfRoot.add(g);
    }

    // 3. Cantuta & Moss Pots (blooming terracotta planters & trailing mountain vines).
    {
      const g = new THREE.Group();
      const b = new Builder();
      for (const [dx, col, h] of [[-0.24, 0xc45f30, 0.11], [0.02, 0x233a6b, 0.13], [0.26, 0xb51932, 0.10]] as const) {
        b.add(this.clayMat, at(new THREE.CylinderGeometry(0.068, 0.048, h, 10), cx + dx, sy + h / 2, sz), col);
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * TAU + dx * 4;
          b.add(this.weaveMat, at(blob(0.045, 1, 0.2, 2, k + 340), cx + dx + Math.cos(a) * 0.05, sy + h + 0.04 + (k % 2) * 0.03, sz + Math.sin(a) * 0.05), k % 2 ? 0x3b6341 : 0x557d4d);
        }
        // Scarlet cantuta bell flower rising from each pot
        b.add(this.weaveMat, at(lathe([[0.005, 0], [0.018, -0.025], [0.028, -0.068], [0.02, -0.07], [0.004, -0.02]], 7), cx + dx, sy + h + 0.14, sz + 0.04, 0, 0.22, 0.12), 0xb51932);
      }
      // Trailing vine draping gently over the front edge of the shelf
      b.add(this.weaveMat, tube([V(cx + 0.02, sy + 0.12, sz + 0.04), V(cx + 0.06, sy + 0.02, sz + 0.14), V(cx + 0.02, sy - 0.16, sz + 0.13), V(cx - 0.03, sy - 0.28, sz + 0.12)], 0.012, 10, 5), 0x3d663f);
      b.build(g);
      g.visible = false;
      this.shelves.set('botanical', g);
      this.shelfRoot.add(g);
    }

    // 4. Star-Chart & Scrolls ★ RARE (woven parchment star scrolls, brass astrolabe & electric-gold/acid-purple prism candle).
    {
      const g = new THREE.Group();
      const b = new Builder();
      // Stacked rolled star-charts in a cedar cradle
      for (let k = 0; k < 3; k++) {
        b.add(this.plainMat, at(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 10), cx - 0.22, sy + 0.035 + k * 0.048, sz + (k === 2 ? 0.02 : 0), 0, 0.2, Math.PI / 2), 0xf3e6ca);
        b.add(this.weaveMat, at(new THREE.TorusGeometry(0.03, 0.007, 5, 10), cx - 0.22, sy + 0.035 + k * 0.048, sz + (k === 2 ? 0.02 : 0), 0, 0.2, 0), 0x233a6b);
      }
      // Miniature brass & electric-gold astrolabe disc
      b.add(this.rareGoldMat, at(new THREE.TorusGeometry(0.095, 0.012, 8, 20), cx + 0.02, sy + 0.13, sz));
      b.add(this.rareGoldMat, at(new THREE.TorusGeometry(0.068, 0.009, 6, 16), cx + 0.02, sy + 0.13, sz, 0.4, 0.5, 0));
      b.add(this.stoneMat, at(new THREE.CylinderGeometry(0.055, 0.065, 0.032, 10), cx + 0.02, sy + 0.016, sz), 0x151926);
      // Glowing acid-purple prism crystal on obsidian dish
      b.add(this.stoneMat, at(new THREE.CylinderGeometry(0.055, 0.06, 0.022, 10), cx + 0.25, sy + 0.011, sz), 0x151926);
      b.add(this.rarePurpleMat, at(new THREE.OctahedronGeometry(0.068, 0), cx + 0.25, sy + 0.11, sz, 0.3, 0.2, 0, [0.75, 1.45, 0.75]));
      b.build(g);
      g.visible = false;
      this.shelves.set('celestial', g);
      this.shelfRoot.add(g);
    }

    const noneG = new THREE.Group();
    noneG.visible = false;
    this.shelves.set('none', noneG);
    this.shelfRoot.add(noneG);
  }

  /** Builds a unique 3D sculpted miniature trophy for a given trophy ID. */
  private buildTrophyMesh(id: string): THREE.Group {
    const g = new THREE.Group();
    const b = new Builder();

    if (id === 'ridge-cairn') {
      // Stacked basalt river stones tied with a cochineal yarn cord.
      const stones: [number, number, number][] = [
        [0.09, 0.024, 0.05],
        [0.068, 0.064, 0.042],
        [0.05, 0.098, 0.036],
        [0.034, 0.128, 0.028],
      ];
      stones.forEach(([rad, y, hh], i) => {
        b.add(this.stoneMat, at(blob(rad, 1, 0.14, 1.5, 400 + i), 0, y, 0, 0, i * 0.7, 0, [1.1, hh / rad, 0.95]), i % 2 ? 0x5c6475 : 0x454c5e);
      });
      b.add(this.weaveMat, at(new THREE.TorusGeometry(0.058, 0.01, 6, 14), 0, 0.072, 0, Math.PI / 2, 0, 0), 0xb51932);
    } else if (id === 'heirloom-potato') {
      // RARE: Electric-gold knobby heirloom potato on an obsidian cushion pedestal with gold collar!
      b.add(this.stoneMat, at(new THREE.CylinderGeometry(0.088, 0.10, 0.04, 12), 0, 0.02, 0), 0x131722);
      b.add(this.rarePurpleMat, at(new THREE.TorusGeometry(0.082, 0.012, 6, 16), 0, 0.044, 0, Math.PI / 2, 0, 0));
      b.add(this.rareGoldMat, at(blob(0.078, 2, 0.22, 2.2, 415), 0, 0.125, 0, 0.2, 0.4, 0.15, [1.22, 0.88, 0.92]));
      // Tiny golden sprout leaf atop the heirloom tuber
      b.add(this.rareGoldMat, at(new THREE.ConeGeometry(0.022, 0.055, 6), 0.02, 0.20, 0, 0, 0, -0.3));
    } else if (id === 'first-dish') {
      // Miniature hammered copper cauldron with wooden ladle.
      b.add(this.metalMat, at(lathe([[0.02, 0], [0.075, 0.01], [0.105, 0.06], [0.095, 0.125], [0.078, 0.145], [0.088, 0.155], [0.072, 0.14], [0.02, 0.04]], 16), 0, 0.01, 0), 0xd4763c);
      for (const s of [-1, 1]) {
        b.add(this.metalMat, at(new THREE.TorusGeometry(0.024, 0.008, 6, 10), s * 0.105, 0.11, 0, 0, 0, Math.PI / 2), 0xd4763c);
      }
      b.add(this.woodMat, beam(V(-0.02, 0.06, 0), V(0.075, 0.22, 0.03), 0.011, 0.009, { sides: 6 }), 0x8f5d38);
    } else if (id === 'critter-dome') {
      // RARE: Glass bell-jar cloche cradling a glowing acid-purple & electric-gold highland moth!
      b.add(this.woodMat, at(new THREE.CylinderGeometry(0.095, 0.105, 0.032, 14), 0, 0.016, 0), 0x4b2f1c);
      b.add(this.stoneMat, at(blob(0.052, 1, 0.2, 2, 420), 0, 0.045, 0, 0, 0, 0, [1.2, 0.55, 1.0]), 0x3b5941);
      // Glowing moth inside
      const moth = new THREE.Group();
      moth.name = 'anim';
      const mb = new Builder();
      mb.add(this.rarePurpleMat, at(new THREE.ConeGeometry(0.048, 0.07, 4), -0.038, 0.14, 0, 0, 0.3, Math.PI / 2));
      mb.add(this.rarePurpleMat, at(new THREE.ConeGeometry(0.048, 0.07, 4), 0.038, 0.14, 0, 0, -0.3, -Math.PI / 2));
      mb.add(this.rareGoldMat, at(new THREE.SphereGeometry(0.016, 8, 6), 0, 0.14, 0, 0, 0, 0, [0.8, 1.8, 0.8]));
      mb.build(moth);
      g.add(moth);
      // Clear glass cloche dome
      const dome = new THREE.Mesh(lathe([[0.088, 0], [0.092, 0.14], [0.072, 0.21], [0.035, 0.245], [0.005, 0.255]], 16), this.glassMat);
      dome.position.y = 0.028;
      g.add(dome);
      b.add(this.rareGoldMat, at(new THREE.SphereGeometry(0.018, 8, 6), 0, 0.292, 0));
    } else if (id === 'spirit-mask') {
      // RARE: Carved obsidian mountain spirit mask inlaid with electric gold brow rays & glowing acid-purple eyes!
      b.add(this.woodMat, at(new THREE.CylinderGeometry(0.055, 0.068, 0.03, 10), 0, 0.015, 0), 0x4f321e);
      b.add(this.metalMat, beam(V(0, 0.03, -0.02), V(0, 0.16, -0.02), 0.01, 0.01, { sides: 5 }), 0x242a38);
      // Sculpted obsidian face shield
      b.add(this.stoneMat, at(softBox(0.14, 0.17, 0.048, 0.28, 3, 0.04, 430), 0, 0.165, 0.01), 0x171d2c);
      // Electric-gold crown rays fanning out from the brow
      for (let i = -2; i <= 2; i++) {
        const ang = i * 0.32;
        b.add(this.rareGoldMat, at(new THREE.ConeGeometry(0.014, 0.075, 5), Math.sin(ang) * 0.07, 0.25 + Math.cos(ang) * 0.025, 0.01, 0, 0, -ang));
      }
      // Glowing acid-purple spirit eyes
      for (const sx of [-0.034, 0.034]) {
        b.add(this.rarePurpleMat, at(new THREE.SphereGeometry(0.016, 8, 6), sx, 0.18, 0.034, 0, 0, 0, [1.25, 0.72, 0.7]));
      }
      // Terracotta nose ridge
      b.add(this.clayMat, at(softBox(0.022, 0.055, 0.024, 0.1), 0, 0.145, 0.038), 0xc9682e);
    } else if (id === 'sun-orrery') {
      // RARE: Spinning electric-gold Intihuatana armillary rings orbiting a glowing acid-purple star crystal!
      b.add(this.stoneMat, at(new THREE.CylinderGeometry(0.072, 0.092, 0.045, 12), 0, 0.022, 0), 0x151926);
      b.add(this.rareGoldMat, beam(V(0, 0.04, 0), V(0, 0.14, 0), 0.012, 0.01, { sides: 6 }));
      const rings = new THREE.Group();
      rings.name = 'anim';
      rings.position.y = 0.185;
      const rb = new Builder();
      rb.add(this.rareGoldMat, new THREE.TorusGeometry(0.10, 0.011, 8, 22));
      rb.add(this.rareGoldMat, at(new THREE.TorusGeometry(0.076, 0.009, 8, 18), 0, 0, 0, Math.PI / 3, Math.PI / 4, 0));
      rb.add(this.rarePurpleMat, new THREE.OctahedronGeometry(0.038, 0));
      rb.build(rings);
      g.add(rings);
    } else if (id === 'animal-bell') {
      // Cast highland brass llama bell hung from a cedar arch with crimson tassels.
      b.add(this.woodMat, at(softBox(0.16, 0.026, 0.09, 0.04), 0, 0.013, 0), 0x6f4729);
      b.add(this.woodMat, beam(V(-0.068, 0.02, 0), V(-0.068, 0.22, 0), 0.015, 0.013, { sides: 6 }), 0x7c502e);
      b.add(this.woodMat, beam(V(0.068, 0.02, 0), V(0.068, 0.22, 0), 0.015, 0.013, { sides: 6 }), 0x7c502e);
      b.add(this.woodMat, beam(V(-0.088, 0.22, 0), V(0.088, 0.22, 0), 0.017, 0.017, { sides: 6 }), 0x643e22);
      b.add(this.metalMat, at(lathe([[0.012, 0], [0.028, -0.02], [0.048, -0.09], [0.056, -0.115], [0.046, -0.115], [0.01, -0.02]], 14), 0, 0.20, 0), 0xd8a63c);
      b.add(this.weaveMat, at(new THREE.ConeGeometry(0.022, 0.058, 7), 0, 0.055, 0), 0xb51932);
    } else if (id === 'valley-seal') {
      // Wax-sealed correspondence scrolls beside a brass inkwell.
      b.add(this.woodMat, at(softBox(0.18, 0.024, 0.12, 0.04), 0, 0.012, 0), 0x6f482a);
      b.add(this.plainMat, at(new THREE.CylinderGeometry(0.028, 0.028, 0.16, 10), -0.02, 0.052, 0.01, 0, 0.18, Math.PI / 2), 0xf3e6ca);
      b.add(this.plainMat, at(new THREE.CylinderGeometry(0.026, 0.026, 0.15, 10), -0.02, 0.098, -0.015, 0, -0.12, Math.PI / 2), 0xeadbb9);
      // Cochineal wax seal medallion
      b.add(this.weaveMat, at(new THREE.CylinderGeometry(0.024, 0.026, 0.014, 10), -0.02, 0.056, 0.04, Math.PI / 2, 0, 0), 0xb51932);
      // Brass inkpot & feather quill
      b.add(this.metalMat, at(new THREE.CylinderGeometry(0.024, 0.032, 0.05, 10), 0.065, 0.048, 0.015), 0x233a6b);
      b.add(this.plainMat, beam(V(0.065, 0.06, 0.015), V(0.10, 0.21, -0.02), 0.008, 0.004, { sides: 4 }), 0xf3e6ca);
    } else if (id === 'golden-batan') {
      // RARE: Carved obsidian batán slab with electric-gold chungo rocker stone beside an acid-purple bound recipe ledger.
      b.add(this.stoneMat, at(new THREE.CylinderGeometry(0.092, 0.102, 0.032, 16), -0.02, 0.016, 0.012, 0, 0, 0, [1.18, 1, 0.85]), 0x151a28);
      const chungoGeo = new THREE.CylinderGeometry(0.056, 0.056, 0.028, 16, 1, false, 0, Math.PI);
      chungoGeo.rotateX(Math.PI / 2);
      chungoGeo.rotateZ(Math.PI);
      b.add(this.rareGoldMat, at(chungoGeo, -0.02, 0.088, 0.012, 0, 0.12, 0.18));
      // Tilted obsidian & acid-purple Cookbook Ledger resting upright behind the batán
      b.add(this.rarePurpleMat, at(softBox(0.092, 0.125, 0.024, 0.06), 0.072, 0.078, -0.035, -0.22, -0.35, 0));
      b.add(this.plainMat, at(softBox(0.078, 0.112, 0.016, 0.04), 0.075, 0.078, -0.028, -0.22, -0.35, 0), 0xf3e6ca);
      b.add(this.rareGoldMat, at(softBox(0.038, 0.038, 0.028, 0.02), 0.072, 0.082, -0.034, -0.22, -0.35, Math.PI / 4));
    } else {
      // 'neighbor-loom': Miniature Andean frame loom strung with vibrant cochineal, ochre & indigo threads.
      b.add(this.woodMat, at(softBox(0.18, 0.024, 0.10, 0.04), 0, 0.012, 0), 0x6c4427);
      for (const sx of [-0.072, 0.072]) {
        b.add(this.woodMat, beam(V(sx, 0.02, 0.01), V(sx, 0.23, -0.04), 0.012, 0.012, { sides: 6 }), 0x875835);
      }
      b.add(this.woodMat, beam(V(-0.085, 0.22, -0.038), V(0.085, 0.22, -0.038), 0.014, 0.014, { sides: 6 }), 0x734a2c);
      b.add(this.woodMat, beam(V(-0.085, 0.055, 0.005), V(0.085, 0.055, 0.005), 0.014, 0.014, { sides: 6 }), 0x734a2c);
      // Woven miniature cloth band on the loom
      const bandCols = [0xb51932, 0xc9682e, 0xf3e6ca, 0x233a6b, 0xb51932];
      bandCols.forEach((col, i) => {
        b.add(this.weaveMat, at(softBox(0.125, 0.03, 0.014, 0.01), 0, 0.08 + i * 0.028, -0.004 - i * 0.007, -0.24, 0, 0), col);
      });
    }

    b.build(g);
    return g;
  }

  /** Syncs the 3D Cook's Nook with the saved NookState. */
  sync(state: NookState, celebrate = false) {
    const stageChanged = state.stage !== this.appliedStage;
    const rugChanged = state.rug !== this.appliedRug;
    const shelfChanged = state.shelf !== this.appliedShelf;

    this.appliedStage = state.stage;
    this.appliedRug = state.rug;
    this.appliedShelf = state.shelf;

    this.stage0Marker.visible = state.stage === 0;
    this.stage1.visible = state.stage >= 1;
    this.stage2.visible = state.stage >= 2;
    this.stage3.visible = state.stage >= 3;

    // Update collision boxes to match active walls & credenza (park inactive boxes far away).
    if (state.stage >= 1) {
      this.northWallBox.x = KITCHEN.x + NOOK_BOUNDS.cx;
      this.northWallBox.z = KITCHEN.z + NOOK_BOUNDS.z0 + 0.06;
      this.northWallBox.hw = (NOOK_BOUNDS.x1 - NOOK_BOUNDS.x0) / 2;
      this.northWallBox.hd = 0.16;
    } else {
      this.northWallBox.x = 9999;
      this.northWallBox.z = 9999;
    }
    if (state.stage >= 2) {
      this.eastWallBox.x = KITCHEN.x + NOOK_BOUNDS.x1 - 0.06;
      this.eastWallBox.z = KITCHEN.z - 0.76;
      this.eastWallBox.hw = 0.15;
      this.eastWallBox.hd = 1.50;
    } else {
      this.eastWallBox.x = 9999;
      this.eastWallBox.z = 9999;
    }
    if (state.stage >= 3) {
      this.credenzaBox.x = KITCHEN.x + PEDESTALS[4]!.x;
      this.credenzaBox.z = KITCHEN.z + PEDESTALS[4]!.z;
      this.credenzaBox.hw = 0.34;
      this.credenzaBox.hd = 0.28;
    } else {
      this.credenzaBox.x = 9999;
      this.credenzaBox.z = 9999;
    }

    // Lift rugs cleanly above the Stage 1+ flagstone pad (zero Z-fighting).
    this.rugRoot.position.y = state.stage >= 1 ? 0.044 : 0.01;
    for (const [id, group] of this.rugs) {
      group.visible = id === state.rug;
    }

    // Wall shelves show from Stage 1 onward.
    this.shelfRoot.visible = state.stage >= 1;
    for (const [id, group] of this.shelves) {
      group.visible = id === state.shelf;
    }

    // Sync trophy display pedestals (only slots unlocked by current stage are shown).
    const maxSlots = nookSlotsForStage(state.stage);
    this.animatedTrophies = [];
    for (let i = 0; i < PEDESTALS.length; i++) {
      const slot = this.trophySlots[i]!;
      const unlocked = i < maxSlots;
      slot.visible = unlocked;
      const wantId = unlocked ? (state.trophies[i] ?? null) : null;
      if (wantId !== this.currentTrophyIds[i]) {
        this.currentTrophyIds[i] = wantId;
        slot.clear();
        if (wantId) {
          const mesh = this.buildTrophyMesh(wantId);
          if (PEDESTALS[i]!.grand) mesh.scale.setScalar(1.25);
          slot.add(mesh);
        }
      }
      if (wantId && slot.children[0]) {
        const anim = slot.children[0].getObjectByName('anim');
        if (anim instanceof THREE.Group) {
          this.animatedTrophies.push({ kind: wantId, group: anim });
        } else if (wantId === 'heirloom-potato') {
          this.animatedTrophies.push({ kind: wantId, group: slot.children[0] as THREE.Group });
        }
      }
    }

    if (celebrate && (stageChanged || rugChanged || shelfChanged)) {
      this.popScale = 0.9;
    }
  }

  update(dt: number, t: number, night: number) {
    if (this.popScale < 0.999) {
      this.popScale = damp(this.popScale, 1, 10, dt);
      this.root.scale.set(1, this.popScale, 1);
    } else if (this.root.scale.y !== 1) {
      this.root.scale.set(1, 1, 1);
    }

    // Stage 2+ hanging gourd lantern sway & warm evening glow.
    if (this.stage2.visible) {
      this.lanternHang.rotation.z = Math.sin(t * 1.15) * 0.045;
      this.lanternHang.rotation.x = Math.cos(t * 0.85) * 0.025;
      const glow = clamp(0.18 + night * 1.55, 0.18, 1.8);
      this.lanternGlowMat.emissiveIntensity = glow;
      this.lanternLight.intensity = (0.35 + night * 3.8) * (1 + Math.sin(t * 5.2) * 0.03);
    } else {
      this.lanternLight.intensity = 0;
    }

    // Stage 3 sconces & swaying hanging herb baskets.
    if (this.stage3.visible) {
      this.sconceGlowMat.emissiveIntensity = 0.25 + night * 1.65;
      this.hangingBaskets.forEach((b, i) => {
        b.rotation.z = Math.sin(t * 1.05 + i * 1.8) * 0.04;
        b.rotation.x = Math.cos(t * 0.78 + i * 1.1) * 0.025;
      });
    }

    // Idle shimmer/rotation on rare display trophies.
    for (const item of this.animatedTrophies) {
      if (item.kind === 'sun-orrery') {
        item.group.rotation.y = t * 0.75;
        item.group.rotation.x = Math.sin(t * 0.6) * 0.18;
      } else if (item.kind === 'critter-dome') {
        item.group.position.y = Math.sin(t * 2.4) * 0.014;
        item.group.rotation.y = Math.sin(t * 1.1) * 0.35;
      } else if (item.kind === 'heirloom-potato') {
        item.group.rotation.y = t * 0.35;
      }
    }
  }
}
