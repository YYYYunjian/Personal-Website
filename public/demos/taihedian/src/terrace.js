// terrace.js — 三台: the three-tier 须弥座 platform with 汉白玉 balustrades,
// 螭首 spouts, and the south 三出陛 stair with its 御路 carved ramp.
//
// This module also owns the walkable data for the platform: `surfaces` (flat tier
// tops and sloped flights) and `walls` (balustrades). The exploration controller
// reads those directly, so the collision shape cannot drift from the geometry.
import * as THREE from 'three';
import { Builder, balustradeBayGeometry } from './kit.js';

export const TERRACE = {
  // Each tier: half-width (x), half-depth (z), top elevation (y).
  //
  // The tiers project 5 m each. That number is not decoration: the flights rise
  // 2.7 m per tier, so a 5 m run gives a 28° stair — steep enough to read as
  // imperial, shallow enough to actually walk up. The first build projected 3 m,
  // which made a 42° face and left no room for the bottom flight at all.
  tiers: [
    { hx: 46, hz: 32, top: 2.7 },
    { hx: 41, hz: 27, top: 5.4 },
    { hx: 36, hz: 22, top: 8.1 },
  ],
  top: 8.1,
  /** Horizontal run of each stair flight, outward from the upper tier's face. */
  flightRun: 5,
  /** The stair opening in the front balustrade, half-width. */
  stairHalf: 10.6,
};

/**
 * Riser height of a stair step, in metres.
 *
 * A palace flight is about 0.15 m per riser. This is a physical constraint, not a
 * style choice: a step much taller than this cannot be walked up, which is exactly
 * what the previous 1.08 m risers did.
 */
const STAIR_RISE = 0.15;

/**
 * One 须弥座 tier.
 *
 * The first build stacked seven layers of nearly equal depth, which read as drawer
 * fronts rather than a moulding. A 须弥座 is really five bands with one deep
 * recess; the recess is what catches the shadow line, so it gets most of the
 * height and the flats stay thin.
 */
function tierProfile(builder, { hx, hz, top, bottom }) {
  const h = top - bottom;
  const layers = [
    { inset: 0.00, y0: 0.00, y1: 0.10, key: 'marble' },      // 圭角
    { inset: 0.06, y0: 0.10, y1: 0.24, key: 'marble' },      // 下枋
    { inset: 0.18, y0: 0.24, y1: 0.31, key: 'marbleDark' },  // 下枭
    { inset: 0.30, y0: 0.31, y1: 0.69, key: 'marbleDark' },  // 束腰 (the deep recess)
    { inset: 0.18, y0: 0.69, y1: 0.76, key: 'marbleDark' },  // 上枭
    { inset: 0.06, y0: 0.76, y1: 0.93, key: 'marble' },      // 上枋
    { inset: 0.02, y0: 0.93, y1: 1.00, key: 'marble' },      // 台面压边
  ];
  for (const layer of layers) {
    const ix = hx - layer.inset;
    const iz = hz - layer.inset;
    builder.span(layer.key, -ix, bottom + h * layer.y0, -iz, ix, bottom + h * layer.y1, iz);
  }
  // 云纹 relief inside the recess only — one band, not a texture on every layer.
  const wy0 = bottom + h * 0.36;
  const wy1 = bottom + h * 0.64;
  const wx = hx - 0.28;
  const wz = hz - 0.28;
  builder.span('relief', -wx, wy0, wz, wx, wy1, wz + 0.04);
  builder.span('relief', -wx, wy0, -wz - 0.04, wx, wy1, -wz);
  builder.span('relief', wx, wy0, -wz, wx + 0.04, wy1, wz);
  builder.span('relief', -wx - 0.04, wy0, -wz, -wx, wy1, wz);
}

/** 螭首: the dragon-head spout under the eave of each tier. */
function chishou(builder, x, y, z, yaw) {
  const g = new THREE.BoxGeometry(0.36, 0.28, 0.9);
  g.translate(0, 0, 0.45);
  g.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw));
  g.translate(x, y, z);
  builder.raw('marbleDark', g);
}

/** Lay balustrade bays along one straight run, and record the wall it forms. */
function runBalustrade(builder, geometry, from, to, y, outward, walls) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const length = Math.hypot(dx, dz);
  if (length < 1) return;
  const bays = Math.max(1, Math.round(length / 2.4));
  const bay = length / bays;
  const yaw = Math.atan2(dx, dz) + Math.PI / 2;
  for (let i = 0; i < bays; i += 1) {
    const t = (i + 0.5) / bays;
    const x = from.x + dx * t;
    const z = from.z + dz * t;
    const g = geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
      new THREE.Vector3(bay / 2.2, 1, 1),
    ));
    builder.raw('marble', g);
    // 螭首 every fourth bay, projecting over the tier edge below.
    if (i % 4 === 1) {
      chishou(builder, x + outward.x * 0.3, y - 0.34, z + outward.z * 0.3, Math.atan2(outward.x, outward.z));
    }
  }
  // One wall for the whole run: 0.34 m thick, 1.3 m tall. A player cannot walk
  // through a balustrade, so it has to be a collider even though it is thin.
  walls.push({
    x0: Math.min(from.x, to.x) - 0.17,
    x1: Math.max(from.x, to.x) + 0.17,
    z0: Math.min(from.z, to.z) - 0.17,
    z1: Math.max(from.z, to.z) + 0.17,
    y0: y,
    y1: y + 1.3,
    kind: 'balustrade',
  });
}

