// seasons.js — 四季。同一座狐灵堂，换天光、换树色、换落物。
// 四季都是夜：春是蓝调新月，夏是青夜萤火，秋是琥珀满月，冬是雪夜冷月。

export const SEASON_ORDER = ['spring', 'summer', 'autumn', 'winter'];

/**
 * 时分：管天、管光、管曝光。季相管树、管落物、管积雪。
 * 两者正交，所以 4×4 的任意组合都成立。
 */
export const TIME_ORDER = ['night', 'dawn', 'day', 'dusk'];

export const TIMES = {
  night: {
    key: 'night',
    name: '夜',
    en: 'Night',
    sky: {
      zenith: 0x121d30, horizon: 0x402c34, ground: 0x0b0a0d,
      body: 0xf2e6cf, dir: [-0.58, 0.40, -0.71],
      inner: 0.99982, outer: 0.99958, bodyIntensity: 2.4, halo: 0.55,
      stars: 0.22, clouds: 0.72,
    },
    key: [0xc3d6ff, 3.3], fill: [0xa8bde0, 1.0],
    hemi: [0x2b3a58, 0x241c18, 0.5],
    fog: [0x2b2530, 0.0105],
    exposure: 2.52,
    paper: 0.82, practical: 1.0, glow: 1.0, env: 0.55,
  },
  dawn: {
    key: 'dawn',
    name: '晨',
    en: 'Dawn',
    sky: {
      zenith: 0x24405f, horizon: 0xe6b184, ground: 0x2a241f,
      body: 0xffd9a8, dir: [-0.70, 0.30, -0.65],
      inner: 0.99986, outer: 0.99956, bodyIntensity: 9.0, halo: 1.7,
      stars: 0.04, clouds: 0.82,
    },
    key: [0xffc38a, 3.6], fill: [0xa9c3e0, 0.8],
    hemi: [0x9db4d0, 0x6b5540, 1.0],
    fog: [0xc9a98c, 0.0072],
    exposure: 1.45,
    paper: 0.22, practical: 0.35, glow: 0.35, env: 0.95,
  },
  day: {
    key: 'day',
    name: '日',
    en: 'Day',
    sky: {
      zenith: 0x2f6aa8, horizon: 0xd6e6f0, ground: 0x6f6a58,
      body: 0xfff6e0, dir: [-0.45, 0.62, -0.64],
      inner: 0.99990, outer: 0.99956, bodyIntensity: 16.0, halo: 3.0,
      stars: 0.0, clouds: 0.55,
    },
    key: [0xfff2d8, 8.2], fill: [0xc4dcf2, 2.7],
    hemi: [0xbfd8ee, 0x8a7a66, 2.0],
    fog: [0xcad8e4, 0.0048],
    exposure: 1.02,
    saturation: 1.12,
    paper: 0.06, practical: 0.10, glow: 0.10, env: 1.15,
  },
  dusk: {
    key: 'dusk',
    name: '暮',
    en: 'Dusk',
    sky: {
      zenith: 0x1b2440, horizon: 0xd07a4a, ground: 0x1a1410,
      body: 0xffb27a, dir: [0.62, 0.26, -0.74],
      inner: 0.99986, outer: 0.99955, bodyIntensity: 7.0, halo: 2.3,
      stars: 0.06, clouds: 0.86,
    },
    key: [0xffb27a, 3.8], fill: [0x9fb0cc, 0.85],
    hemi: [0x6a5a70, 0x4a3524, 0.95],
    fog: [0x8a5c46, 0.0090],
    exposure: 1.55,
    paper: 0.35, practical: 0.65, glow: 0.6, env: 0.85,
  },
};

