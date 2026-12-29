import * as THREE from 'three';
import { CRITTERS, LOST_ITEMS, type Critter } from '../content';
import { clamp, damp, lerp, TAU } from '../core/math';
import type { GameState, NeighborFavor } from '../game/state';
import { at, beam, blob, lathe, merge, paint, softBox } from './geo';
import {
  COURTYARD,
  groundAt,
  HOLLOW,
  INTIHUATANA,
  KITCHEN,
  SALT_PANS,
  SKY_SPUR,
  SPRING,
  WAYSTATION,
  zAt,
} from './layout';
import { surf, TEXTILE_PALETTES, textileTexture } from './materials';

export type EmoteKind = 'heart' | 'music' | 'sparkle' | 'idea';

export const CARAVAN_POS = new THREE.Vector3(WAYSTATION.x - 1.55, WAYSTATION.y, WAYSTATION.z + 0.8);

export interface ActiveCritter {
  def: Critter;
  root: THREE.Group;
  wingL?: THREE.Object3D;
  wingR?: THREE.Object3D;
  glow?: THREE.MeshStandardMaterial;
  home: THREE.Vector3;
  pos: THREE.Vector3;
  radius: number;
  height: number;
  phase: number;
  speed: number;
}

interface EmoteInstance {
  sprite: THREE.Sprite;
  age: number;
  life: number;
  startY: number;
}

interface SkyLantern {
  mesh: THREE.Group;
  baseX: number;
  baseZ: number;
  y: number;
  speed: number;
  phase: number;
  drift: number;
}

interface SanctuaryJar {
  id: string;
  glass: THREE.Mesh;
  bug: THREE.Group;
  glowMat: THREE.MeshStandardMaterial;
  phase: number;
  lit: boolean;
}

const _v = new THREE.Vector3();

/** Creates a procedural woven Andean rain umbrella attached to a guest's root for Misty Showers. */
export function attachUmbrella(guestRoot: THREE.Object3D, show: boolean, seed = 11) {
  let umb = guestRoot.getObjectByName('rain-umbrella') as THREE.Group | undefined;
  if (!show) {
    if (umb) umb.visible = false;
    return;
  }
  if (!umb) {
    umb = new THREE.Group();
    umb.name = 'rain-umbrella';
    // Position gently over the guest's right shoulder so it clears tall hats without clipping the face.
    umb.position.set(0.24, 1.38, 0.04);
    umb.rotation.set(0.08, 0, -0.14);

    const palKeys: (keyof typeof TEXTILE_PALETTES)[] = ['cochineal', 'turquoise', 'marigold', 'indigo', 'festival'];
    const pal = TEXTILE_PALETTES[palKeys[Math.abs(seed) % palKeys.length]!]!;
    const tex = textileTexture(seed * 17 + 5, 0.4, pal);
    tex.repeat.set(3, 1.4);
    const canopyMat = surf({ kind: 'cloth', color: 0xffffff, map: tex, bump: 0.45, scale: 2, side: THREE.DoubleSide });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x734b2c, roughness: 0.86 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xdfae44, metalness: 0.68, roughness: 0.3 });

    // Wooden handle + brass finial tip.
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.96, 8), woodMat);
    pole.position.y = 0.02;
    umb.add(pole);
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.012, 6, 12, Math.PI), woodMat);
    hook.position.set(0.036, -0.45, 0);
    hook.rotation.z = Math.PI;
    umb.add(hook);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.09, 8), brassMat);
    tip.position.y = 0.66;
    umb.add(tip);

    // Scalloped woven parasol dome.
    const domeGeo = new THREE.ConeGeometry(0.54, 0.24, 12, 3, true);
    const dp = domeGeo.attributes.position!;
    for (let i = 0; i < dp.count; i++) {
      const x = dp.getX(i);
      const y = dp.getY(i);
      const z = dp.getZ(i);
      const r = Math.hypot(x, z) / 0.54;
      const a = Math.atan2(z, x);
      const curve = Math.sin(r * Math.PI * 0.5) * 0.075;
      const scallop = Math.cos(a * 6) * 0.018 * r;
      dp.setXYZ(i, x, y + curve + scallop, z);
    }
    domeGeo.computeVertexNormals();
    const dome = new THREE.Mesh(domeGeo, canopyMat);
    dome.position.y = 0.51;
    dome.castShadow = true;
    umb.add(dome);

    guestRoot.add(umb);
  }
  umb.visible = true;
}

