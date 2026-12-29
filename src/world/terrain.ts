import * as THREE from 'three';
import { clamp, fbm, noise2, rng, smooth } from '../core/math';
import { at, blob, merge, paint, softBox } from './geo';
import {
  ALL_STAIRS, bedMask, BED_HALF, BEDS, BOXES, BRIDGE, CHANNEL_X, COURTYARD, FLYING, FLY_DEPTH, FLY_SPACING, GATE, groundAt, halfWidth, HOLLOW, inExpandedArea, KITCHEN, LEVELS, naturalHeight, type BedDef,
  OBSTACLES, onDeck, pathDistance, SALT_PANS, sAt, SPRING, SUMMIT_STAIR, TOP_S, wildness, zAt, BOTTOM_S,
} from './layout';
import { noiseTex, surf } from './materials';

/** Terrace tops: one material that blends turf, tilled soil and flagstones from vertex masks. */
function groundMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNoise = { value: noiseTex };
    s.uniforms.uHole = digHole;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aMask; varying vec4 vMask; varying vec3 vP; varying float vNy;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvMask = aMask; vP = (modelMatrix * vec4(position, 1.0)).xyz; vNy = normal.y;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vMask; varying vec3 vP; varying float vNy; uniform sampler2D uNoise; uniform vec3 uHole; float gH; float gR;`)
      .replace(
        '#include <color_fragment>',
        `{
        if (distance(vP.xz, uHole.xy) < uHole.z) discard;
        vec4 a = texture2D(uNoise, vP.xz * 0.21);
        vec4 b = texture2D(uNoise, vP.xz * 0.043 + 0.3);
        vec4 c = texture2D(uNoise, vP.xz * 0.9);
        vec4 fl = texture2D(uNoise, vP.xz * 0.115 + a.r * 0.012);
        vec4 bl = texture2D(uNoise, vP.xz * vec2(3.1, 1.3) + a.rg * 0.2);
        // Tactile risograph highland turf: slate-indigo shadows, weathered ochre grass, terracotta earth patches
        vec3 grass = mix(vec3(0.068, 0.105, 0.130), vec3(0.225, 0.215, 0.135), a.r * 0.45 + c.b * 0.3 + bl.b * 0.42 - 0.06);
        grass = mix(grass, vec3(0.46, 0.255, 0.115), smoothstep(0.48, 0.78, b.r) * 0.72);
        grass = mix(grass, vec3(0.055, 0.088, 0.155), smoothstep(0.52, 0.80, b.b) * 0.50);
        // Woodblock directional grass-blade carving stroke
        grass *= 0.88 + smoothstep(0.3, 0.7, bl.b) * 0.22;
        vec3 soil = mix(vec3(0.085, 0.042, 0.040), vec3(0.32, 0.135, 0.068), c.b * 0.55 + a.b * 0.45);
        float gap = smoothstep(0.05, 0.17, fl.g);
        // Deep obsidian slate flagstones with glacial-indigo highlight & dark ink seams
        vec3 flag = mix(vec3(0.11, 0.13, 0.19), vec3(0.27, 0.31, 0.41), c.b * 0.35 + b.r * 0.5 + (fl.r - 0.5) * 0.4);
        flag = mix(flag, vec3(0.34, 0.23, 0.15), smoothstep(0.62, 0.88, b.b) * 0.32);
        vec3 seam = mix(vec3(0.048, 0.058, 0.095), vec3(0.22, 0.10, 0.06), a.b);
        flag = mix(seam, flag, gap);
        float pw = smoothstep(0.38, 0.62, vMask.x + (a.r - 0.5) * 0.55 + (fl.g - 0.4) * 0.25);
        float sw = smoothstep(0.35, 0.65, vMask.y + (a.b - 0.5) * 0.5);
        float rw = smoothstep(0.3, 0.7, vMask.w + (a.r - 0.5) * 0.6);
        vec3 rock = mix(vec3(0.068, 0.082, 0.125), vec3(0.21, 0.26, 0.38), a.r * 0.7 + c.b * 0.35);
        vec3 col = mix(grass, rock, rw);
        col = mix(col, flag, pw);
        col = mix(col, soil, sw);
        gH = mix(c.b * 0.28 + a.r * 0.45, c.b * 0.25 + gap * 1.1, pw);
        gH = mix(gH, c.b * 1.3 + a.b * 0.6, sw);
        #ifdef USE_FOG
        float wet = uAtmo[8].x * max(sw, pw * 0.8 + 0.1);
        col *= 1.0 - wet * 0.42;
        gR = mix(0.98, 0.65, wet * (0.6 + a.r * 0.6));
        #else
        gR = 0.98;
        #endif
        diffuseColor.rgb = col * vMask.z;
      }`,
      )
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = gR;`)
      .replace(
        '#include <normal_fragment_maps>',
        `{
        vec3 sx = dFdx(vViewPosition), sy = dFdy(vViewPosition);
        float px = length(sx) + length(sy);
        vec2 dh = clamp(vec2(dFdx(gH), dFdy(gH)) * 0.045, -0.3 * px, 0.3 * px) * (1.0 - smoothstep(0.014, 0.07, px));
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
        float det = dot(sx, r1) * faceDirection;
        normal = normalize(abs(det) * normal + sign(det) * (dh.x * r1 + dh.y * r2));
      }`,
      );
  };
  return m;
}

