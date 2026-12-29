import * as THREE from 'three';

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const SAFE_HDR = /* glsl */ `
float safeCh(float x, float hi) { return (x >= 0.0 && x <= hi) ? x : (x > hi ? hi : 0.0); }
vec3 safeHdr(vec3 c, float hi) { return vec3(safeCh(c.r, hi), safeCh(c.g, hi), safeCh(c.b, hi)); }
`;
const DOWN = /* glsl */ `
varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float knee;
${SAFE_HDR}
void main(){
  vec3 s = safeHdr(texture2D(t, vUv).rgb, 16.0) * 4.0;
  s += safeHdr(texture2D(t, vUv + px * vec2(-1.0,-1.0)).rgb, 16.0)
     + safeHdr(texture2D(t, vUv + px * vec2(1.0,-1.0)).rgb, 16.0)
     + safeHdr(texture2D(t, vUv + px * vec2(-1.0,1.0)).rgb, 16.0)
     + safeHdr(texture2D(t, vUv + px).rgb, 16.0);
  s = min(s / 8.0, vec3(16.0));
  if (knee > 0.0) { float l = max(s.r, max(s.g, s.b)); s *= smoothstep(knee * 0.6, knee * 1.9, l); }
  gl_FragColor = vec4(s, 1.0);
}`;
const UP = /* glsl */ `
varying vec2 vUv; uniform sampler2D t; uniform sampler2D base; uniform vec2 px; uniform float mixAmt;
${SAFE_HDR}
void main(){
  vec3 s = safeHdr(texture2D(t, vUv + px * vec2(-2.0,0.0)).rgb, 16.0)
         + safeHdr(texture2D(t, vUv + px * vec2(2.0,0.0)).rgb, 16.0)
         + safeHdr(texture2D(t, vUv + px * vec2(0.0,2.0)).rgb, 16.0)
         + safeHdr(texture2D(t, vUv + px * vec2(0.0,-2.0)).rgb, 16.0);
  s += 2.0 * (safeHdr(texture2D(t, vUv + px).rgb, 16.0)
            + safeHdr(texture2D(t, vUv - px).rgb, 16.0)
            + safeHdr(texture2D(t, vUv + px * vec2(-1.0,1.0)).rgb, 16.0)
            + safeHdr(texture2D(t, vUv + px * vec2(1.0,-1.0)).rgb, 16.0));
  gl_FragColor = vec4(safeHdr(texture2D(base, vUv).rgb, 16.0) + s / 12.0 * mixAmt, 1.0);
}`;
const FINAL = /* glsl */ `
varying vec2 vUv; uniform sampler2D scene; uniform sampler2D bloom; uniform float exposure, amount, night, time, fade, warmth; uniform vec2 res;
${SAFE_HDR}
vec3 film(vec3 x) {
  x = max(x, 0.0);
  const mat3 A = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777);
  const mat3 B = mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602);
  vec3 v = A * x;
  v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081);
  return clamp(B * v, 0.0, 1.0);
}
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float toSrgb(float x) { return x > 1e-5 ? pow(x, 1.0 / 2.2) : 0.0; }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

// Rotated risograph halftone dot field (0 = center of ink dot, 1 = paper gap)
float halftoneDot(vec2 px, float pitch, float angle) {
  float ca = cos(angle), sa = sin(angle);
  vec2 r = mat2(ca, -sa, sa, ca) * (px / pitch);
  vec2 cell = fract(r) - 0.5;
  // Slight organic ink-bleed irregularity per dot
  float j = (hash21(floor(r)) - 0.5) * 0.08;
  return length(cell) * 1.4142 + j;
}

void main(){
  vec2 safeRes = max(res, vec2(320.0));
  vec2 texel = 1.0 / safeRes;
  float minDim = min(safeRes.x, safeRes.y);
  // Static paper coordinate (anchored to the print sheet, not flickering snow)
  vec2 paperPx = vUv * safeRes;

  // Low-frequency press drift for organic risograph drum misregistration & ink bleed
  float warp = (vnoise(vUv * 5.5 + vec2(1.7, 3.1)) - 0.5) * 2.0;
  vec2 bleedR = texel * vec2(1.05 + warp * 0.45, -0.65 + warp * 0.3);
  vec2 bleedB = texel * vec2(-0.95 - warp * 0.4, 0.70 - warp * 0.3);

  vec3 cCenter = safeHdr(texture2D(scene, vUv).rgb, 32.0);
  vec3 cShiftR = safeHdr(texture2D(scene, clamp(vUv + bleedR, 0.001, 0.999)).rgb, 32.0);
  vec3 cShiftB = safeHdr(texture2D(scene, clamp(vUv + bleedB, 0.001, 0.999)).rgb, 32.0);
  // Subtle multi-plate drum shift: keeps details crisp while giving silhouettes warm/cool ink-bleed fringes
  vec3 c = vec3(
    mix(cCenter.r, cShiftR.r, 0.36),
    cCenter.g,
    mix(cCenter.b, cShiftB.b, 0.36)
  );

  // Hand-carved woodblock ink edge detection (4-tap diagonal Sobel on tonemapped luma + chroma)
  vec2 eStep = texel * mix(0.95, 1.35, clamp(minDim / 900.0, 0.0, 1.0));
  vec3 sTL = film(safeHdr(texture2D(scene, vUv + vec2(-eStep.x,  eStep.y)).rgb, 16.0) * exposure * 1.25);
  vec3 sTR = film(safeHdr(texture2D(scene, vUv + vec2( eStep.x,  eStep.y)).rgb, 16.0) * exposure * 1.25);
  vec3 sBL = film(safeHdr(texture2D(scene, vUv + vec2(-eStep.x, -eStep.y)).rgb, 16.0) * exposure * 1.25);
  vec3 sBR = film(safeHdr(texture2D(scene, vUv + vec2( eStep.x, -eStep.y)).rgb, 16.0) * exposure * 1.25);
  float gx = length(sTR - sBL) + abs(luma(sTR) - luma(sBL)) * 0.8;
  float gy = length(sTL - sBR) + abs(luma(sTL) - luma(sBR)) * 0.8;
  float edgeRaw = sqrt(gx * gx + gy * gy);
  // Modulate outline with rough woodblock gouge noise so lines feel hand-cut, never smooth vectors
  float cutRough = 0.78 + 0.42 * vnoise(paperPx * 0.14 + vec2(4.2, 8.9));
  float inkEdge = smoothstep(0.18, 0.46, edgeRaw * cutRough);

  // Tighter bloom so glow reads as fluorescent spot ink halo, not soft airbrush fog
  if (amount > 0.001) {
    vec3 bl = safeHdr(texture2D(bloom, vUv).rgb, 16.0);
    c += bl * amount * 0.58;
  }

  // Subtle poster border vignette
  vec2 q = vUv - 0.5;
  float vig = 1.0 - dot(q, q) * mix(0.55, 0.78, night);
  c *= exposure * vig * 1.34;

  // Filmic curve -> sRGB print space
  c = film(c);
  c = vec3(toSrgb(c.r), toSrgb(c.g), toSrgb(c.b));

  // Detect rare-item fluorescent spot inks (Acid Purple & Electric Gold) BEFORE world palette pull
  float acidPurple = smoothstep(0.28, 0.62, min(c.r, c.b) - c.g * 1.08) * smoothstep(0.32, 0.68, c.b);
  float elecGold = smoothstep(0.42, 0.72, c.r - c.b * 1.45) * smoothstep(0.55, 0.85, c.g) * smoothstep(0.70, 0.92, c.r);
  float rareSpot = clamp(max(acidPurple, elecGold), 0.0, 1.0);

  // Tactile 4-ink risograph propaganda color grade for the world:
  // Obsidian Slate (#131722) · Glacial Indigo (#2a4478) · Terracotta Ochre (#c96f34) · Andean Cochineal (#b81c36) · Matte Paper (#efe2c4)
  float lum = luma(c);
  // Gentle stepped tonal quantization for woodblock print clarity without muddying faces
  float steppedLum = mix(lum, floor(lum * 8.5 + 0.4) / 8.5, 0.13);
  c *= (steppedLum + 0.001) / (lum + 0.001);

  vec3 obsidian = vec3(0.055, 0.070, 0.115);
  vec3 indigo = vec3(0.145, 0.245, 0.455);
  vec3 ochre = vec3(0.80, 0.43, 0.19);
  vec3 cochineal = vec3(0.74, 0.10, 0.20);
  vec3 paperStock = vec3(0.955, 0.905, 0.80);

  // Pull deep shadows into crisp obsidian-indigo without milky washing; enrich ochre & cochineal warmth
  float shMask = 1.0 - smoothstep(0.02, 0.36, lum);
  float hiMask = smoothstep(0.72, 1.0, lum);
  float warmness = clamp((c.r - c.b) * 1.35, -1.0, 1.0);

  vec3 graded = c;
  // Slightly steer generic bright greens toward deep slate-olive / ochre print inks
  float greenExcess = max(0.0, graded.g - max(graded.r, graded.b));
  graded = mix(graded, vec3(graded.r * 1.12 + 0.03, graded.g * 0.88, graded.b * 1.08 + 0.02), clamp(greenExcess * 2.0, 0.0, 0.65));
  // Richer woodblock graphic contrast curve (deeper blacks, punchier midtones)
  graded = mix(graded, graded * graded * (3.0 - 2.0 * graded), 0.32);
  // Deep shadow ink push (obsidian + glacial indigo, kept rich and un-washed)
  graded = mix(graded, mix(obsidian, indigo * 0.82, 0.32 + night * 0.18), shMask * mix(0.22, 0.28, night));
  // Warm terracotta/cochineal highlight-midtone enrichment
  graded = mix(graded, graded * mix(vec3(0.92, 0.97, 1.08), vec3(1.12, 0.96, 0.83), warmness * 0.5 + 0.5), 0.40);
  // Subtle unbleached paper warmth in top highlights
  graded = mix(graded, graded * paperStock * 1.04, hiMask * 0.42);

  // Keep rare Acid Purple and Electric Gold crisp, electric, and unmuted
  c = mix(graded, c * vec3(1.06, 1.04, 1.08), rareSpot * 0.94);

  // Clean dual-angle risograph halftone shading in shadows & midtones (no blanket noisy grain overlay)
  float pitch = clamp(minDim / 185.0, 3.2, 6.0);
  float dotDark = halftoneDot(paperPx, pitch, 0.45);
  float dotWarm = halftoneDot(paperPx + vec2(1.7, 0.9), pitch * 1.12, -0.32);

  float darkCoverage = clamp((0.50 - lum) * 1.35, 0.0, 0.80);
  float htShadow = smoothstep(darkCoverage + 0.12, darkCoverage - 0.10, dotDark);
  float midBand = smoothstep(0.16, 0.38, lum) * (1.0 - smoothstep(0.56, 0.78, lum));
  float warmCov = midBand * (0.28 + max(warmness, 0.0) * 0.18);
  float htWarm = smoothstep(warmCov + 0.14, warmCov - 0.10, dotWarm);

  vec3 htInk = mix(obsidian, indigo * 0.65, 0.38);
  c = mix(c, min(c, mix(c * 0.72, htInk, 0.52)), htShadow * 0.20 * (1.0 - rareSpot * 0.85));
  vec3 warmInk = mix(ochre, cochineal, clamp(warmness * 0.8 + 0.25, 0.0, 1.0));
  c = mix(c, c * mix(vec3(1.0), warmInk * 1.14, 0.42), htWarm * 0.11 * (1.0 - rareSpot * 0.85));

  // Hand-carved woodblock dark ink outline along strong 3D silhouettes & creases
  vec3 blockInk = mix(vec3(0.04, 0.052, 0.092), vec3(0.08, 0.045, 0.11), night * 0.35);
  c = mix(c, blockInk, inkEdge * 0.56 * (1.0 - rareSpot * 0.82));

  c = clamp(c, 0.0, 1.0);
  c = mix(c, obsidian * 0.65, fade);
  gl_FragColor = vec4(c, 1.0);
}`;

