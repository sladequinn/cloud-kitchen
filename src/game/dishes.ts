import * as THREE from 'three';
import { DISHES, dish, garnishById, herb, isTuber, nameOf, tuber, type Dish, type StepKind, type Tuber } from '../content';
import { clamp, easeOutBack, noise2, rng, TAU } from '../core/math';
import { at, beam, blob, lathe, merge, paint } from '../world/geo';
import { brothMat, surf } from '../world/materials';
import { cookedMat, faceMat, roundGeo, skinMat, tuberGeo } from '../world/tubers';
import type { GarnishId, SavedSpecial } from './state';

export interface Recipe {
  dish: Dish | null;
  id: string;
  name: string;
  blurb: string;
  steps: StepKind[];
  tags: string[];
  parts: string[];
  look: Dish['look'];
  special?: boolean;
  specialKey?: string;
}

export const specialKeyOf = (parts: string[]) => [...parts].sort().join('+');

function assign(wants: string[][], parts: string[]): boolean {
  if (wants.length !== parts.length) return false;
  const go = (i: number, left: string[]): boolean => {
    if (i === wants.length) return true;
    return left.some((p, k) => (wants[i]!.includes(p) || (wants[i]!.includes('*') && isTuber(p))) && go(i + 1, left.filter((_, q) => q !== k)));
  };
  return go(0, parts);
}

function flavorPrefix(tags: string[]): string {
  if (tags.includes('smoky')) return 'Smoky';
  if (tags.includes('sweet')) return 'Honeyed';
  if (tags.includes('peppery')) return 'Spiced';
  if (tags.includes('floral')) return 'Starlit';
  if (tags.includes('minty') || tags.includes('herbal')) return 'Fragrant';
  if (tags.includes('creamy')) return 'Velvet';
  if (tags.includes('earthy')) return 'Highland';
  return 'Cloud-Ridge';
}

/** Every combination makes something: a known dish if it fits, otherwise a Chef's Special of the cook's own. */
export function matchRecipe(parts: string[], savedSpecials: SavedSpecial[] = []): Recipe | null {
  if (!parts.length) return null;
  const known = DISHES.find((d) => assign(d.wants, parts)) ?? DISHES.find((d) => d.wants.length < parts.length && parts.some((_, k) => assign(d.wants, parts.filter((_, q) => q !== k)) && !isTuber(parts[k]!)));
  if (known) return { dish: known, id: known.id, name: known.name, blurb: known.blurb, steps: known.steps, tags: known.tags, parts, look: known.look, special: false };
  const sKey = specialKeyOf(parts);
  const saved = savedSpecials.find((sp) => sp.key === sKey);
  const baseTags = [...new Set(parts.flatMap((p) => tuber(p)?.tags ?? herb(p)?.tags ?? []))];
  const tags = [...new Set([...baseTags, 'warm', 'surprising'])];
  const prefix = flavorPrefix(baseTags);
  const roots = parts.filter(isTuber);
  const herbIds = parts.filter((p) => !isTuber(p));
  const herbNames = herbIds.map(nameOf);
  if (!roots.length) {
    return {
      dish: null,
      id: 'own-tea',
      name: saved?.name ?? `${prefix} ${herbNames.join(' & ')} Cup`,
      blurb: `Chef’s Special infusion: ${parts.map(nameOf).join(' and ')}, steeped fresh for the evening air.`,
      steps: ['pour'],
      tags: [...tags, 'tea', 'steaming'],
      parts,
      look: { style: 'cup', sauce: '#b9a650', garnish: '#7ba355' },
      special: true,
      specialKey: sKey,
    };
  }
  const a = tuber(roots[0]!)!;
  const names = roots.map(nameOf);
  const herbTail = herbNames.length ? ` with ${herbNames[0]}` : '';
  const autoName =
    roots.length === 1
      ? `${prefix} ${names[0]}${herbTail}`
      : roots.length === 2
        ? `${prefix} ${names[0]} & ${names[1]} Skillet`
        : `${prefix} Cloud-Ridge Medley`;
  const style = baseTags.includes('hearty') || baseTags.includes('earthy') ? 'stew' : 'medley';
  const hasGrindable = herbIds.some((h) => h === 'huacatay' || h === 'muna' || h === 'sal-rosada' || h === 'lucuma');
  const prep: StepKind[] = [];
  if (a.id !== 'olluco' && a.id !== 'choclo' && a.id !== 'oca-dulce' && a.id !== 'chuno') prep.push('peel');
  prep.push('chop');
  if (hasGrindable) prep.push('batan');
  prep.push(style === 'medley' ? 'skillet' : 'stir');
  prep.push('plate');
  return {
    dish: null,
    id: 'own',
    name: saved?.name ?? autoName,
    blurb: `Chef’s Special — your own blend of ${parts.map(nameOf).join(', ')}.`,
    steps: prep,
    tags,
    parts,
    look: { style, sauce: a.flesh2, garnish: '#6f9a5c' },
    special: true,
    specialKey: sKey,
  };
}

