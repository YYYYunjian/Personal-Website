// lib/geo.js — 几何工具与合并器。
// 全场构件按“材质键”累积，最后每个键合并成一个网格：绘次数少，阴影也只算几批。

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);

export function matrix(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _v.set(x, y, z);
  _s.set(sx, sy, sz);
  return new THREE.Matrix4().compose(_v, _q, _s);
}

/** 把几何体变换后返回（原地）。 */
export function place(geometry, m) {
  geometry.applyMatrix4(m);
  return geometry;
}

/** 保证有 position / normal / uv，并统一为非索引——否则 mergeGeometries 会拒绝混合批次。 */
export function normalize(geometry) {
  let g = geometry;
  if (g.index) {
    const flat = g.toNonIndexed();
    g.dispose();
    g = flat;
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') {
      g.deleteAttribute(name);
    }
  }
  return g;
}

export function merge(list) {
  const clean = list.filter(Boolean).map((g) => normalize(g));
  if (clean.length === 0) return null;
  if (clean.length === 1) return clean[0];
  return mergeGeometries(clean, false);
}

/** 盒子，uv 按尺寸缩放，让贴图密度在所有构件上一致。 */
export function box(w, h, d, uvScale = 1) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const pos = g.attributes.position;
  // BoxGeometry 的 uv 是 0..1；按每个面的实际世界尺寸重写
  const dims = [
    [d, h], [d, h], // ±x
    [w, d], [w, d], // ±y
    [w, h], [w, h], // ±z
  ];
  for (let face = 0; face < 6; face += 1) {
    const [su, sv] = dims[face];
    for (let i = 0; i < 4; i += 1) {
      const idx = face * 4 + i;
      uv.setXY(idx, uv.getX(idx) * su * uvScale, uv.getY(idx) * sv * uvScale);
    }
  }
  uv.needsUpdate = true;
  pos.needsUpdate = true;
  return g;
}

/** 上小下大的方台（斗、柱础、须弥座的层）。 */
export function frustum(bottomW, bottomD, topW, topD, h, uvScale = 1) {
  const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 4, 1, false);
  g.rotateY(Math.PI / 4);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    const t = y + 0.5; // 0 底 1 顶
    const top = t > 0.5;
    const w = top ? topW : bottomW;
    const d = top ? topD : bottomD;
    pos.setX(i, Math.sign(pos.getX(i)) * w * 0.5);
    pos.setZ(i, Math.sign(pos.getZ(i)) * d * 0.5);
    pos.setY(i, y * h);
  }
  g.computeVertexNormals();
  return g;
}

/** 圆角柱（上下可不同径）。 */
export function column(radiusBottom, radiusTop, height, radial = 16) {
  const g = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radial, 1, false);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, uv.getX(i) * radial * 0.5, uv.getY(i) * height * 0.5);
  }
  return g;
}

/** 由二维剖面沿 Y 旋转成体（柱础、香炉、瓦当）。 */
export function lathe(points, segments = 20, uvScale = 1) {
  const g = new THREE.LatheGeometry(points, segments);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, uv.getX(i) * segments * 0.25 * uvScale, uv.getY(i) * uvScale);
  }
  return g;
}

/** 二维剖面拉伸，带轻微倒角（用于斗拱的拱、昂）。 */
export function profile(points, depth, bevel = 0.012) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 4,
  });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** 沿折线的锥形管（樱枝、灯绳、气丝）。 */
export function taperedTube(points, r0, r1, radial = 6, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'catmullrom', 0.4);
  const segments = Math.max(6, points.length * 3);
  const g = new THREE.TubeGeometry(curve, segments, 1, radial, closed);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  // TubeGeometry 半径固定：按 u 参数缩放成锥形
  for (let i = 0; i < pos.count; i += 1) {
    const u = uv.getX(i);
    const center = curve.getPointAt(Math.min(0.999, u));
    const r = THREE.MathUtils.lerp(r0, r1, u);
    const px = pos.getX(i) - center.x;
    const py = pos.getY(i) - center.y;
    const pz = pos.getZ(i) - center.z;
    pos.setXYZ(i, center.x + px * r, center.y + py * r, center.z + pz * r);
  }
  g.computeVertexNormals();
  return g;
}

