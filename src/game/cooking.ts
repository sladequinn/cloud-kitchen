import * as THREE from 'three';
import { GARNISHES, garnishById, herb, tuber, type StepKind, type Tuber } from '../content';
import { angleDelta, clamp, damp, easeInOut, rng, TAU } from '../core/math';
import { lathe } from '../world/geo';
import { K, KITCHEN } from '../world/layout';
import { noiseTex, surf, type Broth } from '../world/materials';
import { freshMat, skinMat, tuberGeo } from '../world/tubers';
import { applyGarnishMesh, chip, dishModel, knifeModel, showStages, slice, spoonModel, type Plated, type Recipe } from './dishes';
import type { Activity, Env } from './env';
import type { GarnishId } from './state';

const P = (x: number, y: number, z: number) => new THREE.Vector3(KITCHEN.x + x, KITCHEN.y + y, KITCHEN.z + z);
const BOARD = P(K.boardX, K.counterY + 0.045, K.counterZ - 0.08);
const PLATE = P(0.36, K.counterY, K.counterZ - 0.1);
const POT = P(K.potX, K.counterY + 0.37, K.counterZ - 0.05);
const CUP = P(K.cupX, K.counterY + 0.012, K.counterZ - 0.1);
const TRAY = P(K.oven.x, K.deck + 0.78, K.oven.z + 0.42);
const STEP_SHORT: Record<StepKind, string> = {
  peel: 'Peel',
  chop: 'Chop',
  batan: 'Batán',
  skillet: 'Skillet',
  stir: 'Simmer',
  oven: 'Oven',
  plate: 'Plate',
  pour: 'Steep & Pour',
};
const TITLES: Record<StepKind, [string, string, string]> = {
  peel: ['Peel', 'Rub along the skin, or tap E', 'Rub along the skin'],
  chop: ['Chop', 'Click where you want each cut, or tap E', 'Tap where you want each cut'],
  batan: ['Grind on the batán', 'Rock the stone side to side, or hold E', 'Drag side to side to rock the stone'],
  skillet: ['Ember skillet', 'Flick up, click, or tap E to toss the pan', 'Swipe up or tap to toss the pan'],
  stir: ['Stir', 'Draw slow circles in the pot, or hold E', 'Draw slow circles in the pot'],
  oven: ['Into the oven', 'Push the tray in toward the fire, or tap E', 'Slide the tray up toward the fire'],
  plate: ['Plate it', 'Click to add each part, or tap E', 'Tap to add each part'],
  pour: ['Pour', 'Hold to pour, let go when it looks right', 'Hold to pour, let go when it looks right'],
};

/** Carved cedar-and-steel Y-peeler for tactile peeling feedback. */
function peelerModel(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x7b4c2a, roughness: 0.72 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xc9cfd8, roughness: 0.3, metalness: 0.82 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.0085, 0.115, 10), wood);
  handle.rotation.x = Math.PI / 2;
  handle.position.z = 0.075;
  handle.castShadow = true;
  const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0032, 0.048, 8), steel);
  armL.rotation.x = Math.PI / 2;
  armL.rotation.z = 0.32;
  armL.position.set(-0.014, 0, 0.012);
  const armR = armL.clone();
  armR.rotation.z = -0.32;
  armR.position.x = 0.014;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.0035, 0.012), steel);
  blade.position.set(0, 0, -0.012);
  blade.castShadow = true;
  g.add(handle, armL, armR, blade);
  return g;
}

/** Miniature terracotta pitcher for splashing oil, broth, or cane syrup. */
function pitcherModel(liquidHex: number): THREE.Group {
  const g = new THREE.Group();
  const clay = new THREE.MeshStandardMaterial({ color: 0xa6502c, roughness: 0.58 });
  const body = new THREE.Mesh(
    lathe(
      [
        [0.004, 0],
        [0.038, 0.005],
        [0.052, 0.044],
        [0.036, 0.09],
        [0.044, 0.112],
        [0.035, 0.114],
        [0.028, 0.088],
      ],
      18,
    ),
    clay,
  );
  body.castShadow = true;
  const spout = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.042, 8), clay);
  spout.rotation.z = Math.PI / 2 - 0.35;
  spout.position.set(-0.048, 0.105, 0);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0065, 8, 16, Math.PI * 1.15), clay);
  handle.position.set(0.046, 0.062, 0);
  handle.rotation.z = -Math.PI * 0.55;
  const liq = new THREE.Mesh(
    new THREE.CircleGeometry(0.032, 14).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: liquidHex, roughness: 0.18, metalness: 0.12 }),
  );
  liq.position.y = 0.096;
  g.add(body, spout, handle, liq);
  return g;
}

/** Cedar-and-bristle basting brush for glazing trays before baking. */
function brushModel(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x82512c, roughness: 0.72 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc89d4c, roughness: 0.35, metalness: 0.72 });
  const bristle = new THREE.MeshStandardMaterial({ color: 0xead8b4, roughness: 0.85 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.15, 10), wood);
  handle.position.y = 0.115;
  handle.castShadow = true;
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.011, 0.024, 10), brass);
  ferrule.scale.set(1.3, 1, 0.65);
  ferrule.position.y = 0.036;
  const tip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.044, 0.014), bristle);
  tip.position.y = 0.006;
  tip.castShadow = true;
  g.add(handle, ferrule, tip);
  return g;
}

/** Aromatic herb sprig bundle for mincing, skillet aromatics, or tea steeping. */
function herbBundleModel(leafHex: THREE.ColorRepresentation, accentHex?: THREE.ColorRepresentation): THREE.Group {
  const g = new THREE.Group();
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x456b2f, roughness: 0.78 });
  const leafMat = new THREE.MeshStandardMaterial({ color: leafHex, roughness: 0.62 });
  const accentMat = accentHex ? new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.5 }) : null;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0042, 0.16, 6), stemMat);
    stem.rotation.z = Math.PI / 2 + (i - 2.5) * 0.05;
    stem.position.set(0, 0.012 + Math.sin(a) * 0.008, Math.cos(a) * 0.016);
    stem.castShadow = true;
    g.add(stem);
    for (let j = 0; j < 3; j++) {
      const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.015, 0), leafMat);
      leaf.scale.set(1.4, 0.45, 0.85);
      leaf.position.set(-0.055 + j * 0.045 + (i % 2) * 0.012, 0.018 + (j % 2) * 0.012, Math.cos(a + j) * 0.022);
      leaf.rotation.set(j * 0.4, a, i * 0.3);
      leaf.castShadow = true;
      g.add(leaf);
    }
    if (accentMat && i % 2 === 0) {
      const bud = new THREE.Mesh(new THREE.SphereGeometry(0.009, 7, 6), accentMat);
      bud.position.set(0.068 + (i % 3) * 0.008, 0.022, Math.cos(a) * 0.02);
      g.add(bud);
    }
  }
  return g;
}

interface Step {
  kind: StepKind;
  update(dt: number): boolean;
  dispose(): void;
}

/** Hands-on cooking at the counter. Every step waits for the player and none can go wrong. */
export class Cooking implements Activity {
  private i = -1;
  private step: Step | null = null;
  private ray = new THREE.Raycaster();
  private hold = 0;
  private root = new THREE.Group();
  private potBits: THREE.Mesh[] = [];
  private potSpin = 0;
  private potColor = new THREE.Color(0xc98a2e);
  private potMix = 0;
  private plated: Plated;
  private chosenGarnish: GarnishId | undefined;
  private extraTags: string[] = [];
  /** Vapour catches the lamps over the counter, so it stays warm and visible after dark. */
  private steam = new THREE.Color();

  constructor(
    private env: Env,
    private recipe: Recipe,
    private mastered: boolean,
    private done: (garnish?: GarnishId, extraTags?: string[]) => void,
  ) {
    env.scene.add(this.root);
    env.cook.root.visible = false;
    this.plated = dishModel(recipe);
    this.plated.root.visible = false;
    this.root.add(this.plated.root);
    env.accent.color.set(0xffd9a4);
    this.next();
  }

  private get roots(): Tuber[] {
    const t = this.recipe.parts.map(tuber).filter((x): x is Tuber => !!x);
    return t.length ? t : [tuber('amarilla')!];
  }

  private get stepTrail(): { labels: string[]; index: number } {
    return { labels: this.recipe.steps.map((s) => STEP_SHORT[s]), index: Math.max(0, this.i) };
  }

  private aim(target: THREE.Vector3, back = 0.86, up = 0.72, tilt = 0.1, side = 0, fov = 38) {
    this.env.rig.to({ pos: target.clone().add(new THREE.Vector3(side, up, -back)), look: target.clone().add(new THREE.Vector3(0, 0.02, tilt)), fov }, 1.0);
  }

