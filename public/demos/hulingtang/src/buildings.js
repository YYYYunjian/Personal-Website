// buildings.js — 苍澜山狐灵堂的营造。
// 尺寸取米。台基面 y=0。正殿七间、重檐庑殿；山门三间；双亭攒尖；配殿五间。
// 每个构件都落在能解释自己重量的位置：柱→础→台基，斗拱→额枋→柱头，椽→檐口。

import * as THREE from 'three';
import { box, column, frustum, lathe, plane, profile } from './lib/geo.js';
import { addRoof } from './lib/roof.js';

const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
const RY = (a) => new THREE.Matrix4().makeRotationY(a);
const RX = (a) => new THREE.Matrix4().makeRotationX(a);

export const SITE = {
  hall: { width: 28.35, depth: 17.2, frontZ: -2, bays: 7, bayW: 4.05, plinth: 1.05, columnH: 7.2, ridge: 18.9 },
  gate: { width: 12.9, depth: 6.2, cz: 33.2, plinth: 0.55, columnH: 5.6 },
  pool: { cz: 11.2, width: 14.0, depth: 6.4 },
  terrace: { w: 50, d: 56, cz: 2 },
  stairs: { z0: 30.4, rise: 0.17, run: 0.34 },
};

/* ---------------- 构件 ---------------- */

/** 带卷杀的拱：两端收分、四角起线。 */
function arm(length, height, depth, chamfer = 0.045) {
  const hl = length / 2;
  const hh = height / 2;
  const c = Math.min(chamfer, hh * 0.45);
  const pts = [
    [-hl + c, -hh], [hl - c, -hh], [hl, -hh + c],
    [hl, hh - c], [hl - c, hh], [-hl + c, hh], [-hl, hh - c], [-hl, -hh + c],
  ];
  return profile(pts, depth, 0.006);
}

function dou(bottom, top, height) {
  return frustum(bottom, bottom, top, top, height);
}

/** 雀替：柱与额枋交角处的托木。 */
function queti(key, size = 1) {
  const s = size;
  const pts = [
    [0, 0], [0.62 * s, 0], [0.60 * s, -0.06 * s],
    [0.34 * s, -0.30 * s], [0.12 * s, -0.44 * s], [0, -0.46 * s],
  ];
  return profile(pts, 0.13 * s, 0.008);
}

/** 柱头铺作：栌斗、泥道拱、两跳华拱、散斗、令拱、耍头、昂。 */
function bracketSet(B, { x, y, z, scale = 1, ry = 0, key = 'wood', detail = true }) {
  const s = scale;
  const base = T(x, y, z).multiply(RY(ry));
  const at = (ox, oy, oz, g, spin = 0) => {
    const m = base.clone()
      .multiply(T(ox * s, oy * s, oz * s))
      .multiply(RY(spin))
      .multiply(new THREE.Matrix4().makeScale(s, s, s));
    B.add(key, g, m);
  };

  at(0, 0.11, 0, dou(0.44, 0.34, 0.22));
  at(0, 0.24, 0, arm(0.98, 0.15, 0.13), Math.PI / 2);
  at(0, 0.335, 0, dou(0.24, 0.19, 0.10), Math.PI / 2);
  at(0, 0.30, 0.16, arm(0.72, 0.15, 0.13));
  at(0, 0.395, 0.16, dou(0.24, 0.19, 0.10));
  if (detail) {
    at(0, 0.46, 0.30, arm(0.86, 0.14, 0.12));
    at(0, 0.55, 0.30, dou(0.22, 0.17, 0.09));
    at(0, 0.62, 0.30, arm(0.78, 0.12, 0.11), Math.PI / 2);
    at(0, 0.53, 0.52, arm(0.46, 0.13, 0.12));
    const ang = profile([
      [-0.44, 0.05], [0.42, -0.16], [0.42, -0.02], [-0.44, 0.19],
    ], 0.11, 0.004);
    at(0, 0.40, 0.42, ang);
    at(-0.36, 0.70, 0.30, dou(0.17, 0.13, 0.08), Math.PI / 2);
    at(0.36, 0.70, 0.30, dou(0.17, 0.13, 0.08), Math.PI / 2);
  }
}

function columnBase(B, { x, y, z, radius = 0.42 }) {
  B.add('stone', lathe([
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(radius * 1.25, 0),
    new THREE.Vector2(radius * 1.25, 0.06),
    new THREE.Vector2(radius * 1.05, 0.13),
    new THREE.Vector2(radius * 1.0, 0.18),
    new THREE.Vector2(radius * 0.86, 0.22),
    new THREE.Vector2(0.001, 0.22),
  ], 8), T(x, y, z));
}

function columnAt(B, { x, y, z, height, radius = 0.31, lean = 0 }) {
  const g = column(radius, radius * 0.88, height, 14);
  const m = T(x, y + height / 2, z).multiply(RX(lean));
  B.add('lacquer', g, m);
  columnBase(B, { x, y, z, radius: radius * 1.35 });
}

