// weather-fx.js — precipitation and ground response.
//
// Rain and snow are single draw calls each: one instanced/points geometry whose
// motion happens in the vertex shader, wrapped in a box that follows the camera.
// That keeps the cost flat no matter how far the camera pulls back, and means the
// CPU never touches a particle after construction.
import * as THREE from 'three';

const BOX = { x: 220, y: 90, z: 220 };

const RAIN_VERTEX = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform float uWind;
  uniform vec3 uOrigin;
  uniform float uHeight;
  uniform float uLength;
  varying float vFade;

  void main() {
    // Fall speed and phase from the per-drop seed; the box wraps so drops recycle.
    float speed = 34.0 + aSeed * 16.0;
    vec3 p = position;
    p.y = mod(p.y - uTime * speed, uHeight);
    p.x += sin(uTime * 0.7 + aSeed * 40.0) * 1.6 + uTime * uWind * 3.4;
    p.z += cos(uTime * 0.6 + aSeed * 30.0) * 1.6 + uTime * uWind * 1.1;
    p.x = mod(p.x - uOrigin.x + 110.0, 220.0) - 110.0 + uOrigin.x;
    p.z = mod(p.z - uOrigin.z + 110.0, 220.0) - 110.0 + uOrigin.z;
    p.y += uOrigin.y - uHeight * 0.35;

    // A rain drop is a thin streak, not a sprite: draw it as a short vertical
    // segment by pushing the point along the fall direction. Point size has to
    // stay tiny or each drop becomes a white square (see the fragment shader,
    // which discards everything outside a narrow band).
    vec3 dir = normalize(vec3(uWind * 0.25, -1.0, uWind * 0.08));
    p += dir * (aSeed - 0.5) * uLength;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    // Screen-space thickness. The sprite is a square, so the fragment shader keeps
    // only a narrow vertical band of it; the point size has to be several pixels for
    // that band to survive. 150/z gives ~6.8 px at 22 m and ~2.5 px at 60 m.
    gl_PointSize = clamp(150.0 / max(1.0, -mv.z), 2.5, 11.0);
    vFade = 0.5 + aSeed * 0.5;
    gl_Position = projectionMatrix * mv;
  }
`;

const RAIN_FRAGMENT = /* glsl */ `
  precision highp float;
  varying float vFade;
  uniform float uOpacity;
  void main() {
    // Keep only the vertical centre of the sprite: a thin streak, not a square.
    vec2 d = gl_PointCoord - 0.5;
    if (abs(d.x) > 0.16) discard;
    // Soft edges so the streak does not alias into a dotted line.
    float alpha = (1.0 - abs(d.x) / 0.16) * uOpacity * vFade;
    // Bright enough to read against a bright overcast sky.
    gl_FragColor = vec4(0.92, 0.95, 1.0, alpha * 0.85);
  }
`;

const SNOW_VERTEX = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform float uWind;
  uniform vec3 uOrigin;
  uniform float uHeight;
  varying float vFade;

  void main() {
    float speed = 2.2 + aSeed * 2.6;
    vec3 p = position;
    p.y = mod(p.y - uTime * speed, uHeight);
    p.x += sin(uTime * 0.55 + aSeed * 25.0) * 3.2 + uTime * uWind * 2.2;
    p.z += cos(uTime * 0.45 + aSeed * 18.0) * 3.2 + uTime * uWind * 0.8;
    p.x = mod(p.x - uOrigin.x + 110.0, 220.0) - 110.0 + uOrigin.x;
    p.z = mod(p.z - uOrigin.z + 110.0, 220.0) - 110.0 + uOrigin.z;
    p.y += uOrigin.y - uHeight * 0.35;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    // Distance-based point size keeps flakes from becoming blobs when close.
    gl_PointSize = clamp(220.0 / max(1.0, -mv.z), 1.0, 9.0) * (0.6 + aSeed * 0.9);
    vFade = 0.45 + aSeed * 0.55;
    gl_Position = projectionMatrix * mv;
  }
`;

const SNOW_FRAGMENT = /* glsl */ `
  precision highp float;
  varying float vFade;
  uniform float uOpacity;
  void main() {
    // Round flake with a soft edge, from the point's own coordinate.
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d);
    if (r > 0.5) discard;
    float alpha = smoothstep(0.5, 0.15, r) * uOpacity * vFade;
    gl_FragColor = vec4(0.96, 0.97, 1.0, alpha);
  }
`;

function makePoints(count, { vertex, fragment, uniforms, kind }) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * BOX.x;
    positions[i * 3 + 1] = Math.random() * BOX.y;
    positions[i * 3 + 2] = (Math.random() - 0.5) * BOX.z;
    seeds[i] = Math.random();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 400);

  const material = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms,
    transparent: true,
    depthWrite: false,
    // Additive blending turned every drop into a bright white square against the
    // sky; rain occludes, it does not glow. Normal blending with a narrow alpha
    // band reads as water.
    blending: THREE.NormalBlending,
    fog: false,
  });
  const points = new THREE.Points(geometry, material);
  points.name = kind;
  points.frustumCulled = false;
  points.visible = false;
  return points;
}