/** 平面（可带细分的参数面），uv 按世界尺寸。 */
export function plane(w, d, segW = 1, segD = 1, uvScale = 1) {
  const g = new THREE.PlaneGeometry(w, d, segW, segD);
  g.rotateX(-Math.PI / 2);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, uv.getX(i) * w * uvScale, uv.getY(i) * d * uvScale);
  }
  return g;
}

/** 由函数生成的高度面：y = f(x, z)。用于地形、屋面、水面。 */
export function heightfield(w, d, segW, segD, fn, uvScale = 1) {
  const g = new THREE.PlaneGeometry(w, d, segW, segD);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, fn(x, z));
    uv.setXY(i, uv.getX(i) * w * uvScale, uv.getY(i) * d * uvScale);
  }
  g.computeVertexNormals();
  return g;
}

/** 按材质键累积几何，最后一次性合并。 */
export class Builder {
  constructor(options = {}) {
    this.groups = new Map();
    this.count = 0;
    this.vertexColorKeys = new Set(options.vertexColorKeys ?? []);
  }

  add(key, geometry, m) {
    if (!geometry) return this;
    if (m) geometry.applyMatrix4(m);
    if (this.vertexColorKeys.has(key)) {
      // 每件各自做一遍“靠近地面变脏”：合并后的大网格不会只剩一条整体渐变
      geometry.computeBoundingBox();
      const box = geometry.boundingBox;
      const heightY = box.max.y - box.min.y;
      bakeWearInto(geometry, {
        baseY: box.min.y,
        height: Math.min(3.2, Math.max(0.35, heightY * 0.42)),
        strength: 0.34,
        noiseAmount: 0.14,
        noiseScale: 0.28,
      });
    }
    let list = this.groups.get(key);
    if (!list) {
      list = [];
      this.groups.set(key, list);
    }
    list.push(geometry);
    this.count += 1;
    return this;
  }

  /** 便捷：盒体 + 变换。 */
  block(key, w, h, d, m, uvScale = 1) {
    return this.add(key, box(w, h, d, uvScale), m);
  }

  flush(parent, materials, options = {}) {
    const meshes = [];
    for (const [key, list] of this.groups) {
      const geometry = merge(list);
      if (!geometry) continue;
      const material = materials[key];
      if (!material) {
        console.warn('[builder] 缺少材质', key);
        continue;
      }
      if (material.vertexColors && !geometry.attributes.color) {
        const box = new THREE.Box3().setFromBufferAttribute(geometry.attributes.position);
        bakeWearInto(geometry, {
          baseY: box.min.y,
          height: Math.max(1.2, (box.max.y - box.min.y) * 0.55),
          strength: 0.38,
          noiseAmount: 0.16,
          noiseScale: 0.3,
        });
      }
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = key;
      mesh.castShadow = options.castShadow !== false && !(options.noShadow ?? []).includes(key);
      mesh.receiveShadow = options.receiveShadow !== false;
      geometry.computeBoundingSphere();
      geometry.computeBoundingBox();
      parent.add(mesh);
      meshes.push(mesh);
    }
    this.groups.clear();
    return meshes;
  }
}

function bakeWearInto(geometry, opts) {
  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const { baseY, height, strength, noiseAmount, noiseScale } = opts;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    let t = (y - baseY) / Math.max(height, 0.001);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const smooth = t * t * (3 - 2 * t);
    const ao = 1 - strength * (1 - smooth);
    const n = (Math.sin(x * noiseScale * 6.1 + z * noiseScale * 3.7) * 0.5 + 0.5) * 0.6
      + (Math.sin(y * noiseScale * 11.3 + x * noiseScale * 5.1) * 0.5 + 0.5) * 0.4;
    const dirt = 1 - (n - 0.5) * noiseAmount * 2;
    const v = Math.min(1, Math.max(0.05, ao * dirt));
    colors[i * 3] = v;
    colors[i * 3 + 1] = v;
    colors[i * 3 + 2] = v;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

export function disposeBuilder(builder) {
  for (const list of builder.groups.values()) list.forEach((g) => g.dispose());
  builder.groups.clear();
}