/** Circle (x, z, radius) cut out of the ground while a plant is being dug, so a deformable patch can take its place. */
export const digHole = { value: new THREE.Vector3(0, 0, 0) };

/** Height of tilled soil above the terrace floor. */
export function bedSurface(b: BedDef, x: number, s: number): number {
  const o = (s - b.s) / BED_HALF;
  const furrow = Math.cos(((o * BED_HALF) / 1.12) * Math.PI * 2 + Math.PI) * 0.5 + 0.5;
  const rim = clamp((1 - Math.abs(o)) * 5) * clamp(Math.min(x - b.x0, b.x1 - x) / 0.42);
  return 0.02 + rim * (0.05 + furrow * 0.12 + (noise2(x * 5, s * 5, 9) - 0.5) * 0.06);
}

export const ground = groundMaterial();

export class Terrain {
  readonly root = new THREE.Group();
  readonly wallStone = surf({ kind: 'stone', color: 0xffffff, moss: 0.62, scale: 0.42, bump: 1.3 });
  readonly stepStone = surf({ kind: 'stone', color: 0xffffff, moss: 0.36, scale: 0.42, bump: 1.3 });

  constructor() {
    this.buildTops();
    this.buildSlope();
    this.buildWalls();
    this.buildStairs();
    this.buildFlying();
    this.buildBeds();
    this.buildBoulders();
  }

  private bridgeChasm(x: number, z: number): number {
    const fx = smooth(BRIDGE.x0 + 0.25, BRIDGE.x0 + 1.9, x) * (1 - smooth(BRIDGE.x1 - 0.4, BRIDGE.x1 + 1.2, x));
    if (fx <= 0) return 0;
    return fx * (1 - smooth(1.6, 4.2, Math.abs(z - BRIDGE.z)));
  }

  private mask(x: number, z: number, wallAO: number): [number, number, number, number] {
    const path = 1 - smooth(0.75, 1.75, pathDistance(x, z));
    const soil = bedMask(x, z);
    const spring = ((x - SPRING.x) / (SPRING.rx + 0.7)) ** 2 + ((z - SPRING.z) / (SPRING.rz + 0.7)) ** 2;
    const rock = Math.max(1 - smooth(0.85, 1.25, spring), wildness(x, z) * 0.35, this.bridgeChasm(x, z) * 0.95);
    return [path * (1 - soil), soil, wallAO, rock];
  }

