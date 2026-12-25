// props.js — the courtyard around the hall: 铜狮, 日晷, 嘉量, 香炉, the 金水河
// bridges, the 宫墙, the flanking 廊庑 and the trees that give the terrace a horizon.
import * as THREE from 'three';
import { Builder, makeRandom, dougongGeometry, hipFaceGeometry } from './kit.js';

/** 铜狮: a seated guardian lion on a marble plinth. */
function lion(builder, x, z, y, facing, scale = 1) {
  const s = scale;
  builder.box('marbleDark', [2.6 * s, 0.9 * s, 2.0 * s], [x, y + 0.45 * s, z]);
  builder.box('marble', [2.3 * s, 0.35 * s, 1.7 * s], [x, y + 0.95 * s, z]);
  const base = y + 1.12 * s;
  // haunches, chest, head, mane
  builder.box('bronze', [1.15 * s, 0.9 * s, 1.5 * s], [x, base + 0.45 * s, z + 0.1 * s]);
  builder.box('bronze', [0.95 * s, 1.25 * s, 0.85 * s], [x, base + 1.0 * s, z + 0.42 * s]);
  builder.box('bronze', [0.85 * s, 0.7 * s, 0.8 * s], [x, base + 1.75 * s, z + 0.5 * s]);
  // mane ring
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    builder.box('goldDim', [0.26 * s, 0.26 * s, 0.26 * s],
      [x + Math.cos(a) * 0.5 * s, base + 1.6 * s + Math.sin(a) * 0.42 * s, z + 0.32 * s]);
  }
  // forelegs
  for (const sx of [-1, 1]) {
    builder.box('bronze', [0.3 * s, 1.1 * s, 0.34 * s], [x + sx * 0.42 * s, base + 0.55 * s, z + 0.78 * s]);
    builder.box('bronze', [0.38 * s, 0.22 * s, 0.46 * s], [x + sx * 0.42 * s, base + 0.11 * s, z + 0.9 * s]);
  }
  // tail
  builder.box('bronze', [0.28 * s, 0.9 * s, 0.28 * s], [x, base + 0.9 * s, z - 0.72 * s], [0.4, 0, 0]);
  // face detail: eyes and nose
  builder.box('gold', [0.16 * s, 0.12 * s, 0.1 * s], [x - 0.2 * s, base + 1.86 * s, z + 0.9 * s]);
  builder.box('gold', [0.16 * s, 0.12 * s, 0.1 * s], [x + 0.2 * s, base + 1.86 * s, z + 0.9 * s]);
  builder.box('gold', [0.2 * s, 0.14 * s, 0.12 * s], [x, base + 1.7 * s, z + 0.92 * s]);
  void facing;
}

/** 华表: the paired ornamental columns flanking the stair. */
function huabiao(builder, x, z, y, height = 9.5) {
  builder.box('marble', [1.5, 0.9, 1.5], [x, y + 0.45, z]);
  builder.box('marble', [1.2, 0.4, 1.2], [x, y + 1.0, z]);
  builder.cylinder('marble', 0.28, 0.34, height, 14, [x, y + 0.9 + height / 2, z]);
  // 云板: the cloud plate near the top
  builder.box('marble', [2.6, 0.22, 0.5], [x, y + height * 0.86, z]);
  builder.box('marble', [0.5, 0.9, 0.22], [x, y + height * 0.86 + 0.5, z]);
  // 承露盘 + 蹲兽
  builder.cylinder('marble', 0.62, 0.34, 0.34, 12, [x, y + height + 1.05, z]);
  builder.box('marble', [0.42, 0.42, 0.5], [x, y + height + 1.45, z]);
}

/** 日晷: the equatorial sundial on its stone pedestal. */
function sundial(builder, x, z, y) {
  builder.box('marble', [2.4, 0.7, 2.4], [x, y + 0.35, z]);
  builder.box('marbleDark', [1.5, 1.15, 1.5], [x, y + 1.27, z]);
  builder.box('marble', [1.7, 0.18, 1.7], [x, y + 1.93, z]);
  const disc = new THREE.CylinderGeometry(1.15, 1.15, 0.16, 40);
  disc.rotateX(Math.PI / 2 - 0.7);
  disc.translate(x, y + 2.5, z);
  builder.raw('marble', disc);
  const gnomon = new THREE.BoxGeometry(0.1, 1.9, 0.1);
  gnomon.rotateX(-0.7);
  gnomon.translate(x, y + 2.5, z);
  builder.raw('goldDim', gnomon);
}

