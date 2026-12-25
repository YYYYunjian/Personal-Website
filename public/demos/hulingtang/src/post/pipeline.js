// post/pipeline.js — 自制电影级后处理链。
// 不依赖 three 的 addons（本仓库没有 EffectComposer）：
//   scene(HDR + depth) → 半分辨率景深 → 亮部提取 → 泛光 mip 链 → 横向变形光斑
//   → 合成（ACES、分级、暗角、颗粒、色差）
//
// 关键取舍：景深只在 1/2 分辨率上做散景采样，合成时按 CoC 与全分辨率画面混合，
// 所以对焦处的细节不会被半分辨率拖糊；泛光取自全分辨率亮部，保持高光形状。

import * as THREE from 'three';

const FS_VERT = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const COMMON = /* glsl */`
uniform float uNear;
uniform float uFar;
float linearDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
}`;

/* ---------------- 景深 ---------------- */
const DOF_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2  uTexel;      // 全分辨率 texel
uniform float uFocus;      // 米
uniform float uAperture;   // 散景强度
uniform float uMaxCoc;     // 半分辨率像素
uniform vec2  uResolution; // 半分辨率尺寸
${COMMON}

float cocAt(vec2 uv) {
  float z = linearDepth(texture2D(tDepth, uv).x);
  float c = (z - uFocus) / max(z, 0.05) * uAperture;
  return clamp(c, -uMaxCoc, uMaxCoc);
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(41.31, 289.17))) * 43758.5453);
}

void main() {
  vec2 uv = vUv;
  vec3 sharp = texture2D(tColor, uv).rgb;
  float cc = cocAt(uv);
  float radius = abs(cc);

  if (radius < 1.0) {
    gl_FragColor = vec4(sharp, 1.0);
    return;
  }

  const int TAPS = 30;
  vec3 sum = sharp * 1.0;
  float wsum = 1.0;
  float rot = hash(uv * uResolution) * 6.2831853;
  vec2 px = uTexel * 2.0;   // 半分辨率像素在全分辨率上的步长

  for (int i = 0; i < TAPS; i++) {
    float fi = float(i) + 0.5;
    float r = sqrt(fi / float(TAPS)) * radius;
    float a = fi * 2.39996323 + rot;
    vec2 off = vec2(cos(a), sin(a)) * r * px;
    vec2 suv = uv + off;
    float sc = abs(cocAt(suv));
    vec3 s = texture2D(tColor, suv).rgb;
    // 只让 CoC 覆盖到该采样点的像素参与：远处的清晰像素不该渗进前景散景
    float w = smoothstep(0.0, 1.0, sc / max(r, 0.001) + 0.08);
    sum += s * w;
    wsum += w;
  }

  gl_FragColor = vec4(sum / wsum, 1.0);
}`;

/* ---------------- 亮部提取 ---------------- */
const BRIGHT_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform float uThreshold;
uniform float uKnee;

void main() {
  vec3 c = texture2D(tColor, vUv).rgb;
  float l = max(c.r, max(c.g, c.b));
  float soft = clamp(l - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = soft * soft / (4.0 * uKnee + 0.0001);
  float contrib = max(soft, l - uThreshold) / max(l, 0.0001);
  gl_FragColor = vec4(c * contrib, 1.0);
}`;

/* ---------------- 泛光降采样（13 tap） ---------------- */
const DOWN_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform vec2 uTexel;

