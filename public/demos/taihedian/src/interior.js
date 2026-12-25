// interior.js — the hall's inside: 藻井 caisson ceiling, 金砖 floor, the 蟠龙柱
// dragon columns around the throne, the 须弥座 throne platform and its 宝座.
//
// Everything here is only visible because the camera can now orbit freely; a
// closed hall with a modelled interior is what makes that freedom worth having.
import * as THREE from 'three';
import { Builder } from './kit.js';

/** 蟠龙柱: a column with a coiled dragon relief spiralling up it. */
function dragonColumn(builder, x, z, y0, height, radius) {
  builder.cylinder('column', radius, radius * 1.04, height, 20, [x, y0 + height / 2, z]);
  builder.cylinder('marbleDark', radius * 1.45, radius * 1.6, 0.3, 18, [x, y0 + 0.15, z]);
  // 沥粉贴金: the dragon body is a helix of gold segments standing proud of the shaft.
  const turns = 2.4;
  const segments = 54;
  for (let i = 0; i < segments; i += 1) {
    const t = i / segments;
    const angle = t * turns * Math.PI * 2;
    const y = y0 + 1.1 + t * (height - 2.2);
    // The body thins toward head and tail, thickest at mid-coil.
    const thickness = 0.055 + Math.sin(t * Math.PI) * 0.085;
    const r = radius + thickness * 0.55;
    builder.box('gold',
      [thickness * 2.1, thickness * 2.6, thickness * 2.1],
      [x + Math.cos(angle) * r, y, z + Math.sin(angle) * r],
      [0, -angle, Math.sin(t * Math.PI) * 0.35]);
  }
  // Head: a heavier gold block near the top, facing outward.
  const headAngle = turns * Math.PI * 2;
  builder.box('gold', [0.34, 0.3, 0.4],
    [x + Math.cos(headAngle) * (radius + 0.16), y0 + height - 1.5,
      z + Math.sin(headAngle) * (radius + 0.16)], [0, -headAngle, 0]);
  // 云纹 rings at top and bottom of the shaft.
  for (const y of [y0 + 0.75, y0 + height - 0.9]) {
    builder.cylinder('goldDim', radius * 1.12, radius * 1.12, 0.16, 20, [x, y, z]);
  }
}

/** 宝座: the throne itself, on its dais. */
function throne(builder, x, y, z) {
  // 须弥座 dais
  builder.box('marble', [6.2, 0.5, 4.2], [x, y + 0.25, z]);
  builder.box('marbleDark', [5.6, 0.7, 3.6], [x, y + 0.85, z]);
  builder.box('marble', [5.9, 0.22, 3.9], [x, y + 1.31, z]);
  // 宝座 seat
  const seatY = y + 1.42;
  builder.box('gold', [2.4, 0.18, 1.7], [x, seatY, z]);
  builder.box('wood', [2.2, 0.62, 1.5], [x, seatY + 0.42, z]);
  // 靠背 with a raised 云龙 panel
  builder.box('gold', [2.5, 1.9, 0.2], [x, seatY + 1.1, z - 0.75]);
  builder.box('goldDim', [2.0, 1.5, 0.1], [x, seatY + 1.15, z - 0.62]);
  // arms
  for (const sx of [-1, 1]) {
    builder.box('gold', [0.18, 0.5, 1.5], [x + sx * 1.16, seatY + 0.5, z]);
    builder.box('gold', [0.22, 0.9, 0.22], [x + sx * 1.16, seatY + 0.95, z + 0.68]);
  }
  // 脚踏
  builder.box('wood', [1.8, 0.14, 0.7], [x, seatY - 0.32, z + 1.15]);
  // 屏风 behind, three leaves
  for (const [dx, w, h] of [[-2.4, 2.0, 3.4], [0, 2.6, 4.2], [2.4, 2.0, 3.4]]) {
    builder.box('wood', [w, h, 0.16], [x + dx, seatY + h / 2 - 0.2, z - 1.5]);
    builder.box('goldDim', [w * 0.82, h * 0.8, 0.08], [x + dx, seatY + h / 2 - 0.2, z - 1.4]);
  }
}

