import * as THREE from 'three';
import { type Pose } from '../core/base';
import { Part, ball, lathe, sheet, tube, type ColorIn, type V3 } from '../core/geo';
import { lerp, noise3, rng, smooth } from '../core/noise';
import { fringe } from '../core/parts';
import { Sculpt } from '../core/sculpt';
import { DYE } from '../core/textiles';
import type { GuestDef } from '../types';
import { Human, type Targets } from './human';

const v = new THREE.Vector3();

function sandal(skin: ColorIn): () => THREE.BufferGeometry {
  return () =>
    new Part()
      .add(
        new Sculpt()
          .ell([0, -0.02, 0.032], [0.036, 0.025, 0.076], { color: skin, grain: 'skin', rough: 0.85, k: 0.025 })
          .ell([0, 0.0, -0.012], [0.031, 0.038, 0.035], { color: skin, grain: 'skin', rough: 0.85, k: 0.025 })
          .build({ min: [-0.06, -0.07, -0.07], max: [0.06, 0.06, 0.13], cell: 0.011 }),
      )
      .add(new THREE.CapsuleGeometry(0.042, 0.095, 4, 12), { color: '#2a211f', pos: [0, -0.048, 0.032], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.24], rough: 0.95 })
      .add(new THREE.TorusGeometry(0.035, 0.007, 6, 14), { color: '#3a2a22', pos: [0, -0.018, 0.056], rot: [0.3, 0, 0], scale: [1, 0.85, 1.55] })
      .add(new THREE.TorusGeometry(0.033, 0.007, 6, 14), { color: '#3a2a22', pos: [0, 0.0, -0.01], rot: [1.2, 0, 0] })
      .build();
}

function boot(leather: ColorIn, sole: ColorIn, big = 1, stripe?: ColorIn): () => THREE.BufferGeometry {
  return () => {
    const o = { color: leather, grain: 'skin' as const, rough: 0.78, k: 0.025 };
    const p = new Part()
      .add(
        new Sculpt()
          .ell([0, -0.014, 0.07], [0.042 * big, 0.036, 0.062], o)
          .ell([0, -0.014, 0.0], [0.038 * big, 0.039, 0.05], o)
          .cone([0, 0.0, -0.008], [0, 0.082, -0.01], 0.042 * big, 0.046 * big, o)
          .build({ min: [-0.08, -0.07, -0.09], max: [0.08, 0.15, 0.16], cell: 0.0115 }),
      )
      .add(new THREE.CapsuleGeometry(0.046 * big, 0.098, 4, 14), { color: sole, pos: [0, -0.043, 0.032], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.34], rough: 0.85 });
    for (let i = 0; i < 4; i++)
      p.add(new THREE.CapsuleGeometry(0.005, 0.038, 3, 6), { color: stripe ?? '#f2e2b8', pos: [0, 0.028 - i * 0.012 + 0.006, 0.04 + i * 0.015], rot: [0, 0, Math.PI / 2] });
    if (stripe)
      for (const s of [-1, 1]) p.add(new THREE.CapsuleGeometry(0.0075, 0.046, 3, 6), { color: stripe, pos: [s * 0.038 * big, -0.012, 0.02], rot: [0.9, 0, 0] });
    return p.build();
  };
}

/** Cloth draped over the shoulders: an ellipse at the neck widening to the hem, higher over the arms. */
function drape(neckY: number, len: number, halfW: number, halfD: number, arch: number, bulge = 2.4): THREE.BufferGeometry {
  return sheet(
    52,
    12,
    (u, t) => {
      const a = -u * Math.PI * 2;
      const s = Math.sin(a);
      const c = Math.cos(a);
      const over = Math.pow(1 - Math.pow(1 - t, bulge), 0.72);
      const x = lerp(0.068, halfW, over) * Math.sign(s) * Math.pow(Math.abs(s), 0.8);
      const z = lerp(0.066, halfD, Math.min(1, over * 1.06)) * Math.sign(c) * Math.pow(Math.abs(c), 0.8);
      const drop = len * Math.pow(t, 1.35) * (1 - arch * s * s);
      const fold = t * t * 0.019 * Math.sin(a * 9 + 1);
      return [x * (1 + fold * 2), neckY - drop - 0.05 * s * s * smooth(0, 0.5, t), z + fold * Math.sign(c)];
    },
    true,
  );
}

/** Continuous sculpted tapered woven braid (replaces chunky sphere-chains). */
function braid(p: Part, pts: V3[], r: number, color: ColorIn): void {
  const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)));
  const rows = 20;
  const segs = 8;
  const frames = curve.computeFrenetFrames(rows, false);
  const pt = new THREE.Vector3();
  const geo = sheet(
    segs,
    rows,
    (u, t) => {
      const k = Math.round(t * rows);
      curve.getPointAt(t, pt);
      const a = -u * Math.PI * 2;
      const baseR = r * (1 - 0.48 * t) * (k === 0 || k === rows ? 0.3 : 1);
      const plait = 1 + 0.16 * Math.sin(t * Math.PI * 14);
      const rib = 1 + 0.14 * Math.cos(a * 2 + t * Math.PI * 14);
      const c = Math.cos(a) * baseR * rib * plait;
      const s = Math.sin(a) * baseR * rib * 0.78;
      const N = frames.normals[k]!;
      const B = frames.binormals[k]!;
      return [pt.x + N.x * c + B.x * s, pt.y + N.y * c + B.y * s, pt.z + N.z * c + B.z * s];
    },
    true,
  );
  p.add(geo, { color, grain: 'wool', rough: 0.72 });
}

// ---------------------------------------------------------------- weaver

export class Weaver extends Human {
  private readonly spindle: THREE.Group;
  private readonly thread: THREE.Mesh;
  private readonly fleece: THREE.Mesh;

