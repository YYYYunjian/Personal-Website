// scene.js — assembles the palace and owns the environment: a real sun computed
// from date/time/site, a shader sky driven by that sun, weather presets that
// reshape the light, and precipitation.
import * as THREE from 'three';
import { createMaterials } from './materials.js';
import { buildTerrace } from './terrace.js';
import { buildHall, HALL } from './hall.js';
import { buildRoof } from './roof.js';
import { buildProps } from './props.js';
import { buildInterior } from './interior.js';
import { createSky, WEATHER, SKY_VERTEX, SKY_FRAGMENT } from './sky.js';
import { createWeatherFx } from './weather-fx.js';
import { SITE, solarPosition, sunTimes, localDate } from './sun.js';

export const LOOK = {
  toneMapping: 'ACESFilmicToneMapping',
  camera: {
    fovDeg: 38,
    minPolarDeg: 1,
    maxPolarDeg: 179,
    minDistM: 1.2,
    maxDistM: 700,
    nearM: 0.1,
    farM: 2000,
  },
};

const DEG = Math.PI / 180;

/** Direction from a point toward the sun: azimuth clockwise from north, elevation up. */
function sunVector(azimuthDeg, elevationDeg) {
  const az = azimuthDeg * DEG;
  const el = elevationDeg * DEG;
  return new THREE.Vector3(
    Math.cos(el) * Math.sin(az),
    Math.sin(el),
    -Math.cos(el) * Math.cos(az),
  );
}

/**
 * Sun colour by elevation. Low sun is reddened by a longer atmospheric path;
 * high sun is close to white. Values are the linear-light colour of the beam.
 */
function sunColor(elevationDeg) {
  const t = THREE.MathUtils.clamp((elevationDeg + 2) / 34, 0, 1);
  const low = new THREE.Color(1.0, 0.36, 0.13);
  const mid = new THREE.Color(1.0, 0.68, 0.42);
  const high = new THREE.Color(1.0, 0.965, 0.92);
  if (t < 0.5) return low.clone().lerp(mid, t * 2);
  return mid.clone().lerp(high, (t - 0.5) * 2);
}

/**
 * How much of the sun's beam reaches the ground.
 *
 * The first version multiplied by `1 - coverage*density*0.72`, which drove overcast
 * and snow almost to zero and left the scene lit only by a flat hemisphere — the
 * building lost every edge. Real overcast still transmits a lot of energy as a
 * broad source; what it loses is *directionality*, not brightness. So the beam
 * falls off gently and the ambient term grows to compensate (see `applyEnvironment`).
 */
function sunAttenuation(weather, elevationDeg) {
  // Air mass: the sun below ~2° is dimmed by the long path through the atmosphere.
  const horizonFade = THREE.MathUtils.clamp((elevationDeg + 1.2) / 6, 0, 1);
  const cloud = 1 - weather.coverage * weather.density * 0.42;
  return horizonFade * cloud * weather.sunScale;
}

