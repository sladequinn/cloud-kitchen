import * as THREE from 'three';
import { tuber } from '../content';
import { TAU } from '../core/math';
import type { GameState } from '../game/state';
import { at, beam, blob, Builder, lathe, plank, softBox } from './geo';
import { groundAt, KITCHEN, LEVELS, OBSTACLES, zAt } from './layout';
import { surf, TEXTILE } from './materials';
import type { Particles } from './particles';
import { skinMat, wholeGeo } from './tubers';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** World coordinates of the three interactive highland craft & shrine stations. */
export const SUN_RACK = (() => {
  const x = KITCHEN.x - 5.15;
  const z = KITCHEN.z + 2.05;
  return { x, z, y: groundAt(x, z) };
})();

export const FROST_STONE = (() => {
  const x = -0.9;
  const z = zAt(-25.8, x);
  return { x, z, y: LEVELS[7]!.h };
})();

export const APACHETA = (() => {
  const x = 5.2;
  const z = zAt(-27.4, x);
  return { x, z, y: LEVELS[7]!.h, bowlX: x - 0.12, bowlZ: z + 1.15 };
})();

/**
 * Interactive 3D highland craft & ritual stations:
 *  1. Sun-Drying Rack beside the kitchen (turns Oca into Sun-Sweet Oca).
 *  2. Summit Frost Stones near the top ridge (turns any potato into Chuño overnight).
 *  3. Apacheta Offering Plate at the cairn's foot (queues a matched dawn blessing).
 */
export class FarmStations {
  readonly root = new THREE.Group();
  private rackItems = new THREE.Group();
  private frostItems = new THREE.Group();
  private offerItems = new THREE.Group();
  private rackKey = '';
  private frostKey = '';
  private offerKey = '';
  private frostSheen: THREE.Mesh;
  private emitPos = new THREE.Vector3();
  private emitVel = new THREE.Vector3();

