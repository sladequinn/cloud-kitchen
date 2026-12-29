import * as THREE from 'three';
import { clamp, damp, lerp, noise2, TAU } from '../core/math';
import { at, beam, blob, lathe as turn, merge, paint, softBox } from '../world/geo';
import { surf, TEXTILE, TEXTILE_PALETTES, textileTexture } from '../world/materials';
import { defaultLook, type CookLook } from './state';

export type Pose = 'free' | 'kneel' | 'carry' | 'sit' | 'work' | 'cheer' | 'pet';

/** Garment profiles read top to bottom; the lathe wants them the other way up. */
const lathe = (p: [number, number][], seg: number) => turn([...p].reverse(), seg);

const SKIN_PAL: Record<CookLook['skin'], { base: number; warm: number; shade: number; nose: number; lip: number }> = {
  bronze: { base: 0xb9754c, warm: 0xc96949, shade: 0x965736, nose: 0xbf744a, lip: 0x7b322c },
  ochre: { base: 0xd19868, warm: 0xd97d58, shade: 0xab7448, nose: 0xd69664, lip: 0x8f4338 },
  terracotta: { base: 0x9c5b3b, warm: 0xb5573c, shade: 0x784026, nose: 0xa25b39, lip: 0x6b2824 },
  mahogany: { base: 0x6d3e2a, warm: 0x894230, shade: 0x4f2a1b, nose: 0x73402a, lip: 0x562220 },
  rose: { base: 0xe2b191, warm: 0xe28d76, shade: 0xbd896b, nose: 0xe5ad8c, lip: 0x9e4b45 },
};

const HAIR_PAL: Record<CookLook['hairColor'], number> = {
  raven: 0x1a1317,
  espresso: 0x3b241c,
  chestnut: 0x6a3c26,
  auburn: 0x8a3924,
  silver: 0xa8a3a6,
};

const OUTFIT_PAL: Record<
  CookLook['outfit'],
  { skirt: number; petticoat: number; bodice: number; collar: number; cuff: number; tights: number; sock: number; tieA: number; tieB: number }
> = {
  cochineal: { skirt: 0x7e1d34, petticoat: 0x23253a, bodice: 0x25656b, collar: 0xefe3c8, cuff: 0xe5a229, tights: 0x241c2c, sock: 0x218b8e, tieA: 0xe5a229, tieB: 0xc22b74 },
  terracotta: { skirt: 0xb04828, petticoat: 0x4a231c, bodice: 0xe7d8b8, collar: 0x8c2a24, cuff: 0x8c2a24, tights: 0x3a2620, sock: 0xd98a2b, tieA: 0xc9561e, tieB: 0x25656b },
  moss: { skirt: 0x3b6639, petticoat: 0x233824, bodice: 0xd8972b, collar: 0xf4e7c8, cuff: 0x7e1d34, tights: 0x2b2923, sock: 0xd8972b, tieA: 0x8c2a24, tieB: 0x2ba092 },
  indigo: { skirt: 0x24386b, petticoat: 0x172040, bodice: 0x3c527a, collar: 0xf2d38a, cuff: 0xe6b23e, tights: 0x1b2033, sock: 0xe6b23e, tieA: 0xe6b23e, tieB: 0x6c88bd },
  plum: { skirt: 0x5c2654, petticoat: 0x2b1733, bodice: 0x352a54, collar: 0xe8dcf0, cuff: 0xd294e0, tights: 0x251a2e, sock: 0x9b64b8, tieA: 0xd294e0, tieB: 0xe6b23e },
  sunset: { skirt: 0xc82b52, petticoat: 0x5c1836, bodice: 0xde7a24, collar: 0xf9e6be, cuff: 0xf2c23e, tights: 0x2f1a28, sock: 0xf2c23e, tieA: 0xf2c23e, tieB: 0x218b8e },
  caravan: { skirt: 0xd68922, petticoat: 0x3d221c, bodice: 0x1d6870, collar: 0xfbf0d4, cuff: 0xe9464d, tights: 0x291c22, sock: 0xf2be42, tieA: 0xe9464d, tieB: 0xf2be42 },
};

/** Disposes geometries and non-shared materials inside a dynamic customization slot. */
function clearGroup(g: THREE.Group, sharedMats: Set<THREE.Material>) {
  while (g.children.length) {
    const ch = g.children[g.children.length - 1]!;
    ch.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!sharedMats.has(m)) {
            if ('map' in m && (m as THREE.MeshStandardMaterial).map) (m as THREE.MeshStandardMaterial).map!.dispose();
            m.dispose();
          }
        }
      }
    });
    g.remove(ch);
  }
}

/** Sculpted tapered folk-art braid with woven chevron ridges instead of stacked spheres. */
function sculptedBraid(side: number, len = 0.44, thickness = 1): THREE.BufferGeometry {
  const rows = 18;
  const segs = 8;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    const y = -t * len;
    const swayX = side * 0.012 * Math.sin(t * 2.8) + Math.sin(t * Math.PI * 10) * 0.0045;
    const z = -0.012 - t * 0.036 - Math.sin(t * Math.PI) * 0.014;
    const r = lerp(0.029, 0.015, Math.pow(t, 0.85)) * thickness;
    const plait = 1 + 0.16 * Math.sin(t * Math.PI * 12);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * TAU;
      const rib = 1 + 0.14 * Math.cos(a * 2 + t * Math.PI * 12);
      const rx = r * 1.08 * rib * plait;
      const rz = r * 0.78 * rib;
      pos.push(swayX + Math.cos(a) * rx, y, z + Math.sin(a) * rz);
      uv.push(i / segs, t);
    }
  }
  const w = segs + 1;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < segs; i++) {
      const a = j * w + i;
      idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Sculpted stylized head with gentle cheekbone planes, tapered jaw, and painterly warmth. */
function sculptedHeadGeo(skinId: CookLook['skin']): THREE.BufferGeometry {
  const pal = SKIN_PAL[skinId];
  const g = new THREE.SphereGeometry(0.142, 26, 20);
  const p = g.attributes.position!;
  const col = new Float32Array(p.count * 3);
  const base = new THREE.Color(pal.base);
  const warm = new THREE.Color(pal.warm);
  const shade = new THREE.Color(pal.shade);
  const c = new THREE.Color();

  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    let y = p.getY(i);
    let z = p.getZ(i);

    const ny = y / 0.142;
    const nz = z / 0.142;

    y *= 1.12;
    if (ny < 0) {
      const jawT = clamp(-ny);
      const taper = 1 - jawT * 0.34;
      x *= taper;
      z *= 1 - jawT * 0.16;
      if (z > 0) z += Math.pow(jawT, 1.4) * 0.012;
    } else {
      x *= 1 - ny * 0.04;
      z *= 0.98;
    }

    const cheek = Math.exp(-((ny + 0.12) ** 2) * 14) * Math.max(0, nz);
    x *= 1 + cheek * 0.07;
    if (z > 0) {
      const brow = Math.exp(-((ny - 0.28) ** 2) * 28) * Math.exp(-((x / 0.12) ** 2) * 2.5);
      z += brow * 0.008;
      const eyeL = Math.exp(-(((Math.abs(x) - 0.05) / 0.032) ** 2)) * Math.exp(-(((ny - 0.05) / 0.18) ** 2));
      z -= eyeL * 0.009;
    }

    p.setXYZ(i, x, y, z);

    c.copy(base);
    const blush = Math.exp(-(((Math.abs(x) - 0.072) / 0.036) ** 2)) * Math.exp(-(((y + 0.028) / 0.032) ** 2)) * clamp(nz * 1.4);
    c.lerp(warm, blush * 0.38);
    if (ny < -0.35) c.lerp(shade, clamp((-ny - 0.35) * 0.55));
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }

  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Crisp sculpted nose bridge + refined tip instead of a sphere button. */
function sculptedNoseGeo(color: number): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(0.015, 0.052, 5);
  const p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const t = clamp(0.5 - y / 0.052);
    p.setXYZ(i, x * 0.72, y, z * 0.85 + t * 0.016);
  }
  g.computeVertexNormals();
  return paint(g, color, 0.04);
}

