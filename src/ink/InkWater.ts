import { WaterFlow } from './WaterFlow';

// 水面只占画面的一条带。以带宽 1000 为单位，(500,216) 是入水点。
// 分层求解流速和多尺度旋度扰动，颜料在两张浓度网格之间反向追踪。
const W = 1000, H = 360, water = 216;
const stride = 3;

type Wake = { x: number; y: number; vx: number; vy: number; age: number };

function turbulence(width: number, height: number) {
  // 从流函数的偏导得到无散度扰动。固定种子，纸纤维不会逐帧闪烁。
  const psi = new Float32Array(width * height);
  let seed = 42;
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296 - .5;
  const mix = (a: number, b: number, t: number) => a + (b - a) * t * t * (3 - 2 * t);
  for (const scale of [16, 8, 4, 2]) {
    const n = Math.ceil(width / scale) + 1;
    const noise = Float32Array.from({ length: n * (Math.ceil(height / scale) + 1) }, random);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const u = x / scale, v = y / scale;
        const i = Math.floor(v) * n + Math.floor(u), f = u % 1;
        psi[y * width + x] += scale * mix(mix(noise[i], noise[i + 1], f),
          mix(noise[i + n], noise[i + n + 1], f), v % 1) * Math.pow(scale / 12, .08);
      }
    }
  }
  const u = new Float32Array(psi.length), v = new Float32Array(psi.length);
  for (let i = width; i < psi.length - width; i++) {
    u[i] = (psi[i + width] - psi[i - width]) * .5;
    v[i] = (psi[i - 1] - psi[i + 1]) * .5;
  }
  return { u, v };
}

export class InkWater {
  private w: number;
  private h: number;
  private step: number;
  private top: number;
  private bottom: number;
  private vx: Float32Array;
  private vy: Float32Array;
  private curl: ReturnType<typeof turbulence>;
  private fluid: WaterFlow;
  private dye: Float32Array;
  private next: Float32Array;
  private image: ImageData;
  private time = 0;
  private fiber: Float32Array;
  private layers: ReturnType<typeof turbulence>;
  private trail: Wake[] = [];

  constructor(private ctx: CanvasRenderingContext2D, private night: boolean) {
    const w = this.w = innerWidth < 700 ? 480 : 720;
    const h = this.h = Math.round(w * H / W);
    ctx.canvas.width = w;
    ctx.canvas.height = h;
    this.top = Math.floor(h * .22);
    this.bottom = Math.ceil(h * .985);
    this.dye = new Float32Array(w * h);
    this.next = new Float32Array(w * h);
    this.step = Math.ceil(w / stride) + 1;
    this.curl = turbulence(this.step, Math.ceil(h / stride) + 1);
    this.fluid = new WaterFlow(this.step, Math.ceil(h / stride) + 1);
    this.vx = new Float32Array(this.curl.u.length);
    this.vy = new Float32Array(this.curl.v.length);
    this.image = ctx.createImageData(w, h);
    this.layers = turbulence(w,h);
    this.fiber = new Float32Array(w * h);
    let seed = 912;
    for (let i = 0; i < w * h; i++) {
      seed = Math.imul(1664525, seed) + 1013904223 >>> 0;
      this.fiber[i] = .78 + .44 * seed / 4294967296;
    }
  }

  brush(x: number, y: number, dx: number, dy: number) {
    const rect = this.ctx.canvas.getBoundingClientRect();
    const k = W / rect.width;
    if (!this.time || y < rect.top || y > rect.bottom) return;
    const px = (x - rect.left) * k, py = (y - rect.top) * k;
    this.top = Math.max(1, Math.min(this.top, Math.floor((py - 45) * this.w / W)));
    this.bottom = Math.min(this.h - 1, Math.max(this.bottom, Math.ceil((py + 45) * this.w / W)));
    this.deposit(px, py, 9, 6, .34);
    this.trail.push({ x: px, y: py, vx: Math.max(-40,Math.min(40,dx*k)), vy: Math.max(-40,Math.min(40,dy*k)), age: 0 });
    if (this.trail.length > 8) this.trail.shift();
  }

  private deposit(x: number, y: number, rx: number, ry: number, dose: number) {
    const k = this.w / W;
    const x0 = Math.max(1, Math.floor((x - rx * 2) * k));
    const x1 = Math.min(this.w - 1, (x + rx * 2) * k);
    for (let j = Math.max(1, Math.floor((y - ry * 2) * k)); j < Math.min(this.h - 1, (y + ry * 2) * k); j++) {
      const d = (j / k - y) / ry;
      for (let i = x0; i < x1; i++) {
        const a = (i / k - x) / rx;
        this.dye[j * this.w + i] += dose * Math.exp(-a * a - d * d);
      }
    }
  }

