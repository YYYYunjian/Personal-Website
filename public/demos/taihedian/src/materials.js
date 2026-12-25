// materials.js — every surface in the palace is drawn procedurally onto a canvas at
// load time: no external textures, no image downloads, and the pattern scale is a
// real dimension in metres so the marble veins match the stone joints.
import * as THREE from 'three';

const srgb = (hex) => new THREE.Color(hex);

function canvasTexture(width, height, draw, { repeat = [1, 1], anisotropy = 8 } = {}) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const ctx = canvas.getContext('2d');
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(...repeat);
  texture.anisotropy = anisotropy;
  return texture;
}

/** Faint fractal mottling used by stone, plaster and weathered timber. */
function mottle(ctx, w, h, { base, spots, count, alpha, seed = 1 }) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  let s = seed;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  for (let i = 0; i < count; i += 1) {
    const r = 2 + rnd() * (w * 0.06);
    const x = rnd() * w;
    const y = rnd() * h;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, spots);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha * (0.35 + rnd() * 0.65);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** 汉白玉: warm white marble with grey veining and a subtle sparkle. */
function marbleTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    mottle(ctx, w, h, { base: '#e9e5da', spots: 'rgba(176,176,170,0.5)', count: 90, alpha: 0.35, seed: 7 });
    ctx.lineCap = 'round';
    let s = 99;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
    for (let i = 0; i < 26; i += 1) {
      ctx.strokeStyle = `rgba(${140 + rnd() * 40},${138 + rnd() * 40},${132 + rnd() * 40},${0.06 + rnd() * 0.1})`;
      ctx.lineWidth = 0.6 + rnd() * 2.4;
      ctx.beginPath();
      let x = rnd() * w;
      let y = rnd() * h;
      ctx.moveTo(x, y);
      for (let k = 0; k < 6; k += 1) {
        x += (rnd() - 0.5) * 150;
        y += (rnd() - 0.5) * 150;
        ctx.quadraticCurveTo(x + (rnd() - 0.5) * 60, y + (rnd() - 0.5) * 60, x, y);
      }
      ctx.stroke();
    }
  }, { repeat: [2, 2] });
}

/** 城砖 / 台基: grey brick coursing, 1 texture unit = 2.4 m. */
function brickTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    mottle(ctx, w, h, { base: '#9a938a', spots: 'rgba(120,114,106,0.55)', count: 70, alpha: 0.3, seed: 21 });
    const rows = 8;
    const cols = 4;
    const bh = h / rows;
    const bw = w / cols;
    ctx.strokeStyle = 'rgba(72,68,63,0.55)';
    ctx.lineWidth = 2;
    for (let r = 0; r < rows; r += 1) {
      const offset = (r % 2) * (bw / 2);
      for (let c = -1; c <= cols; c += 1) {
        const x = c * bw + offset;
        ctx.strokeRect(x, r * bh, bw, bh);
        // per-brick tonal drift
        ctx.fillStyle = `rgba(${150 + ((r * 7 + c * 13) % 26)},${144 + ((r * 5 + c * 11) % 24)},${136 + ((r * 3 + c * 7) % 22)},0.16)`;
        ctx.fillRect(x + 1, r * bh + 1, bw - 2, bh - 2);
      }
    }
  }, { repeat: [1, 1] });
}

/** 金砖: the dark polished floor of the terrace — large slabs, faint reflection. */
function goldenBrickTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    mottle(ctx, w, h, { base: '#3b3630', spots: 'rgba(96,88,78,0.4)', count: 60, alpha: 0.35, seed: 5 });
    const n = 4;
    const size = w / n;
    ctx.strokeStyle = 'rgba(20,18,16,0.85)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= n; i += 1) {
      ctx.beginPath(); ctx.moveTo(i * size, 0); ctx.lineTo(i * size, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * size); ctx.lineTo(w, i * size); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(120,108,92,0.10)';
    ctx.lineWidth = 6;
    for (let i = 0; i < n; i += 1) {
      ctx.strokeRect(i * size + 3, (i % n) * size + 3, size - 6, size - 6);
    }
  }, { repeat: [1, 1] });
}

/** 琉璃瓦: glazed barrel tile. One texture unit spans one 瓦垄 (0.62 m) across and
 *  four tile courses (2.4 m) up the slope, so the corrugation in the mesh and the
 *  painted joints stay in the same rhythm instead of fighting each other. */
