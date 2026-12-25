// hall.js — 太和殿 body: 檐柱 colonnade, 隔扇门, 额枋 with 彩画, 斗拱 tiers and the
// 重檐 double eave. Everything is dimensioned from the real building:
// 面阔 60 m over 11 bays, 进深 33.3 m over 5 bays, 通高 35 m above the terrace.
import * as THREE from 'three';
import {
  Builder, columnGeometry, doorLeafGeometry, dougongGeometry,
} from './kit.js';

export const HALL = {
  // Column grid, measured from the building centre.
  bayCount: 11,
  bays: [5.6, 5.2, 5.2, 5.2, 5.2, 5.6, 5.2, 5.2, 5.2, 5.2, 5.6], // 明间 widest at both ends
  depthBays: 5,
  depth: [6.6, 6.6, 6.9, 6.6, 6.6],
  columnHeight: 12.7,
  columnRadius: 0.42,
  eaveLower: 15.6,   // underside of the lower eave
  eaveUpper: 24.4,   // underside of the upper eave
  ridge: 35.0,       // top of the 正脊
  terraceTop: 8.1,
};

/** Cumulative bay edges from the centre. */
function bayEdges(bays) {
  const total = bays.reduce((a, b) => a + b, 0);
  const edges = [-total / 2];
  let acc = -total / 2;
  for (const b of bays) { acc += b; edges.push(acc); }
  return edges;
}

