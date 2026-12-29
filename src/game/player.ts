import * as THREE from 'three';
import { angleDelta, clamp, damp } from '../core/math';
import type { Input } from '../core/input';
import { ALL_STAIRS, bedMask, BOXES, COURTYARD, FLYING, FLY_DEPTH, FLY_SPACING, GATE, groundAt, inExpandedArea, LEVELS, OBSTACLES, onBridge, onCrest, onDeck, onSaltPans, onSummitStair, onWaystation, pathDistance, sAt, SPRING, SPRING_Y, wildness, zAt } from '../world/layout';
import { onNook } from '../world/nook';
import type { Cook } from './cook';
import type { Env } from './env';
import { WALKERS, type Walker } from './nav';

const R = 0.26;

/** Walking: slides along walls, climbs stairs, and hops down a terrace if you really lean into it. */
export class Player {
  readonly pos = new THREE.Vector3();
  heading = Math.PI;
  speed = 0;
  nookPaved = false;
  private vel = new THREE.Vector2();
  private vy = 0;
  private air = false;
  private lean = 0;
  private stepAt = 0;

  private body: Walker = { x: 0, y: 0, z: 0, r: 0.3 };

  constructor(readonly cook: Cook) {
    WALKERS.push(this.body);
  }

  place(x: number, z: number, heading = this.heading) {
    this.pos.set(x, groundAt(x, z), z);
    this.heading = heading;
    this.vel.set(0, 0);
    this.air = false;
    this.sync(0, true);
  }

  private open(x: number, z: number): boolean {
    if (inExpandedArea(x, z)) return true;
    if (Math.abs(x - GATE.x) < GATE.w / 2 - 0.08 && z > GATE.zTop - 0.6 && z <= GATE.zTop + GATE.len + 0.6) return true;
    if (z > GATE.zTop + GATE.len - 0.5 || sAt(x, z) < -30.2) return false;
    if (wildness(x, z) > 0.6) return Math.abs(x - GATE.x) < GATE.w / 2 - 0.1 && z > GATE.zTop - 0.6;
    return true;
  }

  /** Smoothly keep the player clear of retaining wall stone faces when below the upper terrace. */
  private wallPush(p: THREE.Vector2, y: number) {
    if (inExpandedArea(p.x, p.y)) return;
    for (let li = 0; li < LEVELS.length; li++) {
      const L = LEVELS[li]!;
      if (y >= L.h - 0.45) continue;
      const s = sAt(p.x, p.y);
      if (s <= L.front - 1.2 || s >= L.front + 0.52) continue;
      // Leave stair openings unobstructed.
      const inStair = ALL_STAIRS.some(
        (st) =>
          Math.abs(st.high - L.h) < 0.01 &&
          Math.abs(p.x - st.x) < st.w / 2 - 0.05 &&
          p.y > st.zTop - 0.8 &&
          p.y < st.zTop + st.len + 0.8,
      );
      if (inStair) continue;
      // Cantilevered flying steps sit right in front of the wall: keep just outside the leaning stones
      // while leaving plenty of walkable tread depth.
      const low = li ? LEVELS[li - 1]!.h : -1.9;
      const onFlying = FLYING.some((f) => {
        if (f.boundary !== li) return false;
        const run = (p.x - f.x0) * f.dir;
        return run >= -0.25 && run <= f.n * FLY_SPACING + 0.25;
      });
      const climb = clamp((y - low) / Math.max(L.h - low, 0.1));
      const pad = onFlying ? 0.42 - climb * 0.12 : 0.48;
      if (s < L.front + pad) {
        const dsx = (sAt(p.x + 0.1, p.y) - sAt(p.x - 0.1, p.y)) / 0.2;
        const dsz = (sAt(p.x, p.y + 0.1) - sAt(p.x, p.y - 0.1)) / 0.2;
        const inv = (L.front + pad - s) / Math.max(dsx * dsx + dsz * dsz, 0.25);
        p.x += dsx * inv;
        p.y += dsz * inv;
      }
    }
  }