void main() {
  vec2 t = uTexel;
  vec3 a = texture2D(tColor, vUv + vec2(-2.0, -2.0) * t).rgb;
  vec3 b = texture2D(tColor, vUv + vec2( 0.0, -2.0) * t).rgb;
  vec3 c = texture2D(tColor, vUv + vec2( 2.0, -2.0) * t).rgb;
  vec3 d = texture2D(tColor, vUv + vec2(-2.0,  0.0) * t).rgb;
  vec3 e = texture2D(tColor, vUv).rgb;
  vec3 f = texture2D(tColor, vUv + vec2( 2.0,  0.0) * t).rgb;
  vec3 g = texture2D(tColor, vUv + vec2(-2.0,  2.0) * t).rgb;
  vec3 h = texture2D(tColor, vUv + vec2( 0.0,  2.0) * t).rgb;
  vec3 i = texture2D(tColor, vUv + vec2( 2.0,  2.0) * t).rgb;
  vec3 j = texture2D(tColor, vUv + vec2(-1.0, -1.0) * t).rgb;
  vec3 k = texture2D(tColor, vUv + vec2( 1.0, -1.0) * t).rgb;
  vec3 l = texture2D(tColor, vUv + vec2(-1.0,  1.0) * t).rgb;
  vec3 m = texture2D(tColor, vUv + vec2( 1.0,  1.0) * t).rgb;

  vec3 o = e * 0.125;
  o += (a + c + g + i) * 0.03125;
  o += (b + d + f + h) * 0.0625;
  o += (j + k + l + m) * 0.125;
  gl_FragColor = vec4(o, 1.0);
}`;

/* ---------------- 泛光升采样（3x3 tent，叠加） ---------------- */
const UP_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform vec2 uTexel;

void main() {
  vec2 t = uTexel;
  vec3 o = texture2D(tColor, vUv).rgb * 4.0;
  o += texture2D(tColor, vUv + vec2(-1.0,  0.0) * t).rgb * 2.0;
  o += texture2D(tColor, vUv + vec2( 1.0,  0.0) * t).rgb * 2.0;
  o += texture2D(tColor, vUv + vec2( 0.0, -1.0) * t).rgb * 2.0;
  o += texture2D(tColor, vUv + vec2( 0.0,  1.0) * t).rgb * 2.0;
  o += texture2D(tColor, vUv + vec2(-1.0, -1.0) * t).rgb;
  o += texture2D(tColor, vUv + vec2( 1.0, -1.0) * t).rgb;
  o += texture2D(tColor, vUv + vec2(-1.0,  1.0) * t).rgb;
  o += texture2D(tColor, vUv + vec2( 1.0,  1.0) * t).rgb;
  gl_FragColor = vec4(o / 16.0, 1.0);
}`;

/* ---------------- 横向变形光条 ---------------- */
const STREAK_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform vec2 uTexel;
uniform float uSpacing;

void main() {
  vec3 sum = vec3(0.0);
  float wsum = 0.0;
  for (int i = -6; i <= 6; i++) {
    float fi = float(i);
    if (i == 0) continue;
    float w = 1.0 - abs(fi) / 7.0;
    w = w * w;
    vec2 off = vec2(fi * uSpacing * uTexel.x, 0.0);
    vec3 s = texture2D(tColor, vUv + off).rgb;
    // 只取暖/蓝分离的横向拖影，压低绿色以免整体发灰
    sum += s * w;
    wsum += w;
  }
  vec3 base = texture2D(tColor, vUv).rgb;
  gl_FragColor = vec4(mix(base, sum / max(wsum, 0.0001), 0.85), 1.0);
}`;

/* ---------------- 合成 ---------------- */
const COMPOSITE_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;    // 全分辨率
uniform sampler2D tDof;      // 半分辨率散景
uniform sampler2D tBloom;
uniform sampler2D tStreak;
uniform sampler2D tDepth;

uniform vec2  uResolution;
uniform float uTime;
uniform float uExposure;
uniform float uContrast;
uniform float uSaturation;
uniform vec3  uLift;
uniform vec3  uGain;
uniform vec3  uGamma;
uniform vec3  uShadowTint;
uniform vec3  uHighlightTint;
uniform float uBloom;
uniform float uHalation;
uniform float uStreak;
uniform float uVignette;
uniform float uGrain;
uniform float uCA;
uniform float uSharpen;
uniform float uFocus;
uniform float uAperture;
uniform float uMaxCoc;
${COMMON}

vec3 aces(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

vec3 srgb(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float cocMask(vec2 uv) {
  float z = linearDepth(texture2D(tDepth, uv).x);
  float c = abs((z - uFocus) / max(z, 0.05) * uAperture);
  // 只有真正离焦才走散景：建筑本体必须保持锐，模糊只留给前景与远景
  return smoothstep(1.25, 3.2, c);
}

void main() {
  vec2 uv = vUv;
  vec2 d = uv - 0.5;

  // 轻微径向色差：越靠边越明显
  float ca = uCA * 0.0016 * dot(d, d);
  vec3 sharp;
  sharp.r = texture2D(tColor, uv + d * ca).r;
  sharp.g = texture2D(tColor, uv).g;
  sharp.b = texture2D(tColor, uv - d * ca).b;

  vec3 blurred = texture2D(tDof, uv).rgb;
  float m = cocMask(uv);
  vec3 col = mix(sharp, blurred, m);

  // 非锐化掩模：把被半分辨率合成吃掉的细节找回来（只在合焦区施加）
  vec2 tx = 1.0 / uResolution;
  vec3 around = texture2D(tColor, uv + vec2(tx.x, 0.0)).rgb
    + texture2D(tColor, uv - vec2(tx.x, 0.0)).rgb
    + texture2D(tColor, uv + vec2(0.0, tx.y)).rgb
    + texture2D(tColor, uv - vec2(0.0, tx.y)).rgb;
  col += (col - around * 0.25) * uSharpen * (1.0 - m);

  vec3 bloom = texture2D(tBloom, uv).rgb;
  vec3 streak = texture2D(tStreak, uv).rgb;

  col += bloom * uBloom;
  col += streak * uStreak * vec3(0.55, 0.72, 1.0);
  col += bloom * uHalation * vec3(1.0, 0.34, 0.16);

  col *= uExposure;
  col = (col - 0.18) * uContrast + 0.18;
  col = max(col, 0.0);

  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, uSaturation);

  col = aces(col);
  col = srgb(col);

  // ASC-CDL：提亮部 / 压暗部 / 通道错位，做出胶片色
  col = clamp(pow(col * uGain + uLift, uGamma), 0.0, 1.0);

  float l2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col += uShadowTint * pow(1.0 - l2, 3.0) * 0.10;
  col += uHighlightTint * pow(l2, 3.0) * 0.07;

  // 暗角
  float vig = 1.0 - uVignette * smoothstep(0.28, 0.95, length(d * vec2(1.0, 1.12)));
  col *= vig;

  // 颗粒：暗部更明显，像胶片而不是电视噪点
  float grain = hash12(gl_FragCoord.xy + fract(uTime) * 173.0) - 0.5;
  col += grain * uGrain * (0.55 + 0.45 * (1.0 - l2));

  col = clamp(col, 0.0, 1.0);
  // 抖动，消 banding
  col += (hash12(gl_FragCoord.xy * 1.37) - 0.5) / 255.0;

  gl_FragColor = vec4(col, 1.0);
}`;

