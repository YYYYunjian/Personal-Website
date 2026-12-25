// main.js — third-person exploration of 太和殿.
//
// The camera orbits the visitor instead of the building. Movement is camera-relative
// (W goes where you are looking), the body is resolved against the walkable world in
// collision.js, and the camera pulls in when a wall would come between it and the
// player. The two globals window.__sceneReady / window.__viewer remain the capture
// contract.
import * as THREE from 'three';
import { createPalace, LOOK } from './scene.js';
import { createWorld } from './collision.js';
import { createPlayer } from './player.js';
import { SEASONS, formatClock } from './sun.js';

const canvas = document.querySelector('#world');
const stage = document.querySelector('#stage');
const errorBox = document.querySelector('#error');
const loading = document.querySelector('#loading');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (cause) {
  errorBox.hidden = false;
  errorBox.textContent = '此模型需要 WebGL。请换用支持硬件加速的浏览器。';
  throw cause;
}
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE[LOOK.toneMapping];
renderer.toneMappingExposure = LOOK.exposure;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const camera = new THREE.PerspectiveCamera(LOOK.camera.fovDeg, 1, 0.1, 2000);

const palace = createPalace({ renderer });
const world = createWorld(palace.getWorldParts());
const player = createPlayer();
palace.scene.add(player.root);

// ---------------------------------------------------------------------------
// Spawn points: each one is a place a visitor would actually start from.
// ---------------------------------------------------------------------------
const SPAWNS = {
  plaza: { position: [0, 0, 78], yaw: 0, label: '广场' },
  stair: { position: [0, 0, 52], yaw: 0, label: '御路' },
  terrace: { position: [0, 8.1, 30], yaw: 0, label: '三台' },
  hall: { position: [0, 8.7, 6], yaw: 0, label: '殿内' },
  court: { position: [-30, 0, 36], yaw: 0.6, label: '铜狮' },
  side: { position: [44, 0, -26], yaw: -1.4, label: '侧院' },
};

const state = {
  // Player
  position: new THREE.Vector3(...SPAWNS.plaza.position),
  verticalVelocity: 0,
  grounded: true,
  yaw: SPAWNS.plaza.yaw,      // facing direction, radians
  speed: 0,
  running: false,
  jumpHeld: false,
  // Camera: sits behind and slightly above the shoulder.
  cameraYaw: 0,
  cameraPitch: 0.12,
  cameraDistance: 7.5,
  // Input
  keys: new Set(),
};

player.root.position.copy(state.position);

// ---------------------------------------------------------------------------
// Camera rig: orbit behind the player, with collision pull-in.
// ---------------------------------------------------------------------------
const CAMERA = {
  // The boom may shorten, but never so far that the view becomes the back of the
  // player's head. 1.3 m was close enough that a blocked camera looked like a bug
  // rather than a camera pull-in.
  minDistance: 3.0,
  // Absolute floor for the boom. In a narrow space (between the throne and the
  // screen wall) the camera has to be able to come very close; forcing it further
  // out pushes it through the wall behind the player.
  hardMin: 1.1,
  // On a flight the boom always hits the stair behind the player. The camera is
  // allowed to come closer there, but still far enough to see the figure and the
  // steps ahead — combined with the steeper aim below, this reads as a deliberate
  // over-the-shoulder view down the stairs.
  stairDistance: 3.6,
  maxDistance: 12,
  height: 1.55,        // look-at height above the feet
  minPitch: -0.30,
  maxPitch: 1.05,
  /** How far the camera may sit above the player's own eye line, in metres. */
  maxRise: 1.8,
};

const cameraTarget = new THREE.Vector3();
const desiredCamera = new THREE.Vector3();
const cameraRay = new THREE.Raycaster();
// Everything solid enough to hide the player: the merged building meshes plus the
// perimeter walls and colonnades. The old list was building-only, so at the plaza
// spawn the camera happily sat inside the palace wall.
const blockers = palace.pickables;