  constructor(def: GuestDef) {
    const skin = '#b06e48';
    super(def, {
      scale: 0.94,
      head: {
        skin,
        blush: '#c25740',
        nose: [0.023, 0.02, 0.026],
        width: 1.0,
        cheeks: 1.04,
        temples: '#352e34',
        age: 1.1,
        hair: (s) =>
          s
            .ell([0, 0.048, -0.045], [0.146, 0.148, 0.132], { color: '#352e34', grain: 'wood', rough: 0.76, k: 0.018 })
            .ell([0.064, 0.102, 0.064], [0.064, 0.042, 0.052], { color: '#3c343a', grain: 'wood', rough: 0.76, k: 0.018, mirror: true }),
      },
      brow: '#352e34',
      sleeve: { color: DYE.cochineal, grain: 'cloth' },
      cuff: { color: DYE.marigold, grain: 'cloth' },
      sleeveR: [0.058, 0.05, 0.042],
      leg: { color: skin, grain: 'skin' },
      legR: [0.064, 0.052, 0.04],
      foot: sandal(skin),
      sauce: '#d9b13a',
      gait: 0.82,
      torso: () => {
        const p = new Part();
        p.add(lathe([[0.128, -0.06], [0.145, 0.03], [0.138, 0.17], [0.158, 0.35], [0.135, 0.47], [0.062, 0.54]], { sx: 1.08, sz: 0.84 }), { color: DYE.cochineal, grain: 'cloth' });
        // Crisp rows of ivory buttons down the tailored jacket.
        for (const s of [-1, 1]) for (let i = 0; i < 6; i++) p.add(ball(0.0085, 8), { color: '#fbf5e6', pos: [s * 0.042, 0.1 + i * 0.055, 0.128 + 0.006 * (i > 2 ? 1 : 0)], scale: [1, 1, 0.45], rough: 0.4 });
        p.add(drape(0.555, 0.34, 0.245, 0.185, 0.06), { strip: 'lliclla', repeat: 2, grain: 'cloth', swayFn: (q) => 0.004 * smooth(0.47, 0.22, q.y) });
        // Silver tupu spoon-pin that holds the shawl.
        p.add(ball(0.022, 12), { color: '#dfe3ea', grain: 'metal', rough: 0.28, pos: [0, 0.415, 0.182], scale: [1, 1, 0.26] });
        p.add(new THREE.CylinderGeometry(0.0032, 0.0018, 0.11, 6), { color: '#dfe3ea', grain: 'metal', rough: 0.28, pos: [0, 0.365, 0.186], rot: [0, 0, 0.25] });
        braid(p, [[0.105, 0.58, -0.04], [0.142, 0.46, 0.075], [0.112, 0.33, 0.175], [0.098, 0.18, 0.19]], 0.026, '#332c32');
        braid(p, [[-0.105, 0.58, -0.04], [-0.142, 0.46, 0.075], [-0.112, 0.33, 0.175], [-0.098, 0.18, 0.19]], 0.026, '#332c32');
        for (const s of [-1, 1]) {
          p.add(new THREE.CylinderGeometry(0.016, 0.013, 0.028, 8), { color: DYE.magenta, grain: 'wool', pos: [s * 0.098, 0.165, 0.191] });
          p.add(new THREE.ConeGeometry(0.018, 0.055, 8), { color: '#332c32', grain: 'wool', pos: [s * 0.098, 0.125, 0.191] });
        }
        return p.build();
      },
    });
    // Architectural layered pollera skirt. When she sits it spreads forward over her knees.
    this.mesh(
      'skirt',
      () => {
        const p = new Part();
        const morph = (q: THREE.Vector3): V3 => {
          const down = smooth(0.02, -0.56, q.y);
          const front = smooth(-0.12, 0.24, q.z);
          return [q.x * 0.1 * down, down * (0.14 * front + (1 - front) * 0.1), 0.32 * front * smooth(0.0, -0.24, q.y) + 0.02 * down];
        };
        const layer = (r: number, y: number, o: object) =>
          p.add(
            lathe([[0.132, 0.02], [0.175, -0.07], [r * 0.82, -0.3], [r, y]], { segs: 56, rows: 14, sz: 0.92, warp: (a, t) => 0.054 * t * Math.sin(a * 15) + 0.02 * t * Math.sin(a * 7 + 1) }),
            { grain: 'cloth', morph, swayFn: (q) => 0.007 * smooth(0, -0.56, q.y), ...o },
          );
        layer(0.325, -0.61, { color: DYE.magenta });
        layer(0.34, -0.56, { color: '#261e2e' });
        p.add(
          lathe([[0.316, -0.47], [0.345, -0.56]], { segs: 56, rows: 4, sz: 0.92, warp: (a, t) => 0.05 * (0.8 + 0.2 * t) * Math.sin(a * 15) + 0.02 * Math.sin(a * 7 + 1) }),
          { strip: 'hem', repeat: 2, grain: 'cloth', morph, scale: [1.012, 1, 1.012], swayFn: (q) => 0.007 * smooth(0, -0.56, q.y) },
        );
        p.add(lathe([[0.142, -0.02], [0.148, 0.04]], { segs: 28, rows: 3, sz: 0.88 }), { strip: 'chumpi', repeat: 0.7, grain: 'cloth', scale: [1.03, 1, 1.03] });
        return p.build();
      },
      this.hips,
    );
    // Montera: crisp wide dish of red wool with a woven rim and slender yarn tassels.
    const hat = this.group(this.head, 0, 0.13, -0.01);
    hat.rotation.x = -0.08;
    this.mesh(
      'montera',
      () => {
        const p = new Part()
          .add(lathe([[0.001, 0.012], [0.09, 0.0], [0.18, 0.02], [0.242, 0.052], [0.248, 0.066], [0.18, 0.046], [0.09, 0.042], [0.001, 0.046]], { segs: 36, rows: 20 }), { color: '#a31c33', grain: 'cloth' })
          .add(lathe([[0.236, 0.042], [0.252, 0.06], [0.242, 0.072]], { segs: 40, rows: 4 }), { strip: 'scarf', repeat: 2, grain: 'cloth' })
          .add(lathe([[0.108, -0.026], [0.112, 0.012]], { segs: 28, rows: 3 }), { color: '#241c24', grain: 'cloth' });
        const r = rng(5);
        fringe(p, {
          count: 42,
          rand: r,
          width: 0.0055,
          sway: 0.004,
          at: (i) => {
            const a = (i / 42) * Math.PI * 2;
            return { p: [Math.sin(a) * 0.242, 0.052, Math.cos(a) * 0.242], dir: [Math.sin(a) * 0.35, -0.25, Math.cos(a) * 0.35], len: 0.048, color: [DYE.marigold, DYE.magenta, DYE.cream, DYE.turquoise][i % 4]! };
          },
        });
        return p.build();
      },
      hat,
    );

    this.spindle = this.group(this.torso);
    this.mesh(
      'spindle',
      () =>
        new Part()
          .add(new THREE.CylinderGeometry(0.0055, 0.0038, 0.26, 8), { color: '#8b5b34', grain: 'wood', pos: [0, -0.13, 0] })
          .add(lathe([[0.004, -0.215], [0.038, -0.21], [0.04, -0.198], [0.004, -0.193]], { segs: 16 }), { color: '#6b3f24', grain: 'wood' })
          .add(lathe([[0.006, -0.192], [0.03, -0.18], [0.022, -0.12], [0.006, -0.07]], { segs: 14 }), { color: DYE.cochineal, grain: 'wool' })
          .build(),
      this.spindle,
    );
    this.thread = this.mesh('thread', () => new Part().add(new THREE.CylinderGeometry(0.003, 0.003, 1, 5), { color: '#f3dfcf', pos: [0, 0.5, 0] }).build(), this.torso);
    this.fleece = this.mesh(
      'fleece',
      () => new Part().add(ball(0.044, 10), { color: '#f1e4d2', grain: 'wool', scale: [1, 1.3, 0.9] }).add(ball(0.03, 8), { color: '#f6ecdf', grain: 'wool', pos: [0.018, -0.046, 0.01] }).build(),
      this.arms[0].end,
    );
    this.fleece.position.set(0, -0.065, 0.028);
  }

