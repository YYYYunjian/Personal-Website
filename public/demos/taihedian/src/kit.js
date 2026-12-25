// kit.js — geometry helpers for the palace build.
//
// Two rules keep this file honest:
//   1. Every repeated detail is merged into one BufferGeometry per material, so a
//      40 000-box palace still draws in a few dozen calls.
//   2. Every generator takes real dimensions in metres. Nothing here guesses a
//      proportion that the build file should own.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Deterministic PRNG (mulberry32) — the same build draws the same frame. */
export function makeRandom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();

/** Reusable unit box; callers must not mutate it. */
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

/**
 * Collect geometry per material key, then merge each bucket into one mesh.
 * `add` takes world-space transforms so callers can think in metres.
 */
export class Builder {
  constructor() {
    /** @type {Map<string, THREE.BufferGeometry[]>} */
    this.buckets = new Map();
    this.count = 0;
  }

  /** Add an already-positioned geometry. It is consumed (not cloned). */
  raw(key, geometry) {
    let list = this.buckets.get(key);
    if (list === undefined) { list = []; this.buckets.set(key, list); }
    // mergeGeometries requires one consistent indexing across a bucket: Box and
    // Cylinder are indexed, Extrude and Icosahedron are not. Normalise to
    // non-indexed so any mix of primitives can share a draw call.
    list.push(geometry.index === null ? geometry : geometry.toNonIndexed());
    this.count += 1;
    return this;
  }

  /**
   * @param {string} key material key resolved by the caller's material table
   * @param {[number,number,number]} size width (x), height (y), depth (z)
   * @param {[number,number,number]} pos centre position
   * @param {[number,number,number]|undefined} rot euler XYZ in radians
   */
  box(key, size, pos, rot) {
    const g = UNIT_BOX.clone();
    _m.compose(_v.set(...pos), rot === undefined ? _q.identity() : _q.setFromEuler(_e.set(...rot)), _s.set(...size));
    g.applyMatrix4(_m);
    return this.raw(key, g);
  }

  /** Box defined by its two opposite corners — the natural way to place architecture. */
  span(key, x0, y0, z0, x1, y1, z1) {
    return this.box(key, [Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)],
      [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]);
  }

  cylinder(key, rTop, rBot, height, segments, pos, rot) {
    const g = new THREE.CylinderGeometry(rTop, rBot, height, segments);
    _m.compose(_v.set(...pos), rot === undefined ? _q.identity() : _q.setFromEuler(_e.set(...rot)), _s.set(1, 1, 1));
    g.applyMatrix4(_m);
    return this.raw(key, g);
  }

  /** Flush every bucket into merged meshes parented to `root`. */
  flush(root, materials, { castShadow = true, receiveShadow = true } = {}) {
    const meshes = [];
    for (const [key, list] of this.buckets) {
      const material = materials[key];
      if (material === undefined) throw new Error(`kit: no material registered for "${key}"`);
      // A NaN vertex silently poisons a merged bounding sphere and makes the whole
      // bucket unpickable and uncullable; catch it at the source instead.
      for (const g of list) {
        const position = g.getAttribute('position');
        if (position === undefined) continue;
        for (let i = 0; i < position.array.length; i += 1) {
          if (!Number.isFinite(position.array[i])) {
            throw new Error(`kit: NaN vertex in "${key}" at component ${i} of ${list.indexOf(g)}`);
          }
        }
      }
      const merged = mergeGeometries(list, false);
      for (const g of list) g.dispose();
      if (merged === null) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = castShadow && material.userData.noCast !== true;
      mesh.receiveShadow = receiveShadow;
      mesh.name = key;
      root.add(mesh);
      meshes.push(mesh);
    }
    this.buckets.clear();
    return meshes;
  }
}

/**
 * Chinese roof profile: shallow at the eave, steep near the ridge.
 * t = 0 at the eave, 1 at the ridge. p > 1 gives the 举折 curve.
 */
export function roofProfile(t, p = 1.62) {
  return Math.pow(t, p);
}

