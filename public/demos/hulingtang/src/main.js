// main.js — 渲染器、机位、界面与主循环。

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FilmPipeline } from './post/pipeline.js';
import { buildScene } from './scene.js';
import { SEASON_ORDER, SEASONS, TIMES, TIME_ORDER, applyTime } from './seasons.js';

const params = new URLSearchParams(location.search);
const showUi = params.get('ui') !== '0';
const initialView = params.get('view') ?? 'hero';

/* ---------------- 渲染器 ---------------- */
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  alpha: false,
  powerPreference: 'high-performance',
  stencil: false,
});
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.autoClear = true;

const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.4, 900);
camera.position.set(9.6, 3.5, 27);

const pipeline = new FilmPipeline(renderer, {
  samples: params.get('aa') === '0' ? 0 : 4,
});
pipeline.setCameraClip(camera.near, camera.far);

const world = buildScene(renderer);

// 排查用：?hide=blossoms,petals,motes,mist
const hidden = (params.get('hide') ?? '').split(',').filter(Boolean);
if (hidden.length) {
  world.scene.traverse((object) => {
    if (object.name && hidden.includes(object.name)) object.visible = false;
  });
}

/* ---------------- 机位 ---------------- */
const SENSOR = 13.5; // 2.39 画幅下的片门高度，单位 mm

function lensToFov(lens) {
  return THREE.MathUtils.radToDeg(2 * Math.atan(SENSOR / (2 * lens)));
}

const VIEWS = {
  hero: {
    pos: [11.5, 5.2, 30.5],
    target: [0.0, 9.2, -4.0],
    lens: 21,
    aperture: 5,
    label: '全景',
    zh: '樱庭初雪，重檐之下',
    en: 'The blossom court under a double eave',
  },
  stair: {
    pos: [1.4, -12.2, 63.5],
    target: [0.0, 7.6, 32.0],
    lens: 21,
    aperture: 7,
    label: '千级阶',
    zh: '千级台阶盘绕，一步步走回狐灵堂',
    en: 'A thousand steps wind back to the hall',
  },
  gate: {
    pos: [0.6, -6.2, 52.0],
    target: [0.2, 5.4, 33.2],
    lens: 23,
    aperture: 8,
    label: '山门',
    zh: '一块巨大的牌匾，便是此行的终点',
    en: 'The plaque that ends the journey',
  },
  court: {
    pos: [-12.4, 2.6, 21.0],
    target: [1.0, 7.0, 2.0],
    lens: 20,
    aperture: 4,
    label: '樱庭',
    zh: '天空是粉色的，土地是粉色的',
    en: 'A court the colour of blossom',
  },
  grove: {
    pos: [-21.0, 3.0, 16.5],
    target: [-5.0, 8.2, 2.5],
    lens: 24,
    aperture: 6,
    label: '樱林',
    zh: '苍澜山的樱花，是云岚赐予天下的柔情',
    en: 'The grove that lends its blossom to the whole land',
  },
  hall: {
    pos: [0.6, 5.6, 26.0],
    target: [0.0, 8.9, -2.0],
    lens: 18,
    aperture: 5,
    label: '正殿',
    zh: '无问风起，自会重逢',
    en: 'Ask not when the wind rises',
  },
  eave: {
    pos: [-21.5, 5.2, 12.0],
    target: [-10.0, 9.2, -3.0],
    lens: 26,
    aperture: 9,
    label: '侧影',
    zh: '西侧的柱列与斗拱',
    en: 'The west colonnade in low sun',
  },
  pool: {
    pos: [4.0, 0.75, 22.0],
    target: [0.0, 5.5, 2.0],
    lens: 18,
    aperture: 7,
    label: '镜池',
    zh: '镜池映着九重檐，落樱停在水面上',
    en: 'The mirror pool holds the roof',
  },
  aerial: {
    pos: [34, 30, 46],
    target: [0.0, 10.0, 0.0],
    lens: 26,
    aperture: 3,
    label: '鸟瞰',
    zh: '苍澜山盘绕，狐灵堂只在其一',
    en: 'Canglan mountain, and one hall upon it',
  },
};

const state = {
  view: 'hero',
  tween: null,
  controls: null,
  time: 0,
  timeOfDay: 'day',
};

/* ---------------- 相机控制 ---------------- */
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.screenSpacePanning = true;
controls.minDistance = 3;
controls.maxDistance = 140;
controls.maxPolarAngle = Math.PI * 0.88;
controls.rotateSpeed = 0.42;
controls.zoomSpeed = 0.72;
controls.panSpeed = 0.6;
controls.addEventListener('start', () => { state.tween = null; });
state.controls = controls;

