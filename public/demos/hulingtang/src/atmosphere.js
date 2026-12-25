// atmosphere.js — 天、雾、真气、浮尘。
// 天是自写的全屏 shader：星、月、云带；云被月光从背后打亮，这是夜戏的动机光。

import * as THREE from 'three';

const SKY_VERT = /* glsl */`
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const SKY_FRAG = /* glsl */`
precision highp float;
varying vec3 vWorld;

uniform vec3  uZenith;
uniform vec3  uHorizon;
uniform vec3  uGround;
uniform vec3  uMoonColor;
uniform vec3  uMoonDir;
uniform float uTime;
uniform float uStarAmount;
uniform float uCloudAmount;
uniform float uBodyInner;
uniform float uBodyOuter;
uniform float uBodyIntensity;
uniform float uHaloIntensity;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.07;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 dir = normalize(vWorld);
  float h = dir.y;

  // 天空渐变：地平线暖、天顶冷
  float t = pow(clamp(h, 0.0, 1.0), 0.52);
  vec3 col = mix(uHorizon, uZenith, t);
  col = mix(col, uGround, smoothstep(0.02, -0.16, h));

  float md = clamp(dot(dir, uMoonDir), 0.0, 1.0);

  // 日月：本体 + 两层晕（同一段代码，夜是月、昼是日）
  float disc = smoothstep(uBodyOuter, uBodyInner, md);
  float mare = fbm(dir.xz / max(dir.y, 0.05) * 2.6);
  vec3 bodyCol = mix(uMoonColor * 0.62, uMoonColor * 1.02, mare);
  float halo = pow(md, 320.0) * 0.40 + pow(md, 34.0) * 0.05;
  col += bodyCol * disc * uBodyIntensity;
  col += uMoonColor * halo * uHaloIntensity;
  // 贴近地平线的一层大气辉光
  col += uMoonColor * pow(clamp(md, 0.0, 1.0), 6.0) * 0.10 * uHaloIntensity;

  // 星
  if (h > -0.02) {
    vec2 sph = vec2(atan(dir.z, dir.x) * 2.6, asin(clamp(dir.y, -1.0, 1.0)) * 4.4);
    vec2 cell = floor(sph * 26.0);
    vec2 f = fract(sph * 26.0);
    float r = hash(cell);
    float star = step(0.986, r) * smoothstep(0.36, 0.0, length(f - 0.5));
    float twinkle = 0.55 + 0.45 * sin(uTime * 2.1 + r * 40.0);
    col += vec3(0.72, 0.82, 1.0) * star * twinkle * uStarAmount * smoothstep(-0.02, 0.22, h);
  }

  // 云带：被月光从背后照亮
  if (h > 0.0) {
    vec2 cp = dir.xz / (h + 0.16) * 0.55;
    float cloud = fbm(cp * 1.5 + vec2(uTime * 0.004, uTime * 0.0016));
    cloud = smoothstep(0.46, 0.86, cloud);
    float silver = pow(md, 6.0) * 0.9 + 0.12;
    vec3 cloudCol = mix(uHorizon * 0.5, uMoonColor * 1.5, silver);
    col = mix(col, cloudCol, cloud * uCloudAmount * smoothstep(0.0, 0.18, h));
  }

  // 地平线以下压暗
  col *= mix(1.0, 0.35, smoothstep(0.0, -0.35, h));

  gl_FragColor = vec4(col, 1.0);
}`;

export function createSky() {
  const moonDir = new THREE.Vector3(-0.58, 0.40, -0.71).normalize();
  const uniforms = {
    uZenith: { value: new THREE.Color(0x121d30) },
    uHorizon: { value: new THREE.Color(0x402c34) },
    uGround: { value: new THREE.Color(0x0b0a0d) },
    uMoonColor: { value: new THREE.Color(0xf2e6cf) },
    uMoonDir: { value: moonDir },
    uTime: { value: 0 },
    uStarAmount: { value: 0.22 },
    uCloudAmount: { value: 0.72 },
    uBodyInner: { value: 0.99982 },
    uBodyOuter: { value: 0.99958 },
    uBodyIntensity: { value: 2.4 },
    uHaloIntensity: { value: 0.55 },
  };
  const material = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), material);
  mesh.name = 'sky';
  mesh.frustumCulled = false;
  return { mesh, uniforms, moonDir, material };
}

export function createEnvironment(renderer, skyMesh) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const scene = new THREE.Scene();
  const clone = new THREE.Mesh(skyMesh.geometry, skyMesh.material.clone());
  clone.material.side = THREE.BackSide;
  scene.add(clone);
  // 环境里加一点地面反射色，避免下半球纯黑
  const ground = new THREE.Mesh(
    new THREE.SphereGeometry(880, 24, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x14100f, side: THREE.BackSide }),
  );
  scene.add(ground);
  const target = pmrem.fromScene(scene, 0.04);
  pmrem.dispose();
  return target.texture;
}

/* ---------------- 雾 ---------------- */

const MIST_VERT = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const MIST_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tMap;
uniform vec3 uColor;
uniform float uOpacity;
uniform float uTime;
uniform vec2 uScroll;
varying vec2 vUv;

void main() {
  vec2 uv = vUv + uScroll * uTime;
  vec4 a = texture2D(tMap, uv);
  vec4 b = texture2D(tMap, uv * 1.7 + vec2(0.31, 0.17));
  float alpha = a.a * 0.72 + b.a * 0.28;
  alpha *= smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
  gl_FragColor = vec4(uColor, alpha * uOpacity);
}`;