export function buildHall(root, materials) {
  const builder = new Builder();
  const xEdges = bayEdges(HALL.bays);
  const zEdges = bayEdges(HALL.depth);
  const y0 = HALL.terraceTop;
  const colTop = y0 + HALL.columnHeight;
  const halfX = xEdges[xEdges.length - 1];
  const halfZ = zEdges[zEdges.length - 1];

  // ---- 台明 (the hall's own low stone plinth on the top tier) ----
  builder.span('marble', -halfX - 1.2, y0, -halfZ - 1.2, halfX + 1.2, y0 + 0.55, halfZ + 1.2);
  builder.span('goldenBrick', -halfX - 0.9, y0 + 0.55, -halfZ - 0.9, halfX + 0.9, y0 + 0.6, halfZ + 0.9);

  // 台明 steps: the plinth is 0.6 m above the terrace, and there was no stair up
  // to it — the player simply walked into a vertical face and popped on top.
  //
  // Two risers of 0.3 m. Each tread spans from its own front edge all the way back
  // to the plinth, so the upper tread is supported by the lower one rather than
  // floating in front of the wall.
  const stepDepth = 0.8;
  const plinthFront = halfZ + 1.2;
  for (let step = 0; step < 2; step += 1) {
    const yStep = y0 + 0.6 - (step + 1) * 0.3;
    // step 0 = lower/outer, step 1 = upper/inner
    const zNear = plinthFront + step * stepDepth;
    builder.span('marble', -6.4, yStep, zNear, 6.4, yStep + 0.3, plinthFront + stepDepth * 2);
  }
  // 垂带 cheeks on both sides of the stair.
  for (const sx of [-1, 1]) {
    const cheek = new THREE.BoxGeometry(0.4, 1.0, stepDepth * 2 + 0.4);
    cheek.translate(sx * 6.6, y0 + 0.5, plinthFront + stepDepth);
    builder.raw('marble', cheek);
  }

  // ---- 檐柱: the outer colonnade, on every grid intersection ----
  // ---- 檐柱: the outer colonnade, on every grid intersection ----
  //
  // Real 檐柱 have 侧脚 and 收分: the outer ring leans in by about 1% of its height
  // and the shaft tapers toward the top. Both are small, and both are the reason a
  // colonnade reads as carrying load instead of standing as a row of pipes.
  const leanFactor = 0.011;
  const placeColumn = (x, z, radius, height, taper) => {
    columnGeometry(builder, 'column', [x, y0 + 0.6, z], {
      height,
      radius,
      // Lean toward the building centre, proportional to height and to how far
      // out the column stands — corners lean most, centre bays barely at all.
      leanX: -Math.sign(x) * Math.min(Math.abs(x) * leanFactor, 0.34),
      leanZ: -Math.sign(z) * Math.min(Math.abs(z) * leanFactor, 0.20),
      taper,
      segments: 20,
    });
    builder.cylinder('marbleDark', radius * 1.5, radius * 1.7, 0.28, 16, [x, y0 + 0.72, z]);
  };

  for (const x of xEdges) {
    for (const z of [zEdges[0], zEdges[zEdges.length - 1]]) {
      placeColumn(x, z, HALL.columnRadius, HALL.columnHeight, 0.87);
    }
  }
  for (const z of zEdges.slice(1, -1)) {
    for (const x of [xEdges[0], xEdges[xEdges.length - 1]]) {
      placeColumn(x, z, HALL.columnRadius, HALL.columnHeight, 0.87);
    }
  }
  // Inner 金柱 ring, set one bay in — visible through the open doors.
  for (const x of xEdges.slice(1, -1)) {
    for (const z of [zEdges[1], zEdges[zEdges.length - 2]]) {
      columnGeometry(builder, 'column', [x, y0 + 0.6, z], {
        height: HALL.columnHeight + 2.4,
        radius: HALL.columnRadius * 0.96,
        taper: 0.88,
        segments: 18,
      });
    }
  }

  // ---- 额枋 / 平板枋: the architrave band that carries the brackets ----
  const bandY = colTop - 1.5;
  builder.span('beam', -halfX - 0.5, bandY, halfZ - 0.36, halfX + 0.5, colTop, halfZ + 0.36);
  builder.span('beam', -halfX - 0.5, bandY, -halfZ - 0.36, halfX + 0.5, colTop, -halfZ + 0.36);
  builder.span('beam', halfX - 0.36, bandY, -halfZ, halfX + 0.36, colTop, halfZ);
  builder.span('beam', -halfX - 0.36, bandY, -halfZ, -halfX + 0.36, colTop, halfZ);
  // 平板枋: the flat cap plate the bracket sets stand on
  builder.span('beamPlain', -halfX - 0.62, colTop, halfZ - 0.5, halfX + 0.62, colTop + 0.34, halfZ + 0.5);
  builder.span('beamPlain', -halfX - 0.62, colTop, -halfZ - 0.5, halfX + 0.62, colTop + 0.34, -halfZ + 0.5);
  builder.span('beamPlain', halfX - 0.5, colTop, -halfZ, halfX + 0.5, colTop + 0.34, halfZ);
  builder.span('beamPlain', -halfX - 0.5, colTop, -halfZ, -halfX + 0.5, colTop + 0.34, halfZ);
  // 雀替 under every architrave bay: the small bracket that softens the corner.
  for (const x of xEdges) {
    for (const sz of [1, -1]) {
      const g = new THREE.BoxGeometry(0.9, 0.5, 0.42);
      g.translate(x, bandY - 0.25, sz * (halfZ - 0.1));
      builder.raw('goldDim', g);
    }
  }

  // ---- 斗拱: one set per bay per side, on the 平板枋 ----
  const dougong = dougongGeometry(0.2, 4);
  const dgY = colTop + 0.34;
  const placeSet = (x, z, yaw) => {
    const g = dougong.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(x, dgY, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
      new THREE.Vector3(1, 1, 1),
    ));
    builder.raw('beamPlain', g);
  };
  // 平身科 between columns, plus 柱头科 over each column.
  for (let i = 0; i < HALL.bays.length; i += 1) {
    const xMid = (xEdges[i] + xEdges[i + 1]) / 2;
    for (const sz of [1, -1]) {
      placeSet(xMid, sz * (halfZ + 0.42), sz > 0 ? 0 : Math.PI);
      placeSet(xEdges[i], sz * (halfZ + 0.42), sz > 0 ? 0 : Math.PI);
    }
  }
  for (let j = 0; j < HALL.depthBays; j += 1) {
    const zMid = (zEdges[j] + zEdges[j + 1]) / 2;
    for (const sx of [1, -1]) {
      placeSet(sx * (halfX + 0.42), zMid, sx > 0 ? Math.PI / 2 : -Math.PI / 2);
      placeSet(sx * (halfX + 0.42), zEdges[j], sx > 0 ? Math.PI / 2 : -Math.PI / 2);
    }
  }

  // ---- 隔扇门 and 槛窗: the wall plane between the columns ----
  //
  // The three central bays (明间 + 两次间) are the entrance. Their door leaves are
  // swung open against the jambs rather than standing closed in the opening: the
  // hall has to be walkable, and a closed door would make the whole interior a
  // painted backdrop.
  const wallZ = halfZ - 0.12;
  const openBays = [];
  for (let i = 0; i < HALL.bays.length; i += 1) {
    const width = xEdges[i + 1] - xEdges[i] - 0.9;
    const xMid = (xEdges[i] + xEdges[i + 1]) / 2;
    const isDoorBay = i >= 4 && i <= 6;
    const leafH = isDoorBay ? 5.6 : 3.4;
    const leaves = 4;
    for (let k = 0; k < leaves; k += 1) {
      const leafW = width / leaves;
      const leaf = doorLeafGeometry({ width: leafW, height: leafH, lattice: 4, bar: 0.05 });
      if (isDoorBay) {
        // Open leaves, folded back against the jambs.
        //
        // `doorLeafGeometry` builds the leaf in the XY plane centred on the origin,
        // spanning x in [-w/2, w/2] and y in [0, height]. It is NOT anchored at the
        // bottom-centre. Treating it as if it were dropped every leaf by half its
        // height and, after the 90° swing, pushed the pairs into each other — which
        // is what "doors floating in the air" looked like.
        //
        // The transform below is written as hinge → rotate → translate along the
        // leaf's own (now rotated) x axis, so each pair stacks cleanly behind its
        // jamb.
        const leftPair = k < 2;
        const hingeX = leftPair ? xMid - width / 2 : xMid + width / 2;
        const yaw = leftPair ? Math.PI / 2 : -Math.PI / 2;
        // Distance from the hinge along the leaf, to its centre.
        const along = leafW / 2 + (k % 2) * leafW;
        const m = new THREE.Matrix4()
          .makeTranslation(hingeX, y0 + 0.6 + leafH / 2, wallZ - 0.1)
          .multiply(new THREE.Matrix4().makeRotationY(yaw))
          .multiply(new THREE.Matrix4().makeTranslation(leftPair ? -along : along, 0, 0));
        leaf.applyMatrix4(m);
      } else {
        leaf.applyMatrix4(new THREE.Matrix4().makeTranslation(
          xMid - width / 2 + leafW * (k + 0.5), y0 + 0.6 + leafH / 2, wallZ,
        ));
      }
      builder.raw('door', leaf);
    }
    if (isDoorBay) {
      // Record the opening at the bay's full clear width, not inset.
      //
      // The three entrance bays are adjacent. Insetting each opening by 0.35 m
      // left a 0.45 m sliver of "wall" between every pair of bays — which the
      // collision build faithfully turned into a pillar in the middle of the
      // doorway. The bay edges are already inside the columns, so the full width
      // is the correct clear span.
      openBays.push({ x0: xMid - width / 2, x1: xMid + width / 2, z: wallZ });
    }
    // 槛墙 below the windows, 横披窗 above
    if (!isDoorBay) {
      builder.span('wood', xMid - width / 2, y0 + 0.6, wallZ - 0.06, xMid + width / 2, y0 + 0.6 + 0.9, wallZ + 0.06);
      builder.span('wood', xMid - width / 2, y0 + 4.0, wallZ - 0.06, xMid + width / 2, y0 + 5.2, wallZ + 0.06);
    }
    // 横披窗 above every bay, including the open ones: the transom is a lintel.
    builder.span('wood', xMid - width / 2, y0 + 6.2, wallZ - 0.05, xMid + width / 2, y0 + 7.4, wallZ + 0.05);
    // 横披窗 lattice strip
    builder.span('lattice', xMid - width / 2 + 0.2, y0 + 6.4, wallZ - 0.09, xMid + width / 2 - 0.2, y0 + 7.2, wallZ - 0.02);
    // 内衬: real 隔扇 carried paper or silk behind the lattice, and without a
    // backing plane the open-work grille lets the free-orbit camera see daylight
    // straight through the wall. One thin panel behind the leaves closes it —
    // except across the three entrance bays, where it would seal the doorway.
    if (!isDoorBay) {
      builder.span('shoji', xMid - width / 2 + 0.1, y0 + 0.62, wallZ - 0.2,
        xMid + width / 2 - 0.1, y0 + 7.2, wallZ - 0.16);
    }
  }
  // Side and rear walls: solid 槛墙 with a window band, so the interior reads as enclosed.
  for (const sx of [1, -1]) {
    const x = sx * (halfX - 0.12);
    for (let j = 0; j < HALL.depthBays; j += 1) {
      const width = zEdges[j + 1] - zEdges[j] - 0.9;
      const zMid = (zEdges[j] + zEdges[j + 1]) / 2;
      builder.span('wood', x - 0.06, y0 + 0.6, zMid - width / 2, x + 0.06, y0 + 3.0, zMid + width / 2);
      builder.span('lattice', x - 0.1, y0 + 3.2, zMid - width / 2, x + 0.1, y0 + 5.4, zMid + width / 2);
      builder.span('wood', x - 0.06, y0 + 5.6, zMid - width / 2, x + 0.06, y0 + 7.4, zMid + width / 2);
    }
  }
  for (let i = 0; i < HALL.bays.length; i += 1) {
    const width = xEdges[i + 1] - xEdges[i] - 0.9;
    const xMid = (xEdges[i] + xEdges[i + 1]) / 2;
    builder.span('wood', xMid - width / 2, y0 + 0.6, -halfZ - 0.06, xMid + width / 2, y0 + 3.0, -halfZ + 0.06);
    builder.span('lattice', xMid - width / 2, y0 + 3.2, -halfZ - 0.1, xMid + width / 2, y0 + 5.4, -halfZ + 0.1);
    builder.span('wood', xMid - width / 2, y0 + 5.6, -halfZ - 0.06, xMid + width / 2, y0 + 7.4, -halfZ + 0.06);
  }
  // 内檐 floor so the open doors do not show a hollow box.
  builder.span('goldenBrick', -halfX + 0.4, y0 + 0.58, -halfZ + 0.4, halfX - 0.4, y0 + 0.6, halfZ - 0.4);

  // 天花: a ceiling slab over the whole hall.
  //
  // Without it, the free-orbit camera can look up under the eave and see straight
  // through the bracket gaps to the sky — the building reads as a film set with no
  // interior. The slab sits just above the 斗拱 tier so it closes the view from
  // below without hiding the brackets themselves.
  const ceilingY = colTop + 1.15;
  builder.span('beamPlain', -halfX + 0.3, ceilingY, -halfZ + 0.3, halfX - 0.3, ceilingY + 0.45, halfZ - 0.3);
  // 藻井: a coffered centre panel, so the ceiling is not one flat plane.
  const cofferStep = 3.2;
  for (let cx = -halfX + 4; cx <= halfX - 4; cx += cofferStep) {
    for (let cz = -halfZ + 4; cz <= halfZ - 4; cz += cofferStep) {
      builder.box('goldDim', [0.12, 0.18, cofferStep * 0.9], [cx, ceilingY - 0.05, cz]);
      builder.box('goldDim', [cofferStep * 0.9, 0.18, 0.12], [cx, ceilingY - 0.05, cz]);
    }
  }
  // 梁架: the exposed transverse beams the ceiling rests on.
  for (const z of zEdges) {
    builder.span('beam', -halfX + 0.2, ceilingY - 0.55, z - 0.26, halfX - 0.2, ceilingY, z + 0.26);
  }

  // ---- 匾额 above the central doors ----
  const plaque = new THREE.PlaneGeometry(4.6, 1.72);
  plaque.translate(0, y0 + 8.4, halfZ + 0.05);
  builder.raw('plaque', plaque);
  builder.span('gold', -2.42, y0 + 7.5, halfZ + 0.02, 2.42, y0 + 9.3, halfZ + 0.04);

  const meshes = builder.flush(root, materials);
  for (const mesh of meshes) mesh.name = `hall:${mesh.name}`;

  // ---- walkable data ----
  // The 台明 plinth the hall stands on, the wall runs (with the three entrance bays
  // left open), and the outer column ring. Every entry is derived from the same
  // numbers that placed the geometry above, so the collision cannot drift.
  const surfaces = [{
    kind: 'flat', x0: -halfX - 1.2, x1: halfX + 1.2,
    z0: -halfZ - 1.2, z1: halfZ + 1.2, y: y0 + 0.6, tag: 'hall-floor',
  }];
  // The 台明 stair: two treads from the terrace up to the plinth. Without these the
  // plinth face is a 0.6 m vertical wall and the body pops on top of it.
  const plinthFrontZ = halfZ + 1.2;
  const plinthStepDepth = 0.8;
  for (let step = 0; step < 2; step += 1) {
    surfaces.push({
      kind: 'flat', x0: -6.4, x1: 6.4,
      z0: plinthFrontZ + step * plinthStepDepth,
      z1: plinthFrontZ + plinthStepDepth * 2,
      y: y0 + 0.6 - (step + 1) * 0.3,
      tag: 'plinth-stair',
    });
  }
  const walls = [];

  // 台明 face: a wall everywhere except the stair opening. The hall floor surface
  // above already reports the plinth height for any point inside it, so without
  // this the player walks up a 0.6 m vertical face.
  walls.push({
    x0: -halfX - 1.2, x1: -6.4, z0: plinthFrontZ - 0.25, z1: plinthFrontZ + 0.05,
    y0: y0, y1: y0 + 0.6, kind: 'plinth-face',
  });
  walls.push({
    x0: 6.4, x1: halfX + 1.2, z0: plinthFrontZ - 0.25, z1: plinthFrontZ + 0.05,
    y0: y0, y1: y0 + 0.6, kind: 'plinth-face',
  });
  // The other three plinth faces, and the stair cheeks.
  walls.push({
    x0: -halfX - 1.2, x1: halfX + 1.2, z0: -halfZ - 1.45, z1: -halfZ - 1.15,
    y0: y0, y1: y0 + 0.6, kind: 'plinth-face',
  });
  for (const sx of [-1, 1]) {
    walls.push({
      x0: sx * halfX + 1.0, x1: sx * halfX + 1.45, z0: -halfZ - 1.2, z1: halfZ + 1.2,
      y0: y0, y1: y0 + 0.6, kind: 'plinth-face',
    });
    walls.push({
      x0: sx * 6.4 - 0.2, x1: sx * 6.4 + 0.2,
      z0: plinthFrontZ, z1: plinthFrontZ + plinthStepDepth * 2,
      y0: y0, y1: y0 + 1.0, kind: 'plinth-cheek',
    });
  }

  // Front wall in segments, skipping the door openings.
  //
  // Adjacent openings are merged first: three door bays that share an edge are one
  // opening, and treating them as three produced a thin wall sliver in the gaps.
  const mergedOpenings = [];
  for (const gap of openBays.slice().sort((a, b) => a.x0 - b.x0)) {
    const last = mergedOpenings[mergedOpenings.length - 1];
    if (last !== undefined && gap.x0 <= last.x1 + 0.01) {
      last.x1 = Math.max(last.x1, gap.x1);
    } else {
      mergedOpenings.push({ x0: gap.x0, x1: gap.x1 });
    }
  }
  const frontSegments = [];
  let cursor = -halfX;
  for (const gap of mergedOpenings) {
    if (gap.x0 > cursor) frontSegments.push([cursor, gap.x0]);
    cursor = gap.x1;
  }
  if (cursor < halfX) frontSegments.push([cursor, halfX]);
  for (const [x0, x1] of frontSegments) {
    walls.push({ x0, x1, z0: wallZ - 0.2, z1: wallZ + 0.2, y0: y0 + 0.6, y1: y0 + 7.4, kind: 'wall' });
  }
  // Rear wall and the two side walls are solid.
  walls.push({ x0: -halfX, x1: halfX, z0: -halfZ - 0.2, z1: -halfZ + 0.2, y0: y0 + 0.6, y1: y0 + 7.4, kind: 'wall' });
  walls.push({ x0: -halfX - 0.2, x1: -halfX + 0.2, z0: -halfZ, z1: halfZ, y0: y0 + 0.6, y1: y0 + 7.4, kind: 'wall' });
  walls.push({ x0: halfX - 0.2, x1: halfX + 0.2, z0: -halfZ, z1: halfZ, y0: y0 + 0.6, y1: y0 + 7.4, kind: 'wall' });

  // Columns: square colliders are enough at player scale, and far cheaper than
  // capsule tests against 20-sided cylinders.
  const columnWalls = [];
  const r = HALL.columnRadius + 0.06;
  for (const x of xEdges) {
    for (const z of [zEdges[0], zEdges[zEdges.length - 1]]) {
      columnWalls.push({ x0: x - r, x1: x + r, z0: z - r, z1: z + r, y0: y0 + 0.6, y1: colTop, kind: 'column' });
    }
  }
  for (const z of zEdges.slice(1, -1)) {
    for (const x of [xEdges[0], xEdges[xEdges.length - 1]]) {
      columnWalls.push({ x0: x - r, x1: x + r, z0: z - r, z1: z + r, y0: y0 + 0.6, y1: colTop, kind: 'column' });
    }
  }
  for (const x of xEdges.slice(1, -1)) {
    for (const z of [zEdges[1], zEdges[zEdges.length - 2]]) {
      columnWalls.push({ x0: x - r, x1: x + r, z0: z - r, z1: z + r, y0: y0 + 0.6, y1: colTop, kind: 'column' });
    }
  }

  return { meshes, xEdges, zEdges, halfX, halfZ, y0, colTop, surfaces, walls: [...walls, ...columnWalls] };
}