function applyView(name, { immediate = false } = {}) {
  const view = VIEWS[name];
  if (!view) return;
  state.view = name;
  const toPos = new THREE.Vector3(...view.pos);
  const toTarget = new THREE.Vector3(...view.target);
  const toFov = lensToFov(view.lens);

  if (immediate) {
    camera.position.copy(toPos);
    controls.target.copy(toTarget);
    camera.fov = toFov;
    camera.updateProjectionMatrix();
    controls.update();
    pipeline.params.dofAperture = view.aperture;
    return;
  }

  state.tween = {
    t: 0,
    duration: 1.9,
    fromPos: camera.position.clone(),
    fromTarget: controls.target.clone(),
    fromFov: camera.fov,
    toPos,
    toTarget,
    toFov,
    aperture: view.aperture,
  };
}

function easeInOut(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

/* ---------------- 尺寸 ---------------- */
function resize() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(vw, Math.floor(vh * 2.39));
  const height = Math.round(width / 2.39);
  const dpr = Math.min(devicePixelRatio || 1, 1.75);

  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  renderer.setPixelRatio(dpr);
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  pipeline.setSize(width * dpr, height * dpr);

  document.documentElement.style.setProperty('--frame-top', `${Math.round((vh - height) / 2)}px`);
  document.documentElement.style.setProperty('--frame-h', `${height}px`);
}
window.addEventListener('resize', resize);
resize();

/* ---------------- 界面 ---------------- */
const captionZh = document.getElementById('caption-zh');
const captionEn = document.getElementById('caption-en');
const buttons = [...document.querySelectorAll('#shots button')];

function syncCaption() {
  const view = VIEWS[state.view];
  if (!view) return;
  captionZh.textContent = view.zh;
  captionEn.textContent = view.en;
  buttons.forEach((b) => b.classList.toggle('active', b.dataset.view === state.view));
}

buttons.forEach((button) => {
  button.addEventListener('click', () => {
    applyView(button.dataset.view);
    syncCaption();
  });
});

/* ---------------- 四季与时分 ---------------- */
const seasonButtons = [...document.querySelectorAll('#seasons button')];
const timeButtons = [...document.querySelectorAll('#times button')];
const flash = document.getElementById('flash');

function syncSeasonUi(key) {
  seasonButtons.forEach((b) => b.classList.toggle('active', b.dataset.season === key));
  document.body.dataset.season = key;
}

function syncTimeUi(key) {
  timeButtons.forEach((b) => b.classList.toggle('active', b.dataset.time === key));
  document.body.dataset.time = key;
}

/** 压黑一下再换：换季/换时分是同一场景的另一次曝光，不是换页面。 */
function transition(apply) {
  flash.classList.add('on');
  window.setTimeout(() => {
    apply();
    window.setTimeout(() => flash.classList.remove('on'), 80);
  }, 210);
}

function setSeason(key, { instant = false } = {}) {
  if (!SEASONS[key] || key === world.season) return;
  const run = () => {
    world.setSeason(key, pipeline);
    applyTime(world, pipeline, state.timeOfDay);
    syncSeasonUi(key);
  };
  if (instant) run(); else transition(run);
}

function setTime(key, { instant = false } = {}) {
  if (!TIMES[key] || key === state.timeOfDay) return;
  state.timeOfDay = key;
  const run = () => {
    applyTime(world, pipeline, key);
    syncTimeUi(key);
  };
  if (instant) run(); else transition(run);
}

seasonButtons.forEach((b) => b.addEventListener('click', () => setSeason(b.dataset.season)));
timeButtons.forEach((b) => b.addEventListener('click', () => setTime(b.dataset.time)));

const initialSeason = SEASONS[params.get('season')] ? params.get('season') : 'spring';
state.timeOfDay = TIMES[params.get('time')] ? params.get('time') : 'day';
world.setSeason(initialSeason, pipeline);
applyTime(world, pipeline, state.timeOfDay);
syncSeasonUi(initialSeason);
syncTimeUi(state.timeOfDay);

const ui = document.getElementById('ui');
if (!showUi) {
  ui.style.opacity = '0';
  ui.style.pointerEvents = 'none';
}

