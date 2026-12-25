// nature.js — 地形、樱林、落樱、远山。
// 树是递归的锥形枝，花是看向相机的粒子卡：这样树冠不会是“多面体球”，
// 近看有花瓣结构，远看是柔和的团块。

import * as THREE from 'three';
import { box, heightfield, merge, taperedTube } from './lib/geo.js';

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* ---------------- 地形 ---------------- */

/** 山肩草甸：台地之外平缓起伏，再远交给雾与远山。 */
export function terrainHeight(x, z) {
  const dx = Math.max(0, Math.abs(x) - 30);
  const dz = Math.max(0, z - 32, -z - 34);
  const d = Math.hypot(dx, dz);
  const flat = 1 - smoothstep(0, 14, d);
  const n = 1.7 * Math.sin(x * 0.031 + 1.1) * Math.cos(z * 0.027 - 0.4)
    + 1.15 * Math.sin(x * 0.072 + 0.6) * Math.sin(z * 0.061 + 1.9);
  return -1.9 + n * (1 - flat);
}

export function groundY(x, z) {
  // 台基范围内取 0，之外跟随草甸
  if (Math.abs(x) < 24.6 && z < 30.2 && z > -25.6) return 0;
  if (z > 30.2 && Math.abs(x) < 7.6) return 0; // 台阶本身
  return terrainHeight(x, z);
}

export function buildTerrain(B) {
  const size = 520;
  const seg = 112;
  const geometry = heightfield(size, size, seg, seg, (x, z) => terrainHeight(x, z) - 0.06, 0.05);
  B.add('moss', geometry, null);

  // 台阶下的坡道：让千级阶落在实体上，而不是悬在草甸上
  const z0 = 30.2;
  const z1 = 68;
  const yTop = -1.86;
  const yBottom = -15.6;
  const len = Math.hypot(z1 - z0, yTop - yBottom);
  // R_x 正角让 +Z 方向下沉；写反了坡道会翻上来盖住台阶
  const angle = Math.atan2(yTop - yBottom, z1 - z0);
  const ramp = box(15.4, 1.4, len, 0.4);
  const m = new THREE.Matrix4().makeTranslation(0, (yTop + yBottom) / 2 - 0.9, (z0 + z1) / 2)
    .multiply(new THREE.Matrix4().makeRotationX(angle));
  B.add('stone', ramp, m);

  // 坡道两侧的挡土墙：按台阶下滑逐段下落
  const steps = 14;
  for (let i = 0; i < steps; i += 1) {
    const t = (i + 0.5) / steps;
    const z = z0 + (z1 - z0) * t;
    const y = yTop + (yBottom - yTop) * t;
    const drop = Math.max(0.6, terrainHeight(9, z) - y + 2.2);
    for (const sx of [-1, 1]) {
      B.add('stone', box(0.7, drop + 1.4, (z1 - z0) / steps + 0.05, 0.5),
        new THREE.Matrix4().makeTranslation(sx * 7.9, y - 0.2 - drop / 2 + 0.7, z));
    }
  }

  // 台地之外散落的石头
  const rng = makeRng(5150);
  for (let i = 0; i < 26; i += 1) {
    const a = rng() * Math.PI * 2;
    const r = 30 + rng() * 40;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r * 0.8 + 4;
    if (Math.abs(x) < 27 && z < 31 && z > -26) continue;
    if (z > 30 && Math.abs(x) < 9) continue;
    const y = terrainHeight(x, z);
    const s = 0.5 + rng() * 1.9;
    const rock = new THREE.IcosahedronGeometry(s, 0);
    rock.scale(1, 0.62 + rng() * 0.3, 0.9);
    B.add('stone', rock, new THREE.Matrix4().makeTranslation(x, y + s * 0.28, z)
      .multiply(new THREE.Matrix4().makeRotationY(rng() * 6.28)));
  }
}

/* ---------------- 樱树 ---------------- */

