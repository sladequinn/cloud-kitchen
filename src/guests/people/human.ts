import * as THREE from 'three';
import { GuestBase, type Pose } from '../core/base';
import { Part, ball, lathe, tube, type ColorIn, type PartOpts, type V3 } from '../core/geo';
import { reach, type Limb } from '../core/ik';
import { bump, lerp, smooth } from '../core/noise';
import { arcEyes, bowlGeo, fillingGeo, spoonGeo, stylizedEyes } from '../core/parts';
import { Sculpt } from '../core/sculpt';
import type { GuestDef } from '../types';

export interface HeadLook {
  skin: ColorIn;
  blush: ColorIn;
  /** Nose half-width, half-height and how far it stands out. */
  nose: V3;
  noseColor?: ColorIn;
  width?: number;
  chin?: number;
  cheeks?: number;
  /** Wrinkles at the eyes and mouth. */
  age?: number;
  hair?: (s: Sculpt) => void;
  /** Hair colour in front of the ears. */
  temples?: ColorIn;
}

export interface HumanLook {
  scale: number;
  head: HeadLook;
  brow: ColorIn;
  browThick?: number;
  eyeSize?: number;
  sleeve: PartOpts;
  cuff?: PartOpts;
  sleeveR?: [number, number, number];
  leg: PartOpts;
  shin?: PartOpts;
  legR?: [number, number, number];
  foot: () => THREE.BufferGeometry;
  torso: () => THREE.BufferGeometry;
  belly?: number;
  sauce?: ColorIn;
  gait?: number;
}

export interface Targets {
  hand: [THREE.Vector3, THREE.Vector3];
  pole: [THREE.Vector3, THREE.Vector3];
  foot: [THREE.Vector3, THREE.Vector3];
  head: THREE.Euler;
  lean: THREE.Euler;
  /** Vertical offset of the hips. */
  lift: number;
  mouth: number;
  joy: number;
  wide: number;
  browUp: number;
  browTilt: number;
}

const HIP = 0.82;
const L1 = 0.39;
const L2 = 0.37;
const A1 = 0.27;
const A2 = 0.26;
const Zf = new THREE.Vector3(0, 0, 1);
const v = new THREE.Vector3();
const q = new THREE.Quaternion();
const qi = new THREE.Quaternion();
const FWD = new THREE.Vector3(0, 0.1, 1);

export function limb(l: number, a: number, b: number, c: number, o: PartOpts): THREE.BufferGeometry {
  return lathe(
    [
      [0.001, -l - c * 0.55],
      [c * 0.78, -l - c * 0.25],
      [c, -l],
      [b, -l * 0.52],
      [a, -0.01],
      [a * 0.78, a * 0.45],
      [0.001, a * 0.78],
    ],
    { segs: 12, warp: (t, w) => (o.grain === 'cloth' ? 0.055 * Math.sin(t * 2 + w * 14) : 0) },
  );
}

/** side: +1 is the figure's left hand. Tapered painterly palm & fingers instead of chunky mittens. */
function handGeo(skin: ColorIn, side: number): THREE.BufferGeometry {
  const s = new Sculpt().ell([0, -0.032, 0.003], [0.026, 0.038, 0.018], { color: skin, grain: 'skin', rough: 0.84, k: 0.01 });
  for (let i = 0; i < 4; i++) {
    const x = -0.019 + i * 0.0128;
    s.cone([x, -0.058, 0.005], [x * 1.08, -0.088 + 0.006 * Math.abs(i - 1.5), 0.022], 0.009, 0.007, { color: skin, grain: 'skin', rough: 0.84, k: 0.005 });
  }
  s.cone([-side * 0.019, -0.02, 0.011], [-side * 0.035, -0.048, 0.028], 0.0095, 0.0075, { color: skin, grain: 'skin', rough: 0.84, k: 0.01 });
  return s.build({ min: [-0.06, -0.12, -0.04], max: [0.06, 0.03, 0.06], cell: 0.0065 });
}