/**
 * One hip-roof surface (庑殿顶) as a quad grid.
 *
 * The plan is a trapezoid: the eave edge is `eaveHalf` wide, the top edge is
 * `topHalf` wide. When `topZ` is 0 the two side faces collapse to a point and the
 * surface becomes a true hipped roof with a ridge along x.
 *
 * @returns {THREE.BufferGeometry}
 */
export function hipFaceGeometry({
  side,            // 'front' | 'back' | 'left' | 'right'
  eaveX, eaveZ,    // half extents at the eave
  topX, topZ,      // half extents at the top
  yEave, yTop,
  lift = 0.9,      // 起翘: corner upturn in metres
  liftPow = 2.6,
  profile = 1.62,
  tiles = 40,      // 瓦垄 count across this face
  nu = 200,
  nv = 22,
  corrugation = 0.075,
  sag = 0,
}) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const alongZ = side === 'front' || side === 'back';
  const sign = side === 'front' || side === 'right' ? 1 : -1;

  for (let j = 0; j <= nv; j += 1) {
    const v = j / nv;
    const yBase = yEave + (yTop - yEave) * roofProfile(v, profile);
    // The eave line dips slightly between hips before turning up at the corners.
    const dip = sag * Math.sin(Math.PI * Math.min(1, v * 6)) * (1 - v);
    for (let i = 0; i <= nu; i += 1) {
      const u = (i / nu) * 2 - 1;
      const absU = Math.abs(u);
      // Corrugation reads as 筒瓦 rows; fade it into the hips so edges stay crisp.
      const tileFade = Math.max(0, 1 - Math.pow(absU, 10));
      const wave = Math.cos(u * tiles * Math.PI) * 0.5 + 0.5;
      const corr = (wave - 0.5) * corrugation * tileFade * (1 - Math.pow(v, 4));
      // 起翘 lifts the corners of the eave; it dies out by mid-slope.
      const corner = lift * Math.pow(absU, liftPow) * Math.pow(1 - v, 1.7);

      let x;
      let z;
      if (alongZ) {
        x = u * (eaveX + (topX - eaveX) * v);
        z = sign * (eaveZ + (topZ - eaveZ) * v);
      } else {
        x = sign * (eaveX + (topX - eaveX) * v);
        z = u * (eaveZ + (topZ - eaveZ) * v);
      }
      positions.push(x, yBase + corner - dip + corr, z);
      uvs.push((u + 1) * 0.5, v);
    }
  }

  for (let j = 0; j < nv; j += 1) {
    for (let i = 0; i < nu; i += 1) {
      const a = j * (nu + 1) + i;
      const b = a + 1;
      const c = a + nu + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);

  // Winding depends on the sign of each face's parameterisation, and getting it
  // wrong by hand renders the slope black rather than throwing. Derive it instead,
  // against the one thing we know exactly: which way this face must look.
  //
  // Use an area-weighted sum over every triangle, not a single triangle: the first
  // triangle of a curved hip face is nearly edge-on, so its normal is dominated by
  // the y component and any sign test on it is noise.
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const sum = new THREE.Vector3();
  for (let i = 0; i < indices.length; i += 3) {
    a.fromArray(positions, indices[i] * 3);
    b.fromArray(positions, indices[i + 1] * 3);
    c.fromArray(positions, indices[i + 2] * 3);
    sum.add(ab.subVectors(b, a).cross(ac.subVectors(c, a)));
  }
  const outward = alongZ ? new THREE.Vector3(0, 0, sign) : new THREE.Vector3(sign, 0, 0);
  if (sum.dot(outward) < 0) {
    for (let i = 0; i < indices.length; i += 3) {
      const swap = indices[i + 1];
      indices[i + 1] = indices[i + 2];
      indices[i + 2] = swap;
    }
    geometry.setIndex(indices);
  }

  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Sample a point on a hip face so callers can build ridges, rafters and beasts on
 * exactly the surface they sit on.
 */
export function hipPoint({ side, eaveX, eaveZ, topX, topZ, yEave, yTop, lift, liftPow = 2.6, profile = 1.62, sag = 0 }, u, v) {
  if (side === undefined) throw new Error('hipPoint: side is required');
  for (const [name, value] of Object.entries({ eaveX, eaveZ, topX, topZ, yEave, yTop, lift })) {
    if (!Number.isFinite(value)) throw new Error(`hipPoint: ${name} must be a finite number, got ${value}`);
  }
  const alongZ = side === 'front' || side === 'back';
  const sign = side === 'front' || side === 'right' ? 1 : -1;
  const absU = Math.abs(u);
  const yBase = yEave + (yTop - yEave) * roofProfile(v, profile);
  const dip = sag * Math.sin(Math.PI * Math.min(1, v * 6)) * (1 - v);
  const corner = lift * Math.pow(absU, liftPow) * Math.pow(1 - v, 1.7);
  const y = yBase + corner - dip;
  // Along the slope the plan shrinks from the eave rectangle to the top rectangle.
  // A top rectangle of zero depth is the hip roof's ridge, so both formulas stay
  // valid at topZ = 0 — but only if the face's own axis is the one being reduced.
  if (alongZ) {
    return new THREE.Vector3(u * (eaveX + (topX - eaveX) * v), y, sign * (eaveZ + (topZ - eaveZ) * v));
  }
  return new THREE.Vector3(sign * (eaveX + (topX - eaveX) * v), y, u * (eaveZ + (topZ - eaveZ) * v));
}

/**
 * A ridge (脊) swept along a polyline: square section, one merged box per segment,
 * plus a cap. Used for 正脊, 垂脊 and 戗脊.
 */
export function ridgeChain(builder, key, points, width, height, capKey = key) {
  const up = new THREE.Vector3(0, 1, 0);
  for (const p of points) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) {
      throw new Error(`ridgeChain: non-finite point ${p.toArray().join(',')} for "${key}"`);
    }
  }
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const dir = new THREE.Vector3().subVectors(b, a);
    const length = dir.length();
    if (length < 1e-4) continue;
    dir.normalize();
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    // Keep the section upright: roll about the segment axis until local +Y is up.
    const localUp = up.clone().applyQuaternion(quat.clone().invert());
    const roll = Math.atan2(localUp.x, localUp.y);
    quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
    const g = new THREE.BoxGeometry(width, height, length * 1.04);
    g.applyMatrix4(new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1)));
    builder.raw(key, g);
  }
  // Cap stones at both ends keep the ridge from reading as an open pipe.
  for (const end of [points[0], points[points.length - 1]]) {
    builder.box(capKey, [width * 1.35, height * 1.15, width * 1.35], [end.x, end.y + height * 0.1, end.z]);
  }
}