  // She spins on the move, as highland weavers do. The spindle drops, fills and is wound back up.
  protected override flavor(p: Pose, k: Targets): void {
    const busy = (1 - p.eat) * (1 - p.wave) * (1 - Math.max(p.mood.delighted, p.mood.surprised, p.mood.puzzled, p.mood.moved));
    const c = (p.t * 0.28) % 1;
    const drop = smooth(0, 0.72, c) * (1 - smooth(0.82, 1, c));
    k.hand[0].lerp(v.set(0.195, 0.46, 0.26), busy);
    k.pole[0].lerp(v.set(0.6, -0.9, -0.2), busy);
    k.hand[1].lerp(v.set(-0.055, 0.42 + 0.02 * Math.sin(p.t * 6), 0.28), busy);
    k.head.x += busy * 0.12;
    const on = busy > 0.55;
    this.spindle.visible = this.thread.visible = this.fleece.visible = on;
    if (!on) return;
    const len = 0.05 + (p.sit > 0.5 ? 0.08 : 0.3) * drop;
    this.spindle.position.set(-0.072 + 0.012 * Math.sin(p.t * 2.2), 0.35 - len, 0.32 + 0.012 * Math.cos(p.t * 1.9));
    this.spindle.rotation.y = p.t * 24;
    this.thread.position.copy(this.spindle.position);
    this.thread.scale.y = len;
  }
}

// ---------------------------------------------------------------- muleteer

export class Muleteer extends Human {
  private readonly bell: THREE.Group;

