import * as THREE from 'three';
import { clamp, damp, pick, rng, TAU } from '../core/math';
import type { DecorState, GameState } from '../game/state';
import { at, beam, blob, Builder, lathe, merge, paint, plank, softBox, tube } from './geo';
import {
  BOXES,
  BRIDGE,
  bridgeY,
  COURTYARD,
  GATE,
  HOLLOW,
  INTIHUATANA,
  OBSTACLES,
  SALT_PANS,
  SKY_SPUR,
  SPRING,
  SPRING_Y,
  SUMMIT_STAIR,
  WAYSTATION,
} from './layout';
import { glowMat, surf, TEXTILE, TEXTILE_PALETTES, textileTexture } from './materials';
import type { Particles } from './particles';
import { stillLeaf } from './plants';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Interactive world anchor coordinates exported for Game spot checks and vista framing. */
export const COURTYARD_FIRE = V(COURTYARD.x, COURTYARD.y, COURTYARD.z);
export const COURTYARD_SEAT = V(
  COURTYARD.x + Math.cos(2.15) * 1.95,
  COURTYARD.y + 0.45,
  COURTYARD.z + Math.sin(2.15) * 1.95,
);
export const GROVE_TREE = V(SKY_SPUR.x - 1.2, SKY_SPUR.y, SKY_SPUR.z - 2.35);
export const GROVE_TREE_2 = V(SKY_SPUR.x + 2.35, SKY_SPUR.y, SKY_SPUR.z - 0.85);
export const GROVE_BENCH = V(SKY_SPUR.x - 1.85, SKY_SPUR.y, SKY_SPUR.z + 2.15);
export const SALT_HARVEST = V(SALT_PANS.x + 2.45, SALT_PANS.y, SALT_PANS.z + 0.75);
export const POSTBOX_POS = V(WAYSTATION.x + 2.55, WAYSTATION.y, WAYSTATION.z + 0.15);
export const SUN_STONE_POS = V(INTIHUATANA.x, INTIHUATANA.y, INTIHUATANA.z - 0.55);

// Scratch vectors for zero-GC per-frame particle emissions.
const TMP_POS = new THREE.Vector3();
const TMP_VEL = new THREE.Vector3();

/** Builds and animates the 6 expanded highland areas around the ridge. */
export class WorldAreas {
  readonly root = new THREE.Group();
  readonly fireLight = new THREE.PointLight(0xff8e42, 0, 11.5, 1.5);

  private clothMat: THREE.MeshStandardMaterial;
  private textileStyle: DecorState['textile'] = 'cochineal';

  private emberMat = glowMat(0xff4a12, 0);
  private flameMat: THREE.ShaderMaterial;
  private flamesGroup = new THREE.Group();
  private courtyardGlowMat = glowMat(0xffbf66, 0);
  private waystationGlowMat = glowMat(0xffc36c, 0);
  private sunStoneGlowMat = glowMat(0xffd778, 0.25);

  private lucumaFruits = new THREE.Group();
  private saltMounds = new THREE.Group();
  private mailFlag = new THREE.Group();
  private mailUnread = true;
  private mailAngle = 0;

  private constellation = new THREE.Group();
  private constellationLineMat: THREE.LineBasicMaterial;
  private constellationStarMat: THREE.PointsMaterial;
  private attunedToday = false;

  private emberTimer = 0;