export function createPalace({ renderer }) {
  const scene = new THREE.Scene();
  const materials = createMaterials(renderer);
  const root = new THREE.Group();
  root.name = 'palace';
  scene.add(root);

  // ---- geometry ----
  const terrace = buildTerrace(root, materials);
  const hallParts = buildHall(root, materials);
  const roofMeshes = buildRoof(root, materials, { halfX: hallParts.halfX, halfZ: hallParts.halfZ });
  const { meshes: propMeshes, lanterns, lanternGroups, surfaces: propSurfaces, walls: propWalls } = buildProps(root, materials);
  const interior = buildInterior(root, materials, {
    halfX: hallParts.halfX,
    halfZ: hallParts.halfZ,
    y0: hallParts.y0,
  });
  const interiorMeshes = interior.meshes;
  const terraceMeshes = terrace.meshes;

  // ---- sky ----
  const sky = createSky();
  scene.add(sky.mesh);
  scene.background = null;
  scene.fog = new THREE.FogExp2(0xc8c2b2, 0.0016);

  // ---- environment map ----
  // A PMREM of the sky is what gives the gold and the glazed tile something to
  // reflect. Rebuilding it is expensive, so it is regenerated only when the sun
  // moves enough to matter (see `needsEnvRebuild`).
  const pmrem = new THREE.PMREMGenerator(renderer);
  let environment = null;
  let envSunElevation = 999;

  // ---- lights ----
  const sun = new THREE.DirectionalLight('#fff3dd', 3);
  sun.castShadow = true;
  // A 2048² map spread over ±110 m gave about 9 cm per texel — enough to erase the
  // bracket shadows and soften the eave line into mush. ±62 m covers the hall, the
  // terrace and the near courtyard, and buys 2.7 cm per texel for the detail that
  // actually reads.
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 40;
  sun.shadow.camera.far = 420;
  sun.shadow.camera.left = -62;
  sun.shadow.camera.right = 62;
  sun.shadow.camera.top = 62;
  sun.shadow.camera.bottom = -62;
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  scene.add(sun.target);

  const hemi = new THREE.HemisphereLight('#9fb6d6', '#6b5c46', 0.7);
  scene.add(hemi);

  // ---- interior fill ----
  // The hall is a closed box with a ceiling: daylight through three doorways does
  // not reach the throne. Two warm, shadowless lights stand in for the light that
  // would come off the 金砖 floor and the gilded columns. Without them the interior
  // is a black cave the moment the player walks in.
  const interiorFill = [];
  for (const [x, y, z, intensity] of [
    [0, hallParts.y0 + 6.5, 2, 46],
    [0, hallParts.y0 + 7.5, -7, 38],
  ]) {
    const light = new THREE.PointLight('#ffd9a8', intensity, 44, 2);
    light.position.set(x, y, z);
    scene.add(light);
    interiorFill.push(light);
  }

  // Lantern practicals: only the ten nearest the stair get a real light; the rest
  // stay emissive. This is the emitter/receiver split the skill asks for.
  const practicals = [];
  for (const position of lanterns.slice(0, 10)) {
    const light = new THREE.PointLight('#ff9a4a', 0, 26, 2);
    light.position.copy(position);
    scene.add(light);
    practicals.push(light);
  }

  const weatherFx = createWeatherFx(scene, materials);

  // ---- state ----
  const state = {
    dayOfYear: 172,
    minutes: 9 * 60,
    weatherKey: 'fair',
    weather: WEATHER.fair,
    sun: { azimuthDeg: 0, elevationDeg: 0 },
    exposure: 0.95,
  };

  let lanternLevel = 0;
  const glowBase = [];
  practicals.forEach((light, index) => glowBase.push(0.85 + (index % 3) * 0.12));
  const moteMaterial = new THREE.MeshStandardMaterial({
    color: '#ffd9a8', emissive: '#ffb060', emissiveIntensity: 0, roughness: 0.8,
  });

  /** Derive every light value from (sun, weather) and push it into the rig. */
  function applyEnvironment() {
    const date = localDate(state.dayOfYear, state.minutes);
    const position = solarPosition(date, SITE);
    state.sun.azimuthDeg = position.azimuthDeg;
    state.sun.elevationDeg = position.elevationDeg;
    const weather = state.weather;
    const direction = sunVector(position.azimuthDeg, position.elevationDeg);
    const elevation = position.elevationDeg;

    // ---- sky ----
    sky.uniforms.sunDirection.value.copy(direction);
    sky.uniforms.sunElevation.value = elevation * DEG;
    sky.uniforms.cloudCoverage.value = weather.coverage;
    sky.uniforms.cloudDensity.value = weather.density;
    sky.uniforms.haze.value = weather.haze;
    sky.uniforms.wind.value = weather.wind;
    sky.uniforms.groundColor.value.setRGB(0.055, 0.05, 0.045);

    // ---- sun light ----
    const attenuation = sunAttenuation(weather, elevation);
    sun.position.copy(direction).multiplyScalar(260).add(new THREE.Vector3(0, 12, 0));
    sun.target.position.set(0, 12, 0);
    sun.target.updateMatrixWorld();
    sun.color.copy(sunColor(elevation));
    // 5.2 is the beam strength that gives the glazed roof its specular crown at
    // noon; weather scales it down from there rather than from a fixed base.
    sun.intensity = 5.2 * attenuation;
    sun.castShadow = attenuation > 0.05;

    // ---- ambient ----
    // The sky is the other half of the light budget. When the beam is weak, the
    // hemisphere has to carry the scene or the building goes flat and grey; this is
    // the term that keeps an overcast day readable instead of merely dim.
    const ambientDay = THREE.MathUtils.clamp((elevation + 4) / 22, 0, 1);
    const skyFill = 1 - attenuation * 0.55;
    hemi.intensity = (0.22 + ambientDay * 0.72) * weather.ambientScale * skyFill;
    const hemiSky = new THREE.Color().setHSL(0.58, 0.28, 0.34 + ambientDay * 0.34);
    hemi.color.copy(hemiSky);
    hemi.groundColor.setRGB(
      0.22 + ambientDay * 0.18,
      0.19 + ambientDay * 0.15,
      0.15 + ambientDay * 0.12,
    );

    // ---- fog: weather thickens it, and it takes the sky's horizon colour ----
    const fogColor = new THREE.Color();
    const dayF = THREE.MathUtils.clamp((elevation + 8) / 26, 0, 1);
    fogColor.setRGB(
      0.30 + dayF * 0.44,
      0.30 + dayF * 0.44,
      0.31 + dayF * 0.40,
    );
    const twilight = THREE.MathUtils.clamp(1 - Math.abs(elevation) / 9, 0, 1);
    fogColor.lerp(new THREE.Color(0.72, 0.36, 0.20), twilight * 0.45);
    scene.fog.color.copy(fogColor);
    scene.fog.density = 0.0007 + weather.haze * 0.0034 + weather.coverage * 0.0009;

    // ---- exposure ----
    // A single exposure cannot serve noon and night, and it cannot serve clear sky
    // and overcast either: overcast is a big soft source, so the same exposure that
    // suits a hard sun reads as flat grey. Each weather gets its own bias.
    const nightLift = 1 - THREE.MathUtils.clamp((elevation + 6) / 18, 0, 1);
    const weatherBias = {
      clear: 0.0, fair: 0.02, overcast: 0.10, rain: 0.14, snow: 0.16, haze: 0.06,
    }[state.weatherKey] ?? 0;
    state.exposure = 0.80 + nightLift * 0.62 + weatherBias;
    renderer.toneMappingExposure = state.exposure;

    // ---- lanterns: on when the sun is low, brighter in bad weather ----
    const dusk = 1 - THREE.MathUtils.clamp((elevation - 1) / 9, 0, 1);
    lanternLevel = THREE.MathUtils.clamp(dusk * (0.75 + weather.coverage * 0.5), 0, 1);
    for (const light of practicals) light.intensity = lanternLevel * 30;
    materials.lanternGlow.emissiveIntensity = lanternLevel > 0.02 ? 1.4 + lanternLevel * 3.4 : 0;
    moteMaterial.emissiveIntensity = 0;

    // The interior fill rises as the sun sets: inside the hall, the only light
    // after dusk is what the lamps and the gold throw around.
    const interiorBoost = 1 + dusk * 1.6;
    for (let i = 0; i < interiorFill.length; i += 1) {
      interiorFill[i].intensity = (i === 0 ? 46 : 38) * interiorBoost;
    }

    // ---- weather surfaces ----
    weatherFx.setWeather(weather);
    materials.tile.roughness = 0.42 + weather.wetness * 0.12;
    materials.ridge.roughness = 0.32 + weather.wetness * 0.2;

    // ---- environment map: only when the sun has moved enough ----
    if (environment === null || Math.abs(elevation - envSunElevation) > 6) {
      envSunElevation = elevation;
      rebuildEnvironment();
    }
  }

  function rebuildEnvironment() {
    if (environment !== null) environment.dispose();
    // A tiny scene with the same gradient as the dome: cheap to render into PMREM,
    // and enough to give metal a horizon line to reflect.
    const gradientScene = new THREE.Scene();
    const material = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      uniforms: sky.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), material);
    gradientScene.add(dome);
    environment = pmrem.fromScene(gradientScene, 0.04);
    scene.environment = environment.texture;
    scene.environmentIntensity = 0.35 + state.weather.ambientScale * 0.18;
    dome.geometry.dispose();
    material.dispose();
  }

  applyEnvironment();

  // ---- ambient motion ----
  let time = 0;
  return {
    scene,
    materials,
    sky,
    states: WEATHER,
    get sun() { return state.sun; },
    get weather() { return state.weather; },
    get exposure() { return state.exposure; },

    /** @param {{dayOfYear?:number, minutes?:number, weatherKey?:string}} next */
    configure(next) {
      let touched = false;
      if (next.dayOfYear !== undefined && next.dayOfYear !== state.dayOfYear) {
        state.dayOfYear = next.dayOfYear;
        touched = true;
      }
      if (next.minutes !== undefined) {
        const wrapped = ((next.minutes % 1440) + 1440) % 1440;
        if (Math.abs(wrapped - state.minutes) > 0.01) {
          state.minutes = wrapped;
          touched = true;
        }
      }
      if (next.weatherKey !== undefined && WEATHER[next.weatherKey] !== undefined) {
        state.weatherKey = next.weatherKey;
        state.weather = WEATHER[next.weatherKey];
        touched = true;
      }
      if (touched) applyEnvironment();
      return touched;
    },

    /** Sun times for the current day, as minutes from local midnight. */
    getSunTimes() {
      return sunTimes(localDate(state.dayOfYear, 720), SITE);
    },

    /**
     * Advance the scene by one frame. There is no paused state: the sky's cloud
     * drift, the lantern breathing and the precipitation are all driven from here,
     * and the caller runs this every frame.
     */
    update(dt, camera) {
      time += dt;
      sky.update(dt);
      if (camera !== undefined) sky.follow(camera);
      for (let i = 0; i < practicals.length; i += 1) {
        practicals[i].intensity = lanternLevel * 30
          * (0.86 + Math.sin(time * 1.1 + i) * 0.14) * glowBase[i];
      }
      if (lanternLevel > 0.02) {
        materials.lanternGlow.emissiveIntensity = 1.4 + lanternLevel * 3.4
          + Math.sin(time * 1.6) * 0.3;
      }
      weatherFx.update(dt, camera);
    },

    pickables: [
      ...terraceMeshes, ...hallParts.meshes, ...roofMeshes,
      ...propMeshes, ...interiorMeshes,
    ],

    /** Walkable data for the exploration controller. */
    getWorldParts() {
      return [terrace, hallParts, interior, { surfaces: propSurfaces, walls: propWalls }];
    },

    dispose() {
      scene.traverse((object) => {
        if (object.geometry) object.geometry.dispose();
      });
      for (const material of Object.values(materials)) {
        for (const key of ['map', 'emissiveMap', 'normalMap']) material[key]?.dispose?.();
        material.dispose();
      }
      sky.dispose();
      weatherFx.dispose();
      environment?.dispose();
      pmrem.dispose();
      moteMaterial.dispose();
    },
  };
}

// The env-map dome reuses the sky shader sources imported from sky.js.
void HALL;
