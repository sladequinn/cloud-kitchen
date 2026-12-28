import * as THREE from 'three';
import { clamp, damp, lerp, noise2, TAU } from '../core/math';
import { at, beam, blob, lathe as turn, merge, paint, softBox } from '../world/geo';
import { surf, TEXTILE, textileTexture } from '../world/materials';

export type Pose = 'free' | 'kneel' | 'carry' | 'sit' | 'work' | 'cheer' | 'pet';

const SKIN = 0xb9754c;
const HAIR = 0x1a1317;
/** Garment profiles read top to bottom; the lathe wants them the other way up. */
const lathe = (p: [number, number][], seg: number) => turn([...p].reverse(), seg);

/** Sculpted tapered folk-art braid with woven chevron ridges instead of stacked spheres. */
function sculptedBraid(side: number, len = 0.44): THREE.BufferGeometry {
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
    const r = lerp(0.029, 0.015, Math.pow(t, 0.85));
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
function sculptedHeadGeo(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.142, 26, 20);
  const p = g.attributes.position!;
  const col = new Float32Array(p.count * 3);
  const base = new THREE.Color(SKIN);
  const warm = new THREE.Color(0xc96949);
  const shade = new THREE.Color(0x965736);
  const c = new THREE.Color();

  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    let y = p.getY(i);
    let z = p.getZ(i);

    const ny = y / 0.142;
    const nz = z / 0.142;

    // Lengthen slightly into a graceful oval; taper the lower jaw cleanly to a sculpted chin.
    y *= 1.12;
    if (ny < 0) {
      const jawT = clamp(-ny);
      const taper = 1 - jawT * 0.34;
      x *= taper;
      z *= 1 - jawT * 0.16;
      if (z > 0) z += Math.pow(jawT, 1.4) * 0.012; // delicate pointed chin
    } else {
      // Subtle cranium taper at temples.
      x *= 1 - ny * 0.04;
      z *= 0.98;
    }

    // High stylized cheekbones + gentle brow plane.
    const cheek = Math.exp(-((ny + 0.12) ** 2) * 14) * Math.max(0, nz);
    x *= 1 + cheek * 0.07;
    if (z > 0) {
      const brow = Math.exp(-((ny - 0.28) ** 2) * 28) * Math.exp(-((x / 0.12) ** 2) * 2.5);
      z += brow * 0.008;
      // Subtle eye-socket recess so eyes sit naturally instead of floating on a ball.
      const eyeL = Math.exp(-(((Math.abs(x) - 0.05) / 0.032) ** 2)) * Math.exp(-(((ny - 0.05) / 0.18) ** 2));
      z -= eyeL * 0.009;
    }

    p.setXYZ(i, x, y, z);

    // Subtle painterly skin shading: warm terracotta glow on cheeks/nose, soft ochre shadow under jaw.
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
function sculptedNoseGeo(): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(0.015, 0.052, 5);
  const p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    // Flatten slightly side-to-side, angle forward toward tip.
    const t = clamp(0.5 - y / 0.052);
    p.setXYZ(i, x * 0.72, y, z * 0.85 + t * 0.016);
  }
  g.computeVertexNormals();
  return paint(g, 0xbf744a, 0.04);
}

/** Graceful stylized hand: tapered flat-planed palm + angled thumb. */
function stylizedHandGeo(side: number): THREE.BufferGeometry {
  const palm = at(softBox(0.044, 0.068, 0.022, 0.32, 2), 0, -0.026, 0.004, 0.06);
  const fingers = at(softBox(0.038, 0.044, 0.016, 0.38, 2), 0, -0.062, 0.01, 0.24);
  const thumb = at(softBox(0.015, 0.036, 0.015, 0.38, 2), -side * 0.024, -0.028, 0.014, 0.15, 0, -side * 0.42);
  return paint(merge([palm, fingers, thumb]), SKIN, 0.04);
}

/** The player: a nimble highland cook in a sculpted Andean montera hat and woven lliclla shawl. */
export class Cook {
  readonly root = new THREE.Group();
  readonly hand = new THREE.Group();
  pose: Pose = 'free';
  /** 0..1 fullness of the bundle on her back. */
  load = 0;
  private body = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private skirt: THREE.Mesh;
  private bundle: THREE.Mesh;
  private arms: { sh: THREE.Group; el: THREE.Group }[] = [];
  private legs: { hip: THREE.Group; knee: THREE.Group }[] = [];
  private braids: THREE.Group[] = [];
  private lids: THREE.Mesh[] = [];
  private phase = 0;
  private stride = 0;
  private hoe: THREE.Group;
  private k = { kneel: 0, carry: 0, sit: 0, work: 0, cheer: 0, pet: 0 };
  private blink = 2;
  digSwing = 0;
  private digTimer = 0;
  private digActive = 0;

