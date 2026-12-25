// roof.js — 重檐庑殿顶. The lower 腰檐 wraps the building and dies into the upper
// storey; the upper roof is a true hip roof with a ridge along x.
//
// Plan geometry is derived, not eyeballed: for a hip roof whose four slopes share
// one pitch, the ridge half-length is (eave half-width − eave half-depth). That is
// why 太和殿's ridge is short relative to its 60 m frontage — the roof is deep.
import * as THREE from 'three';
import { Builder, hipFaceGeometry, hipPoint, ridgeChain, chiwenShape } from './kit.js';

export const ROOF = {
  // Elevations are derived from the hall, not chosen. Terrace 8.1 + 檐柱 12.7 puts
  // the column tops at 20.8; the 斗拱 tier adds ~1.6, so the lower eave has to start
  // at 22.9 or the roof swallows the brackets. The upper eave then sits above the
  // lower roof's 围脊, leaving the band that carries the upper-storey windows.
  lower: { eaveY: 22.9, eaveX: 33.6, eaveZ: 20.2, topY: 25.6, topX: 30.2, topZ: 16.8, lift: 1.2, profile: 1.7 },
  upper: { eaveY: 28.0, eaveX: 33.0, eaveZ: 19.6, ridgeY: 34.5, lift: 1.45, profile: 1.52 },
  thickness: 0.5,
};

/** The four faces of one roof, plus the matching underside shell. */
function roofShell(builder, key, spec, { topX, topZ, yTop, tiles, corrugation, sag, underside }) {
  const faces = [];
  const sides = ['front', 'back', 'left', 'right'];
  for (const side of sides) {
    const params = {
      side,
      eaveX: spec.eaveX,
      eaveZ: spec.eaveZ,
      topX,
      topZ,
      yEave: spec.eaveY,
      yTop,
      lift: spec.lift,
      profile: spec.profile,
      tiles,
      nu: side === 'front' || side === 'back' ? 220 : 150,
      nv: 26,
      corrugation,
      sag,
    };
    const geometry = hipFaceGeometry(params);
    builder.raw(key, geometry);
    faces.push({ side, params, geometry });
    if (underside) {
      // The eave has a visible thickness; a second shell offset downward closes it.
      const under = hipFaceGeometry({
        ...params,
        eaveX: spec.eaveX + 0.06,
        eaveZ: spec.eaveZ + 0.06,
        yEave: spec.eaveY - ROOF.thickness,
        yTop: yTop - ROOF.thickness * 0.4,
        tiles: 1,
        nu: 60,
        nv: 6,
        corrugation: 0,
      });
      builder.raw('tileUnder', under);
    }
  }
  return faces;
}

/**
 * Sample a face at (u, v) using exactly the grid hipFaceGeometry builds.
 *
 * Ridges, beasts and rafters must sit on the surface that was actually generated.
 * Re-deriving the position from hipPoint looks equivalent but is not: the surface
 * adds corrugation and the eave sag, and any disagreement shows up as a ridge
 * floating above the tiles or sinking into them.
 */
function faceSample(params, u, v) {
  const alongZ = params.side === 'front' || params.side === 'back';
  const sign = params.side === 'front' || params.side === 'right' ? 1 : -1;
  const yBase = params.yEave + (params.yTop - params.yEave) * Math.pow(v, params.profile ?? 1.62);
  const dip = (params.sag ?? 0) * Math.sin(Math.PI * Math.min(1, v * 6)) * (1 - v);
  const absU = Math.abs(u);
  const corner = params.lift * Math.pow(absU, 2.6) * Math.pow(1 - v, 1.7);
  const tileFade = Math.max(0, 1 - Math.pow(absU, 10));
  const wave = Math.cos(u * params.tiles * Math.PI) * 0.5 + 0.5;
  const corr = (wave - 0.5) * (params.corrugation ?? 0.075) * tileFade * (1 - Math.pow(v, 4));
  const y = yBase + corner - dip + corr;
  const spanX = params.eaveX + (params.topX - params.eaveX) * v;
  const spanZ = params.eaveZ + (params.topZ - params.eaveZ) * v;
  if (alongZ) return new THREE.Vector3(u * spanX, y, sign * spanZ);
  return new THREE.Vector3(sign * spanX, y, u * spanZ);
}

/**
 * 椽子 + 飞椽 + 瓦当: rafter ends, their painted caps, and the round tile ends.
 * Without these the eave is a smooth edge with nothing to catch light on, which
 * is the single biggest difference between a model eave and a built one.
 */