  constructor() {
    const r = rng(404);
    const wood = surf({ kind: 'wood', color: 0xffffff, vertexColors: true, bump: 1.3, roughness: 0.84 });
    const stone = surf({ kind: 'stone', color: 0xffffff, vertexColors: true, moss: 0.28, scale: 0.42, bump: 1.35 });
    const basalt = surf({ kind: 'rock', color: 0xffffff, vertexColors: true, moss: 0.16, scale: 0.55, bump: 1.5, roughness: 0.88 });
    const clay = surf({ kind: 'clay', color: 0xffffff, vertexColors: true, scale: 1.15, bump: 1.4 });
    const plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
    const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.74 });
    const rope = surf({ kind: 'thatch', color: 0xffffff, vertexColors: true, scale: 1.6, bump: 1.2, roughness: 0.94 });
    const grass = surf({ kind: 'soil', color: 0xffffff, vertexColors: true, moss: 0.52, scale: 0.36, bump: 0.8, roughness: 0.92 });
    this.clothMat = surf({
      kind: 'cloth',
      color: 0xffffff,
      map: textileTexture(63, 0.42, TEXTILE_PALETTES.cochineal),
      side: THREE.DoubleSide,
      bump: 0.85,
      scale: 1.25,
    });

    this.flameMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { t: { value: 0 }, k: { value: 0 } },
      vertexShader: `varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 v; uniform float t, k;
        void main(){
          float x = (v.x - 0.5) * 2.0;
          float y = v.y;
          float s = 0.0;
          for (int i = 0; i < 4; i++) {
            float f = float(i);
            float cx = -0.45 + f * 0.3 + sin(t * (2.2 + f * 0.8) + f * 2.0 + y * 4.5) * 0.11 * y;
            float h = 0.52 + 0.34 * sin(t * (3.0 + f * 0.65) + f * 3.7);
            float w = 0.28 * (1.0 - y / max(h, 0.1));
            s = max(s, smoothstep(0.0, 0.62, 1.0 - abs(x - cx) / max(w, 0.001)) * step(y, h));
          }
          gl_FragColor = vec4(mix(vec3(2.8, 0.5, 0.08), vec3(4.8, 2.35, 0.55), s * (1.0 - y)) * s * k, 1.0);
        }`,
    });

    this.constellationLineMat = new THREE.LineBasicMaterial({
      color: 0xffe4a0,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.constellationStarMat = new THREE.PointsMaterial({
      color: 0xfff3d0,
      size: 0.55,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const b = new Builder();

    this.buildCourtyard(b, r, wood, stone, basalt, plain, rope);
    this.buildBridgeAndSpur(b, r, wood, stone, basalt, clay, plain, rope, grass);
    this.buildSaltTerraces(b, r, wood, stone, clay, plain);
    this.buildWaystation(b, r, wood, stone, clay, plain, metal, rope);
    this.buildStoneHollow(b, r, wood, basalt, clay, rope);
    this.buildSummitCrest(b, r, wood, stone, basalt, plain);

    b.build(this.root);
    this.root.add(this.fireLight, this.flamesGroup, this.lucumaFruits, this.saltMounds, this.mailFlag, this.constellation);
  }

  // ---- 1. Starlight Courtyard & Firepit ----

  private buildCourtyard(
    b: Builder,
    r: () => number,
    wood: THREE.MeshStandardMaterial,
    stone: THREE.MeshStandardMaterial,
    basalt: THREE.MeshStandardMaterial,
    plain: THREE.MeshStandardMaterial,
    rope: THREE.MeshStandardMaterial,
  ) {
    const cx = COURTYARD.x;
    const cy = COURTYARD.y;
    const cz = COURTYARD.z;

    // Stone flagstone terrace pad with dressed perimeter blocks.
    b.add(stone, at(new THREE.CylinderGeometry(COURTYARD.r + 0.15, COURTYARD.r + 0.45, 0.24, 28), cx, cy - 0.1, cz), 0x8f8576, 0.16);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU;
      const rr = COURTYARD.r - 0.14;
      b.add(
        stone,
        at(softBox(0.88, 0.12, 0.42, 0.14, 2, 0.1, i), cx + Math.cos(a) * rr, cy + 0.01, cz + Math.sin(a) * rr, -a + Math.PI / 2),
        i % 2 ? 0x9b907d : 0x847a6c,
        0.18,
      );
    }
    // Inner mosaic paving ring.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.15;
      b.add(
        stone,
        at(softBox(0.76, 0.06, 0.56, 0.12, 1, 0.08, i + 30), cx + Math.cos(a) * 1.45, cy + 0.015, cz + Math.sin(a) * 1.45, -a),
        0xa29580,
        0.16,
      );
    }

    // Central carved volcanic-stone firepit ring.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      b.add(
        basalt,
        at(softBox(0.36, 0.34, 0.28, 0.18, 2, 0.16, i + 4), cx + Math.cos(a) * 0.62, cy + 0.16, cz + Math.sin(a) * 0.62, -a + Math.PI / 2),
        i % 2 ? 0x524b47 : 0x45403d,
        0.14,
      );
    }
    // Charred logs resting inside the firepit.
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI + 0.35;
      b.add(
        wood,
        beam(
          V(cx - Math.cos(a) * 0.38, cy + 0.08, cz - Math.sin(a) * 0.38),
          V(cx + Math.cos(a) * 0.32, cy + 0.28 + (i % 2) * 0.05, cz + Math.sin(a) * 0.32),
          0.058,
          0.048,
          { sides: 6, seed: i + 10 },
        ),
        0x332014,
        0.2,
      );
    }
    // Glowing embers mound inside the pit.
    const emberGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 14; i++) {
      const a = r() * TAU;
      const d = r() * 0.34;
      emberGeos.push(at(blob(0.06 + r() * 0.045, 1, 0.28, 2, i + 9), cx + Math.cos(a) * d, cy + 0.08, cz + Math.sin(a) * d, 0, 0, 0, [1.1, 0.55, 1.1]));
    }
    this.root.add(new THREE.Mesh(merge(emberGeos), this.emberMat));

    // Twin crossed flame planes so the campfire reads warmly from every angle.
    const f1 = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.68), this.flameMat);
    const f2 = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.68), this.flameMat);
    f2.rotation.y = Math.PI / 2;
    this.flamesGroup.add(f1, f2);
    this.flamesGroup.position.set(cx, cy + 0.44, cz);
    this.flamesGroup.renderOrder = 7;

    this.fireLight.position.set(cx, cy + 1.05, cz);
    OBSTACLES.push({ x: cx, z: cz, r: 0.78 });

    // Three curved benches with woven cushions around the firepit (leaving west path & east bridge open).
    const benchAngles = [-0.72, 2.15, 3.65];
    benchAngles.forEach((ang, idx) => {
      const rr = 2.02;
      const bx = cx + Math.cos(ang) * rr;
      const bz = cz + Math.sin(ang) * rr;
      const faceCenter = Math.atan2(cx - bx, cz - bz);
      // Two dressed stone legs + timber seat + woven cushion.
      const perpX = Math.cos(faceCenter);
      const perpZ = -Math.sin(faceCenter);
      for (const s of [-0.52, 0.52]) {
        b.add(
          stone,
          at(softBox(0.24, 0.36, 0.38, 0.14, 2, 0.1, idx * 3 + s), bx + perpX * s, cy + 0.18, bz + perpZ * s, faceCenter),
          0x897f70,
          0.14,
        );
      }
      b.add(wood, at(plank(1.42, 0.08, 0.46, 30 + idx), bx, cy + 0.39, bz, faceCenter), 0x8a5f3b, 0.16);
      b.add(this.clothMat, at(softBox(1.16, 0.085, 0.38, 0.25, 4, 0.05, idx + 12), bx, cy + 0.46, bz, faceCenter));
      OBSTACLES.push({ x: bx, z: bz, r: 0.46 });
    });

    // Four lantern posts around the perimeter connected with overhead hemp cord & warm hanging gourd lanterns.
    const postAngles = [0.58, 1.48, -1.48, -2.52];
    const postTops: THREE.Vector3[] = [];
    const lanternGlows: THREE.BufferGeometry[] = [];
    postAngles.forEach((ang, i) => {
      const px = cx + Math.cos(ang) * (COURTYARD.r - 0.12);
      const pz = cz + Math.sin(ang) * (COURTYARD.r - 0.12);
      const top = V(px, cy + 2.55, pz);
      postTops.push(top);
      b.add(wood, beam(V(px, cy - 0.06, pz), top, 0.075, 0.058, { sides: 7, bow: 0.02, seed: i + 60 }), 0x6f4a2d, 0.25);
      // Small side bracket arm leaning inward toward the patio.
      const inX = px - Math.cos(ang) * 0.42;
      const inZ = pz - Math.sin(ang) * 0.42;
      b.add(wood, beam(V(px, cy + 2.42, pz), V(inX, cy + 2.48, inZ), 0.032, 0.024, { sides: 5 }), 0x6f4a2d);
      b.add(rope, beam(V(inX, cy + 2.46, inZ), V(inX, cy + 2.16, inZ), 0.008, 0.008, { sides: 4 }), 0xc6ae80);
      // Hanging lantern cap & warm glowing core.
      b.add(plain, at(new THREE.ConeGeometry(0.14, 0.09, 10), inX, cy + 2.16, inZ), 0x664028);
      lanternGlows.push(at(lathe([[0.02, 0], [0.09, 0.04], [0.11, 0.13], [0.07, 0.22], [0.02, 0.24]], 12), inX, cy + 1.9, inZ));
      OBSTACLES.push({ x: px, z: pz, r: 0.22 });
    });

    // Sagging cord garlands between adjacent courtyard posts.
    const pairs: [number, number][] = [[0, 1], [1, 3], [3, 2], [2, 0]];
    for (const [ia, ib] of pairs) {
      const a = postTops[ia]!;
      const c = postTops[ib]!;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 8; k++) {
        const t = k / 8;
        pts.push(a.clone().lerp(c, t).add(V(0, -Math.sin(t * Math.PI) * 0.34, 0)));
      }
      b.add(rope, tube(pts, 0.012, 12, 4), 0xc5ad7f);
      // Mid-span mini glow lantern on north & south spans.
      if (ia === 1 || ia === 2) {
        const mid = pts[4]!;
        b.add(plain, at(new THREE.ConeGeometry(0.095, 0.065, 8), mid.x, mid.y - 0.08, mid.z), 0x6d4226);
        lanternGlows.push(at(new THREE.SphereGeometry(0.075, 10, 8), mid.x, mid.y - 0.17, mid.z));
      }
    }
    this.root.add(new THREE.Mesh(merge(lanternGlows), this.courtyardGlowMat));
  }

  // ---- 2. Inca Rope Bridge (Q'eswachaka) & Sky-Spur Grove ----

  private buildBridgeAndSpur(
    b: Builder,
    r: () => number,
    wood: THREE.MeshStandardMaterial,
    stone: THREE.MeshStandardMaterial,
    basalt: THREE.MeshStandardMaterial,
    clay: THREE.MeshStandardMaterial,
    plain: THREE.MeshStandardMaterial,
    rope: THREE.MeshStandardMaterial,
    grass: THREE.MeshStandardMaterial,
  ) {
    const x0 = BRIDGE.x0;
    const x1 = BRIDGE.x1;
    const bz = BRIDGE.z;
    const by = BRIDGE.y;
    const len = x1 - x0;

    // Stacked Inca stone anchor towers on both ends of the suspension bridge.
    for (const ax of [x0 - 0.12, x1 + 0.12]) {
      for (const sz of [-1, 1]) {
        const pz = bz + sz * 1.38;
        b.add(stone, at(softBox(0.76, 1.55, 0.68, 0.16, 2, 0.14, ax + sz), ax, by + 0.68, pz), 0x8b8173, 0.18);
        b.add(stone, at(softBox(0.84, 0.2, 0.76, 0.12, 2, 0.08, ax * 2 + sz), ax, by + 1.48, pz), 0x9c9180, 0.14);
        // Deep stone foundation pier extending below cliff edge.
        b.add(basalt, at(softBox(1.1, 3.8, 1.0, 0.2, 2, 0.18, ax + sz * 7), ax, by - 1.9, pz), 0x6b645c, 0.18);
        OBSTACLES.push({ x: ax, z: pz, r: 0.36 });
      }
      // Heavy wooden anchor beam buried crosswise beneath the bridge threshold.
      b.add(wood, at(plank(0.42, 0.18, 2.75, ax), ax, by - 0.06, bz, 0), 0x6a462a, 0.15);
    }

    // Main suspension floor cables + waist-high handrail cables following bridgeY(x).
    const ribbonColors = [TEXTILE.red, TEXTILE.marigold, TEXTILE.turquoise, TEXTILE.magenta, TEXTILE.cream];
    for (const sz of [-1, 1]) {
      const floorPts: THREE.Vector3[] = [];
      const railPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 18; i++) {
        const t = i / 18;
        const x = x0 + t * len;
        const y = bridgeY(x);
        floorPts.push(V(x, y - 0.06, bz + sz * 0.92));
        railPts.push(V(x, y + 0.94 + Math.cos((t - 0.5) * Math.PI) * -0.1 + 0.14, bz + sz * 1.06));
      }
      b.add(rope, tube(floorPts, 0.065, 22, 6), 0xb7965c, 0.2);
      b.add(rope, tube(railPts, 0.045, 22, 6), 0xc7a76a, 0.2);

      // Vertical woven suspender ropes & fluttering prayer ties along both handrails.
      for (let i = 1; i < 18; i++) {
        const fp = floorPts[i]!;
        const rp = railPts[i]!;
        b.add(rope, beam(fp, rp, 0.015, 0.013, { sides: 4 }), 0xbfa069);
        if (i % 2 === 0) {
          const tieCol = ribbonColors[(i + (sz > 0 ? 2 : 0)) % ribbonColors.length]!;
          b.add(
            plain,
            at(softBox(0.04, 0.22, 0.08, 0.25, 1), rp.x, rp.y - 0.12, rp.z + sz * 0.02, 0, 0, (r() - 0.5) * 0.3),
            tieCol,
            0.12,
          );
        }
      }
    }

    // 26 weathered cedar & woven-reed deck planks flush with bridgeY(x).
    const plankCount = 26;
    for (let i = 0; i < plankCount; i++) {
      const t = (i + 0.5) / plankCount;
      const x = x0 + t * len;
      const y = bridgeY(x) - 0.045;
      const slope = -Math.cos(t * Math.PI) * Math.PI * (BRIDGE.sag / len);
      const col = i % 3 === 0 ? 0x9b7148 : i % 3 === 1 ? 0x87603b : 0xa67c52;
      b.add(wood, at(plank(0.36, 0.065, 2.02, i + 70), x, y, bz, 0, 0, Math.atan(slope)), col, 0.18);
    }

    // ---- Sky-Spur Rocky Outcrop Island ----
    const sx = SKY_SPUR.x;
    const sy = SKY_SPUR.y;
    const sz0 = SKY_SPUR.z;

    // Dramatic tapering cliff spire plunging into the sea of clouds.
    const spire = lathe(
      [
        [0.4, -15.2],
        [2.4, -10.5],
        [4.1, -6.0],
        [5.3, -2.3],
        [5.65, -0.35],
        [5.45, -0.04],
      ],
      26,
      0.16,
      21,
    );
    b.add(basalt, at(spire, sx, sy, sz0, 0, 0, 0, [1.0, 1.0, SKY_SPUR.rz / SKY_SPUR.rx]), 0x6f6860, 0.26);

    // Emerald highland meadow plateau cap flush with SKY_SPUR.y.
    b.add(
      grass,
      at(new THREE.CylinderGeometry(SKY_SPUR.rx * 0.99, SKY_SPUR.rx * 1.01, 0.22, 30), sx, sy - 0.1, sz0, 0, 0, 0, [1, 1, SKY_SPUR.rz / SKY_SPUR.rx]),
      0x587f3c,
      0.18,
    );

    // Craggy mossy rim stones around the outcrop perimeter (skipping the west bridge entrance).
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU;
      if (Math.cos(a) < -0.78 && Math.abs(Math.sin(a)) < 0.42) continue;
      const rx = sx + Math.cos(a) * (SKY_SPUR.rx - 0.25);
      const rz = sz0 + Math.sin(a) * (SKY_SPUR.rz - 0.25);
      const sc = 0.45 + r() * 0.4;
      b.add(stone, at(blob(sc, 2, 0.26, 1.4, i + 90), rx, sy - 0.05, rz, r() * 3, 0, 0, [1.2, 0.55, 0.95]), 0x80796d, 0.2);
    }

    // Two sculpted Lúcuma fruit trees with broad canopies & toggleable hanging fruits.
    const fruitBuilder = new Builder();
    const trees = [
      { x: GROVE_TREE.x, z: GROVE_TREE.z, h: 3.1, leanX: 0.22, leanZ: 0.16, seed: 11 },
      { x: GROVE_TREE_2.x, z: GROVE_TREE_2.z, h: 2.85, leanX: -0.18, leanZ: 0.22, seed: 29 },
    ];
    for (const tr of trees) {
      const base = V(tr.x, sy - 0.05, tr.z);
      const fork = V(tr.x + tr.leanX, sy + tr.h * 0.52, tr.z + tr.leanZ);
      b.add(wood, beam(base, fork, 0.24, 0.16, { sides: 8, bow: 0.04, seed: tr.seed }), 0x6f4b30, 0.24);
      // Exposed roots hugging the grass.
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * TAU + tr.seed;
        b.add(wood, beam(V(tr.x, sy + 0.18, tr.z), V(tr.x + Math.cos(a) * 0.58, sy - 0.05, tr.z + Math.sin(a) * 0.58), 0.11, 0.04, { sides: 5 }), 0x68452c);
      }
      // 4 spreading boughs + layered leafy dome puffs + hanging lúcuma fruits.
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * TAU + 0.4 + tr.seed * 0.2;
        const tip = V(
          fork.x + Math.cos(a) * 1.15,
          sy + tr.h * 0.86 + (k % 2) * 0.26,
          fork.z + Math.sin(a) * 1.15,
        );
        b.add(wood, beam(fork, tip, 0.12, 0.055, { sides: 6, bow: 0.04, seed: tr.seed + k }), 0x6f4b30, 0.2);
        // Broad leaf clusters.
        b.add(
          stillLeaf,
          at(blob(0.95 + (k % 2) * 0.18, 2, 0.24, 1.5, tr.seed * 5 + k), tip.x, tip.y + 0.25, tip.z, a, 0, 0, [1.22, 0.72, 1.18]),
          k % 2 ? 0x3b6e34 : 0x4b803d,
          0.22,
        );
        // Hanging oval green-gold Lúcuma fruits beneath each bough.
        for (let f = 0; f < 2; f++) {
          const fa = a + (f ? 0.55 : -0.45);
          const fx = fork.x + Math.cos(fa) * (0.72 + f * 0.35);
          const fz = fork.z + Math.sin(fa) * (0.72 + f * 0.35);
          const fy = tip.y - 0.22 - f * 0.08;
          fruitBuilder.add(plain, beam(V(fx, fy + 0.14, fz), V(fx, fy + 0.05, fz), 0.008, 0.008, { sides: 4 }), 0x5c4629);
          fruitBuilder.add(
            plain,
            at(lathe([[0.005, 0], [0.068, 0.04], [0.082, 0.1], [0.055, 0.165], [0.004, 0.19]], 10), fx, fy - 0.12, fz),
            f % 2 ? 0x8ea439 : 0xc7a334,
            0.15,
          );
        }
      }
      // Crown dome.
      b.add(stillLeaf, at(blob(1.15, 2, 0.22, 1.4, tr.seed + 77), fork.x, sy + tr.h + 0.35, fork.z, 0, 0, 0, [1.25, 0.76, 1.2]), 0x457939, 0.2);
      OBSTACLES.push({ x: tr.x, z: tr.z, r: 0.42 });
    }
    fruitBuilder.build(this.lucumaFruits);

    // Stone & Bamboo Tea Pavilion Bench on the southwest overlook, facing back across the chasm toward the kitchen.
    const gx = GROVE_BENCH.x;
    const gz = GROVE_BENCH.z;
    const lookYaw = Math.atan2(COURTYARD.x - gx, COURTYARD.z - gz);
    const cosY = Math.cos(lookYaw);
    const sinY = Math.sin(lookYaw);
    const local = (lx: number, ly: number, lz: number) => V(gx + lx * cosY + lz * sinY, sy + ly, gz - lx * sinY + lz * cosY);

    // Low stone platform & woven-cushioned bench.
    b.add(stone, at(softBox(2.2, 0.14, 1.65, 0.12, 2), gx, sy + 0.05, gz, lookYaw), 0x988e7c, 0.14);
    b.add(wood, at(plank(1.5, 0.08, 0.5, 44), gx, sy + 0.44, gz, lookYaw), 0x8f623c, 0.14);
    for (const lx of [-0.55, 0.55]) {
      const leg = local(lx, 0.24, 0);
      b.add(stone, at(softBox(0.24, 0.34, 0.42, 0.12, 2), leg.x, leg.y, leg.z, lookYaw), 0x847a6c);
    }
    b.add(this.clothMat, at(softBox(1.22, 0.09, 0.42, 0.24, 4, 0.04, 18), gx, sy + 0.52, gz, lookYaw));

    // Four slender bamboo/cedar posts + pitched woven-reed sun-roof.
    for (const [lx, lz, h] of [[-0.95, -0.68, 2.35], [0.95, -0.68, 2.35], [-0.95, 0.68, 2.15], [0.95, 0.68, 2.15]] as const) {
      b.add(wood, beam(local(lx, 0.06, lz), local(lx, h, lz), 0.052, 0.042, { sides: 6 }), 0x7b5432, 0.2);
    }
    b.add(wood, beam(local(-1.05, 2.35, -0.68), local(1.05, 2.35, -0.68), 0.045, 0.045, { sides: 6 }), 0x7b5432);
    b.add(wood, beam(local(-1.05, 2.15, 0.68), local(1.05, 2.15, 0.68), 0.045, 0.045, { sides: 6 }), 0x7b5432);
    b.add(rope, at(plank(2.35, 0.1, 1.78, 91), gx, sy + 2.32, gz, lookYaw, 0.14, 0), 0xc5a25b, 0.24);

    // Small clay teapot & cup beside the bench.
    const tray = local(0.75, 0.48, 0.35);
    b.add(stone, at(new THREE.CylinderGeometry(0.22, 0.24, 0.42, 10), tray.x, sy + 0.24, tray.z), 0x8d8272);
    b.add(clay, at(lathe([[0.02, 0], [0.08, 0], [0.11, 0.06], [0.09, 0.14], [0.04, 0.17], [0.01, 0.19]], 14), tray.x, sy + 0.45, tray.z), 0x35706c);
    OBSTACLES.push({ x: gx, z: gz, r: 0.62 });

    // Wild highland cantuta & muña flower tufts around the Sky-Spur meadow.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.3;
      const dist = 2.6 + r() * 1.6;
      const fx = sx + Math.cos(a) * dist;
      const fz = sz0 + Math.sin(a) * (dist * 0.85);
      if (Math.hypot(fx - gx, fz - gz) < 1.5) continue;
      b.add(stillLeaf, at(blob(0.24, 1, 0.3, 2, i + 40), fx, sy + 0.12, fz, a, 0, 0, [1.2, 0.65, 1.2]), 0x4d7d38, 0.2);
      b.add(plain, at(new THREE.SphereGeometry(0.07, 6, 5), fx + 0.05, sy + 0.28, fz), i % 2 ? 0xd9285b : 0xb586d6);
    }
  }

  // ---- 3. Mineral Salt Terraces (Salineras) ----

  private buildSaltTerraces(
    b: Builder,
    r: () => number,
    wood: THREE.MeshStandardMaterial,
    stone: THREE.MeshStandardMaterial,
    clay: THREE.MeshStandardMaterial,
    plain: THREE.MeshStandardMaterial,
  ) {
    const sx = SALT_PANS.x;
    const sy = SALT_PANS.y;
    const sz = SALT_PANS.z;

    // Natural dry-laid Inca stone mineral sluice curving from the hot spring west rim into the top basin.
    const sluicePts = [
      V(SPRING.x - SPRING.rx + 0.25, SPRING_Y + 0.12, SPRING.z - 0.2),
      V(sx + 2.85, sy + 0.16, sz - 0.72),
      V(sx + 1.65, sy + 0.24, sz - 0.95),
    ];
    b.add(stone, tube(sluicePts, 0.2, 12, 6), 0x8d8375, 0.18);
    // Little stone border rocks hugging the sluice channel.
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const p = sluicePts[0]!.clone().lerp(sluicePts[2]!, t);
      for (const s of [-1, 1]) {
        b.add(stone, at(blob(0.18 + r() * 0.08, 1, 0.22, 1.8, i * 3 + s), p.x, sy + 0.08, p.z + s * 0.26, r() * 3, 0, 0, [1.2, 0.65, 1.0]), 0x867d70, 0.16);
      }
    }

    // Dedicated shimmering mineral brine material (warm blush-rose to ivory, low roughness, vertex-colored per pool).
    const saltWaterMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.14,
      metalness: 0.16,
      emissive: 0x38201e,
      emissiveIntensity: 0.1,
    });
    const brineGeos: THREE.BufferGeometry[] = [];
    // Trickling mineral water ribbon along the top of the sluice.
    brineGeos.push(
      paint(
        tube(
          sluicePts.map((p) => p.clone().add(V(0, 0.15, 0))),
          0.085,
          12,
          5,
        ),
        0xbeded9,
        0.08,
      ),
    );

    // Warm travertine & salt-crust stone material for organic hand-molded Andean salinera berms.
    const travertine = surf({ kind: 'clay', color: 0xffffff, vertexColors: true, scale: 0.9, bump: 1.4, roughness: 0.88 });
    const saltMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.08,
      emissive: 0x331c1f,
      emissiveIntensity: 0.09,
    });
    const moundBuilder = new Builder();

    // 6 organic stepped Salineras basins nestled into the Level 3 western terrace (3 cascading tiers).
    // Each basin: [offsetX, offsetZ, tierElevation, rx, rz, yaw, brineColor, rimColor]
    const pools: [number, number, number, number, number, number, number, number][] = [
      [1.05, -1.05, 0.28, 1.05, 0.82, 0.18, 0xf6ddd4, 0xe8d5c8],
      [1.15, 0.65, 0.24, 1.08, 0.86, -0.14, 0xf4c7be, 0xe3cec3],
      [-0.65, -1.35, 0.18, 1.15, 0.88, -0.22, 0xf8e2d8, 0xe6d3c7],
      [-0.6, 0.42, 0.15, 1.18, 0.92, 0.12, 0xf2bfb6, 0xdec7bc],
      [-2.2, -0.75, 0.08, 1.05, 0.88, 0.25, 0xf5cfc6, 0xdcc5b9],
      [-2.05, 1.05, 0.06, 1.02, 0.84, -0.18, 0xefbcb2, 0xd8c1b5],
    ];

    pools.forEach(([ox, oz, elev, prx, prz, rot, brineCol, rimCol], idx) => {
      const px = sx + ox;
      const py = sy + elev;
      const pz = sz + oz;

      // Grounded organic travertine stone-and-earth skirt sinking smoothly below ground so zero gap or cylinder shows.
      const skirt = lathe(
        [
          [1.22, -1.15],
          [1.12, -0.45],
          [1.05, -0.08],
          [1.02, 0.08],
          [0.94, 0.13],
          [0.84, 0.05],
          [0.02, 0.04],
        ],
        10,
        0.1,
        idx * 13 + 5,
      );
      b.add(travertine, at(skirt, px, py, pz, rot, 0, 0, [prx, 1.0, prz]), rimCol, 0.18);

      // Hand-built dry-stone retaining rocks hugging the outer lower berm of the western pools.
      if (ox < 0.2) {
        for (let k = 0; k < 5; k++) {
          const a = Math.PI * 0.45 + (k / 4) * Math.PI * 1.15 + rot;
          b.add(
            stone,
            at(
              blob(0.24 + r() * 0.08, 1, 0.22, 1.6, idx * 7 + k),
              px + Math.cos(a) * prx * 1.03,
              py - 0.18,
              pz + Math.sin(a) * prz * 1.03,
              a,
              0,
              0,
              [1.25, 0.72, 0.95],
            ),
            0x877e71,
            0.16,
          );
        }
      }

      // Frosted pink-white mineral salt crust collar ringing the inner evaporation lip.
      const crust = at(new THREE.TorusGeometry(0.86, 0.075, 6, 14), px, py + 0.095, pz, rot, Math.PI / 2, 0, [prx, prz, 0.55]);
      b.add(plain, crust, 0xf7e8e3, 0.08);

      // Shimmering blush-rose evaporation brine mirror sitting smoothly inside the basin.
      const waterDisk = at(new THREE.CircleGeometry(0.84, 14).rotateX(-Math.PI / 2), px, py + 0.085, pz, rot, 0, 0, [prx, 1, prz]);
      brineGeos.push(paint(waterDisk, brineCol, 0.06, idx + 3));

      // Tiny wooden sluice notch between upper and lower tiers.
      if (idx < 4) {
        b.add(wood, at(plank(0.26, 0.045, 0.16, idx + 19), px - prx * 0.88, py + 0.08, pz + 0.08, rot * 0.4), 0x7b5434, 0.14);
      }

      // Toggleable daily harvestable Andean Pink Salt crystal cones perched along the dry rim ledges.
      for (let m = 0; m < 2; m++) {
        const ang = (m ? 0.55 : -2.25) + idx * 0.45;
        const mx = px + Math.cos(ang) * prx * 0.62;
        const mz = pz + Math.sin(ang) * prz * 0.62;
        moundBuilder.add(
          saltMat,
          at(new THREE.ConeGeometry(0.18 + r() * 0.06, 0.17 + r() * 0.06, 7), mx, py + 0.17, mz, r() * 3),
          m % 2 ? 0xf6c3bc : 0xfce1da,
          0.1,
        );
        moundBuilder.add(
          saltMat,
          at(new THREE.OctahedronGeometry(0.055, 0), mx + 0.04, py + 0.24, mz - 0.03, r() * 3, r() * 2),
          0xf8b2aa,
          0.08,
        );
      }
    });

    this.root.add(new THREE.Mesh(merge(brineGeos), saltWaterMat));
    moundBuilder.build(this.saltMounds);

    // Flagstone raking landing on the east edge beside the pools, with harvest basket, terracotta bowl & wooden salt rake.
    const hx = SALT_HARVEST.x;
    const hz = SALT_HARVEST.z;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.4;
      b.add(stone, at(softBox(0.72, 0.1, 0.54, 0.16, 2, 0.08, i + 40), hx + Math.cos(a) * 0.42, sy + 0.02, hz + Math.sin(a) * 0.36, a * 0.5), 0x998e7c, 0.14);
    }
    const bx = hx + 0.52;
    const bz = hz + 0.45;
    b.add(
      plain,
      at(lathe([[0.02, 0.01], [0.21, 0], [0.27, 0.15], [0.28, 0.28], [0.23, 0.28], [0.2, 0.14], [0.02, 0.1]], 18, 0.04, 8), bx, sy + 0.04, bz),
      0xb6874a,
      0.16,
    );
    b.add(plain, at(blob(0.21, 1, 0.15, 2, 15), bx, sy + 0.28, bz, 0, 0, 0, [1.05, 0.45, 1.05]), 0xf5c5bc, 0.1);
    b.add(clay, at(lathe([[0.02, 0], [0.09, 0], [0.13, 0.07], [0.12, 0.1], [0.09, 0.06], [0.02, 0.05]], 14), bx - 0.36, sy + 0.05, bz + 0.22), 0xa95632);
    b.add(wood, beam(V(bx - 0.32, sy + 0.08, bz - 0.18), V(bx + 0.2, sy + 1.42, bz + 0.1), 0.024, 0.022, { sides: 6 }), 0x8d633c);
    b.add(wood, at(plank(0.42, 0.07, 0.06, 55), bx - 0.32, sy + 0.08, bz - 0.18, 0.4), 0x7d5532);
    OBSTACLES.push({ x: bx, z: bz, r: 0.34 });
  }

  // ---- 4. Cloud-Gate Waystation & Traveler's Postbox ----

  private buildWaystation(
    b: Builder,
    r: () => number,
    wood: THREE.MeshStandardMaterial,
    stone: THREE.MeshStandardMaterial,
    clay: THREE.MeshStandardMaterial,
    plain: THREE.MeshStandardMaterial,
    metal: THREE.MeshStandardMaterial,
    rope: THREE.MeshStandardMaterial,
  ) {
    const wx = WAYSTATION.x;
    const wy = WAYSTATION.y;
    const wz = WAYSTATION.z;
    const hw = WAYSTATION.hw;
    const hd = WAYSTATION.hd;

    // Cantilevered dressed Inca stone platform & deep cliff buttresses plunging into the cloud sea.
    b.add(stone, at(softBox(hw * 2 + 0.35, 0.55, hd * 2 + 0.45, 0.08, 2, 0.05, 61), wx, wy - 0.28, wz), 0x8f8576, 0.16);
    for (const bx of [-hw + 1.1, 0, hw - 1.1]) {
      b.add(stone, at(softBox(1.55, 7.5, 2.2, 0.16, 2, 0.12, bx + 11), wx + bx, wy - 4.0, wz - 0.3), 0x787066, 0.2);
    }
    // Low stone parapet coping along the cloud-facing south, east & west edges.
    for (let x = -hw + 0.4; x <= hw - 0.4; x += 0.92) {
      b.add(stone, at(softBox(0.84, 0.44, 0.38, 0.14, 2, 0.1, x * 4), wx + x, wy + 0.21, wz + hd - 0.12), 0x998f7e, 0.15);
    }
    for (const side of [-1, 1]) {
      for (let z = -hd + 0.5; z <= hd - 0.5; z += 0.92) {
        b.add(stone, at(softBox(0.38, 0.44, 0.84, 0.14, 2, 0.1, z * 4 + side), wx + side * (hw - 0.12), wy + 0.21, wz + z), 0x938978, 0.15);
      }
    }

    // Tall timber-and-stone Lantern Archway framing the foot of the GATE stairs.
    const archZ = GATE.zTop + GATE.len + 0.45;
    const archGlows: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      const px = wx + side * 1.85;
      b.add(stone, at(softBox(0.68, 0.86, 0.68, 0.14, 2, 0.1, side + 8), px, wy + 0.42, archZ), 0x887f70, 0.15);
      b.add(wood, beam(V(px, wy + 0.78, archZ), V(px, wy + 3.25, archZ), 0.115, 0.095, { sides: 8, bow: 0.015 }), 0x6f4a2d, 0.2);
      // Hanging lantern beneath each outer lintel end.
      const lx = px + side * 0.34;
      b.add(rope, beam(V(lx, wy + 3.16, archZ), V(lx, wy + 2.86, archZ), 0.009, 0.009, { sides: 4 }), 0xc5ad7f);
      b.add(plain, at(new THREE.ConeGeometry(0.14, 0.09, 10), lx, wy + 2.86, archZ), 0x6a4026);
      archGlows.push(at(lathe([[0.02, 0], [0.095, 0.04], [0.12, 0.14], [0.075, 0.24], [0.02, 0.26]], 12), lx, wy + 2.58, archZ));
      OBSTACLES.push({ x: px, z: archZ, r: 0.36 });
    }
    // Double timber archway lintel + bright Andean ribbons.
    b.add(wood, beam(V(wx - 2.45, wy + 3.18, archZ), V(wx + 2.45, wy + 3.18, archZ), 0.105, 0.105, { sides: 8 }), 0x7b5233, 0.18);
    b.add(wood, at(plank(4.6, 0.12, 0.56, 33), wx, wy + 3.36, archZ), 0x8d623e, 0.16);
    const ribPal = [TEXTILE.red, TEXTILE.marigold, TEXTILE.turquoise, TEXTILE.magenta, TEXTILE.orange];
    for (let i = 0; i < 9; i++) {
      const rx = wx - 1.45 + (i / 8) * 2.9;
      b.add(plain, at(softBox(0.06, 0.32 + (i % 2) * 0.1, 0.04, 0.2, 1), rx, wy + 2.96, archZ + 0.06, 0, 0, (r() - 0.5) * 0.14), ribPal[i % ribPal.length]!, 0.1);
    }
    this.root.add(new THREE.Mesh(merge(archGlows), this.waystationGlowMat));

    // Carved wooden mule hitching post & coiled rope on the west side.
    const hx = wx - 2.85;
    const hz = wz + 0.55;
    b.add(wood, beam(V(hx, wy - 0.05, hz - 0.65), V(hx, wy + 1.05, hz - 0.65), 0.08, 0.07, { sides: 7 }), 0x785032);
    b.add(wood, beam(V(hx, wy - 0.05, hz + 0.65), V(hx, wy + 1.05, hz + 0.65), 0.08, 0.07, { sides: 7 }), 0x785032);
    b.add(wood, beam(V(hx, wy + 0.92, hz - 0.8), V(hx, wy + 0.92, hz + 0.8), 0.065, 0.065, { sides: 7 }), 0x8c613c);
    b.add(rope, at(new THREE.TorusGeometry(0.14, 0.028, 7, 14), hx + 0.06, wy + 0.82, hz, 0, Math.PI / 2, 0), 0xc7ac78);
    OBSTACLES.push({ x: hx, z: hz, r: 0.36 });

    // Traveler's Postbox on the east side with animated brass signal flag.
    const px = POSTBOX_POS.x;
    const pz = POSTBOX_POS.z;
    b.add(stone, at(softBox(0.46, 0.22, 0.46, 0.15, 2), px, wy + 0.08, pz), 0x8d8373);
    b.add(wood, beam(V(px, wy + 0.14, pz), V(px, wy + 1.08, pz), 0.08, 0.072, { sides: 8 }), 0x70492c, 0.18);
    // Crimson-painted timber mailbox body with pitched cedar gable roof & brass slot.
    b.add(clay, at(softBox(0.56, 0.42, 0.46, 0.08, 2, 0.04, 17), px, wy + 1.28, pz, -0.32), 0xa82e3b, 0.14);
    b.add(wood, at(plank(0.68, 0.07, 0.34, 81), px - 0.06, wy + 1.54, pz - 0.11, -0.32, 0.38, 0), 0x784e2e, 0.14);
    b.add(wood, at(plank(0.68, 0.07, 0.34, 82), px + 0.06, wy + 1.54, pz + 0.11, -0.32, -0.38, 0), 0x784e2e, 0.14);
    b.add(metal, at(softBox(0.24, 0.055, 0.04, 0.04), px - 0.08, wy + 1.32, pz + 0.23, -0.32), 0xdca840, 0.1);
    OBSTACLES.push({ x: px, z: pz, r: 0.38 });

    // Animated brass mail flag pivoted on the side of the postbox.
    this.mailFlag.position.set(px + 0.28, wy + 1.24, pz + 0.08);
    this.mailFlag.rotation.y = -0.32;
    const fb = new Builder();
    fb.add(metal, beam(V(0, 0, 0), V(0, 0.34, 0), 0.015, 0.014, { sides: 6 }), 0xdca840);
    fb.add(plain, at(softBox(0.18, 0.12, 0.025, 0.15, 1), 0.09, 0.29, 0), TEXTILE.marigold, 0.1);
    fb.build(this.mailFlag);
  }

  // ---- 5. Sun-Warmed Stone Hollow / Greenhouse Alcove ----

  private buildStoneHollow(
    b: Builder,
    r: () => number,
    wood: THREE.MeshStandardMaterial,
    basalt: THREE.MeshStandardMaterial,
    clay: THREE.MeshStandardMaterial,
    rope: THREE.MeshStandardMaterial,
  ) {
    const hx = HOLLOW.x;
    const hy = HOLLOW.y;
    const hz = HOLLOW.z;

    // Curved horseshoe heat-retaining dark volcanic basalt wall wrapping North (-Z) and East (+X) of bed 'hollow'.
    const wallBlocks = 14;
    for (let i = 0; i < wallBlocks; i++) {
      const t = i / (wallBlocks - 1);
      // Angle sweeps from north-west (-2.28 rad) around north (-PI/2) to east-south (+0.28 rad).
      const a = -2.28 + t * 2.56;
      const rx = 2.38;
      const rz = 1.98;
      const wx = hx + Math.cos(a) * rx;
      const wz = hz + Math.sin(a) * rz;
      const rot = -a + Math.PI / 2;
      const h = 1.35 + Math.sin(t * Math.PI) * 0.45;
      for (let row = 0; row < 3; row++) {
        const rh = h / 3;
        b.add(
          basalt,
          at(softBox(0.68, rh + 0.04, 0.42, 0.16, 2, 0.16, i * 3 + row), wx, hy + rh * (row + 0.5) - 0.04, wz, rot),
          row === 0 ? 0x45403d : row === 1 ? 0x524c48 : 0x5d5651,
          0.14,
        );
      }
    }

    // Four arched cedar ribs spanning from the back wall overhead, supporting a warm golden reed solar canopy.
    for (let i = 0; i < 4; i++) {
      const x = hx - 1.45 + i * 0.98;
      const pts = [
        V(x, hy + 1.55, hz - 1.85),
        V(x, hy + 2.32, hz - 0.95),
        V(x, hy + 2.52, hz + 0.15),
        V(x, hy + 2.24, hz + 1.15),
      ];
      b.add(wood, tube(pts, 0.052, 12, 6), 0x7c5332, 0.18);
    }
    // Transverse purlins & woven reed-slat sun canopy (spaced strips so warm sunlight filters onto the 4 plots).
    for (const [yOff, zOff] of [[2.22, -1.05], [2.46, -0.3], [2.46, 0.45], [2.26, 1.05]] as const) {
      b.add(wood, beam(V(hx - 1.75, hy + yOff, hz + zOff), V(hx + 1.85, hy + yOff, hz + zOff), 0.036, 0.036, { sides: 6 }), 0x895e3a);
      b.add(rope, at(plank(3.55, 0.035, 0.34, Math.round(zOff * 20)), hx + 0.05, hy + yOff + 0.04, hz + zOff, 0, zOff * 0.12, 0), 0xd4b262, 0.22);
    }

    // Two slender cedar support posts on the open south-east & south-west corners outside the plots.
    for (const px of [hx - 1.72, hx + 1.82]) {
      b.add(wood, beam(V(px, hy - 0.05, hz + 1.18), V(px, hy + 2.26, hz + 1.18), 0.055, 0.046, { sides: 6 }), 0x744c2e);
    }

    // Terracotta thermal water jars tucked against the curved volcanic wall to radiate warmth overnight.
    for (let i = 0; i < 3; i++) {
      const a = -1.65 + i * 0.72;
      const jx = hx + Math.cos(a) * 1.92;
      const jz = hz + Math.sin(a) * 1.54;
      b.add(
        clay,
        at(lathe([[0.02, 0], [0.13, 0], [0.21, 0.16], [0.19, 0.34], [0.11, 0.44], [0.13, 0.49], [0.02, 0.46]], 16, 0.04, i + 7), jx, hy, jz),
        i === 1 ? 0xb85a32 : 0xa54d2b,
        0.16,
      );
    }

    // Climbing scarlet cantuta blossoms draping over the east arch.
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const cx = hx + 1.82 + (r() - 0.5) * 0.22;
      const cy = hy + 0.65 + t * 1.65;
      const cz = hz + 1.15 - t * 0.55 + (r() - 0.5) * 0.2;
      b.add(stillLeaf, at(blob(0.16, 1, 0.25, 2, i + 100), cx, cy, cz), 0x457535, 0.2);
      if (i % 2 === 0) {
        b.add(clay, at(new THREE.SphereGeometry(0.055, 6, 5), cx + 0.06, cy - 0.03, cz + 0.05), 0xd8285c);
      }
    }
  }

  // ---- 6. The Intihuatana Summit Crest ----

  private buildSummitCrest(
    b: Builder,
    r: () => number,
    wood: THREE.MeshStandardMaterial,
    stone: THREE.MeshStandardMaterial,
    basalt: THREE.MeshStandardMaterial,
    plain: THREE.MeshStandardMaterial,
  ) {
    // 14 carved granite summit steps ascending from Level 7 to the Intihuatana Summit Crest.
    const steps = 14;
    const zBot = SUMMIT_STAIR.zBot;
    const zTop = SUMMIT_STAIR.zTop;
    const rise = (SUMMIT_STAIR.high - SUMMIT_STAIR.low) / steps;
    const run = (zBot - zTop) / steps;

    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const y = SUMMIT_STAIR.low + t * (SUMMIT_STAIR.high - SUMMIT_STAIR.low);
      const z = zBot - t * (zBot - zTop);
      b.add(
        stone,
        at(softBox(SUMMIT_STAIR.w + 0.14, rise + 0.45, run + 0.14, 0.12, 2, 0.08, i + 150), SUMMIT_STAIR.x, y - 0.22, z),
        i % 2 ? 0x988f80 : 0x8a8173,
        0.16,
      );
      // Flanking granite curb stones.
      for (const side of [-1, 1]) {
        b.add(
          stone,
          at(softBox(0.32, rise + 0.58, run + 0.14, 0.14, 2, 0.1, i * 2 + side), SUMMIT_STAIR.x + side * (SUMMIT_STAIR.w / 2 + 0.14), y - 0.1, z),
          0x7c7469,
          0.16,
        );
      }
    }
    // Solid stone foundation wedge & collision boxes for the summit stair curbs.
    {
      const len = zBot - zTop;
      const g = new THREE.BoxGeometry(SUMMIT_STAIR.w + 0.68, 0.1, len + 0.4);
      at(g, SUMMIT_STAIR.x, 0, 0);
      const p = g.attributes.position!;
      for (let i = 0; i < p.count; i++) {
        const t = p.getZ(i) / (len + 0.4) + 0.5;
        p.setZ(i, zTop - 0.2 + t * (len + 0.4));
        const topY = SUMMIT_STAIR.low + (1 - clamp(t)) * (SUMMIT_STAIR.high - SUMMIT_STAIR.low) - 0.12;
        p.setY(i, p.getY(i) > 0 ? topY : SUMMIT_STAIR.low - 2.2);
      }
      g.computeVertexNormals();
      b.add(basalt, g, 0x6c655c, 0.14);
      const zMid = (zBot + zTop) / 2;
      const hd = len / 2 + 0.04;
      for (const side of [-1, 1]) {
        BOXES.push({ x: SUMMIT_STAIR.x + side * (SUMMIT_STAIR.w / 2 + 0.14), z: zMid, hw: 0.18, hd, stair: true });
      }
    }

    // Slender prayer-pennant poles greeting climbers at the base & top of the summit stair.
    const flagColors = [TEXTILE.marigold, TEXTILE.red, TEXTILE.turquoise, TEXTILE.cream];
    const poleSpots: [number, number, number][] = [
      [SUMMIT_STAIR.x - 1.32, SUMMIT_STAIR.low, zBot],
      [SUMMIT_STAIR.x + 1.32, SUMMIT_STAIR.low, zBot],
      [SUMMIT_STAIR.x - 1.38, SUMMIT_STAIR.high, zTop - 0.15],
      [SUMMIT_STAIR.x + 1.38, SUMMIT_STAIR.high, zTop - 0.15],
    ];
    poleSpots.forEach(([px, py, pz], idx) => {
      b.add(wood, beam(V(px, py - 0.05, pz), V(px, py + 1.95, pz), 0.036, 0.025, { sides: 6 }), 0x765031);
      b.add(plain, at(softBox(0.46, 0.22, 0.025, 0.15, 1), px + (idx % 2 ? -0.24 : 0.24), py + 1.72, pz), flagColors[idx % flagColors.length]!, 0.1);
    });

    // Craggy summit peak pedestal & flat dressed Inca stone plaza.
    const ix = INTIHUATANA.x;
    const iy = INTIHUATANA.y;
    const iz = INTIHUATANA.z;

    const peakBase = lathe(
      [
        [6.5, -5.8],
        [5.4, -3.2],
        [4.7, -1.1],
        [4.45, -0.05],
      ],
      26,
      0.14,
      88,
    );
    b.add(basalt, at(peakBase, ix, iy, iz, 0, 0, 0, [1.0, 1.0, INTIHUATANA.rz / INTIHUATANA.rx]), 0x746d64, 0.22);
    b.add(
      stone,
      at(new THREE.CylinderGeometry(INTIHUATANA.rx, INTIHUATANA.rx + 0.15, 0.2, 28), ix, iy - 0.09, iz, 0, 0, 0, [1, 1, INTIHUATANA.rz / INTIHUATANA.rx]),
      0x999081,
      0.16,
    );

    // Circular carved stone rim blocks around the crest (leaving the south stair approach open).
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      if (Math.sin(a) > 0.72 && Math.abs(Math.cos(a)) < 0.45) continue;
      const rx = ix + Math.cos(a) * (INTIHUATANA.rx - 0.22);
      const rz = iz + Math.sin(a) * (INTIHUATANA.rz - 0.22);
      b.add(stone, at(softBox(0.75, 0.34, 0.44, 0.16, 2, 0.12, i + 200), rx, iy + 0.14, rz, -a + Math.PI / 2), 0x867e71, 0.16);
    }

    // Iconic multi-tiered carved granite Intihuatana Sun-Stone ("Hitching Post of the Sun").
    const sx = SUN_STONE_POS.x;
    const sz = SUN_STONE_POS.z;
    // Lower hexagonal sculpted base & stepped cardinal terraces.
    b.add(basalt, at(new THREE.CylinderGeometry(0.95, 1.15, 0.42, 8), sx, iy + 0.2, sz, Math.PI / 8), 0x837b70, 0.14);
    b.add(stone, at(softBox(1.38, 0.36, 1.12, 0.12, 2, 0.06, 210), sx, iy + 0.56, sz, 0.12), 0x978e80, 0.12);
    b.add(stone, at(softBox(0.94, 0.28, 0.82, 0.1, 2, 0.05, 211), sx - 0.08, iy + 0.85, sz - 0.04, 0.12), 0xa3998b, 0.12);
    // Iconic tapered rectangular gnomon pillar leaning subtly toward the solstice noon sun.
    b.add(stone, at(softBox(0.32, 0.72, 0.28, 0.08, 2, 0.04, 212), sx - 0.06, iy + 1.32, sz - 0.04, 0.12, 0.06, -0.04), 0xafa596, 0.1);
    // Carved side offering shelf & solar ring inlay.
    b.add(stone, at(softBox(0.46, 0.22, 0.42, 0.12, 2), sx + 0.52, iy + 0.62, sz + 0.18, 0.12), 0x8f8678, 0.12);
    const inlayGeos: THREE.BufferGeometry[] = [
      at(new THREE.TorusGeometry(0.42, 0.022, 8, 24), sx - 0.06, iy + 1.0, sz - 0.04, Math.PI / 2, 0, 0),
      at(new THREE.OctahedronGeometry(0.085, 0), sx - 0.06, iy + 1.74, sz - 0.04),
    ];
    this.root.add(new THREE.Mesh(merge(inlayGeos), this.sunStoneGlowMat));
    OBSTACLES.push({ x: sx, z: sz, r: 0.94 });

    // Overhead Celestial Llama (Yacana) night-sky constellation high above the summit crest.
    const cx = ix;
    const cy = iy + 12.2;
    const cz = iz - 10.5;
    // Star nodes sketching the Andean Celestial Llama & baby llama walking across the dark sky.
    const stars: THREE.Vector3[] = [
      V(cx - 5.2, cy + 2.6, cz - 1.2), // 0: nose
      V(cx - 3.9, cy + 3.4, cz - 0.8), // 1: head / Alpha Centauri eye
      V(cx - 4.1, cy + 4.5, cz - 0.6), // 2: ear tip
      V(cx - 2.6, cy + 1.8, cz - 0.4), // 3: neck
      V(cx - 1.5, cy + 0.4, cz + 0.0), // 4: chest
      V(cx + 0.6, cy + 0.9, cz + 0.2), // 5: back
      V(cx + 2.8, cy + 0.6, cz + 0.0), // 6: rump
      V(cx + 4.1, cy + 1.2, cz - 0.4), // 7: tail
      V(cx - 1.9, cy - 2.1, cz + 0.3), // 8: front foot
      V(cx - 0.4, cy - 1.8, cz + 0.2), // 9: second front foot
      V(cx + 1.8, cy - 2.1, cz + 0.1), // 10: hind knee
      V(cx + 3.1, cy - 2.4, cz - 0.2), // 11: hind foot
      // Baby llama walking beneath her
      V(cx + 0.2, cy - 0.6, cz + 0.8), // 12: cria head
      V(cx + 0.9, cy - 1.3, cz + 0.8), // 13: cria body
      V(cx + 1.5, cy - 2.2, cz + 0.7), // 14: cria hind
    ];
    const edges: [number, number][] = [
      [0, 1], [1, 2], [1, 3], [3, 4], [4, 5], [5, 6], [6, 7],
      [4, 8], [4, 9], [6, 10], [10, 11],
      [12, 13], [13, 14],
    ];
    const linePos: number[] = [];
    for (const [ia, ib] of edges) {
      const a = stars[ia]!;
      const c = stars[ib]!;
      linePos.push(a.x, a.y, a.z, c.x, c.y, c.z);
    }
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
    this.constellation.add(new THREE.LineSegments(lineGeo, this.constellationLineMat));

    const starPos: number[] = [];
    for (const st of stars) starPos.push(st.x, st.y, st.z);
    for (let k = 0; k < 22; k++) {
      starPos.push(cx + (r() - 0.5) * 14, cy + (r() - 0.5) * 7.5, cz + (r() - 0.5) * 4);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    this.constellation.add(new THREE.Points(starGeo, this.constellationStarMat));
  }

  /** Syncs woven cushion textiles across the Courtyard and Sky-Spur Pavilion with kitchen decor. */
  setTextile(style: DecorState['textile']) {
    if (style === this.textileStyle) return;
    this.textileStyle = style;
    const prev = this.clothMat.map;
    this.clothMat.map = textileTexture(63, 0.42, TEXTILE_PALETTES[style]);
    this.clothMat.needsUpdate = true;
    prev?.dispose();
  }

  /** Updates harvestable fruits, salt crystal mounds, postbox flag, and summit attunement state. */
  sync(s: GameState) {
    this.lucumaFruits.visible = s.groveDay < s.day;
    this.saltMounds.visible = s.saltDay < s.day;
    this.mailUnread = s.mailDay < s.day || s.inbox.some((m) => !m.read);
    this.attunedToday = s.crestDay >= s.day;
  }

  /** Zero-GC per-frame animation for the courtyard firepit, postbox flag, lanterns, and summit constellation. */
  update(dt: number, time: number, night: number, fireStoked: boolean, par: Particles) {
    // 1. Courtyard firepit flames, embers & warm light (always lit gently at dusk/night, brighter when stoked).
    const fireLevel = clamp(night * 0.85 + (fireStoked ? 0.65 : 0.18), 0, 1.35);
    const flicker = 0.88 + Math.sin(time * 7.3) * 0.08 + Math.sin(time * 13.7) * 0.05;
    this.flameMat.uniforms.t!.value = time * 1.15;
    this.flameMat.uniforms.k!.value = fireLevel;
    this.flamesGroup.visible = fireLevel > 0.05;
    this.flamesGroup.scale.setScalar(0.85 + (fireStoked ? 0.25 : 0) + Math.sin(time * 5.2) * 0.04);
    this.emberMat.emissiveIntensity = fireLevel * 2.1 * flicker;
    this.fireLight.intensity = fireLevel * 3.8 * flicker;

    // 2. Courtyard & Waystation warm lantern glows.
    const lamp = clamp(night * 1.35, 0, 1);
    this.courtyardGlowMat.emissiveIntensity = lamp * (2.2 + (fireStoked ? 0.45 : 0));
    this.waystationGlowMat.emissiveIntensity = 0.4 + lamp * 2.1;

    // 3. Animated brass postbox flag (upright when unread mail awaits, folded down once checked).
    const targetFlag = this.mailUnread ? 0 : -Math.PI / 2;
    this.mailAngle = damp(this.mailAngle, targetFlag, 7, dt);
    this.mailFlag.rotation.z = this.mailAngle + (this.mailUnread ? Math.sin(time * 3.2) * 0.04 : 0);

    // 4. Intihuatana Sun-Stone glow & overhead Celestial Llama constellation.
    const starVis = clamp((night - 0.28) * 1.6 + (this.attunedToday ? 0.35 : 0), 0, 1);
    this.constellation.visible = starVis > 0.01;
    this.constellationLineMat.opacity = starVis * (0.42 + Math.sin(time * 1.3) * 0.08);
    this.constellationStarMat.opacity = starVis * (0.85 + Math.sin(time * 2.1) * 0.12);
    this.sunStoneGlowMat.emissiveIntensity = (this.attunedToday ? 1.85 : 0.35 + night * 0.8) * (0.9 + Math.sin(time * 1.9) * 0.1);

    // 5. Gentle rising sparks above the courtyard firepit.
    this.emberTimer += dt;
    if (this.emberTimer > 0.22) {
      this.emberTimer = 0;
      if (fireLevel > 0.35 && Math.random() < (fireStoked ? 0.85 : 0.42)) {
        TMP_POS.set(COURTYARD.x + (Math.random() - 0.5) * 0.34, COURTYARD.y + 0.45, COURTYARD.z + (Math.random() - 0.5) * 0.34);
        TMP_VEL.set((Math.random() - 0.5) * 0.22, 0.72 + Math.random() * 0.35, (Math.random() - 0.5) * 0.22);
        par.emit({
          pos: TMP_POS,
          spread: 0.08,
          size: 0.024,
          kind: 2,
          alpha: 0.95,
          life: 1.65,
          color: 0xffa64a,
          vel: TMP_VEL,
          drag: 0.45,
        });
      }
      if (this.attunedToday && Math.random() < 0.32) {
        TMP_POS.set(SUN_STONE_POS.x + (Math.random() - 0.5) * 0.9, SUN_STONE_POS.y + 1.15, SUN_STONE_POS.z + (Math.random() - 0.5) * 0.9);
        TMP_VEL.set(0, 0.32 + Math.random() * 0.25, 0);
        par.emit({
          pos: TMP_POS,
          spread: 0.12,
          size: 0.028,
          kind: 2,
          alpha: 0.85,
          life: 2.2,
          color: 0xffe490,
          vel: TMP_VEL,
          drag: 0.5,
        });
      }
    }
  }
}
