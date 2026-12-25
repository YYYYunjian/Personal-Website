// 以 SVG 的水线为原点。曲线的每一段由两个控制点、落点和落点处的笔宽组成。
type Curve = [number, number, number, number, number, number, number];
type Sample = { x: number; y: number; nx: number; ny: number; distance: number };
type Stroke = { at: number; duration: number; points: Sample[]; pigment: string | CanvasGradient; detail: boolean };
type Tone = 'stalk' | 'deep' | 'blue' | 'sky' | 'silk' | 'gold';

const heads = [
  { x: -36, y: -184, tilt: -.42, size: .88, at: 1.28 },
  { x: 32, y: -189, tilt: .36, size: .93, at: 1.41 },
  { x: -75, y: -141, tilt: -1.12, size: 1.02, at: 1.57 },
  { x: 74, y: -149, tilt: 1.06, size: 1.07, at: 1.71 },
  { x: 2, y: -133, tilt: -.09, size: .86, at: 1.88 },
];

// 彼岸花的六片花被向外反卷，转折处用侧锋，末端提笔。
const petals: Curve[][] = [
  [[-4,-17,-7,-48,-26,-49,10],[-38,-50,-40,-37,-48,-47,.12]],
  [[5,-15,1,-47,15,-57,8],[23,-63,32,-52,38,-66,.1]],
  [[-12,-12,-27,-45,-50,-36,12],[-67,-29,-57,-13,-77,-22,.24]],
  [[9,-11,22,-49,47,-42,11],[67,-36,57,-14,75,-24,.22]],
  [[-9,-3,-36,-28,-49,-12,13],[-61,3,-32,11,-54,23,.14]],
  [[9,-9,39,-23,43,-5,12],[47,9,24,15,42,27,.14]],
];

const hairs: Curve[] = [
  [-35,-39,-76,-30,-88,-61,.67],[-21,-42,-74,-62,-51,-96,.85],
  [-12,-51,-34,-95,-12,-110,.73],[8,-48,6,-99,37,-101,.71],
  [38,-48,44,-87,78,-76,.83],[46,-39,84,-37,90,-57,.67],
];

export class LilyBrush {
  private strokes: Stroke[] = [];
  private painting = document.createElement('canvas');
  private brush: CanvasRenderingContext2D;
  private scale: number;
  private settled = document.createElement('canvas');
  private paper: CanvasRenderingContext2D;
  private first = 0;

  constructor(private surface: CanvasRenderingContext2D, private night: boolean) {
    this.scale = Math.min(2.5, Math.max(1.25, surface.canvas.clientWidth * (devicePixelRatio || 1) / 640));
    this.painting.width = surface.canvas.width = Math.round(640 * this.scale);
    this.painting.height = surface.canvas.height = Math.round(482 * this.scale);
    this.settled.width = this.painting.width;
    this.settled.height = this.painting.height;
    this.paper = this.settled.getContext('2d')!;
    this.paper.setTransform(this.scale, 0, 0, this.scale, 320 * this.scale, 339 * this.scale);
    this.brush = this.painting.getContext('2d')!;
    this.brush.setTransform(this.scale, 0, 0, this.scale, 320 * this.scale, 339 * this.scale);
    this.plan();
    this.strokes.sort((a,b) => a.at - b.at);
  }