/** 嘉量: the standard-measure pavilion, a small stone house on the terrace corner. */
function jialiang(builder, x, z, y) {
  builder.box('marble', [2.6, 0.6, 2.6], [x, y + 0.3, z]);
  builder.box('marbleDark', [2.0, 1.5, 2.0], [x, y + 1.35, z]);
  builder.box('marble', [2.3, 0.2, 2.3], [x, y + 2.2, z]);
  const g = new THREE.ConeGeometry(1.7, 0.85, 4);
  g.rotateY(Math.PI / 4);
  g.translate(x, y + 2.7, z);
  builder.raw('tile', g);
  builder.box('gold', [0.3, 0.5, 0.3], [x, y + 3.25, z]);
}

/** 香炉 / 铜鼎: a bronze censer with a lidded dome. */
function censer(builder, x, z, y, scale = 1) {
  const s = scale;
  builder.box('marble', [2.0 * s, 0.7 * s, 2.0 * s], [x, y + 0.35 * s, z]);
  // Legs first, then the bowl, so the bowl rests on the legs instead of floating.
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    builder.cylinder('bronze', 0.12 * s, 0.15 * s, 0.8 * s, 8,
      [x + Math.cos(a) * 0.46 * s, y + 0.7 + 0.4 * s, z + Math.sin(a) * 0.46 * s]);
  }
  builder.cylinder('bronze', 0.62 * s, 0.78 * s, 1.1 * s, 20, [x, y + 1.65 * s, z]);
  builder.cylinder('bronze', 0.8 * s, 0.72 * s, 0.22 * s, 20, [x, y + 2.3 * s, z]);
  const dome = new THREE.SphereGeometry(0.72 * s, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  dome.translate(x, y + 2.4 * s, z);
  builder.raw('bronze', dome);
  builder.cylinder('gold', 0.16 * s, 0.22 * s, 0.4 * s, 10, [x, y + 3.1 * s, z]);
  // ears / handles
  for (const sx of [-1, 1]) {
    builder.box('bronze', [0.14 * s, 0.5 * s, 0.16 * s], [x + sx * 0.78 * s, y + 2.1 * s, z]);
  }
}

/** 金水桥: a low arched marble bridge over the canal. */
function bridge(builder, z, span, width) {
  const segments = 12;
  for (let i = 0; i < segments; i += 1) {
    const t = i / (segments - 1);
    const x = (t - 0.5) * span;
    const rise = Math.sin(t * Math.PI) * 1.1;
    builder.box('marble', [span / segments + 0.1, 0.36, width], [x, 1.0 + rise, z]);
  }
  for (const sz of [-1, 1]) {
    for (let i = 0; i < segments; i += 1) {
      const t = i / (segments - 1);
      const x = (t - 0.5) * span;
      const rise = Math.sin(t * Math.PI) * 1.1;
      builder.box('marble', [0.16, 1.0, 0.16], [x, 1.55 + rise, z + sz * (width / 2 - 0.1)]);
      if (i % 2 === 0) {
        builder.box('marble', [span / segments, 0.12, 0.18], [x, 2.0 + rise, z + sz * (width / 2 - 0.1)]);
      }
    }
  }
}

/** 宫墙: the red wall with a glazed tile coping that closes the courtyard. */
function palaceWall(builder, from, to, height = 7.2) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const length = Math.hypot(dx, dz);
  const yaw = Math.atan2(dx, dz) + Math.PI / 2;
  const cx = (from.x + to.x) / 2;
  const cz = (from.z + to.z) / 2;
  const transform = new THREE.Matrix4().compose(
    new THREE.Vector3(cx, 0, cz),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
    new THREE.Vector3(1, 1, 1),
  );
  const body = new THREE.BoxGeometry(length, height, 1.6);
  body.translate(0, height / 2, 0);
  body.applyMatrix4(transform);
  builder.raw('wood', body);
  const base = new THREE.BoxGeometry(length, 1.0, 2.0);
  base.translate(0, 0.5, 0);
  base.applyMatrix4(transform);
  builder.raw('marbleDark', base);
  const coping = new THREE.BoxGeometry(length, 0.42, 2.3);
  coping.translate(0, height + 0.2, 0);
  coping.applyMatrix4(transform);
  builder.raw('tile', coping);
  const ridge = new THREE.BoxGeometry(length, 0.3, 0.5);
  ridge.translate(0, height + 0.52, 0);
  ridge.applyMatrix4(transform);
  builder.raw('ridge', ridge);
}