/**
 * Camera collision.
 *
 * The raycast against `blockers` handles the palace, but the courtyard wall is a
 * single huge merged box: a ray that starts inside it reports nothing, and the
 * camera ends up buried in red plaster. Clamping against the known wall line is
 * cheaper and reliable, so the wall is treated as an explicit limit.
 */
const WALL_LIMIT = 104;  // inside face of the perimeter wall at |x|,|z| = 108
function clampToCourtyard(point) {
  const margin = 1.5;
  point.x = THREE.MathUtils.clamp(point.x, -WALL_LIMIT + margin, WALL_LIMIT - margin);
  point.z = THREE.MathUtils.clamp(point.z, -WALL_LIMIT + margin, WALL_LIMIT - margin);
  return point;
}

function updateCamera(dt) {
  const targetYaw = state.cameraYaw;
  const pitch = state.cameraPitch;

  cameraTarget.set(
    state.position.x,
    state.position.y + CAMERA.height,
    state.position.z,
  );

  // Spherical offset behind the player.
  const cosPitch = Math.cos(pitch);
  const offset = new THREE.Vector3(
    Math.sin(targetYaw) * cosPitch,
    Math.sin(pitch),
    Math.cos(targetYaw) * cosPitch,
  ).multiplyScalar(state.cameraDistance);
  desiredCamera.copy(cameraTarget).add(offset);

  const direction = desiredCamera.clone().sub(cameraTarget);
  const distance = direction.length();
  direction.normalize();

  // Collision against the walkable world, as boxes.
  //
  // The camera is a point, not a body: it collides only with walls that reach its
  // own height. Reusing the body test here was a bug — the 垂带 kerbs flanking a
  // flight rise above the player's feet but not above a camera floating 3 m up.
  //
  // The floor of this range is deliberately small. A `Math.max(CAMERA.stairDistance,
  // …)` here forced the camera back out to 3.6 m even when a wall stood 1 m behind
  // the player, which pushed it *through* the wall and inside the throne. The boom
  // must be allowed to collapse to arm's length indoors; a near camera is always
  // better than a camera inside a solid.
  let allowed = distance;
  const probe = new THREE.Vector3();
  const stepSize = 0.25;
  const cameraHitsWall = (point) => {
    for (const w of world.walls) {
      if (point.y <= w.y0 || point.y >= w.y1) continue;
      if (point.x > w.x0 - 0.28 && point.x < w.x1 + 0.28
        && point.z > w.z0 - 0.28 && point.z < w.z1 + 0.28) return true;
    }
    return false;
  };
  for (let travelled = stepSize; travelled <= distance; travelled += stepSize) {
    probe.copy(cameraTarget).addScaledVector(direction, travelled);
    if (cameraHitsWall(probe)) {
      allowed = Math.max(CAMERA.hardMin, travelled - stepSize);
      break;
    }
  }

  // The render meshes, for what the box list does not model (roof, ceiling, stair
  // treads). One ray is enough; if it hits, pull in.
  cameraRay.set(cameraTarget, direction);
  cameraRay.far = allowed;
  const hits = cameraRay.intersectObjects(blockers, false);
  if (hits.length > 0) {
    allowed = Math.max(CAMERA.hardMin, hits[0].distance - 0.3);
  }

  // Standing on a flight is the one case where shortening is unavoidable: the
  // boom behind the player runs straight into the stair below, and no lift within
  // reach clears it. Rather than fight it, raise the camera and aim down — a
  // near camera looking down the flight is readable, a near camera at eye level is
  // the back of a head.
  const groundHere = world.heightAt(state.position.x, state.position.z);
  const onSlope = groundHere !== null
    && Math.abs(groundHere - state.position.y) < 0.05
    && world.isOnRamp(state.position.x, state.position.z);
  // On a flight, look *down* the stairs from above: a near camera at eye level only
  // shows the back of the head, whereas a raised one shows the flight ahead, which
  // is what the player needs while climbing.
  const aimPitch = onSlope && allowed < distance - 1.5
    ? Math.max(state.cameraPitch, 0.72)
    : state.cameraPitch;
  if (aimPitch !== state.cameraPitch) {
    const cosPitch = Math.cos(aimPitch);
    const lifted = new THREE.Vector3(
      Math.sin(state.cameraYaw) * cosPitch,
      Math.sin(aimPitch),
      Math.cos(state.cameraYaw) * cosPitch,
    ).multiplyScalar(allowed);
    camera.position.copy(cameraTarget).add(lifted);
  } else {
    camera.position.copy(cameraTarget).addScaledVector(direction, allowed);
  }
  clampToCourtyard(camera.position);
  camera.userData.boom = { distance, allowed, onSlope };

  // Keep the camera above the surface it flies over, but never so high that a
  // player at the foot of the stairs is filmed from above the flight.
  const groundUnderCamera = world.heightAt(camera.position.x, camera.position.z);
  if (groundUnderCamera !== null) {
    camera.position.y = Math.max(camera.position.y, groundUnderCamera + 0.5);
  }
  const ceilingForCamera = cameraTarget.y + CAMERA.maxRise;
  if (camera.position.y > ceilingForCamera) camera.position.y = ceilingForCamera;

  camera.lookAt(cameraTarget);
  return allowed < distance - 0.01;
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
const KEY_MAP = {
  KeyW: 'forward', ArrowUp: 'forward',
  KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'run', ShiftRight: 'run',
  Space: 'jump',
};

addEventListener('keydown', (event) => {
  const action = KEY_MAP[event.code];
  if (action === undefined) return;
  if (action === 'jump') {
    // Jump only from the ground, and remember the press so holding Space does not
    // re-trigger on every repeat event.
    if (state.grounded && !state.jumpHeld) {
      state.verticalVelocity = JUMP_SPEED;
      state.grounded = false;
      state.jumpHeld = true;
    }
    event.preventDefault();
    return;
  }
  state.keys.add(action);
  if (action === 'run') state.running = true;
  event.preventDefault();
});
addEventListener('keyup', (event) => {
  const action = KEY_MAP[event.code];
  if (action === undefined) return;
  if (action === 'jump') {
    state.jumpHeld = false;
    return;
  }
  state.keys.delete(action);
  if (action === 'run') state.running = false;
});
addEventListener('blur', () => {
  state.keys.clear();
  state.running = false;
  state.jumpHeld = false;
});

// Mouse look: drag to orbit. Pointer lock is available but optional, so the page
// stays usable in an embedded frame.
let dragging = false;
let lastPointer = { x: 0, y: 0 };

canvas.addEventListener('pointerdown', (event) => {
  dragging = true;
  lastPointer = { x: event.clientX, y: event.clientY };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointerup', (event) => {
  dragging = false;
  if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => {
  if (!dragging) return;
  const dx = event.clientX - lastPointer.x;
  const dy = event.clientY - lastPointer.y;
  lastPointer = { x: event.clientX, y: event.clientY };
  state.cameraYaw -= dx * 0.0042;
  state.cameraPitch = THREE.MathUtils.clamp(
    state.cameraPitch + dy * 0.0034, CAMERA.minPitch, CAMERA.maxPitch,
  );
});
canvas.addEventListener('wheel', (event) => {
  state.cameraDistance = THREE.MathUtils.clamp(
    state.cameraDistance + event.deltaY * 0.006, CAMERA.minDistance, CAMERA.maxDistance,
  );
  event.preventDefault();
}, { passive: false });

// Touch: one finger orbits, two fingers move.
let touchState = null;
canvas.addEventListener('touchstart', (event) => {
  if (event.touches.length === 2) {
    touchState = { mode: 'move', startY: event.touches[0].clientY };
  } else {
    touchState = { mode: 'look', x: event.touches[0].clientX, y: event.touches[0].clientY };
  }
}, { passive: true });
canvas.addEventListener('touchmove', (event) => {
  if (touchState === null) return;
  if (touchState.mode === 'look' && event.touches.length === 1) {
    const dx = event.touches[0].clientX - touchState.x;
    const dy = event.touches[0].clientY - touchState.y;
    touchState.x = event.touches[0].clientX;
    touchState.y = event.touches[0].clientY;
    state.cameraYaw -= dx * 0.005;
    state.cameraPitch = THREE.MathUtils.clamp(state.cameraPitch + dy * 0.004, CAMERA.minPitch, CAMERA.maxPitch);
  } else if (touchState.mode === 'move' && event.touches.length === 2) {
    state.keys.add('forward');
  }
  event.preventDefault();
}, { passive: false });
canvas.addEventListener('touchend', () => {
  touchState = null;
  state.keys.delete('forward');
}, { passive: true });

// ---------------------------------------------------------------------------
// Movement
// ---------------------------------------------------------------------------
const WALK_SPEED = 3.1;
const RUN_SPEED = 7.2;
const ACCEL = 16;
const TURN_RATE = 11;
/** Jump impulse, in m/s. With g = 21 this clears about 0.92 m. */
const JUMP_SPEED = 6.2;

function updatePlayer(dt) {
  // Camera-relative input.
  let inputX = 0;
  let inputZ = 0;
  if (state.keys.has('forward')) inputZ -= 1;
  if (state.keys.has('back')) inputZ += 1;
  if (state.keys.has('left')) inputX -= 1;
  if (state.keys.has('right')) inputX += 1;

  const hasInput = inputX !== 0 || inputZ !== 0;
  const targetSpeed = hasInput ? (state.running ? RUN_SPEED : WALK_SPEED) : 0;
  state.speed += (targetSpeed - state.speed) * Math.min(1, dt * ACCEL);

  let turning = 0;
  if (hasInput) {
    // Direction in world space, from the camera's yaw.
    //
    // The camera sits *behind* the player at angle `cameraYaw`, looking toward the
    // player. So "forward" is the direction from the camera to the player, which is
    // -sin/-cos of that yaw — not +sin/+cos. Getting this sign wrong makes W walk
    // away from the hall while the camera chases from the front.
    const length = Math.hypot(inputX, inputZ);
    const nx = inputX / length;
    const nz = inputZ / length;
    const sin = Math.sin(state.cameraYaw);
    const cos = Math.cos(state.cameraYaw);
    // Screen-forward (inputZ = -1) maps to the camera's view direction.
    const forwardX = -sin;
    const forwardZ = -cos;
    const rightX = cos;
    const rightZ = -sin;
    const worldX = forwardX * -nz + rightX * nx;
    const worldZ = forwardZ * -nz + rightZ * nx;

    // Face the direction of travel, shortest way round. The figure's local +z is
    // its front, so yaw = atan2(x, z) points it along the movement vector.
    const desiredYaw = Math.atan2(worldX, worldZ);
    let delta = ((desiredYaw - state.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    turning = delta;
    state.yaw += delta * Math.min(1, dt * TURN_RATE);

    const step = state.speed * dt;
    const resolved = world.move(
      state.position,
      { x: worldX * step, z: worldZ * step },
      player.body.radius,
      state.grounded,
    );
    state.position.x = resolved.x;
    state.position.z = resolved.z;
    state.position.y = resolved.y;
    state.grounded = resolved.grounded;
  } else {
    state.speed *= Math.max(0, 1 - dt * 10);
  }

  // Vertical: one integration step, no ground snapping.
  //
  // `integrate` is what makes jumping work: it only lands the body when it is
  // descending through the floor, so a fresh jump keeps its upward velocity. The
  // old code called a `settle` that pulled the feet back to the ground whenever
  // they were near it — which cancelled every jump on the frame it started.
  const vertical = world.integrate(
    state.position, state.verticalVelocity, state.grounded, dt,
  );
  state.position.y = vertical.y;
  state.verticalVelocity = vertical.velocity;
  state.grounded = vertical.grounded;
  // Walking off an edge leaves the body airborne with zero velocity, which is
  // correct: gravity takes over from the next frame.

  player.root.position.copy(state.position);
  player.root.rotation.y = state.yaw;
  player.update(dt, {
    speed: state.speed,
    running: state.running,
    turning,
    airborne: !state.grounded,
    moving: state.speed > 0.15,
  });
}

// ---------------------------------------------------------------------------
// Render loop — always running, as established earlier.
// ---------------------------------------------------------------------------
function createRenderLoop({ draw, fps = 60 }) {
  let pending = null;
  let previous = null;
  let lastRender = null;
  let active = true;
  const step = 1000 / fps;
  function frame(timestamp) {
    pending = null;
    if (!active) return;
    const elapsed = previous === null ? step : timestamp - previous;
    if (lastRender !== null && timestamp - lastRender < step) {
      pending = requestAnimationFrame(frame);
      return;
    }
    previous = timestamp;
    lastRender = timestamp;
    draw(Math.min(elapsed / 1000, 0.05));
    if (active) pending = requestAnimationFrame(frame);
  }
  const api = {
    invalidate() {
      if (active && pending === null) pending = requestAnimationFrame(frame);
    },
    setActive(value) {
      active = value;
      if (active) { previous = null; api.invalidate(); return; }
      if (pending !== null) cancelAnimationFrame(pending);
      pending = previous = lastRender = null;
    },
    dispose() {
      active = false;
      if (pending !== null) cancelAnimationFrame(pending);
      pending = null;
    },
  };
  return api;
}

let ready = false;
const loop = createRenderLoop({
  draw(dt) {
    palace.update(dt, camera);
    updatePlayer(dt);
    updateCamera(dt);
    renderer.render(palace.scene, camera);
    updateReadout();
    if (!ready) {
      ready = true;
      window.__sceneReady = true;
      loading.classList.add('done');
      stage.setAttribute('aria-busy', 'false');
    }
  },
});
const invalidate = () => loop.invalidate();

// ---------------------------------------------------------------------------
// Capture / debug contract
// ---------------------------------------------------------------------------
window.__viewer = {
  views: Object.keys(SPAWNS),
  setView(name) {
    const spawn = SPAWNS[name];
    if (spawn === undefined) return false;
    teleport(spawn);
    return true;
  },
};
window.__palace = palace;
window.__player = player;
window.__world = world;
window.__camera = camera;
window.__state = state;
// Exposed for the regression scripts, which need a Raycaster and Vector3.
window.__THREE = THREE;
window.__stats = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles });

function teleport(spawn) {
  state.position.set(...spawn.position);
  state.verticalVelocity = 0;
  state.grounded = true;
  state.yaw = spawn.yaw;
  // `yaw` is the direction the player faces; `cameraYaw` is where the camera sits
  // relative to the player. A camera at (sin yaw, cos yaw) * distance with
  // yaw = 0 sits at +z and looks toward -z — the same way the player faces. So the
  // two angles are equal, not offset by PI. Adding PI put the camera in front of
  // the player, staring back at the courtyard wall behind them.
  state.cameraYaw = spawn.yaw;
  state.speed = 0;

  // Snap the feet to the walkable surface. A spawn point authored above a surface
  // (the terrace spawn is written as y = 8.1, the exact tier top) must not be left
  // hovering, and one written below it must not start embedded in the masonry.
  const ground = world.heightAt(state.position.x, state.position.z);
  if (ground !== null) {
    state.position.y = ground;
  } else {
    // No surface at the spawn: fall back to the plaza rather than dropping out of
    // the world. This is a map bug, so make it visible instead of silent.
    console.warn(`spawn "${spawn.label}" has no ground; using the plaza`);
    state.position.set(0, 0, 78);
  }
  // A body whose feet are inside a wall gets pushed to the nearest clear cell.
  if (world.blockedByWall(state.position.x, state.position.z, state.position.y, player.body.radius)) {
    console.warn(`spawn "${spawn.label}" is inside a collider; nudging clear`);
    for (let ring = 1; ring <= 8; ring += 1) {
      const step = ring * 0.6;
      const candidates = [
        [state.position.x + step, state.position.z],
        [state.position.x - step, state.position.z],
        [state.position.x, state.position.z + step],
        [state.position.x, state.position.z - step],
      ];
      const clear = candidates.find(([x, z]) => !world.blockedByWall(
        x, z, state.position.y, player.body.radius,
      ));
      if (clear !== undefined) {
        state.position.x = clear[0];
        state.position.z = clear[1];
        break;
      }
    }
  }

  player.root.position.copy(state.position);
  player.root.rotation.y = state.yaw;
  for (const button of spawnButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.spawn === spawn.label));
  }
  invalidate();
}