/** Graceful stylized hand: tapered flat-planed palm + angled thumb. */
function stylizedHandGeo(side: number, skinColor: number): THREE.BufferGeometry {
  const palm = at(softBox(0.044, 0.068, 0.022, 0.32, 2), 0, -0.026, 0.004, 0.06);
  const fingers = at(softBox(0.038, 0.044, 0.016, 0.38, 2), 0, -0.062, 0.01, 0.24);
  const thumb = at(softBox(0.015, 0.036, 0.015, 0.38, 2), -side * 0.024, -0.028, 0.014, 0.15, 0, -side * 0.42);
  return paint(merge([palm, fingers, thumb]), skinColor, 0.04);
}

/** The player: a nimble highland cook whose appearance, attire, headwear, and harvest bundle can be customized. */
export class Cook {
  readonly root = new THREE.Group();
  readonly hand = new THREE.Group();
  pose: Pose = 'free';
  /** 0..1 fullness of the bundle on her back. */
  load = 0;
  /** Live spin offset (radians) used during wardrobe close-up inspection. */
  previewSpin = 0;

  private body = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private skirtWrap = new THREE.Group();
  private torsoLook = new THREE.Group();
  private headLook = new THREE.Group();
  private hairGroup = new THREE.Group();
  private hatGroup = new THREE.Group();
  private bundleGroup = new THREE.Group();
  private arms: { sh: THREE.Group; el: THREE.Group; upperSlot: THREE.Group; lowerSlot: THREE.Group }[] = [];
  private legs: { hip: THREE.Group; knee: THREE.Group; thighSlot: THREE.Group; shinSlot: THREE.Group }[] = [];
  private braids: THREE.Group[] = [];
  private lids: THREE.Mesh[] = [];
  private phase = 0;
  private stride = 0;
  private spinShown = 0;
  private hoe: THREE.Group;
  private net: THREE.Group;
  private k = { kneel: 0, carry: 0, sit: 0, work: 0, cheer: 0, pet: 0 };
  private blink = 2;
  digSwing = 0;
  private digTimer = 0;
  private digActive = 0;
  private netTimer = 0;

  private plain: THREE.MeshStandardMaterial;
  private skinMat: THREE.MeshStandardMaterial;
  private matteSkin: THREE.MeshStandardMaterial;
  private ink: THREE.MeshStandardMaterial;
  private glint: THREE.MeshStandardMaterial;
  private lip: THREE.MeshStandardMaterial;
  private sharedMats: Set<THREE.Material>;
  private lookKey = '';

  /** Keeps the kneeling scoop motion running smoothly for a brief beat. */
  pulseDig(duration = 0.42) {
    this.digTimer = Math.max(this.digTimer, duration);
  }

  /** Swings the woven highland catching net in a crisp arc. */
  swingNet(duration = 0.62) {
    this.netTimer = Math.max(this.netTimer, duration);
  }

  constructor() {
    this.plain = surf({ kind: 'plain', color: 0xffffff, vertexColors: true, roughness: 0.88 });
    this.skinMat = surf({ kind: 'plain', color: 0xffffff, vertexColors: true, roughness: 0.86 });
    this.matteSkin = new THREE.MeshStandardMaterial({ color: SKIN_PAL.bronze.base, roughness: 0.86 });
    this.ink = new THREE.MeshStandardMaterial({ color: 0x1a1114, roughness: 0.42 });
    this.glint = new THREE.MeshStandardMaterial({ color: 0xfff6e5, roughness: 0.35, emissive: 0x3b3328, emissiveIntensity: 0.4 });
    this.lip = new THREE.MeshStandardMaterial({ color: SKIN_PAL.bronze.lip, roughness: 0.72 });
    this.sharedMats = new Set([this.plain, this.skinMat, this.matteSkin, this.ink, this.glint, this.lip]);

    this.root.add(this.body);
    this.body.add(this.torso);
    this.torso.position.y = 0.74;
    this.torso.add(this.skirtWrap, this.torsoLook, this.bundleGroup, this.head);

    this.head.position.set(0, 0.585, 0.005);
    this.head.add(this.headLook, this.hairGroup, this.hatGroup);

    // Eyes, lashes & smile live permanently on the head (matteSkin/lip update dynamically).
    const headY = 0.19;
    const mk = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, shadow = true) => {
      const o = new THREE.Mesh(g, m);
      o.castShadow = o.receiveShadow = shadow;
      parent.add(o);
      return o;
    };
    for (const s of [-1, 1]) {
      mk(at(new THREE.SphereGeometry(0.021, 14, 10), s * 0.051, headY + 0.008, 0.134, 0, s * 0.26, s * 0.08, [1.05, 0.92, 0.26]), this.ink, this.head, false);
      const lash = new THREE.TorusGeometry(0.022, 0.0038, 5, 12, Math.PI * 0.92);
      mk(at(lash, s * 0.052, headY + 0.01, 0.136, 0.12, s * 0.26, 0.08 + (s < 0 ? 0.06 : -0.06)), this.ink, this.head, false);
      mk(at(new THREE.SphereGeometry(0.0042, 6, 6), s * 0.051 + 0.006, headY + 0.014, 0.1405, 0, 0, 0, [1, 1, 0.4]), this.glint, this.head, false);
      const lid = mk(at(new THREE.SphereGeometry(0.024, 10, 8), 0, 0, 0, 0, s * 0.26, 0, [1.08, 0.98, 0.32]), this.matteSkin, this.head, false);
      lid.position.set(s * 0.051, headY + 0.008, 0.136);
      lid.visible = false;
      this.lids.push(lid);
    }
    const smile = new THREE.TorusGeometry(0.026, 0.0038, 5, 14, Math.PI * 0.68);
    mk(at(smile, 0, headY - 0.054, 0.136, 0.06, 0, Math.PI + Math.PI * 0.16), this.lip, this.head, false);

