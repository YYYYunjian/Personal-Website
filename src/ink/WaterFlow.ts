// 粗网格按格/秒存储流速。每步沿流线回溯，加入外力，再用压力梯度消除局部的压缩。
// 浓度用独立的细网格处理，水流只需求解到足以保留涡核的分辨率。
export class WaterFlow {
  readonly u: Float32Array;
  readonly v: Float32Array;
  private advU: Float32Array;
  private advV: Float32Array;
  private pressure: Float32Array;
  private divergence: Float32Array;
  private spin: Float32Array;

  constructor(private width: number, private height: number) {
    const grid = () => new Float32Array(width * height);
    this.u = grid();
    this.v = grid();
    this.advU = grid();
    this.advV = grid();
    this.pressure = grid();
    this.divergence = grid();
    this.spin = grid();
  }

  impulse(x: number, y: number, rx: number, ry: number, dx: number, dy: number) {
    const { width, height, u, v } = this;
    for (let j = Math.max(1, Math.floor(y - 2 * ry)); j < Math.min(height - 1, y + 2 * ry); j++) {
      for (let i = Math.max(1, Math.floor(x - 2 * rx)); i < Math.min(width - 1, x + 2 * rx); i++) {
        const weight = Math.exp(-(((i - x) / rx) ** 2 + ((j - y) / ry) ** 2));
        u[j * width + i] += dx * weight;
        v[j * width + i] += dy * weight;
      }
    }
  }

  step(dt: number, start: number, end: number) {
    const { width: w, height: h, u, v, advU: a, advV: b, pressure: p, divergence: div, spin } = this;
    const top = Math.max(1, start - 1), bottom = Math.min(h - 1, end + 1);
    const drag = Math.exp(-.86 * dt);
    for (let y = top; y < bottom; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        const sx = Math.min(w - 1.001, Math.max(0, x - dt * u[i]));
        const sy = Math.min(h - 1.001, Math.max(0, y - dt * v[i]));
        const j = Math.floor(sy) * w + Math.floor(sx);
        const f = sx - Math.floor(sx), g = sy - Math.floor(sy);
        const l = (1-f)*(1-g), r = f*(1-g), bl = (1-f)*g, br = f*g;
        a[i] = drag * (l*u[j] + r*u[j+1] + bl*u[j+w] + br*u[j+w+1]);
        b[i] = drag * (l*v[j] + r*v[j+1] + bl*v[j+w] + br*v[j+w+1]);
        spin[i] = .5 * (v[i+1] - v[i-1] - u[i+w] + u[i-w]);
      }
    }
    // 涡量约束补回双线性插值损失的细小翻卷。
    for (let y = top; y < bottom; y++) {
      for (let i = y*w+1; i < (y+1)*w-1; i++) {
        const nx = Math.abs(spin[i+1]) - Math.abs(spin[i-1]);
        const ny = Math.abs(spin[i+w]) - Math.abs(spin[i-w]);
        const turn = 4.2 * dt * spin[i] / (Math.sqrt(nx*nx + ny*ny) + .001);
        a[i] += ny * turn;
        b[i] -= nx * turn;
      }
    }
    for (let y = top; y < bottom; y++) {
      for (let i = y*w+1; i < (y+1)*w-1; i++) {
        div[i] = .5 * (a[i+1] - a[i-1] + b[i+w] - b[i-w]);
        p[i] *= .58;
      }
    }
    for (let pass = 0; pass < 9; pass++) {
      for (let y = top; y < bottom; y++) {
        for (let i = y*w+1; i < (y+1)*w-1; i++) {
          p[i] = .25 * (p[i-1]+p[i+1]+p[i-w]+p[i+w] - div[i]);
        }
      }
    }
    for (let y = top; y < bottom; y++) {
      for (let i = y*w+1; i < (y+1)*w-1; i++) {
        u[i] = a[i] - .5 * (p[i+1] - p[i-1]);
        v[i] = b[i] - .5 * (p[i+w] - p[i-w]);
      }
    }
  }
}