  private push(p: THREE.Vector2) {
    for (const o of OBSTACLES) {
      const dx = p.x - o.x;
      const dz = p.y - o.z;
      const d = Math.hypot(dx, dz);
      const m = o.r + R;
      if (d < m && d > 0.001) {
        p.x = o.x + (dx / d) * m;
        p.y = o.z + (dz / d) * m;
      }
    }
    for (const o of WALKERS) {
      if (o === this.body || Math.abs(o.y - this.pos.y) > 0.9) continue;
      const dx = p.x - o.x;
      const dz = p.y - o.z;
      const d = Math.hypot(dx, dz);
      const over = o.r + R - d;
      // Soft, so nobody is ever pinned against a wall by an affectionate alpaca.
      if (over > 0 && d > 0.001) {
        p.x += (dx / d) * Math.min(over, 0.05);
        p.y += (dz / d) * Math.min(over, 0.05);
      }
    }
    for (const b of BOXES) {
      const dx = p.x - b.x;
      const dz = p.y - b.z;
      const ox = b.hw + R - Math.abs(dx);
      const oz = b.hd + R - Math.abs(dz);
      if (ox > 0 && oz > 0) {
        if (ox < oz) p.x += (dx >= 0 ? 1 : -1) * ox;
        else p.y += (dz >= 0 ? 1 : -1) * oz;
      }
    }
    this.wallPush(p, this.pos.y);
  }

  update(dt: number, input: Input | null, yaw: number, env: Env) {
    const ax = input ? input.axis() : { x: 0, y: 0 };
    const run = input && input.sprinting ? 5.2 : 3.3;
    const wade = this.pos.y < SPRING_Y - 0.02 && Math.hypot(this.pos.x - SPRING.x, this.pos.z - SPRING.z) < SPRING.rx + 1;
    const v = run * (wade ? 0.55 : 1);
    const wx = (-Math.sin(yaw) * ax.y + Math.cos(yaw) * ax.x) * v;
    const wz = (-Math.cos(yaw) * ax.y - Math.sin(yaw) * ax.x) * v;
    this.vel.x = damp(this.vel.x, wx, 9, dt);
    this.vel.y = damp(this.vel.y, wz, 9, dt);

    // If ever embedded inside a retaining wall face (e.g. after dropping off a ledge), gently slide free.
    const rescue = new THREE.Vector2(this.pos.x, this.pos.z);
    this.wallPush(rescue, this.pos.y);
    if ((rescue.x !== this.pos.x || rescue.y !== this.pos.z) && this.open(rescue.x, rescue.y)) {
      this.pos.x = damp(this.pos.x, rescue.x, 18, dt);
      this.pos.z = damp(this.pos.z, rescue.y, 18, dt);
    }

    const steps = Math.max(1, Math.ceil((this.vel.length() * dt) / 0.12));
    let blocked = false;
    for (let i = 0; i < steps; i++) {
      const sx = (this.vel.x * dt) / steps;
      const sz = (this.vel.y * dt) / steps;
      const attempt = (dx: number, dz: number): boolean => {
        const q = new THREE.Vector2(this.pos.x + dx, this.pos.z + dz);
        this.push(q);
        if (!this.open(q.x, q.y)) return false;
        const g = groundAt(q.x, q.y);
        if (g - this.pos.y > 0.4) return false;
        // Prevent walking directly into steep side walls (such as stair cheeks) without ever blocking
        // sliding along a retaining wall or moving away from one.
        const rx = q.x - this.pos.x;
        const rz = q.y - this.pos.z;
        const l = Math.hypot(rx, rz);
        if (l > 1e-4) {
          const ox = rx / l;
          const oz = rz / l;
          const ahead = groundAt(q.x + ox * 0.34, q.y + oz * 0.34) - this.pos.y;
          if (ahead > 0.62) return false;
        }
        if (!this.air && this.pos.y - g > 0.55) {
          this.lean += dt / steps;
          blocked = true;
          if (this.lean < 0.28) return false;
          this.air = true;
          this.vy = 1.7;
          // Push clear of the retaining wall lip so the hop lands cleanly on the lower ground or flying step.
          const hl = Math.hypot(dx, dz) || 1;
          const nudge = new THREE.Vector2(q.x + (dx / hl) * 0.24, q.y + (dz / hl) * 0.24);
          if (this.open(nudge.x, nudge.y)) {
            q.copy(nudge);
          }
          this.vel.x = (dx / hl) * Math.max(this.vel.length(), 2.2);
          this.vel.y = (dz / hl) * Math.max(this.vel.length(), 2.2);
        }
        this.pos.x = q.x;
        this.pos.z = q.y;
        return true;
      };
      if (!attempt(sx, sz) && !attempt(sx, 0)) attempt(0, sz);
    }
    if (!blocked) this.lean = Math.max(0, this.lean - dt * 2);
    const g = groundAt(this.pos.x, this.pos.z);
    if (this.air) {
      this.vy -= 13 * dt;
      this.pos.y += this.vy * dt;
      // Keep the player clear of retaining stones as they descend past the upper terrace lip.
      const mid = new THREE.Vector2(this.pos.x, this.pos.z);
      this.wallPush(mid, this.pos.y);
      if (this.open(mid.x, mid.y)) {
        this.pos.x = mid.x;
        this.pos.z = mid.y;
      }
      const gNow = groundAt(this.pos.x, this.pos.z);
      if (this.pos.y <= gNow && this.vy < 0) {
        this.pos.y = gNow;
        this.air = false;
        this.lean = 0;
        env.play(this.surfaceSound(this.pos.x, this.pos.z), { gain: 1.3 });
        env.par.burst(7, () => ({ pos: this.pos, spread: 0.2, size: 0.26, grow: 0.4, life: 0.7, alpha: 0.13, color: 0xb9a37c }));
      }
    } else this.pos.y = damp(this.pos.y, g, 18, dt);
    this.speed = this.vel.length();
    if (this.speed > 0.25) this.heading += angleDelta(this.heading, Math.atan2(this.vel.x, this.vel.y)) * clamp(dt * 11);
    if (this.speed > 0.6 && !this.air) {
      this.stepAt += this.speed * dt;
      if (this.stepAt > 1.05) {
        this.stepAt = 0;
        env.play(this.surfaceSound(this.pos.x, this.pos.z), { gain: 0.56 });
        if (wade) env.par.burst(6, () => ({ pos: this.pos.clone().setY(SPRING_Y + 0.03), spread: 0.15, size: 0.045, life: 0.5, alpha: 0.6, kind: 1, gravity: 5, color: 0xd6f2ec, vel: new THREE.Vector3((Math.random() - 0.5) * 1.2, 1.1, (Math.random() - 0.5) * 1.2) }));
      }
    }
    this.sync(dt);
  }