  private buildTops() {
    for (const L of LEVELS) {
      const w = halfWidth(L.front) + 5.8;
      const backExt = L.back === TOP_S ? 5.2 : 0.72;
      const nx = Math.ceil((w * 2) / 0.48);
      const nz = Math.ceil((L.front - L.back + backExt) / 0.44);
      const pos: number[] = [];
      const mask: number[] = [];
      const idx: number[] = [];
      for (let j = 0; j <= nz; j++) {
        const s = L.front - 0.12 + (L.back - backExt - (L.front - 0.12)) * (j / nz);
        for (let i = 0; i <= nx; i++) {
          const x = -w + (i / nx) * w * 2;
          const z = zAt(s, x);
          let wild = wildness(x, z);
          const spr = ((x - SPRING.x) / SPRING.rx) ** 2 + ((z - SPRING.z) / SPRING.rz) ** 2;
          const salt = ((x - SALT_PANS.x) / (SALT_PANS.rx + 0.4)) ** 2 + ((z - SALT_PANS.z) / (SALT_PANS.rz + 0.4)) ** 2;
          if (L.h === KITCHEN.y && salt < 1.35) wild *= smooth(0.75, 1.35, salt);
          let y = L.h + (noise2(x * 0.9 + 50, z * 0.9 + 50, 7) - 0.5) * 0.05;
          if (L.h === KITCHEN.y && spr < 1.25) y -= SPRING.depth * (1 - smooth(0.45, 1.15, spr));
          if (wild > 0) y = y * (1 - wild) + naturalHeight(x, z) * wild;
          const ch = this.bridgeChasm(x, z);
          if (ch > 0) y -= ch * 6.5;
          pos.push(x, y, z);
          const backAO = L.back === TOP_S ? 0.95 : 0.5 + 0.5 * smooth(0, 1.1, s - L.back);
          mask.push(...this.mask(x, z, backAO));
        }
      }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i;
        idx.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aMask', new THREE.Float32BufferAttribute(mask, 4));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, ground);
      m.receiveShadow = true;
      m.castShadow = false;
      this.root.add(m);
    }
  }

  private buildSlope() {
    const n = 128;
    const size = 190;
    const pos: number[] = [];
    const mask: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const u = (i / n) * 2 - 1;
      const v = (j / n) * 2 - 1;
      const x = Math.sign(u) * Math.abs(u) ** 1.25 * size * 0.5;
      const z = Math.sign(v) * Math.abs(v) ** 1.25 * size * 0.5 - 4;
      let y = naturalHeight(x, z);
      const wild = wildness(x, z);
      const sink = 1 - smooth(0.45, 0.92, wild);
      if (sink > 0) y -= sink * 2.4;
      const s = sAt(x, z);
      if (Math.abs(x - GATE.x) < 2.6 && s > BOTTOM_S - 0.5 && z < GATE.zTop + GATE.len + 1) {
        const t = clamp((GATE.zTop + GATE.len - z) / GATE.len);
        y = Math.min(y, GATE.low + t * (GATE.high - GATE.low) - 0.5);
      }
      const ch = this.bridgeChasm(x, z);
      if (ch > 0) y = Math.min(y, BRIDGE.y - 0.4 - ch * 6.5);
      pos.push(x, Math.max(y, -34), z);
      const steep = Math.abs(naturalHeight(x + 1, z) - naturalHeight(x - 1, z)) + Math.abs(naturalHeight(x, z + 1) - naturalHeight(x, z - 1));
      const rock = clamp(smooth(1.1, 2.6, steep) + (fbm(x * 0.08 + 9, z * 0.08 + 9, 3, 77) - 0.5) * 0.9 + (s < TOP_S - 8 ? 0.35 : 0));
      mask.push(0, 0, 0.92, rock);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i;
      idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aMask', new THREE.Float32BufferAttribute(mask, 4));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, ground);
    m.receiveShadow = true;
    m.castShadow = false;
    this.root.add(m);
  }