  /** Keeps the kneeling scoop motion running smoothly for a brief beat. */
  pulseDig(duration = 0.42) {
    this.digTimer = Math.max(this.digTimer, duration);
  }

  constructor() {
    const cloth = (seed: number, sx = 1, sy = 1) => {
      const t = textileTexture(seed);
      t.repeat.set(sx, sy);
      return surf({ kind: 'cloth', color: 0xffffff, map: t, bump: 0.7, scale: 2, space: 'object', side: THREE.DoubleSide });
    };
    const plain = surf({ kind: 'plain', color: 0xffffff, vertexColors: true, roughness: 0.88 });
    const skinMat = surf({ kind: 'plain', color: 0xffffff, vertexColors: true, roughness: 0.86 });
    const matteSkin = new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.86 });
    const metal = new THREE.MeshStandardMaterial({ color: 0xd9dee3, metalness: 0.72, roughness: 0.28 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xdfa73c, metalness: 0.68, roughness: 0.3 });

    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D) => {
      const o = new THREE.Mesh(g, m);
      o.castShadow = o.receiveShadow = true;
      parent.add(o);
      return o;
    };

    this.root.add(this.body);
    this.body.add(this.torso);
    // Refined heroic storybook proportions: longer legs, cinched waist, graceful neck & sculpted head.
    this.torso.position.y = 0.74;

    // Architectural pleated pollera skirt with rhythmic crisp folds + under-petticoat peek.
    const skirtG = lathe([[0.132, 0.16], [0.162, 0.06], [0.245, -0.14], [0.33, -0.37], [0.342, -0.43], [0.315, -0.42]], 36);
    const sp = skirtG.attributes.position!;
    for (let i = 0; i < sp.count; i++) {
      const a = Math.atan2(sp.getZ(i), sp.getX(i));
      const d = clamp((0.16 - sp.getY(i)) / 0.58);
      const pleat = Math.sin(a * 14) * 0.052 * d + Math.cos(a * 7) * 0.015 * d;
      sp.setXYZ(i, sp.getX(i) * (1 + pleat), sp.getY(i), sp.getZ(i) * (1 + pleat) * 0.94);
    }
    skirtG.computeVertexNormals();
    this.skirt = mesh(paint(skirtG, 0x7e1d34, 0.18), plain, this.torso);

    // Indigo under-skirt peek + woven geometric hem band.
    const petticoat = lathe([[0.295, -0.37], [0.322, -0.455], [0.3, -0.45]], 32);
    mesh(paint(petticoat, 0x23253a, 0.14), plain, this.torso);
    const hem = lathe([[0.292, -0.27], [0.333, -0.365], [0.348, -0.428]], 36);
    const hp0 = hem.attributes.position!;
    for (let i = 0; i < hp0.count; i++) {
      const a = Math.atan2(hp0.getZ(i), hp0.getX(i));
      const d = clamp((0.16 - hp0.getY(i)) / 0.58);
      const pleat = Math.sin(a * 14) * 0.052 * d + Math.cos(a * 7) * 0.015 * d;
      hp0.setXYZ(i, hp0.getX(i) * (1 + pleat), hp0.getY(i), hp0.getZ(i) * (1 + pleat) * 0.94);
    }
    hem.computeVertexNormals();
    mesh(hem, cloth(15, 5, 0.35), this.torso);

    // Cinched woven chumpi waist belt with side hanging woven ties.
    const sash = lathe([[0.139, 0.185], [0.146, 0.145], [0.155, 0.095]], 24);
    mesh(sash, cloth(37, 3, 0.35), this.torso);
    const tie = merge([
      paint(at(softBox(0.032, 0.22, 0.01, 0.2, 2), 0.155, 0.01, 0.075, 0.08, 0.4, 0.18), TEXTILE.marigold, 0.1),
      paint(at(softBox(0.028, 0.18, 0.01, 0.2, 2), 0.142, 0.025, 0.095, 0.1, 0.55, 0.1), TEXTILE.magenta, 0.1),
    ]);
    mesh(tie, plain, this.torso);

    // Tailored Andean chaqueta bodice: sculpted waist tapering gracefully into crisp shoulders.
    const bodice = lathe([[0.052, 0.57], [0.11, 0.55], [0.168, 0.48], [0.162, 0.34], [0.132, 0.19], [0.14, 0.12]], 24);
    const bp = bodice.attributes.position!;
    for (let i = 0; i < bp.count; i++) bp.setZ(i, bp.getZ(i) * 0.84);
    bodice.computeVertexNormals();
    mesh(paint(bodice, 0x25656b, 0.14), plain, this.torso);

    // Crisp woven cream collar trim at neckline.
    const collar = lathe([[0.068, 0.578], [0.095, 0.555], [0.088, 0.535]], 20);
    mesh(paint(collar, 0xefe3c8, 0.08), plain, this.torso);

    // Tailored half-apron with woven pocket panel.
    const apron = new THREE.PlaneGeometry(0.3, 0.5, 10, 10);
    const ap = apron.attributes.position!;
    for (let i = 0; i < ap.count; i++) {
      const x = ap.getX(i);
      const y = ap.getY(i);
      const d = clamp(0.5 - y / 0.5);
      const r = lerp(0.146, 0.315, d) + 0.01;
      const a = x / 0.22;
      ap.setXYZ(i, Math.sin(a) * r, y - 0.09, Math.cos(a) * r * 0.94);
    }
    apron.computeVertexNormals();
    mesh(paint(apron, 0xeee3cb, 0.1), surf({ kind: 'plain', color: 0xffffff, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), this.torso);
    mesh(at(new THREE.PlaneGeometry(0.16, 0.1, 6, 1), 0, 0, 0), cloth(37, 1, 0.4), this.torso).position.set(0, -0.14, 0.285);

    // Lliclla: sweeping angular shoulder cape with pointed folk-art back drape + silver tupu brooch.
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
    mesh(shawl, cloth(52, 3, 0.7), this.torso);

    // Silver tupu spoon-pin brooch holding the shawl at the chest.
    const tupu = merge([
      at(new THREE.CylinderGeometry(0.022, 0.022, 0.005, 12), 0, 0.495, 0.158, Math.PI / 2),
      at(new THREE.CylinderGeometry(0.003, 0.0018, 0.085, 6), 0.006, 0.455, 0.161, 0, 0, 0.22),
    ]);
    mesh(tupu, metal, this.torso);
    mesh(at(new THREE.SphereGeometry(0.009, 8, 6), 0, 0.495, 0.162, 0, 0, 0, [1, 1, 0.45]), gold, this.torso);

    // Harvest carrying bundle tucked neatly against the lliclla back.
    this.bundle = mesh(blob(0.18, 3, 0.12, 1.7, 4), cloth(11, 1.5, 1.5), this.torso);
    this.bundle.position.set(0, 0.38, -0.2);

    // Sculpted stylized head & graceful slender neck.
    this.head.position.set(0, 0.585, 0.005);
    this.torso.add(this.head);
    mesh(at(new THREE.CylinderGeometry(0.042, 0.05, 0.095, 12), 0, 0.032, -0.006), matteSkin, this.head);

    const headY = 0.19;
    mesh(at(sculptedHeadGeo(), 0, headY, 0.008), skinMat, this.head);
    mesh(at(sculptedNoseGeo(), 0, headY - 0.015, 0.145), skinMat, this.head);

    // Expressive stylized almond eyes + crisp winged upper lashes + arched brows (no Fisher-Price marbles!).
    const ink = new THREE.MeshStandardMaterial({ color: 0x1a1114, roughness: 0.42 });
    const glint = new THREE.MeshStandardMaterial({ color: 0xfff6e5, roughness: 0.35, emissive: 0x3b3328, emissiveIntensity: 0.4 });
    const lip = new THREE.MeshStandardMaterial({ color: 0x7b322c, roughness: 0.72 });

    for (const s of [-1, 1]) {
      // Flat almond eye plane slightly angled to follow cheek curvature.
      const eye = mesh(at(new THREE.SphereGeometry(0.021, 14, 10), s * 0.051, headY + 0.008, 0.134, 0, s * 0.26, s * 0.08, [1.05, 0.92, 0.26]), ink, this.head);
      eye.castShadow = false;
      // Subtle winged upper lash arc framing the top of the eye.
      const lash = new THREE.TorusGeometry(0.022, 0.0038, 5, 12, Math.PI * 0.92);
      mesh(at(lash, s * 0.052, headY + 0.01, 0.136, 0.12, s * 0.26, 0.08 + (s < 0 ? 0.06 : -0.06)), ink, this.head).castShadow = false;
      // Small warm painterly catchlight (not glowing plastic).
      mesh(at(new THREE.SphereGeometry(0.0042, 6, 6), s * 0.051 + 0.006, headY + 0.014, 0.1405, 0, 0, 0, [1, 1, 0.4]), glint, this.head).castShadow = false;

      // Blink lid matching matte skin.
      const lid = mesh(at(new THREE.SphereGeometry(0.024, 10, 8), 0, 0, 0, 0, s * 0.26, 0, [1.08, 0.98, 0.32]), matteSkin, this.head);
      lid.position.set(s * 0.051, headY + 0.008, 0.136);
      lid.visible = false;
      lid.castShadow = false;
      this.lids.push(lid);

      // Sculpted arched eyebrow.
      mesh(
        paint(beam(new THREE.Vector3(s * 0.032, headY + 0.052, 0.141), new THREE.Vector3(s * 0.077, headY + 0.044, 0.122), 0.0046, 0.0024, { sides: 5, bow: 0.18 }), HAIR),
        plain,
        this.head,
      );
      // Refined sculpted ears.
      mesh(at(new THREE.SphereGeometry(0.026, 10, 8), s * 0.14, headY - 0.012, -0.008, 0, s * 0.2, 0, [0.42, 1.05, 0.72]), matteSkin, this.head);
    }

    // Delicate warm smile arc.
    const smile = new THREE.TorusGeometry(0.026, 0.0038, 5, 14, Math.PI * 0.68);
    mesh(at(smile, 0, headY - 0.054, 0.136, 0.06, 0, Math.PI + Math.PI * 0.16), lip, this.head).castShadow = false;

    // Sculpted center-parted hair with sweeping temple planes framing her face.
    const hairCap = new THREE.SphereGeometry(0.15, 22, 16, 0, TAU, 0, Math.PI * 0.64);
    const hp = hairCap.attributes.position!;
    for (let i = 0; i < hp.count; i++) {
      let x = hp.getX(i);
      let y = hp.getY(i) * 1.1;
      let z = hp.getZ(i) * 0.98;
      if (z > 0.035 && y < 0.085) {
        // Center part sweep framing the forehead cleanly.
        const part = clamp(Math.abs(x) / 0.085);
        y = Math.max(y, lerp(0.088, 0.042, part));
        z *= 0.95;
      }
      hp.setXYZ(i, x, y, z);
    }
    hairCap.computeVertexNormals();
    const hairParts: THREE.BufferGeometry[] = [paint(at(hairCap, 0, headY + 0.005, -0.008), HAIR, 0.22)];
    for (const s of [-1, 1]) {
      // Sweeping temple side-locks that tuck behind the ears.
      hairParts.push(
        paint(
          at(
            beam(
              new THREE.Vector3(s * 0.035, headY + 0.12, 0.1),
              new THREE.Vector3(s * 0.126, headY - 0.02, 0.015),
              0.026,
              0.018,
              { sides: 6, bow: 0.16, flat: 0.55 },
            ),
            0,
            0,
            0,
          ),
          HAIR,
          0.18,
        ),
      );
    }
    mesh(merge(hairParts), plain, this.head);

    // Sculpted continuous tapered braids with woven magenta ties & tapered yarn tassels.
    for (const s of [-1, 1]) {
      const br = new THREE.Group();
      br.position.set(s * 0.095, headY - 0.048, -0.072);
      this.head.add(br);
      const bParts: THREE.BufferGeometry[] = [
        paint(sculptedBraid(s, 0.42), HAIR, 0.2),
        paint(at(new THREE.CylinderGeometry(0.018, 0.016, 0.028, 8), s * 0.004, -0.422, -0.048), TEXTILE.magenta, 0.1),
        paint(at(new THREE.ConeGeometry(0.022, 0.075, 8), s * 0.004, -0.468, -0.048), HAIR, 0.15),
      ];
      mesh(merge(bParts), plain, br);
      this.braids.push(br);
    }

    // Architectural Cusco Montera: crisp sculpted upturned dish brim, woven geometric band, pleated fringe & ribbon tassel.
    const hat = new THREE.Group();
    hat.position.set(0, headY + 0.132, -0.008);
    hat.rotation.x = -0.08;
    hat.rotation.z = 0.03;
    this.head.add(hat);

    const crown = lathe([[0.005, 0.092], [0.09, 0.088], [0.136, 0.056], [0.146, 0.008], [0.125, -0.008]], 28);
    mesh(paint(crown, 0x8e1b30, 0.18), plain, hat);

    // Crisp upturned saucer brim with subtle scalloped character.
    const brim = lathe([[0.118, 0.008], [0.19, 0.016], [0.272, 0.052], [0.285, 0.062], [0.278, 0.048], [0.186, 0.002], [0.118, -0.004]], 36);
    mesh(paint(brim, 0x261722, 0.12), plain, hat);

    const hatBand = lathe([[0.192, 0.024], [0.236, 0.04], [0.274, 0.061]], 36);
    mesh(hatBand, cloth(23, 6, 0.4), hat);

    // Structured woven ribbon trim & subtle scalloped edge tassels (replacing bulky gumdrop spheres & spiky cones).
    const trimParts: THREE.BufferGeometry[] = [];
    const pal = [TEXTILE.red, TEXTILE.marigold, TEXTILE.magenta, TEXTILE.turquoise, TEXTILE.cream];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * TAU;
      const len = 0.038 + noise2(i, 3) * 0.012;
      trimParts.push(
        paint(
          at(
            softBox(0.011, len, 0.007, 0.25, 1),
            Math.cos(a) * 0.281,
            0.036 - len * 0.35,
            Math.sin(a) * 0.281,
            0,
            -a,
            0,
          ),
          pal[i % 5]!,
          0.1,
        ),
      );
    }
    // Crisp woven flower rosette tucked on the brim's right side + trailing woven chin-ribbon accent.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      trimParts.push(
        paint(
          at(softBox(0.024, 0.012, 0.016, 0.38, 1), 0.14 + Math.cos(a) * 0.022, 0.052, 0.075 + Math.sin(a) * 0.022, 0.25, -a),
          i % 2 ? TEXTILE.marigold : 0xe8694a,
        ),
      );
    }
    trimParts.push(paint(at(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 8), 0.14, 0.056, 0.075), TEXTILE.cream));
    mesh(merge(trimParts), plain, hat);

    // Slender tapered arms with puffed shoulder caps, flared embroidered cuffs & sculpted hands.
    for (const s of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(s * 0.168, 0.515, 0);
      this.torso.add(sh);
      mesh(paint(lathe([[0.005, 0.035], [0.052, 0.01], [0.048, -0.08], [0.04, -0.22], [0.005, -0.25]], 12), 0x25656b, 0.14), plain, sh);

      const el = new THREE.Group();
      el.position.set(0, -0.23, 0);
      sh.add(el);
      mesh(paint(lathe([[0.005, 0.025], [0.04, 0.005], [0.036, -0.11], [0.048, -0.175], [0.032, -0.185]], 12), 0x25656b, 0.14), plain, el);
      mesh(paint(lathe([[0.044, -0.145], [0.052, -0.168], [0.05, -0.188]], 12), TEXTILE.marigold, 0.08), plain, el);
      mesh(at(stylizedHandGeo(s), 0, -0.185, 0.004), skinMat, el);
      this.arms.push({ sh, el });
    }
    this.hand.position.set(0, -0.22, 0.022);
    this.arms[1]!.el.add(this.hand);

    // Longer, graceful tapered legs + woven ankle bands + sleek ojota leather sandals (sole flush at y = 0).
    for (const s of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(s * 0.086, 0.62, 0);
      this.body.add(hip);
      mesh(paint(lathe([[0.005, 0.035], [0.058, 0], [0.048, -0.25], [0.005, -0.29]], 12), 0x241c2c, 0.1), plain, hip);

      const knee = new THREE.Group();
      knee.position.y = -0.28;
      hip.add(knee);
      mesh(paint(lathe([[0.005, 0.025], [0.046, 0], [0.047, -0.11], [0.033, -0.28], [0.005, -0.3]], 12), 0x241c2c, 0.1), plain, knee);
      mesh(paint(lathe([[0.044, -0.17], [0.042, -0.215], [0.037, -0.245]], 12), TEXTILE.turquoise, 0.1), plain, knee);
      // Tapered sculpted foot + thin leather ojota sandal sole resting at y = -0.34 (total 0.62 - 0.28 - 0.34 = 0).
      mesh(at(softBox(0.072, 0.046, 0.15, 0.42, 2), 0, -0.305, 0.036), matteSkin, knee);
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
        plain,
        knee,
      );
      this.legs.push({ hip, knee });
    }

    this.hoe = new THREE.Group();
    mesh(paint(beam(new THREE.Vector3(0, -0.12, -0.1), new THREE.Vector3(0, 0.1, 0.62), 0.016, 0.014, { seed: 3 }), 0x9a6f45), plain, this.hoe);
    mesh(at(softBox(0.12, 0.17, 0.014, 0.25, 3), 0, 0.03, 0.64, 0, 0.35), new THREE.MeshStandardMaterial({ color: 0x5f6066, metalness: 0.75, roughness: 0.4 }), this.hoe);
    this.hoe.visible = false;
    this.hand.add(this.hoe);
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
    this.body.position.y = Math.abs(Math.cos(p)) * 0.042 * w - down;
    this.body.rotation.z = sw * 0.032 * w;
    this.torso.rotation.x = 0.06 * w + kneel * 0.45 + work * 0.16 + pet * 0.4 + breathe;
    this.torso.rotation.y = sw * 0.085 * w;
    this.torso.position.y = 0.74 + breathe;
    this.head.rotation.x = -this.torso.rotation.x * 0.55 + kneel * 0.1 + work * 0.28;
    this.head.rotation.y = (noise2(time * 0.35, 4) - 0.5) * 0.85 * (1 - w) * (1 - kneel) * (1 - work) - sw * 0.05 * w;
    this.head.rotation.z = Math.sin(time * 0.7) * 0.02;
    this.legs.forEach((l, i) => {
      const q = Math.sin(p + (i ? Math.PI : 0));
      l.hip.rotation.x = -q * 0.58 * w - kneel * (i ? 1.35 : 0.2) - sit * 1.45 - pet * (i ? 1.2 : 0.2);
      l.knee.rotation.x = Math.max(0, Math.cos(p + (i ? Math.PI : 0))) * 0.82 * w + kneel * 1.5 + sit * 1.45 + pet * 1.3;
    });
    this.skirt.scale.set(1 + w * 0.03, 1, 1 + Math.abs(sw) * 0.09 * w + sit * 0.15 + kneel * 0.1);
    if (this.digTimer > 0) this.digTimer = Math.max(0, this.digTimer - dt);
    this.digActive = damp(this.digActive, this.digTimer > 0 && kneel > 0.2 ? 1 : 0, 7, dt);
    if (this.digActive > 0.01) this.digSwing += dt * 5.2 * (0.45 + 0.55 * this.digActive);
    const dig = kneel * this.digActive * (0.5 + 0.5 * Math.sin(this.digSwing));
    this.arms.forEach((a, i) => {
      const s = i ? 1 : -1;
      const q = Math.sin(p + (i ? 0 : Math.PI));
      a.sh.rotation.x = -q * 0.52 * w * (1 - carry) - carry * 0.95 - kneel * (0.85 + dig * 0.52) - work * (0.95 + Math.sin(time * 5 + i) * 0.05) - cheer * 2.6 - pet * (i ? 1.2 + Math.sin(time * 5) * 0.15 : 0.2) - sit * 0.5;
      a.sh.rotation.z = s * (0.12 + w * 0.05 - carry * 0.2 - kneel * 0.1 + cheer * 0.35 - work * 0.18);
      a.el.rotation.x = -0.22 - 0.32 * w * (1 - carry) - carry * 0.75 - kneel * (0.55 - dig * 0.18) - work * 0.7 - sit * 0.6;
      a.el.rotation.z = -s * (carry * 0.22 + kneel * 0.2);
    });
    this.braids.forEach((b, i) => {
      b.rotation.x = -0.04 + this.torso.rotation.x * 0.6 - Math.abs(sw) * 0.16 * w;
      b.rotation.z = (i ? -1 : 1) * -0.05 + Math.sin(time * 1.6 + i) * 0.02 + sw * 0.08 * w;
    });
    const f = 0.35 + this.load * 0.72;
    const sc = damp(this.bundle.scale.x, f, 6, dt);
    this.bundle.scale.set(sc, sc * 0.94, sc * 0.82);
    this.bundle.position.z = -0.13 - sc * 0.11;
    this.hoe.visible = kneel > 0.4;
    this.blink -= dt;
    if (this.blink < -0.12) this.blink = 1.6 + Math.random() * 3.5;
    for (const l of this.lids) l.visible = this.blink < 0;
  }
}