  /** Picks the footstep sound for the exact surface underfoot: wood planks, cut stone, tilled earth, or highland turf. */
  private surfaceSound(x: number, z: number): 'step-wood' | 'step-stone' | 'step-earth' | 'step-grass' {
    // 1. Timber surfaces: kitchen raised plank deck & Q'eswachaka cedar-plank suspension bridge.
    if (onDeck(x, z) || onBridge(x, z)) return 'step-wood';
    // 2. Cut stone & flagstone surfaces: stairs, flying steps, courtyard patio, waystation, salt pans, summit, paths.
    const onCourtyard = Math.hypot(x - COURTYARD.x, z - COURTYARD.z) <= COURTYARD.r + 0.18;
    const onFlying = FLYING.some((f) => {
      const run = (x - f.x0) * f.dir;
      if (run < -0.1 || run > f.n * FLY_SPACING + 0.1) return false;
      const zw = zAt(LEVELS[f.boundary]!.front, x);
      return z >= zw - 0.1 && z <= zw + FLY_DEPTH + 0.1;
    });
    if (
      this.onStairs ||
      onFlying ||
      onCourtyard ||
      (this.nookPaved && onNook(x, z)) ||
      onWaystation(x, z) ||
      onSaltPans(x, z) ||
      onCrest(x, z) ||
      pathDistance(x, z) < 1.15
    ) {
      return 'step-stone';
    }
    // 3. Cultivated dark earth beds & loose dirt shoulders vs highland meadow turf.
    if (bedMask(x, z) > 0.2 || wildness(x, z) > 0.18 || pathDistance(x, z) < 1.65) return 'step-earth';
    return 'step-grass';
  }

  sync(_dt: number, _snap = false) {
    this.body.x = this.pos.x;
    this.body.y = this.pos.y;
    this.body.z = this.pos.z;
    this.cook.root.position.copy(this.pos);
    this.cook.root.rotation.y = this.heading;
  }
  get onStairs(): boolean {
    return (
      onSummitStair(this.pos.x, this.pos.z) ||
      ALL_STAIRS.some((s) => Math.abs(this.pos.x - s.x) < s.w / 2 && this.pos.z > s.zTop && this.pos.z < s.zTop + s.len)
    );
  }
}