  private add(at: number, duration: number, color: Tone, width: number, x: number, y: number, curves: Curve[]) {
    const points: Sample[] = [];
    let distance = 0;
    const seed = this.strokes.length * 13.51;
    const detail = width > 1.4;
    for (const [a, b, c, d, ex, ey, pressure] of curves) {
      const n = Math.ceil((Math.hypot(a - x,b - y) + Math.hypot(c - a,d - b) + Math.hypot(ex - c,ey - d)) / (detail ? 1.1 : 2.4));
      for (let i = points.length ? 1 : 0; i <= n; i++) {
        const t = i / n, s = 1 - t;
        const px = s*s*s*x + 3*s*s*t*a + 3*s*t*t*c + t*t*t*ex;
        const py = s*s*s*y + 3*s*s*t*b + 3*s*t*t*d + t*t*t*ey;
        const dx = s*s*(a-x) + 2*s*t*(c-a) + t*t*(ex-c);
        const dy = s*s*(b-y) + 2*s*t*(d-b) + t*t*(ey-d);
        const prev = points.at(-1);
        if (prev) distance += Math.hypot(px - prev.x, py - prev.y);
        const grain = 1 + .044*Math.sin(distance*.81+seed) + .027*Math.sin(distance*3.12+seed);
        const r = (width + (pressure - width) * Math.sin(t * Math.PI / 2) ** 2) * grain / (2 * Math.hypot(dx, dy) || 1);
        points.push({ x: px, y: py, nx: -dy * r, ny: dx * r, distance });
      }
      x = ex; y = ey; width = pressure;
    }
    const start = points[0];
    const gradient = this.brush.createLinearGradient(start.x, start.y, x, y);
    const palette = {
      stalk: ['#103e57','#237377','#133955','#215460'],
      deep: ['#071a3e','#144890','#0d2962','#4296c7'],
      blue: ['#082456','#1555a6','#277ccc','#0a316c'],
      sky: ['#123a80','#53b3dd','#2e75be','#102857'],
      silk: ['#062449','#164470','#1b5c8b','#123556'],
      gold: ['#925326','#d3a05e','#a56328','#6d371c'],
    };
    const colors = this.night && color === 'gold' ? ['#cf8b41','#fff1be','#f7c46c','#ffdda0']
      : this.night && color === 'silk' ? ['#569bda','#99deff','#77c9ff','#b3e6ff']
      : palette[color];
    colors.forEach((value, i) => gradient.addColorStop([0,.45,.79,1][i], value));
    this.strokes.push({ at, duration, points, pigment: gradient, detail });
  }

  private plan() {
    this.add(.73,.55,'stalk',6,0,1,[[7,-38,-7,-77,-2,-108,3.7]]);
    this.add(1.27,.25,'stalk',2,-2,-108,[[-9,-121,-19,-118,-34,-114,.1]]);
    this.add(1.34,.25,'stalk',2,-2,-108,[[12,-119,16,-116,32,-122,.1]]);
    heads.forEach(({x,y,tilt,size,at}, i) => {
      this.add(at,.31,'stalk',2.3,-2,-108,[[x*.56,-120,x*.91,y+15,x,y,1.28]]);
      const orient = ([a,b,c,d,e,f,w]: Curve, k: number): Curve => {
        const s = Math.sin(tilt), co = Math.cos(tilt);
        const stretch = size * (1 + .1 * Math.sin(i * 73 + k * 42));
        const reach = size * (1 + .085 * Math.cos(i * 31 + k * 19));
        const u = (p: number, q: number) => x + co*p*stretch - s*q*reach;
        const v = (p: number, q: number) => y + s*p*stretch + co*q*reach;
        return [u(a,b),v(a,b),u(c,d),v(c,d),u(e,f),v(e,f),w*size];
      };
      const tones: Tone[] = ['deep','blue','sky','deep','blue','sky'];
      petals.forEach((petal, j) => {
        this.add(at+.31+j*.123,.42+.055*(j%3),tones[(i+j)%6],2.65,x,y,petal.map(p => orient(p,j)));
      });
      hairs.forEach((hair, j) => {
        const curve = orient(hair, j+8);
        const start = at + 1.03 + j * .087;
        this.add(start,.49,'silk',1.18,x,y,[curve]);
        // 花药必须从这一根花丝的终点落笔。
        const [, , cx, cy, ex, ey] = curve;
        const angle = Math.atan2(ey - cy,ex - cx) + .5*Math.sin(i*43+j*7);
        const dx = Math.cos(angle), dy = Math.sin(angle);
        this.add(start+.49,.096,'gold',1,ex,ey,[
          [ex+dx,ey+dy,ex+dx*2,ey+dy*2,ex+dx*2.8,ey+dy*2.8,2.7],
          [ex+dx*4,ey+dy*4,ex+dx*5,ey+dy*5,ex+dx*6,ey+dy*6,.45],
        ]);
      });
    });
  }