  constructor(def: GuestDef) {
    const skin = '#9c5f3d';
    super(def, {
      scale: 1.05,
      head: {
        skin,
        blush: '#b0523a',
        nose: [0.028, 0.025, 0.032],
        width: 1.04,
        chin: 1.25,
        temples: '#8d8784',
        cheeks: 0.98,
        age: 1.2,
        hair: (s) => {
          const g = { color: '#8d8784', grain: 'wool' as const, rough: 0.85 };
          s.ell([0, 0.03, -0.052], [0.148, 0.118, 0.116], { ...g, k: 0.018 });
          // The moustache arrives at the table a moment before he does.
          s.cone([0.01, -0.056, 0.155], [0.074, -0.075, 0.122], 0.017, 0.011, { ...g, color: '#a39c97', k: 0.01, mirror: true });
          s.cone([0.074, -0.075, 0.122], [0.112, -0.056, 0.095], 0.011, 0.004, { ...g, color: '#a39c97', k: 0.01, mirror: true });
        },
      },
      brow: '#77706c',
      browThick: 1.65,
      eyeSize: 0.88,
      sleeve: { color: '#d9c7a4', grain: 'cloth' },
      cuff: { color: '#b89d74', grain: 'cloth' },
      sleeveR: [0.052, 0.048, 0.042],
      leg: { color: '#4d3b34', grain: 'cloth' },
      legR: [0.078, 0.064, 0.052],
      foot: sandal(skin),
      sauce: '#c77f2e',
      gait: 0.98,
      torso: () => {
        const p = new Part();
        p.add(lathe([[0.135, -0.08], [0.158, 0.02], [0.168, 0.15], [0.172, 0.34], [0.145, 0.48], [0.065, 0.54]], { sx: 1.06, sz: 0.86 }), { color: '#d9c7a4', grain: 'cloth' });
        p.add(drape(0.565, 0.61, 0.315, 0.215, 0.42, 3.6), { strip: 'poncho', repeat: 1.35, grain: 'cloth', swayFn: (q) => 0.012 * smooth(0.35, 0.0, q.y), morph: (q) => [0, 0.05 * smooth(0.2, 0, q.y), 0.1 * smooth(0.25, 0, q.y) * smooth(0, 0.2, q.z)] });
        p.add(lathe([[0.14, -0.1], [0.162, -0.03], [0.17, 0.06]], { segs: 32, rows: 4, sx: 1.07, sz: 0.9 }), { strip: 'chumpi', repeat: 1, grain: 'cloth' });
        p.add(new THREE.TorusGeometry(0.072, 0.022, 8, 22), { strip: 'scarf', repeat: 2, grain: 'cloth', rot: [Math.PI / 2, 0, 0], pos: [0, 0.55, 0.008] });
        const r = rng(8);
        fringe(p, {
          count: 62,
          rand: r,
          width: 0.0055,
          sway: 0.01,
          at: (i) => {
            const front = i % 2 ? 1 : -1;
            const x = ((i >> 1) / 30 - 0.5) * 0.39;
            return { p: [x, -0.01 + Math.abs(x) * 0.38, front * (0.205 - x * x * 0.7)], dir: [0, -0.7, front * 0.1], len: 0.054, color: i % 3 ? DYE.wine : DYE.cream };
          },
        });
        // Coiled lead rope, worn diagonally across the poncho.
        for (let i = 0; i < 3; i++)
          p.add(new THREE.TorusGeometry(0.255 + i * 0.006, 0.011, 6, 42), { color: i % 2 ? '#cbb48a' : '#8f6b45', grain: 'wool', rot: [0.06, 0.1, 0.62 + i * 0.05], pos: [0.015, 0.28 - i * 0.012, 0.01 * i], scale: [1.0, 1.12, 0.96] });
        return p.build();
      },
    });
    const hat = this.group(this.head, 0, 0.09, -0.012);
    hat.rotation.x = -0.05;
    this.mesh(
      'hat',
      () =>
        new Part()
          .add(
            sheet(
              44,
              20,
              (u, t) => {
                const a = -u * Math.PI * 2;
                // Crisp pinched crown & weathered sweeping brim fitted to the refined head.
                const crown = t < 0.55;
                const k = crown ? t / 0.55 : (t - 0.55) / 0.45;
                const r = crown ? 0.15 * Math.pow(k, 0.42) : lerp(0.15, 0.295, k);
                const s = Math.sin(a);
                const c = Math.cos(a);
                let y = crown ? 0.165 * (1 - Math.pow(k, 4.2)) + 0.02 : 0.02 - 0.012 * Math.sin(k * 3) + 0.036 * k * k * Math.cos(2 * a);
                if (crown) y -= 0.048 * Math.exp(-(s * s) * 14) * (1 - k) * (c > 0 ? 1.2 : 0.7);
                return [s * r, y + 0.005 * noise3(s * 3, k * 2, c * 3), c * r * 1.06];
              },
              true,
            ),
            { color: '#5b4132', grain: 'cloth', rough: 0.95 },
          )
          .add(lathe([[0.151, 0.02], [0.154, 0.052]], { segs: 30, rows: 3 }), { strip: 'chumpi', repeat: 1, grain: 'cloth', scale: [1.02, 1, 1.06] })
          .add(tube([[0.148, 0.048, 0.026], [0.178, 0.115, 0.0], [0.178, 0.185, -0.038]], (t) => 0.016 * (1 - t * 0.7), { flat: 0.3 }), { color: '#e8e2d6', grain: 'wool' })
          .build(),
      hat,
    );
    this.bell = this.group(this.torso, -0.095, 0.09, 0.245);
    this.mesh(
      'bell',
      () =>
        new Part()
          .add(lathe([[0.04, -0.072], [0.034, -0.056], [0.028, -0.02], [0.011, 0.0], [0.001, 0.003]], { segs: 16 }), { color: '#d29b3c', grain: 'metal', rough: 0.32 })
          .add(ball(0.011, 8), { color: '#7a5a28', grain: 'metal', pos: [0, -0.075, 0] })
          .add(new THREE.TorusGeometry(0.013, 0.0045, 6, 12), { color: '#8f6b45', pos: [0, 0.013, 0] })
          .build(),
      this.bell,
    );
  }

  protected override flavor(p: Pose, k: Targets): void {
    // One thumb hooked in the sash when idle; a slow rolling walk.
    const idle = (1 - p.walk) * (1 - p.eat) * (1 - p.sit) * (1 - Math.max(...Object.values(p.mood)));
    k.hand[0].lerp(v.set(0.185, -0.04, 0.18), idle);
    k.lean.z += 0.05 * Math.sin((p.stride / 0.98) * Math.PI * 2) * p.walk;
    this.bell.rotation.z = 0.12 * Math.sin(p.t * 1.6) + 0.4 * Math.sin(p.stride * 12.8) * p.walk + 0.5 * Math.sin(p.t * 16) * p.mood.delighted;
    this.bell.rotation.x = 0.1 + 0.1 * Math.sin(p.t * 1.1) - k.lean.x;
  }
}

// ---------------------------------------------------------------- hiker

export class Hiker extends Human {
  private readonly poles: [THREE.Mesh, THREE.Mesh];
  private readonly beam: THREE.Mesh;