/** 隔扇：格心 + 绦环板 + 裙板，纸背透光。 */
function latticeDoor(B, { x, y, z, width, height, ry = 0, leaves = 4 }) {
  const leafW = width / leaves;
  for (let i = 0; i < leaves; i += 1) {
    const ox = -width / 2 + leafW * (i + 0.5);
    const m = T(x, y, z).multiply(RY(ry)).multiply(T(ox, 0, 0));
    const add = (g, lx, ly, lz) => B.add('lacquer', g, m.clone().multiply(T(lx, ly, lz)));

    add(box(0.06, height, 0.08), -leafW / 2 + 0.03, height / 2, 0);
    add(box(0.06, height, 0.08), leafW / 2 - 0.03, height / 2, 0);
    add(box(leafW, 0.075, 0.08), 0, height - 0.037, 0);
    add(box(leafW, 0.075, 0.08), 0, 0.037, 0);

    const skirtH = height * 0.32;
    add(box(leafW - 0.09, skirtH, 0.05), 0, skirtH / 2 + 0.06, 0.012);
    add(box(leafW - 0.14, 0.035, 0.062), 0, skirtH + 0.10, 0.02);

    const gridTop = height - 0.10;
    const gridBottom = skirtH + 0.17;
    const gh = gridTop - gridBottom;
    const cols = 3;
    const rows = 5;
    for (let c = 0; c <= cols; c += 1) {
      const gx = -(leafW - 0.11) / 2 + ((leafW - 0.11) * c) / cols;
      add(box(0.024, gh, 0.046), gx, gridBottom + gh / 2, 0.012);
    }
    for (let r = 0; r <= rows; r += 1) {
      const gy = gridBottom + (gh * r) / rows;
      add(box(leafW - 0.11, 0.024, 0.046), 0, gy, 0.012);
    }
    B.add('paper', box(leafW - 0.12, gh, 0.006),
      m.clone().multiply(T(0, gridBottom + gh / 2, -0.014)));
  }
}

function latticeWindow(B, { x, y, z, width, height, ry = 0, cols = 5 }) {
  const m = T(x, y, z).multiply(RY(ry));
  const add = (g, ox, oy, oz, key = 'lacquer') => B.add(key, g, m.clone().multiply(T(ox, oy, oz)));
  add(box(width + 0.12, 0.09, 0.14), 0, height / 2, 0);
  add(box(width + 0.12, 0.09, 0.14), 0, -height / 2, 0);
  add(box(0.09, height + 0.2, 0.14), -width / 2 - 0.02, 0, 0);
  add(box(0.09, height + 0.2, 0.14), width / 2 + 0.02, 0, 0);
  for (let i = 1; i < cols; i += 1) {
    const ox = -width / 2 + (width * i) / cols;
    add(box(0.032, height, 0.10), ox, 0, 0);
  }
  add(box(width, height, 0.008), 0, 0, -0.035, 'paper');
}

function railing(B, { x, y, z, length, ry = 0, height = 1.12, spacing = 1.9, key = 'marble' }) {
  const m = T(x, y, z).multiply(RY(ry));
  const n = Math.max(1, Math.round(length / spacing));
  const step = length / n;
  for (let i = 0; i <= n; i += 1) {
    const ox = -length / 2 + step * i;
    B.add(key, box(0.17, height, 0.17), m.clone().multiply(T(ox, height / 2, 0)));
    B.add(key, box(0.20, 0.10, 0.20), m.clone().multiply(T(ox, height + 0.04, 0)));
    B.add(key, lathe([
      new THREE.Vector2(0.11, 0), new THREE.Vector2(0.10, 0.05),
      new THREE.Vector2(0.055, 0.15), new THREE.Vector2(0.075, 0.21), new THREE.Vector2(0.001, 0.23),
    ], 10), m.clone().multiply(T(ox, height + 0.08, 0)));
    if (i < n) {
      B.add(key, box(step - 0.24, height * 0.56, 0.09),
        m.clone().multiply(T(ox + step / 2, height * 0.42, 0)));
      B.add(key, box(step - 0.24, 0.08, 0.13),
        m.clone().multiply(T(ox + step / 2, height * 0.78, 0)));
    }
  }
}

function stoneLantern(B, { x, y, z, height = 2.15, scale = 1 }) {
  const s = scale;
  const m = T(x, y, z).multiply(new THREE.Matrix4().makeScale(s, s, s));
  B.add('stone', box(0.78, 0.10, 0.78), m.clone().multiply(T(0, 0.05, 0)));
  B.add('stone', lathe([
    new THREE.Vector2(0.001, 0), new THREE.Vector2(0.44, 0),
    new THREE.Vector2(0.44, 0.10), new THREE.Vector2(0.30, 0.16), new THREE.Vector2(0.001, 0.18),
  ], 8), m.clone());
  B.add('stone', column(0.14, 0.13, height * 0.40, 8), m.clone().multiply(T(0, 0.18 + height * 0.20, 0)));
  const boxY = 0.18 + height * 0.40;
  B.add('stone', box(0.50, 0.50, 0.50), m.clone().multiply(T(0, boxY + 0.25, 0)));
  B.add('paper', box(0.34, 0.34, 0.34), m.clone().multiply(T(0, boxY + 0.25, 0)));
  B.add('stone', lathe([
    new THREE.Vector2(0.001, 0), new THREE.Vector2(0.62, 0),
    new THREE.Vector2(0.54, 0.09), new THREE.Vector2(0.22, 0.25), new THREE.Vector2(0.001, 0.29),
  ], 8), m.clone().multiply(T(0, boxY + 0.50, 0)));
  B.add('stone', lathe([
    new THREE.Vector2(0.001, 0), new THREE.Vector2(0.10, 0.02),
    new THREE.Vector2(0.13, 0.10), new THREE.Vector2(0.001, 0.20),
  ], 8), m.clone().multiply(T(0, boxY + 0.78, 0)));
}