export const SEASONS = {
  spring: {
    key: 'spring',
    name: '春',
    en: 'Spring',
    caption: '樱庭初雪，重檐之下',
    sky: {
      zenith: 0x121d30, horizon: 0x402c34, ground: 0x0b0a0d,
      moonColor: 0xf2e6cf, moonDir: [-0.58, 0.40, -0.71],
      stars: 0.22, clouds: 0.72,
    },
    fog: { color: 0x2b2530, density: 0.0105 },
    lights: {
      key: [0xc3d6ff, 3.3], fill: [0xa8bde0, 1.0], practical: 0xffb066,
      hemiSky: 0x2b3a58, hemiGround: 0x241c18, hemiIntensity: 0.5,
    },
    grade: {
      exposure: 2.52, saturation: 1.0,
      lift: [0.014, 0.019, 0.030], gain: [0.985, 1.0, 1.03],
      shadowTint: [-0.05, 0.0, 0.075], highlightTint: [0.06, 0.025, -0.035],
      dofAperture: 5,
    },
    foliage: {
      map: 'blossom', colorA: 0xeeb2c2, colorB: 0xd08fa4,
      scale: 1.0, keep: 1.0, light: 0x6d7fa8, opacity: 1.0,
    },
    particles: { kind: 'petal', texture: 'petal', color: 0xffd9e2, size: 1.0, speed: 1.0 },
    carpet: { visible: true, color: 0xe9c6d0 },
    ground: { moss: 0x4c5a3c, stone: 0xb2a897 },
    snow: false,
    fireflies: false,
  },

  summer: {
    key: 'summer',
    name: '夏',
    en: 'Summer',
    caption: '夏夜无声，萤火过庭',
    sky: {
      zenith: 0x0b1f22, horizon: 0x2e3a30, ground: 0x070b09,
      moonColor: 0xd8ecdf, moonDir: [0.45, 0.62, -0.64],
      stars: 0.34, clouds: 0.55,
    },
    fog: { color: 0x1b2a24, density: 0.0132 },
    lights: {
      key: [0xbfe3d4, 2.6], fill: [0x8fb8a8, 0.85], practical: 0xffb86a,
      hemiSky: 0x22403a, hemiGround: 0x1b1710, hemiIntensity: 0.55,
    },
    grade: {
      exposure: 2.62, saturation: 1.02,
      lift: [0.012, 0.018, 0.022], gain: [0.985, 1.005, 1.02],
      shadowTint: [-0.03, 0.02, 0.045], highlightTint: [0.04, 0.04, -0.02],
      dofAperture: 5,
    },
    foliage: {
      map: 'leaf', colorA: 0x7d9a6a, colorB: 0x4f6b48,
      scale: 1.12, keep: 1.0, light: 0x9fc4a8, opacity: 1.0,
    },
    particles: { kind: 'leaf', texture: 'leaf', color: 0x8fae78, size: 0.9, speed: 0.55 },
    carpet: { visible: false, color: 0x6a7a58 },
    ground: { moss: 0x35592c, stone: 0xa39d8e },
    snow: false,
    fireflies: true,
  },

  autumn: {
    key: 'autumn',
    name: '秋',
    en: 'Autumn',
    caption: '满月照檐，一庭落叶',
    sky: {
      zenith: 0x1a1526, horizon: 0x6b3a26, ground: 0x0d0908,
      moonColor: 0xffd9a0, moonDir: [0.62, 0.26, -0.74],
      stars: 0.16, clouds: 0.86,
    },
    fog: { color: 0x3a2620, density: 0.0125 },
    lights: {
      key: [0xffc98a, 3.9], fill: [0xd0a882, 1.05], practical: 0xffa04e,
      hemiSky: 0x3a2a2a, hemiGround: 0x231810, hemiIntensity: 0.48,
    },
    grade: {
      exposure: 2.45, saturation: 0.92,
      lift: [0.016, 0.014, 0.014], gain: [1.02, 1.0, 0.975],
      shadowTint: [0.05, 0.0, -0.02], highlightTint: [0.08, 0.045, -0.035],
      dofAperture: 5,
    },
    foliage: {
      map: 'leaf', colorA: 0xd8a256, colorB: 0xa8542e,
      scale: 1.05, keep: 0.85, light: 0xffb877, opacity: 1.0,
    },
    particles: { kind: 'leaf', texture: 'leaf', color: 0xd8a05a, size: 1.15, speed: 1.15 },
    carpet: { visible: true, color: 0x9c6a3c },
    ground: { moss: 0x6d5730, stone: 0xa89a80 },
    snow: false,
    fireflies: false,
  },

  winter: {
    key: 'winter',
    name: '冬',
    en: 'Winter',
    caption: '樱雪落尽，瓦上三尺白',
    sky: {
      zenith: 0x0d1526, horizon: 0x2b303f, ground: 0x090a0d,
      moonColor: 0xe6f0ff, moonDir: [-0.30, 0.74, -0.60],
      stars: 0.26, clouds: 0.62,
    },
    fog: { color: 0x2a2f3d, density: 0.0165 },
    lights: {
      key: [0xd6e6ff, 3.0], fill: [0xb8cbe8, 1.25], practical: 0xffb066,
      hemiSky: 0x39455c, hemiGround: 0x3a3d44, hemiIntensity: 0.85,
    },
    grade: {
      exposure: 2.38, saturation: 0.82,
      lift: [0.012, 0.018, 0.028], gain: [0.975, 0.995, 1.045],
      shadowTint: [-0.04, 0.0, 0.06], highlightTint: [0.03, 0.02, 0.0],
      dofAperture: 5,
    },
    foliage: {
      map: 'snowClump', colorA: 0xe8eef8, colorB: 0xc8d4e4,
      scale: 0.55, keep: 0.42, light: 0xa8bcd8, opacity: 1.0,
    },
    particles: { kind: 'snow', texture: 'glow', color: 0xeaf2ff, size: 1.4, speed: 0.7 },
    carpet: { visible: false, color: 0xdfe6ef },
    ground: { moss: 0x8a9099, stone: 0xbcbfc4 },
    snow: true,
    fireflies: false,
  },
};