/**
 * 隔扇门: one door leaf as merged geometry — frame, stiles, and a lattice field.
 * Origin at the leaf's bottom centre, leaf standing in the XY plane facing +Z.
 */
export function doorLeafGeometry({ width, height, lattice = 7, bar = 0.045, depth = 0.09, studs = true }) {
  const parts = [];
  const push = (w, h, d, x, y, z) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    parts.push(g);
  };
  const fw = 0.085;
  // Outer frame
  push(width, fw, depth, 0, fw / 2, 0);
  push(width, fw, depth, 0, height - fw / 2, 0);
  push(fw, height, depth, -width / 2 + fw / 2, height / 2, 0);
  push(fw, height, depth, width / 2 - fw / 2, height / 2, 0);
  // 抹头: two horizontal rails splitting 裙板 / 绦环板 / 格心
  const railA = height * 0.42;
  const railB = height * 0.60;
  push(width, fw, depth * 0.9, 0, railA, 0);
  push(width, fw, depth * 0.9, 0, railB, 0);
  // 裙板 field with a raised border
  push(width * 0.72, height * 0.28, depth * 0.55, 0, height * 0.17, depth * 0.2);
  push(width * 0.60, height * 0.20, depth * 0.7, 0, height * 0.17, depth * 0.26);
  // 门钉: the gilt studs on the lower panel, in the imperial 9×9 arrangement.
  if (studs) {
    const cols = 5;
    const rows = 4;
    for (let c = 0; c < cols; c += 1) {
      for (let r = 0; r < rows; r += 1) {
        const x = (c - (cols - 1) / 2) * (width * 0.14);
        const y = height * 0.09 + r * (height * 0.055);
        const g = new THREE.SphereGeometry(bar * 0.85, 6, 4);
        g.translate(x, y, depth * 0.34);
        parts.push(g);
      }
    }
  }
  // 格心 lattice: verticals + horizontals + a diagonal cross, the imperial 菱花 read
  const x0 = -width / 2 + fw;
  const x1 = width / 2 - fw;
  const y0 = railB + fw * 0.6;
  const y1 = height - fw;
  const cols = Math.max(2, lattice);
  for (let i = 1; i < cols; i += 1) {
    const x = x0 + ((x1 - x0) * i) / cols;
    push(bar, y1 - y0, depth * 0.45, x, (y0 + y1) / 2, 0);
  }
  const rows = Math.max(3, Math.round((cols * (y1 - y0)) / (x1 - x0)));
  for (let j = 1; j < rows; j += 1) {
    const y = y0 + ((y1 - y0) * j) / rows;
    push(x1 - x0, bar, depth * 0.45, (x0 + x1) / 2, y, 0);
  }
  // Diagonal 菱花 ribs
  const diag = Math.min(x1 - x0, y1 - y0) * 0.42;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const g = new THREE.BoxGeometry(diag, bar * 0.8, depth * 0.4);
      g.rotateZ((Math.PI / 4) * sx * sy);
      g.translate((x0 + x1) / 2 + (sx * diag) / 2.4, (y0 + y1) / 2 + (sy * diag) / 2.4, 0);
      parts.push(g);
    }
  }
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