function headGeo(h: HeadLook): THREE.BufferGeometry {
  const w = h.width ?? 1;
  const c = h.cheeks ?? 1;
  const skin = { color: h.skin, grain: 'skin' as const, rough: 0.84 };
  const s = new Sculpt()
    // Refined sculpted oval cranium & tapered jawline (less bobblehead, stronger folk-art silhouette).
    .ell([0, 0.032, -0.008], [0.136 * w, 0.154, 0.138], { ...skin })
    .ell([0, -0.066, 0.022], [0.098 * w, 0.088, 0.098], { ...skin, k: 0.075 })
    // High stylized cheekbones instead of puffy toddler cheeks.
    .ell([0.06 * w, -0.034, 0.082], [0.042 * c, 0.032 * c, 0.036 * c], { ...skin, k: 0.038, mirror: true })
    .ell([0, -0.128, 0.078], [0.035, 0.028, 0.032 * (h.chin ?? 1)], { ...skin, k: 0.038 })
    // Eye hollows and sculpted brow ridge.
    .ell([0.054, 0.014, 0.155], [0.032, 0.022, 0.026], { ...skin, op: 'cut', k: 0.03, mirror: true })
    .ell([0, 0.05, 0.114], [0.088, 0.018, 0.026], { ...skin, k: 0.026 })
    // Crisp sculpted nose bridge & defined tip.
    .cone([0, 0.032, 0.124], [0, -0.022, 0.132 + h.nose[2] * 0.72], 0.012, h.nose[0] * 0.62, { ...skin, k: 0.016 })
    .ell([0, -0.026, 0.132 + h.nose[2] * 0.86], [h.nose[0] * 0.78, h.nose[1] * 0.78, h.nose[1] * 0.9], { ...skin, color: h.noseColor ?? h.skin, k: 0.013 })
    .ell([h.nose[0] * 0.64, -0.033, 0.125 + h.nose[2] * 0.58], [0.01, 0.009, 0.011], { ...skin, color: h.noseColor ?? h.skin, k: 0.01, mirror: true })
    // Refined ears.
    .ell([0.142 * w, -0.01, -0.01], [0.016, 0.036, 0.024], { ...skin, k: 0.012, mirror: true })
    .ell([0.16 * w, -0.01, 0.002], [0.01, 0.02, 0.014], { ...skin, op: 'cut', k: 0.01, mirror: true })
    // Subtle painterly terracotta cheek warmth.
    .ell([0.072 * w, -0.044, 0.124], [0.022, 0.015, 0.022], { color: h.blush, grain: 'skin', rough: 0.86, op: 'paint', k: 0.028, mirror: true })
    // Sleeker, slightly longer neck.
    .cone([0, -0.116, -0.016], [0, -0.228, -0.016], 0.048, 0.054, { ...skin, k: 0.026 });
  const age = h.age ?? 0;
  if (age > 0) {
    const line = { color: new THREE.Color(h.skin).multiplyScalar(0.64), grain: 'skin' as const, op: 'cut' as const, k: 0.005, mirror: true };
    for (let i = 0; i < 3; i++)
      s.cone([0.096 * w, 0.016 - i * 0.011, 0.11], [0.122 * w, 0.028 - i * 0.02, 0.078], 0.0022 * age, 0.0014, line);
    s.cone([0.032, -0.04, 0.156], [0.054, -0.088, 0.13], 0.0035 * age, 0.0025, line);
  }
  h.hair?.(s);
  if (h.temples) s.ell([0.126 * w, 0.042, 0.024], [0.028, 0.068, 0.05], { color: h.temples, grain: 'wood', rough: 0.78, k: 0.01, mirror: true });
  return s.build({ min: [-0.25, -0.28, -0.27], max: [0.25, 0.25, 0.25], cell: 0.011 });
}

export abstract class Human extends GuestBase {
  protected readonly body: THREE.Group;
  protected readonly hips: THREE.Group;
  protected readonly torso: THREE.Group;
  protected readonly head: THREE.Group;
  protected readonly arms: [Limb, Limb];
  protected readonly legs: [Limb, Limb];
  protected readonly bowl: THREE.Group;
  protected readonly spoon: THREE.Mesh;
  private readonly filling: THREE.Mesh;
  private readonly eyes: THREE.Mesh;
  private readonly arcs: THREE.Mesh;
  private readonly brows: [THREE.Mesh, THREE.Mesh];
  protected readonly smile: THREE.Mesh;
  protected readonly gape: THREE.Mesh;
  protected readonly k: Targets = {
    hand: [new THREE.Vector3(), new THREE.Vector3()],
    pole: [new THREE.Vector3(), new THREE.Vector3()],
    foot: [new THREE.Vector3(), new THREE.Vector3()],
    head: new THREE.Euler(),
    lean: new THREE.Euler(),
    lift: 0,
    mouth: 0,
    joy: 0,
    wide: 0,
    browUp: 0,
    browTilt: 0,
  };
  /** Subclasses set these to keep a hand busy while standing about. 0 is left, 1 is right. */
  protected idleHands = true;