const _c = (hex) => (hex instanceof Array ? hex : hex);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

/**
 * 把一套季相应用到场景。所有对象都由 buildScene 暴露出来，这里只做赋值，
 * 不新建几何，所以切换是即时的（过渡由外部做一次白闪）。
 */
export function applySeason(world, pipeline, key) {
  const s = SEASONS[key];
  if (!s) return null;

  // 天
  const sky = world.sky.uniforms;
  sky.uZenith.value.setHex(s.sky.zenith);
  sky.uHorizon.value.setHex(s.sky.horizon);
  sky.uGround.value.setHex(s.sky.ground);
  sky.uMoonColor.value.setHex(s.sky.moonColor);
  sky.uMoonDir.value.set(...s.sky.moonDir).normalize();
  sky.uStarAmount.value = s.sky.stars;
  sky.uCloudAmount.value = s.sky.clouds;

  // 雾
  world.scene.fog.color.setHex(s.fog.color);
  world.scene.fog.density = s.fog.density;

  // 灯
  const [keyColor, keyIntensity] = s.lights.key;
  world.moon.color.setHex(keyColor);
  world.moon.intensity = keyIntensity;
  world.moon.position.copy(sky.uMoonDir.value).multiplyScalar(160);
  world.fill.color.setHex(s.lights.fill[0]);
  world.fill.intensity = s.lights.fill[1];
  world.hemi.color.setHex(s.lights.hemiSky);
  world.hemi.groundColor.setHex(s.lights.hemiGround);
  world.hemi.intensity = s.lights.hemiIntensity;
  for (const light of world.practicals) light.color.setHex(s.lights.practical);

  // 分级
  const g = s.grade;
  pipeline.params.exposure = g.exposure;
  pipeline.params.saturation = g.saturation;
  pipeline.params.lift = [...g.lift];
  pipeline.params.gain = [...g.gain];
  pipeline.params.shadowTint = [...g.shadowTint];
  pipeline.params.highlightTint = [...g.highlightTint];

  // 树
  const f = s.foliage;
  const foliage = world.foliage;
  foliage.userData.setLook({
    map: world.textures[f.map],
    colorA: f.colorA,
    colorB: f.colorB,
    scale: f.scale,
    keep: f.keep,
    light: f.light,
  });
  foliage.visible = true;

  // 落物
  const p = s.particles;
  world.petals.visible = p.kind !== 'snow';
  world.snowfall.visible = p.kind === 'snow';
  world.fireflies.visible = s.fireflies;

  if (world.petals.visible) {
    world.petals.material.uniforms.tMap.value = world.textures[p.texture];
    world.petals.material.uniforms.uColor.value.setHex(p.color);
    world.petals.material.uniforms.uSize.value = p.size;
    world.petals.material.uniforms.uSpeed.value = p.speed;
  }
  if (world.snowfall.visible) {
    world.snowfall.material.uniforms.uColor.value.setHex(p.color);
    world.snowfall.material.uniforms.uSize.value = p.size;
    world.snowfall.material.uniforms.uSpeed.value = p.speed;
  }

  // 落花/落叶铺地
  world.carpet.visible = s.carpet.visible;
  world.carpet.material.color.setHex(s.carpet.color);

  // 地色也跟着季相走：白天光平，只靠树色分不出四季
  if (s.ground) {
    if (world.materials.moss) world.materials.moss.color.setHex(s.ground.moss);
    if (world.materials.stone) world.materials.stone.color.setHex(s.ground.stone);
  }

  // 积雪
  if (world.snowCaps) world.snowCaps.visible = s.snow;

  // 水面：冬天结一层薄冰
  world.water.material.uniforms.uColor.value.setHex(s.snow ? 0x2b3238 : 0x0d1418);
  world.water.material.uniforms.uFrost.value = s.snow ? 1.0 : 0.0;

  world.season = key;
  return s;
}

