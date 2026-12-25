// lib/materials.js — 全部表面都是程序生成的。
// 一张“贴图”拆成三道：颜色 / 粗糙度 / 法线；三者来自同一个高度场，
// 所以表面的明暗起伏、颗粒与高光变化是同一件东西的三个侧面。

import * as THREE from 'three';

/* ---------------- 噪声 ---------------- */
function hash2(x, y, seed = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function vnoise(x, y, seed = 0) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbm(x, y, octaves = 4, seed = 0) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum += amp * vnoise(x * freq, y * freq, seed + i * 31);
    norm += amp;
    freq *= 2.03;
    amp *= 0.5;
  }
  return sum / norm;
}

/* ---------------- 画布 ---------------- */
function makeCanvas(w, h = w) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function toTexture(canvas, { srgb = true, repeat = [1, 1], aniso = 8 } = {}) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat[0], repeat[1]);
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = aniso;
  texture.needsUpdate = true;
  return texture;
}

/** 由同一个高度场生成 color / roughness / normal 三张图。 */
function surface(size, spec) {
  const colorCanvas = makeCanvas(size);
  const roughCanvas = makeCanvas(size);
  const normalCanvas = makeCanvas(size);
  const colorCtx = colorCanvas.getContext('2d');
  const roughCtx = roughCanvas.getContext('2d');
  const normalCtx = normalCanvas.getContext('2d');
  const colorImage = colorCtx.createImageData(size, size);
  const roughImage = roughCtx.createImageData(size, size);
  const normalImage = normalCtx.createImageData(size, size);

  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const v = y / size;
      const i = (y * size + x) * 4;
      const h = spec.height(u, v);
      heights[y * size + x] = h;
      const c = spec.color(u, v, h);
      colorImage.data[i] = c[0];
      colorImage.data[i + 1] = c[1];
      colorImage.data[i + 2] = c[2];
      colorImage.data[i + 3] = 255;
      const r = spec.roughness(u, v, h);
      const rr = Math.round(r * 255);
      roughImage.data[i] = rr;
      roughImage.data[i + 1] = rr;
      roughImage.data[i + 2] = rr;
      roughImage.data[i + 3] = 255;
    }
  }

  const strength = spec.normalStrength ?? 1.6;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const xl = heights[y * size + ((x - 1 + size) % size)];
      const xr = heights[y * size + ((x + 1) % size)];
      const yd = heights[((y - 1 + size) % size) * size + x];
      const yu = heights[((y + 1) % size) * size + x];
      const dx = (xr - xl) * strength * size * 0.02;
      const dy = (yu - yd) * strength * size * 0.02;
      let nx = -dx;
      let ny = -dy;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      const i = (y * size + x) * 4;
      normalImage.data[i] = Math.round((nx * 0.5 + 0.5) * 255);
      normalImage.data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalImage.data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalImage.data[i + 3] = 255;
    }
  }

  colorCtx.putImageData(colorImage, 0, 0);
  roughCtx.putImageData(roughImage, 0, 0);
  normalCtx.putImageData(normalImage, 0, 0);
  return { colorCanvas, roughCanvas, normalCanvas };
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const mix = (a, b, t) => a + (b - a) * t;

/* ---------------- 各类表面 ---------------- */

// 汉白玉 / 青石：云状脉络 + 细麻点
function stoneSurface(size = 512) {
  return surface(size, {
    height: (u, v) => {
      const n = fbm(u * 6, v * 6, 4, 3);
      const veins = 1 - Math.abs(fbm(u * 3.2 + n * 0.6, v * 3.2, 3, 9) - 0.5) * 5.5;
      return n * 0.55 + clamp01(veins) * 0.25 + fbm(u * 40, v * 40, 2, 17) * 0.2;
    },
    color: (u, v, h) => {
      const base = mix(170, 208, h);
      const vein = Math.pow(clamp01(1 - Math.abs(h - 0.6) * 4), 8) * 26;
      const grain = (hash2((u * size) | 0, (v * size) | 0, 5) - 0.5) * 12;
      return [
        clamp01((base - vein * 0.6 + grain + 12) / 255) * 255,
        clamp01((base - vein * 0.8 + grain + 8) / 255) * 255,
        clamp01((base - vein * 1.0 + grain) / 255) * 255,
      ];
    },
    roughness: (u, v, h) => 0.62 + (1 - h) * 0.26,
    normalStrength: 1.1,
  });
}