    // Arm joints + dynamic visual slots.
    for (const s of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(s * 0.168, 0.515, 0);
      this.torso.add(sh);
      const upperSlot = new THREE.Group();
      sh.add(upperSlot);
      const el = new THREE.Group();
      el.position.set(0, -0.23, 0);
      sh.add(el);
      const lowerSlot = new THREE.Group();
      el.add(lowerSlot);
      this.arms.push({ sh, el, upperSlot, lowerSlot });
    }
    this.hand.position.set(0, -0.22, 0.022);
    this.arms[1]!.el.add(this.hand);

    // Leg joints + dynamic visual slots.
    for (const s of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(s * 0.086, 0.62, 0);
      this.body.add(hip);
      const thighSlot = new THREE.Group();
      hip.add(thighSlot);
      const knee = new THREE.Group();
      knee.position.y = -0.28;
      hip.add(knee);
      const shinSlot = new THREE.Group();
      knee.add(shinSlot);
      this.legs.push({ hip, knee, thighSlot, shinSlot });
    }

    this.hoe = new THREE.Group();
    mk(paint(beam(new THREE.Vector3(0, -0.12, -0.1), new THREE.Vector3(0, 0.1, 0.62), 0.016, 0.014, { seed: 3 }), 0x9a6f45), this.plain, this.hoe);
    mk(at(softBox(0.12, 0.17, 0.014, 0.25, 3), 0, 0.03, 0.64, 0, 0.35), new THREE.MeshStandardMaterial({ color: 0x5f6066, metalness: 0.75, roughness: 0.4 }), this.hoe);
    this.hoe.visible = false;
    this.hand.add(this.hoe);