  private pointerRay() {
    const p = this.env.input.pointer;
    this.ray.setFromCamera(new THREE.Vector2((p.x / innerWidth) * 2 - 1, -(p.y / innerHeight) * 2 + 1), this.env.rig.camera);
    return this.ray;
  }
  private onPlane(y: number): THREE.Vector3 | null {
    return this.pointerRay().ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), new THREE.Vector3());
  }
  private get tap(): boolean {
    return this.env.input.use('KeyE', 'Space', 'Enter');
  }
  private get keyHeld(): boolean {
    const h = this.env.input.held;
    return h.has('KeyE') || h.has('Space');
  }
  private say(kind: StepKind, progress?: number, hint?: string, title?: string) {
    const [t, h, th] = TITLES[kind];
    const baseHint = hint ?? (this.env.ui.touch.enabled ? th : h);
    const fullHint = this.mastered && kind !== 'plate' ? `Seasoned hands · ${baseHint}` : baseHint;
    this.env.ui.tool({ title: title ?? t, hint: fullHint, progress, steps: this.stepTrail });
  }

  private next() {
    this.step?.dispose();
    this.i++;
    const kind = this.recipe.steps[this.i];
    this.hold = 0;
    if (!kind) {
      this.step = null;
      return;
    }
    this.step = {
      peel: () => this.peel(),
      chop: () => this.chop(),
      batan: () => this.batan(),
      skillet: () => this.skillet(),
      stir: () => this.stir(),
      oven: () => this.oven(),
      plate: () => this.plate(),
      pour: () => this.pour(),
    }[kind]();
  }

  // Peel: the skin is a mask painted away with a hand-held Y-peeler, popping earthy potato eyes as you pass.
  private peel(): Step {
    const env = this.env;
    const t = this.roots[0]!;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.fillStyle = '#000';
    g.fillRect(0, 0, 256, 128);
    const mask = new THREE.CanvasTexture(c);
    mask.wrapT = THREE.RepeatWrapping;
    const flesh = new THREE.Color(t.flesh);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uMask = { value: mask };
      s.uniforms.uFlesh = { value: flesh };
      s.uniforms.uNoise = { value: noiseTex };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM = uv;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vM; uniform sampler2D uMask, uNoise; uniform vec3 uFlesh; float pk;')
        .replace('#include <color_fragment>', `#include <color_fragment>\n float nn = texture2D(uNoise, vM * vec2(3.0, 2.0)).b; float mm = texture2D(uMask, vM).r; pk = smoothstep(0.35, 0.55, mm + (nn - 0.5) * 0.3);
          diffuseColor.rgb *= 0.8 + nn * 0.4; vec3 fl = uFlesh * (0.9 + nn * 0.18); fl *= 1.0 - smoothstep(0.30, 0.42, mm) * (1.0 - smoothstep(0.55, 0.8, mm)) * 0.12; diffuseColor.rgb = mix(diffuseColor.rgb, fl, pk);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.72, 0.36, pk);');
    };
    const mesh = new THREE.Mesh(tuberGeo(t, 0, 1, 1.4), mat);
    mesh.castShadow = mesh.receiveShadow = true;
    const scale = Math.min(1.35, 0.27 / t.shape.len);
    mesh.scale.setScalar(scale);
    const at = BOARD.clone().add(new THREE.Vector3(0, t.shape.h * 0.5 * scale + 0.03, 0));
    mesh.position.copy(at);
    this.root.add(mesh);

    // Embedded earthy potato eyes/nubs that pop cleanly off when shaved over
    const eyeCount = t.id === 'qachun-waqachi' ? 5 : 3;
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x4b3322, roughness: 0.9 });
    const eyes: { m: THREE.Mesh; u: number; v: number; popped: boolean }[] = [];
    for (let i = 0; i < eyeCount; i++) {
      const u = 0.2 + (i + 0.4) * (0.6 / eyeCount);
      const ang = (i / eyeCount) * TAU + 0.6;
      const v = (ang / TAU + 1) % 1;
      const lx = (u - 0.5) * t.shape.len * 0.88;
      const ry = t.shape.h * 0.48 * Math.sin(ang);
      const rz = t.shape.w * 0.48 * Math.cos(ang);
      const em = new THREE.Mesh(new THREE.DodecahedronGeometry(0.012, 0), eyeMat);
      em.position.set(lx, ry, rz);
      em.scale.set(1.15, 0.75, 1.15);
      mesh.add(em);
      eyes.push({ m: em, u, v, popped: false });
    }

    const peeler = peelerModel();
    const peelerPos = at.clone().add(new THREE.Vector3(0.06, 0.085, 0.06));
    peeler.position.copy(peelerPos);
    peeler.rotation.set(0.55, -0.25, 0.15);
    this.root.add(peeler);

    const others = this.roots.slice(1).map((o, k) => {
      const m = slice(o, 0, 1, 0.8);
      m.position.copy(BOARD).add(new THREE.Vector3(-0.25 + k * 0.5, 0.04, 0.22));
      m.rotation.y = 0.6 + k;
      this.root.add(m);
      return m;
    });
    this.aim(at, 0.6, 0.5, 0.12, 0.06, 36);
    const cells = new Uint8Array(24 * 12);
    let count = 0;
    let lastUv: THREE.Vector2 | null = null;
    let spin = 0;
    let spinTo = 0;
    let finish = 0;
    let key = 0;
    let eyesPopped = 0;
    const strips: { m: THREE.Mesh; v: THREE.Vector3; t: number }[] = [];
    const stripMat = new THREE.MeshStandardMaterial({ color: t.skin, roughness: 0.8, side: THREE.DoubleSide });
    const wp = new THREE.Vector3();

    const popEye = (eye: { m: THREE.Mesh; popped: boolean }) => {
      if (eye.popped) return;
      eye.popped = true;
      eye.m.visible = false;
      eyesPopped++;
      eye.m.getWorldPosition(wp);
      env.play('pluck', { gain: 0.65, rate: 1.15 + Math.random() * 0.15 });
      env.par.burst(5, () => ({
        pos: wp.clone(),
        spread: 0.02,
        size: 0.011,
        kind: 1,
        alpha: 0.92,
        life: 0.45,
        gravity: 3,
        color: t.skin,
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.45, 0.42, (Math.random() - 0.5) * 0.35),
      }));
    };

    const paintAt = (u: number, v: number, w = 13) => {
      g.fillStyle = 'rgba(255,255,255,0.85)';
      for (const o of [-1, 0, 1]) {
        g.beginPath();
        g.ellipse(u * 256, (1 - v + o) * 128, w * 1.5, w, 0, 0, TAU);
        g.fill();
      }
      mask.needsUpdate = true;
      for (let a = -2; a <= 2; a++) for (let b = -1; b <= 1; b++) {
        const cu = Math.floor(u * 24 + a * 0.8);
        const cv = (Math.floor(v * 12 + b * 0.9) + 12) % 12;
        if (cu < 0 || cu > 23) continue;
        const k = cv * 24 + cu;
        if (!cells[k]) {
          cells[k] = 1;
          count++;
        }
      }
      // Check if peeling stroke passes over any remaining potato eyes
      for (const eye of eyes) {
        if (eye.popped) continue;
        const du = Math.abs(eye.u - u);
        const dvRaw = Math.abs(eye.v - v);
        const dv = Math.min(dvRaw, 1 - dvRaw);
        if (du < 0.14 && dv < 0.18) popEye(eye);
      }
    };
    const strip = (p: THREE.Vector3) => {
      const sg = new THREE.PlaneGeometry(0.075, 0.02, 10, 1);
      const sp = sg.attributes.position!;
      for (let i = 0; i < sp.count; i++) {
        const a = (sp.getX(i) / 0.075 + 0.5) * 4.2;
        sp.setXYZ(i, Math.sin(a) * 0.016, Math.cos(a) * 0.016, sp.getY(i) + a * 0.003);
      }
      sg.computeVertexNormals();
      const m = new THREE.Mesh(sg, stripMat);
      m.position.copy(p);
      m.castShadow = true;
      this.root.add(m);
      strips.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.55, -0.15 - Math.random() * 0.25), t: 0 });
      env.play('peel');
    };
    const goal = this.mastered ? 0.56 : 0.8;
    let since = 0;
    const peelerTarget = peelerPos.clone();
    return {
      kind: 'peel',
      update: (dt) => {
        const inp = env.input;
        spin = damp(spin, spinTo, 7, dt);
        mesh.rotation.set(spin, 0.1, 0);
        mesh.position.y = at.y + Math.sin(env.time * 2) * 0.002;
        const n = count / cells.length;
        let pressing = false;

        if (finish) {
          finish += dt;
          spinTo += dt * 3.2;
          peelerTarget.copy(at).add(new THREE.Vector3(0.16, 0.14, 0.08));
          if (finish > 0.65) return true;
        } else {
          if (inp.pointer.down) {
            const hit = this.pointerRay().intersectObject(mesh, false)[0];
            if (hit?.uv) {
              pressing = true;
              peelerTarget.copy(hit.point).add(new THREE.Vector3(0.015, 0.025, 0.032));
              const uv = hit.uv;
              if (lastUv) {
                const dv = Math.abs(uv.y - lastUv.y) > 0.5 ? 0 : uv.y - lastUv.y;
                const len = Math.hypot(uv.x - lastUv.x, dv);
                const steps = Math.ceil(len / 0.03);
                const brush = (inp.pointer.touch ? 17 : 13) + (this.mastered ? 5 : 0);
                for (let i = 1; i <= steps; i++) paintAt(lastUv.x + ((uv.x - lastUv.x) * i) / steps, lastUv.y + (dv * i) / steps, brush);
                since += len;
                if (since > 0.16) {
                  since = 0;
                  strip(hit.point);
                }
              }
              lastUv = uv.clone();
            } else lastUv = null;
            spinTo += dt * (this.mastered ? 1.55 : 1.15);
          } else {
            lastUv = null;
            const hoverHit = this.pointerRay().intersectObject(mesh, false)[0];
            if (hoverHit) {
              peelerTarget.copy(hoverHit.point).add(new THREE.Vector3(0.02, 0.055, 0.04));
            } else {
              peelerTarget.copy(at).add(new THREE.Vector3(0.06, 0.085 + Math.sin(env.time * 2.4) * 0.006, 0.06));
            }
          }
          if (this.tap || key > 0) {
            pressing = true;
            const dur = this.mastered ? 0.22 : 0.32;
            key = key > 0 ? key - dt : dur;
            const v = ((Math.PI / 2 - spin) / TAU + 40.07) % 1;
            const u = 1 - clamp(key / dur);
            paintAt(0.04 + u * 0.92, v, this.mastered ? 22 : 17);
            const px = mesh.position.x + (u - 0.5) * t.shape.len * scale * 0.9;
            peelerTarget.set(px, at.y + t.shape.h * 0.52 * scale + 0.015, at.z + 0.022);
            if (Math.random() < dt * 9) strip(new THREE.Vector3(px, at.y + 0.05, at.z));
            if (key <= 0) spinTo += 0.68;
          }
          if (n > goal) {
            finish = 0.001;
            for (const eye of eyes) popEye(eye);
            g.fillStyle = '#fff';
            g.fillRect(0, 0, 256, 128);
            mask.needsUpdate = true;
            env.play('pluck');
          }
        }
        peeler.position.x = damp(peeler.position.x, peelerTarget.x, 18, dt);
        peeler.position.y = damp(peeler.position.y, peelerTarget.y, 18, dt);
        peeler.position.z = damp(peeler.position.z, peelerTarget.z, 18, dt);
        peeler.rotation.x = damp(peeler.rotation.x, pressing ? 0.24 : 0.55, 14, dt);
        peeler.rotation.z = damp(peeler.rotation.z, pressing ? 0.34 : 0.15, 14, dt);

        for (const s of strips) {
          s.t += dt;
          s.v.y -= 3.2 * dt;
          s.m.position.addScaledVector(s.v, dt);
          s.m.rotation.x += dt * 5;
          s.m.rotation.z += dt * 3;
          if (s.m.position.y < BOARD.y + 0.012) {
            s.m.position.y = BOARD.y + 0.012;
            s.v.multiplyScalar(0);
          }
        }
        const remainingEyes = eyeCount - eyesPopped;
        const peelHint =
          t.id === 'qachun-waqachi'
            ? `All knuckles & ${remainingEyes > 0 ? `${remainingEyes} eyes left` : 'clean flesh'}. Take your time`
            : remainingEyes > 0
              ? `Rub along the skin to shave off the peel & ${remainingEyes} earthy ${remainingEyes === 1 ? 'eye' : 'eyes'}`
              : undefined;
        this.say('peel', n / goal, peelHint, `Peel the ${t.name.toLowerCase()}`);
        return false;
      },
      dispose: () => {
        this.root.remove(mesh, peeler, ...others, ...strips.map((s) => s.m));
        mesh.geometry.dispose();
        mask.dispose();
      },
    };
  }

  // Chop: each cut splits the tuber along a crisp guide line, then sweeps slices aside to prep a 2nd tuber or fresh herbs.
  private chop(): Step {
    const env = this.env;
    const t0 = this.roots[0]!;
    const secondRoot = this.roots.length > 1 ? this.roots[1]! : null;
    const chopHerb = !secondRoot ? this.recipe.parts.map(herb).find((x): x is NonNullable<typeof x> => !!x) ?? null : null;
    const hasSecond = !!(secondRoot || chopHerb);

    const peeled = this.recipe.steps.includes('peel');
    const knife = knifeModel();
    knife.rotation.y = Math.PI / 2;
    this.root.add(knife);

    // Crisp woodblock cut-line guide on the cutting board beneath the blade
    const guide = new THREE.Mesh(
      new THREE.PlaneGeometry(0.008, 0.24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xf4e8ce, transparent: true, opacity: 0.55 }),
    );
    guide.position.set(BOARD.x, BOARD.y + 0.004, BOARD.z + 0.01);
    this.root.add(guide);

    type SlicePiece = { u0: number; u1: number; m: THREE.Mesh; x: number; tx: number; tilt: number };
    const makeTuberGroup = (t: Tuber, isPeeled: boolean) => {
      const scale = Math.min(1.3, 0.3 / t.shape.len);
      const holder = new THREE.Group();
      holder.position.copy(BOARD).add(new THREE.Vector3(0, t.shape.h * 0.44 * scale, 0));
      holder.scale.setScalar(scale);
      this.root.add(holder);
      const fleshSkin = new THREE.MeshStandardMaterial({ color: t.flesh, roughness: 0.45 });
      const pieces: SlicePiece[] = [];
      const addSlice = (u0: number, u1: number) => {
        const m = slice(t, u0, u1, 1.1);
        m.material = [isPeeled ? fleshSkin : skinMat, freshMat(t)];
        holder.add(m);
        return { u0, u1, m, x: 0, tx: 0, tilt: 0 };
      };
      pieces.push(addSlice(0, 1));
      return { t, scale, holder, pieces, addSlice };
    };

    let active = makeTuberGroup(t0, peeled);
    let sideGroup: THREE.Group | null = null;
    let herbGroup: THREE.Group | null = null;
    const mincedBits: THREE.Mesh[] = [];

    this.aim(BOARD.clone().setY(BOARD.y + 0.05), 0.56, 0.56, 0.1, 0.1, 36);
    const want1 = this.mastered ? 4 : 6;
    const want2 = hasSecond ? (this.mastered ? 2 : 3) : 0;
    const totalWant = want1 + want2;

    let phase: 'main' | 'sweep' | 'second' | 'herb' | 'done' = 'main';
    let sweepT = 0;
    let herbCuts = 0;
    let drop = 0;
    let cutU = 0.5;
    let hit = false;
    let x = 0;
    let end = 0;

    const layout = (pieces: SlicePiece[]) => {
      pieces.sort((a, b) => a.u0 - b.u0);
      const mid = (pieces.length - 1) / 2;
      pieces.forEach((p, i) => {
        p.tx = (i - mid) * 0.021;
      });
    };

    const runTuberCut = (dt: number, want: number, onFinish: () => void) => {
      const inp = env.input;
      const { t, scale, holder, pieces, addSlice } = active;
      const at = this.onPlane(BOARD.y + 0.05);
      const targetX = at ? clamp((at.x - BOARD.x) / scale, -t.shape.len * 0.47, t.shape.len * 0.47) : null;
      if (targetX !== null && drop <= 0) {
        x = inp.pointer.pressed ? targetX : damp(x, targetX, 18, dt);
      }
      const cuts = pieces.length - 1;
      if (drop <= 0 && cuts < want) {
        let go = false;
        if (inp.pointer.pressed) go = true;
        if (this.tap) {
          const big = [...pieces].sort((a, b) => b.u1 - b.u0 - (a.u1 - a.u0))[0]!;
          x = ((big.u0 + big.u1) / 2 - 0.5) * t.shape.len + big.x;
          go = true;
        }
        if (go) {
          drop = 0.25;
          hit = false;
          const p = pieces.reduce((a, b) =>
            Math.abs((b.u0 + b.u1) / 2 - 0.5 + b.x / t.shape.len - x / t.shape.len) <
            Math.abs((a.u0 + a.u1) / 2 - 0.5 + a.x / t.shape.len - x / t.shape.len)
              ? b
              : a,
          );
          const m = 0.035;
          cutU = clamp(0.5 + (x - p.x) / t.shape.len, p.u0 + m, p.u1 - m);
          if (p.u1 - p.u0 < m * 2.2) cutU = -1;
          x = cutU > 0 ? (cutU - 0.5) * t.shape.len + p.x : x;
        }
      }
      drop = Math.max(0, drop - dt);
      const fall = drop > 0 ? Math.sin(clamp((0.25 - drop) / 0.25) * Math.PI) ** 0.7 : 0;
      const hover = holder.position.y + t.shape.h * 0.5 * scale + 0.07;
      knife.position.set(BOARD.x + x * scale, hover + Math.sin(env.time * 2.2) * 0.004 + (BOARD.y + 0.003 - hover) * fall, BOARD.z + 0.12);
      knife.rotation.x = -fall * 0.14;
      knife.rotation.z = 0;
      guide.visible = true;
      guide.position.x = BOARD.x + x * scale;

      if (drop > 0 && drop < 0.13 && !hit) {
        hit = true;
        env.play('chop');
        const p = pieces.find((q) => cutU > q.u0 && cutU < q.u1);
        if (p && cutU > 0) {
          holder.remove(p.m);
          p.m.geometry.dispose();
          const a = addSlice(p.u0, cutU);
          const b = addSlice(cutU, p.u1);
          a.x = p.x;
          b.x = p.x;
          active.pieces = pieces.filter((q) => q !== p).concat(a, b);
          layout(active.pieces);
          env.par.burst(4, () => ({
            pos: knife.position.clone(),
            spread: 0.03,
            size: 0.01,
            kind: 1,
            alpha: 0.9,
            life: 0.4,
            gravity: 3,
            color: t.flesh2,
            vel: new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.35, (Math.random() - 0.5) * 0.4),
          }));
        }
      }
      active.pieces.forEach((p, i) => {
        p.x = damp(p.x, p.tx, 12, dt);
        const lean = active.pieces.length > 2 ? 0.16 + (i / active.pieces.length) * 0.12 : 0;
        p.tilt = damp(p.tilt, lean, 8, dt);
        p.m.position.x = p.x;
        p.m.rotation.z = -p.tilt * 0.6;
        p.m.rotation.y = p.tilt * 0.5;
      });
      if (active.pieces.length - 1 >= want && drop <= 0) onFinish();
    };

    return {
      kind: 'chop',
      update: (dt) => {
        const inp = env.input;
        if (phase === 'main') {
          runTuberCut(dt, want1, () => {
            if (hasSecond) {
              phase = 'sweep';
              sweepT = 0;
              sideGroup = active.holder;
              env.play('peel', { gain: 0.5, rate: 1.2 });
            } else {
              phase = 'done';
              end = 0.001;
            }
          });
          const done1 = Math.min(want1, active.pieces.length - 1);
          this.say('chop', done1 / totalWant, undefined, `Slice the ${t0.name.toLowerCase()}`);
        } else if (phase === 'sweep') {
          sweepT += dt;
          guide.visible = false;
          if (sideGroup) {
            sideGroup.position.x = damp(sideGroup.position.x, BOARD.x - 0.22, 9, dt);
            sideGroup.position.z = damp(sideGroup.position.z, BOARD.z + 0.12, 9, dt);
            sideGroup.scale.setScalar(damp(sideGroup.scale.x, active.scale * 0.68, 9, dt));
          }
          knife.position.y = damp(knife.position.y, BOARD.y + 0.18, 10, dt);
          if (sweepT > 0.45) {
            x = 0;
            if (secondRoot) {
              active = makeTuberGroup(secondRoot, false);
              phase = 'second';
            } else if (chopHerb) {
              herbGroup = herbBundleModel(chopHerb.leaf, chopHerb.flower);
              herbGroup.position.copy(BOARD).add(new THREE.Vector3(0.02, 0.014, 0));
              this.root.add(herbGroup);
              phase = 'herb';
            }
          }
          this.say('chop', want1 / totalWant, 'Sweeping slices aside…', secondRoot ? `Next: ${secondRoot.name.toLowerCase()}` : `Next: fresh ${chopHerb?.name.toLowerCase() ?? 'herbs'}`);
        } else if (phase === 'second' && secondRoot) {
          runTuberCut(dt, want2, () => {
            phase = 'done';
            end = 0.001;
          });
          const done2 = Math.min(want2, active.pieces.length - 1);
          this.say('chop', (want1 + done2) / totalWant, undefined, `Now slice the ${secondRoot.name.toLowerCase()}`);
        } else if (phase === 'herb' && chopHerb && herbGroup) {
          const at = this.onPlane(BOARD.y + 0.04);
          const targetX = at ? clamp(at.x - BOARD.x, -0.09, 0.09) : null;
          if (targetX !== null && drop <= 0) x = inp.pointer.pressed ? targetX : damp(x, targetX, 18, dt);
          if (drop <= 0 && herbCuts < want2 && (inp.pointer.pressed || this.tap)) {
            if (this.tap) x = ((herbCuts / Math.max(1, want2 - 1)) - 0.5) * 0.11;
            drop = 0.22;
            hit = false;
          }
          drop = Math.max(0, drop - dt);
          const fall = drop > 0 ? Math.sin(clamp((0.22 - drop) / 0.22) * Math.PI) ** 0.7 : 0;
          const hover = BOARD.y + 0.13;
          knife.position.set(BOARD.x + x, hover + Math.sin(env.time * 2.5) * 0.004 + (BOARD.y + 0.004 - hover) * fall, BOARD.z + 0.12);
          knife.rotation.x = -fall * 0.22;
          guide.visible = true;
          guide.position.x = BOARD.x + x;

          if (drop > 0 && drop < 0.11 && !hit) {
            hit = true;
            herbCuts++;
            env.play('chop', { rate: 1.15 + Math.random() * 0.12 });
            herbGroup.scale.set(1 - (herbCuts / want2) * 0.55, 1, 1);
            const bitMat = new THREE.MeshStandardMaterial({ color: chopHerb.leaf, roughness: 0.62 });
            for (let i = 0; i < 6; i++) {
              const bit = new THREE.Mesh(new THREE.DodecahedronGeometry(0.0085, 0), bitMat);
              bit.scale.set(1.4, 0.35, 1);
              bit.position.copy(BOARD).add(new THREE.Vector3(x + (Math.random() - 0.5) * 0.09, 0.009, (Math.random() - 0.5) * 0.07));
              bit.rotation.set(Math.random(), Math.random() * 3, Math.random());
              this.root.add(bit);
              mincedBits.push(bit);
            }
            env.par.burst(8, () => ({
              pos: new THREE.Vector3(BOARD.x + x, BOARD.y + 0.03, BOARD.z),
              spread: 0.04,
              size: 0.011,
              kind: 1,
              alpha: 0.95,
              life: 0.48,
              gravity: 2.8,
              color: chopHerb.leaf,
              vel: new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.4, (Math.random() - 0.5) * 0.4),
            }));
            if (herbCuts >= want2) herbGroup.visible = false;
          }
          if (herbCuts >= want2 && drop <= 0) {
            phase = 'done';
            end = 0.001;
            env.play('pluck');
          }
          this.say('chop', (want1 + herbCuts) / totalWant, env.ui.touch.enabled ? 'Tap to mince the fresh herbs' : 'Click or tap E to mince the fresh herbs', `Mince the fresh ${chopHerb.name.toLowerCase()}`);
        } else {
          guide.visible = false;
          end += dt;
          if (end > 0.72) return true;
        }
        return false;
      },
      dispose: () => {
        this.root.remove(active.holder, knife, guide, ...mincedBits);
        if (sideGroup && sideGroup !== active.holder) this.root.remove(sideGroup);
        if (herbGroup) this.root.remove(herbGroup);
        for (const p of active.pieces) p.m.geometry.dispose();
      },
    };
  }

  // Batán: 3-phase stone mortar — crush raw herbs & salt, pour a splash of golden oil & broth, then emulsify into glossy sauce.
  private batan(): Step {
    const env = this.env;
    const g = new THREE.Group();
    g.position.copy(BOARD);
    this.root.add(g);

    const basalt = surf({ kind: 'stone', color: 0x3b4254, scale: 0.7, bump: 1.5, roughness: 0.9 });
    const rockerMat = surf({ kind: 'stone', color: 0x2a3040, scale: 0.85, bump: 1.4, roughness: 0.86 });

    // Heavy hand-carved flat Andean batán grinding slab with slight recessed dish rim
    const slab = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.052, 22), basalt);
    slab.scale.set(1.22, 1, 0.88);
    slab.position.y = 0.026;
    slab.castShadow = slab.receiveShadow = true;
    g.add(slab);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.015, 7, 24), basalt);
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(1.18, 0.84, 1);
    rim.position.y = 0.052;
    g.add(rim);

    // Glossy expanding sauce paste blooming across the center of the batán
    const sauceCol = new THREE.Color(this.recipe.look.sauce);
    const sauceMat = new THREE.MeshStandardMaterial({ color: sauceCol, roughness: 0.56, metalness: 0.06 });
    const paste = new THREE.Mesh(new THREE.CircleGeometry(0.165, 28).rotateX(-Math.PI / 2), sauceMat);
    paste.position.y = 0.0535;
    paste.scale.setScalar(0.06);
    g.add(paste);

    // Raw ingredients scattered on the stone that crush and meld into the sauce
    const r = rng(this.recipe.id.length * 19 + 5);
    const herbItems = this.recipe.parts.map(herb).filter((x): x is NonNullable<typeof x> => !!x);
    const hasSalt = this.recipe.parts.includes('sal-rosada');
    const mainRoot = this.roots[0]!;
    const rawBits: { m: THREE.Mesh; x: number; z: number; h: number }[] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + r() * 0.4;
      const d = 0.02 + r() * 0.105;
      const isSaltBit = hasSalt && i % 4 === 0;
      const isHerbBit = herbItems.length > 0 && i % 2 === 0 && !isSaltBit;
      const col = isSaltBit ? 0xffd2cc : isHerbBit ? herbItems[i % herbItems.length]!.leaf : mainRoot.flesh;
      const geo = isSaltBit
        ? new THREE.OctahedronGeometry(0.013, 0)
        : isHerbBit
          ? new THREE.DodecahedronGeometry(0.015, 0)
          : new THREE.SphereGeometry(0.016, 8, 6);
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, roughness: isSaltBit ? 0.28 : 0.65 }));
      const bx = Math.cos(a) * d * 1.15;
      const bz = Math.sin(a) * d * 0.85;
      m.position.set(bx, 0.062, bz);
      m.scale.set(1.2, 0.65, 0.9);
      m.rotation.set(r() * 3, r() * 3, r() * 3);
      m.castShadow = true;
      g.add(m);
      rawBits.push({ m, x: bx, z: bz, h: 0.65 });
    }

    // Curved half-moon Andean chungo rocker stone resting on the slab
    const rockerPivot = new THREE.Group();
    rockerPivot.position.set(0, 0.055, 0);
    const halfMoonGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.056, 22, 1, false, 0, Math.PI);
    halfMoonGeo.rotateX(Math.PI / 2);
    halfMoonGeo.rotateZ(Math.PI);
    const chungo = new THREE.Mesh(halfMoonGeo, rockerMat);
    chungo.position.y = 0.112;
    chungo.castShadow = chungo.receiveShadow = true;
    rockerPivot.add(chungo);
    g.add(rockerPivot);

    // Miniature terracotta oil & broth pitcher that swings in at the midpoint to emulsify
    const pitcher = pitcherModel(0xd9a134);
    pitcher.position.set(0.36, 0.26, 0);
    pitcher.visible = false;
    g.add(pitcher);

    const oilStream = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0045, 0.006, 0.17, 8, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xe2ad3b, roughness: 0.12, transparent: true, opacity: 0.88 }),
    );
    oilStream.position.set(0.025, 0.135, 0);
    oilStream.visible = false;
    g.add(oilStream);

    this.aim(BOARD.clone().add(new THREE.Vector3(0, 0.08, 0)), 0.58, 0.54, 0.08, 0.05, 36);

    const need = this.mastered ? 3.8 : 6.4;
    let phase: 'crush' | 'oil' | 'pouring' | 'emulsify' = 'crush';
    let pourT = 0;
    let rock = 0;
    let rockTarget = 0;
    let work = 0;
    let autoPhase = 0;
    let lastDir = 0;
    let soundAt = 0;
    let end = 0;

    return {
      kind: 'batan',
      update: (dt) => {
        const inp = env.input;
        let delta = 0;
        const canRock = !end && (phase === 'crush' || phase === 'emulsify');

        if (canRock) {
          if (inp.pointer.down) {
            const at = this.onPlane(BOARD.y + 0.08);
            if (at) {
              const nextTarget = clamp((at.x - BOARD.x) * 3.8, -0.68, 0.68);
              delta = Math.abs(nextTarget - rockTarget);
              rockTarget = nextTarget;
            }
          }
          if (this.keyHeld || this.tap) {
            autoPhase += dt * (this.mastered ? 7.2 : 5.4);
            const nextTarget = Math.sin(autoPhase) * 0.62;
            delta = Math.max(delta, Math.abs(nextTarget - rockTarget));
            rockTarget = nextTarget;
          }
          if (delta > 0.002) {
            work += delta;
            if (phase === 'crush' && work >= need * 0.52) {
              work = need * 0.52;
              phase = 'oil';
              rockTarget = -0.62;
              pitcher.visible = true;
              env.play('pluck', { gain: 0.55, rate: 0.9 });
            } else {
              const dir = Math.sign(rockTarget - rock);
              if (dir !== 0 && dir !== lastDir && work - soundAt > 0.45) {
                lastDir = dir;
                soundAt = work;
                env.play('peel', { gain: 0.65, rate: (phase === 'emulsify' ? 0.85 : 0.7) + Math.random() * 0.14 });
                env.par.burst(4, () => ({
                  pos: BOARD.clone().add(new THREE.Vector3(rock * 0.14, 0.075, (Math.random() - 0.5) * 0.06)),
                  spread: 0.04,
                  size: 0.012,
                  kind: 1,
                  alpha: 0.9,
                  life: 0.45,
                  gravity: 2.6,
                  color: sauceCol.getHex(),
                  vel: new THREE.Vector3((Math.random() - 0.5) * 0.45, 0.34, (Math.random() - 0.5) * 0.35),
                }));
              }
            }
          }
        } else if (phase === 'oil') {
          pitcher.position.x = damp(pitcher.position.x, 0.12, 8, dt);
          pitcher.position.y = damp(pitcher.position.y, 0.21 + Math.sin(env.time * 3) * 0.005, 8, dt);
          pitcher.rotation.z = damp(pitcher.rotation.z, 0.15, 8, dt);
          if (inp.pointer.pressed || this.tap) {
            phase = 'pouring';
            pourT = 0;
            env.play('pour', { gain: 0.85 });
          }
        } else if (phase === 'pouring') {
          pourT += dt;
          const pourArc = Math.sin(clamp(pourT / 0.68) * Math.PI);
          pitcher.position.x = damp(pitcher.position.x, 0.095, 10, dt);
          pitcher.position.y = damp(pitcher.position.y, 0.195, 10, dt);
          pitcher.rotation.z = damp(pitcher.rotation.z, 0.82 * pourArc, 12, dt);
          oilStream.visible = pourT > 0.12 && pourT < 0.56;
          oilStream.scale.set(0.75 + pourArc * 0.4, 1, 0.75 + pourArc * 0.4);
          sauceMat.roughness = damp(sauceMat.roughness, 0.18, 6, dt);
          if (oilStream.visible && Math.random() < dt * 24) {
            env.par.emit({
              pos: BOARD.clone().add(new THREE.Vector3(0.02, 0.06, 0)),
              spread: 0.03,
              size: 0.011,
              kind: 2,
              alpha: 0.95,
              life: 0.42,
              gravity: 2.8,
              color: 0xe9b644,
              vel: new THREE.Vector3((Math.random() - 0.5) * 0.35, 0.28, (Math.random() - 0.5) * 0.35),
            });
          }
          if (pourT >= 0.7) {
            oilStream.visible = false;
            phase = 'emulsify';
            env.play('pluck', { gain: 0.5, rate: 1.05 });
          }
        }

        if (phase === 'emulsify' && pitcher.visible) {
          pitcher.position.x = damp(pitcher.position.x, 0.42, 7, dt);
          pitcher.position.y = damp(pitcher.position.y, 0.28, 7, dt);
          pitcher.rotation.z = damp(pitcher.rotation.z, 0, 8, dt);
          if (pitcher.position.x > 0.38) pitcher.visible = false;
        }

        rock = damp(rock, end ? 0 : rockTarget, 14, dt);
        // Roll the curved belly realistically across the slab as it rocks
        rockerPivot.position.x = rock * 0.105;
        rockerPivot.rotation.z = -rock * 0.75;

        const k = clamp(work / need);
        const s = 0.08 + easeInOut(k) * 0.92;
        paste.scale.set(s * 1.15, 1, s * 0.85);
        for (const bit of rawBits) {
          const flat = clamp(1 - k * 1.18);
          bit.m.scale.set(1.2 + k * 0.45, Math.max(0.08, bit.h * flat), 0.9 + k * 0.35);
          bit.m.position.y = 0.054 + flat * 0.009;
          bit.m.visible = k < 0.94;
        }

        if (k >= 1 && !end) {
          end = 0.001;
          env.play('pluck');
        }
        if (end) {
          end += dt;
          if (end > 0.65) return true;
        }
        const herbLabel = herbItems.length ? herbItems[0]!.name.toLowerCase() : 'sauce';
        if (phase === 'oil' || phase === 'pouring') {
          this.say(
            'batan',
            k,
            env.ui.touch.enabled ? 'Tap to pour a golden splash of oil & broth' : 'Click or tap E to pour a golden splash of oil & broth',
            'Splash of oil & broth',
          );
        } else if (phase === 'emulsify') {
          this.say(
            'batan',
            k,
            env.ui.touch.enabled ? 'Drag side to side to emulsify into velvety sauce' : 'Rock the stone side to side, or hold E, to emulsify',
            `Emulsify the ${herbLabel} sauce`,
          );
        } else {
          this.say('batan', k, undefined, herbItems.length ? `Crush ${herbLabel} on the batán` : 'Crush on the stone batán');
        }
        return false;
      },
      dispose: () => {
        this.root.remove(g);
      },
    };
  }

  // Ember skillet: 3-phase ritual — sear tuber slices over charcoal, shower fresh aromatics & ají, then finish with high tosses.
  private skillet(): Step {
    const env = this.env;
    const g = new THREE.Group();
    g.position.copy(BOARD);
    this.root.add(g);

    // Compact clay ember brazier resting beneath the iron pan
    const clay = surf({ kind: 'clay', color: 0x8e4225, scale: 1.2, bump: 1.2, roughness: 0.9 });
    const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.055, 18), clay);
    brazier.position.y = 0.028;
    brazier.castShadow = brazier.receiveShadow = true;
    g.add(brazier);

    const emberMat = new THREE.MeshStandardMaterial({ color: 0x3b1810, emissive: 0xff5a18, emissiveIntensity: 1.5, roughness: 0.9 });
    const embers = new THREE.Mesh(new THREE.CircleGeometry(0.155, 18).rotateX(-Math.PI / 2), emberMat);
    embers.position.y = 0.056;
    g.add(embers);

    // Hammered cast-iron skillet + cedar handle
    const panGroup = new THREE.Group();
    panGroup.position.set(0, 0.068, 0);
    const iron = new THREE.MeshStandardMaterial({ color: 0x202530, roughness: 0.44, metalness: 0.78 });
    const panGeo = lathe([[0.01, 0], [0.15, 0], [0.19, 0.048], [0.205, 0.058], [0.192, 0.062], [0.145, 0.012], [0.01, 0.012]], 26);
    const panMesh = new THREE.Mesh(panGeo, iron);
    panMesh.castShadow = panMesh.receiveShadow = true;
    panGroup.add(panMesh);

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.013, 0.24, 10), new THREE.MeshStandardMaterial({ color: 0x6f4324, roughness: 0.78 }));
    handle.rotation.z = Math.PI / 2 - 0.22;
    handle.position.set(0.29, 0.075, 0);
    handle.castShadow = true;
    panGroup.add(handle);
    g.add(panGroup);

    // Sizzling tuber rounds inside the skillet
    const r = rng(this.recipe.id.length * 13 + 3);
    const pieces: { m: THREE.Mesh; bx: number; bz: number; y: number; vy: number; vx: number; vz: number; spin: number; isAromatic?: boolean }[] = [];
    for (let i = 0; i < 14; i++) {
      const t = this.roots[i % this.roots.length]!;
      const m = chip(t, i + 3);
      m.scale.multiplyScalar(0.62);
      const a = (i / 14) * TAU + r() * 0.4;
      const d = 0.02 + Math.sqrt(r()) * 0.105;
      const bx = Math.cos(a) * d;
      const bz = Math.sin(a) * d;
      m.position.set(bx, 0.022, bz);
      panGroup.add(m);
      pieces.push({ m, bx, bz, y: 0.022, vy: 0, vx: 0, vz: 0, spin: 0 });
    }

    // Hovering fresh herb & ají bundle for the mid-sear aromatics shower
    const skilletHerb = this.recipe.parts.map(herb).find((x): x is NonNullable<typeof x> => !!x);
    const herbCol = skilletHerb?.leaf ?? 0x4f8a36;
    const aromaBundle = herbBundleModel(herbCol, 0xc8372d);
    aromaBundle.position.set(0, 0.32, 0);
    aromaBundle.visible = false;
    g.add(aromaBundle);

    this.aim(BOARD.clone().add(new THREE.Vector3(0.04, 0.1, 0)), 0.62, 0.56, 0.08, 0.08, 38);

    const searWant = this.mastered ? 2 : 3;
    const finishWant = this.mastered ? 1 : 2;
    const totalWant = searWant + finishWant;
    let phase: 'sear' | 'aromatics' | 'finish' = 'sear';
    let tosses = 0;
    let flip = 0;
    let dragUp = 0;
    let end = 0;
    env.play('sizzle', { gain: 0.7 });

    const dropAromatics = () => {
      phase = 'finish';
      aromaBundle.visible = false;
      env.play('sizzle', { gain: 1.0, rate: 1.1 });
      env.play('plant', { gain: 0.7 });
      const leafMat = new THREE.MeshStandardMaterial({ color: herbCol, roughness: 0.6 });
      const ajiMat = new THREE.MeshStandardMaterial({ color: 0xc8372d, roughness: 0.45 });
      for (let i = 0; i < 10; i++) {
        const isAji = i % 3 === 0;
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(isAji ? 0.0095 : 0.011, 0), isAji ? ajiMat : leafMat);
        m.scale.set(1.3, 0.42, 0.9);
        const a = (i / 10) * TAU + Math.random() * 0.4;
        const d = 0.02 + Math.random() * 0.095;
        const bx = Math.cos(a) * d;
        const bz = Math.sin(a) * d;
        const startY = 0.18 + Math.random() * 0.07;
        m.position.set(bx, startY, bz);
        panGroup.add(m);
        pieces.push({ m, bx, bz, y: startY, vy: -0.25, vx: (Math.random() - 0.5) * 0.08, vz: (Math.random() - 0.5) * 0.08, spin: 8, isAromatic: true });
      }
      env.par.burst(12, () => ({
        pos: BOARD.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.14, 0.16, (Math.random() - 0.5) * 0.14)),
        spread: 0.05,
        size: 0.012,
        kind: 1,
        alpha: 0.95,
        life: 0.65,
        gravity: 2.2,
        color: Math.random() < 0.35 ? 0xc8372d : herbCol,
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.38, (Math.random() - 0.5) * 0.4),
      }));
      env.par.burst(6, () => ({
        pos: BOARD.clone().add(new THREE.Vector3(0, 0.14, 0)),
        spread: 0.12,
        size: 0.11,
        grow: 0.2,
        life: 1.5,
        alpha: 0.22,
        color: this.steam,
        vel: new THREE.Vector3(0, 0.45, 0),
      }));
    };

    const doToss = () => {
      tosses++;
      flip = 0.42;
      env.play('sizzle', { gain: 0.85, rate: 0.92 + Math.random() * 0.18 });
      for (const p of pieces) {
        p.vy = 1.05 + Math.random() * 0.42;
        p.vx = (Math.random() - 0.5) * 0.16;
        p.vz = (Math.random() - 0.5) * 0.16;
        p.spin = (Math.random() > 0.5 ? 1 : -1) * (9 + Math.random() * 7);
      }
      env.par.burst(8, () => ({
        pos: BOARD.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.16, 0.12, (Math.random() - 0.5) * 0.16)),
        spread: 0.04,
        size: 0.013,
        kind: 2,
        alpha: 1,
        life: 0.75,
        color: Math.random() < 0.5 ? 0xff9830 : 0xffdd1a,
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.62 + Math.random() * 0.35, (Math.random() - 0.5) * 0.4),
      }));
      env.par.burst(4, () => ({
        pos: BOARD.clone().add(new THREE.Vector3(0, 0.15, 0)),
        spread: 0.11,
        size: 0.1,
        grow: 0.18,
        life: 1.4,
        alpha: 0.18,
        color: this.steam,
        vel: new THREE.Vector3(0, 0.38, 0),
      }));
    };

    return {
      kind: 'skillet',
      update: (dt) => {
        const inp = env.input;
        emberMat.emissiveIntensity = 1.35 + Math.sin(env.time * 7) * 0.25;

        if (phase === 'aromatics') {
          aromaBundle.visible = true;
          aromaBundle.position.y = damp(aromaBundle.position.y, 0.23 + Math.sin(env.time * 3.4) * 0.008, 9, dt);
          aromaBundle.rotation.y += dt * 0.9;
          if (inp.pointer.pressed || this.tap) {
            dropAromatics();
          }
        } else if (!end && flip <= 0.06) {
          if (inp.pointer.down) {
            dragUp += -inp.pointer.dy;
          } else {
            dragUp = 0;
          }
          if (dragUp > 26 || inp.pointer.pressed || this.tap) {
            dragUp = 0;
            doToss();
          }
        }

        if (flip > 0) flip = Math.max(0, flip - dt);
        const arc = flip > 0 ? Math.sin((flip / 0.42) * Math.PI) : 0;
        panGroup.position.y = 0.068 + arc * 0.055;
        panGroup.rotation.z = arc * 0.26;
        panGroup.rotation.x = -arc * 0.12;

        if (phase === 'sear' && tosses >= searWant && flip <= 0.04) {
          phase = 'aromatics';
          env.play('pluck', { gain: 0.55, rate: 0.95 });
        }

        const heatTint = clamp(tosses / totalWant);
        for (const p of pieces) {
          if (p.y > 0.022 || p.vy > 0) {
            p.vy -= 4.8 * dt;
            p.y += p.vy * dt;
            p.bx = clamp(p.bx + p.vx * dt, -0.115, 0.115);
            p.bz = clamp(p.bz + p.vz * dt, -0.115, 0.115);
            p.m.rotation.x += p.spin * dt;
            p.m.rotation.z += p.spin * 0.65 * dt;
            if (p.y <= 0.022) {
              p.y = 0.022;
              p.vy = 0;
              p.spin = 0;
            }
          } else {
            p.m.position.y = 0.022 + Math.sin(env.time * 22 + p.bx * 40) * 0.0014;
          }
          p.m.position.set(p.bx, p.y, p.bz);
          if (!p.isAromatic) {
            const mat = p.m.material as THREE.MeshStandardMaterial;
            if (mat?.color) {
              mat.emissive?.setHex(0x3a1804);
              mat.emissiveIntensity = heatTint * 0.22;
            }
          }
        }

        if (Math.random() < dt * (4 + heatTint * 6)) {
          env.par.emit({
            pos: BOARD.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.14, 0.13, (Math.random() - 0.5) * 0.14)),
            spread: 0.08,
            size: 0.09,
            grow: 0.18,
            life: 1.5,
            alpha: 0.15,
            color: this.steam,
            vel: new THREE.Vector3(0, 0.34, 0),
          });
        }

        if (phase === 'finish' && tosses >= totalWant && flip <= 0 && !end) {
          end = 0.001;
          env.play('pluck');
        }
        if (end) {
          end += dt;
          if (end > 0.65) return true;
        }
        if (phase === 'aromatics') {
          this.say(
            'skillet',
            searWant / (totalWant + 0.5),
            env.ui.touch.enabled ? 'Tap to shower fresh herbs & ají into the hot pan' : 'Click or tap E to shower fresh herbs & ají into the pan',
            `Toss in ${skilletHerb ? skilletHerb.name.toLowerCase() : 'fresh aromatics'} & ají`,
          );
        } else if (phase === 'finish') {
          this.say(
            'skillet',
            tosses / totalWant,
            undefined,
            `Finish tossing with aromatics (${Math.min(tosses, totalWant)}/${totalWant})`,
          );
        } else {
          this.say('skillet', tosses / (totalWant + 0.5), undefined, `Sear in the ember skillet (${Math.min(tosses, searWant)}/${searWant})`);
        }
        return false;
      },
      dispose: () => {
        this.root.remove(g);
      },
    };
  }

  // Stir: simmer bubbles, circular stirring, and a mid-simmer Taste & Season choice (for soups, stews, & mashes).
  private stir(): Step {
    const env = this.env;
    const spoon = spoonModel();
    this.root.add(spoon);
    const r = rng(7);
    for (let i = 0; i < 15; i++) {
      const t = this.roots[i % this.roots.length]!;
      const m = chip(t, i);
      m.scale.multiplyScalar(0.62);
      const q = 0.03 + 0.135 * Math.sqrt((i + 0.5) / 15);
      m.userData = { a: i * 2.4 + r() * 0.3, q, d: -r() * 0.5, sp: 1.25 - q * 3 + r() * 0.12, r: r() * 6 };
      this.root.add(m);
      this.potBits.push(m);
    }

    // Animated glossy simmer bubbles rising and popping across the broth surface
    const bubbleMat = new THREE.MeshStandardMaterial({ color: this.potColor.clone().offsetHSL(0, 0, 0.16), roughness: 0.18, transparent: true, opacity: 0.72 });
    const bubbles: { m: THREE.Mesh; phase: number; speed: number; rad: number; ang: number }[] = [];
    for (let i = 0; i < 9; i++) {
      const bm = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), bubbleMat);
      bm.scale.set(1, 0.45, 1);
      this.root.add(bm);
      bubbles.push({ m: bm, phase: r(), speed: 0.55 + r() * 0.5, rad: 0.025 + r() * 0.12, ang: r() * TAU });
    }

    this.aim(POT, 0.52, 0.62, 0.02, -0.1, 38);
    let ang = 0;
    let turn = 0;
    let last: number | null = null;
    let end = 0;
    let t0 = 0;
    const from = this.potColor.clone();
    const to = new THREE.Color(this.recipe.look.sauce);
    const total = TAU * (this.mastered ? 3 : 5);
    const canTaste = this.recipe.look.style !== 'rings';
    let tasted = !canTaste;
    let tasting = false;
    let spoonLift = 0;
    env.play('sizzle');
    let stirredAt = -9;
    let soundAt = 0;

    const applySeason = (kind: 'aji' | 'lime' | 'pure') => {
      if (!tasting) return;
      tasting = false;
      tasted = true;
      if (kind === 'aji') {
        this.extraTags.push('warm', 'bold');
        to.lerp(new THREE.Color(0xc84528), 0.16);
        env.play('sizzle', { gain: 0.8, rate: 1.1 });
        env.par.burst(14, () => ({
          pos: POT.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.14, 0.12, (Math.random() - 0.5) * 0.14)),
          spread: 0.04,
          size: 0.011,
          kind: 2,
          alpha: 0.96,
          life: 0.65,
          gravity: 2.1,
          color: 0xc8372d,
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.18, -0.05, (Math.random() - 0.5) * 0.18),
        }));
      } else if (kind === 'lime') {
        this.extraTags.push('bright', 'fresh');
        to.offsetHSL(0.02, 0.06, 0.04);
        env.play('pour', { gain: 0.75 });
        env.par.burst(14, () => ({
          pos: POT.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.12, 0.12, (Math.random() - 0.5) * 0.12)),
          spread: 0.04,
          size: 0.011,
          kind: 2,
          alpha: 0.95,
          life: 0.65,
          gravity: 2.4,
          color: 0xb6d448,
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.22, -0.08, (Math.random() - 0.5) * 0.22),
        }));
      } else {
        this.extraTags.push('homely');
        env.play('pluck', { gain: 0.7 });
        env.par.burst(8, () => ({
          pos: POT.clone().add(new THREE.Vector3(0, 0.06, 0)),
          spread: 0.1,
          size: 0.1,
          grow: 0.18,
          life: 1.5,
          alpha: 0.24,
          color: this.steam,
          vel: new THREE.Vector3(0, 0.36, 0),
        }));
      }
    };

    return {
      kind: 'stir',
      update: (dt) => {
        t0 += dt;
        const inp = env.input;
        let da = 0;

        if (tasting) {
          if (inp.use('Digit1')) applySeason('aji');
          else if (inp.use('Digit2')) applySeason('lime');
          else if (inp.use('Digit3') || this.tap) applySeason('pure');
        } else if (!end) {
          if (inp.pointer.down) {
            const at = this.onPlane(POT.y);
            if (at) {
              const a = Math.atan2(at.z - POT.z, at.x - POT.x);
              if (last !== null) da = clamp(angleDelta(last, a), -0.35, 0.35);
              last = a;
            }
          } else last = null;
          if (this.keyHeld) da = dt * 5;
          ang += da;
          turn += Math.abs(da);
          this.potSpin = damp(this.potSpin, (da / Math.max(dt, 0.001)) * 0.55, 3, dt);
          if (turn - soundAt > 1.6 && env.time - stirredAt > 0.95) {
            soundAt = turn;
            stirredAt = env.time;
            env.play('stir');
          }
          if (!tasted && turn / total >= 0.54) {
            turn = total * 0.54;
            tasting = true;
            last = null;
            env.play('pluck', { gain: 0.55, rate: 0.92 });
            env.par.burst(5, () => ({
              pos: POT.clone().add(new THREE.Vector3(0, 0.05, 0)),
              spread: 0.08,
              size: 0.1,
              grow: 0.18,
              life: 1.6,
              alpha: 0.22,
              color: this.steam,
              vel: new THREE.Vector3(0, 0.32, 0),
            }));
          }
        }

        const k = clamp(turn / total);
        this.potMix = k;
        this.potColor.lerpColors(from, to, easeInOut(k));
        bubbleMat.color.copy(this.potColor).offsetHSL(0, 0.02, 0.15);

        // Animate simmering bubbles across the broth surface
        for (const b of bubbles) {
          b.phase += dt * b.speed * (0.55 + k * 0.85);
          if (b.phase > 1) {
            b.phase -= 1;
            b.ang = Math.random() * TAU;
            b.rad = 0.02 + Math.random() * 0.125;
          }
          const swell = Math.sin(b.phase * Math.PI);
          b.m.visible = this.recipe.look.style !== 'rings' && swell > 0.08;
          const sc = (0.35 + k * 0.65) * swell;
          b.m.scale.set(sc, sc * 0.45, sc);
          b.m.position.set(POT.x + Math.cos(b.ang) * b.rad, POT.y + 0.002 + swell * 0.004, POT.z + Math.sin(b.ang) * b.rad);
        }

        spoonLift = damp(spoonLift, tasting ? 0.11 : 0, 8, dt);
        const q = tasting ? 0.05 : 0.115;
        spoon.position.set(POT.x + Math.cos(ang) * q, POT.y - 0.03 + spoonLift, POT.z + Math.sin(ang) * q);
        spoon.rotation.set(Math.sin(ang) * 0.24 - 0.1 - spoonLift * 2.4, -ang, -Math.cos(ang) * 0.24);
        if (Math.random() < dt * (3 + k * 5)) {
          env.par.emit({ pos: POT.clone(), spread: 0.15, size: 0.12, grow: 0.2, life: 2.2, alpha: 0.13 + k * 0.04, color: this.steam, vel: new THREE.Vector3(0, 0.34, 0.03) });
        }
        if (k >= 1 && !end) {
          end = 0.001;
          env.play('pluck');
        }
        if (end) {
          end += dt;
          if (end > 0.6) return true;
        }
        if (tasting) {
          env.ui.tool({
            title: 'Taste & Season',
            hint: 'Sample the simmering pot and adjust its balance before finishing',
            progress: k,
            steps: this.stepTrail,
            choices: [
              { label: 'Pinch of Ají', sub: '+warm, bold', key: '1', color: '#c8372d', act: () => applySeason('aji') },
              { label: 'Mountain Lime', sub: '+bright, fresh', key: '2', color: '#8ba836', act: () => applySeason('lime') },
              { label: 'Keep It Pure', sub: '+homely', key: '3', color: '#d8b878', act: () => applySeason('pure') },
            ],
          });
        } else {
          const layers = this.recipe.look.style === 'layers';
          this.say('stir', k, undefined, t0 < 0.1 ? undefined : layers ? 'Mash and fold' : this.recipe.look.style === 'rings' ? 'Work the dough' : 'Stir the pot');
        }
        return false;
      },
      dispose: () => {
        this.root.remove(spoon, ...bubbles.map((b) => b.m));
        for (const b of this.potBits) this.root.remove(b);
        this.potBits = [];
      },
    };
  }

  // Oven: brush glaze before baking, slide the tray into the fire, then finish with huatia clod-cracking, syrup drizzling, or husk peeling.
  private oven(): Step {
    const env = this.env;
    const tray = new THREE.Group();
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.18, 0.035, 26), new THREE.MeshStandardMaterial({ color: 0x4b3428, roughness: 0.8 }));
    pan.castShadow = true;
    tray.add(pan);
    const items: THREE.Object3D[] = [];
    const clods: THREE.Mesh[] = [];
    const huskPairs: { left: THREE.Mesh; right: THREE.Mesh; open: number; peeled: boolean }[] = [];
    const syrupRings: THREE.Mesh[] = [];
    const st = this.recipe.look.style;

    if (st === 'roast') {
      this.roots.concat(this.roots).slice(0, 5).forEach((t, i) => {
        const m = slice(t, 0, 1, 0.8);
        m.scale.setScalar(Math.min(1, 0.16 / t.shape.len));
        m.position.set(Math.cos(i * 1.3) * 0.09, 0.055, Math.sin(i * 1.3) * 0.09);
        m.rotation.y = i * 1.1;
        items.push(m);
      });
      const clodMat = new THREE.MeshStandardMaterial({ color: 0x7a563b, roughness: 0.92 });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + 0.4;
        const c = new THREE.Mesh(new THREE.DodecahedronGeometry(0.068, 1), clodMat);
        c.scale.set(1.2, 0.72, 1.05);
        c.position.set(Math.cos(a) * 0.065, 0.1, Math.sin(a) * 0.065);
        c.rotation.set(i, i * 1.7, 0.4);
        c.castShadow = true;
        clods.push(c);
        tray.add(c);
      }
    } else if (st === 'croquette') {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + 0.5;
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 12), new THREE.MeshStandardMaterial({ color: 0xe8b468, roughness: 0.58 }));
        m.scale.set(1.4, 0.78, 0.92);
        m.position.set(Math.cos(a) * 0.08, 0.044, Math.sin(a) * 0.08);
        m.rotation.y = a + 0.8;
        m.castShadow = true;
        items.push(m);
      }
    } else if (st === 'corn') {
      const cob = this.roots[0]!;
      const huskMat = new THREE.MeshStandardMaterial({ color: 0x5c8438, roughness: 0.72, side: THREE.DoubleSide });
      for (let i = 0; i < 2; i++) {
        const cz = (i - 0.5) * 0.11;
        const m = slice(cob, 0.05, 0.95, 0.8);
        m.scale.setScalar(0.86);
        m.position.set(0, 0.052, cz);
        m.rotation.y = (i - 0.5) * 0.25;
        items.push(m);

        // Steaming green corn husks draped over each cob to peel back after baking
        const hGeo = new THREE.CylinderGeometry(0.046, 0.042, 0.2, 10, 1, true, -0.7, 1.4);
        hGeo.rotateZ(Math.PI / 2);
        const left = new THREE.Mesh(hGeo, huskMat);
        left.position.set(0, 0.058, cz - 0.008);
        left.rotation.x = 0.25;
        const right = new THREE.Mesh(hGeo, huskMat);
        right.position.set(0, 0.058, cz + 0.008);
        right.rotation.x = Math.PI - 0.25;
        tray.add(left, right);
        huskPairs.push({ left, right, open: 0, peeled: false });
      }
    } else {
      const syrupMat = new THREE.MeshStandardMaterial({ color: 0x7b2d0a, roughness: 0.12, metalness: 0.14 });
      for (let i = 0; i < 4; i++) {
        const rx = Math.cos(i * 1.57) * 0.085;
        const rz = Math.sin(i * 1.57) * 0.085;
        const m = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.019, 10, 22), new THREE.MeshStandardMaterial({ color: 0xf0b264, roughness: 0.6 }));
        m.rotation.x = Math.PI / 2;
        m.position.set(rx, 0.038, rz);
        m.castShadow = true;
        items.push(m);

        // Glossy chancaca cane syrup ribbon that swells over each ring during the drizzle finale
        const sr = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.0075, 8, 22), syrupMat);
        sr.rotation.x = Math.PI / 2;
        sr.position.set(rx, 0.055, rz);
        sr.scale.setScalar(0.01);
        sr.visible = false;
        tray.add(sr);
        syrupRings.push(sr);
      }
    }
    tray.add(...items);
    this.root.add(tray);

    const out = TRAY.clone().add(new THREE.Vector3(0.0, 0.05, 0.86));
    const inn = TRAY.clone();
    tray.position.copy(out);

    // Pre-bake basting brush
    const brush = brushModel();
    brush.position.copy(out).add(new THREE.Vector3(-0.12, 0.16, 0.02));
    brush.rotation.set(0.28, 0, -0.32);
    this.root.add(brush);

    // Post-bake chancaca syrup pitcher (used for rings / picarones)
    const syrupPitcher = pitcherModel(0x7c2d0c);
    syrupPitcher.position.copy(out).add(new THREE.Vector3(0.26, 0.28, 0));
    syrupPitcher.visible = false;
    this.root.add(syrupPitcher);
    const syrupStream = new THREE.Mesh(
      new THREE.CylinderGeometry(0.004, 0.0055, 0.19, 8, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x8a340e, roughness: 0.1, transparent: true, opacity: 0.9 }),
    );
    syrupStream.visible = false;
    this.root.add(syrupStream);

    let k = 0;
    let to = 0;
    let bake = 0;
    let cracked = 0;
    let glazes = 0;
    const glazeNeed = this.mastered ? 1 : 2;
    let brushSweep = 0;
    let syrupLevel = 0;
    let syrupSnd = 0;
    let peeledHusks = 0;
    let huskDoneT = 0;
    let state: 'glaze' | 'in' | 'bake' | 'out' | 'crack' | 'syrup' | 'husk' = 'glaze';

    env.rig.to({ pos: P(K.oven.x + 0.62, 1.62, K.oven.z + 2.25), look: P(K.oven.x + 0.02, 0.98, K.oven.z + 0.6), fov: 38 }, 1.1);
    const heat0 = env.kitchen.heat;

    return {
      kind: 'oven',
      update: (dt) => {
        const inp = env.input;
        const drag = inp.pointer.down ? -inp.pointer.dy / (innerHeight * 0.26) : 0;
        env.kitchen.heat = Math.max(env.kitchen.heat, damp(env.kitchen.heat, 1, 2, dt), heat0);

        if (state === 'glaze') {
          to = 0;
          if (brushSweep <= 0 && glazes < glazeNeed && (inp.pointer.pressed || this.tap || (inp.pointer.down && Math.hypot(inp.pointer.dx, inp.pointer.dy) > 10))) {
            glazes++;
            brushSweep = 0.42;
            env.play('peel', { gain: 0.55, rate: 1.15 });
            env.par.burst(8, () => ({
              pos: out.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.16, 0.08, (Math.random() - 0.5) * 0.14)),
              spread: 0.03,
              size: 0.01,
              kind: 2,
              alpha: 0.9,
              life: 0.45,
              gravity: 2.5,
              color: 0xe6b54a,
              vel: new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.25, (Math.random() - 0.5) * 0.3),
            }));
          }
          if (brushSweep > 0) {
            brushSweep = Math.max(0, brushSweep - dt);
            const u = 1 - brushSweep / 0.42;
            const dir = glazes % 2 === 1 ? 1 : -1;
            const sweepX = dir * (-0.14 + u * 0.28);
            brush.position.set(out.x + sweepX, out.y + 0.095 + Math.abs(Math.cos(u * Math.PI)) * 0.04, out.z - dir * 0.03);
            brush.rotation.z = -dir * 0.42 + Math.sin(u * Math.PI) * 0.14;
          } else {
            brush.position.x = damp(brush.position.x, out.x - 0.12, 8, dt);
            brush.position.y = damp(brush.position.y, out.y + 0.15 + Math.sin(env.time * 3) * 0.005, 8, dt);
            brush.position.z = damp(brush.position.z, out.z + 0.02, 8, dt);
            brush.rotation.z = damp(brush.rotation.z, -0.32, 8, dt);
          }
          const gloss = clamp(glazes / glazeNeed);
          for (const m of items) {
            const mats = (m as THREE.Mesh).material;
            if (!Array.isArray(mats) && 'roughness' in mats) {
              (mats as THREE.MeshStandardMaterial).roughness = damp((mats as THREE.MeshStandardMaterial).roughness, 0.28, 5, dt * gloss);
            }
          }
          if (glazes >= glazeNeed && brushSweep <= 0) {
            brush.visible = false;
            state = 'in';
            env.play('pluck', { gain: 0.5, rate: 1.05 });
          }
          const glazeTitle = st === 'rings' ? 'Brush the dough rings with oil' : st === 'roast' ? 'Brush the huatia with herb oil' : 'Brush with golden herb oil';
          this.say(
            'oven',
            glazes / glazeNeed * 0.25,
            env.ui.touch.enabled ? 'Tap or swipe across the tray to brush before baking' : 'Click or tap E to brush the tray before baking',
            glazeTitle,
          );
        } else if (state === 'in') {
          to = clamp(to + drag);
          if (this.tap || inp.pointer.pressed) to = 1;
          if (k > 0.94) {
            state = 'bake';
            env.play('sizzle');
          }
          this.say('oven', 0.25 + k * 0.25);
        } else if (state === 'bake') {
          bake += dt;
          to = 1;
          const bakeNeed = this.mastered ? 1.85 : 3.2;
          const ready = bake > bakeNeed;
          const takeHint = env.ui.touch.enabled ? 'Tap anywhere to take it out. It will not burn' : 'Click, or tap E. It will not burn; nothing here does';
          this.say('oven', 0.5 + clamp(bake / bakeNeed) * 0.35, ready ? takeHint : 'Listen to it crackle', ready ? 'Take it out when you like' : 'Baking');
          if (Math.random() < dt * 7) env.par.emit({ pos: inn.clone().add(new THREE.Vector3(0, 0.28, 0.4)), spread: 0.12, size: 0.12, grow: 0.25, life: 1.7, alpha: 0.15, color: this.steam, vel: new THREE.Vector3(0, 0.36, 0.18) });
          if (Math.random() < dt * 5) env.par.emit({ pos: inn.clone().add(new THREE.Vector3(0, 0.1, 0.3)), spread: 0.15, size: 0.012, kind: 2, life: 1.1, alpha: 1, color: 0xffa040, vel: new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.5, 0.25) });
          if (ready && (this.tap || inp.pointer.pressed)) {
            state = 'out';
            to = 0;
            env.play('serve');
          }
        } else if (state === 'out') {
          to = 0;
          if (Math.random() < dt * 14) env.par.emit({ pos: tray.position.clone(), spread: 0.12, size: 0.13, grow: 0.24, life: 1.6, alpha: 0.2, color: this.steam, vel: new THREE.Vector3(0, 0.4, 0) });
          if (k < 0.04) {
            if (clods.length > 0) {
              state = 'crack';
            } else if (st === 'rings') {
              state = 'syrup';
              syrupPitcher.visible = true;
            } else if (st === 'corn' && huskPairs.length > 0) {
              state = 'husk';
            } else {
              env.par.burst(10, () => ({ pos: tray.position.clone().add(new THREE.Vector3(0, 0.08, 0)), spread: 0.12, size: 0.014, kind: 2, life: 0.8, alpha: 0.95, color: 0xffc84e, vel: new THREE.Vector3((Math.random() - 0.5) * 0.35, 0.4, (Math.random() - 0.5) * 0.35) }));
              return true;
            }
          }
          this.say('oven', 0.88, 'Careful, it’s hot. Not really; you have good hands', 'There');
        } else if (state === 'crack') {
          // Crack open the hot huatia clay clods to release steam
          to = 0;
          if (Math.random() < dt * 12) env.par.emit({ pos: tray.position.clone().add(new THREE.Vector3(0, 0.08, 0)), spread: 0.12, size: 0.12, grow: 0.24, life: 1.5, alpha: 0.2, color: this.steam, vel: new THREE.Vector3(0, 0.35, 0) });
          if (this.tap || inp.pointer.pressed) {
            const c = clods[cracked];
            if (c) {
              c.visible = false;
              cracked++;
              env.play('chop');
              env.par.burst(10, () => ({ pos: tray.position.clone().add(c.position), spread: 0.06, size: 0.018, kind: 1, life: 0.55, gravity: 3.2, alpha: 0.95, color: 0x7c5334, vel: new THREE.Vector3((Math.random() - 0.5) * 0.7, 0.65, (Math.random() - 0.5) * 0.7) }));
              env.par.burst(5, () => ({ pos: tray.position.clone().add(c.position), spread: 0.08, size: 0.12, grow: 0.2, life: 1.3, alpha: 0.26, color: this.steam, vel: new THREE.Vector3(0, 0.5, 0) }));
            }
            if (cracked >= clods.length) {
              env.play('pluck');
              return true;
            }
          }
          this.say('oven', 0.85 + (cracked / clods.length) * 0.15, env.ui.touch.enabled ? 'Tap to crack open the hot clay clods' : 'Click or tap E to crack open the hot clay clods', 'Crack the huatia');
        } else if (state === 'syrup') {
          // Drizzle warm dark chancaca cane syrup over the hot picarones
          to = 0;
          const pouring = inp.pointer.down || this.keyHeld || this.tap;
          const orb = env.time * 2.8;
          const px = out.x + 0.09 + Math.cos(orb) * 0.055;
          const pz = out.z + Math.sin(orb) * 0.055;
          syrupPitcher.position.x = damp(syrupPitcher.position.x, px, 7, dt);
          syrupPitcher.position.y = damp(syrupPitcher.position.y, out.y + 0.23, 7, dt);
          syrupPitcher.position.z = damp(syrupPitcher.position.z, pz, 7, dt);
          syrupPitcher.rotation.z = damp(syrupPitcher.rotation.z, pouring ? 0.78 : 0.15, 10, dt);

          syrupStream.visible = pouring;
          syrupStream.position.set(syrupPitcher.position.x - 0.055, out.y + 0.135, syrupPitcher.position.z);
          if (pouring) {
            syrupLevel = clamp(syrupLevel + dt * (this.mastered ? 0.85 : 0.52));
            syrupSnd -= dt;
            if (syrupSnd <= 0) {
              syrupSnd = 0.45;
              env.play('pour', { gain: 0.75 });
            }
            if (Math.random() < dt * 16) {
              env.par.emit({
                pos: new THREE.Vector3(syrupStream.position.x, out.y + 0.06, syrupStream.position.z),
                spread: 0.03,
                size: 0.011,
                kind: 2,
                life: 0.55,
                gravity: 2.2,
                alpha: 0.95,
                color: 0xc86a18,
                vel: new THREE.Vector3((Math.random() - 0.5) * 0.24, 0.22, (Math.random() - 0.5) * 0.24),
              });
            }
          }
          syrupRings.forEach((sr, idx) => {
            const fill = clamp((syrupLevel * syrupRings.length) - idx * 0.65);
            sr.visible = fill > 0.02;
            sr.scale.setScalar(Math.max(0.01, fill));
          });
          if (syrupLevel >= 1) {
            syrupStream.visible = false;
            syrupPitcher.visible = false;
            env.play('pluck');
            return true;
          }
          this.say(
            'oven',
            0.85 + syrupLevel * 0.15,
            env.ui.touch.enabled ? 'Hold to drizzle warm chancaca cane syrup over the rings' : 'Hold click or E to drizzle warm chancaca cane syrup',
            'Drizzle chancaca syrup',
          );
        } else {
          // Peel back the steaming green corn husks on choclo / humitas
          to = 0;
          if (Math.random() < dt * 12) env.par.emit({ pos: tray.position.clone().add(new THREE.Vector3(0, 0.09, 0)), spread: 0.12, size: 0.11, grow: 0.22, life: 1.4, alpha: 0.22, color: this.steam, vel: new THREE.Vector3(0, 0.42, 0) });
          if (peeledHusks < huskPairs.length && (this.tap || inp.pointer.pressed)) {
            const hp = huskPairs[peeledHusks]!;
            hp.peeled = true;
            peeledHusks++;
            env.play('peel', { gain: 0.75, rate: 0.92 });
            env.par.burst(8, () => ({
              pos: tray.position.clone().add(new THREE.Vector3(0, 0.08, (peeledHusks - 1.5) * 0.11)),
              spread: 0.08,
              size: 0.12,
              grow: 0.22,
              life: 1.5,
              alpha: 0.28,
              color: this.steam,
              vel: new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.52, (Math.random() - 0.5) * 0.2),
            }));
          }
          for (const hp of huskPairs) {
            if (hp.peeled) {
              hp.open = damp(hp.open, 1, 7, dt);
              hp.left.rotation.x = 0.25 - hp.open * 1.15;
              hp.right.rotation.x = Math.PI - 0.25 + hp.open * 1.15;
              hp.left.position.y = 0.058 - hp.open * 0.022;
              hp.right.position.y = 0.058 - hp.open * 0.022;
            }
          }
          if (peeledHusks >= huskPairs.length) {
            huskDoneT += dt;
            if (huskDoneT > 0.55) {
              env.play('pluck');
              return true;
            }
          }
          this.say(
            'oven',
            0.85 + (peeledHusks / huskPairs.length) * 0.15,
            env.ui.touch.enabled ? 'Tap to peel back the steaming corn husks' : 'Click or tap E to peel back the steaming corn husks',
            'Peel back the steaming husks',
          );
        }

        k = damp(k, to, state === 'out' ? 3.4 : 6, dt);
        tray.position.lerpVectors(out, inn, k);
        const brown = clamp(bake / 4) * 0.42;
        for (const m of items) {
          const mats = (m as THREE.Mesh).material;
          if (!Array.isArray(mats)) (mats as THREE.MeshStandardMaterial).color.setRGB(0.87 - brown * 0.55, 0.45 - brown * 0.55, 0.127 - brown * 0.2);
          m.scale.y = m.scale.x * (1 + Math.sin(env.time * 8 + m.position.x * 40) * 0.02 * Number(state === 'bake'));
        }
        return false;
      },
      dispose: () => {
        this.root.remove(tray, brush, syrupPitcher, syrupStream);
      },
    };
  }

  private plate(): Step {
    const env = this.env;
    const p = this.plated;
    p.root.visible = true;
    p.root.position.copy(PLATE);
    p.root.scale.setScalar(1.08);
    showStages(p, 0, 9);
    this.aim(PLATE, 0.54, 0.46, 0.08, -0.08, 36);
    let n = 0;
    let garnished = false;
    let t = 9;
    let end = 0;
    const defaultGarnish: GarnishId = this.recipe.tags.includes('sweet')
      ? 'spice'
      : this.recipe.tags.includes('herbal') || this.recipe.tags.includes('fresh')
        ? 'huacatay'
        : 'salt';
    const garnishY = this.recipe.look.style === 'layers' ? 0.125 : this.recipe.look.style === 'stew' ? 0.088 : 0.092;

    const finishWith = (id: GarnishId) => {
      if (garnished) return;
      garnished = true;
      this.chosenGarnish = id;
      end = 0.001;
      applyGarnishMesh(p.root, id, garnishY);
      env.play('pluck');
      const def = garnishById(id)!;
      env.par.burst(20, () => ({
        pos: PLATE.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.14, 0.22 + Math.random() * 0.05, (Math.random() - 0.5) * 0.14)),
        spread: 0.02,
        size: 0.012,
        kind: 2,
        life: 0.8,
        gravity: 1.6,
        alpha: 0.98,
        color: def.hex,
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.16, -0.09, (Math.random() - 0.5) * 0.16),
      }));
    };

    return {
      kind: 'plate',
      update: (dt) => {
        t += dt;
        const max = p.stages.length;
        if (!end && n < max && t > 0.24 && (env.input.pointer.pressed || this.tap)) {
          n++;
          t = 0;
          env.play('plant');
        } else if (!end && n >= max && !garnished) {
          if (env.input.use('Digit1')) finishWith('salt');
          else if (env.input.use('Digit2')) finishWith('huacatay');
          else if (env.input.use('Digit3')) finishWith('spice');
          else if (this.tap) finishWith(defaultGarnish);
        }
        showStages(p, n, t);
        if (n && Math.random() < dt * 7) env.par.emit({ pos: PLATE.clone().add(new THREE.Vector3(0, 0.12, 0.02)), spread: 0.09, size: 0.08, grow: 0.15, life: 2.0, alpha: 0.17, color: this.steam, vel: new THREE.Vector3(0, 0.24, 0) });
        if (end) {
          end += dt;
          p.root.rotation.y = damp(p.root.rotation.y, 0.5, 2, dt);
          const gName = garnishById(this.chosenGarnish)?.short;
          const finishHint = this.recipe.special
            ? `Chef’s Special with ${gName ?? 'care'} — smells wonderful`
            : gName
              ? `Finished with ${gName} — smells like someone should eat it`
              : 'Smells like someone should eat it';
          env.ui.tool({ title: this.recipe.name, hint: finishHint, steps: { labels: this.stepTrail.labels, index: this.stepTrail.labels.length } });
          return end > 1.8;
        }
        if (n >= max) {
          env.ui.tool({
            title: 'Finishing Flourish',
            hint: 'Choose a garnish to crown the dish (adds its flavor note)',
            progress: max / (max + 1),
            steps: this.stepTrail,
            choices: GARNISHES.map((g, idx) => ({
              label: g.short,
              sub: `+${g.tags.join(', ')}`,
              key: String(idx + 1),
              color: g.color,
              act: () => finishWith(g.id),
            })),
          });
        } else {
          this.say('plate', n / (max + 1));
        }
        return false;
      },
      dispose: () => {
        p.root.visible = false;
      },
    };
  }

  // Steep & Pour: first drop fresh leaves, blossoms, or spices into the open clay teapot, settle the lid, then pour into the cup.
  private pour(): Step {
    const env = this.env;
    const p = this.plated;
    p.root.visible = true;
    p.root.position.copy(CUP);
    p.root.scale.setScalar(1.15);

    const pot = new THREE.Group();
    const clay = new THREE.MeshStandardMaterial({ color: 0xa5532d, roughness: 0.55 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.12, 28, 20), clay);
    body.scale.y = 0.85;
    const mouth = new THREE.Mesh(
      new THREE.CircleGeometry(0.046, 18).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x26150e, roughness: 0.9 }),
    );
    mouth.position.y = 0.098;
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.05, 18, 10), clay);
    lid.position.set(0.13, -0.02, 0.05);
    lid.scale.y = 0.5;
    const spout = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.09, -0.01, 0), new THREE.Vector3(-0.16, 0.03, 0), new THREE.Vector3(-0.2, 0.1, 0)]), 12, 0.017, 10), clay);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 8, 24, Math.PI), new THREE.MeshStandardMaterial({ color: 0x6b3f22, roughness: 0.7 }));
    handle.position.y = 0.06;
    for (const m of [body, lid, spout, handle]) m.castShadow = true;
    pot.add(body, mouth, lid, spout, handle);
    pot.position.set(CUP.x + 0.14, CUP.y + 0.13, CUP.z);
    this.root.add(pot);

    // Aromatic leaves/flowers hovering above the open teapot during steeping
    const teaHerb = this.recipe.parts.map(herb).find((x): x is NonNullable<typeof x> => !!x);
    const steepCol = teaHerb?.leaf ?? this.recipe.look.sauce;
    const steepAccent = teaHerb?.flower ?? 0xf0c858;
    const steepBundle = herbBundleModel(steepCol, steepAccent);
    steepBundle.scale.setScalar(0.75);
    steepBundle.position.set(CUP.x + 0.14, CUP.y + 0.34, CUP.z);
    this.root.add(steepBundle);

    const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0055, 1, 10, 1, true), new THREE.MeshStandardMaterial({ color: this.recipe.look.sauce, roughness: 0.1, transparent: true, opacity: 0.88 }));
    stream.visible = false;
    this.root.add(stream);
    this.aim(CUP.clone().setY(CUP.y + 0.12), 0.66, 0.34, 0.0, -0.08, 38);

    const pinchNeed = this.mastered ? 2 : 3;
    let phase: 'steep' | 'close' | 'pour' = 'steep';
    let pinches = 0;
    let closeT = 0;
    let dropCool = 0;
    let level = 0;
    let tilt = 0;
    let end = 0;
    let snd = 0;

    return {
      kind: 'pour',
      update: (dt) => {
        const inp = env.input;
        const liq = p.liquid!;
        liq.position.y = 0.03 + level * 0.075;
        liq.scale.setScalar(0.66 + level * 0.38);

        if (phase === 'steep') {
          dropCool = Math.max(0, dropCool - dt);
          pot.position.x = damp(pot.position.x, CUP.x + 0.15, 7, dt);
          pot.position.y = damp(pot.position.y, CUP.y + 0.13, 7, dt);
          pot.rotation.z = damp(pot.rotation.z, 0, 8, dt);
          steepBundle.visible = true;
          steepBundle.position.y = CUP.y + 0.34 + Math.sin(env.time * 3.2) * 0.007;
          steepBundle.rotation.y += dt * 1.1;

          if (dropCool <= 0 && (inp.pointer.pressed || this.tap)) {
            pinches++;
            dropCool = 0.22;
            env.play('plant', { gain: 0.8, rate: 0.96 + pinches * 0.08 });
            env.par.burst(10, () => ({
              pos: new THREE.Vector3(pot.position.x + (Math.random() - 0.5) * 0.05, pot.position.y + 0.18, pot.position.z + (Math.random() - 0.5) * 0.05),
              spread: 0.02,
              size: 0.011,
              kind: 1,
              alpha: 0.96,
              life: 0.52,
              gravity: 2.5,
              color: Math.random() < 0.35 ? steepAccent : steepCol,
              vel: new THREE.Vector3((Math.random() - 0.5) * 0.12, -0.22, (Math.random() - 0.5) * 0.12),
            }));
            env.par.burst(4, () => ({
              pos: new THREE.Vector3(pot.position.x, pot.position.y + 0.12, pot.position.z),
              spread: 0.04,
              size: 0.08,
              grow: 0.16,
              life: 1.5,
              alpha: 0.22,
              color: this.steam,
              vel: new THREE.Vector3(0, 0.28, 0),
            }));
            if (pinches >= pinchNeed) {
              steepBundle.visible = false;
              phase = 'close';
              closeT = 0;
            }
          }
          if (Math.random() < dt * 4) {
            env.par.emit({ pos: new THREE.Vector3(pot.position.x, pot.position.y + 0.11, pot.position.z), spread: 0.03, size: 0.06, grow: 0.14, life: 1.6, alpha: 0.16, color: this.steam, vel: new THREE.Vector3(0, 0.22, 0) });
          }
          const steepName = teaHerb ? teaHerb.name.toLowerCase() : 'spices & blossoms';
          this.say(
            'pour',
            (pinches / pinchNeed) * 0.35,
            env.ui.touch.enabled ? `Tap to drop ${steepName} into the open pot (${pinches}/${pinchNeed})` : `Click or tap E to drop ${steepName} into the pot (${pinches}/${pinchNeed})`,
            `Steep ${steepName}`,
          );
          return false;
        }

        if (phase === 'close') {
          closeT += dt;
          lid.position.x = damp(lid.position.x, 0, 10, dt);
          lid.position.y = damp(lid.position.y, 0.1, 10, dt);
          lid.position.z = damp(lid.position.z, 0, 10, dt);
          pot.position.x = damp(pot.position.x, CUP.x + 0.25, 5, dt);
          pot.position.y = damp(pot.position.y, CUP.y + 0.32, 5, dt);
          if (closeT > 0.55) {
            phase = 'pour';
            env.play('pluck', { gain: 0.55, rate: 1.05 });
          }
          this.say('pour', 0.35, 'Letting the mountain water bloom…', 'Steeping');
          return false;
        }

        // Phase: Pour
        const holding = !end && (inp.pointer.down || this.keyHeld);
        tilt = damp(tilt, holding ? 1 : 0, 5, dt);
        const flow = clamp((tilt - 0.55) / 0.4);
        level = clamp(level + flow * dt * (this.mastered ? 0.58 : 0.36));
        pot.position.set(CUP.x + 0.2 + (1 - tilt) * 0.05, CUP.y + 0.29 + (1 - tilt) * 0.03 + Math.sin(env.time * 2) * 0.003, CUP.z);
        pot.rotation.z = tilt * 0.72;
        const tip = new THREE.Vector3(-0.2, 0.1, 0).applyMatrix4(pot.matrixWorld.compose(pot.position, pot.quaternion, pot.scale));
        const bottom = CUP.y + liq.position.y * 1.15;
        stream.visible = flow > 0.02;
        stream.scale.set(0.4 + flow, Math.max(0.01, tip.y - bottom), 0.4 + flow);
        stream.position.set(tip.x - 0.006, (tip.y + bottom) / 2, tip.z);
        snd -= dt;
        if (flow > 0.1 && snd < 0) {
          snd = 0.55;
          env.play('pour');
        }
        if (Math.random() < dt * (2 + level * 9)) env.par.emit({ pos: CUP.clone().setY(bottom + 0.03), spread: 0.035, size: 0.07, grow: 0.15, life: 2, alpha: 0.2, color: this.steam, vel: new THREE.Vector3(0, 0.21, 0) });
        if (!end && (level >= 1 || (level > 0.62 && !holding && tilt < 0.1))) end = 0.001;
        if (end) {
          end += dt;
          env.ui.tool({ title: this.recipe.name, hint: level > 0.97 ? 'Generous' : 'Just enough', steps: { labels: this.stepTrail.labels, index: this.stepTrail.labels.length } });
          return end > 1.7;
        }
        this.say('pour', 0.35 + level * 0.65);
        return false;
      },
      dispose: () => {
        p.root.visible = false;
        this.root.remove(pot, steepBundle, stream);
      },
    };
  }

  update(dt: number): boolean {
    const env = this.env;
    const cam = env.rig.camera.position;
    this.steam.setRGB(1 + env.night * 5.5, 1 + env.night * 3.2, 1 + env.night * 0.5);
    env.accent.position.set(cam.x - 0.25, cam.y + 0.35, cam.z + 0.3);
    env.accent.intensity = damp(env.accent.intensity, 0.35 + env.night * 0.3, 4, dt);
    this.potSpin = damp(this.potSpin, 0, 0.8, dt);
    this.potBits.forEach((b, i) => {
      const u = b.userData as { a: number; q: number; d: number; sp: number; r: number };
      u.d = Math.min(0, u.d + dt * 0.8);
      u.a += this.potSpin * u.sp * dt;
      b.position.set(POT.x + Math.cos(u.a) * u.q, POT.y + (u.d < 0 ? -u.d * 0.9 : 0.003 + (i % 3) * 0.0025 + Math.sin(env.time * 2.2 + i * 1.7) * 0.002 - this.potMix * 0.003), POT.z + Math.sin(u.a) * u.q);
      b.rotation.set(Math.sin(env.time * 1.4 + i) * 0.07 + (i % 3 - 1) * 0.1, u.r - u.a, 0.08 + (u.d < 0 ? u.d * 6 : 0));
    });
    const broth = env.kitchen.potLiquid.material as Broth;
    broth.color.copy(this.potColor);
    broth.userData.spin.value -= this.potSpin * 0.9 * dt;
    if (this.hold > 0) this.hold -= dt;
    if (!this.step) {
      this.done(this.chosenGarnish, this.extraTags);
      return true;
    }
    if (this.step.update(dt)) this.next();
    return false;
  }

  dispose() {
    this.step?.dispose();
    this.env.scene.remove(this.root);
    this.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.env.accent.intensity = 0;
    this.env.cook.root.visible = true;
    this.env.ui.tool(null);
  }
}