// 木纹：顺纹 + 节疤
function woodSurface(size = 512) {
  return surface(size, {
    height: (u, v) => {
      const warp = fbm(u * 2.6, v * 1.2, 3, 11) * 1.7;
      const grain = Math.sin((v * 26 + warp * 4.2) * 3.14159) * 0.5 + 0.5;
      const pores = fbm(u * 90, v * 18, 2, 23);
      return grain * 0.6 + pores * 0.25 + fbm(u * 5, v * 5, 3, 7) * 0.15;
    },
    color: (u, v, h) => {
      const t = h;
      return [
        mix(44, 86, t),
        mix(27, 52, t),
        mix(21, 38, t),
      ];
    },
    roughness: (u, v, h) => 0.55 + (1 - h) * 0.3,
    normalStrength: 1.5,
  });
}

// 朱漆：石朱，带磕碰与细微开片
function lacquerSurface(size = 512) {
  return surface(size, {
    height: (u, v) => {
      const crack = 1 - Math.abs(fbm(u * 22, v * 22, 3, 41) - 0.5) * 12;
      return fbm(u * 4, v * 4, 3, 3) * 0.7 + clamp01(crack) * 0.3;
    },
    color: (u, v, h) => {
      const wear = Math.pow(clamp01(1 - h * 1.4), 2) * 0.5;
      return [
        mix(108, 128, h) * (1 - wear * 0.25),
        mix(30, 44, h) * (1 - wear * 0.1),
        mix(24, 34, h),
      ];
    },
    roughness: (u, v, h) => 0.30 + (1 - h) * 0.32,
    normalStrength: 0.9,
  });
}

// 樱粉琉璃瓦：乳浊釉，轻微流釉
function tileSurface(size = 512) {
  return surface(size, {
    height: (u, v) => {
      const drip = fbm(u * 3, v * 9, 3, 61);
      return fbm(u * 5, v * 5, 3, 13) * 0.6 + drip * 0.4;
    },
    color: (u, v, h) => {
      const t = h;
      return [
        mix(108, 148, t),
        mix(84, 112, t),
        mix(88, 118, t),
      ];
    },
    roughness: (u, v, h) => 0.24 + (1 - h) * 0.30,
    normalStrength: 0.7,
  });
}

// 青苔石阶：石面 + 缝里的苔
function groundSurface(size = 512) {
  return surface(size, {
    height: (u, v) => {
      const slab = fbm(u * 3, v * 3, 3, 91);
      return slab * 0.7 + fbm(u * 34, v * 34, 2, 5) * 0.3;
    },
    color: (u, v, h) => {
      const moss = Math.pow(clamp01(fbm(u * 7, v * 7, 3, 55) - 0.42) * 2.2, 2);
      const base = mix(96, 132, h);
      return [
        mix(base, 78, moss),
        mix(base * 1.02, 96, moss),
        mix(base * 0.94, 62, moss),
      ];
    },
    roughness: (u, v, h) => 0.56 + (1 - h) * 0.3,
    normalStrength: 1.3,
  });
}

// 树皮：横向皮孔
function barkSurface(size = 256) {
  return surface(size, {
    height: (u, v) => {
      const lenticel = Math.pow(clamp01(Math.sin(v * 60 + fbm(u * 8, v * 8, 2, 3) * 6) * 0.5 + 0.5), 3);
      return fbm(u * 6, v * 10, 3, 77) * 0.7 + lenticel * 0.3;
    },
    color: (u, v, h) => [mix(46, 78, h), mix(36, 62, h), mix(33, 56, h)],
    roughness: () => 0.85,
    normalStrength: 2.2,
  });
}

/* ---------------- 图案类 ---------------- */