const glossy = (c: THREE.ColorRepresentation, rough = 0.28) => new THREE.MeshStandardMaterial({ color: new THREE.Color(c).multiplyScalar(0.74), roughness: rough });
const clayMat = surf({ kind: 'clay', color: 0xffffff, vertexColors: true, space: 'object', scale: 3, bump: 0.3, roughness: 0.5 });
const leafy = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });

/** Flesh-coloured chunk of a tuber, cut faces and all. */
export function slice(t: Tuber, u0: number, u1: number, detail = 0.6): THREE.Mesh {
  const m = new THREE.Mesh(tuberGeo(t, u0, u1, detail), [skinMat, faceMat(t)]);
  m.castShadow = m.receiveShadow = true;
  return m;
}
/** A cooked round, about 10 cm across at most, lying nearly flat. */
export function chip(t: Tuber, seed: number): THREE.Mesh {
  const k = Math.min(1, 0.105 / Math.max(t.shape.w, 0.09));
  const m = new THREE.Mesh(roundGeo(t, 0.32 + (seed % 4) * 0.1, 0.017 / k, seed % 3 === 1), cookedMat(t));
  m.castShadow = m.receiveShadow = true;
  m.scale.setScalar(k);
  m.rotation.set(0.05 - (seed % 2) * 0.12, seed * 1.9, 0.16 - (seed % 3) * 0.1);
  return m;
}
/** A soft rounded herb leaf, cupped along its rib. */
function leaf(len: number, w: number, curl = 0.35): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1, 6, 8);
  const p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5;
    const s = p.getX(i) * 2;
    const hw = Math.sin(Math.PI * clamp(t * 0.96 + 0.02) ** 0.8) ** 0.75 * w * 0.62;
    p.setXYZ(i, s * hw, Math.sin(t * 2.6) * curl * len * 0.3 + s * s * hw * 0.35 + Math.sin(t * 19) * Math.abs(s) * len * 0.018, t * len);
  }
  g.computeVertexNormals();
  return g;
}
const mound = (r: number, h: number, c: THREE.ColorRepresentation, wob = 0.12, seed = 1) => new THREE.Mesh(at(lathe([[0.001, h], [r * 0.5, h * 0.92], [r * 0.85, h * 0.55], [r, 0.004], [r * 0.9, 0]], 30, wob, seed), 0, 0, 0), brothMat(c, r, 'sauce'));

const mashMat = surf({ kind: 'tuber', color: 0xffffff, vertexColors: true, space: 'object', scale: 7, bump: 0.16, roughness: 0.5 });
/** A pressed round of mash: soft shoulders, sides that bulge and a surface the spoon has been over. */
function mash(r: number, h: number, c: THREE.ColorRepresentation, seed: number): THREE.Mesh {
  const g = lathe([[0.001, 0], [r * 0.86, 0], [r * 0.97, h * 0.16], [r * 1.01, h * 0.5], [r * 0.97, h * 0.82], [r * 0.86, h * 0.98], [r * 0.45, h * 1.02], [0.001, h * 1.02]], 56, 0.07, seed);
  const p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = noise2(x * 55 + seed * 7 + 40, z * 55 + y * 70 + 40, seed) - 0.5;
    p.setXYZ(i, x * (1 + k * 0.05), y + k * h * 0.14 * Number(y > h * 0.5), z * (1 + k * 0.05));
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(paint(g, new THREE.Color(c).multiplyScalar(0.8), 0.25, seed), mashMat);
  m.castShadow = m.receiveShadow = true;
  return m;
}

