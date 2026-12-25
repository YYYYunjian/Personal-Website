/** 程序化的水墨樱树。坐标以树高 u 为单位，原点在树根，x 向右，y 向下。 */
type P = { x: number; y: number; w: number };
export type Blossom = { x: number; y: number; size: number; sprite: HTMLCanvasElement };
type Step = { at: number; blossom?: Blossom; run: (c: CanvasRenderingContext2D) => void };

export const TREE = { left: 0.95, width: 2.25, height: 1.06 };

export function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function spline(pts: number[][], jitter: number, rand: () => number): P[] {
  const out: P[] = [];
  const at = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  // 粗细与走向用低频起伏，像腕力轻重，而不是锯齿。
  const ph = [rand() * 6.28, rand() * 6.28, rand() * 6.28, rand() * 6.28];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const n = Math.max(5, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 0.011));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const mix = (j: number) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3);
      const w = Math.max(0.0008, b[2] + (c[2] - b[2]) * t);
      const q = out.length;
      const sway = jitter * w * (Math.sin(q * 0.37 + ph[0]) + 0.6 * Math.sin(q * 0.83 + ph[1]));
      out.push({ x: mix(0) + sway, y: mix(1) + sway * 0.6, w: w * (1 + 0.1 * Math.sin(q * 0.29 + ph[2]) + 0.055 * Math.sin(q * 0.77 + ph[3]) + (rand() - 0.5) * 0.03) });
    }
  }
  const [x, y, w] = pts[pts.length - 1];
  out.push({ x, y, w });
  return out;
}

/** 顺着枝条的法线铺明暗，在每段交界处稍微叠墨，避免露出白缝。 */
function strokeSteps(line: P[], start: number, speed: number, rand: () => number, u: number): Step[] {
  const maxW = Math.max(...line.map((p) => p.w));
  const count = Math.max(3, Math.min(46, Math.round((maxW * u) / 1.25)));
  const hairs = Array.from({ length: count }, (_, i) => {
    const o = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
    return { o: o + (rand() - 0.5) * 0.12, tone: (0.2 + 0.62 * rand()) * (0.72 + 0.28 * Math.abs(o)), dry: Math.max(0, 0.72 - Math.abs(o + 0.24) * 0.9) + rand() * 0.2, on: rand() < 0.8 };
  });
  const normal = line.map((_, i) => {
    const a = line[Math.max(0, i - 2)], b = line[Math.min(line.length - 1, i + 2)];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return [-(b.y - a.y) / l, (b.x - a.x) / l];
  });
  const grain = rng(81 + Math.round(u * line[0].x + line[0].y * 1193));
  const steps: Step[] = [];
  let len = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1], na = normal[i], nb = normal[i + 1];
    len += Math.hypot(b.x - a.x, b.y - a.y);
    const marks: number[][] = [];
    for (const h of hairs) {
      if (rand() < (h.on ? 0.05 + h.dry * 0.34 : 0.24)) h.on = !h.on;
      if (h.on) marks.push([h.o, h.tone * (0.75 + 0.25 * rand())]);
    }
    // 樱树皮上的横纹
    const scar = a.w > 0.03 && rand() < 0.3 ? [rand() * 1.3 - 0.8, 0.2 + rand() * 0.5, 0.25 + rand() * 0.4] : null;
    const wash = .76 + .08 * Math.sin(i * .21) + .08 * rand();
    const radius = a.w * u * .5;
    const length = Math.hypot(a.x - b.x, a.y - b.y) * u;
    const relief = grain() * 1.6 + Math.cos(i * .12) * .9;
    steps.push({
      at: start + len / speed,
      run(c) {
        const edge = (p: P, n: number[], s: number): [number, number] => [(p.x + n[0] * p.w * s * 0.5) * u, (p.y + n[1] * p.w * s * 0.5) * u];
        const x = a.x * u, y = a.y * u;
        const light = na[0] - na[1] > 0 ? 1 : -1;
        if (radius > 2.8) {
          const tone = c.createLinearGradient(...edge(a, na, -light), ...edge(a, na, light));
          tone.addColorStop(0, '#161a1b');
          tone.addColorStop(.32, '#302c2c');
          tone.addColorStop(.68, '#52433e');
          tone.addColorStop(.87, '#796457');
          tone.addColorStop(1, '#3c3835');
          c.fillStyle = tone;
        } else c.fillStyle = `rgba(39,32,32,${wash})`;
        c.beginPath();
        c.moveTo(...edge(a, na, 1)); c.lineTo(...edge(b, nb, 1)); c.lineTo(...edge(b, nb, -1)); c.lineTo(...edge(a, na, -1));
        c.fill();
        if (radius > 2.8) {
          c.strokeStyle = '#382f2b9c';
          c.lineWidth = 1.1;
          c.stroke();
        }
        c.lineCap = 'round';
        if (radius < 1.7) {
          c.strokeStyle = '#372d2ce0';
          c.lineWidth = Math.max(.65, radius * 1.4);
          c.beginPath(); c.moveTo(x, y); c.lineTo(b.x * u, b.y * u); c.stroke();
          return;
        }
        // 粗枝表皮的断裂纹与斑驳苔痕，细枝只保留轮廓。
        for (const [o, tone] of marks) {
          const drift = Math.sin(i * .45 + o * 14) * .074;
          const offset = o + drift;
          const highlight = grain() < .29;
          c.strokeStyle = highlight ? `rgba(221,199,167,${tone * .46})` : `rgba(14,16,18,${tone * .91})`;
          c.lineWidth = .4 + grain() * Math.min(3.6, radius * .18);
          const [sx, sy] = edge(a, na, offset);
          const [ex, ey] = edge(b, nb, offset + (grain() - .5) * .18);
          c.beginPath();
          c.moveTo(sx - na[1] * relief, sy + na[0] * relief);
          c.quadraticCurveTo((sx + ex) * .5 + (grain() - .5) * 2, (sy + ey) * .5, ex, ey);
          c.stroke();
        }
        if (radius > 3) {
          c.save();
          c.translate(x, y);
          c.rotate(Math.atan2(na[1], na[0]));
          for (let j = 0; j < radius * 1.7; j++) {
            const px = (grain() * 2 - 1) * radius, py = -grain() * length;
            const wide = grain() ** 3 * radius * .17;
            c.fillStyle = grain() < .4 ? (px * light > 0 ? '#fbe6c35e' : '#9a9c774c') : '#0d141998';
            c.beginPath();
            c.ellipse(px, py, .33 + wide, .24 + grain() * .72, (grain() - .5) * .74, 0, 6.29);
            c.fill();
          }
          c.restore();
        }
        if (scar) {
          const [x0, y0] = edge(a, na, scar[0]), [x1, y1] = edge(a, na, Math.min(0.96, scar[0] + scar[1]));
          c.strokeStyle = `rgba(10,14,16,${scar[2].toFixed(2)})`;
          c.lineWidth = Math.max(.85, a.w * u * .035);
          c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + a.w * u * 0.09, x1, y1); c.stroke();
        }
      },
    });
  }
  return steps;
}