/** 藻井: the coffered caisson ceiling over the throne, with its central 蟠龙. */
function caisson(builder, x, y, z, radius) {
  const rings = 4;
  for (let i = 0; i < rings; i += 1) {
    const r = radius * (1 - i / rings);
    const h = 0.42 + i * 0.34;
    // Octagonal ring of beams, stepping inward and upward.
    const sides = 8;
    for (let s = 0; s < sides; s += 1) {
      const a0 = (s / sides) * Math.PI * 2;
      const a1 = ((s + 1) / sides) * Math.PI * 2;
      const mid = (a0 + a1) / 2;
      const span = 2 * r * Math.sin(Math.PI / sides);
      builder.box('goldDim',
        [span, 0.26, 0.3],
        [x + Math.cos(mid) * r, y - h, z + Math.sin(mid) * r],
        [0, -mid, 0]);
      builder.box('beam',
        [span * 0.94, 0.18, 0.16],
        [x + Math.cos(mid) * r * 0.97, y - h - 0.2, z + Math.sin(mid) * r * 0.97],
        [0, -mid, 0]);
    }
  }
  // 蟠龙: a coiled gold dragon hanging in the centre of the well.
  const coilRings = 26;
  for (let i = 0; i < coilRings; i += 1) {
    const t = i / coilRings;
    const angle = t * Math.PI * 5;
    const r = radius * 0.34 * (1 - t * 0.55);
    builder.box('gold', [0.2, 0.22, 0.2],
      [x + Math.cos(angle) * r, y - 0.6 - t * 1.5, z + Math.sin(angle) * r],
      [0, -angle, 0]);
  }
  builder.cylinder('gold', 0.26, 0.34, 0.3, 12, [x, y - 2.3, z]);
}

/**
 * @param {THREE.Object3D} root
 * @param {Record<string, THREE.Material>} materials
 * @param {{halfX:number, halfZ:number, y0:number}} hall
 */