  constructor() {
    const b = new Builder();
    const wood = surf({ kind: 'wood', color: 0xffffff, vertexColors: true, bump: 1.2, roughness: 0.82 });
    const stone = surf({ kind: 'stone', color: 0xffffff, vertexColors: true, moss: 0.25, scale: 0.55, bump: 1.4 });
    const clay = surf({ kind: 'clay', color: 0xffffff, vertexColors: true, scale: 1.8, bump: 0.8 });
    const reed = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });

    // 1. Sun-Drying Rack (wooden trestle + slatted reed tray).
    {
      const { x, y, z } = SUN_RACK;
      const h = 0.72;
      for (const sx of [-0.52, 0.52]) {
        for (const sz of [-0.34, 0.34]) {
          b.add(wood, beam(V(x + sx * 1.12, y - 0.05, z + sz * 1.15), V(x + sx, y + h, z + sz), 0.042, 0.032, { sides: 6, seed: sx + sz }), 0x7d5535, 0.25);
        }
        b.add(wood, beam(V(x + sx, y + 0.28, z - 0.36), V(x + sx, y + 0.28, z + 0.36), 0.024, 0.024, { sides: 5 }), 0x6f4a2d);
      }
      // Frame rails
      for (const sz of [-0.36, 0.36]) b.add(wood, beam(V(x - 0.58, y + h, z + sz), V(x + 0.58, y + h, z + sz), 0.03, 0.03, { sides: 6 }), 0x8f633e);
      for (const sx of [-0.55, 0.55]) b.add(wood, beam(V(x + sx, y + h + 0.01, z - 0.37), V(x + sx, y + h + 0.01, z + 0.37), 0.028, 0.028, { sides: 6 }), 0x8f633e);
      // Woven reed drying slats
      for (let i = 0; i < 11; i++) {
        const rz = z - 0.31 + (i / 10) * 0.62;
        b.add(reed, at(plank(1.06, 0.018, 0.045, i + 2), x, y + h + 0.02, rz), i % 2 ? 0xd2b36e : 0xc2a15c, 0.2);
      }
      // Red cloth ribbon tied to one leg so it reads as a kitchen station
      b.add(reed, at(new THREE.CylinderGeometry(0.046, 0.046, 0.08, 8), x + 0.55, y + 0.48, z + 0.37), TEXTILE.red);
      OBSTACLES.push({ x, z, r: 0.72 });
      this.rackItems.position.set(x, y + h + 0.06, z);
      this.root.add(this.rackItems);
    }

    // 2. Summit Frost Stones (flat highland slate slabs ringed with pale pebbles).
    {
      const { x, y, z } = FROST_STONE;
      b.add(stone, at(softBox(1.18, 0.14, 0.88, 0.2, 3, 0.14, 19), x, y + 0.06, z, 0.18), 0x67727d, 0.18);
      b.add(stone, at(softBox(0.72, 0.12, 0.62, 0.22, 2, 0.14, 31), x + 0.42, y + 0.05, z - 0.28, -0.35), 0x76828d, 0.18);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + 0.2;
        b.add(stone, at(blob(0.11 + (i % 3) * 0.025, 1, 0.25, 1.5, i + 4), x + Math.cos(a) * 0.74, y + 0.04, z + Math.sin(a) * 0.56, i, 0, 0, [1.2, 0.55, 1]), 0x9aa4ac, 0.2);
      }
      OBSTACLES.push({ x, z, r: 0.66 });
      this.frostSheen = new THREE.Mesh(
        new THREE.CircleGeometry(0.56, 20).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xd9ecff, roughness: 0.22, metalness: 0.1, transparent: true, opacity: 0.35 }),
      );
      this.frostSheen.position.set(x, y + 0.135, z);
      this.frostSheen.visible = false;
      this.root.add(this.frostSheen);
      this.frostItems.position.set(x, y + 0.16, z);
      this.root.add(this.frostItems);
    }

    // 3. Apacheta Offering Plate (carved stone slab + ceramic bowl at the cairn's foot).
    {
      const { bowlX: x, y, bowlZ: z } = APACHETA;
      b.add(stone, at(softBox(0.76, 0.14, 0.64, 0.2, 2, 0.12, 11), x, y + 0.06, z, 0.08), 0x9d907b, 0.18);
      const bowl = lathe([[0.02, 0], [0.1, 0], [0.18, 0.06], [0.22, 0.11], [0.2, 0.12], [0.15, 0.07], [0.02, 0.04]], 18, 0.03, 5);
      b.add(clay, at(bowl, x, y + 0.13, z), 0xa84c2c, 0.18);
      OBSTACLES.push({ x, z, r: 0.42 });
      this.offerItems.position.set(x, y + 0.21, z);
      this.root.add(this.offerItems);
    }

    b.build(this.root);
  }

  private fillGroup(group: THREE.Group, tuberId: string | null, count: number, spread: number, fallbackColor?: number) {
    while (group.children.length) group.remove(group.children[0]!);
    if (!tuberId) return;
    const def = tuber(tuberId);
    if (def) {
      const geo = wholeGeo(def, 0.65);
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(geo, skinMat);
        m.castShadow = true;
        const a = (i / Math.max(1, count)) * TAU + 0.4;
        const q = count === 1 ? 0 : spread * (0.55 + (i % 2) * 0.45);
        const s = Math.min(1.05, 0.22 / Math.max(def.shape.len, 0.12));
        m.scale.setScalar(s);
        m.position.set(Math.cos(a) * q, 0.02, Math.sin(a) * q * 0.72);
        m.rotation.set(0.15, a + 0.9, 0.08);
        group.add(m);
      }
    } else {
      // Herb bundle or cooked offering bundle in the Apacheta bowl.
      const bundle = new THREE.Mesh(
        blob(0.11, 2, 0.18, 1.8, 7),
        new THREE.MeshStandardMaterial({ color: fallbackColor ?? 0x5c8b3f, roughness: 0.7 }),
      );
      bundle.scale.set(1.2, 0.7, 1.1);
      bundle.position.y = 0.02;
      group.add(bundle);
    }
  }

  sync(s: GameState) {
    const rKey = s.sunRack ? `${s.sunRack.ready ? 'oca-dulce' : s.sunRack.item}:${s.sunRack.ready}` : '';
    if (rKey !== this.rackKey) {
      this.rackKey = rKey;
      this.fillGroup(this.rackItems, s.sunRack ? (s.sunRack.ready ? 'oca-dulce' : s.sunRack.item) : null, 4, 0.28);
    }
    const fKey = s.frostStone ? `${s.frostStone.ready ? 'chuno' : s.frostStone.item}:${s.frostStone.ready}` : '';
    if (fKey !== this.frostKey) {
      this.frostKey = fKey;
      this.fillGroup(this.frostItems, s.frostStone ? (s.frostStone.ready ? 'chuno' : s.frostStone.item) : null, 3, 0.22);
      this.frostSheen.visible = !!s.frostStone;
    }
    const oKey = s.offering ? s.offering.item : '';
    if (oKey !== this.offerKey) {
      this.offerKey = oKey;
      this.fillGroup(this.offerItems, s.offering ? s.offering.item : null, 1, 0, s.offering?.item === 'dish' ? 0xe5a23c : 0x5e8f3c);
    }
  }

  update(dt: number, s: GameState, par: Particles) {
    if (s.sunRack?.ready && Math.random() < dt * 2.4) {
      par.emit({
        pos: this.emitPos.set(SUN_RACK.x, SUN_RACK.y + 0.85, SUN_RACK.z),
        spread: 0.35,
        size: 0.04,
        kind: 2,
        life: 1.5,
        alpha: 0.9,
        color: 0xffd25a,
        vel: this.emitVel.set(0, 0.25, 0),
      });
    }
    if (s.frostStone && Math.random() < dt * (s.frostStone.ready ? 3 : 1.2)) {
      par.emit({
        pos: this.emitPos.set(FROST_STONE.x, FROST_STONE.y + 0.24, FROST_STONE.z),
        spread: 0.32,
        size: 0.036,
        kind: 2,
        life: 1.6,
        alpha: s.frostStone.ready ? 0.95 : 0.45,
        color: 0xbfe2ff,
        vel: this.emitVel.set(0, 0.22, 0),
      });
    }
    if (s.offering && Math.random() < dt * 2.2) {
      par.emit({
        pos: this.emitPos.set(APACHETA.bowlX, APACHETA.y + 0.28, APACHETA.bowlZ),
        spread: 0.12,
        size: 0.055,
        grow: 0.14,
        life: 2.4,
        alpha: 0.26,
        color: 0xffdf9a,
        vel: this.emitVel.set(0, 0.34, 0),
      });
    }
  }
}