function growTree(rng, base, scale, depth, out, blossoms, opts) {
  const { x, z, y = 0 } = base;
  const trunkH = (2.1 + rng() * 1.1) * scale;

  function limb(start, dir, length, radius, level) {
    const segments = Math.max(2, 4 - Math.floor(level / 2));
    const pts = [start.clone()];
    const step = length / segments;
    const d = dir.clone();
    for (let i = 0; i < segments; i += 1) {
      // 枝条自然下垂一点，再向外张开
      d.x += (rng() - 0.5) * 0.34;
      d.z += (rng() - 0.5) * 0.34;
      d.y -= 0.07 + level * 0.035;
      d.normalize();
      const p = pts[i].clone().addScaledVector(d, step);
      pts.push(p);
    }
    const r1 = radius * (1 - 0.42 / (level + 1)) * (0.72 + rng() * 0.12);
    out.push(taperedTube(pts, radius, Math.max(0.012, r1), 5));

    const tip = pts[pts.length - 1];
    if (level >= 2) {
      const count = Math.round((opts.blossomsPerTip ?? 7) * 1.7 * (1.2 - level * 0.12));
      for (let i = 0; i < count; i += 1) {
        const r = (0.16 + rng() * 0.46) * scale;
        blossoms.push({
          x: tip.x + (rng() - 0.5) * r * 1.6,
          y: tip.y + (rng() - 0.4) * r * 1.1,
          z: tip.z + (rng() - 0.5) * r * 1.6,
          s: (0.055 + rng() * 0.085) * scale,
          phase: rng() * 6.283,
          tint: rng(),
        });
      }
    }
    if (level >= 4) return;

    const childCount = level === 0 ? 3 : level === 1 ? 3 : 2;
    for (let c = 0; c < childCount; c += 1) {
      const spread = 0.55 + rng() * 0.5;
      const a = rng() * Math.PI * 2;
      const nd = new THREE.Vector2(d.x, d.z);
      if (nd.lengthSq() < 0.01) nd.set(0.4, 0.4);
      nd.normalize();
      const tang = new THREE.Vector3(-nd.y, 0, nd.x);
      const dir2 = d.clone()
        .multiplyScalar(0.55)
        .addScaledVector(tang, (rng() - 0.5) * 1.5 * spread)
        .addScaledVector(new THREE.Vector3(nd.x, 0, nd.y), 0.5 + rng() * 0.4)
        .add(new THREE.Vector3(0, 0.28 + rng() * 0.3, 0))
        .normalize();
      const length2 = length * (0.56 + rng() * 0.16);
      limb(tip.clone().addScaledVector(d, -length * 0.1), dir2, length2, r1 * 0.94, level + 1);
    }
  }

  const dir0 = new THREE.Vector3((rng() - 0.5) * 0.20, 1, (rng() - 0.5) * 0.20).normalize();
  limb(new THREE.Vector3(x, y + 0.05, z), dir0, trunkH, (0.20 + rng() * 0.07) * scale, 0);
}

export function buildTree(builder, { x, y = 0, z, scale = 1, seed = 1, blossomsPerTip = 7 }) {
  const rng = makeRng(seed);
  const geoms = [];
  const blossoms = [];
  growTree(rng, { x, y, z }, scale, 0, geoms, blossoms, { blossomsPerTip });
  const merged = merge(geoms);
  if (merged) builder.add('bark', merged, null);
  return blossoms;
}