function petalPath(c: CanvasRenderingContext2D, r: number) {
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(-.6 * r, -.37 * r, -.6 * r, -1.13 * r, -.12 * r, -.99 * r);
  c.quadraticCurveTo(-.05 * r, -.96 * r, 0, -.87 * r);
  c.bezierCurveTo(.14 * r, -1.14 * r, .49 * r, -.99 * r, .47 * r, -.66 * r);
  c.bezierCurveTo(.49 * r, -.4 * r, .28 * r, -.12 * r, 0, 0);
  c.closePath();
}

const canvas = (s: number) => { const el = document.createElement('canvas'); el.width = el.height = s; return el; };

/** 单瓣，供飘落使用。 */
export function petalSprites(): HTMLCanvasElement[] {
  return ['#f7d3d9', '#efb4c0', '#e79bab'].map((tint) => {
    const el = canvas(64), c = el.getContext('2d')!;
    c.translate(32, 56);
    const g = c.createLinearGradient(0, 0, 0, -48);
    g.addColorStop(0, '#a9435c'); g.addColorStop(.42, tint); g.addColorStop(1, '#fff3ed');
    c.fillStyle = g;
    petalPath(c, 48);
    c.fill();
    petalLight(c, 48);
    return el;
  });
}

// 花瓣侧缘的透光与脉络，预绘在精灵里，摇动和飘落时直接复用。
function petalLight(c: CanvasRenderingContext2D, r: number) {
  const light = c.createLinearGradient(-.45 * r, -.6 * r, .42 * r, -.5 * r);
  light.addColorStop(0, '#ac486448');
  light.addColorStop(.46, '#fffbef48');
  light.addColorStop(.55, '#cb63801d');
  light.addColorStop(.9, '#fffdef80');
  c.fillStyle = light;
  c.fill();
  c.strokeStyle = '#ba525f45';
  c.lineWidth = .7;
  for (let j = -2; j <= 2; j++) {
    c.beginPath(); c.moveTo(0, 0);
    c.quadraticCurveTo(.09 * j * r, -.37 * r, .136 * j * r, -.82 * r);
    c.stroke();
  }
}