// ---------------------------------------------------------------------------
// UI
// ---------------------------------------------------------------------------
const spawnNav = document.querySelector('#views');
const spawnButtons = Object.keys(SPAWNS).map((key) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = `spawn-${key}`;
  button.dataset.spawn = SPAWNS[key].label;
  button.textContent = SPAWNS[key].label;
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('click', () => window.__viewer.setView(key));
  spawnNav.append(button);
  return button;
});

// ---- atmosphere panel (unchanged) ----
const clockEl = document.querySelector('#clock');
const sunEl = document.querySelector('#sun-readout');
const timeSlider = document.querySelector('#time-slider');
const seasonRow = document.querySelector('#season-row');
const weatherRow = document.querySelector('#weather-row');

let currentDayOfYear = 172;
let currentWeather = 'fair';

const seasonButtons = SEASONS.map((season) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = `season-${season.key}`;
  button.textContent = season.label;
  button.setAttribute('aria-pressed', String(season.dayOfYear === currentDayOfYear));
  button.addEventListener('click', () => {
    currentDayOfYear = season.dayOfYear;
    for (const other of seasonButtons) other.setAttribute('aria-pressed', String(other === button));
    palace.configure({ dayOfYear: currentDayOfYear });
    refreshAtmosphere();
  });
  seasonRow.append(button);
  return button;
});