// 匾额：黑漆地、金框、髹金楷书
function plaqueCanvas(text, { width = 1024, height = 384, vertical = false } = {}) {
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#1b1410');
  grad.addColorStop(0.5, '#120d0a');
  grad.addColorStop(1, '#1a120d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // 木纹
  ctx.save();
  ctx.globalAlpha = 0.10;
  for (let i = 0; i < 90; i += 1) {
    ctx.strokeStyle = i % 2 ? '#6b4a35' : '#000';
    ctx.lineWidth = 1 + Math.random() * 2;
    ctx.beginPath();
    const y = Math.random() * height;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(width * 0.33, y + (Math.random() - 0.5) * 26, width * 0.66, y + (Math.random() - 0.5) * 26, width, y);
    ctx.stroke();
  }
  ctx.restore();

  // 金框（双线 + 回纹）
  const pad = Math.round(width * 0.028);
  ctx.strokeStyle = '#c8a24a';
  ctx.lineWidth = Math.max(3, width * 0.008);
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);
  ctx.lineWidth = Math.max(1.5, width * 0.003);
  ctx.strokeRect(pad * 1.7, pad * 1.7, width - pad * 3.4, height - pad * 3.4);

  ctx.save();
  ctx.globalAlpha = 0.55;
  const step = Math.round(width * 0.026);
  for (let x = pad * 1.7; x < width - pad * 1.7; x += step) {
    ctx.fillStyle = '#b98f3e';
    ctx.fillRect(x, pad * 1.7, step * 0.34, Math.max(1.5, height * 0.006));
    ctx.fillRect(x, height - pad * 1.7 - Math.max(1.5, height * 0.006), step * 0.34, Math.max(1.5, height * 0.006));
  }
  ctx.restore();

  // 字：金箔，带外发光与内阴影
  const chars = [...text];
  const fontSize = vertical
    ? Math.min(width * 0.62, (height * 0.84) / chars.length)
    : Math.min(height * 0.62, (width * 0.84) / chars.length);
  ctx.font = `${Math.round(fontSize)}px "KaiTi","STKaiti","Kaiti SC","Songti SC",serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const shadow = ctx.createLinearGradient(0, 0, 0, height);
  shadow.addColorStop(0, '#e9cf8a');
  shadow.addColorStop(0.45, '#c9a24a');
  shadow.addColorStop(0.55, '#8a6524');
  shadow.addColorStop(1, '#d9b967');

  chars.forEach((ch, i) => {
    const t = (i + 0.5) / chars.length;
    const x = vertical ? width / 2 : width * t;
    const y = vertical ? height * t : height / 2 + fontSize * 0.03;
    ctx.save();
    ctx.shadowColor = 'rgba(255,214,140,0.55)';
    ctx.shadowBlur = fontSize * 0.28;
    ctx.fillStyle = shadow;
    ctx.fillText(ch, x, y);
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.restore();
  });

  return canvas;
}

// 彩画：额枋上的石青石绿叠晕 + 金线
function paintedBeamCanvas(width = 1024, height = 128) {
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#2c2a24';
  ctx.fillRect(0, 0, width, height);

  const band = height;
  // 上下箍头
  ctx.fillStyle = '#123b3d';
  ctx.fillRect(0, 0, width, band * 0.16);
  ctx.fillRect(0, band * 0.84, width, band * 0.16);

  const n = 8;
  const cell = width / n;
  for (let i = 0; i < n; i += 1) {
    const x = i * cell;
    const green = i % 2 === 0;
    ctx.fillStyle = green ? '#1d4b40' : '#1a3a52';
    ctx.fillRect(x + 4, band * 0.16, cell - 8, band * 0.68);

    // 叠晕：三道深浅
    for (let k = 0; k < 3; k += 1) {
      ctx.strokeStyle = green
        ? `rgba(90,${150 + k * 26},${120 + k * 20},0.5)`
        : `rgba(${80 + k * 22},${130 + k * 22},${180 + k * 20},0.5)`;
      ctx.lineWidth = 2;
      const inset = 8 + k * 7;
      ctx.strokeRect(x + inset, band * 0.16 + inset * 0.5, cell - inset * 2, band * 0.68 - inset);
    }

    // 金线
    ctx.strokeStyle = 'rgba(206,168,86,0.85)';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(x + 3, band * 0.15, cell - 6, band * 0.7);

    // 中心小团花
    ctx.save();
    ctx.translate(x + cell / 2, band * 0.5);
    ctx.strokeStyle = 'rgba(222,186,104,0.8)';
    ctx.lineWidth = 2;
    for (let p = 0; p < 6; p += 1) {
      const a = (p / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * cell * 0.07, Math.sin(a) * cell * 0.07, cell * 0.05, cell * 0.026, a, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.fillRect(0, 0, width, band * 0.06);
  ctx.fillRect(0, band * 0.94, width, band * 0.06);
  return canvas;
}

// 窗纸：暖光透出，纤维与褶
function paperCanvas(size = 512) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const v = y / size;
      const fiber = fbm(u * 60, v * 8, 2, 31) * 0.5 + fbm(u * 8, v * 60, 2, 37) * 0.5;
      const blot = fbm(u * 3, v * 3, 3, 5);
      const i = (y * size + x) * 4;
      const base = 226 + fiber * 22 - blot * 18;
      // 每块纸上有一点明暗差：靠近灯芯更亮
      const pool = 0.72 + 0.42 * (1 - Math.abs(v - 0.34) * 1.6);
      const lit = base * Math.max(0.55, pool);
      image.data[i] = lit;
      image.data[i + 1] = lit * 0.84;
      image.data[i + 2] = lit * 0.62;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

// 幡：绢地 + 竖排字
function bannerCanvas(text, { width = 256, height = 1024 } = {}) {
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#5c1a18');
  grad.addColorStop(0.5, '#6d211c');
  grad.addColorStop(1, '#4a1512');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.globalAlpha = 0.12;
  for (let i = 0; i < 260; i += 1) {
    ctx.strokeStyle = i % 2 ? '#a86a52' : '#2a0a08';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const x = Math.random() * width;
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (Math.random() - 0.5) * 12, height);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(198,162,84,0.7)';
  ctx.lineWidth = 5;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  const chars = [...text];
  const size = Math.min(width * 0.56, (height * 0.8) / chars.length);
  ctx.font = `${Math.round(size)}px "KaiTi","STKaiti","Songti SC",serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(222,190,120,0.9)';
  chars.forEach((ch, i) => {
    ctx.fillText(ch, width / 2, height * 0.1 + size * (i + 0.6));
  });
  return canvas;
}