function incenseBurner(B, { x, y, z, scale = 1 }) {
  const s = scale;
  const m = T(x, y, z).multiply(new THREE.Matrix4().makeScale(s, s, s));
  B.add('bronze', lathe([
    new THREE.Vector2(0.001, 0), new THREE.Vector2(0.30, 0.02),
    new THREE.Vector2(0.52, 0.16), new THREE.Vector2(0.60, 0.44),
    new THREE.Vector2(0.56, 0.64), new THREE.Vector2(0.44, 0.70), new THREE.Vector2(0.001, 0.70),
  ], 20), m.clone());
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    B.add('bronze', column(0.075, 0.055, 0.34, 6),
      m.clone().multiply(T(Math.cos(a) * 0.34, 0.16, Math.sin(a) * 0.34)));
  }
  for (const sx of [-1, 1]) {
    B.add('bronze', new THREE.TorusGeometry(0.13, 0.035, 6, 12, Math.PI * 1.1),
      m.clone().multiply(T(sx * 0.50, 0.70, 0)).multiply(RY(Math.PI / 2)));
  }
  B.add('bronze', lathe([
    new THREE.Vector2(0.001, 0), new THREE.Vector2(0.46, 0),
    new THREE.Vector2(0.40, 0.12), new THREE.Vector2(0.18, 0.22), new THREE.Vector2(0.001, 0.26),
  ], 16), m.clone().multiply(T(0, 0.70, 0)));
  B.add('gold', lathe([
    new THREE.Vector2(0.001, 0), new THREE.Vector2(0.07, 0.01),
    new THREE.Vector2(0.09, 0.07), new THREE.Vector2(0.001, 0.14),
  ], 8), m.clone().multiply(T(0, 0.96, 0)));
}

/** 纸灯笼：绳、上下圈、灯笼体、穗。 */
export function lanternHang(B, { x, y, z, cord = 0.5, scale = 1, emissive = 'lantern' }) {
  const s = scale;
  const top = y;
  const bodyY = y - cord - 0.30 * s;
  B.add('woodDark', box(0.035, cord, 0.035), T(x, top - cord / 2, z));
  B.add('gold', lathe([
    new THREE.Vector2(0.001, 0), new THREE.Vector2(0.16 * s, 0),
    new THREE.Vector2(0.16 * s, 0.03 * s), new THREE.Vector2(0.001, 0.04 * s),
  ], 12), T(x, bodyY + 0.30 * s, z));
  B.add('gold', lathe([
    new THREE.Vector2(0.001, 0), new THREE.Vector2(0.14 * s, 0),
    new THREE.Vector2(0.14 * s, 0.03 * s), new THREE.Vector2(0.001, 0.04 * s),
  ], 12), T(x, bodyY - 0.34 * s, z));
  const body = new THREE.SphereGeometry(0.30 * s, 16, 12);
  body.scale(1, 1.1, 1);
  B.add(emissive, body, T(x, bodyY, z));
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    B.add('banner', box(0.012, 0.20 * s, 0.012),
      T(x + Math.cos(a) * 0.05 * s, bodyY - 0.42 * s, z + Math.sin(a) * 0.05 * s));
  }
}

export function bannerHang(B, { x, y, z, height, width }) {
  B.add('woodDark', box(width + 0.2, 0.06, 0.06), T(x, y - 0.03, z));
  for (const sx of [-1, 1]) {
    B.add('woodDark', box(0.02, 0.42, 0.02), T(x + sx * (width / 2), y - 0.24, z));
  }
  B.add('banner', box(width, height, 0.012), T(x, y - 0.44 - height / 2, z + 0.01));
}

/* ---------------- 台阶 ---------------- */