/** Draws a crisp, cozy hand-painted emote badge texture for floating 3D reactions. */
function emoteTexture(kind: EmoteKind): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 128, 128);

  // Soft parchment speech-bubble medallion behind the icon.
  g.save();
  g.fillStyle = 'rgba(252, 244, 224, 0.94)';
  g.strokeStyle = 'rgba(72, 46, 28, 0.85)';
  g.lineWidth = 5;
  g.beginPath();
  g.arc(64, 60, 44, 0, TAU);
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(52, 99);
  g.lineTo(64, 118);
  g.lineTo(76, 99);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();

  g.save();
  g.translate(64, 60);
  if (kind === 'heart') {
    g.fillStyle = '#d63358';
    g.beginPath();
    g.moveTo(0, 22);
    g.bezierCurveTo(-28, 6, -32, -18, -14, -22);
    g.bezierCurveTo(-4, -24, 0, -14, 0, -10);
    g.bezierCurveTo(0, -14, 4, -24, 14, -22);
    g.bezierCurveTo(32, -18, 28, 6, 0, 22);
    g.fill();
    g.fillStyle = 'rgba(255,235,230,0.65)';
    g.beginPath();
    g.arc(-11, -9, 5, 0, TAU);
    g.fill();
  } else if (kind === 'music') {
    g.fillStyle = '#246b78';
    g.strokeStyle = '#246b78';
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-10, 14);
    g.lineTo(-10, -18);
    g.lineTo(18, -24);
    g.lineTo(18, 8);
    g.stroke();
    g.beginPath();
    g.ellipse(-16, 15, 9, 7, -0.35, 0, TAU);
    g.ellipse(12, 9, 9, 7, -0.35, 0, TAU);
    g.fill();
  } else if (kind === 'sparkle') {
    g.fillStyle = '#e59c1e';
    const star = (ox: number, oy: number, r: number) => {
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        const rad = i % 2 === 0 ? r : r * 0.34;
        if (i === 0) g.moveTo(ox + Math.cos(a) * rad, oy + Math.sin(a) * rad);
        else g.lineTo(ox + Math.cos(a) * rad, oy + Math.sin(a) * rad);
      }
      g.closePath();
      g.fill();
    };
    star(-4, 2, 24);
    g.fillStyle = '#f5c74c';
    star(18, -16, 11);
  } else {
    // idea / exclamation sparkle
    g.fillStyle = '#d9721e';
    g.beginPath();
    g.arc(0, -8, 16, 0, TAU);
    g.fill();
    g.fillStyle = '#f7d972';
    g.beginPath();
    g.arc(0, -10, 9, 0, TAU);
    g.fill();
    g.fillStyle = '#6c4932';
    g.fillRect(-7, 10, 14, 10);
    g.strokeStyle = '#e89c24';
    g.lineWidth = 4;
    g.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI * 0.85 + (i / 4) * Math.PI * 0.7;
      g.beginPath();
      g.moveTo(Math.cos(a) * 21, -8 + Math.sin(a) * 21);
      g.lineTo(Math.cos(a) * 29, -8 + Math.sin(a) * 29);
      g.stroke();
    }
  }
  g.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Builds a lightweight procedural 3D highland critter with articulated wings or glowing tail. */