export interface Plated {
  root: THREE.Group;
  /** Portions, revealed one by one while plating. */
  stages: THREE.Object3D[];
  liquid?: THREE.Mesh;
}

export function applyGarnishMesh(root: THREE.Object3D, garnish: GarnishId, y = 0.095) {
  const def = garnishById(garnish);
  if (!def) return;
  const g = new THREE.Group();
  g.name = 'garnish-flourish';
  const r = rng(garnish.length * 31 + 7);
  if (garnish === 'salt') {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffd8d2, emissive: 0x522a28, emissiveIntensity: 0.16, roughness: 0.22, metalness: 0.15 });
    for (let i = 0; i < 14; i++) {
      const a = r() * TAU;
      const d = 0.015 + r() * 0.095;
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.0055 + r() * 0.003, 0), mat);
      m.position.set(Math.cos(a) * d, y + r() * 0.014, Math.sin(a) * d);
      m.rotation.set(r() * 3, r() * 3, r() * 3);
      g.add(m);
    }
  } else if (garnish === 'huacatay') {
    const oilMat = new THREE.MeshStandardMaterial({ color: 0x458632, roughness: 0.14, metalness: 0.12 });
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU + r() * 0.3;
      const d = 0.03 + r() * 0.08;
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.007 + r() * 0.004, 8, 6), oilMat);
      drop.scale.set(1.2, 0.36, 1.2);
      drop.position.set(Math.cos(a) * d, y + 0.004, Math.sin(a) * d);
      g.add(drop);
    }
    const sprigMat = new THREE.MeshStandardMaterial({ color: 0x5aa03c, roughness: 0.65, side: THREE.DoubleSide });
    for (let i = 0; i < 4; i++) {
      const lf = new THREE.Mesh(leaf(0.034, 0.018, 0.35), sprigMat);
      lf.position.set(Math.cos(i * 1.6) * 0.02, y + 0.016, Math.sin(i * 1.6) * 0.02);
      lf.rotation.set(-0.25, i * 1.57 + 0.4, 0);
      g.add(lf);
    }
  } else {
    const spiceMat = new THREE.MeshStandardMaterial({ color: 0xd96e26, roughness: 0.72 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf0ad3e, roughness: 0.65 });
    for (let i = 0; i < 16; i++) {
      const a = r() * TAU;
      const d = 0.012 + r() * 0.095;
      const speck = new THREE.Mesh(new THREE.DodecahedronGeometry(0.0045 + r() * 0.0028, 0), i % 3 === 0 ? goldMat : spiceMat);
      speck.scale.set(1.3, 0.45, 1.1);
      speck.position.set(Math.cos(a) * d, y + r() * 0.012, Math.sin(a) * d);
      g.add(speck);
    }
  }
  root.add(g);
}

