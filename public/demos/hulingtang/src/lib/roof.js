// lib/roof.js — 屋面。一个统一的“矩形环”曲面同时表达庑殿、攒尖与重檐下檐：
//   k=0 在外檐口，k=1 在脊/内圈；高度按 k 的幂curve 抬起，四角另有起翘。
// 瓦垄是几何：每一垄沿曲面走一条半圆截面的带，檐口加瓦当与滴水。
// 这些是屋顶能不能撑住特写的关键。

import * as THREE from 'three';
import { box, column, merge, profile, taperedTube } from './geo.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function makeRoofSurface(opts) {
  const {
    w, d, iw = 0, id = 0,
    yEave = 0, rise = 4,
    concave = 1.55,
    cornerLift = 0.85,
    cornerPower = 2.4,
    cornerSpan = 2.15,
  } = opts;

  const hw = w / 2;
  const hd = d / 2;
  const denx = Math.max(1e-3, hw - iw / 2);
  const denz = Math.max(1e-3, hd - id / 2);

  function kAt(x, z) {
    const ax = (hw - Math.abs(x)) / denx;
    const az = (hd - Math.abs(z)) / denz;
    return clamp01(Math.min(ax, az));
  }

  function height(x, z) {
    const k = kAt(x, z);
    const lift = cornerLift
      * Math.pow(clamp01((Math.abs(x) / hw) * (Math.abs(z) / hd)), cornerSpan)
      * Math.pow(1 - k, cornerPower);
    return yEave + rise * Math.pow(k, concave) + lift;
  }

  function normal(x, z) {
    const e = 0.12;
    const dhx = (height(x + e, z) - height(x - e, z)) / (2 * e);
    const dhz = (height(x, z + e) - height(x, z - e)) / (2 * e);
    return new THREE.Vector3(-dhx, 1, -dhz).normalize();
  }

  return { height, kAt, normal, hw, hd, denx, denz };
}