function buildCritterMesh(def: Critter): {
  root: THREE.Group;
  wingL?: THREE.Object3D;
  wingR?: THREE.Object3D;
  glow?: THREE.MeshStandardMaterial;
} {
  const root = new THREE.Group();
  const colA = new THREE.Color(def.colorA);
  const colB = new THREE.Color(def.colorB);
  const matA = new THREE.MeshStandardMaterial({ color: colA, roughness: 0.45, side: THREE.DoubleSide });
  const matB = new THREE.MeshStandardMaterial({ color: colB, roughness: 0.4, side: THREE.DoubleSide });
  const dark = new THREE.MeshStandardMaterial({ color: 0x261c18, roughness: 0.65 });

  if (def.kind === 'butterfly' || def.kind === 'moth') {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.08, 4, 8), dark);
    body.rotation.x = Math.PI / 2;
    root.add(body);

    const mkWing = (s: number) => {
      const g = new THREE.Group();
      const upper = new THREE.Mesh(new THREE.CircleGeometry(def.kind === 'moth' ? 0.13 : 0.115, 10), matA);
      upper.position.set(s * 0.095, 0, -0.025);
      upper.rotation.x = -Math.PI / 2;
      upper.scale.set(1.15, 0.88, 1);
      g.add(upper);
      const lower = new THREE.Mesh(new THREE.CircleGeometry(def.kind === 'moth' ? 0.09 : 0.08, 9), matB);
      lower.position.set(s * 0.068, 0.002, 0.065);
      lower.rotation.x = -Math.PI / 2;
      lower.scale.set(0.9, def.kind === 'moth' ? 1.55 : 1.05, 1);
      g.add(lower);
      return g;
    };
    const wingL = mkWing(-1);
    const wingR = mkWing(1);
    root.add(wingL, wingR);
    if (def.kind === 'moth') {
      matA.emissive.copy(colA);
      matA.emissiveIntensity = 0.55;
      matB.emissive.copy(colB);
      matB.emissiveIntensity = 0.45;
    }
    return { root, wingL, wingR };
  }

  if (def.kind === 'dragonfly') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.007, 0.22, 7), matA);
    body.rotation.x = Math.PI / 2;
    root.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), matB);
    head.position.z = -0.115;
    root.add(head);
    const wMat = new THREE.MeshStandardMaterial({ color: colB, transparent: true, opacity: 0.72, roughness: 0.2, side: THREE.DoubleSide });
    const mkWing = (s: number) => {
      const g = new THREE.Group();
      for (const z of [-0.03, 0.02]) {
        const w = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.045), wMat);
        w.position.set(s * 0.11, 0, z);
        w.rotation.x = -Math.PI / 2;
        g.add(w);
      }
      return g;
    };
    const wingL = mkWing(-1);
    const wingR = mkWing(1);
    root.add(wingL, wingR);
    return { root, wingL, wingR };
  }

  if (def.kind === 'hummingbird') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), matB);
    body.scale.set(0.85, 0.85, 1.45);
    root.add(body);
    const throat = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 6), matA);
    throat.position.set(0, 0.015, -0.055);
    root.add(throat);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.095, 5), dark);
    beak.rotation.x = -Math.PI / 2;
    beak.position.set(0, 0.015, -0.13);
    root.add(beak);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.09, 5), matB);
    tail.rotation.x = Math.PI / 2 + 0.15;
    tail.position.set(0, -0.01, 0.1);
    root.add(tail);
    const mkWing = (s: number) => {
      const g = new THREE.Group();
      const w = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.055), matB);
      w.position.set(s * 0.08, 0.01, 0);
      w.rotation.x = -Math.PI / 2;
      g.add(w);
      return g;
    };
    const wingL = mkWing(-1);
    const wingR = mkWing(1);
    root.add(wingL, wingR);
    return { root, wingL, wingR };
  }

  if (def.kind === 'firefly') {
    const glow = new THREE.MeshStandardMaterial({
      color: colB,
      emissive: colA,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), glow);
    root.add(bulb);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), dark);
    head.position.set(0, 0.01, -0.042);
    root.add(head);
    const wingL = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.035), matB);
    wingL.position.set(-0.045, 0.02, -0.01);
    wingL.rotation.x = -Math.PI / 2;
    const wingR = wingL.clone();
    wingR.position.x = 0.045;
    root.add(wingL, wingR);
    return { root, wingL, wingR, glow };
  }

  // Jewel Beetle & Quinoa Cicada: metallic iridescent dome + subtle golden shimmer.
  const shellMat = new THREE.MeshStandardMaterial({
    color: colA,
    metalness: 0.55,
    roughness: 0.24,
    emissive: colB,
    emissiveIntensity: 0.18,
  });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), shellMat);
  shell.scale.set(0.85, 0.58, 1.35);
  root.add(shell);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.01, 6, 14), matB);
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(0.85, 1.32, 1);
  root.add(rim);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 6), dark);
  head.position.set(0, -0.005, -0.088);
  root.add(head);
  if (def.kind === 'cicada') {
    const wMat = new THREE.MeshStandardMaterial({ color: colB, transparent: true, opacity: 0.65, roughness: 0.25, side: THREE.DoubleSide });
    const wingL = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.045), wMat);
    wingL.position.set(-0.06, 0.025, 0.01);
    wingL.rotation.set(-Math.PI / 2, 0, -0.25);
    const wingR = wingL.clone();
    wingR.position.x = 0.06;
    wingR.rotation.z = 0.25;
    root.add(wingL, wingR);
    return { root, wingL, wingR };
  }
  return { root };
}

/** Habitat anchor points across the ridge for each of the 8 highland critter species. */
function habitatFor(id: string): { x: number; z: number; radius: number; height: number } {
  switch (id) {
    case 'cloud-morpho':
      return { x: -6.5, z: zAt(17.5, -6.5), radius: 2.8, height: 1.05 };
    case 'cantuta-swallowtail':
      return { x: KITCHEN.x + 2.8, z: KITCHEN.z + 3.4, radius: 2.3, height: 1.15 };
    case 'spring-darner':
      return { x: SPRING.x + 1.8, z: SPRING.z + 1.1, radius: 2.5, height: 0.95 };
    case 'jewel-beetle':
      return { x: HOLLOW.x - 1.2, z: HOLLOW.z + 1.8, radius: 1.2, height: 0.26 };
    case 'sun-hummingbird':
      return { x: SKY_SPUR.x - 0.6, z: SKY_SPUR.z + 1.0, radius: 2.2, height: 1.35 };
    case 'lantern-firefly':
      return { x: COURTYARD.x - 0.3, z: COURTYARD.z + 0.6, radius: 2.6, height: 1.15 };
    case 'starlight-moth':
      return { x: INTIHUATANA.x + 0.8, z: INTIHUATANA.z + 1.2, radius: 2.4, height: 1.3 };
    case 'quinoa-cicada':
      return { x: SKY_SPUR.x - 2.2, z: SKY_SPUR.z - 1.2, radius: 1.7, height: 1.05 };
    default:
      return { x: 0, z: zAt(10, 0), radius: 2.2, height: 1.0 };
  }
}

/**
 * Living highland layer:
 * - Animated 3D critters & 8 glowing Critter Sanctuary Jars
 * - Traveling Llama Caravan merchant at Cloud-Gate Waystation
 * - 22 Floating Lantern Festival sky lanterns
 * - Glowing lost-item prop for daytime neighbor favors
 * - Floating billboarded 3D reaction emotes
 */
export class LivingWorld {
  readonly root = new THREE.Group();
  readonly critters: ActiveCritter[] = [];

