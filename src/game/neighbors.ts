import * as THREE from 'three';
import { createGuest, GUESTS, type Guest, type GuestDef, type GuestId } from '../cast';
import { angleDelta } from '../core/math';
import type { WorldCtx } from '../types';
import { COURTYARD, groundAt, SKY_SPUR, SPRING, zAt } from '../world/layout';
import { attachUmbrella } from '../world/living';
import { WALKERS, type Walker } from './nav';
import type { GameState } from './state';

const DAY_TRAVELERS: GuestId[] = ['weaver', 'hiker', 'muleteer', 'tourist'];

interface HangoutSpot {
  x: number;
  z: number;
  faceY: number;
  label: string;
}

const HANGOUTS: HangoutSpot[] = [
  { x: COURTYARD.x + 1.55, z: COURTYARD.z + 1.35, faceY: -0.7, label: 'Starlight Courtyard' },
  { x: SKY_SPUR.x - 1.3, z: SKY_SPUR.z + 1.2, faceY: -1.2, label: 'Sky-Spur Grove' },
  { x: SPRING.x + 3.8, z: SPRING.z + 1.4, faceY: 0.9, label: 'Hot Spring' },
  { x: -3.2, z: zAt(10.8, -3.2), faceY: 0.35, label: 'Terrace Steps' },
];

export interface DayNeighbor {
  id: GuestId;
  def: GuestDef;
  g: Guest;
  spot: HangoutSpot;
  body: Walker;
  baseYaw: number;
}

/**
 * Manages 1–2 friendly travelers visiting the ridge during daytime hours.
 * Clears automatically when dusk service begins so evening guests never duplicate.
 */
export class DayNeighbors {
  readonly root = new THREE.Group();
  list: DayNeighbor[] = [];
  private spawnedDay = -1;
  private raining = false;

  constructor(private warm: (o: THREE.Object3D) => void) {}

  /** Picks 2 daytime visitors (avoiding tonight's evening traveler when possible). */
  spawnForDay(s: GameState, rain: boolean) {
    this.raining = rain;
    if (s.phase !== 'day') {
      this.clear();
      return;
    }
    if (this.spawnedDay === s.day && this.list.length) {
      this.setRain(rain);
      return;
    }
    this.clear();
    this.spawnedDay = s.day;

    const pool = DAY_TRAVELERS.filter((id) => !s.cast.includes(id));
    const ordered = pool.length >= 2 ? pool : DAY_TRAVELERS;
    const picked: GuestId[] = [
      ordered[(s.day - 1) % ordered.length]!,
      ordered[(s.day + 1) % ordered.length]!,
    ];
    if (picked[0] === picked[1]) picked.pop();

    picked.forEach((id, idx) => {
      const def = GUESTS.find((q) => q.id === id)!;
      const spot = HANGOUTS[(s.day + idx * 2) % HANGOUTS.length]!;
      const g = createGuest(id, { visit: (s.met[id] ?? 0) + 1 });
      this.warm(g.root);
      const y = groundAt(spot.x, spot.z);
      g.root.position.set(spot.x, y, spot.z);
      g.root.rotation.y = spot.faceY;
      attachUmbrella(g.root, this.raining, s.day * 7 + idx * 13);
      this.root.add(g.root);
      const body: Walker = { x: spot.x, y, z: spot.z, r: 0.65 };
      WALKERS.push(body);
      this.list.push({ id, def, g, spot, body, baseYaw: spot.faceY });
    });
  }

  setRain(rain: boolean) {
    this.raining = rain;
    this.list.forEach((n, idx) => attachUmbrella(n.g.root, rain, this.spawnedDay * 7 + idx * 13));
  }

  nearest(p: THREE.Vector3): DayNeighbor | null {
    let best: DayNeighbor | null = null;
    let d = 2.4;
    for (const n of this.list) {
      const k = Math.hypot(n.g.root.position.x - p.x, n.g.root.position.z - p.z);
      if (k < d) {
        d = k;
        best = n;
      }
    }
    return best;
  }

  clear() {
    for (const n of this.list) {
      this.root.remove(n.g.root);
      const i = WALKERS.indexOf(n.body);
      if (i >= 0) WALKERS.splice(i, 1);
      n.g.dispose();
    }
    this.list = [];
    this.spawnedDay = -1;
  }

  update(dt: number, ctx: WorldCtx, playerPos: THREE.Vector3) {
    for (const n of this.list) {
      n.g.update(dt, ctx);
      const dx = playerPos.x - n.g.root.position.x;
      const dz = playerPos.z - n.g.root.position.z;
      const dist = Math.hypot(dx, dz);
      const targetYaw = dist < 4.5 ? Math.atan2(dx, dz) : n.baseYaw;
      n.g.root.rotation.y += angleDelta(n.g.root.rotation.y, targetYaw) * (1 - Math.exp(-5 * dt));
    }
  }
}