/**
 * 时分：统管天、日/月、补光、雾、曝光与自发光强度。
 * 与季相正交——季相决定树上长什么，时分决定谁在照它。
 */
export function applyTime(world, pipeline, key) {
  const t = TIMES[key] ?? TIMES.night;
  const sky = world.sky.uniforms;

  sky.uZenith.value.setHex(t.sky.zenith);
  sky.uHorizon.value.setHex(t.sky.horizon);
  sky.uGround.value.setHex(t.sky.ground);
  sky.uMoonColor.value.setHex(t.sky.body);
  sky.uMoonDir.value.set(...t.sky.dir).normalize();
  sky.uBodyInner.value = t.sky.inner;
  sky.uBodyOuter.value = t.sky.outer;
  sky.uBodyIntensity.value = t.sky.bodyIntensity;
  sky.uHaloIntensity.value = t.sky.halo;
  sky.uStarAmount.value = t.sky.stars;
  sky.uCloudAmount.value = t.sky.clouds;

  world.scene.fog.color.setHex(t.fog[0]);
  world.scene.fog.density = t.fog[1];

  world.moon.color.setHex(t.key[0]);
  world.moon.intensity = t.key[1];
  world.moon.position.copy(sky.uMoonDir.value).multiplyScalar(160);
  world.fill.color.setHex(t.fill[0]);
  world.fill.intensity = t.fill[1];
  world.hemi.color.setHex(t.hemi[0]);
  world.hemi.groundColor.setHex(t.hemi[1]);
  world.hemi.intensity = t.hemi[2];

  for (const light of world.practicals) {
    if (light.userData.orig === undefined) light.userData.orig = light.intensity;
    light.userData.base = light.userData.orig * t.practical;
  }
  for (const glow of world.glows) {
    if (glow.userData.orig === undefined) glow.userData.orig = glow.material.opacity;
    glow.userData.base = glow.userData.orig * t.glow;
  }

  const mats = world.materials;
  if (mats.paper) mats.paper.emissiveIntensity = t.paper;
  if (mats.paperDim) mats.paperDim.emissiveIntensity = t.paper * 0.18;
  if (mats.lantern) mats.lantern.emissiveIntensity = 0.4 + t.paper * 2.4;

  pipeline.params.exposure = t.exposure;
  if (t.saturation !== undefined) pipeline.params.saturation = t.saturation;
  world.scene.environmentIntensity = t.env;
  if (world.rebuildEnvironment) world.rebuildEnvironment();
  world.timeOfDay = key;
  return t;
}