export function buildInterior(root, materials, { halfX, halfZ, y0 }) {
  const builder = new Builder();
  const floorY = y0 + 0.62;
  const ceilingY = y0 + 14.0;
  const surfaces = [];
  const walls = [];

  // ---- 金砖 floor, slightly inset from the walls ----
  builder.span('goldenBrick', -halfX + 0.5, floorY, -halfZ + 0.5, halfX - 0.5, floorY + 0.02, halfZ - 0.5);

  // ---- 蟠龙柱: six columns flanking the throne, set back with the dais ----
  const dragonCols = [
    [-9.5, -11.0], [9.5, -11.0],
    [-9.5, 0.0], [9.5, 0.0],
    [-16.5, -5.5], [16.5, -5.5],
  ];
  for (const [x, z] of dragonCols) {
    dragonColumn(builder, x, z, floorY, 11.2, 0.52);
    // A column is solid: without this the player walks through a 1 m thick shaft.
    walls.push({
      x0: x - 0.6, x1: x + 0.6, z0: z - 0.6, z1: z + 0.6,
      y0: floorY, y1: floorY + 11.2, kind: 'dragon-column',
    });
  }

  // ---- 宝座 and its dais, on the centre line, facing the doors ----
  //
  // The dais sits 7 m back from the door wall rather than 3.4 m: at the old depth
  // the screen wall behind the throne left only 2.5 m of clearance, so a third-person
  // camera standing on the dais stair had nowhere to go and collapsed onto the
  // player's head. Moving the throne north gives the camera a usable room to back
  // into.
  const dais = { x: 0, z: -8.5, w: 6.2, d: 4.2, h: 1.42 };
  throne(builder, dais.x, floorY, dais.z);
  const daisFront = dais.z + dais.d / 2;
  // Solid dais, minus the stair notch on the front.
  walls.push({
    x0: dais.x - dais.w / 2, x1: dais.x + dais.w / 2,
    z0: dais.z - dais.d / 2, z1: daisFront - 1.2,
    y0: floorY, y1: floorY + dais.h, kind: 'throne-dais',
  });
  // The dais top itself is walkable, so the player can stand beside the throne.
  surfaces.push({
    kind: 'flat', x0: dais.x - dais.w / 2, x1: dais.x + dais.w / 2,
    z0: dais.z - dais.d / 2, z1: daisFront - 1.2,
    y: floorY + dais.h, tag: 'throne-dais',
  });
  // Risers up the dais front, 2.4 m wide.
  //
  // The riser height is capped by the controller's STEP_HEIGHT (0.65 m). The dais
  // is 1.42 m, so two risers would be 0.71 m each — just over the limit, which is
  // why the player stopped dead at the stair. Three risers of 0.47 m climb cleanly.
  const daisSteps = 3;
  const daisRise = dais.h / daisSteps;          // 0.473 m per riser
  const daisTread = 0.5;
  for (let i = 0; i < daisSteps; i += 1) {
    // i = 0 is the outer (lowest) tread.
    const yTop = floorY + daisRise * (i + 1);
    const zNear = daisFront - daisTread * (i + 1);
    const zFar = daisFront - daisTread * i;
    builder.span('marble', -1.2, yTop - daisRise, zNear, 1.2, yTop, zFar);
    surfaces.push({
      kind: 'flat', x0: -1.2, x1: 1.2, z0: zNear, z1: zFar,
      y: yTop, tag: 'dais-stair',
    });
  }
  // The stair cheeks and the front face either side of it.
  for (const sx of [-1, 1]) {
    walls.push({
      x0: sx * 1.2 - 0.2, x1: sx * 1.2 + 0.2,
      z0: daisFront - 1.2, z1: daisFront,
      y0: floorY, y1: floorY + dais.h, kind: 'dais-cheek',
    });
    walls.push({
      x0: sx > 0 ? 1.2 : -dais.w / 2, x1: sx > 0 ? dais.w / 2 : -1.2,
      z0: daisFront - 1.2, z1: daisFront,
      y0: floorY, y1: floorY + dais.h, kind: 'throne-dais',
    });
  }
  // The throne seat and back are solid too: a body should not stand inside them.
  walls.push({
    x0: dais.x - 1.25, x1: dais.x + 1.25,
    z0: dais.z - 1.0, z1: dais.z + 0.85,
    y0: floorY + dais.h, y1: floorY + dais.h + 2.0, kind: 'throne',
  });

  // ---- 藻井 over the throne ----
  caisson(builder, 0, ceilingY - 0.4, dais.z, 4.6);

  // ---- 梁架: the transverse beams that carry the ceiling ----
  const beamY = ceilingY - 0.85;
  for (let i = -4; i <= 4; i += 1) {
    const z = i * 4.2;
    if (Math.abs(z) > halfZ - 1) continue;
    builder.span('beam', -halfX + 0.4, beamY, z - 0.28, halfX - 0.4, beamY + 0.56, z + 0.28);
  }
  // 天花: flat coffer grid between the beams.
  builder.span('beamPlain', -halfX + 0.4, ceilingY - 0.28, -halfZ + 0.4, halfX - 0.4, ceilingY, halfZ - 0.4);

  // ---- 屏风墙 behind the throne, closing the north end ----
  builder.span('wood', -12, floorY, -halfZ + 0.6, 12, floorY + 8.4, -halfZ + 1.0);
  builder.span('goldDim', -11, floorY + 0.6, -halfZ + 1.02, 11, floorY + 7.8, -halfZ + 1.06);

  const meshes = builder.flush(root, materials);
  for (const mesh of meshes) mesh.name = `interior:${mesh.name}`;
  return { meshes, surfaces, walls };
}