  private flow(t: number, dt: number) {
    const { vx, vy, curl, step, fluid } = this;
    const scale = this.w / (stride * W);
    const impact = Math.exp(-3.8 * t);
    const depth = 84 * (1 - Math.exp(-2.25 * t));
    const core = 500 + 6 * Math.sin(3.3 * t);
    const front = 350 * (1 - Math.exp(-1.37 * t));
    const speed = 475 * Math.exp(-1.37 * t);

    // 入水的射流逐渐失速。沉入水中的墨团在两侧回卷，水面一层随波横向铺开。
    const push = (x: number,y: number,rx: number,ry: number,fx: number,fy: number) =>
      fluid.impulse(x*scale,y*scale,rx*scale,ry*scale,fx*scale*dt,fy*scale*dt);
    push(core, water + depth*.70, 10 + depth*.125, 22, 55*impact, 3100*impact);
    this.deposit(core, water + depth*.72, 6 + depth*.065, 8 + depth*.21, dt*15*impact);
    this.deposit(500, water, 19 + front*.1, 4, dt*6*Math.exp(-1.6*t));
    for (const sign of [-1, 1]) {
      const span = front * (sign > 0 ? 1 : .93);
      const x = 500 + sign * span;
      const y = water - span * .045 + Math.sin(span / 37 + sign) * 8;
      const r = 12 + span * .062;
      push(x, y, 2*r, r*.8, sign*speed*8.5, -speed*.76);
      push(core + sign*depth*.42, water + depth*.84, 15, 13,
        sign*790*Math.exp(-2.3*t), -150*Math.exp(-2*t));
      push(core + sign*depth*.69, water + depth*.62, 11, 21, 0, -400*Math.exp(-2.4*t));
      const dose = dt * Math.exp(-1.75 * t);
      this.deposit(x, y, r*.85, r*.52, dose*5);
      this.deposit(core+sign*depth*.32,water+depth*.82,9+depth*.1,10,dose*4);
      // 不同深度的支流脱离水线，分出浓淡相间的墨缕。
      for (let j = 1; j <= 11; j++) {
        const phase = j * 7.392 + sign * 30;
        const px = 500 + sign * span * (.04 + j * .08);
        const py = water + Math.sin(phase + t * 2) * (j % 3 === 1 ? .068 : .021) * span;
        const size = 3 + (1 + Math.cos(phase)) * 3;
        this.deposit(px, py, size*1.85, size*.65, dose * (j % 4 ? 3.6 : 1.35));
        push(px, py, size*1.5, size, sign*speed*.84, speed*1.82*Math.sin(phase+t));
      }
    }
    for (const p of this.trail) {
      const f = 37 * Math.exp(-p.age * 8);
      push(p.x,p.y,18,18,p.vx*f,p.vy*f);
    }
    this.trail = this.trail.filter(p => (p.age += dt) < .58);
    const first = Math.floor(this.top / stride), last = Math.ceil(this.bottom / stride);
    fluid.step(dt, first, last);
    const grain = (25 + 66 * Math.exp(-1.15*t)) * scale;
    const offset = Math.floor(t*5)*step, blend = t*5%1;
    for (let i = first * step; i < Math.min(vx.length, (last+1)*step); i++) {
      const j = (i + offset) % vx.length, l = (j + step) % vx.length;
      const swirlX = (curl.u[i]*.61 + curl.u[j]*(1-blend) + curl.u[l]*blend) * grain;
      const swirlY = (curl.v[i]*.61 + curl.v[j]*(1-blend) + curl.v[l]*blend) * grain;
      vx[i] = (fluid.u[i] + swirlX) * dt * stride;
      vy[i] = (fluid.v[i] + swirlY) * dt * stride;
    }
  }

  private advect(dt: number) {
    const { w, h, dye, next, vx, vy, step } = this;
    const decay = Math.exp(-dt * .93);
    const grain = (8 + 21 * Math.exp(-this.time)) * dt;
    // 双线性插值速度，再沿流线回溯采样。边缘保留微弱沉积，减轻数值扩散。
    for (let y = this.top; y < this.bottom; y++) {
      const line = Math.floor(y / stride) * step, f = y % stride / stride;
      for (let x = 1; x < w - 1; x++) {
        const i = line + Math.floor(x / stride), g = x % stride / stride;
        const a = (1 - f) * (1 - g), b = (1 - f) * g, c = f * (1 - g), d = f * g;
        const index = y * w + x;
        const sx = x + this.layers.u[index] * grain - (vx[i] * a + vx[i + 1] * b + vx[i + step] * c + vx[i + step + 1] * d);
        const sy = y + this.layers.v[index] * grain - (vy[i] * a + vy[i + 1] * b + vy[i + step] * c + vy[i + step + 1] * d);
        if (sx < 0 || sy < 0 || sx >= w - 1 || sy >= h - 1) { next[index] = 0; continue; }
        const j = Math.floor(sy) * w + Math.floor(sx), tx = sx - Math.floor(sx), ty = sy - Math.floor(sy);
        const sample = (dye[j] * (1 - tx) + dye[j + 1] * tx) * (1 - ty)
          + (dye[j + w] * (1 - tx) + dye[j + w + 1] * tx) * ty;
        next[index] = (sample * .988 + dye[index] * .012) * decay;
      }
    }
    this.dye = next;
    this.next = dye;
  }

  render(seconds: number) {
    // 在低帧率设备上细分时间步，同时限制单帧的追赶开销。
    if (seconds - this.time < .028) return;
    if (!this.time) this.deposit(500, water, 10, 7, 3.2);
    const n = Math.min(3, Math.ceil((seconds - this.time) * 20));
    const dt = Math.min(.053,(seconds - this.time) / n);
    for (let i = 0; i < n; i++) {
      this.flow(this.time + dt * .5, dt);
      this.advect(dt);
      this.time += dt;
    }
    this.time = seconds;
    const { dye, w, image } = this;
    const pixels = image.data;
    for (let i = w * this.top; i < w * this.bottom; i++) {
      const edge = Math.abs(dye[i - 1] - dye[i + 1]) + Math.abs(dye[i - w] - dye[i + w]);
      const mass = (2.45 * dye[i] + edge * 2.45) * this.fiber[i];
      const tone = mass / (1 + mass);
      const mist = (1 - tone) * (this.night ? -58 : 48);
      pixels[i*4] = (this.night ? 182 : 3) + mist;
      pixels[i*4+1] = (this.night ? 219 : 16) + mist * 1.12;
      pixels[i*4+2] = (this.night ? 236 : 27) + mist * 1.18;
      pixels[i*4+3] = 255 * tone;
    }
    this.ctx.putImageData(image, 0, 0, 0, this.top, w, this.bottom - this.top);
  }
}