// 樱花瓣：一片花瓣，带透明边
function petalCanvas(size = 128) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const grad = ctx.createRadialGradient(cx, size * 0.62, size * 0.05, cx, size * 0.5, size * 0.5);
  grad.addColorStop(0, 'rgba(255,236,240,1)');
  grad.addColorStop(0.55, 'rgba(246,206,216,1)');
  grad.addColorStop(1, 'rgba(232,174,190,0.0)');
  ctx.fillStyle = grad;
  // 花瓣形：上宽下尖
  ctx.beginPath();
  ctx.moveTo(cx, size * 0.94);
  ctx.bezierCurveTo(size * 0.10, size * 0.72, size * 0.16, size * 0.20, cx, size * 0.12);
  ctx.bezierCurveTo(size * 0.84, size * 0.20, size * 0.90, size * 0.72, cx, size * 0.94);
  ctx.fill();

  // 瓣尖的一点缺口
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.ellipse(cx, size * 0.10, size * 0.055, size * 0.035, 0, 0, Math.PI * 2);
  ctx.fill();
  return canvas;
}

// 花簇：五瓣，柔软，用于整棵树的树冠卡片
function blossomCanvas(size = 256) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;

  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * size * 0.14, cy + Math.sin(a) * size * 0.14);
    ctx.rotate(a);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, size * 0.22);
    g.addColorStop(0, 'rgba(255,244,246,0.98)');
    g.addColorStop(0.5, 'rgba(248,214,222,0.96)');
    g.addColorStop(1, 'rgba(236,182,196,0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, -size * 0.09, size * 0.13, size * 0.17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 花心
  const mg = ctx.createRadialGradient(cx, cy, 1, cx, cy, size * 0.07);
  mg.addColorStop(0, 'rgba(255,226,196,1)');
  mg.addColorStop(1, 'rgba(226,168,140,0)');
  ctx.fillStyle = mg;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.07, 0, Math.PI * 2);
  ctx.fill();
  return canvas;
}