export function buildStairs(B) {
  const width = 9.6;
  const rise = SITE.stairs.rise;
  const run = SITE.stairs.run;
  const flights = [
    { z0: 30.6, steps: 22, y0: 0 },
    { z0: 40.0, steps: 22, y0: -3.74 },
    { z0: 49.4, steps: 22, y0: -7.48 },
    { z0: 58.8, steps: 22, y0: -11.22 },
  ];

  for (const flight of flights) {
    for (let i = 0; i < flight.steps; i += 1) {
      const y = flight.y0 - rise * (i + 1);
      const z = flight.z0 + run * i;
      B.add('marble', box(width, rise + 0.02, run + 0.02),
        T(0, y + (rise + 0.02) / 2, z + run / 2));
      B.add('stone', box(width - 0.06, 0.03, 0.05), T(0, y + rise + 0.008, z + run - 0.03));
    }
    for (const sx of [-1, 1]) {
      const g = box(0.70, 0.36, flight.steps * run + 1.2);
      // 垂带：随每跑一起下坡（R_x 正角才是向下）
      const m = T(sx * (width / 2 + 0.35), flight.y0 - (rise * flight.steps) / 2 + 0.18,
        flight.z0 + (flight.steps * run) / 2);
      m.multiply(RX(Math.atan2(rise * flight.steps, flight.steps * run)));
      B.add('marble', g, m);
      for (let k = 0; k <= 4; k += 1) {
        const t = k / 4;
        const y = flight.y0 - rise * flight.steps * t + 0.28;
        const z = flight.z0 + flight.steps * run * t;
        B.add('marble', box(0.16, 0.86, 0.16), T(sx * (width / 2 + 0.35), y + 0.28, z));
        B.add('marble', lathe([
          new THREE.Vector2(0.09, 0), new THREE.Vector2(0.05, 0.10),
          new THREE.Vector2(0.07, 0.17), new THREE.Vector2(0.001, 0.19),
        ], 8), T(sx * (width / 2 + 0.35), y + 0.71, z));
      }
    }
    if (flight !== flights[flights.length - 1]) {
      B.add('marble', box(width + 1.6, 0.40, 2.4),
        T(0, flight.y0 - rise * flight.steps - 0.20, flight.z0 + flight.steps * run + 1.1));
    }
  }

  for (const sx of [-1, 1]) {
    stoneLantern(B, { x: sx * 6.6, y: 0.04, z: 28.6, height: 2.3 });
    stoneLantern(B, { x: sx * 6.6, y: -3.66, z: 38.4, height: 2.3 });
    stoneLantern(B, { x: sx * 6.6, y: -7.40, z: 47.8, height: 2.3 });
  }
}

/* ---------------- 台基 ---------------- */

export function buildTerrace(B) {
  const { w, d, cz } = SITE.terrace;

  const layers = [
    { w: w + 1.0, h: 0.34, y: -1.70 },
    { w: w + 0.6, h: 0.26, y: -1.36 },
    { w: w + 0.2, h: 0.64, y: -0.72 },
    { w: w + 0.8, h: 0.46, y: -0.22 },
  ];
  for (const layer of layers) {
    B.add('marble', box(layer.w, layer.h, d + (layer.w - w), 0.4),
      T(0, layer.y + layer.h / 2, cz));
  }

  B.add('paving', box(w - 0.3, 0.24, d - 0.3, 0.3), T(0, -0.12, cz));

  for (const sx of [-1, 1]) {
    B.add('marble', box(0.58, 0.28, d, 0.5), T(sx * (w / 2 - 0.25), 0.04, cz));
  }
  B.add('marble', box(w, 0.28, 0.58, 0.5), T(0, 0.04, cz - d / 2 + 0.25));

  railing(B, { x: 0, y: 0.14, z: cz - d / 2 + 0.32, length: w - 4, ry: 0 });
  for (const sx of [-1, 1]) {
    railing(B, { x: sx * (w / 2 - 0.32), y: 0.14, z: cz, length: d - 5, ry: Math.PI / 2 });
  }

  stoneLantern(B, { x: -9.2, y: 0.10, z: 27.2, height: 2.2 });
  stoneLantern(B, { x: 9.2, y: 0.10, z: 27.2, height: 2.2 });
  incenseBurner(B, { x: 0, y: 0.10, z: 24.0, scale: 1.3 });
}

/* ---------------- 正殿 ---------------- */