const weatherButtons = Object.entries(palace.states).map(([key, weather]) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = `weather-${key}`;
  button.textContent = `${weather.icon} ${weather.label}`;
  button.setAttribute('aria-pressed', String(key === currentWeather));
  button.addEventListener('click', () => {
    currentWeather = key;
    for (const other of weatherButtons) other.setAttribute('aria-pressed', String(other === button));
    palace.configure({ weatherKey: key });
    refreshAtmosphere();
  });
  weatherRow.append(button);
  return button;
});

function refreshAtmosphere() {
  const minutes = Number(timeSlider.value);
  const sun = palace.sun;
  clockEl.textContent = formatClock(minutes);
  const altitude = sun.elevationDeg;
  const times = palace.getSunTimes();
  const phase = altitude < -6 ? '夜' : altitude < 1 ? '晨昏' : altitude < 18 ? '低日' : '日照';
  sunEl.textContent = `${phase} · 高度 ${altitude.toFixed(1)}°\n方位 ${sun.azimuthDeg.toFixed(0)}°`
    + (times === null ? '' : `\n日出 ${formatClock(times.sunrise)} 日落 ${formatClock(times.sunset)}`);
  sunEl.style.whiteSpace = 'pre';
  invalidate();
}

let sliderFrame = 0;
timeSlider.addEventListener('input', () => {
  palace.configure({ minutes: Number(timeSlider.value) });
  clockEl.textContent = formatClock(Number(timeSlider.value));
  if (sliderFrame !== 0) return;
  sliderFrame = requestAnimationFrame(() => {
    sliderFrame = 0;
    refreshAtmosphere();
  });
});