  constructor(def: GuestDef, protected readonly look: HumanLook) {
    super(def);
    const L = look;
    this.speed = 1.05;
    this.body = this.group(this.root);
    this.body.scale.setScalar(L.scale);
    this.hips = this.group(this.body, 0, HIP, 0);
    this.torso = this.group(this.hips);
    this.head = this.group(this.torso, 0, 0.685, 0.008);
    this.head.rotation.order = 'YXZ';
    this.mesh('torso', L.torso, this.torso);
    this.mesh('head', () => headGeo(L.head), this.head);

    const er = 0.0175 * (L.eyeSize ?? 1);
    this.eyes = this.mesh('eyes', () => stylizedEyes(0.053, er, { tall: 0.94 }), this.head);
    this.arcs = this.mesh('arcs', () => arcEyes(0.053, er * 1.05), this.head);
    this.eyes.position.set(0, 0.011, 0.133);
    this.arcs.position.set(0, 0.006, 0.137);
    this.brows = [1, -1].map((s) => {
      const b = this.mesh(
        `brow${s}`,
        () => {
          const t = 0.0068 * (L.browThick ?? 1);
          return new Part()
            .add(tube([[-0.03 * s, 0, 0.005], [0, 0.007, 0.003], [0.03 * s, -0.003, -0.012]], (a) => t * (1.08 - 0.52 * a), { segs: 5 }), { color: L.brow, grain: 'wool' })
            .build();
        },
        this.head,
      );
      b.position.set(0.054 * s, 0.053, 0.141);
      return b;
    }) as [THREE.Mesh, THREE.Mesh];
    this.smile = this.mesh(
      'smile',
      () => new Part().add(tube([[-0.029, 0.006, -0.006], [-0.016, -0.003, 0.002], [0, -0.006, 0.005], [0.016, -0.003, 0.002], [0.029, 0.006, -0.006]], 0.0035, { segs: 5, rows: 10 }), { color: new THREE.Color(L.head.skin).multiplyScalar(0.4) }).build(),
      this.head,
    );
    this.gape = this.mesh(
      'gape',
      () =>
        new Part()
          .add(ball(0.02, 12), { color: '#4a171b', scale: [1, 0.92, 0.3], rough: 0.62 })
          .add(ball(0.012, 8), { color: '#b54d53', scale: [1, 0.55, 0.25], pos: [0, -0.009, 0.004], rough: 0.65 })
          .build(),
      this.head,
    );
    this.smile.position.set(0, -0.078, 0.124);
    this.gape.position.set(0, -0.082, 0.12);
    this.voice.removeFromParent();
    this.voice.position.set(0, 0.34, 0);
    this.head.add(this.voice);

    const [r0, r1, r2] = L.sleeveR ?? [0.054, 0.045, 0.038];
    const mkArm = (side: 1 | -1): Limb => {
      const upper = this.group(this.torso, side * 0.168, 0.47, 0);
      const lower = this.group(upper, 0, -A1, 0);
      const end = this.group(lower, 0, -A2, 0);
      this.mesh('upperarm', () => new Part().add(limb(A1, r0, r1 * 1.04, r1, L.sleeve), L.sleeve).build(), upper);
      this.mesh(
        'forearm',
        () => {
          const p = new Part().add(limb(A2 - 0.018, r1, r1 * 0.96, r2, L.sleeve), L.sleeve);
          if (L.cuff) p.add(new THREE.TorusGeometry(r2 * 0.95, 0.011, 7, 16), { ...L.cuff, pos: [0, -A2 + 0.012, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 1.45] });
          return p.build();
        },
        lower,
      );
      this.mesh(side > 0 ? 'handL' : 'handR', () => handGeo(L.head.skin, side), end);
      return { upper, lower, end, l1: A1, l2: A2, bend: 1 };
    };
    this.arms = [mkArm(1), mkArm(-1)];

    const [g0, g1, g2] = L.legR ?? [0.072, 0.058, 0.044];
    const mkLeg = (side: 1 | -1): Limb => {
      const upper = this.group(this.hips, side * 0.082, -0.01, 0);
      const lower = this.group(upper, 0, -L1, 0);
      const end = this.group(lower, 0, -L2, 0);
      const shin = L.shin ?? L.leg;
      this.mesh('thigh', () => new Part().add(limb(L1, g0, g0 * 0.92, g1, L.leg), L.leg).build(), upper);
      this.mesh('shin', () => new Part().add(limb(L2, g1 * 0.95, g1 * 0.86, g2, shin), shin).build(), lower);
      this.mesh('foot', L.foot, end);
      return { upper, lower, end, l1: L1, l2: L2, bend: -1 };
    };
    this.legs = [mkLeg(1), mkLeg(-1)];

    this.bowl = this.group(this.torso);
    this.mesh('bowl', () => bowlGeo(0.086), this.bowl);
    this.filling = this.mesh('filling', () => fillingGeo(0.086, L.sauce), this.bowl);
    this.spoon = this.mesh('spoon', spoonGeo, this.arms[1].end);
    this.spoon.position.set(0.0, -0.055, 0.02);
  }