/** 廊庑: one bay of a covered colonnade — posts, body and a shallow gable roof. */
function colonnadeBay(builder, x, z, side) {
  for (let k = 0; k < 3; k += 1) {
    builder.cylinder('column', 0.28, 0.3, 5.6, 12, [x + side * 3.0, 2.8, z - 4.5 + k * 4.5]);
    // 柱础
    builder.cylinder('marbleDark', 0.42, 0.46, 0.24, 12, [x + side * 3.0, 0.12, z - 4.5 + k * 4.5]);
  }
  // 额枋 across the colonnade, so the posts carry a beam rather than a floating roof.
  builder.span('beam', x + side * 2.86, 5.1, z - 7, x + side * 3.14, 5.6, z + 7);
  // 墙体 with a 槛窗 band: a colonnade is a roofed gallery, not a solid shed.
  builder.span('wood', x - side * 3.2, 0, z - 7, x + side * 1.0, 3.0, z + 7);
  builder.span('lattice', x - side * 3.22, 3.1, z - 6.6, x + side * 1.0, 4.6, z + 6.6);
  builder.span('wood', x - side * 3.2, 4.7, z - 7, x + side * 1.0, 5.6, z + 7);
  // A half-cylinder gable. The arc must open *upward*: rotating the cylinder about Z
  // puts its flat face along X, and a +0.24 scale then gives a low tiled lean-to.
  // (The first version rotated it about X, which laid the arc on its side and made
  // the colonnade look like a row of open troughs from the plaza.)
  const roof = new THREE.CylinderGeometry(4.6, 4.6, 14.6, 3, 1, false, 0, Math.PI);
  roof.rotateZ(Math.PI / 2);
  roof.scale(1, 0.24, 1);
  roof.translate(x - side * 1.1, 5.55, z);
  builder.raw('tile', roof);
  builder.span('ridge', x - side * 1.1 - 0.22, 5.9, z - 7.3, x - side * 1.1 + 0.22, 6.22, z + 7.3);
  // 檐口 beam under the roof edge.
  builder.span('beamPlain', x + side * 3.0, 5.5, z - 7, x + side * 3.4, 5.85, z + 7);
}

/**
 * 后殿 (rear hall): a real building behind the court, not a silhouette.
 *
 * The previous version was six boxes and a cone, which read as a fence from the
 * plaza. This is a five-bay hall on a low terrace: 台基, 檐柱, 额枋, 隔扇窗, a
 * 斗拱 band and a hipped tile roof. It is background, but it is built.
 */
