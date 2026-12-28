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
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time) * 43758.5453); }
float toSrgb(float x) { return x > 1e-5 ? pow(x, 1.0 / 2.2) : 0.0; }
void main(){
  vec3 c = safeHdr(texture2D(scene, vUv).rgb, 32.0);
  if (amount > 0.001) c += safeHdr(texture2D(bloom, vUv).rgb, 16.0) * amount;
  vec2 q = vUv - 0.5;
  float vig = 1.0 - dot(q, q) * mix(0.55, 0.85, night);
  c *= exposure * vig * 1.35;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 1.16);
  c = film(c);
  c = vec3(toSrgb(c.r), toSrgb(c.g), toSrgb(c.b));
  vec3 sh = mix(vec3(0.004, 0.010, 0.016), vec3(0.018, 0.014, 0.050), night);
  c += sh * (1.0 - smoothstep(0.0, 0.45, c));
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.16);
  c *= mix(vec3(1.0), vec3(1.03, 1.0, 0.95), warmth);
  c += (h(gl_FragCoord.xy) - 0.5) / 170.0;
  c = mix(c, vec3(0.035, 0.03, 0.075), fade);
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