export function buildHall(B) {
  const bays = 7;
  const bayW = 4.05;
  const width = bays * bayW;
  const depthBays = 4;
  const bayD = 4.3;
  const depth = depthBays * bayD;
  const frontZ = -2.0;
  const rearZ = frontZ - depth;
  const cz = (frontZ + rearZ) / 2;

  const plinthH = 1.05;
  const columnH = 7.2;
  const colTop = plinthH + columnH;      // 8.25
  const beamH = 0.82;
  const bracketBase = colTop + beamH + 0.22; // 9.29
  const eaveBearing = bracketBase + 0.92;    // 10.21
  const lowerEave = eaveBearing + 0.10;      // 10.31
  const lowerRise = 2.6;
  const drumW = 19.0;
  const drumD = 9.4;
  const drumBase = lowerEave + lowerRise - 0.55;
  const drumH = 2.15;
  const drumTop = drumBase + drumH;
  const upperBeamY = drumTop;
  const upperEave = upperBeamY + 1.2;
  const upperRise = 3.15;

  // 台基
  B.add('marble', box(width + 3.2, plinthH, depth + 3.2, 0.5), T(0, plinthH / 2, cz));
  B.add('marble', box(width + 3.6, 0.16, depth + 3.6, 0.5), T(0, plinthH + 0.02, cz));

  // 前檐踏跺
  const stepDepth = 0.42;
  for (let i = 0; i < 6; i += 1) {
    const y = 0.09 + i * 0.17;
    B.add('marble', box(11.6, 0.18, stepDepth + 0.02), T(0, y, frontZ + 1.6 + (5 - i) * stepDepth));
  }

  const xPositions = [];
  for (let i = 0; i <= bays; i += 1) xPositions.push(-width / 2 + i * bayW);
  const zRows = [frontZ, frontZ - bayD, frontZ - bayD * 2, frontZ - bayD * 3, rearZ];

  // 柱
  for (const x of xPositions) {
    for (const z of [frontZ, rearZ]) {
      columnAt(B, { x, y: plinthH, z, height: columnH, radius: 0.32, lean: z === frontZ ? -0.004 : 0.004 });
    }
  }
  for (const z of zRows.slice(1, 4)) {
    for (const x of [xPositions[0], xPositions[bays]]) {
      columnAt(B, { x, y: plinthH, z, height: columnH, radius: 0.32 });
    }
  }
  for (const x of [xPositions[2], xPositions[4]]) {
    columnAt(B, { x, y: plinthH, z: frontZ - bayD * 2, height: columnH, radius: 0.34 });
  }

  // 额枋 + 雀替 + 垫板
  for (let i = 0; i < bays; i += 1) {
    const cx = -width / 2 + bayW * (i + 0.5);
    for (const z of [frontZ, rearZ]) {
      B.add('beam', box(bayW - 0.38, beamH, 0.28, 1.5), T(cx, colTop + beamH / 2, z));
      B.add('wood', box(bayW - 0.38, 0.26, 0.36), T(cx, colTop - 0.16, z));
    }
    for (const x of [xPositions[i], xPositions[i + 1]]) {
      const dir = x < 0 ? 1 : -1;
      B.add('wood', queti(1.0), T(x + dir * 0.02, colTop - 0.02, frontZ + 0.17).multiply(RY(dir > 0 ? 0 : Math.PI)));
    }
  }
  for (const x of [xPositions[0], xPositions[bays]]) {
    for (let k = 0; k < depthBays; k += 1) {
      B.add('beam', box(0.28, beamH, bayD - 0.38, 1.5), T(x, colTop + beamH / 2, frontZ - bayD * (k + 0.5)));
    }
  }

  // 平板枋
  for (const z of [frontZ, rearZ]) {
    B.add('wood', box(width + 0.5, 0.22, 0.46), T(0, colTop + beamH + 0.11, z));
  }
  for (const x of [xPositions[0], xPositions[bays]]) {
    B.add('wood', box(0.46, 0.22, depth + 0.5), T(x, colTop + beamH + 0.11, cz));
  }

  // 斗拱
  for (const z of [frontZ, rearZ]) {
    for (const x of xPositions) bracketSet(B, { x, y: bracketBase, z, scale: 1.12 });
    for (let i = 0; i < bays; i += 1) {
      const cx = -width / 2 + bayW * i;
      bracketSet(B, { x: cx + bayW / 3, y: bracketBase, z, scale: 0.98 });
      bracketSet(B, { x: cx + bayW * 2 / 3, y: bracketBase, z, scale: 0.98 });
    }
  }
  for (const x of [xPositions[0], xPositions[bays]]) {
    for (let k = 0; k < depthBays; k += 1) {
      bracketSet(B, { x, y: bracketBase, z: frontZ - bayD * k, scale: 1.05, ry: Math.PI / 2 });
    }
  }

  // 撩檐枋
  for (const z of [frontZ, rearZ]) {
    B.add('wood', box(width + 1.2, 0.20, 0.32), T(0, eaveBearing, z));
  }
  for (const x of [xPositions[0], xPositions[bays]]) {
    B.add('wood', box(0.32, 0.20, depth + 1.2), T(x, eaveBearing, cz));
  }

  // 下檐
  addRoof(B, {
    cx: 0, cz,
    w: width + 3.6, d: depth + 3.6,
    iw: drumW, id: drumD,
    yEave: lowerEave,
    rise: lowerRise,
    concave: 1.5,
    cornerLift: 1.30,
    cornerPower: 2.05,
    ribSpacing: 0.38,
    ribWidth: 0.32,
    ribCrest: 0.085,
    segX: 58, segZ: 42,
    ridge: false,
    ornaments: false,
  });

  // 鼓座
  B.add('plaster', box(drumW, drumH, drumD, 0.5), T(0, drumBase + drumH / 2, cz));

  // 平座：下檐内圈上的外廊，把上下两层接起来
  const deckY = lowerEave + lowerRise - 0.06;
  for (const sz of [-1, 1]) {
    B.add('woodDark', box(drumW + 2.2, 0.16, 1.0, 1.4), T(0, deckY, cz + sz * (drumD / 2 + 0.5)));
  }
  for (const sx of [-1, 1]) {
    B.add('woodDark', box(1.0, 0.16, drumD + 2.2, 1.4), T(sx * (drumW / 2 + 0.5), deckY, cz));
  }
  railing(B, {
    x: 0, y: deckY + 0.09, z: cz + drumD / 2 + 0.94,
    length: drumW + 1.8, height: 0.82, spacing: 1.45, key: 'woodDark',
  });
  railing(B, {
    x: 0, y: deckY + 0.09, z: cz - drumD / 2 - 0.94,
    length: drumW + 1.8, height: 0.82, spacing: 1.45, key: 'woodDark',
  });
  for (const sx of [-1, 1]) {
    railing(B, {
      x: sx * (drumW / 2 + 0.94), y: deckY + 0.09, z: cz,
      length: drumD + 1.8, ry: Math.PI / 2, height: 0.82, spacing: 1.45, key: 'woodDark',
    });
  }
  for (let i = 0; i <= 6; i += 1) {
    const x = -drumW / 2 + (drumW * i) / 6;
    for (const z of [cz - drumD / 2, cz + drumD / 2]) {
      B.add('lacquer', column(0.21, 0.19, drumH, 12), T(x, drumBase + drumH / 2, z));
      if (i === 0 || i === 6) {
        B.add('lacquer', column(0.21, 0.19, drumH, 12), T(x, drumBase + drumH / 2, cz - drumD / 2));
      }
    }
  }
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i += 1) {
      latticeWindow(B, {
        x: sx * (drumW / 2 + 0.02), y: drumBase + 0.5, z: cz - drumD / 2 + (drumD * (i + 1)) / 4,
        width: 1.5, height: 1.0, ry: Math.PI / 2,
      });
    }
  }
  for (let i = 0; i < 5; i += 1) {
    latticeWindow(B, {
      x: -drumW / 2 + (drumW * (i + 0.5)) / 5, y: drumBase + 0.55, z: cz + drumD / 2 + 0.02,
      width: 1.85, height: 1.15, ry: 0,
    });
  }

  // 二层额枋与斗拱
  for (const z of [cz - drumD / 2, cz + drumD / 2]) {
    B.add('beam', box(drumW + 0.6, 0.46, 0.26, 1.5), T(0, upperBeamY + 0.23, z));
    B.add('wood', box(drumW + 1.0, 0.18, 0.42), T(0, upperBeamY + 0.55, z));
  }
  for (const x of [-drumW / 2, -drumW / 6, drumW / 6, drumW / 2]) {
    for (const z of [cz - drumD / 2, cz + drumD / 2]) {
      bracketSet(B, { x, y: upperBeamY + 0.64, z, scale: 0.86, detail: false });
    }
  }

  // 上檐
  addRoof(B, {
    cx: 0, cz,
    w: drumW + 4.4, d: drumD + 4.4,
    iw: (drumW + 4.4) - (drumD + 4.4),
    id: 0,
    yEave: upperEave,
    rise: upperRise,
    concave: 1.62,
    cornerLift: 1.45,
    cornerPower: 2.35,
    ribSpacing: 0.38,
    ribWidth: 0.33,
    ribCrest: 0.09,
    segX: 52, segZ: 38,
    ridge: true,
    ornaments: true,
  });

  // 隔扇与墙
  const doorH = colTop - plinthH - 0.92;
  for (let i = 0; i < bays; i += 1) {
    const cx = -width / 2 + bayW * (i + 0.5);
    if (i === 0 || i === bays - 1) {
      B.add('plaster', box(bayW - 0.3, doorH, 0.24), T(cx, plinthH + doorH / 2, frontZ + 0.05));
      latticeWindow(B, { x: cx, y: plinthH + doorH * 0.66, z: frontZ + 0.19, width: bayW - 1.0, height: 1.45 });
    } else {
      latticeDoor(B, { x: cx, y: plinthH, z: frontZ + 0.06, width: bayW - 0.46, height: doorH, leaves: 4 });
    }
  }
  B.add('plaster', box(width - 0.2, columnH - 0.4, 0.5, 0.5), T(0, plinthH + (columnH - 0.4) / 2, rearZ));
  for (const sx of [-1, 1]) {
    B.add('plaster', box(0.5, columnH - 0.4, depth - 0.2, 0.5),
      T(sx * (width / 2), plinthH + (columnH - 0.4) / 2, cz));
  }

  // 匾额「無問風起」
  const plaqueW = 3.55;
  const plaqueH = 1.02;
  const py = colTop - 0.42;
  B.add('plaqueHall', box(plaqueW, plaqueH, 0.10), T(0, py, frontZ + 0.24));
  B.add('gold', box(plaqueW + 0.20, 0.07, 0.17), T(0, py + plaqueH / 2 + 0.05, frontZ + 0.24));
  B.add('gold', box(plaqueW + 0.20, 0.07, 0.17), T(0, py - plaqueH / 2 - 0.05, frontZ + 0.24));

  // 檐下灯笼
  for (const x of [-9.0, -3.2, 3.2, 9.0]) {
    lanternHang(B, { x, y: eaveBearing - 0.55, z: frontZ + 1.35, cord: 0.62, scale: 0.95 });
  }

  // 幡
  for (const sx of [-1, 1]) {
    bannerHang(B, { x: sx * 5.2, y: colTop + 0.34, z: frontZ + 0.66, height: 3.5, width: 0.84 });
  }
}