/** 屋面网格。inside 为 true 时生成“檐底”并把法线翻向下。 */
export function roofMesh(opts, segX = 44, segZ = 36, inside = false, uvScale = 0.22) {
  const surface = makeRoofSurface(opts);
  const { w, d, iw, id } = opts;
  const positions = [];
  const uvs = [];
  const indices = [];

  const x0 = -w / 2;
  const z0 = -d / 2;
  const stepX = w / segX;
  const stepZ = d / segZ;

  const holeX = iw / 2 - 0.02;
  const holeZ = id / 2 - 0.02;
  const hasHole = iw > 0.2 || id > 0.2;

  const grid = [];
  for (let j = 0; j <= segZ; j += 1) {
    const row = [];
    for (let i = 0; i <= segX; i += 1) {
      const x = x0 + i * stepX;
      const z = z0 + j * stepZ;
      const y = surface.height(x, z) - (inside ? 0.20 : 0);
      row.push({ x, y, z });
    }
    grid.push(row);
  }

  const indexOf = (i, j) => {
    const base = positions.length / 3;
    const p = grid[j][i];
    positions.push(p.x, p.y, p.z);
    uvs.push(p.x * uvScale, p.z * uvScale);
    return base;
  };

  const cellInsideHole = (i, j) => {
    if (!hasHole) return false;
    const xs = [grid[j][i].x, grid[j][i + 1].x];
    const zs = [grid[j][i].z, grid[j][i + 1].z];
    const allX = xs.every((x) => Math.abs(x) <= holeX);
    const allZ = zs.every((z) => Math.abs(z) <= holeZ);
    return allX && allZ;
  };

  for (let j = 0; j < segZ; j += 1) {
    for (let i = 0; i < segX; i += 1) {
      if (cellInsideHole(i, j)) continue;
      const a = indexOf(i, j);
      const b = indexOf(i + 1, j);
      const c = indexOf(i + 1, j + 1);
      const e = indexOf(i, j + 1);
      if (inside) indices.push(a, c, b, a, e, c);
      else indices.push(a, b, c, a, c, e);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** 一垄瓦：沿曲面走，截面五点的半圆带。 */
function tileRib(points, normals, halfWidth, crest) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const profileU = [-1, -0.55, 0, 0.55, 1];
  const profileV = [0, 0.72, 1, 0.72, 0];

  for (let s = 0; s < points.length; s += 1) {
    const p = points[s];
    const n = normals[s];
    const tangent = s < points.length - 1
      ? points[s + 1].clone().sub(p)
      : p.clone().sub(points[s - 1]);
    tangent.y = 0;
    if (tangent.lengthSq() < 1e-8) tangent.set(0, 0, 1);
    tangent.normalize();
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    const t = s / Math.max(1, points.length - 1);
    const taper = 1 - 0.18 * t;
    // 沿垄的轻微起伏：读起来像一片片压叠的板瓦，而不是一根挤出型材
    const pulse = 0.88 + 0.12 * Math.cos(t * Math.PI * 2 * 14);

    for (let q = 0; q < 5; q += 1) {
      const px = p.x + side.x * profileU[q] * halfWidth * taper;
      const pz = p.z + side.z * profileU[q] * halfWidth * taper;
      const py = p.y + crest * profileV[q] * taper * pulse;
      positions.push(px + n.x * 0.012, py, pz + n.z * 0.012);
      uvs.push(q / 4, s * 0.35);
    }
  }

  for (let s = 0; s < points.length - 1; s += 1) {
    for (let q = 0; q < 4; q += 1) {
      const a = s * 5 + q;
      const b = a + 1;
      const c = a + 5;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/**
 * 把整套屋顶加进 builder。
 * slopeKeys: 前坡加瓦当，其余只加瓦垄。
 */
export function addRoof(B, opts) {
  const {
    cx = 0, cz = 0, ry = 0,
    w, d, iw = 0, id = 0,
    yEave, rise,
    concave = 1.55,
    cornerLift = 0.85,
    ribSpacing = 0.36,
    ribWidth = 0.30,
    ribCrest = 0.075,
    tileKey = 'tile',
    soffitKey = 'woodDark',
    ridgeKey = 'ridge',
    goldKey = 'gold',
    rafters = true,
    ridge = true,
    ornaments = true,
    eaveMargin = 0.30,
    segX = 44,
    segZ = 30,
    skipSlopes = [],
  } = opts;

  const surface = makeRoofSurface(opts);
  const at = new THREE.Matrix4().compose(
    new THREE.Vector3(cx, 0, cz),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
    new THREE.Vector3(1, 1, 1),
  );

  // 屋面与檐底
  B.add(tileKey, roofMesh(opts, segX, segZ, false), at.clone());
  B.add(soffitKey, roofMesh(opts, segX, segZ, true), at.clone());

  // 瓦垄
  const slopes = [
    { name: 'front', sign: 1, axis: 'z' },
    { name: 'back', sign: -1, axis: 'z' },
    { name: 'right', sign: 1, axis: 'x' },
    { name: 'left', sign: -1, axis: 'x' },
  ];

  for (const slope of slopes) {
    if (skipSlopes.includes(slope.name)) continue;
    const alongX = slope.axis === 'z';
    const span = alongX ? w : d;
    const count = Math.max(3, Math.round((span - eaveMargin * 2) / ribSpacing));
    const positions = [];
    const normals = [];

    for (let r = 0; r <= count; r += 1) {
      const u = -span / 2 + eaveMargin + (span - eaveMargin * 2) * (r / count);
      const silhouette = Math.abs(u) > (alongX ? w : d) / 2 - 0.05;
      if (silhouette) continue;

      const pts = [];
      const nrm = [];
      const startEdge = (alongX ? d : w) / 2 - 0.02;
      const steps = 16;
      for (let s = 0; s <= steps; s += 1) {
        const t = s / steps;
        const inward = startEdge * (1 - t) + 0.02 * t;
        const outer = slope.sign * inward;
        const x = alongX ? u : outer;
        const z = alongX ? outer : u;
        const k = surface.kAt(x, z);
        if (k > 0.995) break;
        pts.push(new THREE.Vector3(x, surface.height(x, z) + 0.008, z));
        nrm.push(surface.normal(x, z));
      }
      if (pts.length < 3) continue;
      positions.push({ pts, nrm });
    }

    for (const { pts, nrm } of positions) {
      B.add(tileKey, tileRib(pts, nrm, ribWidth / 2, ribCrest), at.clone());

      // 瓦当：檐口的圆头
      const head = pts[0];
      const n = nrm[0];
      const cap = column(ribWidth * 0.44, ribWidth * 0.38, 0.12, 10);
      cap.rotateX(Math.PI / 2);
      const m = new THREE.Matrix4().makeTranslation(head.x + slope.sign * 0 * (alongX ? 0 : 0), head.y - 0.005, head.z);
      // 朝外的法线方向摆放
      const dir = alongX
        ? new THREE.Vector3(0, 0, slope.sign)
        : new THREE.Vector3(slope.sign, 0, 0);
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      m.multiply(new THREE.Matrix4().makeRotationFromQuaternion(quat));
      B.add(ridgeKey, cap, at.clone().multiply(m));

      // 滴水：两垄之间的小垂板
      const drip = box(ribWidth * 0.62, 0.09, 0.05);
      const dm = new THREE.Matrix4().makeTranslation(
        head.x + (alongX ? ribWidth * 0.5 : slope.sign * 0.05),
        head.y - 0.055,
        head.z + (alongX ? slope.sign * 0.05 : ribWidth * 0.5),
      );
      B.add(ridgeKey, drip, at.clone().multiply(dm));
    }
  }

  if (rafters) addEaveRafters(B, opts, surface, at);

  // 檐口板：给屋面一个收边的厚度，别像一张纸
  const segments = 8;
  for (const sz of [1, -1]) {
    for (let i = 0; i < segments; i += 1) {
      const x = -w / 2 + (w * (i + 0.5)) / segments;
      const z = sz * (d / 2 - 0.03);
      const y = surface.height(x, z);
      B.add(ridgeKey, box(w / segments + 0.02, 0.24, 0.15, 1.0),
        at.clone().multiply(new THREE.Matrix4().makeTranslation(x, y - 0.09, z)));
    }
  }
  for (const sx of [1, -1]) {
    for (let i = 0; i < segments; i += 1) {
      const z = -d / 2 + (d * (i + 0.5)) / segments;
      const x = sx * (w / 2 - 0.03);
      const y = surface.height(x, z);
      B.add(ridgeKey, box(0.15, 0.24, d / segments + 0.02, 1.0),
        at.clone().multiply(new THREE.Matrix4().makeTranslation(x, y - 0.09, z)));
    }
  }

  if (ridge) addRidge(B, opts, surface, at);
  if (ornaments) addOrnaments(B, opts, surface, at);

  return surface;
}

function addEaveRafters(B, opts, surface, at) {
  const { w, d, yEave, ribSpacing = 0.36, rafterKey = 'woodDark', eaveMargin = 0.3 } = opts;
  const sides = [
    { axis: 'z', sign: 1, span: w },
    { axis: 'z', sign: -1, span: w },
    { axis: 'x', sign: 1, span: d },
    { axis: 'x', sign: -1, span: d },
  ];

  for (const side of sides) {
    const alongX = side.axis === 'z';
    const count = Math.max(4, Math.round((side.span - eaveMargin * 2) / ribSpacing));
    for (let i = 0; i <= count; i += 1) {
      const u = -side.span / 2 + eaveMargin + (side.span - eaveMargin * 2) * (i / count);
      const edge = (alongX ? d : w) / 2;
      const x = alongX ? u : side.sign * edge;
      const z = alongX ? side.sign * edge : u;
      const y = surface.height(x * 0.985, z * 0.985);

      // 檐椽：自檐口向外挑出
      const len = 0.86;
      const rafter = box(0.11, 0.13, len);
      const rot = new THREE.Matrix4().makeRotationX(0.13 * side.sign);
      const m = new THREE.Matrix4().makeTranslation(
        x + (alongX ? 0 : side.sign * len * 0.45),
        y - 0.34,
        z + (alongX ? side.sign * len * 0.45 : 0),
      );
      if (!alongX) {
        rot.premultiply(new THREE.Matrix4().makeRotationY(Math.PI / 2));
      }
      m.multiply(rot);
      B.add(rafterKey, rafter, at.clone().multiply(m));

      // 飞椽：短一层，再往上挑
      const fly = box(0.10, 0.10, 0.52);
      const fm = new THREE.Matrix4().makeTranslation(
        x + (alongX ? 0 : side.sign * 0.72),
        y - 0.16,
        z + (alongX ? side.sign * 0.72 : 0),
      );
      fm.multiply(new THREE.Matrix4().makeRotationX(0.30 * side.sign));
      if (!alongX) fm.multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2));
      B.add(rafterKey, fly, at.clone().multiply(fm));
    }
  }
}

function addRidge(B, opts, surface, at) {
  const {
    w, d, iw = 0, rise, yEave, ridgeKey = 'ridge', goldKey = 'gold',
  } = opts;

  const ridgeY = yEave + rise;
  const ridgeLen = Math.max(0.03, iw);

  // 正脊：脊身 + 压顶 + 脊筒
  if (ridgeLen > 0.4) {
    const body = box(ridgeLen, 0.42, 0.30);
    B.add(ridgeKey, body, at.clone().multiply(new THREE.Matrix4().makeTranslation(0, ridgeY + 0.16, 0)));
    const cap = box(ridgeLen + 0.10, 0.13, 0.40);
    B.add(ridgeKey, cap, at.clone().multiply(new THREE.Matrix4().makeTranslation(0, ridgeY + 0.41, 0)));
    const under = box(ridgeLen, 0.10, 0.36);
    B.add(ridgeKey, under, at.clone().multiply(new THREE.Matrix4().makeTranslation(0, ridgeY - 0.09, 0)));
  }

  // 垂脊：四角的脊线
  if (iw > 0.05 && d > 0.05) {
    const hw = w / 2;
    const hd = d / 2;
    const corners = [
      [hw, hd], [-hw, hd], [hw, -hd], [-hw, -hd],
    ];
    for (const [sx, sz] of corners) {
      const pts = [];
      const steps = 14;
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        // 从角点到脊端
        const ex = (iw / 2) * Math.sign(sx);
        const x = THREE.MathUtils.lerp(sx, ex, t);
        const z = THREE.MathUtils.lerp(sz, 0, t);
        const y = surface.height(x, z) + 0.10;
        pts.push(new THREE.Vector3(x, y, z));
      }
      B.add(ridgeKey, taperedTube(pts, 0.16, 0.10, 4), at.clone());
    }
  }
}

function addOrnaments(B, opts, surface, at) {
  const {
    w, iw = 0, rise, yEave, goldKey = 'gold', ridgeKey = 'ridge', corners = 4,
  } = opts;
  const ridgeY = yEave + rise;
  const hw = w / 2;

  // 鸱吻：脊两端的卷尾
  if (iw > 1.2 && corners >= 4) {
    for (const sign of [-1, 1]) {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(0.22, 0);
      shape.lineTo(0.30, 0.42);
      shape.bezierCurveTo(0.42, 0.76, 0.30, 1.02, 0.02, 1.06);
      shape.lineTo(-0.10, 0.92);
      shape.bezierCurveTo(0.06, 0.86, 0.10, 0.62, -0.02, 0.46);
      shape.lineTo(-0.16, 0.10);
      shape.closePath();
      const g = new THREE.ExtrudeGeometry(shape, {
        depth: 0.22, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1,
      });
      g.translate(0, 0, -0.11);
      const m = new THREE.Matrix4().makeTranslation(sign * (iw / 2 + 0.02), ridgeY + 0.10, 0);
      m.multiply(new THREE.Matrix4().makeRotationY(sign > 0 ? 0 : Math.PI));
      m.multiply(new THREE.Matrix4().makeScale(sign, 1, 1));
      B.add(ridgeKey, g, at.clone().multiply(m));

      // 剑把：脊端的小金饰
      const pin = column(0.035, 0.02, 0.36, 6);
      B.add(goldKey, pin, at.clone().multiply(
        new THREE.Matrix4().makeTranslation(sign * (iw / 2 + 0.12), ridgeY + 0.52, 0),
      ));
    }
  }

  // 角梁头的金饰（翼角起翘处）
  if (corners >= 4) {
    const hw2 = opts.w / 2;
    const hd2 = opts.d / 2;
    for (const [sx, sz] of [[hw2, hd2], [-hw2, hd2], [hw2, -hd2], [-hw2, -hd2]]) {
      const y = surface.height(sx * 0.99, sz * 0.99);
      const m = new THREE.Matrix4().makeTranslation(sx * 0.985, y + 0.03, sz * 0.985);
      B.add(goldKey, box(0.16, 0.10, 0.16), at.clone().multiply(m));
    }
  }
}