// 雾：柔边噪声团
function mistCanvas(size = 512) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const v = y / size;
      const n = fbm(u * 3.4, v * 3.4, 5, 101);
      const edge = Math.pow(Math.sin(Math.PI * u) * Math.sin(Math.PI * v), 0.6);
      const a = Math.pow(clamp01(n * 1.15), 1.7) * edge;
      const i = (y * size + x) * 4;
      image.data[i] = 255;
      image.data[i + 1] = 255;
      image.data[i + 2] = 255;
      image.data[i + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

// 叶：夏秋两季用同一张形状，靠 uColor 染成绿或琥珀
function leafCanvas(size = 128) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const g = ctx.createRadialGradient(cx, size * 0.52, size * 0.04, cx, size * 0.5, size * 0.5);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.7, 'rgba(235,235,235,1)');
  g.addColorStop(1, 'rgba(210,210,210,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(cx, size * 0.06);
  ctx.bezierCurveTo(size * 0.92, size * 0.30, size * 0.86, size * 0.78, cx, size * 0.96);
  ctx.bezierCurveTo(size * 0.14, size * 0.78, size * 0.08, size * 0.30, cx, size * 0.06);
  ctx.fill();
  // 主脉
  ctx.strokeStyle = 'rgba(160,160,160,0.55)';
  ctx.lineWidth = Math.max(1, size * 0.012);
  ctx.beginPath();
  ctx.moveTo(cx, size * 0.10);
  ctx.lineTo(cx, size * 0.92);
  ctx.stroke();
  return canvas;
}

// 雪挂：一小团落在枝上的雪
function snowClumpCanvas(size = 128) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    const r = size * (0.10 + Math.random() * 0.07);
    const x = size / 2 + Math.cos(a) * size * 0.13;
    const y = size / 2 + Math.sin(a) * size * 0.10;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r * 2.4);
    g.addColorStop(0, 'rgba(255,255,255,0.98)');
    g.addColorStop(0.55, 'rgba(240,246,255,0.85)');
    g.addColorStop(1, 'rgba(230,240,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

// 柔光点：灯笼与光晕的底图
function glowCanvas(size = 128) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.16, 'rgba(255,240,214,0.92)');
  g.addColorStop(0.42, 'rgba(255,196,120,0.32)');
  g.addColorStop(1, 'rgba(255,180,90,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

// 回纹栏板（用于栏杆的镂空刻线）
function latticeCanvas(size = 256) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = size * 0.03;
  const n = 4;
  const cell = size / n;
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      ctx.strokeRect(i * cell + cell * 0.22, j * cell + cell * 0.22, cell * 0.56, cell * 0.56);
      ctx.strokeRect(i * cell + cell * 0.34, j * cell + cell * 0.34, cell * 0.32, cell * 0.32);
    }
  }
  return canvas;
}

/* ---------------- 装配 ---------------- */