    // Procedural Woven Catching Net: slender bamboo-like reed handle, curved hoop, translucent mesh cone + crimson tie.
    this.net = new THREE.Group();
    mk(paint(beam(new THREE.Vector3(0, -0.08, -0.06), new THREE.Vector3(0, 0.06, 0.76), 0.015, 0.012, { seed: 9 }), 0xb5894f), this.plain, this.net);
    mk(paint(at(new THREE.TorusGeometry(0.21, 0.014, 8, 24), 0, 0.06, 0.97, Math.PI / 2), 0x8f5b2e), this.plain, this.net);
    mk(paint(at(new THREE.CylinderGeometry(0.018, 0.018, 0.06, 8), 0, 0.06, 0.75, Math.PI / 2), 0xb82644), this.plain, this.net);
    const bagGeo = new THREE.ConeGeometry(0.205, 0.46, 16, 4, true);
    const bp = bagGeo.attributes.position!;
    for (let i = 0; i < bp.count; i++) {
      const y = bp.getY(i);
      const t = clamp(0.5 - y / 0.46);
      bp.setZ(i, bp.getZ(i) + Math.sin(t * Math.PI) * 0.06);
    }
    bagGeo.computeVertexNormals();
    const bagMat = new THREE.MeshStandardMaterial({
      color: 0xf4ecd6,
      roughness: 0.92,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    const bag = new THREE.Mesh(at(bagGeo, 0, -0.17, 0.97, Math.PI), bagMat);
    bag.castShadow = false;
    this.net.add(bag);
    this.net.visible = false;
    this.hand.add(this.net);

    this.applyLook(defaultLook());
  }

  /** Rebuilds customizable attire, hair, skin tone, headwear, brooch, and harvest bundle cleanly. */
  applyLook(look: CookLook) {
    const key = JSON.stringify(look);
    if (key === this.lookKey) return;
    this.lookKey = key;

    const skinPal = SKIN_PAL[look.skin] ?? SKIN_PAL.bronze;
    const hairCol = HAIR_PAL[look.hairColor] ?? HAIR_PAL.raven;
    const outPal = OUTFIT_PAL[look.outfit] ?? OUTFIT_PAL.cochineal;
    const shawlPal = TEXTILE_PALETTES[look.shawl] ?? TEXTILE_PALETTES.cochineal;

    this.matteSkin.color.setHex(skinPal.base);
    this.lip.color.setHex(skinPal.lip);

    const cloth = (seed: number, sx = 1, sy = 1, pal: string[] = shawlPal) => {
      const t = textileTexture(seed, 0.45, pal);
      t.repeat.set(sx, sy);
      return surf({ kind: 'cloth', color: 0xffffff, map: t, bump: 0.7, scale: 2, space: 'object', side: THREE.DoubleSide });
    };
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D) => {
      const o = new THREE.Mesh(g, m);
      o.castShadow = o.receiveShadow = true;
      parent.add(o);
      return o;
    };

    // Clear all dynamic slots before rebuilding.
    clearGroup(this.skirtWrap, this.sharedMats);
    clearGroup(this.torsoLook, this.sharedMats);
    clearGroup(this.headLook, this.sharedMats);
    clearGroup(this.hairGroup, this.sharedMats);
    clearGroup(this.hatGroup, this.sharedMats);
    clearGroup(this.bundleGroup, this.sharedMats);
    for (const a of this.arms) {
      clearGroup(a.upperSlot, this.sharedMats);
      clearGroup(a.lowerSlot, this.sharedMats);
    }
    for (const l of this.legs) {
      clearGroup(l.thighSlot, this.sharedMats);
      clearGroup(l.shinSlot, this.sharedMats);
    }
    this.braids = [];

    // ---- 1. Pleated pollera skirt + petticoat + woven hem (all parented in skirtWrap so motion/scaling never clips)
    const skirtProfile: [number, number][] = [
      [0.132, 0.16],
      [0.162, 0.06],
      [0.245, -0.14],
      [0.33, -0.37],
      [0.342, -0.43],
      [0.315, -0.42],
    ];
    const skirtRadiusAtY = (y: number): number => {
      for (let k = 0; k < skirtProfile.length - 2; k++) {
        const [r0, y0] = skirtProfile[k]!;
        const [r1, y1] = skirtProfile[k + 1]!;
        if (y <= y0 && y >= y1) return lerp(r0, r1, clamp((y0 - y) / Math.max(y0 - y1, 1e-4)));
      }
      return y > 0.16 ? 0.132 : 0.342;
    };
    const pleatAt = (a: number, y: number) => {
      const d = clamp((0.16 - y) / 0.58);
      return Math.sin(a * 14) * 0.052 * d + Math.cos(a * 7) * 0.015 * d;
    };

    const skirtG = lathe(skirtProfile, 36);
    const sp = skirtG.attributes.position!;
    for (let i = 0; i < sp.count; i++) {
      const a = Math.atan2(sp.getZ(i), sp.getX(i));
      const pleat = pleatAt(a, sp.getY(i));
      sp.setXYZ(i, sp.getX(i) * (1 + pleat), sp.getY(i), sp.getZ(i) * (1 + pleat) * 0.94);
    }
    skirtG.computeVertexNormals();
    mesh(paint(skirtG, outPal.skirt, 0.18), this.plain, this.skirtWrap);

    // Petticoat tucked cleanly inside the skirt's oval Z-profile so it peeks below the hem without poking out.
    const petticoat = lathe([[0.274, -0.37], [0.296, -0.458], [0.278, -0.454]], 32);
    const pp = petticoat.attributes.position!;
    for (let i = 0; i < pp.count; i++) pp.setZ(i, pp.getZ(i) * 0.94);
    petticoat.computeVertexNormals();
    mesh(paint(petticoat, outPal.petticoat, 0.14), this.plain, this.skirtWrap);

    // Woven hem hugs the exact pleated skirt surface with clean +0.009 radial clearance so zero Z-fighting occurs.
    const hem = lathe([[0.302, -0.27], [0.341, -0.365], [0.354, -0.428]], 36);
    const hp0 = hem.attributes.position!;
    for (let i = 0; i < hp0.count; i++) {
      const a = Math.atan2(hp0.getZ(i), hp0.getX(i));
      const pleat = pleatAt(a, hp0.getY(i));
      hp0.setXYZ(i, hp0.getX(i) * (1 + pleat), hp0.getY(i), hp0.getZ(i) * (1 + pleat) * 0.94);
    }
    hem.computeVertexNormals();
    mesh(hem, cloth(15, 5, 0.35), this.skirtWrap);

    // ---- 2. Chumpi waist belt, bodice & collar
    const sash = lathe([[0.139, 0.185], [0.146, 0.145], [0.155, 0.095]], 24);
    mesh(sash, cloth(37, 3, 0.35), this.torsoLook);
    const tie = merge([
      paint(at(softBox(0.032, 0.2, 0.01, 0.2, 2), 0.178, 0.045, 0.095, 0.08, 0.42, 0.32), outPal.tieA, 0.1),
      paint(at(softBox(0.028, 0.165, 0.01, 0.2, 2), 0.164, 0.06, 0.114, 0.1, 0.56, 0.24), outPal.tieB, 0.1),
    ]);
    mesh(tie, this.plain, this.skirtWrap);

    const bodice = lathe([[0.052, 0.57], [0.11, 0.55], [0.168, 0.48], [0.162, 0.34], [0.132, 0.19], [0.14, 0.12]], 24);
    const bp = bodice.attributes.position!;
    for (let i = 0; i < bp.count; i++) bp.setZ(i, bp.getZ(i) * 0.84);
    bodice.computeVertexNormals();
    mesh(paint(bodice, outPal.bodice, 0.14), this.plain, this.torsoLook);

    const collar = lathe([[0.068, 0.578], [0.095, 0.555], [0.088, 0.535]], 20);
    mesh(paint(collar, outPal.collar, 0.08), this.plain, this.torsoLook);

    // ---- 3. Apron variants (parented in skirtWrap and draped cleanly outside the skirt's maximum pleat radius)
    const apronPoint = (x: number, yLocal: number, lift = 0): [number, number, number] => {
      const a = x / 0.23;
      const d = clamp((0.16 - yLocal) / 0.58);
      const baseR = skirtRadiusAtY(yLocal) * (1 + 0.072 * d) + 0.015 + lift;
      return [Math.sin(a) * baseR, yLocal, Math.cos(a) * baseR * 0.94];
    };
    if (look.apron !== 'none') {
      const apron = new THREE.PlaneGeometry(0.3, 0.5, 14, 12);
      const ap = apron.attributes.position!;
      for (let i = 0; i < ap.count; i++) {
        const [px, py, pz] = apronPoint(ap.getX(i), ap.getY(i) - 0.09, 0);
        ap.setXYZ(i, px, py, pz);
      }
      apron.computeVertexNormals();
      const apronCol = look.apron === 'neon' ? 0x16a7a5 : look.apron === 'embroidered' ? 0xf4ead3 : 0xeee3cb;
      mesh(paint(apron, apronCol, 0.09), surf({ kind: 'plain', color: 0xffffff, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), this.skirtWrap);

      if (look.apron === 'embroidered') {
        const trim = new THREE.PlaneGeometry(0.292, 0.075, 14, 3);
        const tp = trim.attributes.position!;
        for (let i = 0; i < tp.count; i++) {
          const [px, py, pz] = apronPoint(tp.getX(i), tp.getY(i) - 0.29, 0.005);
          tp.setXYZ(i, px, py, pz);
        }
        trim.computeVertexNormals();
        mesh(trim, cloth(23, 2, 0.45, TEXTILE_PALETTES['weaver-gold']), this.skirtWrap);
      } else if (look.apron === 'neon') {
        const trim = new THREE.PlaneGeometry(0.292, 0.06, 14, 3);
        const tp = trim.attributes.position!;
        for (let i = 0; i < tp.count; i++) {
          const [px, py, pz] = apronPoint(tp.getX(i), tp.getY(i) - 0.295, 0.005);
          tp.setXYZ(i, px, py, pz);
        }
        trim.computeVertexNormals();
        mesh(paint(trim, 0xff3d9a, 0.05), surf({ kind: 'plain', color: 0xffffff, vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }), this.skirtWrap);
      }
      const pocketPal = look.apron === 'neon' ? ['#ff3d9a', '#ffe14a', '#5b2a9d', '#16a7a5'] : shawlPal;
      const pocket = new THREE.PlaneGeometry(0.15, 0.095, 8, 4);
      const pk = pocket.attributes.position!;
      for (let i = 0; i < pk.count; i++) {
        const [px, py, pz] = apronPoint(pk.getX(i), pk.getY(i) - 0.14, 0.007);
        pk.setXYZ(i, px, py, pz);
      }
      pocket.computeVertexNormals();
      mesh(pocket, cloth(37, 1, 0.4, pocketPal), this.skirtWrap);
    }

    // ---- 4. Lliclla shawl + Tupu brooch pin
    const shawl = lathe([[0.072, 0.578], [0.145, 0.555], [0.228, 0.45], [0.268, 0.31], [0.278, 0.23]], 32);
    const wp = shawl.attributes.position!;
    for (let i = 0; i < wp.count; i++) {
      const a = Math.atan2(wp.getX(i), wp.getZ(i));
      const front = Math.max(0, Math.cos(a));
      const back = Math.max(0, -Math.cos(a));
      const low = clamp((0.57 - wp.getY(i)) / 0.34);
      const yOff = low * (front * 0.09 - back * 0.13) + Math.sin(a * 8) * 0.008 * low;
      wp.setXYZ(i, wp.getX(i) * (1 + 0.05 * low), wp.getY(i) + yOff, wp.getZ(i) * 0.88);
    }
    shawl.computeVertexNormals();
    mesh(shawl, cloth(52, 3, 0.7), this.torsoLook);

    const pinMeta =
      look.pin === 'gold'
        ? { body: 0xe2ad3b, gem: 0xb92238, metalness: 0.78, rough: 0.24 }
        : look.pin === 'turquoise'
          ? { body: 0xb98245, gem: 0x26b2a6, metalness: 0.65, rough: 0.32 }
          : { body: 0xd9dee3, gem: 0xdfa73c, metalness: 0.74, rough: 0.26 };
    const pinMat = new THREE.MeshStandardMaterial({ color: pinMeta.body, metalness: pinMeta.metalness, roughness: pinMeta.rough });
    const gemMat = new THREE.MeshStandardMaterial({ color: pinMeta.gem, metalness: look.pin === 'turquoise' ? 0.18 : 0.65, roughness: 0.25 });
    const tupu = merge([
      at(new THREE.CylinderGeometry(0.022, 0.022, 0.005, 12), 0, 0.495, 0.158, Math.PI / 2),
      at(new THREE.CylinderGeometry(0.003, 0.0018, 0.085, 6), 0.006, 0.455, 0.161, 0, 0, 0.22),
    ]);
    mesh(tupu, pinMat, this.torsoLook);
    mesh(at(new THREE.SphereGeometry(0.0095, 8, 6), 0, 0.495, 0.162, 0, 0, 0, [1, 1, 0.45]), gemMat, this.torsoLook);

    // ---- 5. Harvest carrying bundle on her back
    this.bundleGroup.position.set(0, 0.38, -0.2);
    if (look.bundle === 'basket') {
      const bGeo = lathe([[0.02, -0.15], [0.11, -0.15], [0.145, -0.02], [0.16, 0.12], [0.145, 0.125], [0.125, -0.01], [0.02, -0.09]], 20);
      const bp2 = bGeo.attributes.position!;
      const bc = new Float32Array(bp2.count * 3);
      const cA = new THREE.Color(0xc29352);
      const cB = new THREE.Color(0x805428);
      const cR = new THREE.Color(0xa62336);
      const tmp = new THREE.Color();
      for (let i = 0; i < bp2.count; i++) {
        const an = Math.atan2(bp2.getZ(i), bp2.getX(i));
        const y = bp2.getY(i);
        tmp.copy(cA).lerp(cB, (Math.round((an / TAU) * 20) + Math.round((y + 0.15) * 28)) % 2 ? 0.72 : 0.12);
        if (y > 0.01 && y < 0.065) tmp.lerp(cR, 0.7);
        bc.set([tmp.r, tmp.g, tmp.b], i * 3);
      }
      bGeo.setAttribute('color', new THREE.BufferAttribute(bc, 3));
      mesh(bGeo, this.plain, this.bundleGroup);
    } else if (look.bundle === 'pack') {
      const packParts = merge([
        paint(at(softBox(0.24, 0.34, 0.15, 0.25, 2), 0, 0.02, -0.02), 0x1c6b70, 0.12),
        paint(at(softBox(0.17, 0.13, 0.06, 0.25, 2), 0, -0.07, -0.105), 0x258082, 0.1),
        paint(at(softBox(0.23, 0.07, 0.16, 0.35, 2), 0, 0.18, -0.02), 0xe0a733, 0.1),
        paint(at(new THREE.CylinderGeometry(0.048, 0.048, 0.24, 10), 0, 0.245, -0.02, 0, 0, Math.PI / 2), 0xc44332, 0.14),
      ]);
      mesh(packParts, this.plain, this.bundleGroup);
      mesh(at(new THREE.CylinderGeometry(0.025, 0.024, 0.048, 10), 0.145, -0.01, -0.05, 0.2, 0, 0.3), new THREE.MeshStandardMaterial({ color: 0xd0d6da, metalness: 0.72, roughness: 0.3 }), this.bundleGroup);
    } else {
      mesh(blob(0.18, 3, 0.12, 1.7, 4), cloth(11, 1.5, 1.5), this.bundleGroup);
    }

    // ---- 6. Sculpted Head, Neck, Nose, Ears & Brows
    const headY = 0.19;
    mesh(at(new THREE.CylinderGeometry(0.042, 0.05, 0.095, 12), 0, 0.032, -0.006), this.matteSkin, this.headLook);
    mesh(at(sculptedHeadGeo(look.skin), 0, headY, 0.008), this.skinMat, this.headLook);
    mesh(at(sculptedNoseGeo(skinPal.nose), 0, headY - 0.015, 0.145), this.skinMat, this.headLook);
    for (const s of [-1, 1]) {
      mesh(
        paint(beam(new THREE.Vector3(s * 0.032, headY + 0.052, 0.141), new THREE.Vector3(s * 0.077, headY + 0.044, 0.122), 0.0046, 0.0024, { sides: 5, bow: 0.18 }), hairCol),
        this.plain,
        this.headLook,
      );
      mesh(at(new THREE.SphereGeometry(0.026, 10, 8), s * 0.14, headY - 0.012, -0.008, 0, s * 0.2, 0, [0.42, 1.05, 0.72]), this.matteSkin, this.headLook);
    }

    // ---- 7. Sculpted Hairstyles
    const hairCap = new THREE.SphereGeometry(0.15, 22, 16, 0, TAU, 0, Math.PI * 0.64);
    const hp = hairCap.attributes.position!;
    for (let i = 0; i < hp.count; i++) {
      let x = hp.getX(i);
      let y = hp.getY(i) * 1.1;
      let z = hp.getZ(i) * 0.98;
      if (z > 0.035 && y < 0.085) {
        const part = clamp(Math.abs(x) / 0.085);
        y = Math.max(y, lerp(0.088, 0.042, part));
        z *= 0.95;
      }
      hp.setXYZ(i, x, y, z);
    }
    hairCap.computeVertexNormals();
    const hairParts: THREE.BufferGeometry[] = [paint(at(hairCap, 0, headY + 0.005, -0.008), hairCol, 0.22)];
    for (const s of [-1, 1]) {
      hairParts.push(
        paint(
          beam(new THREE.Vector3(s * 0.035, headY + 0.12, 0.1), new THREE.Vector3(s * 0.126, headY - 0.02, 0.015), 0.026, 0.018, { sides: 6, bow: 0.16, flat: 0.55 }),
          hairCol,
          0.18,
        ),
      );
    }
    if (look.hair === 'bun') {
      const bunY = look.hat === 'none' || look.hat === 'headband' ? headY + 0.145 : headY + 0.02;
      const bunZ = look.hat === 'none' || look.hat === 'headband' ? -0.105 : -0.165;
      hairParts.push(paint(at(blob(0.068, 2, 0.08, 2, 3), 0, bunY, bunZ, 0, 0, 0, [1.05, 0.9, 0.92]), hairCol, 0.2));
      hairParts.push(paint(at(new THREE.TorusGeometry(0.056, 0.011, 6, 16), 0, bunY - 0.015, bunZ + 0.025, Math.PI / 2 - 0.45), TEXTILE.red, 0.1));
      hairParts.push(
        paint(beam(new THREE.Vector3(-0.095, bunY - 0.02, bunZ - 0.01), new THREE.Vector3(0.095, bunY + 0.05, bunZ - 0.01), 0.005, 0.003, { sides: 5 }), 0x8f5b34),
        paint(beam(new THREE.Vector3(0.085, bunY - 0.03, bunZ - 0.015), new THREE.Vector3(-0.085, bunY + 0.045, bunZ - 0.015), 0.005, 0.003, { sides: 5 }), 0x8f5b34),
      );
    } else if (look.hair === 'waves') {
      const waveLen = 0.28;
      const waveShell = lathe([[0.152, 0.02], [0.162, -0.07], [0.175, -0.18], [0.155, -waveLen]], 20);
      const wp2 = waveShell.attributes.position!;
      for (let i = 0; i < wp2.count; i++) {
        const x = wp2.getX(i);
        const y = wp2.getY(i);
        const z = wp2.getZ(i);
        const a = Math.atan2(x, z);
        if (Math.cos(a) > 0.2) {
          wp2.setXYZ(i, x * 0.94, Math.max(y, -0.02), Math.min(z, 0.025));
        } else {
          const d = clamp(-y / waveLen);
          const wave = 1 + Math.sin(a * 7 + d * 6) * 0.08 * d;
          wp2.setXYZ(i, x * wave, y, z * wave - d * 0.025);
        }
      }
      waveShell.computeVertexNormals();
      hairParts.push(paint(at(waveShell, 0, headY, -0.01), hairCol, 0.22));
    }
    mesh(merge(hairParts), this.plain, this.hairGroup);

    if (look.hair === 'braids') {
      for (const s of [-1, 1]) {
        const br = new THREE.Group();
        br.position.set(s * 0.095, headY - 0.048, -0.072);
        this.hairGroup.add(br);
        const bParts: THREE.BufferGeometry[] = [
          paint(sculptedBraid(s, 0.42, 1), hairCol, 0.2),
          paint(at(new THREE.CylinderGeometry(0.018, 0.016, 0.028, 8), s * 0.004, -0.422, -0.048), TEXTILE.magenta, 0.1),
          paint(at(new THREE.ConeGeometry(0.022, 0.075, 8), s * 0.004, -0.468, -0.048), hairCol, 0.15),
        ];
        mesh(merge(bParts), this.plain, br);
        this.braids.push(br);
      }
    } else if (look.hair === 'plait') {
      const br = new THREE.Group();
      br.position.set(0, headY - 0.04, -0.125);
      this.hairGroup.add(br);
      const bParts: THREE.BufferGeometry[] = [
        paint(sculptedBraid(0, 0.46, 1.32), hairCol, 0.2),
        paint(at(new THREE.CylinderGeometry(0.023, 0.02, 0.032, 8), 0, -0.462, -0.048), TEXTILE.marigold, 0.1),
        paint(at(new THREE.ConeGeometry(0.028, 0.085, 8), 0, -0.515, -0.048), hairCol, 0.15),
      ];
      mesh(merge(bParts), this.plain, br);
      this.braids.push(br);
    }

    // ---- 8. Headwear variants
    this.buildHat(look.hat, headY, cloth, mesh);

    // ---- 9. Arms & Hands
    this.arms.forEach((a, idx) => {
      const s = idx ? 1 : -1;
      mesh(paint(lathe([[0.005, 0.035], [0.052, 0.01], [0.048, -0.08], [0.04, -0.22], [0.005, -0.25]], 12), outPal.bodice, 0.14), this.plain, a.upperSlot);
      mesh(paint(lathe([[0.005, 0.025], [0.04, 0.005], [0.036, -0.11], [0.048, -0.175], [0.032, -0.185]], 12), outPal.bodice, 0.14), this.plain, a.lowerSlot);
      mesh(paint(lathe([[0.044, -0.145], [0.052, -0.168], [0.05, -0.188]], 12), outPal.cuff, 0.08), this.plain, a.lowerSlot);
      mesh(at(stylizedHandGeo(s, skinPal.base), 0, -0.185, 0.004), this.skinMat, a.lowerSlot);
    });

    // ---- 10. Legs & Ojota Sandals
    for (const l of this.legs) {
      mesh(paint(lathe([[0.005, 0.035], [0.058, 0], [0.048, -0.25], [0.005, -0.29]], 12), outPal.tights, 0.1), this.plain, l.thighSlot);
      mesh(paint(lathe([[0.005, 0.025], [0.046, 0], [0.047, -0.11], [0.033, -0.28], [0.005, -0.3]], 12), outPal.tights, 0.1), this.plain, l.shinSlot);
      mesh(paint(lathe([[0.044, -0.17], [0.042, -0.215], [0.037, -0.245]], 12), outPal.sock, 0.1), this.plain, l.shinSlot);
      mesh(at(softBox(0.072, 0.046, 0.15, 0.42, 2), 0, -0.305, 0.036), this.matteSkin, l.shinSlot);
      mesh(
        paint(
          merge([
            at(softBox(0.088, 0.022, 0.185, 0.3, 2), 0, -0.329, 0.036),
            at(softBox(0.092, 0.016, 0.028, 0.35, 2), 0, -0.285, 0.068),
            at(softBox(0.084, 0.036, 0.02, 0.35, 2), 0, -0.295, -0.028),
          ]),
          0x482a1a,
          0.12,
        ),
        this.plain,
        l.shinSlot,
      );
    }
  }

  private buildHat(
    kind: CookLook['hat'],
    headY: number,
    cloth: (seed: number, sx?: number, sy?: number, pal?: string[]) => THREE.MeshStandardMaterial,
    mesh: (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D) => THREE.Mesh,
  ) {
    if (kind === 'none') return;
    const hat = new THREE.Group();
    this.hatGroup.add(hat);

    if (kind === 'montera') {
      hat.position.set(0, headY + 0.132, -0.008);
      hat.rotation.set(-0.08, 0, 0.03);
      const crown = lathe([[0.005, 0.092], [0.09, 0.088], [0.136, 0.056], [0.146, 0.008], [0.125, -0.008]], 28);
      mesh(paint(crown, 0x8e1b30, 0.18), this.plain, hat);
      const brim = lathe([[0.118, 0.008], [0.19, 0.016], [0.272, 0.052], [0.285, 0.062], [0.278, 0.048], [0.186, 0.002], [0.118, -0.004]], 36);
      mesh(paint(brim, 0x261722, 0.12), this.plain, hat);
      const hatBand = lathe([[0.192, 0.024], [0.236, 0.04], [0.274, 0.061]], 36);
      mesh(hatBand, cloth(23, 6, 0.4), hat);
      const trimParts: THREE.BufferGeometry[] = [];
      const pal = [TEXTILE.red, TEXTILE.marigold, TEXTILE.magenta, TEXTILE.turquoise, TEXTILE.cream];
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * TAU;
        const len = 0.038 + noise2(i, 3) * 0.012;
        trimParts.push(
          paint(at(softBox(0.011, len, 0.007, 0.25, 1), Math.cos(a) * 0.281, 0.036 - len * 0.35, Math.sin(a) * 0.281, 0, -a), pal[i % 5]!, 0.1),
        );
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        trimParts.push(
          paint(at(softBox(0.024, 0.012, 0.016, 0.38, 1), 0.14 + Math.cos(a) * 0.022, 0.052, 0.075 + Math.sin(a) * 0.022, 0.25, -a), i % 2 ? TEXTILE.marigold : 0xe8694a),
        );
      }
      trimParts.push(paint(at(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 8), 0.14, 0.056, 0.075), TEXTILE.cream));
      mesh(merge(trimParts), this.plain, hat);
      return;
    }