/* ---------------- 山门 ---------------- */

export function buildGate(B) {
  const bays = 3;
  const bayW = 4.3;
  const width = bays * bayW;
  const depth = 6.2;
  const { cz } = SITE.gate;
  const plinth = 0.55;
  const columnH = 5.6;
  const xPositions = [-width / 2, -bayW / 2, bayW / 2, width / 2];

  B.add('marble', box(width + 2.6, plinth, depth + 2.6, 0.5), T(0, plinth / 2, cz));
  for (let i = 0; i < 4; i += 1) {
    B.add('marble', box(width + 2.2, 0.26, 0.52),
      T(0, 0.13 + i * 0.075, cz + depth / 2 + 1.35 + i * 0.42));
  }

  for (const x of xPositions) {
    for (const z of [cz - depth / 2, cz + depth / 2]) {
      columnAt(B, { x, y: plinth, z, height: columnH, radius: 0.30 });
    }
  }

  const top = plinth + columnH;
  for (let i = 0; i < bays; i += 1) {
    const cx = -width / 2 + bayW * (i + 0.5);
    for (const z of [cz - depth / 2, cz + depth / 2]) {
      B.add('beam', box(bayW - 0.36, 0.7, 0.26, 1.5), T(cx, top + 0.35, z));
    }
  }
  for (const z of [cz - depth / 2, cz + depth / 2]) {
    B.add('wood', box(width + 0.4, 0.20, 0.42), T(0, top + 0.80, z));
  }

  for (const z of [cz - depth / 2, cz + depth / 2]) {
    for (const x of xPositions) bracketSet(B, { x, y: top + 0.92, z, scale: 0.96 });
    bracketSet(B, { x: -width / 2 + bayW * 0.5, y: top + 0.92, z, scale: 0.86 });
    bracketSet(B, { x: -width / 2 + bayW * 1.5, y: top + 0.92, z, scale: 0.86 });
  }

  const eave = top + 1.62;
  addRoof(B, {
    cx: 0, cz,
    w: width + 3.8, d: depth + 3.8,
    iw: (width + 3.8) - (depth + 3.8),
    id: 0,
    yEave: eave,
    rise: 2.9,
    concave: 1.58,
    cornerLift: 1.15,
    cornerPower: 2.2,
    ribSpacing: 0.37,
    ribWidth: 0.31,
    ribCrest: 0.085,
    segX: 38, segZ: 30,
    ridge: true,
    ornaments: true,
  });

  for (const i of [0, 2]) {
    const cx = -width / 2 + bayW * (i + 0.5);
    B.add('plaster', box(bayW - 0.28, columnH - 0.3, 0.4),
      T(cx, plinth + (columnH - 0.3) / 2, cz + depth / 2 - 0.1));
    B.add('plaster', box(bayW - 0.28, columnH - 0.3, 0.4),
      T(cx, plinth + (columnH - 0.3) / 2, cz - depth / 2 + 0.1));
  }

  // 板门（微开）
  for (const sx of [-1, 1]) {
    const m = T(sx * bayW * 0.24, plinth + 1.55, cz + depth / 2 - 0.06).multiply(RY(sx * 0.14));
    B.add('lacquer', box(bayW / 2 - 0.14, 3.1, 0.12), m);
    for (let r = 0; r < 5; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        B.add('gold', new THREE.SphereGeometry(0.03, 6, 5), m.clone().multiply(
          T(-bayW / 2 + 0.34 + c * 0.40, -1.2 + r * 0.6, 0.08),
        ));
      }
    }
  }

  const py = top - 0.34;
  B.add('plaque', box(5.3, 1.52, 0.12), T(0, py, cz + depth / 2 + 0.18));
  B.add('gold', box(5.48, 0.08, 0.2), T(0, py + 0.80, cz + depth / 2 + 0.18));
  B.add('gold', box(5.48, 0.08, 0.2), T(0, py - 0.80, cz + depth / 2 + 0.18));

  // 山门前的两盏灯：门脸在夜里得有个亮处
  for (const sx of [-1, 1]) {
    lanternHang(B, {
      x: sx * 4.6, y: top - 0.08, z: cz + depth / 2 + 0.55, cord: 0.35, scale: 0.85,
    });
  }

  for (const sx of [-1, 1]) {
    const x = sx * 5.7;
    B.add('marble', box(0.92, 0.46, 1.24), T(x, 0.23, cz + depth / 2 + 2.7));
    B.add('marble', box(0.56, 0.68, 0.92), T(x, 0.80, cz + depth / 2 + 2.7));
    B.add('marble', new THREE.SphereGeometry(0.30, 12, 10), T(x, 1.26, cz + depth / 2 + 2.44));
    B.add('marble', box(0.44, 0.26, 0.46), T(x, 1.46, cz + depth / 2 + 2.50));
  }
}