function blossomSprites(rand: () => number): HTMLCanvasElement[] {
  const S = 128;
  return Array.from({ length: 16 }, (_, k) => {
    const el = canvas(S), c = el.getContext('2d')!;
    const bud = k > 12;
    c.translate(S / 2, S / 2);
    const shadow = c.createRadialGradient(1, 10, 6, 1, 7, 57);
    shadow.addColorStop(0, '#76213773'); shadow.addColorStop(.59, '#7621372e'); shadow.addColorStop(1, '#7b3d4200');
    c.fillStyle = shadow;
    if (!bud) c.fillRect(-64, -64, 128, 128);
    c.rotate(rand() * 6.28);
    c.scale(1, bud ? 1 : 0.52 + rand() * 0.48);
    const petals = bud ? 2 : 5, deep = rand();
    for (let i = 0; i < petals; i++) {
      c.save();
      c.rotate(bud ? (i - 0.5) * 0.62 : (i / 5) * Math.PI * 2 + (rand() - 0.5) * 0.2);
      const r = S * 0.44 * (0.88 + rand() * 0.14);
      const g = c.createRadialGradient(0, 0, 1, 0, -r * 0.2, r);
      g.addColorStop(0, bud ? '#842737' : '#a52d4b');
      g.addColorStop(0.24, bud ? '#c66177' : `hsl(347 ${58 + deep * 8}% ${82 - deep * 16}%)`);
      g.addColorStop(0.72, `hsl(352 80% ${98 - deep * 12}%)`);
      g.addColorStop(1, `hsl(354 65% ${91 - deep * 13}%)`);
      c.globalAlpha = 0.94;
      c.fillStyle = g;
      petalPath(c, r);
      c.fill();
      petalLight(c, r);
      petalPath(c, r);
      c.globalAlpha = .24;
      c.strokeStyle = '#a8596b';
      c.lineWidth = 1.1;
      c.stroke();
      c.restore();
    }
    if (!bud) {
      c.globalAlpha = 0.85;
      for (let i = 0; i < 11; i++) {
        const a = rand() * 6.28, r = S * (0.1 + rand() * 0.11);
        c.strokeStyle = '#a63a55'; c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); c.stroke();
        c.fillStyle = i % 3 === 0 ? '#d09a4e' : '#832a3e';
        c.beginPath(); c.arc(Math.cos(a) * r, Math.sin(a) * r, 2.1, 0, 7); c.fill();
      }
    }
    return el;
  });
}

type Bough = { at: number; pts: number[][]; twigs: number };
const BOUGHS: Bough[] = [
  { at: 0, twigs: 0, pts: [[-0.05, 1.1, 0.135], [-0.045, 0.95, 0.092], [0.03, 0.81, 0.076], [0.012, 0.67, 0.069], [0.078, 0.55, 0.058], [0.098, 0.42, 0.044]] },
  { at: 0.95, twigs: 17, pts: [[0.095, 0.45, 0.042], [0.19, 0.345, 0.036], [0.33, 0.325, 0.029], [0.47, 0.235, 0.023], [0.66, 0.235, 0.016], [0.83, 0.165, 0.01], [1.02, 0.185, 0.0035]] },
  { at: 0.7, twigs: 16, pts: [[0.028, 0.665, 0.036], [-0.1, 0.545, 0.03], [-0.25, 0.525, 0.024], [-0.39, 0.42, 0.018], [-0.58, 0.43, 0.012], [-0.78, 0.36, 0.0035]] },
  { at: 1.05, twigs: 11, pts: [[0.1, 0.45, 0.036], [0.085, 0.31, 0.029], [0.18, 0.18, 0.022], [0.17, 0.05, 0.016], [0.26, -0.06, 0.01]] },
  { at: 1.35, twigs: 9, pts: [[0.09, 0.34, 0.02], [-0.03, 0.235, 0.016], [-0.18, 0.225, 0.011], [-0.33, 0.13, 0.003]] },
  { at: 1.65, twigs: 9, pts: [[0.33, 0.33, 0.013], [0.45, 0.375, 0.01], [0.56, 0.36, 0.007], [0.7, 0.425, 0.0025]] },
];

export const growTree = (u: number) => grow(u, BOUGHS, 20261223);

/** 一根横枝，自右向左横贯给定宽度，供留笺悬挂。 */
export function growBranch(u: number, width: number): Step[] {
  const L = width / u, y = 140 / u;
  return grow(u, [{
    at: 0, twigs: Math.round(L * 10),
    pts: [[L + 0.04, y - 0.012, 0.021], [L * 0.8, y + 0.006, 0.018], [L * 0.6, y - 0.008, 0.015], [L * 0.4, y + 0.007, 0.012], [L * 0.2, y - 0.004, 0.008], [L * 0.04, y - 0.02, 0.002]],
  }], 77);
}