  private critterGroup = new THREE.Group();
  private jarsGroup = new THREE.Group();
  private jars: SanctuaryJar[] = [];
  private caravanGroup = new THREE.Group();
  private caravanLlamaHead = new THREE.Group();
  private caravanFlag!: THREE.Mesh;
  private caravanLampMat!: THREE.MeshStandardMaterial;
  private caravanLight!: THREE.PointLight;
  private festivalGroup = new THREE.Group();
  private lanterns: SkyLantern[] = [];
  private lanternMat!: THREE.MeshStandardMaterial;
  private lostGroup = new THREE.Group();
  private lostHaloMat!: THREE.MeshBasicMaterial;
  private lostKey = '';
  private emoteGroup = new THREE.Group();
  private emotes: EmoteInstance[] = [];
  private emoteTex: Record<EmoteKind, THREE.CanvasTexture>;

  private activePeriod: 'day' | 'night' | '' = '';
  private respawns = new Map<string, number>();

  constructor() {
    this.root.add(this.critterGroup, this.jarsGroup, this.caravanGroup, this.festivalGroup, this.lostGroup, this.emoteGroup);

    this.emoteTex = {
      heart: emoteTexture('heart'),
      music: emoteTexture('music'),
      sparkle: emoteTexture('sparkle'),
      idea: emoteTexture('idea'),
    };

    this.buildSanctuaryJars();
    this.buildCaravan();
    this.buildFestivalLanterns();
  }