  /** Dry-laid walls: every stone is an instance, so the light finds real edges. */
  private buildWalls() {
    const r = rng(21);
    const shapes = [0, 1, 2, 3].map((i) => softBox(1, 1, 1, 0.16 + i * 0.05, 2, 0.34, i + 1));
    const buckets = new Map<string, { m: THREE.Matrix4[]; c: THREE.Color[] }>();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const warm = new THREE.Color(0x6c594a);
    const cool = new THREE.Color(0x3a465f);
    const pale = new THREE.Color(0x7c869c);
    const put = (x: number, y: number, z: number, w: number, h: number, d: number, ry: number, tilt = 0.05) => {
      e.set((r() - 0.5) * tilt, ry + (r() - 0.5) * tilt * 1.5, (r() - 0.5) * tilt * 1.4);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromEuler(e), new THREE.Vector3(w, h, d));
      const c = warm.clone().lerp(cool, r()).lerp(pale, r() * 0.55).multiplyScalar(0.66 + r() * 0.42);
      const key = `${Math.floor((x + 60) / 16)}|${z > 4 ? 0 : 1}|${Math.floor(r() * 4)}`;
      let b = buckets.get(key);
      if (!b) buckets.set(key, (b = { m: [], c: [] }));
      b.m.push(m);
      b.c.push(c);
    };
    const backs: THREE.BufferGeometry[] = [];
    for (let li = 0; li < LEVELS.length; li++) {
      const L = LEVELS[li]!;
      const low = li ? LEVELS[li - 1]!.h : -1.9;
      const H = L.h - low;
      const W = halfWidth(L.front) + 3;
      const inBridge = (cx: number, z: number) =>
        (li === 3 && cx > BRIDGE.x0 + 0.1) ||
        (cx > BRIDGE.x0 - 0.4 && cx < BRIDGE.x1 + 1.2 && Math.abs(z - BRIDGE.z) < 3.4);
      const stone = (x0: number, x1: number, y0: number, y1: number) => {
        const w = x1 - x0;
        const h = y1 - y0;
        const target = 0.42 + r() * 0.4;
        if (w > target * 1.75 || h > target * 0.95) {
          const t = 0.36 + r() * 0.28;
          if (w / 1.55 > h) {
            stone(x0, x0 + w * t, y0, y1);
            stone(x0 + w * t, x1, y0, y1);
          } else {
            stone(x0, x1, y0, y0 + h * t);
            stone(x0, x1, y0 + h * t, y1);
          }
          return;
        }
        const cx = (x0 + x1) / 2;
        const y = (y0 + y1) / 2;
        const z = zAt(L.front, cx);
        const inStair = ALL_STAIRS.some((st) => Math.abs(st.high - L.h) < 0.01 && Math.abs(cx - st.x) < st.w / 2 - 0.1);
        if (inStair || inBridge(cx, z) || wildness(cx, z - 0.4) >= 0.96) return;
        const ang = Math.atan2(zAt(L.front, cx + 0.3) - zAt(L.front, cx - 0.3), 0.6);
        const lean = ((y - low) / H) * 0.2;
        put(cx, y, z + 0.02 - lean + (r() - 0.5) * 0.05, w * 1.07, h * 1.1, 0.5 + r() * 0.2, -ang);
      };
      for (let x = -W; x < W; ) {
        const w = 1.3 + r() * 1.4;
        stone(x, x + w, low, L.h);
        x += w;
      }
      let x = -W;
      while (x < W) {
        const w = 0.55 + r() * 0.5;
        const cx = x + w / 2;
        const z = zAt(L.front, cx);
        const inStair = ALL_STAIRS.some((st) => Math.abs(st.high - L.h) < 0.01 && Math.abs(cx - st.x) < st.w / 2 + 0.05);
        const fly = FLYING.some((f) => f.boundary === li && (cx - f.x0) * f.dir > (f.n - 2) * FLY_SPACING - 0.2 && (cx - f.x0) * f.dir < f.n * FLY_SPACING + 0.5);
        const chan = Math.abs(cx - CHANNEL_X) < 0.4 && li > 0 && li <= 3;
        if (!inStair && !fly && !chan && !inBridge(cx, z) && wildness(cx, z - 0.4) < 0.8) {
          const ang = Math.atan2(zAt(L.front, cx + 0.3) - zAt(L.front, cx - 0.3), 0.6);
          put(cx, L.h + 0.05, z - 0.18, w * 1.02, 0.2 + r() * 0.08, 0.62 + r() * 0.12, -ang, 0.08);
        }
        x += w;
      }
      const pts: number[] = [];
      const id: number[] = [];
      const nx = 60;
      const xMax = li === 3 ? Math.min(W, BRIDGE.x0 + 0.1) : W;
      for (let i = 0; i <= nx; i++) {
        const xx = -W + (i / nx) * (W + xMax);
        const zz = zAt(L.front, xx) - 0.12;
        pts.push(xx, low - 0.3, zz, xx, L.h - 0.03, zz - 0.1);
        if (i < nx) id.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      g.setIndex(id);
      g.computeVertexNormals();
      backs.push(g);
    }
    for (const [key, b] of buckets) {
      const im = new THREE.InstancedMesh(shapes[Number(key.split('|')[2])]!, this.wallStone, b.m.length);
      b.m.forEach((m, i) => {
        im.setMatrixAt(i, m);
        im.setColorAt(i, b.c[i]!);
      });
      im.receiveShadow = true;
      im.computeBoundingSphere();
      this.root.add(im);
    }
    const fill = new THREE.Mesh(merge(backs), new THREE.MeshStandardMaterial({ color: 0x1c1712, roughness: 1, side: THREE.DoubleSide }));
    fill.castShadow = true;
    this.root.add(fill);
  }