/**
 * 柱: a timber column with 侧脚 (side-lean), 收分 (entasis) and 柱础.
 *
 * Chinese columns are not vertical cylinders: the outer ring leans inward by
 * about 1/100 of its height and tapers toward the top. Both are what make a
 * colonnade read as a structure under load rather than a row of pipes.
 * @param {Builder} builder
 * @param {string} key material key
 * @param {[number,number,number]} base x, y at the foot, z
 * @param {{height:number, radius:number, leanX?:number, leanZ?:number, taper?:number, segments?:number}} spec
 */
export function columnGeometry(builder, key, [x, y, z], spec) {
  const {
    height, radius, leanX = 0, leanZ = 0, taper = 0.88, segments = 20,
  } = spec;
  // A truncated cone, then tilted about its foot by the lean vector.
  const g = new THREE.CylinderGeometry(radius * taper, radius, height, segments, 1, false);
  g.translate(0, height / 2, 0);
  if (leanX !== 0 || leanZ !== 0) {
    // Rotate about the foot: the lean is small, so a shear-free tilt is fine.
    const tiltX = Math.atan2(leanZ, height);
    const tiltZ = Math.atan2(-leanX, height);
    g.rotateX(tiltX);
    g.rotateZ(tiltZ);
  }
  g.translate(x, y, z);
  builder.raw(key, g);
  return builder;
}

/**
 * 斗拱: one bracket set. `unit` is the 斗口 module in metres; the whole set scales
 * from it, which is how the real thing is dimensioned.
 * The 栱 arms are drawn as three-segment chords so they read as curved brackets
 * rather than flat slabs.
 * Returns geometry in local space, origin at the top of the column (y = 0 at 坐斗 base).
 */