  constructor(def: GuestDef) {
    const skin = '#c98a5e';
    super(def, {
      scale: 0.98,
      head: {
        skin,
        blush: '#dc6b52',
        nose: [0.019, 0.018, 0.02],
        noseColor: '#d4795a',
        width: 0.96,
        temples: '#2c1b18',
        cheeks: 0.96,
        hair: (s) => {
          const h = { color: '#2c1b18', grain: 'wood' as const, rough: 0.78, k: 0.016 };
          s.ell([0, 0.046, -0.048], [0.146, 0.14, 0.122], h);
          // Tapered swept hair locks framing her jaw instead of bulbous spheres.
          s.cone([0.126, -0.02, -0.03], [0.112, -0.175, -0.005], 0.036, 0.022, { ...h, mirror: true, k: 0.012 });
          s.cone([0.055, -0.04, -0.105], [0.045, -0.17, -0.115], 0.055, 0.038, { ...h, mirror: true, k: 0.012 });
          s.ell([0.052, 0.09, 0.104], [0.048, 0.022, 0.026], { ...h, mirror: true, k: 0.01 });
        },
      },
      brow: '#2c1b18',
      sleeve: { color: '#d8692f', grain: 'cloth', rough: 0.74 },
      cuff: { color: '#2f3b52', grain: 'cloth' },
      sleeveR: [0.062, 0.054, 0.046],
      leg: { color: '#46506a', grain: 'cloth' },
      legR: [0.068, 0.054, 0.044],
      foot: boot('#7a4a2b', '#2b2422', 1.02),
      sauce: '#7fae4a',
      torso: () => {
        const p = new Part();
        // Sleek alpine quilted down jacket: trimmer tailored baffles instead of a puffball.
        for (let i = 0; i < 6; i++)
          p.add(lathe([[0.02, -0.048], [0.14, -0.038], [0.158, 0], [0.14, 0.038], [0.02, 0.048]], { segs: 26, sx: 1.04 - 0.02 * Math.abs(i - 3), sz: 0.84 }), { color: i % 2 ? '#d8692f' : '#df7436', grain: 'cloth', rough: 0.68, pos: [0, -0.02 + i * 0.084, 0], scale: i === 5 ? [0.85, 1, 0.9] : 1 });
        p.add(new THREE.TorusGeometry(0.074, 0.028, 9, 22), { color: '#df7436', grain: 'cloth', rot: [Math.PI / 2, 0, 0], pos: [0, 0.505, 0.0] });
        p.add(new THREE.CapsuleGeometry(0.0045, 0.42, 3, 6), { color: '#2f3b52', pos: [0, 0.2, 0.136], rot: [-0.02, 0, 0] });
        // Tall alpine expedition pack, rolled blanket, and steel camp mug.
        const pack = new Sculpt()
          .box([0, 0.26, -0.24], [0.148, 0.275, 0.1], 0.055, { color: '#1c6b70', grain: 'cloth' })
          .box([0, 0.14, -0.34], [0.098, 0.095, 0.045], 0.035, { color: '#257e80', grain: 'cloth', k: 0.014 })
          .ell([0, 0.52, -0.24], [0.148, 0.058, 0.115], { color: '#e0a733', grain: 'cloth', k: 0.014 })
          .ell([0.15, 0.14, -0.24], [0.038, 0.092, 0.06], { color: '#257e80', grain: 'cloth', k: 0.014, mirror: true })
          .build({ min: [-0.24, -0.08, -0.45], max: [0.24, 0.64, -0.08], cell: 0.02 });
        p.add(pack);
        p.add(new THREE.CapsuleGeometry(0.06, 0.31, 6, 16), { strip: 'blanket', repeat: 1, grain: 'cloth', rot: [0, 0, Math.PI / 2], pos: [0, 0.625, -0.24] });
        for (const s of [-1, 1]) {
          p.add(new THREE.TorusGeometry(0.064, 0.01, 6, 18), { color: '#4a3226', rot: [0, Math.PI / 2, 0], pos: [s * 0.09, 0.625, -0.24] });
          p.add(tube([[s * 0.115, 0.515, -0.14], [s * 0.13, 0.515, 0.01], [s * 0.12, 0.39, 0.14], [s * 0.132, 0.15, 0.128], [s * 0.15, 0.05, -0.12]], 0.019, { flat: 0.42, rows: 18 }), { color: '#174f54', grain: 'cloth' });
        }
        p.add(lathe([[0.001, 0], [0.03, 0], [0.032, 0.056], [0.027, 0.056], [0.026, 0.008], [0.001, 0.008]], { segs: 14 }), { color: '#cfd6da', grain: 'metal', rough: 0.3, pos: [0.198, 0.22, -0.27], rot: [0.2, 0, 0.3] });
        return p.build();
      },
    });
    const top = this.group(this.head, 0, 0.05, -0.016);
    this.mesh(
      'beanie',
      () => {
        const p = new Part()
          .add(lathe([[0.152, 0.0], [0.156, 0.048], [0.142, 0.105], [0.092, 0.155], [0.001, 0.178]], { segs: 30, sz: 1.02 }), { strip: 'chullo', repeat: 1, grain: 'wool' })
          .add(new THREE.TorusGeometry(0.152, 0.021, 9, 28), { color: '#f1e3c5', grain: 'wool', rot: [Math.PI / 2, 0, 0], scale: [1, 1.02, 1.18], pos: [0, 0.01, 0] })
          // Clean stylized wool pompom tuft instead of 22 micro-spheres.
          .add(lathe([[0.001, 0.175], [0.036, 0.19], [0.042, 0.212], [0.028, 0.232], [0.001, 0.238]], { segs: 12, warp: (a, t) => 0.16 * Math.sin(a * 6 + t * 8) }), { color: DYE.marigold, grain: 'wool' });
        // Headlamp.
        p.add(new THREE.BoxGeometry(0.048, 0.034, 0.026), { color: '#2a2e37', pos: [0, 0.032, 0.172] });
        p.add(ball(0.0135, 10), { color: '#fff1c9', glow: 2.4, pos: [0, 0.032, 0.186], scale: [1, 1, 0.5] });
        return p.build();
      },
      top,
    );
    this.beam = this.halo(top, '#ffdf9a', 0.16, [0, 0.032, 0.2]);
    this.mesh(
      'glasses',
      () => {
        const p = new Part();
        for (const s of [-1, 1]) {
          p.add(new THREE.TorusGeometry(0.031, 0.0036, 6, 22), { color: '#c79332', grain: 'metal', rough: 0.3, pos: [s * 0.053, 0.01, 0.158], rot: [0, s * 0.18, 0] });
          p.add(new THREE.CylinderGeometry(0.0024, 0.0024, 0.135, 5), { color: '#c79332', grain: 'metal', pos: [s * 0.112, 0.013, 0.092], rot: [Math.PI / 2, 0, -s * 0.42] });
        }
        p.add(tube([[-0.022, 0.013, 0.164], [0, 0.02, 0.171], [0.022, 0.013, 0.164]], 0.003, { segs: 5 }), { color: '#c79332', grain: 'metal' });
        return p.build();
      },
      this.head,
    );
    const pole = () =>
      new Part()
        .add(new THREE.CylinderGeometry(0.0085, 0.0065, 1.06, 8), { color: '#5fbfa8', grain: 'metal', rough: 0.35, pos: [0, -0.45, 0] })
        .add(new THREE.CapsuleGeometry(0.014, 0.085, 4, 8), { color: '#26201f', pos: [0, 0.05, 0] })
        .add(new THREE.TorusGeometry(0.021, 0.0055, 6, 14), { color: '#26201f', rot: [Math.PI / 2, 0, 0], pos: [0, -0.9, 0] })
        .build();
    this.poles = [this.mesh('pole', pole, this.body), this.mesh('pole', pole, this.body)];
    this.lamp = { anchor: top, color: 0xffdf9a };
  }