function glazedTileTexture() {
  return canvasTexture(128, 512, (ctx, w, h) => {
    // A single 筒瓦: dark valley, bright crown, dark valley again.
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0.0, '#6b4f1c');
    g.addColorStop(0.18, '#a8822f');
    g.addColorStop(0.42, '#e8c76b');
    g.addColorStop(0.5, '#f6dc8c');
    g.addColorStop(0.58, '#e8c76b');
    g.addColorStop(0.82, '#a8822f');
    g.addColorStop(1.0, '#6b4f1c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Tile courses: a shadow line and a lit lip at each joint.
    for (let i = 0; i < 4; i += 1) {
      const y = (i / 4) * h;
      ctx.fillStyle = 'rgba(46,32,10,0.55)';
      ctx.fillRect(0, y, w, 7);
      ctx.fillStyle = 'rgba(255,236,180,0.35)';
      ctx.fillRect(0, y + 7, w, 4);
    }
  }, { repeat: [1, 1] });
}

/** 彩画: 旋子彩画 banding on the architrave — blue/green ground with gold rounds. */
function caihuaTexture() {
  return canvasTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#1f4a52';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2f6d6a';
    ctx.fillRect(0, 0, w, h * 0.16);
    ctx.fillRect(0, h * 0.84, w, h * 0.16);
    // 箍头 gold bands
    ctx.fillStyle = '#c9a25c';
    ctx.fillRect(0, 0, w, 3);
    ctx.fillRect(0, h - 3, w, 3);
    // 旋子 rosettes
    for (let i = 0; i < 8; i += 1) {
      const cx = (i + 0.5) * (w / 8);
      const cy = h * 0.5;
      const r = h * 0.26;
      ctx.fillStyle = '#123c46';
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d8b978';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#e3c684';
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.22, 0, Math.PI * 2); ctx.fill();
      // petals
      for (let k = 0; k < 6; k += 1) {
        const a = (k / 6) * Math.PI * 2;
        ctx.fillStyle = 'rgba(200,170,110,0.55)';
        ctx.beginPath();
        ctx.ellipse(cx + Math.cos(a) * r * 0.76, cy + Math.sin(a) * r * 0.76, r * 0.16, r * 0.1, a, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // panel outlines between rosettes
    ctx.strokeStyle = 'rgba(201,162,92,0.45)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 8; i += 1) {
      ctx.beginPath();
      ctx.moveTo((i + 0.5) * (w / 8), h * 0.2);
      ctx.lineTo((i + 0.5) * (w / 8), h * 0.8);
      ctx.stroke();
    }
  }, { repeat: [3, 1] });
}

/** 匾额: black lacquer board with gold characters, drawn as a texture on one face. */
function plaqueTexture() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 192 });
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 192);
  g.addColorStop(0, '#1b1512');
  g.addColorStop(0.5, '#0e0a08');
  g.addColorStop(1, '#1b1512');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#c9a25c';
  ctx.lineWidth = 7;
  ctx.strokeRect(9, 9, 494, 174);
  ctx.fillStyle = '#e8c98a';
  ctx.font = '700 96px "Songti SC","STSong","Noto Serif SC","SimSun",serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('太和殿', 256, 104);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** 汉白玉栏杆 / 云纹: carved relief band used on the terrace walls.
 * The relief is used in two very different places: a thin band around each tier's
 * waist, and the full width of the 御路 ramp. One shared texture scale cannot serve
 * both — at the ramp's size the 云纹 circles scaled up to fill the screen. The
 * repeat is therefore kept at 1 and the pattern is authored at the density of the
 * waist band; the ramp gets its own material below. */
function reliefTexture() {
  return canvasTexture(256, 128, (ctx, w, h) => {
    mottle(ctx, w, h, { base: '#ded9cd', spots: 'rgba(186,182,172,0.4)', count: 30, alpha: 0.3, seed: 3 });
    ctx.strokeStyle = 'rgba(150,146,136,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i += 1) {
      const cx = (i + 0.5) * (w / 4);
      ctx.beginPath();
      ctx.arc(cx, h * 0.5, w * 0.07, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, h * 0.5, w * 0.11, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  }, { repeat: [1, 1] });
}

/** 御路 云龙浮雕: a fine, dense pattern for the ramp, authored at ramp scale.
 * A 7.2 m wide ramp needs a much smaller motif than a 0.6 m tall waist band. */
function rampReliefTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    mottle(ctx, w, h, { base: '#e2ddd1', spots: 'rgba(190,186,176,0.35)', count: 40, alpha: 0.28, seed: 11 });
    // 云纹 rows, each a pair of arcs, at roughly 0.55 m spacing on the real ramp.
    const cols = 8;
    const rows = 10;
    ctx.strokeStyle = 'rgba(148,144,134,0.55)';
    ctx.lineWidth = 1.6;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const cx = ((c + (r % 2) * 0.5) / cols) * w;
        const cy = ((r + 0.5) / rows) * h;
        const rad = Math.min(w / cols, h / rows) * 0.34;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, Math.PI * 0.15, Math.PI * 0.85);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy + rad * 0.5, rad * 0.55, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
    }
    // 龙鳞: a sparse scatter of small arcs so the ramp is not a repeating wallpaper.
    ctx.strokeStyle = 'rgba(140,136,126,0.35)';
    for (let i = 0; i < 60; i += 1) {
      const x = ((i * 97) % w);
      const y = ((i * 61) % h);
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI);
      ctx.stroke();
    }
  }, { repeat: [1, 1] });
}

