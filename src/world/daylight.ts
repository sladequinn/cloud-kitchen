import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/math';
import { setSlot, Slot } from './atmosphere';

interface Key {
  h: number;
  top: number;
  mid: number;
  hor: number;
  sun: number;
  sunI: number;
  sky: number;
  gnd: number;
  hemi: number;
  far: number;
  farD: number;
  mist: number;
  mistD: number;
  mistTop: number;
  fall: number;
  roll: number;
  glowI: number;
  exp: number;
  cloudLit: number;
  cloudShade: number;
}

const NIGHT: Omit<Key, 'h'> = {
  top: 0x090d1a, mid: 0x15203e, hor: 0x263864, sun: 0x9cb4e8, sunI: 1.55, sky: 0x3b518a, gnd: 0x181726, hemi: 1.15,
  far: 0x1c284c, farD: 0.0062, mist: 0x24335d, mistD: 0.036, mistTop: 1.6, fall: 3.6, roll: 1.5, glowI: 0.05, exp: 1.18,
  cloudLit: 0x5c72a6, cloudShade: 0x151e3a,
};
const DAY: Omit<Key, 'h'> = {
  top: 0x172b52, mid: 0x355185, hor: 0xe2c398, sun: 0xffe2b6, sunI: 4.5, sky: 0x6f8ec2, gnd: 0x7c4a2e, hemi: 1.68,
  far: 0x627ba8, farD: 0.0016, mist: 0xdcc5a4, mistD: 0.03, mistTop: -9.5, fall: 1.7, roll: 0.5, glowI: 0.24, exp: 1.14,
  cloudLit: 0xf2e4c6, cloudShade: 0x304875,
};
const KEYS: Key[] = [
  { h: 0, ...NIGHT },
  { h: 4.6, ...NIGHT },
  { h: 5.7, top: 0x162246, mid: 0x563554, hor: 0xd96838, sun: 0xf0824a, sunI: 1.1, sky: 0x646f9e, gnd: 0x542c28, hemi: 0.92, far: 0x87545a, farD: 0.004, mist: 0xb6725c, mistD: 0.03, mistTop: -2.5, fall: 2.8, roll: 1.2, glowI: 0.65, exp: 1.08, cloudLit: 0xebb184, cloudShade: 0x3d3c66 },
  { h: 6.9, top: 0x1c3462, mid: 0x456296, hor: 0xebd0a2, sun: 0xffc98a, sunI: 4.1, sky: 0x7694c4, gnd: 0x7d4c2f, hemi: 1.58, far: 0x7b90b2, farD: 0.0024, mist: 0xe6d2b4, mistD: 0.03, mistTop: -7.6, fall: 2.2, roll: 0.9, glowI: 0.42, exp: 1.14, cloudLit: 0xf4e3c2, cloudShade: 0x3d5584 },
  { h: 9, ...DAY },
  { h: 14.5, ...DAY },
  { h: 16.8, top: 0x1a305c, mid: 0x445f90, hor: 0xe8bd86, sun: 0xffbe74, sunI: 4.5, sky: 0x708ab8, gnd: 0x84492b, hemi: 1.52, far: 0x807e94, farD: 0.0024, mist: 0xe5bf98, mistD: 0.03, mistTop: -8.8, fall: 1.9, roll: 0.7, glowI: 0.48, exp: 1.14, cloudLit: 0xf3d8aa, cloudShade: 0x3d4d7a },
  { h: 17.9, top: 0x18254f, mid: 0x693756, hor: 0xd96132, sun: 0xff8c48, sunI: 4.4, sky: 0x5c6ea6, gnd: 0x692b28, hemi: 1.58, far: 0x8e4c5a, farD: 0.0034, mist: 0xc26e58, mistD: 0.03, mistTop: -7, fall: 2.3, roll: 1.1, glowI: 0.65, exp: 1.16, cloudLit: 0xe89a66, cloudShade: 0x393a66 },
  { h: 18.5, top: 0x121b3d, mid: 0x6b2238, hor: 0xc73634, sun: 0xe85a3a, sunI: 2.4, sky: 0x4a5b94, gnd: 0x521d26, hemi: 1.65, far: 0x683552, farD: 0.0046, mist: 0x7a3d52, mistD: 0.032, mistTop: -4.4, fall: 2.8, roll: 1.4, glowI: 0.75, exp: 1.22, cloudLit: 0xd46a5c, cloudShade: 0x292f58 },
  { h: 19.2, top: 0x0c1229, mid: 0x2c234d, hor: 0x75263d, sun: 0x7d88d2, sunI: 0.35, sky: 0x3e4d86, gnd: 0x261a2e, hemi: 1.4, far: 0x2b2d5c, farD: 0.0056, mist: 0x333262, mistD: 0.035, mistTop: -1, fall: 3.3, roll: 1.6, glowI: 0.22, exp: 1.15, cloudLit: 0x6d567e, cloudShade: 0x1d234a },
  { h: 20.4, ...NIGHT },
  { h: 24, ...NIGHT },
];