  /** Adjust targets for props and personality. Runs before the limbs are solved. */
  protected flavor(_p: Pose, _k: Targets): void {}

  protected override pose(p: Pose): void {
    const k = this.k;
    const m = p.mood;
    const ph = (p.stride / (this.look.gait ?? 1)) * Math.PI * 2;
    const w = p.walk * (1 - p.sit);
    const breath = Math.sin(p.t * 1.5);
    const sat = smooth(0, 1, p.sit);
    const s = this.look.scale;

    k.lift = (0.012 * Math.cos(ph * 2) - 0.02) * w + 0.004 * breath;
    k.lean.set(0.05 * w + 0.03 * sat + 0.16 * p.eat, 0.09 * Math.sin(ph) * w, 0.03 * Math.sin(ph) * w);
    k.head.set(0.05 * Math.sin(p.t * 0.53) - 0.02 * w, 0.16 * Math.sin(p.t * 0.31) * (1 - p.eat), 0.03 * Math.sin(p.t * 0.41));
    k.mouth = 0;
    k.wide = 0;
    k.browUp = 0;
    k.browTilt = 0;
    k.joy = Math.max(m.happy, m.delighted, m.moved);

    for (const i of [0, 1] as const) {
      const side = i === 0 ? 1 : -1;
      const f = ph + (i === 0 ? 0 : Math.PI);
      const seatY = p.seatH / s + 0.095;
      k.foot[i].set(
        side * lerp(0.086, 0.108, sat),
        lerp(0.062 + Math.max(0, Math.cos(f)) * 0.11 * w, Math.max(0.062, seatY - 0.72), sat),
        lerp(Math.sin(f) * 0.27 * w, 0.4, sat),
      );
      k.hand[i].set(side * lerp(0.245, 0.14, sat), lerp(-0.04 + 0.006 * breath, 0.06, sat), lerp(0.05 - Math.sin(f) * 0.18 * w, 0.3, sat));
      k.pole[i].set(side * 0.55, -0.25, -0.8);
    }

    // Spoon travels bowl → mouth → bowl, with a dip and a pause to chew.
    const bite = (p.eatT / 1.75) % 1;
    const up = smooth(0.18, 0.42, bite) * (1 - smooth(0.62, 0.86, bite));
    const L = this.look.belly ?? 0;
    v.set(0.052, 0.22, 0.29 + L * 0.4);
    k.hand[0].lerp(v, p.eat);
    v.set(-0.098 - 0.01 * up, lerp(0.35 - 0.02 * bump(bite * 6), 0.57, up), lerp(0.26 + L * 0.4, 0.25, up));
    k.hand[1].lerp(v, p.eat);
    k.pole[1].x -= 0.6 * p.eat;
    k.head.x += p.eat * (0.24 - 0.2 * up);
    k.mouth = Math.max(k.mouth, p.eat * smooth(0.3, 0.42, bite) * (1 - smooth(0.52, 0.6, bite)) * 0.8);
    const chew = p.eat * smooth(0.6, 0.66, bite) * (1 - smooth(0.93, 1, bite));

    // Moods.
    const hop = Math.abs(Math.sin(p.reactT * 7));
    k.lift += m.delighted * hop * lerp(0.07, 0.025, sat);
    for (const i of [0, 1] as const) {
      const side = i === 0 ? 1 : -1;
      k.hand[i].lerp(v.set(side * (0.32 + 0.03 * Math.sin(p.reactT * 14 + i)), 0.76 + 0.05 * hop, 0.14), m.delighted);
      k.hand[i].lerp(v.set(side * 0.145, 0.63, 0.19), m.surprised);
      k.pole[i].lerp(v.set(side * 1, -0.5, 0.1), Math.max(m.delighted, m.surprised));
    }
    k.head.z += m.happy * 0.1 * Math.sin(p.reactT * 4.5);
    k.head.x -= m.happy * 0.06 + m.delighted * 0.2;
    k.lean.x -= m.surprised * 0.15;
    k.wide = m.surprised;
    k.browUp = m.surprised * 1 + m.delighted * 0.5 + m.puzzled * 0.3;
    k.mouth = Math.max(k.mouth, m.surprised * 0.95, m.delighted * (0.7 + 0.3 * hop));
    k.head.z += m.puzzled * 0.26;
    k.head.y += m.puzzled * 0.15;
    k.browTilt = m.puzzled;
    k.hand[1].lerp(v.set(-0.045, 0.5, 0.215), m.puzzled);
    k.hand[1].lerp(v.set(0.03, 0.32, 0.19), m.moved);
    k.head.x += m.moved * 0.24;

    // Goodbye wave.
    k.hand[1].lerp(v.set(-0.35 + 0.09 * Math.sin(p.t * 11), 0.76, 0.16), p.wave);
    k.joy = Math.max(k.joy, p.wave);

    this.flavor(p, k);

    this.hips.position.y = lerp(HIP + k.lift, p.seatH / s + 0.095 + k.lift, sat);
    this.hips.position.z = -0.02 * sat;
    this.torso.rotation.copy(k.lean);
    this.torso.scale.set(1, 1 + 0.006 * breath, 1 + 0.01 * breath);
    this.head.rotation.copy(k.head);

    for (const i of [0, 1] as const) {
      v.copy(k.foot[i]);
      v.y -= this.hips.position.y;
      v.z -= this.hips.position.z;
      const f = ph + (i === 0 ? 0 : Math.PI);
      q.setFromEuler(new THREE.Euler(w * (0.4 * Math.max(0, -Math.sin(f)) - 0.18 * Math.max(0, Math.sin(f))), (i === 0 ? 1 : -1) * 0.16, 0));
      reach(this.legs[i], v, FWD, q);
      reach(this.arms[i], k.hand[i], k.pole[i]);
    }

    const showBowl = p.eat > 0.04;
    this.bowl.visible = this.spoon.visible = showBowl;
    if (showBowl) {
      // Palm up under the bowl; the spoon points at whatever it is busy with.
      this.bowl.position.set(0.03, k.hand[0].y, k.hand[0].z + 0.02);
      this.bowl.scale.setScalar(smooth(0.04, 0.5, p.eat));
      this.spoon.scale.setScalar(smooth(0.04, 0.5, p.eat));
      this.filling.position.y = lerp(0.02, 0.055, p.bowl);
      this.filling.scale.setScalar(lerp(0.55, 0.96, p.bowl));
      v.set(0.0, lerp(0.275, 0.595, up), lerp(0.31 + L * 0.4, 0.18, up)).sub(k.hand[1]).normalize();
      q.setFromUnitVectors(Zf, v);
      qi.copy(this.arms[1].upper.quaternion).multiply(this.arms[1].lower.quaternion).invert();
      this.spoon.quaternion.copy(qi.multiply(q));
    }

    const joy = k.joy > 0.5 && k.wide < 0.4;
    this.arcs.visible = joy;
    this.eyes.visible = !joy;
    const e = 1 + 0.4 * k.wide;
    this.eyes.scale.set(e > 1 ? 1 + (e - 1) * 0.1 : 1, Math.max(0.08, 1 - p.blink * 0.95) * e, 1);
    for (const [i, s2] of [[0, 1], [1, -1]] as const) {
      const b = this.brows[i];
      b.position.y = 0.053 + 0.02 * k.browUp + (i === 0 ? 0.018 : -0.01) * k.browTilt;
      b.rotation.z = s2 * (0.05 + 0.18 * k.browUp) - k.browTilt * 0.16;
    }
    this.gape.visible = k.mouth > 0.06;
    this.smile.visible = !this.gape.visible;
    this.gape.scale.set(0.78 + 0.28 * k.mouth, Math.max(0.12, k.mouth) * 1.18, 1);
    this.smile.scale.set(1 + 0.18 * k.joy - 0.35 * k.browTilt, 1 + 1.25 * k.joy - 1.5 * k.browTilt + chew * 0.7 * Math.sin(p.t * 15), 1);
  }
}