export function createMaterials() {
  const tex = {};

  const stone = stoneSurface(512);
  tex.stoneColor = toTexture(stone.colorCanvas, { repeat: [1, 1] });
  tex.stoneRough = toTexture(stone.roughCanvas, { srgb: false });
  tex.stoneNormal = toTexture(stone.normalCanvas, { srgb: false });

  const wood = woodSurface(512);
  tex.woodColor = toTexture(wood.colorCanvas);
  tex.woodRough = toTexture(wood.roughCanvas, { srgb: false });
  tex.woodNormal = toTexture(wood.normalCanvas, { srgb: false });

  const lacquer = lacquerSurface(512);
  tex.lacquerColor = toTexture(lacquer.colorCanvas);
  tex.lacquerRough = toTexture(lacquer.roughCanvas, { srgb: false });
  tex.lacquerNormal = toTexture(lacquer.normalCanvas, { srgb: false });

  const tile = tileSurface(512);
  tex.tileColor = toTexture(tile.colorCanvas);
  tex.tileRough = toTexture(tile.roughCanvas, { srgb: false });
  tex.tileNormal = toTexture(tile.normalCanvas, { srgb: false });

  const ground = groundSurface(512);
  tex.groundColor = toTexture(ground.colorCanvas);
  tex.groundRough = toTexture(ground.roughCanvas, { srgb: false });
  tex.groundNormal = toTexture(ground.normalCanvas, { srgb: false });

  const bark = barkSurface(256);
  tex.barkColor = toTexture(bark.colorCanvas);
  tex.barkRough = toTexture(bark.roughCanvas, { srgb: false });
  tex.barkNormal = toTexture(bark.normalCanvas, { srgb: false });

  tex.plaque = toTexture(plaqueCanvas('狐靈堂'), { repeat: [1, 1] });
  tex.plaqueHall = toTexture(plaqueCanvas('無問風起'), { repeat: [1, 1] });
  tex.plaquePavilion = toTexture(plaqueCanvas('交心'), { width: 512, height: 256 });
  tex.beam = toTexture(paintedBeamCanvas(), { repeat: [1, 1] });
  tex.paper = toTexture(paperCanvas(512), { repeat: [1, 1] });
  tex.banner = toTexture(bannerCanvas('為天地立命'), { repeat: [1, 1] });
  tex.petal = toTexture(petalCanvas(128), { repeat: [1, 1] });
  tex.blossom = toTexture(blossomCanvas(256), { repeat: [1, 1] });
  tex.mist = toTexture(mistCanvas(512), { repeat: [1, 1] });
  tex.glow = toTexture(glowCanvas(128), { repeat: [1, 1] });
  tex.leaf = toTexture(leafCanvas(128), { repeat: [1, 1] });
  tex.snowClump = toTexture(snowClumpCanvas(128), { repeat: [1, 1] });
  tex.lattice = toTexture(latticeCanvas(256), { srgb: false, repeat: [1, 1] });

  const std = (params) => new THREE.MeshStandardMaterial(params);
  const phys = (params) => new THREE.MeshPhysicalMaterial(params);

  const materials = {
    marble: std({
      map: tex.stoneColor,
      roughnessMap: tex.stoneRough,
      normalMap: tex.stoneNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      color: 0xd3cabe,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.9,
      vertexColors: true,
    }),
    stone: std({
      map: tex.groundColor,
      roughnessMap: tex.groundRough,
      normalMap: tex.groundNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      color: 0xb0a79a,
      roughness: 0.95,
      metalness: 0.0,
      vertexColors: true,
    }),
    paving: std({
      map: tex.groundColor,
      roughnessMap: tex.groundRough,
      normalMap: tex.groundNormal,
      normalScale: new THREE.Vector2(1.1, 1.1),
      color: 0x7d766e,
      roughness: 0.82,
      metalness: 0.0,
      vertexColors: true,
    }),
    wood: std({
      map: tex.woodColor,
      roughnessMap: tex.woodRough,
      normalMap: tex.woodNormal,
      normalScale: new THREE.Vector2(0.8, 0.8),
      color: 0x8d7b6c,
      roughness: 0.85,
      metalness: 0.0,
      vertexColors: true,
    }),
    woodDark: std({
      map: tex.woodColor,
      roughnessMap: tex.woodRough,
      normalMap: tex.woodNormal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      color: 0x4a3a30,
      roughness: 0.9,
      metalness: 0.0,
      vertexColors: true,
    }),
    plaster: std({
      map: tex.stoneColor,
      roughnessMap: tex.stoneRough,
      normalMap: tex.stoneNormal,
      normalScale: new THREE.Vector2(0.35, 0.35),
      color: 0xa89a86,
      roughness: 0.94,
      metalness: 0.0,
      vertexColors: true,
    }),
    lacquer: phys({
      map: tex.lacquerColor,
      roughnessMap: tex.lacquerRough,
      normalMap: tex.lacquerNormal,
      normalScale: new THREE.Vector2(0.5, 0.5),
      color: 0xa8776a,
      roughness: 0.48,
      metalness: 0.0,
      clearcoat: 0.55,
      clearcoatRoughness: 0.34,
      envMapIntensity: 1.1,
      vertexColors: true,
    }),
    tile: phys({
      map: tex.tileColor,
      roughnessMap: tex.tileRough,
      normalMap: tex.tileNormal,
      normalScale: new THREE.Vector2(0.35, 0.35),
      color: 0xbda3ad,
      roughness: 0.45,
      metalness: 0.0,
      clearcoat: 0.5,
      clearcoatRoughness: 0.28,
      envMapIntensity: 1.25,
      vertexColors: true,
    }),
    ridge: std({
      map: tex.tileColor,
      roughnessMap: tex.tileRough,
      normalMap: tex.tileNormal,
      color: 0x6a5a60,
      roughness: 0.55,
      metalness: 0.05,
      vertexColors: true,
    }),
    gold: std({
      color: 0xc9a24a,
      metalness: 1.0,
      roughness: 0.34,
      envMapIntensity: 1.5,
      vertexColors: true,
    }),
    bronze: std({
      color: 0x6d5b3e,
      metalness: 1.0,
      roughness: 0.48,
      envMapIntensity: 1.1,
      vertexColors: true,
    }),
    beam: std({
      map: tex.beam,
      color: 0xa9ae9f,
      roughness: 0.7,
      metalness: 0.0,
      vertexColors: true,
    }),
    plaque: std({
      map: tex.plaque,
      color: 0xb9a98f,
      roughness: 0.45,
      metalness: 0.0,
      emissive: 0x2a1c0a,
      emissiveIntensity: 0.3,
      vertexColors: false,
    }),
    plaqueHall: std({
      map: tex.plaqueHall,
      color: 0xb9a98f,
      roughness: 0.45,
      metalness: 0.0,
      emissive: 0x2a1c0a,
      emissiveIntensity: 0.3,
      vertexColors: false,
    }),
    plaquePavilion: std({
      map: tex.plaquePavilion,
      color: 0xb9a98f,
      roughness: 0.45,
      metalness: 0.0,
      vertexColors: false,
    }),
    paper: std({
      map: tex.paper,
      color: 0x2a2118,
      emissive: 0xffb96a,
      emissiveMap: tex.paper,
      emissiveIntensity: 0.82,
      roughness: 0.9,
      metalness: 0.0,
      vertexColors: false,
    }),
    paperDim: std({
      map: tex.paper,
      color: 0x241b14,
      emissive: 0xd98a4a,
      emissiveMap: tex.paper,
      emissiveIntensity: 0.14,
      roughness: 0.9,
      metalness: 0.0,
      vertexColors: false,
    }),
    lantern: std({
      map: tex.paper,
      color: 0x3a2a1c,
      emissive: 0xffa552,
      emissiveMap: tex.paper,
      emissiveIntensity: 2.2,
      roughness: 0.85,
      metalness: 0.0,
      vertexColors: false,
    }),
    banner: phys({
      map: tex.banner,
      color: 0x9a7a70,
      roughness: 0.78,
      metalness: 0.0,
      sheen: 0.6,
      sheenColor: new THREE.Color(0xffd7b0),
      sheenRoughness: 0.6,
      side: THREE.DoubleSide,
      vertexColors: false,
    }),
    bark: std({
      map: tex.barkColor,
      roughnessMap: tex.barkRough,
      normalMap: tex.barkNormal,
      normalScale: new THREE.Vector2(1.2, 1.2),
      color: 0x8a7566,
      roughness: 0.9,
      metalness: 0.0,
      vertexColors: true,
    }),
    snow: std({
      color: 0xd8dde8,
      roughness: 0.72,
      metalness: 0.0,
      vertexColors: true,
    }),
    snowCap: std({
      color: 0xe9eef8,
      roughness: 0.78,
      metalness: 0.0,
      envMapIntensity: 0.8,
      vertexColors: true,
    }),
    moss: std({
      color: 0x3f4a35,
      roughness: 1.0,
      metalness: 0.0,
      vertexColors: true,
    }),
  };

  return { materials, textures: tex };
}

/**
 * 逐顶点“使用痕迹”：越靠近地面越暗，叠加低频噪声扰动，
 * 这样合并后的大网格不会是一块干净的塑料。
 */
export function bakeWear(geometry, {
  baseY = 0,
  height = 1.4,
  strength = 0.42,
  noiseScale = 0.35,
  noiseAmount = 0.18,
} = {}) {
  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = clamp01((y - baseY) / height);
    const ao = mix(1 - strength, 1, t * t * (3 - 2 * t));
    const n = fbm(x * noiseScale + 13.2, z * noiseScale + 7.1, 2, 19) * 0.6
      + fbm(y * noiseScale * 2.3, x * noiseScale, 2, 29) * 0.4;
    const dirt = 1 - (n - 0.5) * noiseAmount * 2;
    const v = clamp01(ao * dirt);
    colors[i * 3] = v;
    colors[i * 3 + 1] = v;
    colors[i * 3 + 2] = v;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}