export function createMist(texture, { count = 14, color = 0x8b818f } = {}) {
  const group = new THREE.Group();
  group.name = 'mist';
  const material = new THREE.ShaderMaterial({
    vertexShader: MIST_VERT,
    fragmentShader: MIST_FRAG,
    uniforms: {
      tMap: { value: texture },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: 0.145 },
      uTime: { value: 0 },
      uScroll: { value: new THREE.Vector2(0.004, 0.001) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });

  const layers = [];
  for (let i = 0; i < count; i += 1) {
    const w = 90 + Math.random() * 90;
    const h = 12 + Math.random() * 16;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.position.set(
      (Math.random() - 0.5) * 150,
      -4 + Math.random() * 8,
      Math.random() < 0.55 ? -46 - Math.random() * 70 : 46 + Math.random() * 60,
    );
    mesh.rotation.y = Math.random() * 0.5 - 0.25;
    mesh.renderOrder = 3;
    mesh.userData.baseY = mesh.position.y;
    mesh.userData.speed = 0.02 + Math.random() * 0.04;
    group.add(mesh);
    layers.push(mesh);
  }
  group.userData.layers = layers;
  group.userData.material = material;
  return group;
}

/* ---------------- 真气 ---------------- */

const QI_VERT = /* glsl */`
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vViewDir;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - world.xyz);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const QI_FRAG = /* glsl */`
precision highp float;
uniform vec3 uColor;
uniform float uTime;
uniform float uOpacity;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vViewDir;

void main() {
  float edge = pow(1.0 - abs(dot(normalize(vNormalW), normalize(vViewDir))), 1.4);
  float flow = sin(vUv.x * 26.0 - uTime * 2.2 + sin(vUv.x * 9.0) * 2.0) * 0.5 + 0.5;
  float ends = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
  float a = edge * (0.45 + 0.55 * flow) * ends * uOpacity;
  gl_FragColor = vec4(uColor * (0.7 + 1.4 * flow), a);
}`;

export function createQi(curves, { color = 0x6fe8b4, opacity = 0.42 } = {}) {
  const group = new THREE.Group();
  group.name = 'qi';
  const material = new THREE.ShaderMaterial({
    vertexShader: QI_VERT,
    fragmentShader: QI_FRAG,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uTime: { value: 0 },
      uOpacity: { value: opacity },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  for (const curve of curves) {
    const geometry = new THREE.TubeGeometry(curve, 128, 0.085, 8, false);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 5;
    group.add(mesh);
  }
  group.userData.material = material;
  return group;
}

/* ---------------- 浮尘 ---------------- */

const MOTE_VERT = /* glsl */`
attribute float aScale;
attribute float aPhase;
uniform float uTime;
uniform float uFrozen;
varying float vAlpha;
void main() {
  vec3 p = position;
  float t = uTime * (1.0 - uFrozen * 0.88);
  p.y += sin(t * 0.4 + aPhase) * 1.6 + mod(t * 0.22 + aPhase, 9.0);
  p.x += sin(t * 0.23 + aPhase * 2.1) * 1.2;
  p.z += cos(t * 0.19 + aPhase * 1.3) * 1.2;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = aScale * 90.0 / max(-mv.z, 1.0);
  vAlpha = smoothstep(120.0, 8.0, -mv.z) * (0.35 + 0.65 * abs(sin(t * 0.7 + aPhase)));
  gl_Position = projectionMatrix * mv;
}`;

const MOTE_FRAG = /* glsl */`
precision highp float;
uniform vec3 uColor;
varying float vAlpha;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d);
  if (r > 0.5) discard;
  float a = pow(1.0 - r * 2.0, 2.2);
  gl_FragColor = vec4(uColor, a * vAlpha * 0.85);
}`;

export function createMotes(count, { color = 0xbfe6c9, spread = 60, height = 14 } = {}) {
  const positions = new Float32Array(count * 3);
  const scales = new Float32Array(count);
  const phases = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * spread;
    positions[i * 3 + 1] = Math.random() * height;
    positions[i * 3 + 2] = (Math.random() - 0.5) * spread + 6;
    scales[i] = 0.3 + Math.random() * 0.75;
    phases[i] = Math.random() * 6.283;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const material = new THREE.ShaderMaterial({
    vertexShader: MOTE_VERT,
    fragmentShader: MOTE_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uFrozen: { value: 0 },
      uColor: { value: new THREE.Color(color) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 6;
  return points;
}

/* ---------------- 镜池水面 ---------------- */

const WATER_VERT = /* glsl */`
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