    if (kind === 'sombrero') {
      hat.position.set(0, headY + 0.105, -0.008);
      hat.rotation.set(-0.07, 0, 0.02);
      const crown = lathe([[0.005, 0.155], [0.095, 0.15], [0.136, 0.115], [0.145, 0.012], [0.135, -0.008]], 28);
      const cp = crown.attributes.position!;
      for (let i = 0; i < cp.count; i++) {
        const y = cp.getY(i);
        const x = cp.getX(i);
        if (y > 0.12) cp.setY(i, y - 0.018 * Math.exp(-(x * x) * 140));
      }
      crown.computeVertexNormals();
      mesh(paint(crown, 0x6b4b34, 0.18), this.plain, hat);
      const brim = lathe([[0.132, 0.016], [0.22, 0.006], [0.295, 0.024], [0.298, 0.012], [0.215, -0.006], [0.13, 0.004]], 36);
      mesh(paint(brim, 0x62432e, 0.16), this.plain, hat);
      const band = lathe([[0.148, 0.052], [0.15, 0.018]], 28);
      mesh(band, cloth(37, 4, 0.35), hat);
      const feather = paint(at(softBox(0.018, 0.11, 0.006, 0.35, 2), 0.146, 0.095, 0.025, 0.15, 0.3, -0.22), 0xefe5d0, 0.08);
      mesh(feather, this.plain, hat);
      return;
    }