const cA = new THREE.Color();
const cB = new THREE.Color();
const UP_Y = new THREE.Vector3(0, 1, 0);
const col = (a: number, b: number, t: number, out: THREE.Color) => out.copy(cA.set(a)).lerp(cB.set(b), t);

export class Daylight {
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  readonly sunDir = new THREE.Vector3();
  readonly moonDir = new THREE.Vector3(-0.42, 0.62, 0.5).normalize();
  readonly top = new THREE.Color();
  readonly mid = new THREE.Color();
  readonly hor = new THREE.Color();
  readonly far = new THREE.Color();
  readonly mist = new THREE.Color();
  readonly glow = new THREE.Color();
  readonly cloudLit = new THREE.Color();
  readonly cloudShade = new THREE.Color();
  exposure = 1;
  night = 0;
  stars = 0;
  /** Extra star brilliance from the clear-stars blessing, thinner fog included. */
  clarity = 0;
  private lightDir = new THREE.Vector3(0, 1, 0);
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    scene.add(this.sun, this.sun.target, this.hemi);
    scene.fog = new THREE.FogExp2(0xffffff, 0.001);
    this.sun.castShadow = true;
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -34;
    c.right = c.top = 34;
    c.near = 10;
    c.far = 150;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.sun.shadow.radius = 2.4;
    this.setShadowSize(2048);
  }

  setShadowSize(n: number) {
    this.sun.castShadow = n > 0;
    if (!n) return;
    this.sun.shadow.radius = n <= 1024 ? 1.5 : 2.4;
    this.sun.shadow.mapSize.set(n, n);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null as never;
  }

  apply(hour: number, time: number, focus: THREE.Vector3) {
    let i = 0;
    while (i < KEYS.length - 2 && KEYS[i + 1]!.h <= hour) i++;
    const a = KEYS[i]!;
    const b = KEYS[i + 1]!;
    const t = clamp((hour - a.h) / (b.h - a.h));
    const n = (k: 'sunI' | 'hemi' | 'farD' | 'mistD' | 'mistTop' | 'fall' | 'roll' | 'glowI' | 'exp') => lerp(a[k], b[k], t);
    col(a.top, b.top, t, this.top);
    col(a.mid, b.mid, t, this.mid);
    col(a.hor, b.hor, t, this.hor);
    col(a.far, b.far, t, this.far);
    col(a.mist, b.mist, t, this.mist);
    col(a.cloudLit, b.cloudLit, t, this.cloudLit);
    col(a.cloudShade, b.cloudShade, t, this.cloudShade);
    col(a.sun, b.sun, t, this.sun.color);
    col(a.sky, b.sky, t, this.hemi.color);
    col(a.gnd, b.gnd, t, this.hemi.groundColor);
    this.hemi.intensity = n('hemi');
    this.exposure = n('exp');
    this.night = hour < 12 ? 1 - smooth(4.8, 6.6, hour) : smooth(17.9, 19.9, hour);
    this.stars = hour < 12 ? 1 - smooth(4.6, 5.9, hour) : smooth(18.5, 20, hour);

    const arc = ((hour - 5.6) / 13.1) * Math.PI;
    const el = Math.sin(arc);
    this.sunDir.set(-Math.cos(arc) * 0.92, Math.max(-0.4, el * 0.86 + 0.02), 0.34 + el * 0.34).normalize();
    const moonUp = hour > 19 || hour < 5;
    const cross = smooth(0, 0.35, Math.min(Math.abs(hour - 19), Math.abs(hour - 5)));
    this.sun.intensity = n('sunI') * cross;
    this.lightDir.copy(moonUp ? this.moonDir : this.sunDir);
    if (this.lightDir.y < 0.1) this.lightDir.setY(0.1).normalize();

    const texel = 68 / (this.sun.shadow.mapSize.x || 2048);
    const right = this.tmpRight.crossVectors(UP_Y, this.lightDir).normalize();
    const up = this.tmpUp.crossVectors(this.lightDir, right);
    const snap = (v: number) => Math.round(v / (texel * 4)) * texel * 4;
    const f = this.sun.target.position;
    const r0 = snap(focus.dot(right));
    const u0 = snap(focus.dot(up));
    f.copy(right).multiplyScalar(r0).addScaledVector(up, u0).addScaledVector(this.lightDir, focus.dot(this.lightDir));
    this.sun.position.copy(f).addScaledVector(this.lightDir, 75);

    this.glow.copy(this.sun.color);
    const clear = 1 - this.clarity * 0.35 * this.night;
    setSlot(Slot.Far, this.far.r, this.far.g, this.far.b, n('farD') * clear);
    setSlot(Slot.Mist, this.mist.r, this.mist.g, this.mist.b, n('mistD') * clear);
    setSlot(Slot.Shape, n('mistTop') - this.clarity * this.night * 1.6, n('fall'), time, n('roll'));
    setSlot(Slot.SunDir, this.sunDir.x, this.sunDir.y, this.sunDir.z, moonUp ? 0 : n('glowI') * cross);
    setSlot(Slot.SunCol, this.sun.color.r, this.sun.color.g, this.sun.color.b, 0);
  }
}