/** 樱林布点：庭心留空，树长在两翼与山肩上。 */
export function treeLayout() {
  const rng = makeRng(20261023);
  const list = [];
  const avoid = [
    { x: 0, z: -10, r: 17 }, { x: 0, z: 33.2, r: 11 },
    { x: 0, z: 11.2, r: 9.5 }, { x: 0, z: 24, r: 5 },
    { x: 21.5, z: -6, r: 11 }, { x: -21.5, z: -6, r: 11 },
    { x: 0, z: 44, r: 12 }, { x: 0, z: 60, r: 16 },
    { x: 14.5, z: 4, r: 5.5 }, { x: -14.5, z: 4, r: 5.5 },
    // 机位前后留空：镜头前面不要长出树冠
    { x: 11.5, z: 30.5, r: 15 }, { x: -12.4, z: 21, r: 13 },
    { x: 0.6, z: 26, r: 12 }, { x: 4, z: 22, r: 12 },
    { x: 0, z: 17, r: 9 },
  ];
  const tryPlace = (minX, maxX, minZ, maxZ, target, scaleMin, scaleMax) => {
    let guard = 0;
    while (list.length < target && guard < 4000) {
      guard += 1;
      const x = minX + rng() * (maxX - minX);
      const z = minZ + rng() * (maxZ - minZ);
      let ok = true;
      for (const a of avoid) {
        if (Math.hypot(x - a.x, z - a.z) < a.r) { ok = false; break; }
      }
      for (const t of list) {
        if (Math.hypot(x - t.x, z - t.z) < 5.2) { ok = false; break; }
      }
      if (!ok) continue;
      list.push({
        x, z, y: groundY(x, z),
        scale: scaleMin + rng() * (scaleMax - scaleMin),
        seed: Math.floor(rng() * 1e9),
      });
    }
  };
  // 台地上、正殿两侧的樱林
  tryPlace(-24.6, -16.8, -8, 27, 19, 0.9, 1.5);
  tryPlace(16.8, 24.6, -8, 27, 19, 0.9, 1.5);
  // 台地之外的山肩
  tryPlace(-58, -27, -34, 34, 28, 0.8, 1.5);
  tryPlace(27, 58, -34, 34, 28, 0.8, 1.5);
  // 千级阶两侧
  tryPlace(-56, -9, 36, 95, 20, 0.7, 1.3);
  tryPlace(9, 56, 36, 95, 20, 0.7, 1.3);
  // 正殿背后的山脊
  tryPlace(-52, 52, -72, -32, 26, 0.9, 1.6);
  return list;
}

/* ---------------- 花瓣（实例化卡片） ---------------- */

const BLOSSOM_VERT = /* glsl */`
precision highp float;
attribute vec3 aOffset;
attribute vec3 aParams; // scale, phase, tint
uniform float uTime;
uniform float uFrozen;
uniform vec3 uWind;
uniform float uScale;
uniform float uKeep;
varying vec2 vUv;
varying float vTint;
varying float vShade;

void main() {
  vUv = uv;
  vTint = aParams.z;

  float rnd = fract(sin(aParams.y * 12.9898 + aParams.z * 78.233) * 43758.5453);
  if (rnd > uKeep) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }

  float phase = aParams.y;
  float t = uTime * (1.0 - uFrozen * 0.9);
  float sway = sin(t * 0.9 + phase) * 0.5 + sin(t * 1.7 + phase * 1.7) * 0.22;

  vec3 p = aOffset;
  p.xz += uWind.xz * sway * 0.09;
  p.y += sway * 0.045;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);

  float ang = phase * 2.0 + sin(t * 0.6 + phase) * 0.35;
  float cs = cos(ang);
  float sn = sin(ang);
  vec2 q = position.xy * aParams.x * uScale;
  q = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs);
  mv.xy += q;

  // 树冠上方更亮：月光从上方来
  float h = clamp((aOffset.y - 1.0) / 7.0, 0.0, 1.0);
  vShade = 0.30 + 0.85 * h;

  gl_Position = projectionMatrix * mv;
}`;

const BLOSSOM_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tMap;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uLight;
uniform float uOpacity;
varying vec2 vUv;
varying float vTint;
varying float vShade;