class FullScreenPass {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geometry = new THREE.PlaneGeometry(2, 2);
    this.mesh = new THREE.Mesh(geometry, null);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this._uniforms = {};
  }

  material(fragmentShader, uniforms) {
    const material = new THREE.ShaderMaterial({
      vertexShader: FS_VERT,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    });
    this.mesh.material = material;
    return material;
  }

  draw(renderer, target, material) {
    if (material) this.mesh.material = material;
    renderer.setRenderTarget(target ?? null);
    renderer.render(this.scene, this.camera);
  }
}

export class FilmPipeline {
  constructor(renderer, options = {}) {
    this.renderer = renderer;
    this.samples = options.samples ?? 4;
    this.raw = typeof location !== 'undefined' && new URLSearchParams(location.search).has('raw');
    this.skip = new Set(
      ((typeof location !== 'undefined' && new URLSearchParams(location.search).get('skip')) || '')
        .split(',').filter(Boolean),
    );
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    this.black.needsUpdate = true;
    this.width = 1;
    this.height = 1;

    this.params = {
      exposure: 2.35,
      contrast: 1.13,
      saturation: 1.0,
      lift: [0.006, 0.011, 0.020],
      gain: [0.985, 1.0, 1.03],
      gamma: [1.0, 1.0, 1.0],
      shadowTint: [-0.05, 0.0, 0.075],
      highlightTint: [0.06, 0.025, -0.035],
      bloom: 0.52,
      bloomThreshold: 1.0,
      bloomKnee: 0.45,
      halation: 0.20,
      streak: 0.13,
      vignette: 0.46,
      grain: 0.020,
      ca: 0.42,
      sharpen: 0.55,
      dofFocus: 34,
      dofAperture: 5,
      dofMax: 9,
    };

    this.pass = new FullScreenPass();
    this._depthTexture = new THREE.DepthTexture(1, 1);
    this._depthTexture.type = THREE.UnsignedIntType;
    this._depthTexture.format = THREE.DepthFormat;
    this._depthTexture.minFilter = THREE.NearestFilter;
    this._depthTexture.magFilter = THREE.NearestFilter;

    this.targets = {};
    this._buildMaterials();
  }