/**
 * Build the material table. Keys are what kit.js passes to Builder.box/raw.
 * @param {THREE.WebGLRenderer} renderer
 */
export function createMaterials(renderer) {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const marble = marbleTexture();
  const brick = brickTexture();
  const goldenBrick = goldenBrickTexture();
  const glazed = glazedTileTexture();
  const caihua = caihuaTexture();
  const relief = reliefTexture();
  const rampRelief = rampReliefTexture();
  const plaqueMap = plaqueTexture();
  marble.anisotropy = anisotropy;
  brick.anisotropy = anisotropy;
  goldenBrick.anisotropy = anisotropy;

  const std = (params) => new THREE.MeshStandardMaterial(params);

  const M = {
    // 台基 / 墙体. Marble is bright by nature; pulling it down slightly keeps the
    // terrace from out-shining the hall it is supposed to support.
    marble: std({ map: marble, color: 0xd9d4c8, roughness: 0.66, metalness: 0.02 }),
    marbleDark: std({ map: marble, color: 0xa9a396, roughness: 0.76 }),
    relief: std({ map: relief, roughness: 0.7 }),
    // The 御路 ramp: its own dense motif at ramp scale, so the carving does not
    // balloon into screen-filling rings when the camera stands on the stair.
    rampRelief: std({ map: rampRelief, roughness: 0.68 }),
    brick: std({ map: brick, roughness: 0.92 }),
    goldenBrick: std({ map: goldenBrick, color: 0xcfc7b8, roughness: 0.36, metalness: 0.08 }),
    // 木构
    column: std({ color: 0x8f2f22, roughness: 0.55, metalness: 0.03 }),
    beam: std({ map: caihua, roughness: 0.6 }),
    beamPlain: std({ color: 0x2a5a5c, roughness: 0.62 }),
    wood: std({ color: 0x6f2a1e, roughness: 0.66 }),
    door: std({ color: 0x7d2a1d, roughness: 0.5, metalness: 0.05 }),
    lattice: std({ color: 0x9a3a26, roughness: 0.55 }),
    // 内衬: the paper/silk backing behind a 隔扇 grille — warm, matte, unlit-looking.
    shoji: std({ color: 0xd9cdb4, roughness: 0.95, metalness: 0 }),
    gold: std({ color: 0xc9a25c, roughness: 0.28, metalness: 0.85 }),
    goldDim: std({ color: 0x9d7d43, roughness: 0.42, metalness: 0.7 }),
    // 瓦作. The first build used metalness 0.18 / roughness 0.3 and the sun blew the
    // whole slope to a flat white-gold; glazed tile is a dielectric with a broad,
    // slightly satin highlight, so it wants low metalness and a rougher sheen.
    tile: std({ map: glazed, color: 0xffffff, roughness: 0.44, metalness: 0.04 }),
    tileUnder: std({ color: 0x6b4620, roughness: 0.85 }),
    ridge: std({ color: 0xd8ae4e, roughness: 0.34, metalness: 0.18 }),
    // 彩画与匾
    plaque: std({ map: plaqueMap, roughness: 0.45, metalness: 0.1 }),
    // 地面与环境
    paving: std({ map: brick, color: 0xb0a99e, roughness: 0.94 }),
    earth: std({ color: 0x6d6152, roughness: 1 }),
    grass: std({ color: 0x4e5a3a, roughness: 1 }),
    trunk: std({ color: 0x4a3a2c, roughness: 0.95 }),
    foliage: std({ color: 0x3f5233, roughness: 0.92 }),
    foliageLight: std({ color: 0x556b3c, roughness: 0.92 }),
    water: std({ color: 0x1d2f33, roughness: 0.12, metalness: 0.35 }),
    bronze: std({ color: 0x4a4335, roughness: 0.5, metalness: 0.7 }),
    stone: std({ color: 0x8d887e, roughness: 0.88 }),
    lanternGlow: std({ color: 0xff9a4a, emissive: 0xff7a2a, emissiveIntensity: 2.4, roughness: 0.6 }),
    // 幡旗: dyed cloth, matte and double-sided so a banner is not a one-way plane.
    banner: std({ color: 0x9c2f22, roughness: 0.9, side: THREE.DoubleSide }),
    flame: std({ color: 0xffd9a0, emissive: 0xffb45a, emissiveIntensity: 1.4, roughness: 0.8 }),
    shadowCatch: std({ color: 0x000000, roughness: 1, transparent: true, opacity: 0.3 }),
  };
  M.shadowCatch.userData.noCast = true;
  return M;
}