function rearHall(builder, x, z, width, depth) {
  const hx = width / 2;
  const hz = depth / 2;
  const baseH = 1.1;
  const colH = 6.2;
  const colTop = baseH + colH;
  // 台基
  builder.span('marble', x - hx - 1.2, 0, z - hz - 1.2, x + hx + 1.2, baseH * 0.55, z + hz + 1.2);
  builder.span('marbleDark', x - hx - 0.9, baseH * 0.55, z - hz - 0.9, x + hx + 0.9, baseH, z + hz + 0.9);
  // 檐柱: five bays on the front, four on each side
  const bays = 5;
  for (let i = 0; i <= bays; i += 1) {
    const px = x - hx + (width * i) / bays;
    for (const pz of [z + hz, z - hz]) {
      builder.cylinder('column', 0.26, 0.29, colH, 12, [px, baseH + colH / 2, pz]);
    }
  }
  for (let i = 1; i < bays; i += 1) {
    const pz = z - hz + (depth * i) / bays;
    for (const px of [x - hx, x + hx]) {
      builder.cylinder('column', 0.26, 0.29, colH, 12, [px, baseH + colH / 2, pz]);
    }
  }
  // 额枋 + 彩画 band
  builder.span('beam', x - hx - 0.3, colTop - 1.0, z + hz - 0.3, x + hx + 0.3, colTop, z + hz + 0.3);
  builder.span('beam', x - hx - 0.3, colTop - 1.0, z - hz - 0.3, x + hx + 0.3, colTop, z - hz + 0.3);
  builder.span('beam', x - hx - 0.3, colTop - 1.0, z - hz, x - hx + 0.3, colTop, z + hz);
  builder.span('beam', x + hx - 0.3, colTop - 1.0, z - hz, x + hx + 0.3, colTop, z + hz);
  // 墙体: solid below, 槛窗 above, on the rear and sides
  builder.span('wood', x - hx, baseH, z - hz - 0.12, x + hx, colTop - 1.0, z - hz + 0.12);
  builder.span('wood', x - hx - 0.12, baseH, z - hz, x - hx + 0.12, colTop - 1.0, z + hz);
  builder.span('wood', x + hx - 0.12, baseH, z - hz, x + hx + 0.12, colTop - 1.0, z + hz);
  // Front: 槛墙 + 槛窗 + 隔扇 in the centre bay
  for (let i = 0; i < bays; i += 1) {
    const bx0 = x - hx + (width * i) / bays + 0.4;
    const bx1 = x - hx + (width * (i + 1)) / bays - 0.4;
    builder.span('wood', bx0, baseH, z + hz - 0.12, bx1, baseH + 0.9, z + hz + 0.12);
    builder.span('lattice', bx0, baseH + 1.0, z + hz - 0.14, bx1, colTop - 1.2, z + hz + 0.14);
  }
  // 斗拱 band: one set per bay on the front and sides.
  const dougong = dougongGeometry(0.14, 3);
  const placeSet = (px, pz, yaw) => {
    const g = dougong.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(px, colTop, pz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
      new THREE.Vector3(1, 1, 1),
    ));
    builder.raw('beamPlain', g);
  };
  for (let i = 0; i <= bays; i += 1) {
    const px = x - hx + (width * i) / bays;
    placeSet(px, z + hz + 0.36, 0);
    placeSet(px, z - hz - 0.36, Math.PI);
  }
  // 屋顶: a hip roof, shallower than the main hall's.
  const eaveY = colTop + 0.9;
  const ridgeY = eaveY + 3.4;
  const eaveX = hx + 2.6;
  const eaveZ = hz + 2.4;
  const ridgeHalf = Math.max(0.4, eaveX - eaveZ);
  for (const side of ['front', 'back', 'left', 'right']) {
    builder.raw('tile', hipFaceGeometry({
      side, eaveX, eaveZ, topX: ridgeHalf, topZ: 0,
      yEave: eaveY, yTop: ridgeY, lift: 0.8, profile: 1.5,
      tiles: 40, nu: 80, nv: 14, corrugation: 0.09, sag: 0.06,
    }));
  }
  builder.span('ridge', x - ridgeHalf, ridgeY, z - 0.4, x + ridgeHalf, ridgeY + 0.7, z + 0.4);
  // 正吻 at both ridge ends.
  for (const sx of [-1, 1]) {
    builder.box('ridge', [0.5, 1.1, 0.5], [x + sx * (ridgeHalf + 0.2), ridgeY + 0.85, z]);
  }
  // 檐下 rafter band, so the eave has a shadow line.
  builder.span('beamPlain', x - eaveX + 0.2, eaveY - 0.35, z + eaveZ - 0.4, x + eaveX - 0.2, eaveY - 0.05, z + eaveZ);
  builder.span('beamPlain', x - eaveX + 0.2, eaveY - 0.35, z - eaveZ, x + eaveX - 0.2, eaveY - 0.05, z - eaveZ + 0.4);
}

/** 古柏: a cypress with a twisted trunk and three canopy lobes. */
function cypress(builder, x, z, y, scale, random) {
  const s = scale;
  builder.cylinder('trunk', 0.22 * s, 0.36 * s, 4.2 * s, 8, [x, y + 2.1 * s, z]);
  for (let i = 0; i < 3; i += 1) {
    const a = random() * Math.PI * 2;
    const r = (0.5 + random() * 0.7) * s;
    const g = new THREE.IcosahedronGeometry((1.2 + random() * 0.7) * s, 1);
    g.scale(1, 0.72 + random() * 0.3, 1);
    g.translate(x + Math.cos(a) * r, y + (4.4 + i * 1.1) * s, z + Math.sin(a) * r);
    builder.raw(random() > 0.5 ? 'foliage' : 'foliageLight', g);
  }
}

/**
 * 铜龟: the bronze turtle, an emblem of longevity, on its stone plinth.
 */