/**
 * Build the precipitation layers and the ground-wetness response.
 * @param {THREE.Scene} scene
 * @param {Record<string, THREE.Material>} materials
 */
export function createWeatherFx(scene, materials) {
  const rainUniforms = {
    uTime: { value: 0 },
    uWind: { value: 0 },
    uOrigin: { value: new THREE.Vector3() },
    uHeight: { value: BOX.y },
    uLength: { value: 1.5 },
    uOpacity: { value: 0 },
  };
  const snowUniforms = {
    uTime: { value: 0 },
    uWind: { value: 0 },
    uOrigin: { value: new THREE.Vector3() },
    uHeight: { value: BOX.y },
    uOpacity: { value: 0 },
  };

  const rain = makePoints(16000, {
    vertex: RAIN_VERTEX, fragment: RAIN_FRAGMENT, uniforms: rainUniforms, kind: 'rain',
  });
  const snow = makePoints(5000, {
    vertex: SNOW_VERTEX, fragment: SNOW_FRAGMENT, uniforms: snowUniforms, kind: 'snow',
  });
  scene.add(rain, snow);

  // 积雪: a ground blanket that fades in with the snow dial. Without it a snow scene
  // is only falling flakes over unchanged paving, which never reads as snow.
  const snowGroundMaterial = new THREE.MeshStandardMaterial({
    color: 0xeef2f6, roughness: 0.92, metalness: 0, transparent: true, opacity: 0,
    depthWrite: false,
  });
  const snowGround = new THREE.Mesh(new THREE.CircleGeometry(200, 64), snowGroundMaterial);
  snowGround.rotation.x = -Math.PI / 2;
  snowGround.position.y = 0.05;
  snowGround.receiveShadow = true;
  snowGround.name = 'snowGround';
  snowGround.visible = false;
  scene.add(snowGround);

  // Materials whose look responds to weather. Kept by name so the wetness dial
  // reaches every stone surface without touching the roofs (glazed tile does not
  // darken the way marble does, and the gold never goes matte).
  const wetTargets = ['marble', 'marbleDark', 'paving', 'stone', 'relief', 'goldenBrick', 'brick', 'tile', 'ridge'];
  const baseRoughness = new Map();
  const baseColor = new Map();
  for (const key of wetTargets) {
    const material = materials[key];
    if (material === undefined) continue;
    baseRoughness.set(key, material.roughness);
    baseColor.set(key, material.color.clone());
  }

  let wetness = 0;
  let snowCover = 0;

  return {
    rain,
    snow,
    snowGround,
    /**
     * @param {{wetness:number, snow:number, wind:number}} weather
     */
    setWeather(weather) {
      wetness = weather.wetness;
      snowCover = weather.snow;
      // Snow scenes must not also rain: the two dials are independent, and a snowy
      // preset has wetness 0.25 for the damp look. Gate rain on the snow dial too.
      rain.visible = weather.wetness > 0.5 && weather.snow < 0.05;
      snow.visible = weather.snow > 0.05;
      rainUniforms.uOpacity.value = Math.min(0.9, weather.wetness * 0.9);
      rainUniforms.uWind.value = weather.wind;
      rainUniforms.uLength.value = 0.8 + weather.wind * 0.6;
      snowUniforms.uOpacity.value = Math.min(0.95, weather.snow * 1.0);
      snowUniforms.uWind.value = weather.wind;

      snowGround.visible = snowCover > 0.02;
      snowGroundMaterial.opacity = snowCover * 0.92;

      // Wet stone: darker, smoother. Wet gold keeps its colour but loses its edge.
      for (const [key, roughness] of baseRoughness) {
        const material = materials[key];
        if (material === undefined) continue;
        material.roughness = roughness * (1 - wetness * 0.55) * (1 - snowCover * 0.15);
        const base = baseColor.get(key);
        if (base !== undefined) {
          // Snow settles on horizontal surfaces — roofs and paving — far more than
          // on vertical ones, so the tint strength differs by material.
          const horizontal = key === 'tile' || key === 'ridge' || key === 'paving' ? 1 : 0.35;
          const target = snowCover * 0.55 * horizontal;
          material.color.copy(base).lerp(new THREE.Color(0.86, 0.88, 0.92), target);
        }
      }
    },
    /**
     * Advance the precipitation uniforms. Called every frame even when nothing is
     * falling: the camera position still has to be tracked so that a weather change
     * does not make the first drops appear in the wrong box.
     */
    update(dt, camera) {
      const origin = camera.position;
      rainUniforms.uTime.value += dt;
      snowUniforms.uTime.value += dt;
      rainUniforms.uOrigin.value.copy(origin);
      snowUniforms.uOrigin.value.copy(origin);
    },
    dispose() {
      for (const points of [rain, snow]) {
        points.geometry.dispose();
        points.material.dispose();
      }
      snowGround.geometry.dispose();
      snowGroundMaterial.dispose();
    },
  };
}