// ---- HUD readout ----
const posReadout = document.querySelector('#readout-pos');
const areaReadout = document.querySelector('#readout-area');

/** Which part of the palace the player is standing in. */
function describeArea() {
  const { x, y, z } = state.position;
  if (y > 8.3 && Math.abs(x) < 30 && Math.abs(z) < 17) return '太和殿 · 殿内';
  if (y > 7.9) return '三台 · 台面';
  if (y > 5.2) return '三台 · 二层';
  if (y > 2.5) return '三台 · 底层';
  if (z > 44) return '金水桥 · 广场';
  if (z > 18) return '御道';
  return '殿前广场';
}

function updateReadout() {
  if (posReadout === null) return;
  posReadout.textContent = `${state.position.x.toFixed(0)}, ${state.position.y.toFixed(1)}, ${state.position.z.toFixed(0)}`;
  if (areaReadout !== null) areaReadout.textContent = describeArea();
}

// ---------------------------------------------------------------------------
// Resize, visibility, teardown.
// ---------------------------------------------------------------------------
new ResizeObserver(() => {
  const { width, height } = stage.getBoundingClientRect();
  if (!width || !height) return;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  invalidate();
}).observe(stage);

document.addEventListener('visibilitychange', () => loop.setActive(!document.hidden));
addEventListener('pagehide', () => {
  loop.dispose();
  palace.dispose();
  player.dispose();
  renderer.dispose();
}, { once: true });