/* ---------------- 双亭 ---------------- */

export function buildPavilion(B, { x, z, size = 4.6, columnH = 3.5 }) {
  const plinth = 0.52;
  B.add('marble', box(size + 1.9, plinth, size + 1.9, 0.6), T(x, plinth / 2, z));
  for (let i = 0; i < 3; i += 1) {
    B.add('marble', box(size + 1.2, 0.14, 0.38), T(x, 0.07 + i * 0.11, z + size / 2 + 1.15 - i * 0.3));
  }

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      columnAt(B, { x: x + (sx * size) / 2, y: plinth, z: z + (sz * size) / 2, height: columnH, radius: 0.22 });
    }
  }
  const top = plinth + columnH;
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      B.add('beam', box(size, 0.40, 0.18, 1.8), T(x, top + 0.20, z + (sz * size) / 2));
      B.add('beam', box(0.18, 0.40, size, 1.8), T(x + (sx * size) / 2, top + 0.20, z));
    }
  }
  for (const sz of [-1, 1]) {
    B.add('wood', box(size - 0.3, 0.10, 0.34), T(x, plinth + 0.52, z + (sz * size) / 2));
    for (let i = 0; i < 3; i += 1) {
      B.add('wood', box(0.08, 0.46, 0.08),
        T(x - size / 2 + 0.5 + (i * (size - 1)) / 2, plinth + 0.27, z + (sz * size) / 2));
    }
  }

  addRoof(B, {
    cx: x, cz: z,
    w: size + 2.6, d: size + 2.6,
    iw: 0, id: 0,
    yEave: top + 0.58,
    rise: 2.45,
    concave: 1.5,
    cornerLift: 0.95,
    cornerPower: 2.2,
    ribSpacing: 0.33,
    ribWidth: 0.27,
    ribCrest: 0.07,
    segX: 26, segZ: 26,
    ridge: true,
    ornaments: false,
  });
  B.add('gold', lathe([
    new THREE.Vector2(0.001, 0), new THREE.Vector2(0.16, 0.02),
    new THREE.Vector2(0.10, 0.14), new THREE.Vector2(0.13, 0.20), new THREE.Vector2(0.001, 0.34),
  ], 10), T(x, top + 0.58 + 2.45, z));

  lanternHang(B, { x, y: top + 0.14, z, cord: 0.5, scale: 0.8 });
}