/**
 * Build the three tiers, their balustrades and the south stairs.
 * @returns {{meshes: THREE.Mesh[], surfaces: object[], walls: object[]}}
 */
export function buildTerrace(root, materials) {
  const builder = new Builder();
  const { tiers, flightRun, stairHalf } = TERRACE;
  const surfaces = [];
  const walls = [];

  let bottom = 0;
  for (const tier of tiers) {
    tierProfile(builder, { ...tier, bottom });
    // Walkable top surface, inset by the moulding's top edge.
    surfaces.push({
      kind: 'flat', x0: -(tier.hx - 0.1), x1: tier.hx - 0.1,
      z0: -(tier.hz - 0.1), z1: tier.hz - 0.1, y: tier.top, tag: 'terrace',
    });
    // The tier face is a wall, not a slope. Without this the player walks up a
    // 2.7 m vertical face, because `heightAt` happily reports the top surface for
    // any point inside the footprint.
    //
    // The front face is left out where the stairs are, and each face is built in
    // two pieces so the stair opening is a real gap rather than a wall the player
    // is expected to walk through.
    const faceY0 = bottom;
    const faceY1 = tier.top;
    const gap = stairHalf;
    // Front (+z) with the stair opening.
    walls.push({ x0: -tier.hx, x1: -gap, z0: tier.hz - 0.25, z1: tier.hz + 0.05, y0: faceY0, y1: faceY1, kind: 'terrace-face' });
    walls.push({ x0: gap, x1: tier.hx, z0: tier.hz - 0.25, z1: tier.hz + 0.05, y0: faceY0, y1: faceY1, kind: 'terrace-face' });
    // Back and sides.
    walls.push({ x0: -tier.hx, x1: tier.hx, z0: -tier.hz - 0.05, z1: -tier.hz + 0.25, y0: faceY0, y1: faceY1, kind: 'terrace-face' });
    walls.push({ x0: -tier.hx - 0.05, x1: -tier.hx + 0.25, z0: -tier.hz, z1: tier.hz, y0: faceY0, y1: faceY1, kind: 'terrace-face' });
    walls.push({ x0: tier.hx - 0.25, x1: tier.hx + 0.05, z0: -tier.hz, z1: tier.hz, y0: faceY0, y1: faceY1, kind: 'terrace-face' });
    bottom = tier.top;
  }

  const bayGeometry = balustradeBayGeometry({});
  tiers.forEach((tier, index) => {
    const inset = 0.5;
    const hx = tier.hx - inset;
    const hz = tier.hz - inset;
    const y = tier.top;
    // The south stair opening: the three flights span ±10 m, so the balustrade
    // stops clear of them on the front run only.
    runBalustrade(builder, bayGeometry, { x: -hx, z: hz }, { x: -stairHalf, z: hz }, y, { x: 0, z: 1 }, walls);
    runBalustrade(builder, bayGeometry, { x: stairHalf, z: hz }, { x: hx, z: hz }, y, { x: 0, z: 1 }, walls);
    runBalustrade(builder, bayGeometry, { x: hx, z: hz }, { x: hx, z: -hz }, y, { x: 1, z: 0 }, walls);
    runBalustrade(builder, bayGeometry, { x: hx, z: -hz }, { x: -hx, z: -hz }, y, { x: 0, z: -1 }, walls);
    runBalustrade(builder, bayGeometry, { x: -hx, z: -hz }, { x: -hx, z: hz }, y, { x: -1, z: 0 }, walls);
    // Corner posts are heavier than the run posts, and mark the tier's four corners.
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        builder.span('marble', sx * hx - 0.26, y, sz * hz - 0.26, sx * hx + 0.26, y + 1.32, sz * hz + 0.26);
        builder.box('marbleDark', [0.74, 0.26, 0.74], [sx * hx, y + 1.45, sz * hz]);
      }
    }
    // 台面铺装 on the top tier only; the lower tiers are walkways of bare stone.
    if (index === tiers.length - 1) {
      builder.span('goldenBrick', -hx + 0.6, y + 0.01, -hz + 0.6, hx - 0.6, y + 0.04, hz - 0.6);
    }
  });

  // 三出陛: three flights on the south face, the middle one carrying the 御路.
  //
  // Each flight lands on the top of its own tier at that tier's front face, and
  // runs *outward* to the edge of the tier below. Because the tiers project 5 m and
  // the flights run 5 m, every flight lands exactly on the lower tier's edge — no
  // floating, no buried steps, and a continuous walkable line from the plaza to the
  // hall.
  const flights = [];
  for (let index = 0; index < tiers.length; index += 1) {
    const to = tiers[index].top;
    const from = index === 0 ? 0 : tiers[index - 1].top;
    const zTop = tiers[index].hz;
    const zBottom = zTop + flightRun;
    flights.push({ from, to, zTop, zBottom });
  }

  // Side flights, 6.0 m wide, set just outside the 御路 cheeks (which reach ±3.9).
  for (const flight of flights) {
    for (const x of [-6.9, 6.9]) {
      buildFlight(builder, flight, x - 3.0, x + 3.0);
      surfaces.push({
        kind: 'ramp', x0: x - 3.0, x1: x + 3.0,
        z0: flight.zTop, z1: flight.zBottom,
        yTop: flight.to, yBottom: flight.from, tag: 'stair',
      });
      // 垂带: the sloped cheeks flanking each flight are solid kerbs, and they are
      // what the camera kept colliding with. Record them so the camera boom can see
      // them without falling back to a render-mesh raycast.
      for (const side of [-1, 1]) {
        const edge = x + side * 3.21;
        walls.push({
          x0: edge - 0.21, x1: edge + 0.21,
          z0: flight.zTop, z1: flight.zBottom,
          y0: flight.from, y1: flight.to + 0.9,
          kind: 'stair-cheek',
        });
      }
    }
  }

  // Central 御路: one carved ramp per tier, 7.2 m wide, on the centre line.
  for (const flight of flights) {
    buildImperialRamp(builder, flight);
    surfaces.push({
      kind: 'ramp', x0: -3.6, x1: 3.6,
      z0: flight.zTop, z1: flight.zBottom,
      yTop: flight.to, yBottom: flight.from, tag: 'imperial-ramp',
    });
    // The 御路 kerbs.
    for (const side of [-1, 1]) {
      const edge = side * 3.83;
      walls.push({
        x0: edge - 0.15, x1: edge + 0.15,
        z0: flight.zTop, z1: flight.zBottom,
        y0: flight.from, y1: flight.to + 0.5,
        kind: 'ramp-kerb',
      });
    }
  }

  const meshes = builder.flush(root, materials);
  for (const mesh of meshes) mesh.name = `terrace:${mesh.name}`;
  return { meshes, surfaces, walls };
}

