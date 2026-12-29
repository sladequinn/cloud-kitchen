import * as THREE from 'three';
import { clamp, noise2, ridged, rng, smooth, TAU } from '../core/math';
import { ATMO, ATMO_PARS } from './atmosphere';
import { type Daylight } from './daylight';
import { CLOUD_Y, groundAt } from './layout';
import { noiseTex } from './materials';

const SKY_FS = /* glsl */ `
varying vec3 vDir;
uniform vec3 uTop, uMid, uHor, uSunCol, uMist;
uniform vec3 uSunDir, uMoonDir;
uniform float uStars, uTime, uDisk, uClarity;
uniform sampler2D uNoise;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() {
  vec3 d = normalize(vDir);
  float y = d.y;
  vec3 c = mix(uHor, uMid, smoothstep(0.0, 0.22, y));
  c = mix(c, uTop, smoothstep(0.12, 0.75, y));
  float sd = max(dot(d, uSunDir), 0.0);
  // Subtle woodblock propaganda radial sunbeams & stepped concentric halo
  vec3 sRef = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.01)));
  vec3 sUp = cross(sRef, uSunDir);
  float sAng = atan(dot(d, sUp), dot(d, sRef));
  float rays = smoothstep(0.15, 0.55, sin(sAng * 18.0 + uTime * 0.04)) * pow(sd, 3.2) * (1.0 - smoothstep(0.96, 0.996, sd));
  float haloRing = smoothstep(0.955, 0.968, sd) * (1.0 - smoothstep(0.974, 0.982, sd));
  c += uSunCol * (pow(sd, 6.0) * 0.22 + pow(sd, 48.0) * 0.45 + rays * 0.16 + haloRing * 0.28) * uDisk;
  c += uSunCol * smoothstep(0.99915, 0.99965, sd) * 12.0 * uDisk;
  vec2 cu = d.xz / (y + 0.16);
  float ci = texture2D(uNoise, cu * vec2(0.055, 0.13) + vec2(uTime * 0.0007, 0.0)).r;
  float cj = texture2D(uNoise, cu * vec2(0.17, 0.42) - vec2(uTime * 0.0011, 0.0)).r;
  float cirrus = smoothstep(0.48, 0.80, ci * 0.65 + cj * 0.45) * smoothstep(0.03, 0.25, y);
  vec3 cc = mix(uHor * 1.08, uSunCol, 0.35 * uDisk) + uSunCol * pow(sd, 8.0) * 0.5 * uDisk;
  c = mix(c, cc, cirrus * mix(0.58, 0.10, uStars));
  if (uStars > 0.01) {
    vec3 ax = normalize(vec3(0.55, 0.22, 0.62));
    float band = dot(d, ax);
    vec3 b1 = normalize(cross(ax, vec3(0.0, 1.0, 0.0)));
    vec3 b2 = cross(ax, b1);
    vec2 mw = vec2(atan(dot(d, b1), dot(d, b2)), band);
    float dust = texture2D(uNoise, mw * vec2(0.35, 0.9)).r;
    float dust2 = texture2D(uNoise, mw * vec2(1.1, 2.4) + 0.4).r;
    float milk = exp(-band * band * 26.0) * smoothstep(0.25, 0.75, dust * 0.6 + dust2 * 0.5);
    float rift = smoothstep(0.52, 0.72, texture2D(uNoise, mw * vec2(0.8, 1.6) + 0.13).r) * exp(-band * band * 80.0);
    c += (vec3(0.30, 0.33, 0.62) * milk * (1.0 - rift * 0.85)) * uStars * (0.45 + uClarity * 1.1) * smoothstep(0.0, 0.3, y);
    float st = 0.0;
    for (int k = 0; k < 2; k++) {
      float sc = k == 0 ? 95.0 : 190.0;
      vec3 q = d * sc + float(k) * 17.0;
      vec3 ip = floor(q); vec3 fp = fract(q) - 0.5;
      float h = hash(ip);
      float thr = k == 0 ? 0.985 - uClarity * 0.008 : 0.986 - milk * 0.04 - uClarity * 0.014;
      if (h > thr) {
        float tw = 0.72 + 0.28 * sin(uTime * (1.0 + h * 40.0 - 38.0) + h * 900.0);
        st += smoothstep(0.30, 0.02, length(fp)) * (k == 0 ? 1.5 : 0.6) * tw * (0.35 + fract(h * 917.0));
      }
    }
    c += vec3(0.85, 0.9, 1.0) * st * uStars * (1.0 + uClarity * 0.8) * smoothstep(0.02, 0.22, y);
    float md = dot(d, uMoonDir);
    float disk = smoothstep(0.99885, 0.99905, md);
    float mt = texture2D(uNoise, d.xy * 9.0).r;
    c += vec3(0.55, 0.62, 1.0) * (pow(max(md, 0.0), 60.0) * 0.16 + pow(max(md, 0.0), 900.0) * 0.35) * uStars;
    c = mix(c, vec3(1.5, 1.45, 1.3) * (0.72 + mt * 0.5), disk * uStars);
  }
  c = mix(uMist, c, smoothstep(-0.06, 0.05, y));
  gl_FragColor = vec4(c, 1.0);
}`;

