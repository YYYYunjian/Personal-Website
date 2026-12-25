// scene.js — 装配：营造、照明、水面、樱林、雾。

import * as THREE from 'three';
import { Builder, box } from './lib/geo.js';
import { createMaterials } from './lib/materials.js';
import {
  buildGate, buildHall, buildPavilion, buildStairs, buildTerrace, buildWing,
  lanternHang, SITE,
} from './buildings.js';
import {
  buildSnowCaps, buildTerrain, buildTree, createBlossoms, createCarpet, createFireflies,
  createPetals, createRidge, createSnowfall, treeLayout,
} from './nature.js';
import {
  createEnvironment, createMist, createMotes, createSky, createWater,
} from './atmosphere.js';
import { applySeason, SEASONS } from './seasons.js';

export function buildScene(renderer) {
  const scene = new THREE.Scene();
  scene.name = 'hulingtang';
  scene.fog = new THREE.FogExp2(0x2b2530, 0.0105);

  const sky = createSky();
  scene.add(sky.mesh);

  const environment = createEnvironment(renderer, sky.mesh);
  scene.environment = environment;
  scene.environmentIntensity = 0.5;

  const { materials, textures } = createMaterials();

  /* ---------- 营造 ---------- */
  const vertexColorKeys = Object.keys(materials).filter((key) => materials[key].vertexColors);
  const B = new Builder({ vertexColorKeys });
  buildTerrace(B);
  buildStairs(B);
  buildHall(B);
  buildGate(B);
  buildPavilion(B, { x: 14.6, z: 4.2 });
  buildPavilion(B, { x: -14.6, z: 4.2 });
  buildWing(B, { x: 21.6, z: -6, ry: -Math.PI / 2, plaque: true });
  buildWing(B, { x: -21.6, z: -6, ry: Math.PI / 2, plaque: true });
  buildTerrain(B);

  // 镜池
  const pool = SITE.pool;
  B.add('marble', box(pool.width + 1.2, 0.42, 0.6, 0.5), new THREE.Matrix4().makeTranslation(0, 0.21, pool.cz - pool.depth / 2 - 0.3));
  B.add('marble', box(pool.width + 1.2, 0.42, 0.6, 0.5), new THREE.Matrix4().makeTranslation(0, 0.21, pool.cz + pool.depth / 2 + 0.3));
  for (const sx of [-1, 1]) {
    B.add('marble', box(0.6, 0.42, pool.depth + 1.2, 0.5), new THREE.Matrix4().makeTranslation(sx * (pool.width / 2 + 0.3), 0.21, pool.cz));
  }
  B.add('stone', box(pool.width, 0.22, pool.depth, 0.5), new THREE.Matrix4().makeTranslation(0, 0.11, pool.cz));

  // 池畔石灯
  lanternHang(B, { x: -pool.width / 2 - 1.6, y: 2.2, z: pool.cz - 3.0, cord: 1.5, scale: 0.9 });
  lanternHang(B, { x: pool.width / 2 + 1.6, y: 2.2, z: pool.cz - 3.0, cord: 1.5, scale: 0.9 });

  const buildingMeshes = B.flush(scene, materials, {
    wear: {
      default: { strength: 0.34, noiseAmount: 0.14 },
      marble: { strength: 0.46, height: 1.6, noiseAmount: 0.2 },
      paving: { strength: 0.30, height: 0.8, noiseAmount: 0.24 },
      moss: { strength: 0.2, height: 20, noiseAmount: 0.3 },
      paper: { strength: 0.0 },
      lantern: { strength: 0.0 },
    },
    noShadow: [],
  });

  /* ---------- 樱林 ---------- */
  const trees = treeLayout();
  const treeBuilder = new Builder({ vertexColorKeys });
  const blossomData = [];
  for (const tree of trees) {
    const blossoms = buildTree(treeBuilder, {
      x: tree.x, y: tree.y, z: tree.z, scale: tree.scale, seed: tree.seed,
      blossomsPerTip: tree.scale > 1.2 ? 13 : 11,
    });
    for (const b of blossoms) blossomData.push(b);
  }
  const treeMeshes = treeBuilder.flush(scene, materials, {
    wear: { default: { strength: 0.3, noiseAmount: 0.2 } },
  });

  // 前景的那一棵：压住左侧画框
  const heroBlossoms = buildTree(treeBuilder, { x: -21.0, y: 0, z: 24.0, scale: 1.4, seed: 4242, blossomsPerTip: 10 });
  for (const b of heroBlossoms) blossomData.push(b);
  treeBuilder.flush(scene, materials, { wear: { default: { strength: 0.3, noiseAmount: 0.2 } } });

  const blossoms = createBlossoms(blossomData, textures.blossom);
  blossoms.name = 'blossoms';
  scene.add(blossoms);

  const petals = createPetals(12000, textures.petal, { range: 26, spread: 62 });
  petals.name = 'petals';
  scene.add(petals);

  const snowfall = createSnowfall(3200, textures.glow, { range: 34, spread: 72 });
  snowfall.visible = false;
  scene.add(snowfall);

  const fireflies = createFireflies(260);
  fireflies.visible = false;
  scene.add(fireflies);

  const carpet = createCarpet(6000, textures.petal, { color: 0xe9c6d0 });
  scene.add(carpet);

  // 积雪：从合并后的建筑里挑朝上的面，做一层雪
  const snowGeometry = buildSnowCaps([...buildingMeshes, ...treeMeshes]);
  const snowCaps = snowGeometry ? new THREE.Mesh(snowGeometry, materials.snowCap) : null;
  if (snowCaps) {
    snowCaps.name = 'snowCaps';
    snowCaps.receiveShadow = true;
    snowCaps.castShadow = false;
    snowCaps.visible = false;
    scene.add(snowCaps);
  }

  /* ---------- 大气 ---------- */
  const mist = createMist(textures.mist, { count: 16 });
  scene.add(mist);

  const motes = createMotes(180, { color: 0xcdebd8, spread: 70, height: 15 });
  scene.add(motes);

  const water = createWater({ width: pool.width - 0.4, depth: pool.depth - 0.4 });
  water.position.set(0, 0.26, pool.cz);
  water.material.uniforms.tNoise.value = textures.mist;
  scene.add(water);

  const ridges = [
    createRidge({ z: -150, height: 78, width: 520, seed: 11, color: 0x1a2130, roughness: 1.1 }),
    createRidge({ z: -240, height: 112, width: 760, seed: 23, color: 0x222b3a, roughness: 0.9 }),
    createRidge({ z: -330, height: 140, width: 1000, seed: 37, color: 0x2b3444, roughness: 0.8 }),
  ];
  ridges.forEach((r, i) => { r.renderOrder = -1 - i; scene.add(r); });

  /* ---------- 光 ---------- */
  const moon = new THREE.DirectionalLight(0xc3d6ff, 3.3);
  moon.position.copy(sky.moonDir).multiplyScalar(160);
  moon.target.position.set(0, 6, 0);
  moon.castShadow = true;
  moon.shadow.mapSize.set(3072, 3072);
  moon.shadow.camera.near = 30;
  moon.shadow.camera.far = 300;
  moon.shadow.camera.left = -58;
  moon.shadow.camera.right = 58;
  moon.shadow.camera.top = 62;
  moon.shadow.camera.bottom = -56;
  moon.shadow.bias = -0.0007;
  moon.shadow.normalBias = 0.035;
  scene.add(moon, moon.target);

  const hemi = new THREE.HemisphereLight(0x2b3a58, 0x241c18, 0.5);
  scene.add(hemi);

  // 正面补光：模拟天穹与庭院的冷反射，给立面做出受光面
  const fill = new THREE.DirectionalLight(0xa8bde0, 1.0);
  fill.position.set(-38, 26, 44);
  fill.target.position.set(0, 8, -4);
  scene.add(fill, fill.target);

  // 侧向的暖光：从檐外斜切进来，柱子才会在墙上投出长影
  const eaveSpot = new THREE.SpotLight(0xffb877, 900, 42, 0.62, 0.75, 2);
  eaveSpot.position.set(-17.0, 8.6, 11.0);
  eaveSpot.target.position.set(3.0, 5.0, -2.0);
  eaveSpot.castShadow = true;
  eaveSpot.shadow.mapSize.set(1024, 1024);
  eaveSpot.shadow.camera.near = 4;
  eaveSpot.shadow.camera.far = 46;
  eaveSpot.shadow.bias = -0.0012;
  eaveSpot.shadow.normalBias = 0.02;
  scene.add(eaveSpot, eaveSpot.target);

  // 檐下的灯把斗拱与椽底往上洗亮：夜里的斗拱本来就是这样被看见的
  const eaveUplight = new THREE.SpotLight(0xffa964, 320, 26, 0.9, 0.95, 2);
  eaveUplight.position.set(1.0, 3.4, 8.0);
  eaveUplight.target.position.set(1.0, 10.4, -0.6);
  scene.add(eaveUplight, eaveUplight.target);

  // 暖色实景光：檐下的灯笼与门内的烛
  const practicals = [];
  const addPractical = (x, y, z, intensity, distance, color = 0xffb066) => {
    const light = new THREE.PointLight(color, intensity, distance, 2);
    light.position.set(x, y, z);
    light.userData.orig = intensity;
    scene.add(light);
    practicals.push(light);
    return light;
  };
  addPractical(-9.0, 8.75, -0.5, 13, 26);
  addPractical(-3.2, 8.7, -0.6, 9, 20);
  addPractical(3.2, 8.7, -0.6, 9, 20);
  addPractical(9.0, 8.75, -0.5, 13, 26);
  addPractical(0, 4.4, -5.5, 18, 22, 0xffc07a);
  addPractical(0, 4.2, 30.2, 12, 18, 0xffa860);
  addPractical(0, 4.0, 38.6, 26, 22, 0xffa055);
  addPractical(14.6, 4.0, 4.2, 12, 16, 0xffb066);
  addPractical(-14.6, 4.0, 4.2, 12, 16, 0xffb066);

  // 灯笼上的一点假辉光，让泛光有源
  const glowTex = textures.glow;
  const glows = [];
  const addGlow = (x, y, z, size, color, opacity = 0.55) => {
    const material = new THREE.SpriteMaterial({
      map: glowTex,
      color,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity,
      fog: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(size);
    sprite.userData.orig = opacity;
    sprite.renderOrder = 7;
    scene.add(sprite);
    glows.push(sprite);
    return sprite;
  };
  for (const x of [-9.0, -3.2, 3.2, 9.0]) addGlow(x, 8.7, -0.65, 1.5, 0xffa552, 0.16);
  addGlow(0, 4.2, 30.2, 1.3, 0xffa552, 0.14);
  for (const sx of [-1, 1]) addGlow(sx * 4.6, 5.4, 36.6, 1.5, 0xffa552, 0.18);
  addGlow(14.6, 4.0, 4.2, 0.9, 0xffa552, 0.11);
  addGlow(-14.6, 4.0, 4.2, 0.9, 0xffa552, 0.11);

  /* ---------- 动画 ---------- */
  let frozen = 0;
  let freezeTarget = 0;

  function update(time, dt) {
    sky.uniforms.uTime.value = time;
    blossoms.material.uniforms.uTime.value = time;
    petals.material.uniforms.uTime.value = time;
    snowfall.material.uniforms.uTime.value = time;
    fireflies.material.uniforms.uTime.value = time;
    motes.material.uniforms.uTime.value = time;
    water.material.uniforms.uTime.value = time;
    mist.userData.material.uniforms.uTime.value = time;

    frozen += (freezeTarget - frozen) * Math.min(1, dt * 2.2);
    petals.material.uniforms.uFrozen.value = frozen;
    snowfall.material.uniforms.uFrozen.value = frozen;
    motes.material.uniforms.uFrozen.value = frozen;
    fireflies.material.uniforms.uFrozen.value = frozen;
    blossoms.material.uniforms.uFrozen.value = frozen;

    for (const layer of mist.userData.layers) {
      layer.position.y = layer.userData.baseY + Math.sin(time * 0.08 + layer.position.z * 0.1) * 0.6;
    }
    for (const light of practicals) {
      const flicker = 0.94 + 0.06 * Math.sin(time * 7.3 + light.position.x * 2.1)
        + 0.03 * Math.sin(time * 13.7 + light.position.z);
      if (light.userData.base === undefined) light.userData.base = light.intensity;
      light.intensity = light.userData.base * flicker;
    }
    for (let i = 0; i < glows.length; i += 1) {
      const glow = glows[i];
      if (glow.userData.base === undefined) glow.userData.base = glow.material.opacity;
      glow.material.opacity = glow.userData.base * (0.9 + 0.1 * Math.sin(time * 5.1 + i));
    }
  }

  return {
    scene,
    sky,
    materials,
    textures,
    meshes: [...buildingMeshes, ...treeMeshes],
    bloomHints: { glows, practicals },
    setFrozen(value) { freezeTarget = value ? 1 : 0; },
    get frozen() { return freezeTarget === 1; },
    update,
    moon,
    fill,
    hemi,
    practicals,
    foliage: blossoms,
    petals,
    snowfall,
    fireflies,
    carpet,
    snowCaps,
    water,
    season: 'spring',
    timeOfDay: 'night',
    setSeason(key, pipeline) { return applySeason(this, pipeline, key); },
    glows,
    // 天色一变，环境贴图也得跟着重烘，否则 PBR 材质只反射上一个时刻的天
    rebuildEnvironment() {
      const next = createEnvironment(renderer, sky.mesh);
      if (scene.environment && scene.environment.dispose) scene.environment.dispose();
      scene.environment = next;
    },
  };
}