/**
 * One stair flight from a lower tier to the upper tier, spanning x0..x1.
 *
 * Step count is derived from a real tread rise, not picked for looks. Each tier is
 * 2.7 m, and a Chinese palace stair rises about 0.15 m per step, so a flight is
 * 18 steps of 0.15 m with a 0.28 m tread. The earlier build used 10 steps of
 * 1.08 m — waist height per step, which no one could climb and which read as a
 * block of masonry rather than a stair.
 */
function buildFlight(builder, { from, to, zTop, zBottom }, x0, x1) {
  const dz = zBottom - zTop;
  const rise = STAIR_RISE;
  const steps = Math.max(2, Math.round((to - from) / rise));
  const stepRise = (to - from) / steps;
  const stepTread = dz / steps;
  for (let i = 0; i < steps; i += 1) {
    // Step i occupies [zTop + tread*i, zBottom] so each step is supported by the
    // one below it rather than hanging off the front edge.
    const zNear = zTop + stepTread * i;
    const y0 = from + stepRise * i;
    builder.span('marble', x0, y0, zNear, x1, y0 + stepRise, zBottom + 0.02);
  }
  // 垂带 (sloped side cheeks) follow the flight's rake and hide the step ends.
  const run = Math.hypot(dz, to - from);
  const angle = Math.atan2(to - from, dz);
  for (const side of [-1, 1]) {
    const cheek = new THREE.BoxGeometry(0.42, 0.9, run + 0.4);
    cheek.rotateX(-angle);
    cheek.translate((x0 + x1) / 2 + side * ((x1 - x0) / 2 + 0.21), (from + to) / 2 + 0.3, (zTop + zBottom) / 2);
    builder.raw('marble', cheek);
  }
}

/** The central 御路 ramp: a carved slab flush with the stair cheeks. */
function buildImperialRamp(builder, { from, to, zTop, zBottom }) {
  const dz = zBottom - zTop;
  const dy = to - from;
  const run = Math.hypot(dz, dy);
  const angle = Math.atan2(dy, dz);
  const slab = new THREE.BoxGeometry(7.2, 0.42, run + 0.3);
  slab.rotateX(-angle);
  slab.translate(0, (from + to) / 2 + 0.1, (zTop + zBottom) / 2);
  // The ramp uses its own material: a 7.2 m slab needs a finer motif than the
  // waist band's 云纹, or the carving reads as giant rings.
  builder.raw('rampRelief', slab);
  // The cheek is a kerb, not a wall: 0.3 m wide and only just proud of the slab.
  for (const side of [-1, 1]) {
    const cheek = new THREE.BoxGeometry(0.3, 0.26, run + 0.4);
    cheek.rotateX(-angle);
    cheek.translate(side * 3.68, (from + to) / 2 + 0.26, (zTop + zBottom) / 2);
    builder.raw('marble', cheek);
  }
}