export function dougongGeometry(unit = 0.16, arms = 3) {
  const parts = [];
  const box = (w, h, d, x, y, z, rot) => {
    const g = new THREE.BoxGeometry(w * unit, h * unit, d * unit);
    if (rot !== undefined) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
    g.translate(x * unit, y * unit, z * unit);
    parts.push(g);
  };
  // 坐斗 (base block)
  box(3.2, 1.6, 3.2, 0, 0.8, 0);
  // Stacked 栱 arms: each level turns 90° from the last, stepping outward.
  let y = 1.6;
  for (let level = 0; level < arms; level += 1) {
    const reach = 5.4 + level * 2.6;
    const thick = 0.9;
    const alongX = level % 2 === 0;
    // 栱: a shallow arc made of three chords — centre high, ends drooping.
    const chordCount = 3;
    for (let c = 0; c < chordCount; c += 1) {
      const t = (c + 0.5) / chordCount;
      const offset = (t - 0.5) * reach * 0.98;
      const droop = Math.pow(Math.abs(t - 0.5) * 2, 2) * 0.5;
      const len = reach / chordCount * 1.06;
      if (alongX) box(len, thick, 1.5, offset, y + thick / 2 - droop, 0);
      else box(1.5, thick, len, 0, y + thick / 2 - droop, offset);
    }
    // 升 blocks at the arm ends
    const end = reach / 2 - 0.9;
    if (alongX) {
      box(1.9, 1.4, 1.9, end, y + thick + 0.7, 0);
      box(1.9, 1.4, 1.9, -end, y + thick + 0.7, 0);
    } else {
      box(1.9, 1.4, 1.9, 0, y + thick + 0.7, end);
      box(1.9, 1.4, 1.9, 0, y + thick + 0.7, -end);
    }
    y += thick + 1.4;
  }
  // 昂: the diagonal cantilever that gives the eave its kick.
  for (const zs of [-1, 1]) {
    const g = new THREE.BoxGeometry(1.6 * unit, 1.5 * unit, 9.5 * unit);
    g.rotateX(zs * 0.34);
    g.translate(0, (y - 2.2) * unit, zs * 3.4 * unit);
    parts.push(g);
  }
  // 耍头 + 挑檐枋 seat at the top
  box(2.2, 1.5, 2.2, 0, y + 0.75, 0);
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

/**
 * 望柱 + 栏板: one balustrade bay. Origin at the bottom of the post, running along +X.
 * The post head is a turned 莲瓣 (lotus) form rather than a stack of boxes.
 */
export function balustradeBayGeometry({ length = 2.2, height = 1.05, postW = 0.22, panelT = 0.15 }) {
  const parts = [];
  const box = (w, h, d, x, y, z) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    parts.push(g);
  };
  // 望柱 shaft with a slight taper, then a turned lotus head.
  const shaft = new THREE.CylinderGeometry(postW * 0.42, postW * 0.52, height, 4);
  shaft.rotateY(Math.PI / 4);
  shaft.translate(0, height / 2, 0);
  parts.push(shaft);
  const collar = new THREE.CylinderGeometry(postW * 0.78, postW * 0.62, postW * 0.5, 12);
  collar.translate(0, height + postW * 0.25, 0);
  parts.push(collar);
  const bud = new THREE.SphereGeometry(postW * 0.62, 10, 8);
  bud.scale(1, 1.25, 1);
  bud.translate(0, height + postW * 0.95, 0);
  parts.push(bud);
  const tip = new THREE.ConeGeometry(postW * 0.3, postW * 0.7, 8);
  tip.translate(0, height + postW * 1.6, 0);
  parts.push(tip);
  // 栏板: lower rail, panel with a carved recess, upper rail
  const midX = length / 2;
  box(length - postW, 0.16, panelT, midX, 0.1, 0);
  box(length - postW, 0.18, panelT * 1.25, midX, height * 0.62, 0);
  box(length - postW, height * 0.34, panelT, midX, height * 0.36, 0);
  // 净瓶 (vase) motif: a slim raised element in each panel
  box((length - postW) * 0.16, height * 0.22, panelT * 0.5, midX, height * 0.36, panelT * 0.6);
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

/** A 2D shape for the 正吻 silhouette, extruded later by the caller. */
export function chiwenShape(scale = 1) {
  const s = new THREE.Shape();
  const P = (x, y) => [x * scale, y * scale];
  s.moveTo(...P(0, 0));
  s.lineTo(...P(0.55, 0));
  s.lineTo(...P(0.62, 0.55));
  s.bezierCurveTo(...P(0.7, 1.25), ...P(1.25, 1.55), ...P(1.62, 1.15));
  s.bezierCurveTo(...P(1.95, 0.78), ...P(1.7, 0.42), ...P(1.35, 0.55));
  s.bezierCurveTo(...P(1.5, 0.3), ...P(1.25, 0.08), ...P(0.95, 0.2));
  s.lineTo(...P(0.88, 0));
  s.lineTo(...P(0.55, 0));
  s.lineTo(...P(0.55, 0));
  return s;
}