export function dishModel(r: Recipe, garnish?: GarnishId): Plated {
  const root = new THREE.Group();
  const stages: THREE.Object3D[] = [];
  const roots = r.parts.map(tuber).filter((t): t is Tuber => !!t);
  const main = roots[0];
  const herbs = r.parts.map(herb).filter((x) => !!x);
  const st = r.look.style;
  const group = (...kids: THREE.Object3D[]) => {
    const g = new THREE.Group();
    g.add(...kids);
    root.add(g);
    stages.push(g);
    return g;
  };
  if (st === 'cup') {
    const cup = new THREE.Mesh(merge([paint(lathe([[0.02, 0], [0.055, 0], [0.06, 0.012], [0.045, 0.02], [0.085, 0.07], [0.088, 0.115], [0.08, 0.118], [0.077, 0.07], [0.02, 0.03]], 30, 0.02), 0x35706c, 0.2), paint(lathe([[0.02, -0.012], [0.11, -0.01], [0.13, 0.006], [0.125, 0.01], [0.05, 0.002]], 30), 0xe8d8b4), paint(at(new THREE.TorusGeometry(0.034, 0.009, 8, 16), 0.098, 0.062, 0), 0x35706c)]), clayMat);
    cup.castShadow = cup.receiveShadow = true;
    root.add(cup);
    const liquid = new THREE.Mesh(new THREE.CircleGeometry(0.075, 40).rotateX(-Math.PI / 2), brothMat(r.look.sauce, 0.075, 'clear'));
    liquid.position.y = 0.03;
    root.add(liquid);
    const g = new THREE.Group();
    if (r.id === 'chicha-morada') {
      // Cinnamon quill leaning against the rim + bright lime wheel floating on the ruby chicha.
      const stick = new THREE.Mesh(beam(new THREE.Vector3(-0.02, -0.01, 0), new THREE.Vector3(0.055, 0.055, 0.015), 0.008, 0.007, { sides: 6 }), glossy(0x7c4322, 0.72));
      const lime = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.004, 14), glossy(0xc9e05a, 0.35));
      lime.position.set(-0.022, 0.002, 0.015);
      g.add(stick, lime);
    } else {
      for (let i = 0; i < 5; i++) {
        const lf = new THREE.Mesh(paint(leaf(0.04, 0.022, 0.2), r.look.garnish, 0.2), leafy);
        lf.position.set(Math.cos(i * 2.4) * 0.03, 0.002, Math.sin(i * 2.4) * 0.03);
        lf.rotation.y = i * 1.9;
        g.add(lf);
      }
    }
    liquid.add(g);
    return { root, stages, liquid };
  }
  const deep = st === 'stew';
  const plate = new THREE.Mesh(
    merge([
      paint(deep ? lathe([[0.02, 0], [0.08, 0], [0.085, 0.012], [0.15, 0.05], [0.175, 0.095], [0.166, 0.098], [0.13, 0.055], [0.02, 0.03]], 34, 0.025, 2) : lathe([[0.02, 0], [0.09, 0], [0.095, 0.01], [0.17, 0.02], [0.2, 0.036], [0.194, 0.042], [0.15, 0.028], [0.02, 0.018]], 36, 0.02, 3), 0x8a4327, 0.25),
      paint(at(new THREE.TorusGeometry(deep ? 0.171 : 0.19, 0.0045, 6, 40), 0, deep ? 0.098 : 0.04, 0, 0, Math.PI / 2), 0xf2e3c2),
    ]),
    clayMat,
  );
  plate.castShadow = plate.receiveShadow = true;
  root.add(plate);
  const sprig = (n: number, y: number, rad: number, c = r.look.garnish) => {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < n; i++) parts.push(paint(at(leaf(0.042, 0.022, 0.5), Math.cos(i * 2.4) * rad * Math.sqrt(i / n), y, Math.sin(i * 2.4) * rad * Math.sqrt(i / n), i * 2.1, -0.35), i % 3 ? c : 0x4d7a34, 0.3));
    return new THREE.Mesh(merge(parts), leafy);
  };
  const rr = rng(r.id.length * 7 + r.parts.length);
  const put = (m: THREE.Object3D, x: number, y: number, z: number) => {
    m.position.set(x, y, z);
    return m;
  };
  if (st === 'sauced' && main) {
    group(...[0, 1, 2, 3, 4].map((i) => put(chip(main, i), -0.104 + i * 0.052, 0.05, -0.02 + Math.sin(i * 2) * 0.03)));
    if (roots[1]) group(...[0, 1, 2].map((i) => put(chip(roots[1]!, i + 2), -0.055 + i * 0.055, 0.046, 0.075)));
    const sauce = mound(0.086, 0.046, r.look.sauce, 0.5, 5);
    group(put(sauce, 0.0, 0.034, -0.012));
    const bits: THREE.Object3D[] = [];
    for (let i = 0; i < 4; i++) bits.push(put(new THREE.Mesh(blob(0.015, 2, 0.05), glossy(r.look.garnish, 0.35)), Math.cos(i * 1.6 + 0.4) * 0.04, 0.078, Math.sin(i * 1.6 + 0.4) * 0.036 - 0.012));
    const egg = new THREE.Mesh(new THREE.SphereGeometry(0.033, 18, 12, 0, TAU, 0, Math.PI / 2), glossy(0xfff7e6, 0.4));
    const yolk = new THREE.Mesh(new THREE.SphereGeometry(0.0165, 14, 10), glossy(0xf4a91e, 0.4));
    egg.rotation.x = Math.PI * 0.62;
    group(...bits, put(egg, 0.115, 0.055, 0.045), put(yolk, 0.115, 0.063, 0.054), put(sprig(9, 0, 0.035, '#5d8f3a'), -0.11, 0.045, 0.06));
  } else if (st === 'stew') {
    const soup = new THREE.Mesh(new THREE.CircleGeometry(0.152, 56).rotateX(-Math.PI / 2), brothMat(r.look.sauce, 0.152));
    soup.receiveShadow = true;
    group(put(soup, 0, 0.075, 0));
    group(...roots.flatMap((t, k) => [0, 1, 2, 3].map((i) => {
      const c = chip(t, i + k);
      c.scale.multiplyScalar(0.74);
      const a = i * 1.6 + k * 0.8;
      const q = 0.048 + k * 0.05;
      return put(c, Math.cos(a) * q, 0.077 + ((i + k) % 3) * 0.004, Math.sin(a) * q);
    })));
    const crumbs: THREE.Object3D[] = [];
    for (let i = 0; i < 10; i++) crumbs.push(put(new THREE.Mesh(blob(0.009 + rr() * 0.006, 3, 0.26, 2.2, i), glossy(i % 3 ? r.look.garnish : 0x7bab3f, 0.55)), Math.cos(i * 2.4) * 0.09 * Math.sqrt(i / 10), 0.083, Math.sin(i * 2.4) * 0.09 * Math.sqrt(i / 10)));
    group(...crumbs, put(sprig(7, 0, 0.03, '#5d8f3a'), 0.02, 0.092, 0));
  } else if (st === 'layers') {
    const second = roots[1] ? (roots[1].id === 'puma-maki' ? '#8a62b0' : roots[1].flesh) : '#e8c860';
    group(put(mash(0.09, 0.038, main?.flesh ?? r.look.sauce, 1), 0, 0.022, 0));
    group(put(mash(0.093, 0.02, r.look.garnish, 2), 0, 0.057, 0), put(mash(0.088, 0.036, second, 3), 0, 0.074, 0));
    const olive = [0, 1, 2].map((i) => put(new THREE.Mesh(blob(0.012, 2, 0.05), glossy(0x2f2230, 0.3)), Math.cos(i * 2.1) * 0.042, 0.122, Math.sin(i * 2.1) * 0.042));
    group(put(mound(0.07, 0.013, r.look.sauce, 0.4, 4), 0, 0.107, 0), ...olive, put(sprig(6, 0, 0.022, '#5d8f3a'), 0, 0.123, 0));
  } else if (st === 'roast') {
    const all = roots.length ? roots : [tuber('amarilla')!];
    all.forEach((t, k) => {
      const a = (k / all.length) * TAU + 0.6;
      const s = Math.min(1, 0.15 / t.shape.len);
      const w = slice(t, 0, 1, 0.7);
      w.scale.setScalar(s);
      w.rotation.set(0.2, a, 0.1);
      const hs = slice(t, 0, 0.5, 0.7);
      hs.scale.setScalar(s);
      hs.rotation.set(0, Math.PI / 2 + 0.3 - k * 0.5, 0.6);
      group(put(w, Math.cos(a) * 0.075, 0.08, Math.sin(a) * 0.06), put(hs, Math.cos(a + 1) * 0.08, 0.074, Math.sin(a + 1) * 0.07 + 0.03));
    });
    const salsa = lathe([[0.02, 0], [0.032, 0], [0.042, 0.03], [0.038, 0.03], [0.02, 0.016]], 18);
    group(put(new THREE.Mesh(paint(salsa, 0x2f7d7a), clayMat), 0, 0.03, -0.1), put(new THREE.Mesh(new THREE.CircleGeometry(0.036, 18).rotateX(-Math.PI / 2), glossy(0x7d9a3c)), 0, 0.055, -0.1), put(sprig(12, 0.03, 0.12), 0, 0.03, 0));
  } else if (st === 'rings') {
    const ring = (i: number) => {
      const g = new THREE.TorusGeometry(0.045, 0.019, 12, 26);
      const p = g.attributes.position!;
      for (let k = 0; k < p.count; k++) {
        const q = 1 + (noise2(p.getX(k) * 60 + i * 9, p.getY(k) * 60 + p.getZ(k) * 40, i) - 0.5) * 0.16;
        p.setXYZ(k, p.getX(k) * q, p.getY(k) * q, p.getZ(k) * q);
      }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, glossy(i % 2 ? 0xc4742a : 0xd58a38, 0.55));
      m.castShadow = true;
      m.rotation.set(Math.PI / 2 + (rr() - 0.5) * 0.5, (rr() - 0.5) * 0.4, 0);
      return m;
    };
    group(put(ring(0), -0.055, 0.045, 0.03), put(ring(1), 0.055, 0.045, 0.03), put(ring(2), 0, 0.045, -0.055));
    group(put(ring(3), 0.0, 0.078, 0.01));
    const syrup: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 5; i++) syrup.push(at(new THREE.TorusGeometry(0.03 + i * 0.016, 0.005, 6, 30, 4.6), Math.sin(i) * 0.012, 0.1 - i * 0.009, Math.cos(i) * 0.012, 0, Math.PI / 2, i));
    group(new THREE.Mesh(merge([...syrup, at(new THREE.CircleGeometry(0.13, 26), 0, 0.03, 0, 0, -Math.PI / 2)]), brothMat(r.look.sauce, 0.13, 'clear')));
  } else if (st === 'croquette') {
    // Papa rellena: crisp golden oblong croquettes with pink salsa criolla onions & lime.
    const crust = surf({ kind: 'tuber', color: 0xffffff, vertexColors: true, space: 'object', scale: 7, bump: 0.22, roughness: 0.56 });
    const makeBall = (seed: number, x: number, y: number, z: number, ry: number) => {
      const m = new THREE.Mesh(paint(blob(0.056, 3, 0.1, 2.2, seed), 0xc77328, 0.18, seed), crust);
      m.scale.set(1.48, 0.82, 0.96);
      m.rotation.y = ry;
      m.castShadow = m.receiveShadow = true;
      return put(m, x, y, z);
    };
    group(makeBall(1, -0.058, 0.06, 0.02, 0.35), makeBall(2, 0.062, 0.06, -0.025, -0.45));
    const onions: THREE.Object3D[] = [];
    for (let i = 0; i < 9; i++) {
      const c = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0042, 6, 12, Math.PI * 0.82), glossy(i % 2 ? r.look.garnish : 0xe49ab0, 0.4));
      c.rotation.set(Math.PI / 2 + (rr() - 0.5) * 0.5, rr() * 6, (rr() - 0.5) * 0.4);
      onions.push(put(c, (rr() - 0.5) * 0.09, 0.055 + i * 0.004, 0.075 + (rr() - 0.5) * 0.04));
    }
    group(...onions);
    const lime = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 8, 0, Math.PI, 0, Math.PI * 0.6), glossy(0x88b83a, 0.42));
    group(put(lime, 0.09, 0.048, 0.075), put(sprig(8, 0, 0.045, '#538636'), -0.02, 0.1, 0.01));
  } else if (st === 'corn') {
    // Choclo con queso: plump golden corn cob halves beside ivory slabs of fresh mountain queso fresco.
    const cob = main ?? tuber('choclo')!;
    const a = slice(cob, 0.05, 0.52, 0.85);
    const b = slice(cob, 0.52, 0.95, 0.85);
    a.scale.setScalar(0.95);
    b.scale.setScalar(0.95);
    a.rotation.set(0.06, 0.35, 0.04);
    b.rotation.set(-0.08, -0.45, 0.05);
    group(put(a, -0.03, 0.064, -0.042), put(b, -0.015, 0.064, 0.052));
    const cheeseMat = glossy(r.look.garnish, 0.52);
    const q1 = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.028, 0.064), cheeseMat);
    const q2 = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.026, 0.06), cheeseMat);
    q1.rotation.y = 0.22;
    q2.rotation.set(0.08, -0.18, 0.04);
    q1.castShadow = q2.castShadow = true;
    group(put(q1, 0.082, 0.045, -0.02), put(q2, 0.078, 0.071, 0.012));
    group(put(sprig(9, 0, 0.045, '#5b8f38'), 0.01, 0.098, 0.01));
  } else {
    const all = roots.length ? roots : [tuber('amarilla')!];
    const heap: THREE.Object3D[] = [];
    for (let i = 0; i < 16; i++) {
      const t = all[i % all.length]!;
      const q = Math.sqrt(i / 16) * 0.095;
      const c = chip(t, i);
      c.scale.multiplyScalar(0.72);
      c.rotation.set(rr() * 3, rr() * 6, rr() * 3);
      heap.push(put(c, Math.cos(i * 2.4) * q, 0.05 + (1 - q / 0.1) * 0.05, Math.sin(i * 2.4) * q));
    }
    group(...heap.slice(6));
    group(...heap.slice(0, 6));
    group(put(sprig(16, 0, 0.09), 0, 0.09, 0), put(mound(0.05, 0.026, 0xfaf3e2, 0.2, 7), 0.115, 0.03, 0.06));
  }
  if (herbs.length && st !== 'roast') root.children.at(-1)!.add(put(sprig(6, 0, 0.03, herbs[0]!.leaf), -0.05, 0.1, 0.02));
  if (garnish) applyGarnishMesh(root, garnish, st === 'layers' ? 0.125 : st === 'stew' ? 0.088 : 0.092);
  return { root, stages };
}