  protected override flavor(p: Pose, k: Targets): void {
    const pack = 1 - Math.max(p.eat, p.sit, p.mood.delighted, p.mood.surprised, p.mood.puzzled, p.mood.moved);
    const ph = p.stride * Math.PI * 2;
    k.lean.x += 0.05;
    for (const i of [0, 1] as const) {
      const s = i === 0 ? 1 : -1;
      const swing = Math.sin(ph + (i === 0 ? Math.PI : 0)) * p.walk;
      const wv = i === 1 ? p.wave : 0;
      k.hand[i].lerp(v.set(s * 0.24, 0.15 + 0.04 * swing, 0.24 + 0.12 * swing), pack * (1 - wv));
      const m = this.poles[i];
      m.visible = pack > 0.4;
      m.position.set(k.hand[i].x, 0.8 + k.hand[i].y - 0.06, k.hand[i].z + 0.05);
      m.rotation.set(-0.16 - 0.32 * swing, 0, s * 0.05);
    }
    this.setHalo(this.beam, 0.25 + 0.75 * p.night);
  }
}

// ---------------------------------------------------------------- tourist

export class Tourist extends Human {
  private readonly flyer: THREE.Mesh;
  private readonly cap: THREE.Mesh;
  private readonly chullo: THREE.Mesh;
  private readonly rec: THREE.Mesh;