window.addEventListener('keydown', (event) => {
  if (event.code === 'Space') {
    event.preventDefault();
    world.setFrozen(!world.frozen);
  }
  if (event.key === 'h' || event.key === 'H') {
    ui.style.opacity = ui.style.opacity === '0' ? '1' : '0';
  }
  if (event.key === 'q' || event.key === 'Q') {
    const index = SEASON_ORDER.indexOf(world.season);
    setSeason(SEASON_ORDER[(index + 1) % SEASON_ORDER.length]);
  }
  if (event.key === 't' || event.key === 'T') {
    const index = TIME_ORDER.indexOf(state.timeOfDay);
    setTime(TIME_ORDER[(index + 1) % TIME_ORDER.length]);
  }
  const index = Number(event.key);
  if (index >= 1 && index <= Object.keys(VIEWS).length) {
    const name = Object.keys(VIEWS)[index - 1];
    applyView(name);
    syncCaption();
  }
});

/* ---------------- 主循环 ---------------- */
const clock = new THREE.Clock();
let frames = 0;
let fpsTime = 0;
let fps = 0;

function focusDistance() {
  return camera.position.distanceTo(controls.target);
}

function render() {
  const dt = Math.min(clock.getDelta(), 0.05);
  state.time += dt;

  if (state.tween) {
    const tw = state.tween;
    tw.t = Math.min(1, tw.t + dt / tw.duration);
    const k = easeInOut(tw.t);
    camera.position.lerpVectors(tw.fromPos, tw.toPos, k);
    controls.target.lerpVectors(tw.fromTarget, tw.toTarget, k);
    camera.fov = THREE.MathUtils.lerp(tw.fromFov, tw.toFov, k);
    camera.updateProjectionMatrix();
    pipeline.params.dofAperture = THREE.MathUtils.lerp(pipeline.params.dofAperture, tw.aperture, 0.1);
    if (tw.t >= 1) state.tween = null;
  } else {
    controls.update();
  }

  pipeline.setFocus(focusDistance());
  world.update(state.time, dt);
  pipeline.render(world.scene, camera, state.time);

  frames += 1;
  fpsTime += dt;
  if (fpsTime > 0.5) {
    fps = Math.round(frames / fpsTime);
    frames = 0;
    fpsTime = 0;
  }
  requestAnimationFrame(render);
}

/* ---------------- 载入 ---------------- */
applyView(initialView, { immediate: true });
syncCaption();
resize();
render();

requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    document.getElementById('loading').classList.add('done');
    window.__sceneReady = true;
  });
});

/* ---------------- 调试与截图契约 ---------------- */
window.__THREE = THREE;
window.__world = world;
window.__camera = camera;
window.__viewer = {
  views: VIEWS,
  get view() { return state.view; },
  setView(name) {
    applyView(name, { immediate: true });
    syncCaption();
  },
  setFrozen(value) { world.setFrozen(Boolean(value)); },
  setSeason(key) { setSeason(key, { instant: true }); },
  setTime(key) { setTime(key, { instant: true }); },
  get season() { return world.season; },
  get timeOfDay() { return state.timeOfDay; },
  pipeline,
};
window.__stats = () => ({
  fps,
  triangles: pipeline.sceneStats?.triangles ?? 0,
  calls: pipeline.sceneStats?.calls ?? 0,
  geometries: renderer.info.memory.geometries,
  textures: renderer.info.memory.textures,
  programs: renderer.info.programs?.length ?? 0,
  camera: {
    x: +camera.position.x.toFixed(2),
    y: +camera.position.y.toFixed(2),
    z: +camera.position.z.toFixed(2),
    fov: +camera.fov.toFixed(1),
  },
  focus: +focusDistance().toFixed(2),
  compose: window.__compose ? window.__compose() : null,
});
window.__project = (x, y, z) => {
  const v = new THREE.Vector3(x, y, z).project(camera);
  return { x: +v.x.toFixed(3), y: +v.y.toFixed(3), z: +v.z.toFixed(3) };
};
// 构图核对：关键点落在画面里的哪个位置（NDC，y=±1 是画幅上下边）
window.__compose = () => {
  const p = window.__project;
  const moon = world.sky.moonDir.clone().multiplyScalar(400);
  return {
    ridge: p(0, 18.9, -10.6),
    upperEave: p(0, 15.7, 0.2),
    lowerEaveL: p(-16, 10.3, 0.4),
    base: p(0, 0, -2),
    pool: p(0, 0.26, 11.2),
    gateTop: p(0, 12.0, 33.2),
    moon: p(moon.x, moon.y, moon.z),
  };
};