/**
 * 水面：反射由一张动态法线的环境采样近似，加上月光反光带与水汽。
 * （真实的平面反射要再渲一遍场景，软件渲染下代价过高，这里用正弦扰动 + 菲涅耳。）
 */
export function createWater({ width, depth, color = 0x0d1418 }) {
  const material = new THREE.ShaderMaterial({
    vertexShader: WATER_VERT,
    fragmentShader: /* glsl */`
precision highp float;
varying vec2 vUv;
varying vec3 vWorld;
uniform vec3 uColor;
uniform vec3 uSkyColor;
uniform vec3 uMoonDir;
uniform float uTime;
uniform vec3 uReflect;
uniform float uFrost;
uniform sampler2D tNoise;

void main() {
  vec2 p = vUv * vec2(6.0, 3.0);
  float rippleScale = mix(1.0, 0.15, uFrost);
  float n1 = texture2D(tNoise, p * 0.18 + vec2(uTime * 0.010, uTime * 0.006)).r;
  float n2 = texture2D(tNoise, p * 0.42 - vec2(uTime * 0.016, uTime * 0.004)).r;
  vec2 ripple = vec2(n1 - 0.5, n2 - 0.5) * 0.55 * rippleScale;

  vec3 viewDir = normalize(cameraPosition - vWorld);
  vec3 n = normalize(vec3(ripple.x * 0.16, 1.0, ripple.y * 0.16));
  float fres = pow(1.0 - max(dot(n, viewDir), 0.0), 2.6);

  vec3 refl = uSkyColor * (0.5 + 0.5 * fres);
  vec3 r = reflect(-viewDir, n);
  float md = pow(max(dot(r, uMoonDir), 0.0), 60.0);
  refl += vec3(1.0, 0.94, 0.82) * md * 2.4;

  vec3 col = mix(uColor, refl, 0.35 + 0.5 * fres);
  col += uReflect * 0.35;
  // 结冰：高光变钝，整体发灰白
  col = mix(col, vec3(0.52, 0.56, 0.60) * (0.55 + 0.45 * fres), uFrost * 0.7);
  gl_FragColor = vec4(col, 1.0);
}`,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uSkyColor: { value: new THREE.Color(0x2a3446) },
      uMoonDir: { value: new THREE.Vector3(-0.58, 0.40, -0.71).normalize() },
      uTime: { value: 0 },
      uReflect: { value: new THREE.Color(0x1a1418) },
      uFrost: { value: 0 },
      tNoise: { value: null },
    },
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth, 1, 1), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = false;
  return mesh;
}