function rafters(builder, spec) {
  const eaveSpec = {
    eaveX: spec.eaveX,
    eaveZ: spec.eaveZ,
    topX: spec.eaveX,
    topZ: spec.eaveZ,
    yEave: spec.eaveY,
    yTop: spec.eaveY + 0.2,
    lift: spec.lift,
    profile: spec.profile,
  };
  const count = 96;
  for (let i = 0; i < count; i += 1) {
    const u = (i / (count - 1)) * 2 - 1;
    for (const side of ['front', 'back']) {
      const p = hipPoint({ ...eaveSpec, side }, u, 0.0);
      const sign = side === 'front' ? 1 : -1;
      const g = new THREE.BoxGeometry(0.16, 0.2, 1.5);
      g.rotateX(-0.42);
      g.translate(p.x, p.y - 0.52, sign * (Math.abs(p.z) - 0.62));
      builder.raw('beamPlain', g);
      const g2 = new THREE.BoxGeometry(0.14, 0.16, 0.9);
      g2.rotateX(-0.16);
      g2.translate(p.x, p.y - 0.2, sign * (Math.abs(p.z) - 0.25));
      builder.raw('beamPlain', g2);
      // 椽头: the painted end cap of the flying rafter, seen from below.
      const cap = new THREE.BoxGeometry(0.2, 0.2, 0.07);
      cap.translate(p.x, p.y - 0.15, sign * (Math.abs(p.z) - 0.7));
      builder.raw('beamPlain', cap);
      // 瓦当: the round glazed tile end along the eave line.
      const drip = new THREE.CylinderGeometry(0.075, 0.075, 0.1, 8);
      drip.rotateX(Math.PI / 2);
      drip.translate(p.x, p.y + 0.01, sign * (Math.abs(p.z) + 0.03));
      builder.raw('ridge', drip);
    }
  }
  const countZ = 60;
  for (let i = 0; i < countZ; i += 1) {
    const u = (i / (countZ - 1)) * 2 - 1;
    for (const side of ['left', 'right']) {
      const p = hipPoint({ ...eaveSpec, side }, u, 0.0);
      const sign = side === 'right' ? 1 : -1;
      const g = new THREE.BoxGeometry(1.5, 0.2, 0.16);
      g.rotateZ(0.42 * sign);
      g.translate(sign * (Math.abs(p.x) - 0.62), p.y - 0.52, p.z);
      builder.raw('beamPlain', g);
      const drip = new THREE.CylinderGeometry(0.075, 0.075, 0.1, 8);
      drip.rotateZ(Math.PI / 2);
      drip.translate(sign * (Math.abs(p.x) + 0.03), p.y + 0.01, p.z);
      builder.raw('ridge', drip);
    }
  }
}

/**
 * 走兽: the row of small beasts on a 垂脊, sized down toward the eave.
 * Each beast is seated on the ridge's top face (centre + half its 0.42 height),
 * so the body starts at the cap instead of floating above it.
 */
function ridgeBeasts(builder, points, count = 7) {
  for (let i = 0; i < count; i += 1) {
    const t = 0.14 + (i / count) * 0.52;
    const idx = Math.min(points.length - 2, Math.floor(t * (points.length - 1)));
    const p = points[idx];
    const scale = 1 - i * 0.07;
    const cap = p.y + 0.21;
    const body = new THREE.BoxGeometry(0.3 * scale, 0.4 * scale, 0.46 * scale);
    body.translate(p.x, cap + 0.2 * scale, p.z);
    builder.raw('ridge', body);
    const head = new THREE.BoxGeometry(0.24 * scale, 0.24 * scale, 0.24 * scale);
    head.translate(p.x, cap + 0.48 * scale, p.z + 0.18 * scale);
    builder.raw('ridge', head);
  }
}

/** 正吻: the large dragon fish on each end of the 正脊. */
function chiwen(builder, x, y, z, scale, flip) {
  const shape = chiwenShape(scale);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.42 * scale,
    bevelEnabled: true,
    bevelSize: 0.04 * scale,
    bevelThickness: 0.04 * scale,
    bevelSegments: 1,
    curveSegments: 10,
  });
  geometry.center();
  geometry.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(x, y + 1.05 * scale, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, flip ? Math.PI : 0, 0)),
    new THREE.Vector3(1, 1, 1),
  ));
  builder.raw('ridge', geometry);
}