  private buildStairs() {
    const r = rng(8);
    const list: THREE.BufferGeometry[] = [];
    for (const st of ALL_STAIRS) {
      for (let k = 0; k < st.steps; k++) {
        const y = st.low + st.rise * (k + 1);
        const z = st.zTop + st.len - (k + 0.5) * st.run;
        const drift = st === GATE ? Math.sin(k * 0.35) * 0.12 : 0;
        const cuts = r() < 0.5 ? [0.45 + r() * 0.12] : [0.3 + r() * 0.08, 0.66 + r() * 0.08];
        let a = 0;
        for (const c of [...cuts, 1]) {
          const w = (c - a) * st.w;
          const g = softBox(w * 1.015, 0.36, st.run * 1.3, 0.1, 2, 0.12, Math.floor(r() * 50));
          at(g, st.x - st.w / 2 + a * st.w + w / 2 + drift, y - 0.17 + (r() - 0.5) * 0.02, z, (r() - 0.5) * 0.05, 0, (r() - 0.5) * 0.02);
          paint(g, new THREE.Color(0x6e6052).lerp(new THREE.Color(0x3f4c66), r()).multiplyScalar(0.72 + r() * 0.3), 0.15, k);
          list.push(g);
          a = c;
        }
      }
      for (const side of [-1, 1]) {
        const n = Math.ceil(st.len / 0.6);
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n;
          const y = st.low + (1 - t) * (st.high - st.low);
          const g = softBox(0.4 + r() * 0.1, 0.62 + r() * 0.12, 0.66, 0.2, 2, 0.25, Math.floor(r() * 50));
          at(g, st.x + side * (st.w / 2 + 0.17), y + 0.02, st.zTop + t * st.len, (r() - 0.5) * 0.12, Math.atan2(st.high - st.low, st.len) * 0.85);
          paint(g, new THREE.Color(0x5d5248).lerp(new THREE.Color(0x36425a), r()).multiplyScalar(0.68 + r() * 0.3), 0.15, k);
          list.push(g);
        }
        BOXES.push({
          x: st.x + side * (st.w / 2 + 0.17),
          z: st.zTop + st.len / 2,
          hw: 0.22,
          hd: st.len / 2 + 0.04,
          stair: true,
        });
      }
      if (st === GATE) {
        // Solid Inca stone causeway & cliff buttresses grounding the Cloud-Gate stairs into the mountainside.
        const padTop = 0.35;
        const padBot = 0.55;
        const fullLen = st.len + padTop + padBot;
        const g = new THREE.BoxGeometry(st.w + 0.86, 0.1, fullLen, 1, 1, 12);
        at(g, st.x, 0, 0);
        const p = g.attributes.position!;
        for (let i = 0; i < p.count; i++) {
          const u = p.getZ(i) / fullLen + 0.5;
          const z = st.zTop - padTop + u * fullLen;
          const t = clamp((z - st.zTop) / st.len);
          const topY = st.low + (1 - t) * (st.high - st.low) - 0.08;
          p.setZ(i, z);
          p.setY(i, p.getY(i) > 0 ? topY : topY - 4.4);
        }
        g.computeVertexNormals();
        list.push(paint(g, 0x70685e, 0.12, 3));
        for (const pt of [0.24, 0.52, 0.78]) {
          const py = st.low + (1 - pt) * (st.high - st.low);
          const pz = st.zTop + pt * st.len;
          const pier = softBox(st.w + 1.08, 6.2, 1.45, 0.14, 2, 0.12, Math.round(pt * 40));
          at(pier, st.x, py - 3.65, pz);
          list.push(paint(pier, 0x675f56, 0.16, Math.round(pt * 10)));
        }
      } else {
        const g = new THREE.BoxGeometry(st.w + 0.3, 0.1, st.len);
        at(g, st.x, 0, 0);
        const p = g.attributes.position!;
        for (let i = 0; i < p.count; i++) {
          const t = p.getZ(i) / st.len + 0.5;
          p.setZ(i, st.zTop + t * st.len);
          p.setY(i, p.getY(i) > 0 ? st.low + (1 - t) * (st.high - st.low) - 0.1 : st.low - 0.1);
        }
        g.computeVertexNormals();
        list.push(paint(g, 0x55493c));
      }
    }
    const m = new THREE.Mesh(merge(list), this.stepStone);
    this.stepStone.vertexColors = true;
    m.castShadow = m.receiveShadow = true;
    this.root.add(m);
  }

  private buildFlying() {
    const r = rng(77);
    const list: THREE.BufferGeometry[] = [];
    for (const f of FLYING) for (let k = 0; k < f.n; k++) {
      const x = f.x0 + f.dir * (k + 0.5) * FLY_SPACING;
      const y = f.low + ((k + 1) / f.n) * (f.high - f.low);
      const z = zAt(LEVELS[f.boundary]!.front, x);
      const g = softBox(0.5, 0.17, FLY_DEPTH + 0.5, 0.14, 2, 0.16, k);
      at(g, x, y - 0.1, z + FLY_DEPTH / 2 - 0.2, (r() - 0.5) * 0.08, 0, (r() - 0.5) * 0.05);
      list.push(paint(g, new THREE.Color(0x9c8f7c).multiplyScalar(0.8 + r() * 0.3), 0.15, k));
    }
    const m = new THREE.Mesh(merge(list), this.stepStone);
    m.castShadow = m.receiveShadow = true;
    this.root.add(m);
  }

  private buildBeds() {
    const r = rng(31);
    const list: THREE.BufferGeometry[] = [];
    const soil: THREE.BufferGeometry[] = [];
    for (const b of BEDS) {
      const y = LEVELS[b.level]!.h;
      const edge = (x: number, s: number, along: boolean) => {
        const l = 0.3 + r() * 0.2;
        const g = softBox(along ? l : 0.2, 0.2 + r() * 0.08, along ? 0.2 : l, 0.5, 3, 0.26, Math.floor(r() * 90));
        at(g, x, y + 0.06, zAt(s, x), (r() - 0.5) * 0.5);
        list.push(paint(g, new THREE.Color(0x6b5c4d).lerp(new THREE.Color(0x3a465e), r()).multiplyScalar(0.7 + r() * 0.35), 0.1, 3));
      };
      for (let x = b.x0; x < b.x1; x += 0.4) {
        edge(x, b.s - BED_HALF - 0.08, true);
        edge(x, b.s + BED_HALF + 0.08, true);
      }
      for (let s = -BED_HALF; s < BED_HALF; s += 0.42) {
        edge(b.x0 - 0.1, b.s + s, false);
        edge(b.x1 + 0.05, b.s + s, false);
      }
      const nx = Math.ceil((b.x1 - b.x0) / 0.14);
      const nz = 20;
      const pos: number[] = [];
      const mask: number[] = [];
      const idx: number[] = [];
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        const x = b.x0 + (i / nx) * (b.x1 - b.x0);
        const o = (j / nz) * 2 - 1;
        const s = b.s + o * BED_HALF;
        const furrow = Math.cos(((o * BED_HALF) / 1.12) * Math.PI * 2 + Math.PI) * 0.5 + 0.5;
        pos.push(x, y + bedSurface(b, x, s), zAt(s, x));
        mask.push(0, 1, 0.72 + furrow * 0.32, 0);
      }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i;
        idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aMask', new THREE.Float32BufferAttribute(mask, 4));
      g.setIndex(idx);
      g.computeVertexNormals();
      soil.push(g);
    }
    const edges = new THREE.Mesh(merge(list), this.stepStone);
    edges.receiveShadow = true;
    edges.castShadow = true;
    this.root.add(edges);
    for (const g of soil) {
      const m = new THREE.Mesh(g, ground);
      m.receiveShadow = true;
      this.root.add(m);
    }
  }

  private buildBoulders() {
    const r = rng(4);
    const list: THREE.BufferGeometry[] = [];
    const add = (x: number, z: number, s: number, sink = 0.3, solid = true) => {
      const y = groundAt(x, z);
      const g = blob(s, 2, 0.24, 1.5, Math.floor(r() * 100));
      at(g, x, y + s * (0.62 - sink), z, r() * 6, 0, 0, [1 + r() * 0.35, 0.62 + r() * 0.3, 1 + r() * 0.3]);
      list.push(paint(g, new THREE.Color(0x5c534c).lerp(new THREE.Color(0x35425c), r()).multiplyScalar(0.68 + r() * 0.35), 0.2, 5));
      if (solid) OBSTACLES.push({ x, z, r: s * 1.02 });
    };
    const clearOfNewAreas = (x: number, z: number) =>
      inExpandedArea(x, z) ||
      Math.hypot(x - COURTYARD.x, z - COURTYARD.z) < COURTYARD.r + 1.4 ||
      (x > BRIDGE.x0 - 3.2 && x < BRIDGE.x1 + 3.2 && Math.abs(z - BRIDGE.z) < 3.4) ||
      Math.hypot(x - SALT_PANS.x, z - SALT_PANS.z) < SALT_PANS.rx + 1.8 ||
      Math.hypot(x - HOLLOW.x, z - HOLLOW.z) < 3.6 ||
      (Math.abs(x - SUMMIT_STAIR.x) < 2.8 && z < SUMMIT_STAIR.zBot + 1.2 && z > SUMMIT_STAIR.zTop - 5.5);

    for (const L of LEVELS) for (const side of [-1, 1]) for (let k = 0; k < 6; k++) {
      const s = L.front + (L.back - L.front) * ((k + r() * 0.8) / 6);
      const x = side * (halfWidth(s) + 0.6 + r() * 2.2);
      const z = zAt(s, x);
      if (clearOfNewAreas(x, z)) continue;
      add(x, z, 0.4 + r() * 0.9);
    }
    for (let k = 0; k < 26; k++) {
      const a = (k / 26) * Math.PI * 2;
      if (Math.abs(a) < 0.35 || a > Math.PI * 2 - 0.35) continue;
      // Leave a clean channel on the west side of the hot spring toward the salt terraces.
      if (Math.abs(a - Math.PI) < 0.48) continue;
      const x = SPRING.x + Math.cos(a) * (SPRING.rx + 0.35 + r() * 0.25);
      const z = SPRING.z + Math.sin(a) * (SPRING.rz + 0.35 + r() * 0.25);
      add(x, z, 0.3 + r() * 0.34, 0.2, false);
    }
    for (let k = 0; k < 90; k++) {
      const x = (r() - 0.5) * 90;
      const z = -48 + r() * 100;
      if (wildness(x, z) < 1 || onDeck(x, z) || (Math.abs(x) < 3 && z > 20) || clearOfNewAreas(x, z)) continue;
      add(x, z, 0.5 + r() * r() * 2.6, 0.35, false);
    }
    const mat = surf({ kind: 'stone', color: 0xffffff, vertexColors: true, moss: 0.72, scale: 0.3, bump: 1.5 });
    const m = new THREE.Mesh(merge(list), mat);
    m.castShadow = m.receiveShadow = true;
    this.root.add(m);
  }
}