/* ---------------- 配殿 ---------------- */

export function buildWing(B, { x, z, ry, plaque }) {
  const bays = 5;
  const bayW = 2.9;
  const width = bays * bayW;
  const depth = 6.2;
  const plinth = 0.72;
  const columnH = 4.5;

  const base = T(x, 0, z).multiply(RY(ry));
  const add = (g, ox, oy, oz, key) => B.add(key, g, base.clone().multiply(T(ox, oy, oz)));

  add(box(width + 1.8, plinth, depth + 1.8, 0.5), 0, plinth / 2, 0, 'marble');
  for (let i = 0; i < 3; i += 1) {
    add(box(width + 1.2, 0.14, 0.4), 0, 0.07 + i * 0.1, depth / 2 + 1.15 - i * 0.3, 'marble');
  }

  for (let i = 0; i <= bays; i += 1) {
    const ox = -width / 2 + bayW * i;
    for (const sz of [-1, 1]) {
      add(column(0.24, 0.21, columnH, 12), ox, plinth + columnH / 2, (sz * depth) / 2, 'lacquer');
      add(lathe([
        new THREE.Vector2(0.001, 0), new THREE.Vector2(0.36, 0),
        new THREE.Vector2(0.33, 0.10), new THREE.Vector2(0.24, 0.16), new THREE.Vector2(0.001, 0.18),
      ], 8), ox, plinth, (sz * depth) / 2, 'stone');
    }
  }

  const top = plinth + columnH;
  for (let i = 0; i < bays; i += 1) {
    const ox = -width / 2 + bayW * (i + 0.5);
    for (const sz of [-1, 1]) {
      add(box(bayW - 0.32, 0.58, 0.22, 1.7), ox, top + 0.29, (sz * depth) / 2, 'beam');
    }
  }
  for (const sz of [-1, 1]) {
    add(box(width + 0.3, 0.18, 0.38), 0, top + 0.67, (sz * depth) / 2, 'wood');
  }

  // 斗拱：按世界坐标摆放
  const toWorld = (ox, oy, oz) => {
    const v = new THREE.Vector3(ox, oy, oz).applyMatrix4(base);
    return v;
  };
  for (const sz of [-1, 1]) {
    for (let i = 0; i <= bays; i += 1) {
      const ox = -width / 2 + bayW * i;
      const p = toWorld(ox, top + 0.84, (sz * depth) / 2);
      bracketSet(B, { x: p.x, y: p.y, z: p.z, scale: 0.7, ry, detail: false });
    }
  }

  const eave = top + 1.42;
  addRoof(B, {
    cx: x, cz: z, ry,
    w: width + 2.8, d: depth + 2.8,
    iw: (width + 2.8) - (depth + 2.8) * 0.8,
    id: 0,
    yEave: eave,
    rise: 2.05,
    concave: 1.52,
    cornerLift: 0.72,
    cornerPower: 2.1,
    ribSpacing: 0.35,
    ribWidth: 0.28,
    ribCrest: 0.07,
    segX: 30, segZ: 22,
    ridge: true,
    ornaments: false,
  });

  // 后墙与窗
  add(box(width - 0.2, columnH - 0.3, 0.34, 0.6), 0, plinth + (columnH - 0.3) / 2, -depth / 2 + 0.1, 'plaster');
  for (let i = 0; i < 4; i += 1) {
    const ox = -width / 2 + bayW * (i + 0.8);
    add(box(1.5, 1.25, 0.04), ox, plinth + 2.5, -depth / 2 - 0.09, 'paperDim');
    for (let k = 0; k <= 2; k += 1) {
      add(box(0.05, 1.25, 0.09), ox - 0.75 + (1.5 * k) / 2, plinth + 2.5, -depth / 2 - 0.11, 'wood');
    }
  }
  // 侧墙
  for (const sx of [-1, 1]) {
    add(box(0.34, columnH - 0.3, depth - 0.2, 0.6), (sx * width) / 2, plinth + (columnH - 0.3) / 2, 0, 'plaster');
  }

  if (plaque) {
    const p = toWorld(0, top - 0.32, depth / 2 + 0.2);
    B.add('plaquePavilion', box(2.6, 0.78, 0.08), T(p.x, p.y, p.z).multiply(RY(ry)));
  }

  const p1 = toWorld(-3.2, eave - 0.45, depth / 2 - 0.8);
  lanternHang(B, { x: p1.x, y: p1.y, z: p1.z, cord: 0.5, scale: 0.82 });
  const p2 = toWorld(3.2, eave - 0.45, depth / 2 - 0.8);
  lanternHang(B, { x: p2.x, y: p2.y, z: p2.z, cord: 0.5, scale: 0.82 });
}