  _buildMaterials() {
    const p = this.params;
    this.dofMat = this.pass.material(DOF_FRAG, {
      tColor: { value: null },
      tDepth: { value: null },
      uTexel: { value: new THREE.Vector2() },
      uFocus: { value: p.dofFocus },
      uAperture: { value: p.dofAperture },
      uMaxCoc: { value: p.dofMax },
      uResolution: { value: new THREE.Vector2() },
      uNear: { value: 0.5 },
      uFar: { value: 900 },
    });

    this.brightMat = this.pass.material(BRIGHT_FRAG, {
      tColor: { value: null },
      uThreshold: { value: p.bloomThreshold },
      uKnee: { value: p.bloomKnee },
    });

    this.downMat = this.pass.material(DOWN_FRAG, {
      tColor: { value: null },
      uTexel: { value: new THREE.Vector2() },
    });

    this.upMat = this.pass.material(UP_FRAG, {
      tColor: { value: null },
      uTexel: { value: new THREE.Vector2() },
    });
    this.upMat.blending = THREE.AdditiveBlending;
    this.upMat.transparent = true;

    this.streakMat = this.pass.material(STREAK_FRAG, {
      tColor: { value: null },
      uTexel: { value: new THREE.Vector2() },
      uSpacing: { value: 2.2 },
    });
    this.streakMat.blending = THREE.NoBlending;

    this.compositeMat = this.pass.material(COMPOSITE_FRAG, {
      tColor: { value: null },
      tDof: { value: null },
      tBloom: { value: null },
      tStreak: { value: null },
      tDepth: { value: this._depthTexture },
      uResolution: { value: new THREE.Vector2() },
      uTime: { value: 0 },
      uExposure: { value: p.exposure },
      uContrast: { value: p.contrast },
      uSaturation: { value: p.saturation },
      uLift: { value: new THREE.Vector3(...p.lift) },
      uGain: { value: new THREE.Vector3(...p.gain) },
      uGamma: { value: new THREE.Vector3(...p.gamma) },
      uShadowTint: { value: new THREE.Vector3(...p.shadowTint) },
      uHighlightTint: { value: new THREE.Vector3(...p.highlightTint) },
      uBloom: { value: p.bloom },
      uHalation: { value: p.halation },
      uStreak: { value: p.streak },
      uVignette: { value: p.vignette },
      uGrain: { value: p.grain },
      uCA: { value: p.ca },
      uSharpen: { value: p.sharpen },
      uFocus: { value: p.dofFocus },
      uAperture: { value: p.dofAperture },
      uMaxCoc: { value: p.dofMax },
      uNear: { value: 0.5 },
      uFar: { value: 900 },
    });
  }

  setCameraClip(near, far) {
    this.dofMat.uniforms.uNear.value = near;
    this.dofMat.uniforms.uFar.value = far;
    this.compositeMat.uniforms.uNear.value = near;
    this.compositeMat.uniforms.uFar.value = far;
  }