interface YacanaRig {
  group: THREE.Group;
  cloudMat: THREE.ShaderMaterial;
  lineMat: THREE.LineBasicMaterial;
  starMat: THREE.PointsMaterial;
}

/** The Yacana: the llama that Andean astronomers see in the dark dust of the Milky Way, traced with rare-ink constellation stars way out in the skybox. */
function yacana(): YacanaRig {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.filter = 'blur(7px)';
  g.fillStyle = '#fff';
  g.beginPath();
  g.ellipse(250, 130, 105, 42, 0.05, 0, TAU);
  g.fill();
  g.lineWidth = 27;
  g.lineCap = 'round';
  g.strokeStyle = '#fff';
  g.beginPath();
  g.moveTo(340, 125);
  g.quadraticCurveTo(395, 100, 402, 48);
  g.stroke();
  g.lineWidth = 22;
  g.beginPath();
  g.moveTo(400, 48);
  g.lineTo(436, 56);
  g.stroke();
  g.lineWidth = 13;
  for (const x of [172, 200, 300, 328]) {
    g.beginPath();
    g.moveTo(x, 150);
    g.lineTo(x - 6, 226);
    g.stroke();
  }
  g.lineWidth = 8;
  g.beginPath();
  g.moveTo(398, 40);
  g.lineTo(394, 16);
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  const cloudMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { t: { value: tex }, a: { value: 0 }, time: { value: 0 } },
    vertexShader: `varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 v; uniform sampler2D t; uniform float a, time;
      void main(){
        float m = texture2D(t, v).r;
        float e = smoothstep(0.12, 0.48, m) * (1.0 - smoothstep(0.48, 0.92, m));
        float eye = smoothstep(0.019, 0.004, distance(v * vec2(2.0, 1.0), vec2(1.59, 0.805))) * (0.82 + 0.18 * sin(time * 1.4));
        vec3 dustCol = mix(vec3(0.015, 0.02, 0.055), vec3(0.24, 0.34, 0.68), e * 0.55);
        vec3 col = dustCol + eye * vec3(2.4, 2.0, 0.45);
        gl_FragColor = vec4(col, max(max(m * 0.64, e * 0.24), eye) * a);
      }`,
  });
  const W = 190;
  const H = 95;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(W, H), cloudMat);
  plane.renderOrder = -8;

  // Map Yacana canvas pixel coordinates directly onto the distant skybox plane so stars sit inside the llama with zero parallax drift.
  const toPlane = (px: number, py: number): [number, number, number] => [
    (px / 512 - 0.5) * W,
    (0.5 - py / 256) * H,
    0.8,
  ];
  const nodes: [number, number][] = [
    [434, 56],  // 0: snout
    [406, 50],  // 1: Alpha Centauri eye
    [394, 18],  // 2: ear tip
    [384, 88],  // 3: upper neck
    [338, 124], // 4: chest
    [296, 102], // 5: withers
    [234, 98],  // 6: mid-back
    [156, 122], // 7: rump / tail
    [184, 148], // 8: hind hip
    [166, 222], // 9: hind back foot
    [194, 222], // 10: hind front foot
    [314, 148], // 11: front shoulder
    [294, 222], // 12: front back foot
    [322, 222], // 13: front front foot
    // Baby llama (cria) walking peacefully beneath her belly
    [266, 180], // 14: cria head
    [244, 194], // 15: cria body
    [234, 220], // 16: cria hind foot
    [262, 220], // 17: cria front foot
  ];
  const edges: [number, number][] = [
    [0, 1], [1, 2], [1, 3], [3, 4], [4, 5], [5, 6], [6, 7],
    [7, 8], [8, 9], [8, 10], [4, 11], [11, 12], [11, 13], [8, 11],
    [14, 15], [15, 16], [15, 17],
  ];
  const linePos: number[] = [];
  for (const [ia, ib] of edges) {
    linePos.push(...toPlane(nodes[ia]![0], nodes[ia]![1]), ...toPlane(nodes[ib]![0], nodes[ib]![1]));
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
  const lineMat = new THREE.LineBasicMaterial({
    color: 0xb82eff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const lines = new THREE.LineSegments(lineGeo, lineMat);
  lines.renderOrder = -7;

  // Crisp 4-point electric-gold star sprite for skybox constellation nodes.
  const sc = document.createElement('canvas');
  sc.width = 64;
  sc.height = 64;
  const sg = sc.getContext('2d')!;
  const grad = sg.createRadialGradient(32, 32, 0, 32, 32, 28);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,238,145,0.85)');
  grad.addColorStop(0.55, 'rgba(255,221,26,0.22)');
  grad.addColorStop(1, 'rgba(255,221,26,0)');
  sg.fillStyle = grad;
  sg.fillRect(0, 0, 64, 64);
  sg.fillStyle = '#ffffff';
  sg.beginPath();
  sg.moveTo(32, 4);
  sg.quadraticCurveTo(35, 29, 60, 32);
  sg.quadraticCurveTo(35, 35, 32, 60);
  sg.quadraticCurveTo(29, 35, 4, 32);
  sg.quadraticCurveTo(29, 29, 32, 4);
  sg.closePath();
  sg.fill();
  const starTex = new THREE.CanvasTexture(sc);
  starTex.needsUpdate = true;

  const starPos: number[] = [];
  for (const [px, py] of nodes) starPos.push(...toPlane(px, py));
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xffdd1a,
    map: starTex,
    size: 11.5,
    sizeAttenuation: true,
    transparent: true,
    alphaTest: 0.04,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.renderOrder = -6;

  const group = new THREE.Group();
  group.add(plane, lines, stars);
  group.position.set(-70, 205, -330);
  group.lookAt(0, 0, 0);
  group.rotateZ(0.12);
  group.visible = false;
  return { group, cloudMat, lineMat, starMat };
}

function peaks(): THREE.Mesh {
  const rings = 52;
  const segs = 220;
  const pos: number[] = [];
  const cols: number[] = [];
  const idx: number[] = [];
  const height = (x: number, z: number, d: number) => {
    const near = smooth(110, 235, d);
    const wx = x + (noise2(x * 0.012, z * 0.012, 41) - 0.5) * 60;
    const wz = z + (noise2(x * 0.012 + 9, z * 0.012 + 9, 42) - 0.5) * 60;
    const mass = smooth(0.38, 0.72, noise2(wx * 0.0078 + 3.7, wz * 0.0078 + 8.2, 6));
    const big = ridged(wx * 0.0098 + 9.3, wz * 0.0098 + 4.1, 6, 12);
    const fine = ridged(wx * 0.031 + 2.3, wz * 0.031 + 7.1, 4, 23);
    return -46 + near * (30 + mass * 62 + big * (46 + mass * 78) + fine * (8 + mass * 16));
  };
  for (let j = 0; j <= rings; j++) {
    const d = 90 + (j / rings) ** 1.35 * 400;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * TAU;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      pos.push(x, height(x, z, d), z);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) {
    const a = j * (segs + 1) + i;
    idx.push(a, a + 1, a + segs + 1, a + 1, a + segs + 2, a + segs + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.attributes.normal!;
  const p = g.attributes.position!;
  const rock = new THREE.Color(0x283656);
  const low = new THREE.Color(0x1b2336);
  const snow = new THREE.Color(0xf2e4c8);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const v = noise2(p.getX(i) * 0.06, p.getZ(i) * 0.06, 5);
    c.copy(low).lerp(rock, smooth(0, 26, y + v * 16));
    c.lerp(snow, smooth(22, 44, y + v * 22) * clamp(smooth(0.32, 0.62, n.getY(i)) + smooth(66, 96, y) * 0.5));
    cols.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uNoise = { value: noiseTex };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPk = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPk; uniform sampler2D uNoise;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        { float a = texture2D(uNoise, vPk.xy * 0.017).a * 0.5 + texture2D(uNoise, vPk.zy * 0.017).a * 0.5; float b = texture2D(uNoise, vPk.xz * 0.05).r;
          float sn = smoothstep(0.40, 0.56, diffuseColor.b + (a - 0.45) * 0.72 + (b - 0.5) * 0.32);
          diffuseColor.rgb = mix(min(diffuseColor.rgb, vec3(0.11,0.16,0.28)) * (0.55 + a * 0.85), vec3(0.92,0.85,0.72), sn * smoothstep(0.12, 0.34, diffuseColor.b)); }`,
      )
      .replace(
        '#include <fog_fragment>',
        `#include <fog_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(uAtmo[0].rgb, uAtmo[1].rgb, 0.4) + uAtmo[4].rgb * pow(max(dot(normalize(vAtmoW - cameraPosition), uAtmo[3].xyz), 0.0), 6.0) * uAtmo[3].w * 0.7, 1.0 - smoothstep(-22.0, 38.0, vPk.y));`,
      );
  };
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  return m;
}

const CLOUD_VS = /* glsl */ `
uniform sampler2D uNoise; uniform float uTime, uRise;
varying vec3 vW; varying float vH;
// A rounded fold: the crease at the crest is what makes cloud look like rock.
float billow(float v) { float x = v * 2.0 - 1.0; return 1.12 - sqrt(x * x + 0.055) * 1.12; }
float cl(vec2 p) {
  float a = texture2D(uNoise, p * 0.0042 + vec2(uTime * 0.0006, uTime * 0.00025)).r;
  float b = texture2D(uNoise, p * 0.013 - vec2(uTime * 0.0009, 0.0)).r;
  float c = texture2D(uNoise, p * 0.034 + vec2(0.0, uTime * 0.0016)).r;
  a = billow(a); 
  return a * 0.55 + (billow(b)) * 0.33 + (billow(c)) * 0.10;
}
void main() {
  vec3 p = position;
  float d = length(p.xz);
  vH = cl(p.xz);
  float amp = mix(2.6, 10.0, smoothstep(24.0, 120.0, d));
  p.y += (vH - 0.62) * amp + uRise;
  vW = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const CLOUD_FS = /* glsl */ `
uniform sampler2D uNoise; uniform float uTime; uniform vec3 uLit, uShade, uSunCol, uLightDir; uniform float uSilver, uSoft;
varying vec3 vW; varying float vH;
${ATMO_PARS}
// A rounded fold: the crease at the crest is what makes cloud look like rock.
float billow(float v) { float x = v * 2.0 - 1.0; return 1.12 - sqrt(x * x + 0.055) * 1.12; }
float cl(vec2 p) {
  float a = texture2D(uNoise, p * 0.0042 + vec2(uTime * 0.0006, uTime * 0.00025)).r;
  float b = texture2D(uNoise, p * 0.013 - vec2(uTime * 0.0009, 0.0)).r;
  float c = texture2D(uNoise, p * 0.034 + vec2(0.0, uTime * 0.0016)).r;
  a = billow(a);
  return a * 0.55 + billow(b) * 0.33 + billow(c) * 0.12;
}
void main() {
  float d = length(vW - cameraPosition);
  float e = 2.6 + d * 0.02;
  float h = cl(vW.xz), hx = cl(vW.xz + vec2(e, 0.0)), hz = cl(vW.xz + vec2(0.0, e));
  float amp = 13.0 * (1.0 - uSoft * 0.45);
  vec3 n = normalize(vec3((h - hx) * amp, e, (h - hz) * amp));
  float l = dot(n, uLightDir) * 0.5 + 0.5;
  float occl = smoothstep(0.35, 0.95, h);
  float k = clamp(l * 0.5 + occl * 0.62, 0.0, 1.0);
  // Subtle woodblock tonal stepping on cloud sea ridges
  float kBand = mix(smoothstep(0.20, 0.84, k), floor(smoothstep(0.18, 0.86, k) * 4.0 + 0.25) / 4.0, 0.34);
  vec3 c = mix(uShade, uLit, kBand);
  vec3 v = normalize(vW - cameraPosition);
  float back = pow(max(dot(v, uLightDir), 0.0), 4.0);
  c += uSunCol * back * smoothstep(0.55, 1.0, h) * uSilver;
  c = mix(c, uAtmo[0].rgb + uAtmo[4].rgb * pow(max(dot(v, uAtmo[3].xyz), 0.0), 6.0) * uAtmo[3].w, 1.0 - exp(-d * d * 0.000022));
  gl_FragColor = vec4(c, 1.0);
}`;

const FLOOR = { half: 52, res: 160 };
/** Ground height by position, so mist can thin out where it meets the ground. */
function floorTexture(): THREE.DataTexture {
  const { half, res } = FLOOR;
  const data = new Uint16Array(res * res);
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
    data[j * res + i] = THREE.DataUtils.toHalfFloat(groundAt(((i + 0.5) / res - 0.5) * 2 * half, ((j + 0.5) / res - 0.5) * 2 * half));
  }
  const tex = new THREE.DataTexture(data, res, res, THREE.RedFormat, THREE.HalfFloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

const PUFF_VS = /* glsl */ `
attribute vec4 aPuff; attribute vec4 aSeed; uniform float uTime, uRise, uLift; varying vec2 vUv; varying float vA; varying float vS; varying vec3 vW; varying vec3 vP;
void main() {
  float t = uTime * aSeed.x;
  float along = fract(aSeed.y + t * 0.012);
  vec3 c = aPuff.xyz;
  c.x += sin(t * 0.21 + aSeed.z * 6.0) * 5.0 + (along - 0.5) * 10.0;
  c.y += uRise * aSeed.w + sin(t * 0.3 + aSeed.z * 9.0) * 0.5;
  c.z -= along * uLift * 16.0;
  c.y += along * uLift * 5.5;
  float s = aPuff.w * (0.8 + 0.4 * along);
  vec4 mv = viewMatrix * vec4(c, 1.0);
  float dist = -mv.z;
  mv.xy += (position.xy) * vec2(s * 1.9, s * 0.8);
  vUv = position.xy + 0.5; vS = aSeed.z; vW = c;
  vP = cameraPosition + transpose(mat3(viewMatrix)) * mv.xyz;
  vA = smoothstep(0.0, 0.25, along) * smoothstep(1.0, 0.7, along) * smoothstep(5.0, 15.0, dist);
  gl_Position = projectionMatrix * mv;
}`;
const PUFF_FS = /* glsl */ `
uniform sampler2D uNoise, uFloor; uniform float uTime, uAmt; uniform vec3 uLit, uShade; varying vec2 vUv; varying float vA; varying float vS; varying vec3 vW; varying vec3 vP;
${ATMO_PARS}
void main() {
  vec2 q = (vUv - 0.5) * 2.0;
  float r = 1.0 - dot(q, q);
  if (r <= 0.0) discard;
  float n = texture2D(uNoise, vUv * vec2(0.42, 0.22) + vS * 3.1 + uTime * 0.004).r * 0.65 + texture2D(uNoise, vUv * vec2(0.95, 0.5) - vS + vec2(uTime * 0.008, 0.0)).r * 0.4;
  float a = smoothstep(0.30, 0.95, n * (0.45 + r * 0.75)) * r;
  // A flat card cutting through the yard would leave a straight line.
  a *= smoothstep(0.0, 2.2, vP.y - texture2D(uFloor, vP.xz / ${(FLOOR.half * 2).toFixed(1)} + 0.5).r);
  vec3 c = mix(uShade, uLit, clamp(vUv.y * 0.75 + n * 0.4, 0.0, 1.0));
  vec3 v = normalize(vW - cameraPosition);
  c = mix(c, uAtmo[1].rgb, 0.35);
  c += uAtmo[9].rgb * (atmoGlow(cameraPosition, v, length(vW - cameraPosition), uAtmo[5]) + atmoGlow(cameraPosition, v, length(vW - cameraPosition), uAtmo[6])) * 0.8;
  gl_FragColor = vec4(c, a * vA * uAmt);
}`;

export class Sky {
  readonly root = new THREE.Group();
  private dome: THREE.ShaderMaterial;
  private cloud: THREE.ShaderMaterial;
  private puff: THREE.ShaderMaterial;
  private puffMesh: THREE.InstancedMesh;
  private llama = yacana();

  constructor() {
    this.dome = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() }, uMist: { value: new THREE.Color() },
        uSunDir: { value: new THREE.Vector3() }, uMoonDir: { value: new THREE.Vector3() }, uStars: { value: 0 }, uTime: { value: 0 }, uDisk: { value: 1 }, uClarity: { value: 0 }, uNoise: { value: noiseTex },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p; }`,
      fragmentShader: SKY_FS,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), this.dome);
    dome.frustumCulled = false;
    dome.renderOrder = -10;
    this.root.add(dome, this.llama.group, peaks());

    const g = new THREE.BufferGeometry();
    const pos: number[] = [];
    const idx: number[] = [];
    const rings = 48;
    const segs = 128;
    for (let j = 0; j <= rings; j++) {
      const d = 8 + (j / rings) ** 1.9 * 480;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * TAU;
        pos.push(Math.cos(a) * d, CLOUD_Y, Math.sin(a) * d + 6);
      }
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) {
      const a = j * (segs + 1) + i;
      idx.push(a, a + 1, a + segs + 1, a + 1, a + segs + 2, a + segs + 1);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    this.cloud = new THREE.ShaderMaterial({
      uniforms: {
        uNoise: { value: noiseTex }, uTime: { value: 0 }, uRise: { value: 0 }, uLit: { value: new THREE.Color() }, uShade: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() },
        uLightDir: { value: new THREE.Vector3(0, 1, 0) }, uSilver: { value: 0.5 }, uSoft: { value: 0 }, uAtmo: { value: ATMO },
      },
      vertexShader: CLOUD_VS,
      fragmentShader: CLOUD_FS,
    });
    const sea = new THREE.Mesh(g, this.cloud);
    sea.frustumCulled = false;
    this.root.add(sea);

    const n = 46;
    const quad = new THREE.InstancedBufferGeometry();
    quad.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    const r = rng(19);
    const pf = new Float32Array(n * 4);
    const sd = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const x = (r() - 0.5) * 84;
      const slope = r();
      const z = 40 - slope * 26 - Math.abs(x) * 0.32;
      pf.set([x, CLOUD_Y + 0.4 + slope * 4.2, z, 9 + r() * 12], i * 4);
      sd.set([0.6 + r() * 0.9, r(), r(), 0.7 + slope * 0.8], i * 4);
    }
    quad.setAttribute('aPuff', new THREE.InstancedBufferAttribute(pf, 4));
    quad.setAttribute('aSeed', new THREE.InstancedBufferAttribute(sd, 4));
    this.puff = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uNoise: { value: noiseTex }, uFloor: { value: floorTexture() }, uTime: { value: 0 }, uRise: { value: 0 }, uLift: { value: 0 }, uAmt: { value: 0.6 }, uLit: this.cloud.uniforms.uLit!, uShade: this.cloud.uniforms.uShade!, uAtmo: { value: ATMO } },
      vertexShader: PUFF_VS,
      fragmentShader: PUFF_FS,
    });
    this.puffMesh = new THREE.InstancedMesh(quad, this.puff, n);
    this.puffMesh.frustumCulled = false;
    this.puffMesh.renderOrder = 5;
    this.root.add(this.puffMesh);
  }

  setPuffs(share: number) {
    this.puffMesh.count = Math.round(46 * share);
  }

  update(time: number, light: Daylight) {
    const d = this.dome.uniforms;
    d.uTop!.value.copy(light.top);
    d.uMid!.value.copy(light.mid);
    d.uHor!.value.copy(light.hor);
    d.uMist!.value.copy(light.far);
    d.uSunCol!.value.copy(light.sun.color);
    d.uSunDir!.value.copy(light.sunDir);
    d.uMoonDir!.value.copy(light.moonDir);
    d.uStars!.value = light.stars;
    d.uDisk!.value = 1 - light.stars;
    d.uTime!.value = time;
    d.uClarity!.value = light.clarity;
    const c = this.cloud.uniforms;
    c.uTime!.value = time * 2.2;
    c.uRise!.value = light.night * 2.6;
    c.uSoft!.value = light.night;
    c.uLit!.value.copy(light.cloudLit);
    c.uShade!.value.copy(light.cloudShade);
    c.uSunCol!.value.copy(light.sun.color);
    c.uSilver!.value = 0.75 * (1 - light.stars * 0.75);
    c.uLightDir!.value.copy(light.stars > 0.5 ? light.moonDir : light.sunDir);
    const p = this.puff.uniforms;
    p.uTime!.value = time;
    p.uRise!.value = light.night * 6.5;
    p.uLift!.value = 0.15 + light.night * 0.85;
    p.uAmt!.value = 0.5 + light.night * 0.12;
    const vis = light.clarity * light.stars;
    this.llama.cloudMat.uniforms.a!.value = vis;
    this.llama.cloudMat.uniforms.time!.value = time;
    this.llama.lineMat.opacity = vis * (0.58 + Math.sin(time * 1.3) * 0.08);
    this.llama.starMat.opacity = vis * (0.90 + Math.sin(time * 2.1) * 0.10);
    this.llama.group.visible = vis > 0.01;
  }
}