// ---------------------------------------------------------------------------
// Deep link: #spawn=terrace&time=1080&weather=rain&season=winter&ui=0
// ---------------------------------------------------------------------------
const params = new URLSearchParams(location.hash.replace(/^#/, ''));
if (params.get('ui') === '0') {
  for (const id of ['masthead', 'views', 'atmosphere', 'inspector', 'hud', 'hint']) {
    const node = document.getElementById(id);
    if (node !== null) node.style.display = 'none';
  }
}
const seasonParam = params.get('season');
if (seasonParam !== null) {
  const season = SEASONS.find((entry) => entry.key === seasonParam);
  if (season !== undefined) {
    currentDayOfYear = season.dayOfYear;
    for (const button of seasonButtons) button.setAttribute('aria-pressed', String(button.id === `season-${seasonParam}`));
  }
}
const weatherParam = params.get('weather');
if (weatherParam !== null && palace.states[weatherParam] !== undefined) {
  currentWeather = weatherParam;
  for (const button of weatherButtons) button.setAttribute('aria-pressed', String(button.id === `weather-${weatherParam}`));
}
const timeParam = params.get('time');
if (timeParam !== null && Number.isFinite(Number(timeParam))) {
  timeSlider.value = String(Number(timeParam));
}
palace.configure({
  dayOfYear: currentDayOfYear,
  minutes: Number(timeSlider.value),
  weatherKey: currentWeather,
});
refreshAtmosphere();

const spawnParam = params.get('spawn');
const startSpawn = spawnParam !== null && SPAWNS[spawnParam] !== undefined ? spawnParam : 'plaza';
teleport(SPAWNS[startSpawn]);
updateCamera(0);
updateReadout();
stage.setAttribute('aria-busy', 'true');
loop.setActive(!document.hidden);
setTimeout(() => document.querySelector('#hint')?.classList.add('fade'), 12000);

// The reset button restores the authored default: plaza spawn, 夏至 09:00, 少云.
// It is bound last so every table it touches (seasonButtons, weatherButtons) exists.
document.querySelector('#reset')?.addEventListener('click', () => {
  currentDayOfYear = 172;
  currentWeather = 'fair';
  timeSlider.value = '540';
  palace.configure({ dayOfYear: 172, minutes: 540, weatherKey: 'fair' });
  for (const button of seasonButtons) {
    button.setAttribute('aria-pressed', String(button.id === 'season-summer'));
  }
  for (const button of weatherButtons) {
    button.setAttribute('aria-pressed', String(button.id === 'weather-fair'));
  }
  refreshAtmosphere();
  window.__viewer.setView('plaza');
});