const MAX_LEVELS = 5;

/** Render target, dual-filter bloom and filmic grade in one small pipeline. */
export class Post {
  exposure = 1;
  bloom = 0.55;
  /** Number of dual-filter bloom mip levels (0 disables bloom passes entirely). */
  bloomLevels = MAX_LEVELS;
  night = 0;
  fade = 0;
  scale = 1;
  samples = 4;
  private rt!: THREE.WebGLRenderTarget;
  private chain: THREE.WebGLRenderTarget[] = [];
  private ups: THREE.WebGLRenderTarget[] = [];
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private scene = new THREE.Scene();
  private down = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: DOWN, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, knee: { value: 0 } }, depthTest: false, depthWrite: false });
  private up = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: UP, uniforms: { t: { value: null }, base: { value: null }, px: { value: new THREE.Vector2() }, mixAmt: { value: 1 } }, depthTest: false, depthWrite: false });
  private final = new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: FINAL, depthTest: false, depthWrite: false,
    uniforms: { scene: { value: null }, bloom: { value: null }, exposure: { value: 1 }, amount: { value: 0.5 }, night: { value: 0 }, time: { value: 0 }, fade: { value: 0 }, warmth: { value: 1 }, res: { value: new THREE.Vector2() } },
  });
  private w = 0;
  private h = 0;

  constructor(private gl: THREE.WebGLRenderer) {
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    gl.toneMapping = THREE.NoToneMapping;
    gl.outputColorSpace = THREE.LinearSRGBColorSpace;
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.rebuild();
  }

  rebuild() {
    this.dispose();
    const w = Math.max(16, Math.round(this.w * this.scale));
    const h = Math.max(16, Math.round(this.h * this.scale));
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    this.rt = new THREE.WebGLRenderTarget(w, h, { ...o, samples: this.samples });
    const levels = Math.max(0, Math.min(MAX_LEVELS, Math.round(this.bloomLevels)));
    let a = w;
    let b = h;
    for (let i = 0; i < levels; i++) {
      a = Math.max(2, a >> 1);
      b = Math.max(2, b >> 1);
      this.chain.push(new THREE.WebGLRenderTarget(a, b, { ...o, depthBuffer: false }));
      if (levels > 1) this.ups.push(new THREE.WebGLRenderTarget(a, b, { ...o, depthBuffer: false }));
    }
  }

  private pass(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat;
    this.gl.setRenderTarget(target);
    this.gl.render(this.scene, this.cam);
  }

  render(scene: THREE.Scene, camera: THREE.Camera, time: number) {
    const gl = this.gl;
    gl.setRenderTarget(this.rt);
    gl.render(scene, camera);
    const info = { calls: gl.info.render.calls, triangles: gl.info.render.triangles };
    const levels = this.chain.length;
    let bloomTex: THREE.Texture = this.rt.texture;
    if (levels > 0 && this.bloom > 0.001) {
      let src: THREE.WebGLRenderTarget = this.rt;
      for (let i = 0; i < levels; i++) {
        const t = this.chain[i]!;
        this.down.uniforms.t!.value = src.texture;
        this.down.uniforms.px!.value.set(1 / src.width, 1 / src.height);
        this.down.uniforms.knee!.value = i === 0 ? 0.95 : 0;
        this.pass(this.down, t);
        src = t;
      }
      if (levels > 1) {
        for (let i = levels - 2; i >= 0; i--) {
          const from = i === levels - 2 ? this.chain[i + 1]! : this.ups[i + 1]!;
          this.up.uniforms.t!.value = from.texture;
          this.up.uniforms.base!.value = this.chain[i]!.texture;
          this.up.uniforms.px!.value.set(0.5 / from.width, 0.5 / from.height);
          this.up.uniforms.mixAmt!.value = 0.85;
          this.pass(this.up, this.ups[i]!);
        }
        bloomTex = this.ups[0]!.texture;
      } else {
        bloomTex = this.chain[0]!.texture;
      }
    }
    const u = this.final.uniforms;
    u.scene!.value = this.rt.texture;
    u.bloom!.value = bloomTex;
    u.exposure!.value = this.exposure;
    u.amount!.value = levels > 0 ? this.bloom : 0;
    u.night!.value = this.night;
    u.warmth!.value = 1 - this.night;
    u.time!.value = time % 10;
    u.fade!.value = this.fade;
    u.res!.value.set(this.rt.width, this.rt.height);
    this.pass(this.final, null);
    return info;
  }

  dispose() {
    this.rt?.dispose();
    for (const t of [...this.chain, ...this.ups]) t.dispose();
    this.chain = [];
    this.ups = [];
  }
}