/** 生成按时间排序的作画步骤，单位秒。 */
function grow(u: number, boughs: Bough[], seed: number): Step[] {
  const rand = rng(seed);
  const steps: Step[] = [];
  const spots: { x: number; y: number; at: number; big: number }[] = [];
  for (const { at, pts, twigs } of boughs) {
    const line = spline(pts, 0.045, rand);
    steps.push(...strokeSteps(line, at, 0.85, rand, u));
    for (let k = 0; k < twigs; k++) {
      const f = 0.14 + 0.86 * ((k + rand() * 0.7) / twigs);
      const i = Math.min(line.length - 3, Math.floor(f * line.length));
      const base = line[i], next = line[i + 2];
      const dir = Math.atan2(next.y - base.y, next.x - base.x);
      const side = k % 2 ? 1 : -1;
      const born = at + 0.35 + f * 1.1;
      const shoot = (x: number, y: number, a: number, len: number, w: number, depth: number, t: number) => {
        const bend = (rand() - 0.5) * 0.9;
        const p = [[x, y, w]];
        for (let s = 1; s <= 3; s++) {
          const aa = a + bend * (s / 3) + (rand() - 0.5) * 0.35;
          const q = p[s - 1];
          p.push([q[0] + (Math.cos(aa) * len) / 3, q[1] + (Math.sin(aa) * len) / 3, w * (1 - s / 3.4)]);
        }
        steps.push(...strokeSteps(spline(p, 0.09, rand), t, 0.5, rand, u));
        for (let s = 1; s <= 3; s++) if (rand() < 0.92) spots.push({ x: p[s][0], y: p[s][1], at: t + 0.3 * s, big: s === 3 ? 1.15 : 0.85 });
        if (depth > 0) for (const s of [1, 2]) if (rand() < 0.72) shoot(p[s][0], p[s][1], a + (rand() < 0.5 ? -1 : 1) * (0.5 + rand() * 0.6), len * 0.6, w * 0.55, depth - 1, t + 0.18 * s);
      };
      shoot(base.x, base.y, dir + side * (0.55 + rand() * 0.55), 0.07 + rand() * 0.1 * (1.2 - f * 0.5), Math.max(0.0028, base.w * 0.34), 1, born);
    }
  }
  const sprites = blossomSprites(rand);
  for (const s of spots) {
    const wash = { x: s.x + (rand() - 0.5) * 0.02, y: s.y + (rand() - 0.5) * 0.02, r: 0.026 + rand() * 0.034 };
    steps.push({
      at: s.at + 0.7,
      run(c) {
        const g = c.createRadialGradient(wash.x * u, wash.y * u, 0, wash.x * u, wash.y * u, wash.r * u);
        g.addColorStop(0, 'rgba(206,141,154,.12)'); g.addColorStop(0.7, 'rgba(209,140,155,.042)'); g.addColorStop(1, 'rgba(212,150,163,0)');
        c.fillStyle = g;
        c.fillRect((wash.x - wash.r) * u, (wash.y - wash.r) * u, wash.r * 2 * u, wash.r * 2 * u);
      },
    });
    const n = 3 + Math.floor(rand() * 5);
    for (let k = 0; k < n; k++) {
      const a = rand() * 6.28, d = 0.031 * Math.sqrt(rand()) * s.big;
      const size = (0.015 + rand() ** 1.5 * 0.03) * s.big * u;
      const x = (s.x + Math.cos(a) * d) * u, y = (s.y + Math.sin(a) * d) * u, sprite = sprites[Math.floor(rand() * sprites.length)];
      // 花梗留在静止层，花冠依旧可以独立随风偏转。
      const at = s.at + .8 + rand() * 1.5;
      if (d > .009) steps.push({
        at: at - .12,
        run(c) {
          c.lineWidth = Math.max(.58, size * .037);
          c.strokeStyle = '#633a39a8';
          c.beginPath();
          c.moveTo(s.x * u, s.y * u);
          c.quadraticCurveTo((x + s.x * u) / 2, (y + s.y * u) / 2 + 2, x, y);
          c.stroke();
        },
      });
      steps.push({ at, blossom: { x, y, size, sprite }, run: (c) => c.drawImage(sprite, x - size / 2, y - size / 2, size, size) });
    }
  }
  return steps.sort((a, b) => a.at - b.at);
}