  private trace(ctx: CanvasRenderingContext2D, stroke: Stroke, progress: number) {
    const { points, pigment, detail } = stroke;
    const distance = points[points.length - 1].distance * (progress + .06 * Math.sin(Math.PI * progress));
    let end = 1;
    while (end < points.length - 1 && points[end].distance < distance) end++;
    const last = points[end], prev = points[end - 1];
    const f = (distance - prev.distance) / (last.distance - prev.distance || 1);
    const x = prev.x + (last.x - prev.x) * f, y = prev.y + (last.y - prev.y) * f;
    // 单笔的侧锋、深色积墨和飞白共用同一条脊线，笔尖随弧长前进。
    const ribbon = (left: number, right: number, fill: string | CanvasGradient) => {
      ctx.beginPath();
      for (let i = 0; i < end; i++) {
        const p = points[i];
        ctx.lineTo(p.x + p.nx * left, p.y + p.ny * left);
      }
      const extension = progress === 1 ? 0 : Math.min(.86, distance / 25);
      ctx.quadraticCurveTo(x + last.nx * left,y + last.ny * left,x + last.ny * extension,y - last.nx * extension);
      ctx.lineTo(x + last.nx * right, y + last.ny * right);
      for (let i = end - 1; i >= 0; i--) {
        const p = points[i];
        ctx.lineTo(p.x + p.nx * right, p.y + p.ny * right);
      }
      ctx.fillStyle = fill;
      ctx.fill();
    };
    if (detail) ribbon(-1.21,1.23,'#18598e32');
    ribbon(-1,1,pigment);
    if (!detail) return;
    ribbon(-1,-.63,'#000e4185');
    ribbon(-.52,-.44,'#9ecfff8a');
    ribbon(-.18,.32,'#06235357');
    ribbon(.54,.86,'#b6eeff6e');
    ribbon(.22,.29,'#e7ffffb0');
  }

  render(time: number) {
    if (time < .73) return;
    const { brush, painting, surface, scale } = this;
    // 干透的笔画只画一次。按起笔先后叠色，保留相交处的前后关系。
    while (this.first < this.strokes.length) {
      const line = this.strokes[this.first];
      if (time < line.at + line.duration) break;
      this.trace(this.paper, line, 1);
      this.first++;
    }
    brush.clearRect(-320,-339,640,482);
    brush.resetTransform();
    brush.drawImage(this.settled,0,0);
    brush.setTransform(scale,0,0,scale,320*scale,339*scale);
    for (let i = this.first; i < this.strokes.length; i++) {
      const line = this.strokes[i];
      if (line.at > time) break;
      this.trace(brush, line, Math.min(1, (time - line.at) / line.duration));
    }
    const water = 339 * scale;
    surface.clearRect(0,0,painting.width,painting.height);
    surface.drawImage(painting,0,0);
    // 水面反射直接采样已经画过的部分，随细浪错位。
    for (let j = 0; j < 74; j++) {
      const wave = Math.sin(j*2.21-time*5) * Math.cos(j*.42-time) + .42*Math.sin(j*4.3+time*3);
      surface.globalAlpha = (.36 + .13 * wave) * (1-j/86);
      const shift = wave * (4 + j*.23) * scale;
      surface.drawImage(painting,0,water-(j+1)*4.2*scale,painting.width,4.2*scale,
        shift,water+j*scale,painting.width,scale+.45);
    }
    surface.globalAlpha = 1;
  }
}