void main() {
  vec4 tex = texture2D(tMap, vUv);
  if (tex.a < 0.38) discard;
  vec3 col = mix(uColorA, uColorB, vTint);
  col *= vShade;
  col += uLight * 0.16 * vShade;
  gl_FragColor = vec4(col, 1.0);
}`;

export function createBlossoms(positions, texture, { wind = new THREE.Vector3(0.3, 0, 0.15) } = {}) {
  const count = positions.length;
  const base = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = base.index;
  geometry.attributes.position = base.attributes.position;
  geometry.attributes.uv = base.attributes.uv;

  const offsets = new Float32Array(count * 3);
  const params = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const b = positions[i];
    offsets[i * 3] = b.x;
    offsets[i * 3 + 1] = b.y;
    offsets[i * 3 + 2] = b.z;
    params[i * 3] = b.s * 1.9;
    params[i * 3 + 1] = b.phase;
    params[i * 3 + 2] = b.tint;
  }
  geometry.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
  geometry.setAttribute('aParams', new THREE.InstancedBufferAttribute(params, 3));
  geometry.instanceCount = count;

  const material = new THREE.ShaderMaterial({
    vertexShader: BLOSSOM_VERT,
    fragmentShader: BLOSSOM_FRAG,
    uniforms: {
      tMap: { value: texture },
      uTime: { value: 0 },
      uFrozen: { value: 0 },
      uWind: { value: wind },
      uScale: { value: 1 },
      uKeep: { value: 1 },
      uColorA: { value: new THREE.Color(0xe2bfc9) },
      uColorB: { value: new THREE.Color(0xc294a4) },
      uLight: { value: new THREE.Color(0x6d7fa8) },
      uOpacity: { value: 0.92 },
    },
    transparent: false,
    alphaTest: 0.38,
    depthWrite: true,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  // 换季时只改 uniform 与贴图，不重建实例
  mesh.userData.setLook = ({ map, colorA, colorB, scale, keep, light }) => {
    if (map) material.uniforms.tMap.value = map;
    if (colorA !== undefined) material.uniforms.uColorA.value.setHex(colorA);
    if (colorB !== undefined) material.uniforms.uColorB.value.setHex(colorB);
    if (scale !== undefined) material.uniforms.uScale.value = scale;
    if (keep !== undefined) material.uniforms.uKeep.value = keep;
    if (light !== undefined) material.uniforms.uLight.value.setHex(light);
    material.alphaTest = 0.38;
  };
  return mesh;
}

/* ---------------- 落樱 ---------------- */

const PETAL_VERT = /* glsl */`
precision highp float;
attribute vec3 aOffset;
attribute vec4 aParams; // scale, phase, spin, speed
uniform float uTime;
uniform float uFrozen;
uniform vec3 uWind;
uniform float uRange;
uniform float uSize;
uniform float uSpeed;
varying vec2 vUv;
varying float vTilt;

void main() {
  vUv = uv;
  float t = uTime * uSpeed * (1.0 - uFrozen * 0.94);

  vec3 p = aOffset;
  float drift = mod(p.y - t * aParams.w * 1.6, uRange);
  p.y = drift - uRange * 0.35;

  float swing = sin(t * 0.55 + aParams.y) * (1.6 + aParams.x * 1.2);
  float swing2 = cos(t * 0.37 + aParams.y * 1.7) * (1.2 + aParams.x);
  p.x += swing + uWind.x * sin(t * 0.2 + aParams.y) * 2.4;
  p.z += swing2 + uWind.z * cos(t * 0.17 + aParams.y) * 2.4;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);

  float ang = aParams.z + t * (0.8 + aParams.z * 0.4);
  float cs = cos(ang);
  float sn = sin(ang);
  vec2 q = position.xy * aParams.x * uSize;
  q = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs);
  mv.xy += q;

  vTilt = sin(t * 1.3 + aParams.y) * 0.5 + 0.5;
  gl_Position = projectionMatrix * mv;
}`;

const PETAL_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tMap;
uniform vec3 uLight;
uniform vec3 uColor;
varying vec2 vUv;
varying float vTilt;

void main() {
  vec4 tex = texture2D(tMap, vUv);
  if (tex.a < 0.18) discard;
  vec3 col = tex.rgb * uColor * mix(0.55, 1.18, vTilt);
  col += uLight * 0.18;
  gl_FragColor = vec4(col, tex.a * 0.95);
}`;