function bronzeTurtle(builder, x, z, y) {
  builder.box('marble', [2.4, 0.55, 2.0], [x, y + 0.28, z]);
  builder.box('marbleDark', [2.1, 0.3, 1.75], [x, y + 0.7, z]);
  const base = y + 0.85;
  // Shell: a flattened dome over a flat plastron.
  const shell = new THREE.SphereGeometry(0.85, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  shell.scale(1.0, 0.62, 1.25);
  shell.translate(x, base + 0.42, z);
  builder.raw('bronze', shell);
  builder.box('bronze', [1.6, 0.18, 2.0], [x, base + 0.3, z]);
  // Shell plates: raised hexagonal ridges read as 龟甲 at close range.
  for (let i = -2; i <= 2; i += 1) {
    builder.box('goldDim', [0.08, 0.1, 1.9], [x + i * 0.3, base + 0.72, z], [0, 0, 0]);
  }
  for (let i = -2; i <= 2; i += 1) {
    builder.box('goldDim', [1.5, 0.1, 0.08], [x, base + 0.72, z + i * 0.36]);
  }
  // Head, neck, four legs, tail.
  builder.box('bronze', [0.42, 0.38, 0.5], [x, base + 0.34, z + 1.28]);
  builder.box('bronze', [0.3, 0.28, 0.3], [x, base + 0.3, z + 1.62]);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      builder.box('bronze', [0.28, 0.3, 0.34], [x + sx * 0.66, base + 0.16, z + sz * 0.62]);
    }
  }
  builder.box('bronze', [0.22, 0.2, 0.4], [x, base + 0.24, z - 1.12]);
}

/**
 * 铜鹤: the bronze crane, standing, with the long neck and folded wing shape that
 * makes the silhouette readable at a distance.
 */
function bronzeCrane(builder, x, z, y) {
  builder.box('marble', [1.8, 0.5, 1.8], [x, y + 0.25, z]);
  builder.box('marbleDark', [1.5, 0.26, 1.5], [x, y + 0.63, z]);
  const base = y + 0.76;
  // Legs: thin, long, and slightly apart — the crane's whole stance.
  for (const sx of [-1, 1]) {
    builder.cylinder('goldDim', 0.045, 0.055, 1.15, 6, [x + sx * 0.14, base + 0.58, z]);
    builder.box('goldDim', [0.16, 0.05, 0.26], [x + sx * 0.14, base + 0.03, z + 0.06]);
  }
  // Body: an elongated ellipsoid tilted slightly forward.
  const body = new THREE.SphereGeometry(0.42, 14, 10);
  body.scale(0.85, 0.72, 1.45);
  body.translate(x, base + 1.25, z - 0.06);
  builder.raw('bronze', body);
  // Neck: a chain of small segments curving up and forward.
  const neckSegments = 9;
  for (let i = 0; i < neckSegments; i += 1) {
    const t = i / (neckSegments - 1);
    const ny = base + 1.5 + t * 1.05;
    const nz = z + 0.34 + Math.sin(t * 1.5) * 0.22;
    builder.box('bronze', [0.13 - t * 0.03, 0.16, 0.15 - t * 0.03], [x, ny, nz]);
  }
  // Head and beak.
  builder.box('bronze', [0.16, 0.18, 0.24], [x, base + 2.62, z + 0.6]);
  builder.box('goldDim', [0.07, 0.07, 0.34], [x, base + 2.6, z + 0.86]);
  // Crest and folded wings.
  builder.box('goldDim', [0.05, 0.12, 0.2], [x, base + 2.72, z + 0.52]);
  for (const sx of [-1, 1]) {
    builder.box('goldDim', [0.12, 0.5, 0.9], [x + sx * 0.34, base + 1.34, z - 0.12], [0, 0, sx * 0.12]);
  }
  // Tail feathers.
  builder.box('goldDim', [0.2, 0.16, 0.5], [x, base + 1.18, z - 0.62], [0.2, 0, 0]);
}

/** 太平缸: a big bronze water vat on a stone base, with gilt handles. */
function waterVat(builder, x, z, y) {
  builder.box('marbleDark', [2.4, 0.4, 2.4], [x, y + 0.2, z]);
  builder.box('marble', [2.0, 0.22, 2.0], [x, y + 0.5, z]);
  const base = y + 0.61;
  // The vat: a barrel that swells at the middle.
  builder.cylinder('bronze', 0.92, 0.78, 0.5, 24, [x, base + 0.25, z]);
  builder.cylinder('bronze', 1.02, 0.92, 0.55, 24, [x, base + 0.78, z]);
  builder.cylinder('bronze', 0.94, 1.02, 0.45, 24, [x, base + 1.28, z]);
  // Rim and water surface, so the vat reads as full rather than as a pipe.
  builder.cylinder('goldDim', 0.98, 0.94, 0.1, 24, [x, base + 1.55, z]);
  const water = new THREE.CircleGeometry(0.88, 24);
  water.rotateX(-Math.PI / 2);
  water.translate(x, base + 1.52, z);
  builder.raw('water', water);
  // Gilt ring handles on two sides.
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 3; k += 1) {
      const a = (k / 3) * Math.PI * 2;
      const ring = new THREE.TorusGeometry(0.16, 0.035, 6, 12);
      ring.translate(x + sx * 0.98, base + 1.05 + Math.sin(a) * 0.12, z + Math.cos(a) * 0.2);
      builder.raw('gold', ring);
    }
  }
  // Three legs.
  for (let k = 0; k < 3; k += 1) {
    const a = (k / 3) * Math.PI * 2 + Math.PI / 6;
    builder.cylinder('bronze', 0.1, 0.13, 0.3, 6,
      [x + Math.cos(a) * 0.62, base - 0.15, z + Math.sin(a) * 0.62]);
  }
}