export function buildRoof(root, materials, { halfX, halfZ }) {
  const builder = new Builder();
  const lower = ROOF.lower;
  const upper = ROOF.upper;
  const ridgeHalf = upper.eaveX - upper.eaveZ; // hip roof: ridge = width − depth

  // ---- 下层腰檐 ----
  const lowerFaces = roofShell(builder, 'tile', lower, {
    topX: lower.topX, topZ: lower.topZ, yTop: lower.topY,
    tiles: 92, corrugation: 0.13, sag: 0.1, underside: true,
  });
  rafters(builder, lower);

  // 围脊: where the skirt roof meets the upper storey, a raised band runs all round.
  const bandY = lower.topY + 0.28;
  ridgeChain(builder, 'ridge', [
    new THREE.Vector3(-lower.topX, bandY, lower.topZ),
    new THREE.Vector3(lower.topX, bandY, lower.topZ),
  ], 0.52, 0.42);
  ridgeChain(builder, 'ridge', [
    new THREE.Vector3(-lower.topX, bandY, -lower.topZ),
    new THREE.Vector3(lower.topX, bandY, -lower.topZ),
  ], 0.52, 0.42);
  ridgeChain(builder, 'ridge', [
    new THREE.Vector3(lower.topX, bandY, -lower.topZ),
    new THREE.Vector3(lower.topX, bandY, lower.topZ),
  ], 0.52, 0.42);
  ridgeChain(builder, 'ridge', [
    new THREE.Vector3(-lower.topX, bandY, -lower.topZ),
    new THREE.Vector3(-lower.topX, bandY, lower.topZ),
  ], 0.52, 0.42);

  // 戗脊 on the four lower corners. A hip edge is the u = ±1 line of a face, so
  // walking that line on the front face traces the corner ridge exactly.
  const lowerFront = lowerFaces.find((face) => face.side === 'front');
  for (const u of [-1, 1]) {
    const points = [];
    for (let i = 0; i <= 12; i += 1) {
      const p = faceSample(lowerFront.params, u, (i / 12) * 0.96);
      points.push(new THREE.Vector3(p.x, p.y + 0.2, p.z));
    }
    ridgeChain(builder, 'ridge', points, 0.36, 0.3);
    ridgeBeasts(builder, points, 5);
  }

  // ---- 上层檐 (the main hip roof) ----
  const upperFaces = roofShell(builder, 'tile', upper, {
    topX: ridgeHalf, topZ: 0, yTop: upper.ridgeY,
    tiles: 96, corrugation: 0.14, sag: 0.14, underside: true,
  });
  rafters(builder, upper);

  // 正脊 with 吻 at both ends
  ridgeChain(builder, 'ridge', [
    new THREE.Vector3(-ridgeHalf - 0.3, upper.ridgeY + 0.42, 0),
    new THREE.Vector3(ridgeHalf + 0.3, upper.ridgeY + 0.42, 0),
  ], 0.8, 1.05);
  chiwen(builder, ridgeHalf + 0.55, upper.ridgeY + 0.55, 0, 1.55, true);
  chiwen(builder, -ridgeHalf - 0.55, upper.ridgeY + 0.55, 0, 1.55, false);

  // 垂脊: from each ridge end down the hip to the eave corner.
  const upperFront = upperFaces.find((face) => face.side === 'front');
  for (const u of [-1, 1]) {
    const points = [];
    for (let i = 0; i <= 18; i += 1) {
      const p = faceSample(upperFront.params, u, i / 18);
      points.push(new THREE.Vector3(p.x, p.y + 0.3, p.z));
    }
    ridgeChain(builder, 'ridge', points, 0.46, 0.42);
    ridgeBeasts(builder, points, 9);
  }

  // ---- 上层墙体: the short storey between the two eaves ----
  const wallX = halfX + 0.9;
  const wallZ = halfZ + 0.9;
  const wallY0 = lower.topY + 0.45;
  const wallY1 = upper.eaveY - 0.75;
  builder.span('wood', -wallX, wallY0, wallZ - 0.2, wallX, wallY1, wallZ);
  builder.span('wood', -wallX, wallY0, -wallZ, wallX, wallY1, -wallZ + 0.2);
  builder.span('wood', wallX - 0.2, wallY0, -wallZ, wallX, wallY1, wallZ);
  builder.span('wood', -wallX, wallY0, -wallZ, -wallX + 0.2, wallY1, wallZ);
  // 上层额枋 + 斗拱 band under the upper eave
  builder.span('beam', -wallX - 0.2, wallY1, wallZ - 0.3, wallX + 0.2, upper.eaveY, wallZ + 0.3);
  builder.span('beam', -wallX - 0.2, wallY1, -wallZ - 0.3, wallX + 0.2, upper.eaveY, -wallZ + 0.3);
  builder.span('beam', wallX - 0.3, wallY1, -wallZ, wallX + 0.3, upper.eaveY, wallZ);
  builder.span('beam', -wallX - 0.3, wallY1, -wallZ, -wallX + 0.3, upper.eaveY, wallZ);
  // Upper storey windows (横披窗) so the band is not a blank red stripe.
  const windowTop = Math.min(wallY1 - 0.25, wallY0 + 1.7);
  for (let i = -5; i <= 5; i += 1) {
    const x = i * 5.4;
    if (Math.abs(x) > wallX - 2) continue;
    builder.span('lattice', x - 1.9, wallY0 + 0.35, wallZ - 0.06, x + 1.9, windowTop, wallZ + 0.02);
    builder.span('lattice', x - 1.9, wallY0 + 0.35, -wallZ - 0.02, x + 1.9, windowTop, -wallZ + 0.06);
  }

  const meshes = builder.flush(root, materials);
  for (const mesh of meshes) mesh.name = `roof:${mesh.name}`;
  return meshes;
}