  private buildSanctuaryJars() {
    // 4 jars perched on the Courtyard stone parapet + 4 along the Kitchen front-right stone rail.
    const spots: THREE.Vector3[] = [
      new THREE.Vector3(COURTYARD.x - 2.6, COURTYARD.y + 0.02, COURTYARD.z - 2.3),
      new THREE.Vector3(COURTYARD.x - 1.9, COURTYARD.y + 0.02, COURTYARD.z - 2.65),
      new THREE.Vector3(COURTYARD.x + 1.9, COURTYARD.y + 0.02, COURTYARD.z - 2.55),
      new THREE.Vector3(COURTYARD.x + 2.55, COURTYARD.y + 0.02, COURTYARD.z - 2.15),
      new THREE.Vector3(KITCHEN.x + 4.45, KITCHEN.y + 0.02, KITCHEN.z + 2.45),
      new THREE.Vector3(KITCHEN.x + 4.95, KITCHEN.y + 0.02, KITCHEN.z + 2.15),
      new THREE.Vector3(KITCHEN.x + 5.45, KITCHEN.y + 0.02, KITCHEN.z + 1.85),
      new THREE.Vector3(KITCHEN.x + 5.95, KITCHEN.y + 0.02, KITCHEN.z + 1.55),
    ];

    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xeaf6f4,
      transparent: true,
      opacity: 0.36,
      roughness: 0.14,
      metalness: 0.1,
    });
    const corkMat = new THREE.MeshStandardMaterial({ color: 0x8f6239, roughness: 0.9 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x767067, roughness: 0.92 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xdba940, metalness: 0.72, roughness: 0.32 });

    CRITTERS.forEach((def, idx) => {
      const p = spots[idx]!;
      const holder = new THREE.Group();
      holder.position.copy(p);

      // Small mossy plinth stone beneath each jar.
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.14, 9), stoneMat);
      plinth.position.y = 0.07;
      plinth.receiveShadow = true;
      plinth.castShadow = true;
      holder.add(plinth);

      // Hand-blown glass sanctuary jar.
      const jarGeo = lathe([[0.01, 0], [0.125, 0.01], [0.135, 0.14], [0.12, 0.28], [0.08, 0.33], [0.088, 0.36]], 14);
      const glass = new THREE.Mesh(jarGeo, glassMat);
      glass.position.y = 0.14;
      holder.add(glass);

      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.011, 6, 14), brassMat);
      collar.position.y = 0.48;
      collar.rotation.x = Math.PI / 2;
      holder.add(collar);

      const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.062, 0.055, 10), corkMat);
      cork.position.y = 0.51;
      holder.add(cork);

      // Tiny glowing specimen inside the jar (visible once caught).
      const glowMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(def.colorB),
        emissive: new THREE.Color(def.colorA),
        emissiveIntensity: 1.5,
        roughness: 0.25,
      });
      const bug = new THREE.Group();
      bug.position.y = 0.31;
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), glowMat);
      bug.add(core);
      const w1 = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.04), glowMat);
      w1.position.set(-0.038, 0.01, 0);
      w1.rotation.set(-0.5, 0.2, 0.3);
      const w2 = w1.clone();
      w2.position.x = 0.038;
      w2.rotation.y = -0.2;
      w2.rotation.z = -0.3;
      bug.add(w1, w2);
      bug.visible = false;
      holder.add(bug);

      this.jarsGroup.add(holder);
      this.jars.push({ id: def.id, glass, bug, glowMat, phase: idx * 1.15, lit: false });
    });
  }

  private buildCaravan() {
    this.caravanGroup.position.copy(CARAVAN_POS);
    this.caravanGroup.rotation.y = 0.62;

    const plain = surf({ kind: 'plain', color: 0xffffff, vertexColors: true, roughness: 0.88 });
    const festTex = textileTexture(91, 0.42, TEXTILE_PALETTES.festival);
    festTex.repeat.set(2.2, 1.4);
    const festMat = surf({ kind: 'cloth', color: 0xffffff, map: festTex, bump: 0.6, scale: 2, side: THREE.DoubleSide });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xe6b542, metalness: 0.72, roughness: 0.28 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7b5332, roughness: 0.86 });

    // 1. Woven trade blanket spread on the flagstone with display wares.
    const matGeo = softBox(1.55, 0.035, 1.08, 0.2, 2);
    const rug = new THREE.Mesh(matGeo, festMat);
    rug.position.set(0.62, 0.018, 0.56);
    rug.receiveShadow = true;
    this.caravanGroup.add(rug);

    // Seed pouches & ceramic spice jars arranged on the blanket.
    const pouchCols = [0x4a3d8f, 0xe8c448, 0xd93860, 0x2aa49c];
    pouchCols.forEach((col, i) => {
      const pouch = new THREE.Mesh(paint(blob(0.11, 2, 0.16, 2.2, i + 3), col, 0.14), plain);
      pouch.position.set(0.18 + i * 0.28, 0.11, 0.36 + (i % 2) * 0.18);
      pouch.scale.set(0.95, 1.15, 0.88);
      pouch.castShadow = true;
      this.caravanGroup.add(pouch);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 5, 10), brassMat);
      tie.position.set(pouch.position.x, 0.19, pouch.position.z);
      tie.rotation.x = Math.PI / 2;
      this.caravanGroup.add(tie);
    });

    // Display Sun-Crown reed hat on a short wooden stand.
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.42, 8), woodMat);
    stand.position.set(1.06, 0.22, 0.74);
    stand.castShadow = true;
    this.caravanGroup.add(stand);
    const hatDisp = new THREE.Mesh(
      paint(merge([
        at(new THREE.CylinderGeometry(0.24, 0.26, 0.025, 18), 0, 0.43, 0),
        at(new THREE.CylinderGeometry(0.11, 0.13, 0.11, 14), 0, 0.49, 0),
      ]), 0xdba94c, 0.14),
      plain,
    );
    hatDisp.position.set(1.06, 0, 0.74);
    hatDisp.castShadow = true;
    this.caravanGroup.add(hatDisp);

    // 2. Pack-Llama Caravan companion (creamy wool with cinnamon patches & woven saddlebags).
    const llama = new THREE.Group();
    llama.position.set(-0.28, 0, -0.15);
    const woolCol = 0xf2e4cc;
    const spotCol = 0xa8643a;
    const llamaParts: THREE.BufferGeometry[] = [
      // Woolly torso
      paint(at(blob(0.46, 3, 0.1, 2.2, 7), 0, 0.92, 0, 0, 0, 0, [0.82, 0.76, 1.48]), woolCol, 0.12),
      // Cinnamon saddle patch
      paint(at(blob(0.28, 2, 0.12, 2.5, 11), 0.12, 0.98, 0.12, 0, 0, 0, [0.9, 0.75, 1.1]), spotCol, 0.14),
      // Four sturdy legs
      paint(at(new THREE.CylinderGeometry(0.068, 0.052, 0.78, 8), -0.18, 0.39, 0.34), woolCol, 0.1),
      paint(at(new THREE.CylinderGeometry(0.068, 0.052, 0.78, 8), 0.18, 0.39, 0.34), spotCol, 0.1),
      paint(at(new THREE.CylinderGeometry(0.068, 0.052, 0.78, 8), -0.18, 0.39, -0.34), spotCol, 0.1),
      paint(at(new THREE.CylinderGeometry(0.068, 0.052, 0.78, 8), 0.18, 0.39, -0.34), woolCol, 0.1),
      // Upright neck
      paint(beam(new THREE.Vector3(0, 1.06, 0.42), new THREE.Vector3(0, 1.72, 0.62), 0.16, 0.11, { seed: 4 }), woolCol, 0.12),
      // Fluffy tail
      paint(at(blob(0.11, 2, 0.15, 2, 2), 0, 1.06, -0.68, 0.4), woolCol, 0.1),
    ];
    const llamaMesh = new THREE.Mesh(merge(llamaParts), plain);
    llamaMesh.castShadow = true;
    llamaMesh.receiveShadow = true;
    llama.add(llamaMesh);

    // Expressive pack-llama head with bright woven tassels & banana ears.
    this.caravanLlamaHead.position.set(0, 1.72, 0.62);
    const headParts: THREE.BufferGeometry[] = [
      paint(at(softBox(0.22, 0.21, 0.34, 0.42, 2), 0, 0.04, 0.12), woolCol, 0.1),
      paint(at(softBox(0.14, 0.13, 0.16, 0.42, 2), 0, 0.0, 0.29), 0x4b3528, 0.1),
      paint(at(new THREE.ConeGeometry(0.05, 0.24, 6), -0.09, 0.24, 0.01, -0.15, 0, 0.16), spotCol, 0.1),
      paint(at(new THREE.ConeGeometry(0.05, 0.24, 6), 0.09, 0.24, 0.01, -0.15, 0, -0.16), spotCol, 0.1),
      // Crimson ear yarn tassels
      paint(at(new THREE.ConeGeometry(0.025, 0.07, 5), -0.13, 0.16, 0.01, 0, 0, 0.4), 0xd43356, 0.08),
      paint(at(new THREE.ConeGeometry(0.025, 0.07, 5), 0.13, 0.16, 0.01, 0, 0, -0.4), 0xf5b832, 0.08),
      // Eyes
      paint(at(new THREE.SphereGeometry(0.024, 7, 6), -0.105, 0.07, 0.16), 0x1a1312, 0.05),
      paint(at(new THREE.SphereGeometry(0.024, 7, 6), 0.105, 0.07, 0.16), 0x1a1312, 0.05),
    ];
    const headMesh = new THREE.Mesh(merge(headParts), plain);
    headMesh.castShadow = true;
    this.caravanLlamaHead.add(headMesh);
    llama.add(this.caravanLlamaHead);

    // Colorful woven saddleblanket & twin pack-bags on the llama's back.
    const blanket = new THREE.Mesh(softBox(0.84, 0.34, 0.72, 0.18, 2), festMat);
    blanket.position.set(0, 1.06, -0.02);
    blanket.castShadow = true;
    llama.add(blanket);
    for (const s of [-1, 1]) {
      const bag = new THREE.Mesh(softBox(0.24, 0.38, 0.56, 0.28, 2), festMat);
      bag.position.set(s * 0.44, 0.96, -0.02);
      bag.rotation.z = -s * 0.12;
      bag.castShadow = true;
      llama.add(bag);
      const bell = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.065, 8), brassMat);
      bell.position.set(s * 0.45, 0.72, 0.15);
      llama.add(bell);
    }
    this.caravanGroup.add(llama);

    // 3. Tall caravan pennant pole & warm glowing gourd lantern.
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 2.55, 8), woodMat);
    pole.position.set(-0.55, 1.27, 0.75);
    pole.castShadow = true;
    this.caravanGroup.add(pole);

    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.76, 6), woodMat);
    arm.position.set(-0.22, 2.38, 0.75);
    arm.rotation.z = Math.PI / 2;
    this.caravanGroup.add(arm);

    const flagGeo = new THREE.PlaneGeometry(0.72, 0.42, 6, 2);
    flagGeo.translate(0.36, 0, 0);
    this.caravanFlag = new THREE.Mesh(flagGeo, festMat);
    this.caravanFlag.position.set(-0.52, 2.16, 0.75);
    this.caravanGroup.add(this.caravanFlag);

    this.caravanLampMat = new THREE.MeshStandardMaterial({
      color: 0xffd275,
      emissive: 0xff9a2e,
      emissiveIntensity: 1.6,
      roughness: 0.4,
    });
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), this.caravanLampMat);
    lantern.scale.set(0.9, 1.25, 0.9);
    lantern.position.set(0.12, 2.16, 0.75);
    this.caravanGroup.add(lantern);

    this.caravanLight = new THREE.PointLight(0xffb452, 2.0, 7.5, 1.8);
    this.caravanLight.position.set(0.12, 2.1, 0.75);
    this.caravanGroup.add(this.caravanLight);
  }

  private buildFestivalLanterns() {
    this.lanternMat = new THREE.MeshStandardMaterial({
      color: 0xffe4a6,
      emissive: 0xff9f38,
      emissiveIntensity: 1.9,
      roughness: 0.6,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x6e3a20, roughness: 0.8 });
    const bodyGeo = lathe([[0.06, 0], [0.22, 0.08], [0.28, 0.3], [0.24, 0.56], [0.02, 0.64]], 10);
    const rimGeo = new THREE.TorusGeometry(0.14, 0.015, 5, 10);

    for (let i = 0; i < 22; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(bodyGeo, this.lanternMat));
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.03;
      g.add(rim);
      const a = (i / 22) * TAU + (i % 3) * 0.27;
      const dist = 16 + (i % 5) * 6.5;
      const bx = Math.cos(a) * dist + 4;
      const bz = Math.sin(a) * dist + 4;
      const y = -6 + ((i * 3.7) % 28);
      g.position.set(bx, y, bz);
      const sc = 0.78 + (i % 4) * 0.18;
      g.scale.setScalar(sc);
      this.festivalGroup.add(g);
      this.lanterns.push({
        mesh: g,
        baseX: bx,
        baseZ: bz,
        y,
        speed: 0.55 + (i % 4) * 0.16,
        phase: i * 0.9,
        drift: 0.8 + (i % 3) * 0.45,
      });
    }
    this.festivalGroup.visible = false;
  }

  /** Lights up sanctuary jars for every critter species discovered in state.critters. */
  syncJars(critters: GameState['critters']) {
    for (const j of this.jars) {
      j.lit = !!critters[j.id]?.count;
      j.bug.visible = j.lit;
    }
  }

  /** Spawns or clears the glowing lost favor item on the ridge. */
  syncLostItem(favor: NeighborFavor | null) {
    const want = favor && favor.kind === 'lost' && !favor.found && !favor.done ? `${favor.lostId}:${favor.lostPos?.[0]}:${favor.lostPos?.[1]}` : '';
    if (want === this.lostKey) return;
    this.lostKey = want;

    while (this.lostGroup.children.length) {
      const ch = this.lostGroup.children.pop()!;
      ch.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const m = o.material;
          if (Array.isArray(m)) m.forEach((x) => x.dispose());
          else m.dispose();
        }
      });
    }

    if (!want || !favor?.lostPos) return;
    const def = LOST_ITEMS.find((l) => l.id === favor.lostId) ?? LOST_ITEMS[0]!;
    const [lx, lz] = favor.lostPos;
    const ly = groundAt(lx, lz);
    const holder = new THREE.Group();
    holder.position.set(lx, ly + 0.24, lz);

    const col = def.color;
    const mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 0.35,
      roughness: 0.32,
      metalness: def.id === 'bell' ? 0.72 : 0.18,
    });

    if (def.id === 'shuttle') {
      const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 1), mat);
      body.scale.set(0.55, 0.38, 1.7);
      holder.add(body);
    } else if (def.id === 'flute') {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.44, 10), mat);
      tube.rotation.z = Math.PI / 2 - 0.25;
      holder.add(tube);
    } else if (def.id === 'charm') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.042, 8, 16), mat);
      holder.add(ring);
    } else {
      const bell = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.22, 12), mat);
      holder.add(bell);
    }

    this.lostHaloMat = new THREE.MeshBasicMaterial({
      color: 0xffe484,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.34, 24), this.lostHaloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.18;
    holder.add(halo);
    this.lostGroup.add(holder);
  }

  /** Pops a charming floating 3D emote billboard above a guest or neighbor. */
  popEmote(pos: THREE.Vector3, kind: EmoteKind) {
    const mat = new THREE.SpriteMaterial({
      map: this.emoteTex[kind],
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(pos.x, pos.y + 1.92, pos.z);
    sprite.scale.set(0.01, 0.01, 1);
    sprite.renderOrder = 20;
    this.emoteGroup.add(sprite);
    this.emotes.push({ sprite, age: 0, life: 1.75, startY: pos.y + 1.92 });
  }

  private spawnCritter(def: Critter) {
    if (this.critters.some((c) => c.def.id === def.id)) return;
    const hab = habitatFor(def.id);
    const gy = groundAt(hab.x, hab.z);
    const built = buildCritterMesh(def);
    built.root.position.set(hab.x, gy + hab.height, hab.z);
    this.critterGroup.add(built.root);
    this.critters.push({
      def,
      root: built.root,
      wingL: built.wingL,
      wingR: built.wingR,
      glow: built.glow,
      home: new THREE.Vector3(hab.x, gy, hab.z),
      pos: built.root.position,
      radius: hab.radius,
      height: hab.height,
      phase: Math.random() * TAU,
      speed: def.kind === 'dragonfly' || def.kind === 'hummingbird' ? 1.55 : def.kind === 'beetle' ? 0.55 : 0.92,
    });
  }

  private removeCritter(inst: ActiveCritter) {
    this.critterGroup.remove(inst.root);
    inst.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        const m = o.material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else m.dispose();
      }
    });
    const idx = this.critters.indexOf(inst);
    if (idx >= 0) this.critters.splice(idx, 1);
  }

  private syncPeriod(period: 'day' | 'night') {
    if (this.activePeriod === period) return;
    this.activePeriod = period;
    // Remove critters that don't belong in this period.
    for (let i = this.critters.length - 1; i >= 0; i--) {
      const c = this.critters[i]!;
      if (c.def.period !== 'any' && c.def.period !== period) {
        this.removeCritter(c);
      }
    }
    // Spawn eligible critters not on respawn cooldown.
    for (const def of CRITTERS) {
      if (def.period !== 'any' && def.period !== period) continue;
      if ((this.respawns.get(def.id) ?? 0) > 0) continue;
      this.spawnCritter(def);
    }
  }

  /** Finds the closest catchable critter within net reach. */
  nearestCritter(p: THREE.Vector3): ActiveCritter | null {
    let best: ActiveCritter | null = null;
    let d = 2.25;
    for (const c of this.critters) {
      const k = Math.hypot(c.pos.x - p.x, c.pos.z - p.z);
      if (k < d && Math.abs(c.pos.y - p.y) < 2.4) {
        d = k;
        best = c;
      }
    }
    return best;
  }

  /** Catches a critter, returning a randomized cm measurement and scheduling a respawn. */
  catchCritter(inst: ActiveCritter): { def: Critter; cm: number; pos: THREE.Vector3 } {
    const pos = inst.pos.clone();
    const def = inst.def;
    const cm = Math.round((def.minCm + Math.random() * (def.maxCm - def.minCm)) * 10) / 10;
    this.removeCritter(inst);
    this.respawns.set(def.id, 34);
    return { def, cm, pos };
  }

  update(dt: number, time: number, night: number, festival: boolean, caravan: boolean, phase: 'day' | 'evening') {
    const period: 'day' | 'night' = phase === 'evening' || night > 0.35 ? 'night' : 'day';
    this.syncPeriod(period);

    // Respawn timers
    for (const [id, left] of this.respawns.entries()) {
      const next = left - dt;
      if (next <= 0) {
        this.respawns.delete(id);
        const def = CRITTERS.find((c) => c.id === id);
        if (def && (def.period === 'any' || def.period === period)) this.spawnCritter(def);
      } else {
        this.respawns.set(id, next);
      }
    }

    // 1. Animate active critters
    for (const c of this.critters) {
      c.phase += dt * c.speed;
      const t = c.phase;
      const ox = Math.sin(t) * c.radius * 0.85 + Math.cos(t * 2.1) * c.radius * 0.25;
      const oz = Math.cos(t * 0.83) * c.radius * 0.78;
      const nx = c.home.x + ox;
      const nz = c.home.z + oz;
      const gy = groundAt(nx, nz);
      const hover =
        c.def.kind === 'beetle'
          ? 0.08
          : c.height + Math.sin(t * 2.7) * 0.26 + (c.def.kind === 'hummingbird' ? Math.sin(t * 6) * 0.08 : 0);

      _v.set(nx - c.pos.x, 0, nz - c.pos.z);
      if (_v.lengthSq() > 1e-6) {
        c.root.rotation.y = Math.atan2(-_v.x, -_v.z);
      }
      c.pos.set(nx, gy + hover, nz);

      const flapSpeed =
        c.def.kind === 'hummingbird' ? 38 : c.def.kind === 'dragonfly' ? 28 : c.def.kind === 'firefly' ? 18 : 13;
      const flapAmp = c.def.kind === 'hummingbird' ? 0.85 : c.def.kind === 'butterfly' || c.def.kind === 'moth' ? 0.92 : 0.45;
      const fl = Math.sin(time * flapSpeed + c.phase * 3) * flapAmp;
      if (c.wingL) c.wingL.rotation.z = fl;
      if (c.wingR) c.wingR.rotation.z = -fl;
      if (c.glow) {
        const blink = 0.5 + 0.5 * Math.sin(time * 3.1 + c.phase);
        c.glow.emissiveIntensity = 0.8 + blink * 2.4;
      }
    }

    // 2. Animate lit sanctuary jars
    for (const j of this.jars) {
      if (!j.lit) continue;
      j.bug.position.y = 0.29 + Math.sin(time * 2.4 + j.phase) * 0.045;
      j.bug.rotation.y = time * 1.4 + j.phase;
      j.glowMat.emissiveIntensity = 1.1 + night * 1.3 + Math.sin(time * 3.5 + j.phase) * 0.35;
    }

    // 3. Traveling Llama Caravan
    this.caravanGroup.visible = caravan;
    if (caravan) {
      this.caravanLlamaHead.rotation.y = Math.sin(time * 0.9) * 0.28;
      this.caravanLlamaHead.rotation.x = Math.sin(time * 2.2) * 0.06;
      this.caravanFlag.rotation.y = Math.sin(time * 3.4) * 0.16;
      const lampGlow = 0.7 + night * 1.8;
      this.caravanLampMat.emissiveIntensity = lampGlow;
      this.caravanLight.intensity = 1.0 + night * 2.6;
    }

    // 4. Festival Sky Lanterns
    const showLanterns = festival && (phase === 'evening' || night > 0.18);
    this.festivalGroup.visible = showLanterns;
    if (showLanterns) {
      const k = clamp((night - 0.12) * 1.4 + (phase === 'evening' ? 0.45 : 0), 0.25, 1);
      this.lanternMat.emissiveIntensity = 1.4 + k * 1.4;
      this.lanternMat.opacity = 0.35 + k * 0.6;
      for (const l of this.lanterns) {
        l.y += dt * l.speed;
        if (l.y > 26) l.y = -7;
        l.mesh.position.set(
          l.baseX + Math.sin(time * 0.45 + l.phase) * l.drift,
          l.y,
          l.baseZ + Math.cos(time * 0.38 + l.phase) * l.drift,
        );
        l.mesh.rotation.y = time * 0.2 + l.phase;
      }
    }

    // 5. Lost item shimmer
    if (this.lostGroup.children.length) {
      const holder = this.lostGroup.children[0]!;
      holder.rotation.y = time * 1.5;
      holder.position.y = groundAt(holder.position.x, holder.position.z) + 0.25 + Math.sin(time * 3.2) * 0.06;
      if (this.lostHaloMat) {
        this.lostHaloMat.opacity = 0.38 + 0.3 * Math.sin(time * 4.2);
      }
    }

    // 6. Floating emote sprites
    for (let i = this.emotes.length - 1; i >= 0; i--) {
      const e = this.emotes[i]!;
      e.age += dt;
      const t = e.age / e.life;
      if (t >= 1) {
        this.emoteGroup.remove(e.sprite);
        e.sprite.material.dispose();
        this.emotes.splice(i, 1);
        continue;
      }
      const pop = t < 0.18 ? lerp(0.15, 0.72, clamp(t / 0.18)) : t > 0.78 ? lerp(0.68, 0.2, (t - 0.78) / 0.22) : damp(e.sprite.scale.x, 0.66, 9, dt);
      e.sprite.scale.set(pop, pop, 1);
      e.sprite.position.y = e.startY + t * 0.58 + Math.sin(t * Math.PI * 2) * 0.04;
      e.sprite.material.opacity = t > 0.72 ? clamp((1 - t) / 0.28) : 1;
    }
  }
}