/** 幡旗: a tall pole with a hanging banner, for the approach to the hall. */
function banner(builder, x, z, y) {
  builder.box('marbleDark', [0.7, 0.35, 0.7], [x, y + 0.17, z]);
  builder.cylinder('wood', 0.075, 0.095, 8.4, 10, [x, y + 4.2, z]);
  // 旗顶: a gilt spearhead.
  builder.box('gold', [0.18, 0.4, 0.12], [x, y + 8.6, z]);
  // 横杆 and the hanging banner.
  builder.box('gold', [1.5, 0.08, 0.08], [x + 0.75, y + 7.9, z]);
  builder.box('banner', [1.2, 3.4, 0.04], [x + 0.72, y + 6.2, z]);
  // A narrow border stripe on the banner.
  builder.box('gold', [1.2, 0.1, 0.05], [x + 0.72, y + 7.88, z]);
  builder.box('gold', [1.2, 0.1, 0.05], [x + 0.72, y + 4.52, z]);
}

/** 石灯: a stone lantern, lit at night. */
function stoneLantern(builder, x, z, y) {
  builder.box('marbleDark', [0.9, 0.35, 0.9], [x, y + 0.17, z]);
  builder.cylinder('marble', 0.14, 0.18, 1.5, 8, [x, y + 1.1, z]);
  builder.box('marble', [0.62, 0.12, 0.62], [x, y + 1.9, z]);
  builder.box('lanternGlow', [0.44, 0.5, 0.44], [x, y + 2.2, z]);
  const cap = new THREE.ConeGeometry(0.52, 0.42, 4);
  cap.rotateY(Math.PI / 4);
  cap.translate(x, y + 2.66, z);
  builder.raw('marble', cap);
  builder.box('gold', [0.1, 0.2, 0.1], [x, y + 2.92, z]);
}

/**
 * 灯笼柱: a lantern on a post, with a visible emitter so night has a source.
 * @returns {THREE.Vector3} the centre of the glowing body, for the point light.
 */
function lanternPost(builder, x, z, y, height = 3.2) {
  builder.cylinder('bronze', 0.09, 0.13, height, 8, [x, y + height / 2, z]);
  builder.box('bronze', [0.4, 0.1, 0.4], [x, y + height, z]);
  // A 宫灯 is a substantial body, not a bulb: 0.9 m across and 1.0 m tall, which is
  // what makes it readable as a lantern from across the plaza. The frame stays
  // behind the glass (corner stays sit *inside* the body's silhouette) so the glow
  // is not sliced into a thin strip by four dark posts.
  builder.box('lanternGlow', [0.9, 1.0, 0.9], [x, y + height + 0.58, z]);
  builder.box('gold', [1.02, 0.1, 1.02], [x, y + height + 1.12, z]);
  builder.box('gold', [1.02, 0.1, 1.02], [x, y + height + 0.06, z]);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      builder.box('bronze', [0.05, 1.0, 0.05], [x + sx * 0.47, y + height + 0.58, z + sz * 0.47]);
    }
  }
  return new THREE.Vector3(x, y + height + 0.58, z);
}

/**
 * Build the courtyard and return both the meshes and the lantern world positions
 * (the lighting rig needs those to place real point lights on the emitters).
 */
