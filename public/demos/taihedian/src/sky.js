// sky.js — a shader sky dome plus a weather system. The dome is driven by the
// *computed* sun direction, so the gradient, the sun disc, the horizon glow and
// the colour of the light on the building all agree with the clock.
import * as THREE from 'three';

/**
 * Weather presets. Each is a set of physical-ish dials, not a look-up table of
 * final colours: the sky shader turns them into an image.
 *
 * - coverage: cloud fraction 0–1
 * - density: how opaque those clouds are 0–1
 * - haze: atmospheric scattering, lifts the horizon and desaturates distance
 * - wetness: darkens and glosses every surface, and enables rain
 * - snow: enables the snow particle layer and brightens ground bounce
 * - wind: cloud drift speed and particle drift
 */
export const WEATHER = {
  clear: {
    label: '晴',
    icon: '☀',
    coverage: 0.08, density: 0.35, haze: 0.12,
    wetness: 0, snow: 0, wind: 0.35,
    sunScale: 1.0, ambientScale: 1.0,
  },
  fair: {
    label: '少云',
    icon: '🌤',
    coverage: 0.34, density: 0.55, haze: 0.2,
    wetness: 0, snow: 0, wind: 0.6,
    sunScale: 0.92, ambientScale: 1.05,
  },
  overcast: {
    label: '阴',
    icon: '☁',
    coverage: 0.82, density: 0.85, haze: 0.42,
    wetness: 0.06, snow: 0, wind: 0.8,
    sunScale: 0.62, ambientScale: 1.5,
  },
  rain: {
    label: '雨',
    icon: '🌧',
    coverage: 0.95, density: 0.95, haze: 0.62,
    wetness: 1, snow: 0, wind: 1.1,
    sunScale: 0.4, ambientScale: 1.65,
  },
  snow: {
    label: '雪',
    icon: '❄',
    coverage: 0.88, density: 0.8, haze: 0.5,
    wetness: 0.25, snow: 1, wind: 0.5,
    sunScale: 0.58, ambientScale: 1.85,
  },
  haze: {
    label: '霾',
    icon: '≈',
    coverage: 0.25, density: 0.4, haze: 1.0,
    wetness: 0, snow: 0, wind: 0.2,
    sunScale: 0.7, ambientScale: 1.2,
  },
};

const VERTEX = /* glsl */ `
  varying vec3 vWorldDirection;
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldDirection = normalize(worldPosition.xyz - cameraPosition);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position.z = gl_Position.w; // force the dome onto the far plane
  }
`;
export const SKY_VERTEX = VERTEX;

const FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec3 vWorldDirection;

  uniform vec3 sunDirection;
  uniform float sunElevation;   // radians, negative below the horizon
  uniform float cloudCoverage;
  uniform float cloudDensity;
  uniform float haze;
  uniform float time;
  uniform float wind;
  uniform vec3 groundColor;

  // Cheap value noise + fbm. Enough for cloud structure at a dome scale.
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < 5; i++) {
      value += amplitude * noise(p);
      p *= 2.03;
      amplitude *= 0.5;
    }
    return value;
  }

  void main() {
    vec3 dir = normalize(vWorldDirection);
    float h = clamp(dir.y, -1.0, 1.0);
    float elevation = asin(clamp(h, -1.0, 1.0));

    // ---- base sky: zenith → horizon, keyed on the real sun elevation ----
    // Day: deep blue zenith. Twilight: the gradient collapses into a warm band.
    float dayFactor = smoothstep(-0.10, 0.22, sunElevation);       // 0 night, 1 day
    float twilight = smoothstep(-0.22, 0.02, sunElevation)
                   * (1.0 - smoothstep(0.02, 0.30, sunElevation));

    vec3 zenithDay = vec3(0.16, 0.34, 0.66);
    vec3 zenithNight = vec3(0.012, 0.020, 0.045);
    vec3 horizonDay = vec3(0.66, 0.76, 0.86);
    vec3 horizonNight = vec3(0.05, 0.07, 0.12);
    vec3 twilightWarm = vec3(0.95, 0.48, 0.24);

    vec3 zenith = mix(zenithNight, zenithDay, dayFactor);
    vec3 horizon = mix(horizonNight, horizonDay, dayFactor);
    // The warm band sits toward the sun's azimuth.
    float sunAzimuthAlign = dot(normalize(vec3(dir.x, 0.0, dir.z) + 1e-5),
                                normalize(vec3(sunDirection.x, 0.0, sunDirection.z) + 1e-5));
    float glow = pow(clamp(sunAzimuthAlign * 0.5 + 0.5, 0.0, 1.0), 3.0);
    horizon = mix(horizon, twilightWarm, twilight * glow * 0.95);

    float gradient = smoothstep(-0.05, 0.62, h);
    vec3 color = mix(horizon, zenith, pow(gradient, 0.72));

    // ---- sun disc and its aureole ----
    float sunAngle = acos(clamp(dot(dir, sunDirection), -1.0, 1.0));
    float disc = smoothstep(0.0135, 0.0105, sunAngle);
    float aureole = pow(clamp(1.0 - sunAngle / 0.55, 0.0, 1.0), 3.2);
    float aboveHorizon = smoothstep(-0.035, 0.02, h);
    vec3 sunTint = mix(vec3(1.0, 0.52, 0.26), vec3(1.0, 0.96, 0.86),
                       smoothstep(0.0, 0.35, sunElevation));
    color += sunTint * aureole * 0.55 * aboveHorizon * (1.0 - cloudCoverage * 0.75);
    color += sunTint * disc * 9.0 * aboveHorizon * (1.0 - cloudDensity);

    // ---- clouds ----
    // Project the view direction onto a plane above the viewer so clouds converge
    // toward the horizon instead of sliding with the camera. The 1/h projection is
    // what makes a low cloud deck look like a deck; clamping it too high flattens
    // everything into a band at the zenith.
    float planeH = max(0.035, dir.y);
    vec2 cloudUv = (dir.xz / planeH) * 0.55 + vec2(time * wind * 0.006, time * wind * 0.0021);
    float n = fbm(cloudUv * 0.85);
    float n2 = fbm(cloudUv * 2.2 + 17.0);
    float cloudField = n * 0.7 + n2 * 0.3;
    // A gentle horizon-to-zenith gradient in the threshold: real overcast is not
    // uniform, it thins toward the horizon where the air mass is longer.
    float threshold = mix(0.80, 0.14, cloudCoverage) + smoothstep(0.0, 0.5, h) * 0.04;
    float cloud = smoothstep(threshold, threshold + 0.20, cloudField) * cloudDensity;
    cloud *= smoothstep(-0.02, 0.10, h); // clouds reach almost to the horizon

    // Cloud lit by the sun: bright crowns toward the sun, grey bases away from it.
    float lit = pow(clamp(dot(normalize(vec3(dir.x, 0.25, dir.z)), sunDirection) * 0.5 + 0.5, 0.0, 1.0), 1.6);
    vec3 cloudDark = mix(vec3(0.20, 0.22, 0.26), vec3(0.55, 0.57, 0.60), dayFactor);
    vec3 cloudLight = mix(vec3(0.30, 0.26, 0.30), vec3(1.02, 0.99, 0.94), dayFactor);
    cloudLight = mix(cloudLight, twilightWarm * 1.15, twilight * 0.8);
    vec3 cloudColor = mix(cloudDark, cloudLight, lit);
    color = mix(color, cloudColor, clamp(cloud, 0.0, 1.0) * 0.96);

    // ---- haze: lift the horizon, wash out the zenith ----
    vec3 hazeColor = mix(vec3(0.52, 0.52, 0.50), vec3(0.80, 0.78, 0.74), dayFactor);
    hazeColor = mix(hazeColor, twilightWarm, twilight * 0.5);
    float hazeAmount = haze * (1.0 - smoothstep(0.0, 0.55, h)) * 0.85;
    color = mix(color, hazeColor, clamp(hazeAmount, 0.0, 0.9));

    // ---- below the horizon ----
    // The ground plane only extends ~180 m, so the lower half of the dome is what
    // the eye sees beyond it. Leaving it near-black produced a hard black band under
    // the horizon; instead it fades from the horizon colour into a dim ground tone,
    // which is also what makes distant fog read as atmosphere rather than a wall.
    float below = smoothstep(0.0, -0.28, h);
    vec3 groundHaze = mix(horizon * 0.78, hazeColor * 0.6, haze);
    groundHaze = mix(groundHaze, twilightWarm * 0.42, twilight * 0.55);
    groundHaze = mix(groundHaze, groundColor, below * 0.75);
    color = mix(color, groundHaze, below);

    // Dither to stop the gradient banding on 8-bit output.
    float dither = (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(color + dither, 1.0);
  }
`;
export const SKY_FRAGMENT = FRAGMENT;

/**
 * A sky dome that follows the camera. Rendered first, writes no depth, so it is
 * cheap and cannot occlude anything.
 */
export function createSky() {
  const geometry = new THREE.SphereGeometry(900, 48, 32);
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    uniforms: {
      sunDirection: { value: new THREE.Vector3(0, 1, 0) },
      sunElevation: { value: 0.6 },
      cloudCoverage: { value: 0.1 },
      cloudDensity: { value: 0.4 },
      haze: { value: 0.12 },
      time: { value: 0 },
      wind: { value: 0.4 },
      groundColor: { value: new THREE.Color(0.12, 0.11, 0.10) },
    },
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'sky';
  mesh.renderOrder = -1000;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  return {
    mesh,
    uniforms: material.uniforms,
    /** Keep the dome centred on the camera so it always fills the view. */
    follow(camera) {
      mesh.position.copy(camera.position);
      mesh.updateMatrix();
    },
    update(dt) {
      material.uniforms.time.value += dt;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