export function showStages(p: Plated, n: number, t: number) {
  p.stages.forEach((s, i) => {
    s.visible = i < n;
    if (i === n - 1) {
      const e = easeOutBack(clamp(t / 0.35));
      s.position.y = (1 - e) * 0.16;
      s.scale.setScalar(0.6 + 0.4 * e);
    }
  });
}
export const recipeFrom = (id: string, parts: string[], savedSpecials: SavedSpecial[] = []): Recipe => {
  const m = matchRecipe(parts, savedSpecials)!;
  const d = dish(id);
  return d && m.id !== id ? { ...m, dish: d, id: d.id, name: d.name, look: d.look } : m;
};

/** Long kitchen knife, blade along X, edge down. */
export function knifeModel(): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.24, 0.002);
  shape.quadraticCurveTo(0.22, 0.045, 0.16, 0.05);
  shape.lineTo(0, 0.052);
  const blade = new THREE.ExtrudeGeometry(shape, { depth: 0.003, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.001, bevelSegments: 1 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xaab2b8, metalness: 0.85, roughness: 0.28, emissive: 0x20262c });
  const b = new THREE.Mesh(blade, steel);
  const hnd = new THREE.Mesh(paint(beam(new THREE.Vector3(0.0, 0.032, 0.001), new THREE.Vector3(-0.13, 0.03, 0.001), 0.015, 0.018, { seed: 2 }), 0x6b3f22, 0.2), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }));
  b.castShadow = hnd.castShadow = true;
  g.add(b, hnd);
  return g;
}
export function spoonModel(): THREE.Mesh {
  return new THREE.Mesh(
    paint(merge([beam(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.44, 0), 0.012, 0.009, { seed: 3, bow: 0.02 }), at(blob(0.036, 2, 0.05), 0, -0.02, 0, 0, 0, 0, [1, 1.4, 0.45])]), 0xb98550, 0.25),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }),
  );
}