export function createPetals(count, texture, { range = 26, spread = 46, color = 0xffffff, size = 1, speed = 1 } = {}) {
  const rng = makeRng(77123);
  const base = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = base.index;
  geometry.attributes.position = base.attributes.position;
  geometry.attributes.uv = base.attributes.uv;

  const offsets = new Float32Array(count * 3);
  const params = new Float32Array(count * 4);
  for (let i = 0; i < count; i += 1) {
    offsets[i * 3] = (rng() - 0.5) * spread;
    offsets[i * 3 + 1] = rng() * range;
    offsets[i * 3 + 2] = (rng() - 0.5) * spread + 4;
    params[i * 4] = 0.052 + rng() * 0.062;
    params[i * 4 + 1] = rng() * 6.283;
    params[i * 4 + 2] = rng() * 6.283;
    params[i * 4 + 3] = 0.5 + rng() * 0.9;
  }
  geometry.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
  geometry.setAttribute('aParams', new THREE.InstancedBufferAttribute(params, 4));
  geometry.instanceCount = count;

  const material = new THREE.ShaderMaterial({
    vertexShader: PETAL_VERT,
    fragmentShader: PETAL_FRAG,
    uniforms: {
      tMap: { value: texture },
      uTime: { value: 0 },
      uFrozen: { value: 0 },
      uWind: { value: new THREE.Vector3(0.4, 0, 0.2) },
      uRange: { value: range },
      uLight: { value: new THREE.Color(0xa8bcdd) },
      uColor: { value: new THREE.Color(color) },
      uSize: { value: size },
      uSpeed: { value: speed },
    },
    transparent: true,
    alphaTest: 0.18,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

/* ---------------- 雪 ---------------- */

export function createSnowfall(count, texture, { range = 40, spread = 70 } = {}) {
  const mesh = createPetals(count, texture, { range, spread, color: 0xeaf2ff, size: 1.3, speed: 0.55 });
  mesh.name = 'snowfall';
  mesh.renderOrder = 5;
  return mesh;
}

/* ---------------- 萤火 ---------------- */

const FIREFLY_VERT = /* glsl */`
attribute float aPhase;
attribute float aScale;
uniform float uTime;
uniform float uFrozen;
varying float vAlpha;
void main() {
  float t = uTime * (1.0 - uFrozen * 0.85);
  vec3 p = position;
  p.x += sin(t * 0.33 + aPhase) * 1.4 + sin(t * 0.11 + aPhase * 2.3) * 2.4;
  p.y += sin(t * 0.47 + aPhase * 1.7) * 0.9;
  p.z += cos(t * 0.27 + aPhase * 1.3) * 1.4;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = aScale * 130.0 / max(-mv.z, 1.0);
  float blink = pow(max(sin(t * 0.9 + aPhase * 3.1), 0.0), 3.0);
  vAlpha = blink * smoothstep(90.0, 6.0, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;

const FIREFLY_FRAG = /* glsl */`
precision highp float;
uniform vec3 uColor;
varying float vAlpha;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d);
  if (r > 0.5) discard;
  float a = pow(1.0 - r * 2.0, 2.6);
  gl_FragColor = vec4(uColor * (1.0 + a), a * vAlpha);
}`;

export function createFireflies(count, { color = 0xbdf08a, spread = 44, height = 7 } = {}) {
  const rng = makeRng(9182);
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const scales = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (rng() - 0.5) * spread;
    positions[i * 3 + 1] = 0.6 + rng() * height;
    positions[i * 3 + 2] = (rng() - 0.5) * spread + 6;
    phases[i] = rng() * 6.283;
    scales[i] = 0.35 + rng() * 0.9;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));

  const material = new THREE.ShaderMaterial({
    vertexShader: FIREFLY_VERT,
    fragmentShader: FIREFLY_FRAG,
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
  points.name = 'fireflies';
  return points;
}

/* ---------------- 落花铺地 ---------------- */

export function createCarpet(count, texture, { color = 0xe9c6d0 } = {}) {
  const rng = makeRng(5511);
  const geometry = new THREE.PlaneGeometry(1, 1);
  geometry.rotateX(-Math.PI / 2);

  const material = new THREE.MeshStandardMaterial({
    map: texture,
    color,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.9,
    metalness: 0,
  });

  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i += 1) {
    const inPool = rng() < 0.28;
    let x;
    let z;
    if (inPool) {
      x = (rng() - 0.5) * 13.0;
      z = 8.2 + rng() * 5.6;
    } else {
      x = (rng() - 0.5) * 40;
      z = -6 + rng() * 34;
      // 避开正殿内部与配殿
      if (Math.abs(x) < 15 && z < -0.5) { x += Math.sign(x || 1) * 16; }
    }
    const y = inPool ? 0.30 : 0.012;
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    const s = 0.14 + rng() * 0.18;
    dummy.scale.set(s, 1, s * (0.8 + rng() * 0.5));
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.receiveShadow = true;
  mesh.name = 'carpet';
  mesh.frustumCulled = false;
  return mesh;
}

/* ---------------- 积雪 ---------------- */

/**
 * 从已合并的建筑网格里，挑出朝上的三角面，沿法线抬起一点，做成一层雪。
 * 屋脊、瓦面、台面、草甸都会盖上，朝下的檐底不会。
 */
export function buildSnowCaps(meshes, { lift = 0.055, minNormalY = 0.55 } = {}) {
  const keys = new Set(['tile', 'ridge', 'marble', 'stone', 'paving', 'moss', 'wood', 'woodDark']);
  const positions = [];
  const normals = [];
  const colors = [];
  const p = new THREE.Vector3();

  for (const mesh of meshes) {
    if (!keys.has(mesh.name)) continue;
    const geometry = mesh.geometry;
    const pos = geometry.attributes.position;
    const nor = geometry.attributes.normal;
    if (!pos || !nor) continue;
    for (let i = 0; i < pos.count; i += 3) {
      const ny = (nor.getY(i) + nor.getY(i + 1) + nor.getY(i + 2)) / 3;
      if (ny < minNormalY) continue;
      for (let k = 0; k < 3; k += 1) {
        const idx = i + k;
        p.set(pos.getX(idx), pos.getY(idx), pos.getZ(idx));
        positions.push(
          p.x + nor.getX(idx) * lift,
          p.y + nor.getY(idx) * lift,
          p.z + nor.getZ(idx) * lift,
        );
        normals.push(nor.getX(idx), nor.getY(idx), nor.getZ(idx));
        const n = 0.80 + 0.20 * Math.sin(p.x * 0.63 + p.z * 0.41);
        colors.push(n * 0.98, n * 0.995, n);
      }
    }
  }

  if (positions.length === 0) return null;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

export function createRidge({ z, height, width, seed, roughness = 1, color = 0x1a2230 }) {
  const rng = makeRng(seed);
  const seg = 64;
  const positions = [];
  const indices = [];
  const heights = [];
  let h = 0;
  for (let i = 0; i <= seg; i += 1) {
    h += (rng() - 0.5) * roughness;
    h *= 0.82;
    const t = i / seg;
    const envelope = Math.sin(Math.PI * t) ** 0.7;
    heights.push((0.42 + 0.58 * Math.abs(h) * 1.6) * envelope * height);
  }
  for (let i = 0; i <= seg; i += 1) {
    const x = -width / 2 + (width * i) / seg;
    positions.push(x, -60, 0);
    positions.push(x, heights[i] - 60, 0);
  }
  for (let i = 0; i < seg; i += 1) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(positions.length / 3 * 2), 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const material = new THREE.MeshBasicMaterial({ color, fog: false, transparent: true, opacity: 0.9 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(0, 0, z);
  return mesh;
}