  constructor(def: GuestDef, visit: number) {
    const skin = '#e8ad8b';
    super(def, {
      scale: 1.1,
      head: {
        skin,
        blush: '#e06e5c',
        nose: [0.025, 0.022, 0.034],
        noseColor: '#ec7260',
        width: 0.96,
        chin: 0.85,
        temples: '#b9823f',
        cheeks: 0.98,
        hair: (s) => {
          const h = { color: '#b9823f', grain: 'wool' as const, rough: 0.72, k: 0.016 };
          s.ell([0, 0.046, -0.044], [0.142, 0.125, 0.115], h);
          // Business in the front, party in the back.
          s.cone([0.042, -0.052, -0.105], [0.066, -0.185, -0.115], 0.062, 0.04, { ...h, mirror: true });
          s.cone([0, -0.052, -0.112], [0, -0.205, -0.132], 0.068, 0.04, h);
          s.cone([0.014, -0.056, 0.153], [0.044, -0.066, 0.136], 0.01, 0.006, { ...h, color: '#a8712f', mirror: true, k: 0.007 });
          // Zinc on the nose, applied with optimism.
          s.ell([0, 0.004, 0.155], [0.024, 0.011, 0.02], { color: '#7ff0d8', rough: 0.65, op: 'paint', k: 0.006 });
        },
      },
      brow: '#a8712f',
      eyeSize: 1.06,
      sleeve: { color: '#5b2a9d', grain: 'cloth', rough: 0.56 },
      cuff: { color: '#ff3d9a', grain: 'cloth' },
      sleeveR: [0.066, 0.058, 0.046],
      leg: { strip: 'denim', repeat: 0.5, grain: 'cloth' },
      shin: { color: skin, grain: 'skin' },
      legR: [0.084, 0.056, 0.04],
      foot: () => {
        const sock = new Part()
          .add(boot('#f7f5f0', '#f1eee6', 1.14, '#16a7a5')())
          .add(lathe([[0.045, 0.05], [0.048, 0.1], [0.054, 0.21], [0.056, 0.255], [0.048, 0.26]], { segs: 16 }), { color: '#fbfaf5', grain: 'wool' });
        for (const [y, c] of [[0.195, '#d4202c'], [0.222, '#1b3f8f']] as const) sock.add(new THREE.TorusGeometry(0.054, 0.006, 6, 18), { color: c, grain: 'wool', rot: [Math.PI / 2, 0, 0], pos: [0, y, 0] });
        return sock.build();
      },
      belly: 0.06,
      sauce: '#e8873a',
      gait: 1.12,
      torso: () => {
        const p = new Part();
        const wrap = (a: number, t: number) => 0.032 * Math.sin(a * 5 + t * 9) + (t < 0.45 ? 0.15 * Math.max(0, Math.cos(a)) * Math.sin((t / 0.45) * Math.PI) : 0);
        p.add(lathe([[0.132, -0.07], [0.16, -0.05], [0.172, 0.02], [0.176, 0.17], [0.182, 0.35], [0.15, 0.48], [0.076, 0.545]], { segs: 36, rows: 18, sx: 1.03, sz: 0.86, warp: wrap }), { strip: 'shell', repeat: 1, grain: 'smooth', rough: 0.48 });
        p.add(new THREE.TorusGeometry(0.082, 0.026, 9, 22), { color: '#ff3d9a', rough: 0.5, rot: [Math.PI / 2 - 0.12, 0, 0], pos: [0, 0.525, 0.0] });
        p.add(new THREE.CapsuleGeometry(0.0048, 0.42, 3, 6), { color: '#ffe14a', pos: [0, 0.25, 0.178], rot: [-0.1, 0, 0] });
        p.add(new THREE.TorusGeometry(0.162, 0.017, 7, 28), { color: '#5b2a9d', rough: 0.55, rot: [Math.PI / 2, 0, 0], scale: [1.02, 0.88, 1], pos: [0, -0.06, 0.005] });
        // Fanny pack, worn in front, where he can see it.
        p.add(
          new Sculpt().box([0, -0.065, 0.22], [0.095, 0.054, 0.044], 0.035, { color: '#ff5fae', rough: 0.5 }).box([0, -0.075, 0.258], [0.058, 0.03, 0.018], 0.016, { color: '#ffe14a', rough: 0.5, k: 0.008 }).build({ min: [-0.14, -0.15, 0.14], max: [0.14, 0.02, 0.31], cell: 0.013 }),
        );
        p.add(new THREE.TorusGeometry(0.182, 0.01, 6, 30), { color: '#22202a', rot: [Math.PI / 2 + 0.05, 0, 0], scale: [1, 0.96, 1.65], pos: [0, -0.048, 0.014] });
        // Camcorder strap.
        p.add(tube([[0.08, 0.55, -0.05], [0.025, 0.52, 0.11], [-0.09, 0.4, 0.185], [-0.145, 0.26, 0.21]], 0.01, { flat: 0.35, rows: 16 }), { color: '#22202a' });
        p.add(tube([[-0.045, 0.55, -0.06], [-0.115, 0.48, 0.07], [-0.15, 0.38, 0.17], [-0.15, 0.26, 0.21]], 0.01, { flat: 0.35, rows: 16 }), { color: '#22202a' });
        return p.build();
      },
    });
    const cam = this.group(this.torso, -0.148, 0.2, 0.24);
    cam.rotation.set(0.05, 0.25, 0);
    this.mesh(
      'camcorder',
      () =>
        new Part()
          .add(new Sculpt().box([0, 0, 0], [0.036, 0.048, 0.078], 0.012, { color: '#2d2c33', rough: 0.48 }).cone([0, 0.007, 0.072], [0, 0.007, 0.11], 0.031, 0.031, { color: '#1c1b21', rough: 0.38, k: 0.006 }).cone([0.0, 0.06, -0.055], [0.0, 0.065, 0.028], 0.016, 0.016, { color: '#3a3942', rough: 0.48, k: 0.006 }).build({ min: [-0.065, -0.075, -0.11], max: [0.065, 0.1, 0.16], cell: 0.0105 }))
          .add(ball(0.022, 12), { color: '#4b5f9a', rough: 0.12, pos: [0, 0.007, 0.134], scale: [1, 1, 0.4] })
          .add(ball(0.0065, 8), { color: '#ff2a2a', glow: 2.5, pos: [0.024, 0.042, 0.076] })
          .add(new THREE.BoxGeometry(0.002, 0.028, 0.082), { color: '#d8d8de', pos: [-0.037, 0.0, 0] })
          .build(),
      cam,
    );
    this.rec = this.halo(cam, '#ff3020', 0.042, [0.024, 0.042, 0.092]);

    this.cap = this.mesh(
      'cap',
      () => {
        const p = new Part()
          .add(lathe([[0.148, 0.0], [0.152, 0.048], [0.136, 0.108], [0.076, 0.152], [0.001, 0.162]], { segs: 28 }), { color: '#f7f5ee', grain: 'cloth', tint: (q, _n, c) => void (Math.abs(Math.atan2(q.x, q.z)) > 0.72 && c.set('#16a7a5')) })
          .add(
            sheet(18, 8, (u, t) => {
              const a = (u - 0.5) * 2.1;
              const r = 0.146 + 0.115 * t * Math.cos(a * 0.75);
              return [Math.sin(a) * r * 0.98, 0.005 - 0.028 * t * t - 0.04 * Math.sin(a) ** 2 * t, Math.cos(a) * r];
            }),
            { color: '#5b2a9d', grain: 'cloth' },
          )
          .add(ball(0.011, 8), { color: '#5b2a9d', pos: [0, 0.162, 0] });
        // Embroidered potato-coloured oval nobody has asked him about.
        p.add(ball(0.034, 12), { color: '#ff3d9a', grain: 'cloth', pos: [0, 0.065, 0.141], scale: [1.25, 0.75, 0.22], rot: [-0.25, 0, 0] });
        // Wraparound shades parked on the brim, on a neon cord.
        for (const s of [-1, 1]) p.add(ball(0.037, 12), { color: '#3a1f66', rough: 0.1, pos: [s * 0.043, 0.032, 0.174], scale: [1.08, 0.58, 0.42], rot: [-0.5, s * 0.3, s * 0.1] });
        p.add(tube([[-0.088, 0.045, 0.14], [-0.044, 0.056, 0.172], [0, 0.05, 0.185], [0.044, 0.056, 0.172], [0.088, 0.045, 0.14], [0.154, 0.026, 0.026]], 0.0058, { rows: 18 }), { color: '#ffe14a', rough: 0.35 });
        p.add(tube([[0.154, 0.026, 0.026], [0.164, -0.045, -0.052], [0.086, -0.115, -0.158], [-0.086, -0.115, -0.158], [-0.164, -0.045, -0.052], [-0.154, 0.026, 0.026], [-0.088, 0.045, 0.14]], 0.0054, { rows: 30 }), { color: '#3dff9a', rough: 0.5 });
        return p.build();
      },
      this.head,
    );
    this.chullo = this.mesh(
      'chullo',
      () => {
        const p = new Part()
          .add(lathe([[0.152, -0.01], [0.157, 0.045], [0.142, 0.11], [0.086, 0.185], [0.026, 0.24], [0.001, 0.25]], { segs: 30 }), { strip: 'chullo', repeat: 1, grain: 'wool' })
          .add(new THREE.TorusGeometry(0.153, 0.012, 7, 30), { color: DYE.marigold, grain: 'wool', rot: [Math.PI / 2, 0, 0], pos: [0, -0.008, 0] })
          .add(lathe([[0.001, 0.245], [0.032, 0.26], [0.038, 0.28], [0.024, 0.298], [0.001, 0.304]], { segs: 12, warp: (a, t) => 0.16 * Math.sin(a * 6 + t * 8) }), { color: DYE.turquoise, grain: 'wool' });
        for (const s of [-1, 1]) {
          p.add(
            sheet(10, 10, (u, t) => {
              const w = 0.065 * Math.sqrt(1 - t * t * 0.98);
              return [s * (0.156 + 0.01 * Math.sin(t * 3)), -0.01 - t * 0.14, (u - 0.5) * 2 * w - 0.01];
            }),
            { strip: 'chullo', repeat: 0.25, grain: 'wool' },
          );
          p.add(tube([[s * 0.157, -0.145, -0.01], [s * 0.154, -0.215, 0.018], [s * 0.146, -0.28, 0.028]], 0.007), { color: DYE.magenta, grain: 'wool', sway: 0.004 });
          p.add(new THREE.ConeGeometry(0.018, 0.045, 7), { color: DYE.marigold, grain: 'wool', pos: [s * 0.146, -0.295, 0.03], sway: 0.004 });
        }
        return p.build();
      },
      this.head,
    );
    this.cap.position.set(0, 0.048, -0.012);
    this.cap.rotation.x = -0.1;
    this.chullo.position.set(0, 0.048, -0.01);
    this.chullo.rotation.x = -0.1;
    // By the fifth visit he has bought a hat from Justina.
    this.chullo.visible = visit >= 5;
    this.cap.visible = !this.chullo.visible;

    this.flyer = this.mesh(
      'flyer',
      () => {
        const page = (front: boolean) =>
          sheet(12, 8, (u, t) => {
            // Both pages bend along the same curve, or one pokes through the other.
            const s = front ? u : 1 - u;
            return [(s - 0.5) * 0.27, (t - 0.5) * 0.19, 0.012 * Math.sin(s * 5) + 0.006 * Math.sin(t * 9) + (front ? 0.0015 : -0.0015)];
          });
        const p = new Part().add(page(true), { strip: 'flyer', repeat: 0.5, rough: 0.7, glow: 0.12, sway: 0.002 });
        const back = page(false);
        const uv = back.getAttribute('uv');
        for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5 + 0.5);
        return p.add(back, { strip: 'flyer', rough: 0.7, sway: 0.002 }).build();
      },
      this.torso,
    );
  }

  // The flyer never leaves his hand unless there is a bowl in it.
  protected override flavor(p: Pose, k: Targets): void {
    const m = p.mood;
    const hold = 1 - p.eat;
    const show = smooth(0.1, 0.6, Math.sin(p.t * 0.6)) * (1 - p.walk) * (1 - m.surprised) * (1 - m.delighted);
    const read = m.puzzled;
    k.hand[0].lerp(v.set(lerp(0.205, 0.14, show), lerp(0.2, 0.36, show), lerp(0.29, 0.35, show)), hold * (1 - m.delighted) * (1 - m.surprised));
    k.hand[0].lerp(v.set(0.125, 0.38, 0.33), read);
    k.hand[0].lerp(v.set(0.19 + 0.02 * Math.sin(p.t * 25), 0.4, 0.35), m.surprised);
    k.head.y += read * 0.12;
    k.head.x += read * 0.22;
    // Mind blown: the head recoils and rattles.
    k.head.z += m.surprised * 0.07 * Math.sin(p.t * 21);
    k.head.x -= m.surprised * 0.16;
    k.browUp += m.surprised * 0.5;
    const f = this.flyer;
    f.visible = hold > 0.4;
    f.position.copy(k.hand[0]).add(v.set(-0.118, 0.1, 0.045));
    f.rotation.set(-0.2 + read * -0.5 + m.surprised * 0.1 * Math.sin(p.t * 30), read * Math.PI * 0.88 + (1 - read) * -0.12, 0.06 * Math.sin(p.t * 1.4) + m.delighted * 0.5 * Math.sin(p.t * 12));
    this.setHalo(this.rec, Math.sin(p.t * 5) > 0 ? 0.8 : 0.0);
  }
}