export function buildProps(root, materials) {
  const builder = new Builder();
  const random = makeRandom(20261019);
  const groundY = 0;
  const lanterns = [];
  // Collision is accumulated as the props are placed, so a prop that needs a
  // collider can add it where it is built instead of far below the placement code.
  const walls = [];

  // ---- 广场 paving and the canal ----
  const paving = new THREE.PlaneGeometry(360, 300, 1, 1);
  paving.rotateX(-Math.PI / 2);
  paving.translate(0, groundY + 0.02, 0);
  builder.raw('paving', paving);
  // 金水河 in front of the terrace
  builder.span('water', -70, groundY - 1.2, 48, 70, groundY - 0.15, 62);
  builder.span('marble', -70, groundY - 1.4, 46.4, 70, groundY + 0.06, 48);
  builder.span('marble', -70, groundY - 1.4, 62, 70, groundY + 0.06, 63.6);
  for (const bx of [-46, -23, 0, 23, 46]) bridge(builder, 55, 8.4, 6.2);

  // ---- 铜狮 pair, 华表 pair, 日晷, 嘉量 ----
  // Every solid prop registers a collider where it is placed. Forgetting one is
  // how the player ends up walking through a lion: the mesh is there, the world is
  // not. `solid()` keeps the two together.
  const solid = (cx, cz, halfX, halfZ, height, kind) => {
    walls.push({
      x0: cx - halfX, x1: cx + halfX, z0: cz - halfZ, z1: cz + halfZ,
      y0: 0, y1: height, kind,
    });
  };

  lion(builder, -21, 40, 0, 1, 1.15);
  lion(builder, 21, 40, 0, 1, 1.15);
  solid(-21, 40, 1.6, 1.3, 3.4, 'lion');
  solid(21, 40, 1.6, 1.3, 3.4, 'lion');
  huabiao(builder, -13.5, 36, 0, 9.8);
  huabiao(builder, 13.5, 36, 0, 9.8);
  solid(-13.5, 36, 0.8, 0.8, 11.4, 'huabiao');
  solid(13.5, 36, 0.8, 0.8, 11.4, 'huabiao');
  sundial(builder, -26, 31, 0);
  jialiang(builder, 26, 31, 0);
  solid(-26, 31, 1.3, 1.3, 3.2, 'sundial');
  solid(26, 31, 1.3, 1.3, 3.4, 'jialiang');
  censer(builder, -7.5, 29, 0, 1.15);
  censer(builder, 7.5, 29, 0, 1.15);
  solid(-7.5, 29, 1.2, 1.2, 3.4, 'censer');
  solid(7.5, 29, 1.2, 1.2, 3.4, 'censer');

  // ---- 宫墙 around the courtyard ----
  const wallZ = 108;
  const wallX = 118;
  palaceWall(builder, { x: -wallX, z: wallZ }, { x: wallX, z: wallZ });
  palaceWall(builder, { x: -wallX, z: -wallZ }, { x: wallX, z: -wallZ });
  palaceWall(builder, { x: -wallX, z: -wallZ }, { x: -wallX, z: wallZ });
  palaceWall(builder, { x: wallX, z: -wallZ }, { x: wallX, z: wallZ });

  // ---- 廊庑: long colonnades flanking the court, so the plaza has edges ----
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i += 1) {
      colonnadeBay(builder, side * 74, -70 + i * 15, side);
    }
  }

  // ---- 后殿: the rear hall closing the north end of the court ----
  // Two three-bay halls, flanking the axis, so the court reads as an enclosure
  // rather than a wall with boxes behind it.
  rearHall(builder, -44, -92, 34, 15);
  rearHall(builder, 44, -92, 34, 15);
  // 后殿 centre gate: a small 宫门 on the axis.
  rearHall(builder, 0, -95, 16, 10);

  // ---- 古柏 rows flanking the courtyard ----
  for (let i = 0; i < 22; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = -58 + Math.floor(i / 2) * 12 + random() * 4;
    const tx = side * (50 + random() * 8);
    cypress(builder, tx, z, 0, 1.0 + random() * 0.5, random);
    solid(tx, z, 0.5, 0.5, 6, 'tree');
  }

  // ---- lanterns lining the approach ----
  for (let i = 0; i < 8; i += 1) {
    const z = 64 + i * 6.5;
    for (const sx of [-1, 1]) {
      lanterns.push(lanternPost(builder, sx * 24, z, 0, 3.4));
      solid(sx * 24, z, 0.55, 0.55, 5.0, 'lantern');
    }
  }
  for (const sx of [-1, 1]) {
    lanterns.push(lanternPost(builder, sx * 16, 33, 0, 3.2));
    solid(sx * 16, 33, 0.55, 0.55, 4.8, 'lantern');
  }

  // ---- 陈设: the bronze menagerie on the terrace approach ----
  // 铜龟 and 铜鹤 flank the stair on the top tier; 日晷 and 嘉量 already sit below.
  for (const sx of [-1, 1]) {
    bronzeTurtle(builder, sx * 20, 30, 0);
    bronzeCrane(builder, sx * 24, 27, 0);
  }
  // 太平缸: the water vats that doubled as fire fighting and as a sky reflection.
  for (const sx of [-1, 1]) {
    for (const z of [22, 34]) waterVat(builder, sx * 30, z, 0);
  }
  // 幡旗: the ceremonial banners along the approach.
  //
  // The banner poles are 8.4 m tall and stand where a camera boom will happily
  // pass; without a collider the camera ends up inside the flag, which renders as a
  // black wall. Each pole gets a thin box.
  for (let i = 0; i < 6; i += 1) {
    const z = 58 + i * 9;
    for (const sx of [-1, 1]) {
      banner(builder, sx * 32, z, 0);
      walls.push({
        x0: sx * 32 - 0.7, x1: sx * 32 + 1.6,
        z0: z - 0.7, z1: z + 0.7,
        y0: 0, y1: 9.2, kind: 'banner',
      });
    }
  }
  // 鼎式香炉 on the terrace corners, and 石灯 pairs flanking the stair foot.
  for (const sx of [-1, 1]) {
    censer(builder, sx * 30, 24, 0, 0.9);
    stoneLantern(builder, sx * 9.5, 36, 0);
  }

  // ---- 墙外建筑: the palace continues beyond the courtyard wall ----
  //
  // A 7.2 m wall with nothing behind it is a fence around a void: from inside the
  // court you see sky through the gap above it, which breaks the illusion at once.
  // The real 紫禁城 is walled courtyards all the way out. These are low-detail
  // roofs — a body, a tiled hip, a ridge — placed outside the wall on all four
  // sides so the skyline reads as a city rather than a single building.
  const outerRoofs = (cx, cz, spanX, spanZ, count, alongX) => {
    for (let i = 0; i < count; i += 1) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const ox = alongX ? cx + (t - 0.5) * spanX : cx;
      const oz = alongX ? cz : cz + (t - 0.5) * spanZ;
      const w = 26 + (i % 3) * 8;
      const d = 16 + (i % 2) * 6;
      const h = 5.2 + (i % 3) * 1.4;
      // Body
      builder.span('wood', ox - w / 2, 0, oz - d / 2, ox + w / 2, h, oz + d / 2);
      // Hip roof over it
      const eaveX = w / 2 + 1.6;
      const eaveZ = d / 2 + 1.4;
      const ridgeHalf = Math.max(0.6, eaveX - eaveZ);
      for (const side of ['front', 'back', 'left', 'right']) {
        builder.raw('tile', hipFaceGeometry({
          side, eaveX, eaveZ, topX: ridgeHalf, topZ: 0,
          yEave: h, yTop: h + 3.0, lift: 0.6, profile: 1.5,
          tiles: 26, nu: 40, nv: 8, corrugation: 0.08, sag: 0.05,
        }).translate(ox, 0, oz));
      }
      builder.span('ridge', ox - ridgeHalf, h + 3.0, oz - 0.3, ox + ridgeHalf, h + 3.5, oz + 0.3);
    }
  };
  // North of the rear halls, and behind each side wall.
  outerRoofs(0, -118, 200, 0, 7, true);
  outerRoofs(-136, 0, 0, 180, 6, false);
  outerRoofs(136, 0, 0, 180, 6, false);
  // South, beyond the canal and the wall.
  outerRoofs(0, 128, 200, 0, 6, true);

  const meshes = builder.flush(root, materials);
  for (const mesh of meshes) mesh.name = `props:${mesh.name}`;

  // ---- walkable data ----
  // The whole plaza is one flat surface at y = 0.
  const surfaces = [{
    kind: 'flat', x0: -118, x1: 118, z0: -108, z1: 108, y: 0, tag: 'plaza',
  }];
  // The canal is water, not floor.
  walls.push({ x0: -70, x1: 70, z0: 47.5, z1: 63.5, y0: -2, y1: 0.6, kind: 'water' });

  // The rear halls are solid: their terrace faces and walls block the body, so the
  // player cannot walk through what is now a modelled building.
  for (const hall of [
    { x: -44, z: -92, w: 34, d: 15 },
    { x: 44, z: -92, w: 34, d: 15 },
    { x: 0, z: -95, w: 16, d: 10 },
  ]) {
    const hx = hall.w / 2 + 1.2;
    const hz = hall.d / 2 + 1.2;
    walls.push({
      x0: hall.x - hx, x1: hall.x + hx,
      z0: hall.z - hz, z1: hall.z + hz,
      y0: 0, y1: 7.5, kind: 'rear-hall',
    });
  }
  // The two flanking colonnades.
  for (const side of [-1, 1]) {
    walls.push({
      x0: side * 74 - 3.4, x1: side * 74 + 3.4,
      z0: -77, z1: 42, y0: 0, y1: 5.6, kind: 'colonnade',
    });
  }

  return { meshes, lanterns, surfaces, walls };
}