    if (kind === 'chullo') {
      hat.position.set(0, headY + 0.055, -0.012);
      hat.rotation.set(-0.08, 0, 0);
      const dome = lathe([[0.005, 0.22], [0.055, 0.19], [0.125, 0.135], [0.154, 0.06], [0.156, 0.0]], 28);
      mesh(dome, cloth(23, 3, 1.1, TEXTILE_PALETTES['weaver-gold']), hat);
      const parts: THREE.BufferGeometry[] = [
        paint(at(new THREE.TorusGeometry(0.153, 0.014, 7, 26), 0, 0.002, 0, Math.PI / 2), TEXTILE.marigold, 0.1),
        paint(at(blob(0.034, 2, 0.18, 3, 5), 0, 0.238, 0), TEXTILE.turquoise, 0.14),
      ];
      for (const s of [-1, 1]) {
        parts.push(
          paint(at(softBox(0.02, 0.135, 0.075, 0.38, 2), s * 0.152, -0.062, -0.005, 0, 0, s * 0.06), TEXTILE.red, 0.12),
          paint(beam(new THREE.Vector3(s * 0.155, -0.125, -0.005), new THREE.Vector3(s * 0.148, -0.245, 0.025), 0.007, 0.006, { sides: 5 }), TEXTILE.magenta),
          paint(at(new THREE.ConeGeometry(0.02, 0.048, 7), s * 0.148, -0.265, 0.025), TEXTILE.marigold, 0.1),
        );
      }
      mesh(merge(parts), this.plain, hat);
      return;
    }