  setSize(width, height) {
    this.width = Math.max(2, Math.floor(width));
    this.height = Math.max(2, Math.floor(height));
    const w = this.width;
    const h = this.height;

    Object.values(this.targets).forEach((t) => t && t.dispose());
    this.targets = {};

    this.sceneRT = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      depthTexture: this._depthTexture,
      samples: this.samples,
    });
    this.sceneRT.texture.generateMipmaps = false;
    this._depthTexture.image.width = w;
    this._depthTexture.image.height = h;

    const halfW = Math.max(2, Math.floor(w / 2));
    const halfH = Math.max(2, Math.floor(h / 2));

    this.dofRT = this._target(halfW, halfH);
    this.brightRT = this._target(halfW, halfH);
    this.streakRT = this._target(halfW, halfH);

    this.mips = [];
    let mw = halfW;
    let mh = halfH;
    for (let i = 0; i < 6; i += 1) {
      mw = Math.max(2, Math.floor(mw / 2));
      mh = Math.max(2, Math.floor(mh / 2));
      this.mips.push(this._target(mw, mh));
      if (mw <= 4 || mh <= 4) break;
    }

    this.compositeMat.uniforms.uResolution.value.set(w, h);
  }

  _target(w, h) {
    const rt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
    rt.texture.generateMipmaps = false;
    return rt;
  }

  setFocus(distance) {
    this.params.dofFocus = distance;
    this.dofMat.uniforms.uFocus.value = distance;
    this.compositeMat.uniforms.uFocus.value = distance;
  }

  syncParams() {
    const p = this.params;
    const c = this.compositeMat.uniforms;
    c.uExposure.value = p.exposure;
    c.uContrast.value = p.contrast;
    c.uSaturation.value = p.saturation;
    c.uLift.value.set(...p.lift);
    c.uGain.value.set(...p.gain);
    c.uGamma.value.set(...p.gamma);
    c.uShadowTint.value.set(...p.shadowTint);
    c.uHighlightTint.value.set(...p.highlightTint);
    c.uBloom.value = p.bloom;
    c.uHalation.value = p.halation;
    c.uStreak.value = p.streak;
    c.uVignette.value = p.vignette;
    c.uGrain.value = p.grain;
    c.uCA.value = p.ca;
    c.uSharpen.value = p.sharpen;
    c.uAperture.value = p.dofAperture;
    c.uMaxCoc.value = p.dofMax;
    this.dofMat.uniforms.uAperture.value = p.dofAperture;
    this.dofMat.uniforms.uMaxCoc.value = p.dofMax;
    this.brightMat.uniforms.uThreshold.value = p.bloomThreshold;
    this.brightMat.uniforms.uKnee.value = p.bloomKnee;
  }

  render(scene, camera, time) {
    const r = this.renderer;
    if (this.raw) {
      r.setRenderTarget(null);
      r.render(scene, camera);
      return;
    }
    this.syncParams();

    r.setRenderTarget(this.sceneRT);
    r.clear();
    r.render(scene, camera);
    this.sceneStats = {
      triangles: r.info.render.triangles,
      calls: r.info.render.calls,
    };

    // 景深（1/2 分辨率）
    const du = this.dofMat.uniforms;
    du.tColor.value = this.sceneRT.texture;
    du.tDepth.value = this._depthTexture;
    du.uTexel.value.set(1 / this.width, 1 / this.height);
    du.uResolution.value.set(this.dofRT.width, this.dofRT.height);
    if (!this.skip.has('dof')) this.pass.draw(r, this.dofRT, this.dofMat);

    // 亮部
    this.brightMat.uniforms.tColor.value = this.sceneRT.texture;
    if (!this.skip.has('bloom')) {
      this.pass.draw(r, this.brightRT, this.brightMat);

      // 泛光 mip 链
      let source = this.brightRT;
      for (let i = 0; i < this.mips.length; i += 1) {
        this.downMat.uniforms.tColor.value = source.texture;
        this.downMat.uniforms.uTexel.value.set(1 / source.width, 1 / source.height);
        this.pass.draw(r, this.mips[i], this.downMat);
        source = this.mips[i];
      }
      for (let i = this.mips.length - 1; i > 0; i -= 1) {
        const src = this.mips[i];
        const dst = this.mips[i - 1];
        this.upMat.uniforms.tColor.value = src.texture;
        this.upMat.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
        this.pass.draw(r, dst, this.upMat);
      }
    }

    // 横向光条
    if (!this.skip.has('streak')) {
      this.streakMat.uniforms.tColor.value = this.brightRT.texture;
      this.streakMat.uniforms.uTexel.value.set(1 / this.streakRT.width, 1 / this.streakRT.height);
      this.pass.draw(r, this.streakRT, this.streakMat);
    }

    // 合成到屏幕
    const cu = this.compositeMat.uniforms;
    cu.tColor.value = this.sceneRT.texture;
    cu.tDof.value = this.skip.has('dof') ? this.sceneRT.texture : this.dofRT.texture;
    cu.tBloom.value = this.skip.has('bloom') ? this.black : this.mips[0].texture;
    cu.tStreak.value = this.skip.has('streak') ? this.black : this.streakRT.texture;
    cu.tDepth.value = this._depthTexture;
    cu.uTime.value = time;
    this.pass.draw(r, null, this.compositeMat);
  }

  dispose() {
    Object.values(this.targets).forEach((t) => t && t.dispose());
    this.sceneRT?.dispose();
    this._depthTexture.dispose();
    Object.values(this.targets).forEach((t) => t && t.dispose());
  }
}