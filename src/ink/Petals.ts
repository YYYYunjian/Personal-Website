import { petalSprites } from './tree';

type Petal = { x: number; y: number; vx: number; vy: number; s: number; a: number; va: number; flip: number; vf: number; img: number; alpha: number; life: number };

/** 落樱。浮在内容之上但不挡点击，浓淡由页面决定。 */
export class Petals {
  private c: CanvasRenderingContext2D;
  private list: Petal[] = [];
  private sprites = petalSprites();
  private raf = 0;
  private last = 0;
  private dpr = 1;
  private gust = 0;
  private px = -1;
  private cover = document.querySelector('.ink-opening');
  private density = 0;
  private activeUntil = 0;

  set amount(n: number) {
    this.density = n;
    if (!n) for (const p of this.list) p.life = Math.min(p.life, .8);
    if (n) this.wake();
  }
  private wake() {
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
  }

  constructor(private canvas: HTMLCanvasElement) {
    this.c = canvas.getContext('2d')!;
    this.resize();
    window.addEventListener('resize', this.resize);
    window.addEventListener('pointermove', this.onMove, { passive: true });
  }
  destroy() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('pointermove', this.onMove);
  }

  burst(x: number, y: number, n = 14) {
    this.activeUntil = performance.now() + 1800;
    this.wake();
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = 90 + Math.random() * 190;
      this.list.push({ ...this.make(), x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, alpha: 1, life: 4 });
    }
  }

  /** 从命中的花冠脱落，带一点手势的方向，再交给原有的风场。 */
  shed(x: number, y: number, wind: number, size: number) {
    this.activeUntil = performance.now() + 1300;
    this.wake();
    const p = this.make();
    p.x = x; p.y = y;
    p.s = Math.max(7, Math.min(17, size * .62));
    p.vx = wind * 6 + (Math.random() - .5) * 105;
    p.vy = -16 + Math.random() * 84;
    p.va *= 4;
    p.alpha = .96;
    p.life = 2.2 + Math.random() * 1.6;
    this.list.push(p);
  }

  private make(): Petal {
    const s = 7 + Math.random() ** 2 * 15;
    return {
      x: Math.random() * (innerWidth + 200) - 60, y: -30 - Math.random() * innerHeight * 0.5, vx: 0, vy: 20, s,
      a: Math.random() * 6.28, va: (Math.random() - 0.5) * 1.6, flip: Math.random() * 6.28, vf: 0.8 + Math.random() * 1.9,
      img: Math.floor(Math.random() * this.sprites.length), alpha: 0.6 + Math.random() * 0.4, life: Infinity,
    };
  }
  private resize = () => {
    this.dpr = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(2_400_000 / (innerWidth * innerHeight)));
    const width = Math.round(innerWidth * this.dpr), height = Math.round(innerHeight * this.dpr);
    if (width !== this.canvas.width) this.canvas.width = width;
    if (height !== this.canvas.height) this.canvas.height = height;
  };
  private onMove = (e: PointerEvent) => {
    if (this.px >= 0) this.gust = Math.max(-160, Math.min(160, this.gust + (e.clientX - this.px) * 0.35));
    this.px = e.clientX;
  };
  private tick = (now: number) => {
    this.raf = 0;
    if (this.density || this.list.length) this.wake();
    if (this.cover?.isConnected && !this.cover.classList.contains('opening-fading')) return;
    this.cover = null;
    // 自然飘落时花瓣每帧只移动一两个像素，拂花和点击后恢复高频绘制。
    if (now - this.last < (now < this.activeUntil ? 15 : 32)) return;
    const dt = Math.min(0.06, (now - this.last) / 1000);
    this.last = now;
    this.gust *= 1 - dt * 1.1;
    const falling = this.list.reduce((n, p) => n + Number(p.life === Infinity), 0);
    if (falling < this.density && Math.random() < dt * 9) this.list.push(this.make());
    const { c } = this;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, innerWidth, innerHeight);
    this.list = this.list.filter((p) => {
      const wind = -16 + Math.sin(now / 2600 + p.y / 170) * 20 + this.gust * (p.s / 18);
      const k = Math.min(1, dt * 1.5);
      p.vx += (wind - p.vx) * k;
      p.vy += (22 + p.s * 1.9 - p.vy) * k;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.a += p.va * dt; p.flip += p.vf * dt;
      p.life -= dt;
      if (p.y >= innerHeight + 40 || p.x <= -160 || p.life <= 0) return false;
      if (p.y < -p.s || p.x < -p.s || p.x > innerWidth + p.s) return true;
      c.save();
      c.globalAlpha = p.alpha * Math.max(0, Math.min(1, p.life));
      c.translate(p.x, p.y);
      c.rotate(p.a);
      c.scale(0.35 + 0.65 * Math.abs(Math.cos(p.flip)), 1);
      c.drawImage(this.sprites[p.img], -p.s / 2, -p.s / 2, p.s, p.s);
      c.restore();
      return true;
    });
  };
}