    if (kind === 'headband') {
      hat.position.set(0, headY + 0.068, -0.005);
      hat.rotation.set(-0.18, 0, 0);
      const band = lathe([[0.151, 0.028], [0.155, 0.0], [0.152, -0.028]], 28);
      mesh(band, cloth(37, 4, 0.35), hat);
      const rosette: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        rosette.push(paint(at(softBox(0.022, 0.018, 0.01, 0.38, 1), 0.138, 0.015 + Math.sin(a) * 0.018, 0.055 + Math.cos(a) * 0.018, 0, -0.9), i % 2 ? 0xd9285b : 0xf2a532));
      }
      rosette.push(paint(at(new THREE.SphereGeometry(0.012, 8, 6), 0.144, 0.015, 0.058), TEXTILE.cream));
      mesh(merge(rosette), this.plain, hat);
      return;
    }

    if (kind === 'retro-cap') {
      hat.position.set(0, headY + 0.06, -0.012);
      hat.rotation.set(-0.1, 0, 0);
      const capCrown = lathe([[0.005, 0.148], [0.088, 0.136], [0.145, 0.085], [0.154, 0.01], [0.148, -0.005]], 26);
      mesh(paint(capCrown, 0x16a7a5, 0.1), this.plain, hat);
      const visor = at(softBox(0.21, 0.012, 0.135, 0.35, 2), 0, 0.008, 0.165, 0.12);
      const patch = at(softBox(0.064, 0.036, 0.012, 0.38, 1), 0, 0.062, 0.148, -0.22);
      const button = at(new THREE.SphereGeometry(0.011, 8, 6), 0, 0.152, 0);
      mesh(merge([paint(visor, 0x5b2a9d, 0.08), paint(patch, 0xff3d9a), paint(button, 0xffe14a)]), this.plain, hat);
      const shades = merge([
        paint(at(softBox(0.058, 0.028, 0.016, 0.3, 1), -0.042, 0.032, 0.166, -0.45, -0.22), 0x2b1548),
        paint(at(softBox(0.058, 0.028, 0.016, 0.3, 1), 0.042, 0.032, 0.166, -0.45, 0.22), 0x2b1548),
        paint(at(softBox(0.165, 0.01, 0.01, 0.2, 1), 0, 0.045, 0.162, -0.45), 0xffe14a),
      ]);
      mesh(shades, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.2 }), hat);
      return;
    }

    if (kind === 'caravan-hat') {
      // Chasqui Sun-Crown: woven golden totora reed sun-brim with brass sun medallion & trailing ribbons.
      hat.position.set(0, headY + 0.115, -0.008);
      hat.rotation.set(-0.08, 0, 0.015);
      const crown = lathe([[0.005, 0.115], [0.095, 0.112], [0.142, 0.07], [0.15, 0.012], [0.135, -0.006]], 28);
      mesh(paint(crown, 0xd8a852, 0.16), this.plain, hat);
      const brim = lathe([[0.135, 0.016], [0.23, 0.028], [0.315, 0.048], [0.312, 0.036], [0.225, 0.014], [0.132, 0.004]], 36);
      mesh(paint(brim, 0xc7923f, 0.18), this.plain, hat);
      const band = lathe([[0.152, 0.056], [0.155, 0.018]], 28);
      mesh(band, cloth(41, 4, 0.38, TEXTILE_PALETTES.festival), hat);
      const brass = new THREE.MeshStandardMaterial({ color: 0xf0be48, metalness: 0.75, roughness: 0.26 });
      const sunParts: THREE.BufferGeometry[] = [at(new THREE.CylinderGeometry(0.036, 0.036, 0.01, 14), 0, 0.062, 0.154, Math.PI / 2)];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        sunParts.push(at(new THREE.ConeGeometry(0.01, 0.032, 4), Math.cos(a) * 0.046, 0.062 + Math.sin(a) * 0.046, 0.154, 0, 0, a - Math.PI / 2));
      }
      mesh(merge(sunParts), brass, hat);
      const ribbons = merge([
        paint(at(softBox(0.022, 0.24, 0.008, 0.2, 1), -0.045, -0.08, -0.17, 0.18, 0, -0.14), 0xd43356, 0.08),
        paint(at(softBox(0.022, 0.21, 0.008, 0.2, 1), 0.045, -0.07, -0.17, 0.16, 0, 0.16), 0x2aa49c, 0.08),
      ]);
      mesh(ribbons, this.plain, hat);
    }
  }

  update(dt: number, speed: number, time: number, onStairs: boolean) {
    for (const k of Object.keys(this.k) as (keyof typeof this.k)[]) this.k[k] = damp(this.k[k], this.pose === k ? 1 : 0, 8, dt);
    const { kneel, carry, sit, work, cheer, pet } = this.k;
    this.stride = damp(this.stride, clamp(speed / 3.4), 10, dt);
    this.phase += dt * speed * (onStairs ? 3.1 : 2.7);
    const w = this.stride;
    const p = this.phase;
    const sw = Math.sin(p);
    const breathe = Math.sin(time * 1.9) * 0.007;
    const down = kneel * 0.31 + sit * 0.15 + pet * 0.22;
    this.spinShown = damp(this.spinShown, this.previewSpin, 9, dt);
    this.body.rotation.y = this.spinShown;
    this.body.position.y = Math.abs(Math.cos(p)) * 0.042 * w - down;
    this.body.rotation.z = sw * 0.032 * w;
    this.torso.rotation.x = 0.06 * w + kneel * 0.45 + work * 0.16 + pet * 0.4 + breathe;
    this.torso.rotation.y = sw * 0.085 * w;
    this.torso.position.y = 0.74 + breathe;
    this.head.rotation.x = -this.torso.rotation.x * 0.55 + kneel * 0.1 + work * 0.28;
    this.head.rotation.y = (noise2(time * 0.35, 4) - 0.5) * 0.85 * (1 - w) * (1 - kneel) * (1 - work) * (Math.abs(this.previewSpin) < 0.01 ? 1 : 0.2) - sw * 0.05 * w;
    this.head.rotation.z = Math.sin(time * 0.7) * 0.02;
    this.legs.forEach((l, i) => {
      const q = Math.sin(p + (i ? Math.PI : 0));
      l.hip.rotation.x = -q * 0.48 * w - kneel * (i ? 1.25 : 0.2) - sit * 1.38 - pet * (i ? 1.15 : 0.2);
      l.knee.rotation.x = Math.max(0, Math.cos(p + (i ? Math.PI : 0))) * 0.72 * w + kneel * 1.45 + sit * 1.38 + pet * 1.25;
    });
    // Keep the entire pollera ensemble draped cleanly over her thighs/knees while walking, sitting, or kneeling.
    this.skirtWrap.rotation.x = -sit * 0.24 - kneel * 0.28 - pet * 0.2;
    this.skirtWrap.position.z = sit * 0.055 + kneel * 0.045 + pet * 0.03;
    this.skirtWrap.scale.set(
      1 + w * 0.035 + sit * 0.08 + kneel * 0.06,
      1,
      1 + Math.abs(sw) * 0.095 * w + sit * 0.26 + kneel * 0.22 + pet * 0.14,
    );
    if (this.digTimer > 0) this.digTimer = Math.max(0, this.digTimer - dt);
    if (this.netTimer > 0) this.netTimer = Math.max(0, this.netTimer - dt);
    this.digActive = damp(this.digActive, this.digTimer > 0 && kneel > 0.2 ? 1 : 0, 7, dt);
    if (this.digActive > 0.01) this.digSwing += dt * 5.2 * (0.45 + 0.55 * this.digActive);
    const dig = kneel * this.digActive * (0.5 + 0.5 * Math.sin(this.digSwing));
    const netT = this.netTimer > 0 ? 1 - this.netTimer / 0.62 : 0;
    const netArc = this.netTimer > 0 ? Math.sin(netT * Math.PI) : 0;
    this.arms.forEach((a, i) => {
      const s = i ? 1 : -1;
      const q = Math.sin(p + (i ? 0 : Math.PI));
      const netRaise = i === 1 && this.netTimer > 0 ? Math.sin(clamp(netT * 1.45) * Math.PI) * 2.1 - clamp((netT - 0.35) * 2.2) * 1.35 : 0;
      a.sh.rotation.x = -q * 0.52 * w * (1 - carry) - carry * 0.95 - kneel * (0.85 + dig * 0.52) - work * (0.95 + Math.sin(time * 5 + i) * 0.05) - cheer * 2.6 - pet * (i ? 1.2 + Math.sin(time * 5) * 0.15 : 0.2) - sit * 0.5 - netRaise;
      a.sh.rotation.z = s * (0.12 + w * 0.05 - carry * 0.2 - kneel * 0.1 + cheer * 0.35 - work * 0.18) + (i === 1 ? netArc * 0.28 : 0);
      a.el.rotation.x = -0.22 - 0.32 * w * (1 - carry) - carry * 0.75 - kneel * (0.55 - dig * 0.18) - work * 0.7 - sit * 0.6 - (i === 1 ? netArc * 0.35 : 0);
      a.el.rotation.z = -s * (carry * 0.22 + kneel * 0.2);
    });
    this.braids.forEach((b, i) => {
      b.rotation.x = -0.04 + this.torso.rotation.x * 0.6 - Math.abs(sw) * 0.16 * w;
      b.rotation.z = (this.braids.length === 1 ? 0 : i ? -1 : 1) * -0.05 + Math.sin(time * 1.6 + i) * 0.02 + sw * 0.08 * w;
    });
    const f = 0.48 + this.load * 0.62;
    const sc = damp(this.bundleGroup.scale.x, f, 6, dt);
    this.bundleGroup.scale.set(sc, sc * 0.96, sc * 0.88);
    this.bundleGroup.position.z = -0.14 - sc * 0.1;
    this.hoe.visible = kneel > 0.4 && this.netTimer <= 0;
    this.net.visible = this.netTimer > 0.01;
    this.blink -= dt;
    if (this.blink < -0.12) this.blink = 1.6 + Math.random() * 3.5;
    for (const l of this.lids) l.visible = this.blink < 0;
  }
}
