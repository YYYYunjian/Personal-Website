// 画面以千分之一图宽作单位，随指针绘出水痕。双鱼沿同一圈墨迹相向游走。
type Point = { x: number; y: number };
type Ring = Point & { birth: number; strength: number };
type Wake = Point & { birth: number; size: number; dx: number; dy: number };
const tau = Math.PI * 2;

export class FoxPond {
  private rings: Ring[] = [];
  private sparks: Wake[] = [];
  private last: Point | null = null;
  private burst = -Infinity;
  private frame = 0;
  private night = false;
  private phase = 0;
  constructor(private ctx: CanvasRenderingContext2D) {}

  private start() {
    if (this.frame) return;
    const canvas = this.ctx.canvas;
    const size = Math.min(1440, Math.ceil(canvas.clientWidth * Math.min(devicePixelRatio || 1, 2)));
    if (!size) return;
    if (canvas.width !== size) canvas.width = canvas.height = size;
    this.ctx.setTransform(size/1000,0,0,size/1000,0,0);
    this.night = document.documentElement.dataset.theme === 'night';
    this.frame = requestAnimationFrame(this.paint);
  }

  pass(x: number, y: number) {
    const birth = performance.now();
    const dx = this.last ? x-this.last.x : 0, dy = this.last ? y-this.last.y : 0;
    const distance = Math.hypot(dx,dy);
    if (this.last && distance < 7) return;
    if (!this.last || birth - (this.rings.at(-1)?.birth ?? 0) > 190) {
      this.rings.push({x,y,birth,strength:.32});
    }
    const steps = Math.min(7,1+Math.floor(distance/9));
    for (let i=0; i<steps; i++) {
      const f = i/steps;
      this.sparks.push({x:x-dx*f,y:y-dy*f,birth,dx:(Math.random()-.5)*32,dy:-(12+Math.random()*28),size:1+Math.random()*3.4});
    }
    this.last = {x,y};
    this.start();
  }
  leave() { this.last = null; }
  summon(x: number,y: number) {
    this.burst = performance.now();
    this.phase = Math.atan2(y-472,x-500);
    this.rings = [0,165,335].map(delay => ({x,y,birth:this.burst+delay,strength:1}));
    for (let i=0;i<48;i++) {
      const angle = i*2.4, reach = 40 + Math.random()*180;
      this.sparks.push({x,y,birth:this.burst,dx:Math.cos(angle)*reach,dy:Math.sin(angle)*reach,size:1+Math.random()*4});
    }
    this.start();
  }

  private paint = (now: number) => {
    const c = this.ctx;
    c.clearRect(0,0,1000,1000);
    this.rings = this.rings.slice(-9).filter(r => now-r.birth < 1500);
    for (const {x,y,birth,strength} of this.rings) {
      const t = (now-birth)/1500;
      if (t <= 0) continue;
      const radius = strength * (18 + 305*(1-(1-t)**2));
      c.globalAlpha = (1-t)**1.6 * Math.min(1,t*12) * (.44 + strength*.45);
      c.beginPath();
      c.ellipse(x,y,radius,.79*radius,-.14,.12,5.99);
      c.lineWidth = 1.7;
      c.strokeStyle = this.night ? '#b4eeff' : '#327ba6';
      c.stroke();
      c.beginPath();
      c.ellipse(x,y,radius-2,.79*radius-2,-.14,1.34,4.6);
      c.strokeStyle = '#fff5d0';
      c.lineWidth = 3;
      c.stroke();
    }
    this.sparks = this.sparks.slice(-120).filter(s => now-s.birth < 940);
    for (const s of this.sparks) {
      const t = Math.max(0,(now-s.birth)/940), f = 1-(1-t)**3;
      const x = s.x+s.dx*f+Math.sin(8*t+s.x)*8*t, y = s.y+s.dy*f+22*t*t;
      c.beginPath();
      c.globalAlpha = .86*(1-t);
      c.fillStyle = s.size>3.2 ? (this.night ? '#ffe1a0' : '#af8045') : (this.night ? '#ade6ff' : '#175486');
      c.ellipse(x,y,s.size*.68,s.size*(1.7-t),s.x,0,tau);
      c.fill();
    }
    const t = Math.max(0,(now-this.burst)/3000);
    if (t >= 0 && t < 1) {
      for (const side of [-1,1]) {
        const progress = t*(1.52-.52*t);
        const angle = this.phase + side*(.11+progress*4.92);
        const r = 417 + side*29 + 12*Math.sin(16*t+side);
        const alpha = Math.min(1,t*9,(1-t)*4);
        c.globalAlpha = alpha*.72;
        for (let j=0;j<3;j++) {
          c.beginPath();
          c.arc(500,472,r+j*6,angle-side*(.48+j*.16),angle-side*.08,side<0);
          c.lineWidth = j===0 ? 2 : .8;
          c.strokeStyle = j===1 ? '#fff0cc' : side<0 ? '#bb8b4f' : '#599ac0';
          c.stroke();
        }
        c.save();
        c.translate(500+Math.cos(angle)*r,472+Math.sin(angle)*r);
        c.rotate(angle+side*Math.PI/2);
        c.scale(1,side);
        c.globalAlpha = alpha;
        this.koi(t*26+side,side<0);
        c.restore();
      }
    }
    c.globalAlpha = 1;
    if (this.sparks.length || this.rings.length || t<1) this.frame = requestAnimationFrame(this.paint);
    else this.frame = 0;
  };

  // 尾柄和两片尾鳍的摆动有相位差，胸鳍与尾鳍反向摆动。
  private koi(beat:number, gold:boolean) {
    const c = this.ctx;
    const tail = Math.sin(beat)*13, fin = Math.sin(beat-1.24)*27, wing = Math.cos(beat)*6;
    const dark = gold ? '#875132' : '#0a365f', mid = gold ? '#d0944d' : '#3685bd';
    c.lineWidth = 1.3;
    c.strokeStyle = dark;
    c.fillStyle = gold ? '#edc78ac9' : '#9cc9e8c9';
    for(const d of [-1,1]) {
      c.beginPath();
      c.moveTo(-35,tail);
      c.bezierCurveTo(-54,tail+d*13,-58,fin+d*19,-78,fin+d*20);
      c.quadraticCurveTo(-69,fin+d*4,-49,tail);
      c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(9,d*9);
      c.quadraticCurveTo(2,d*25,-17+wing,d*28);
      c.quadraticCurveTo(-18,d*14,-5,d*8);
      c.fill(); c.stroke();
    }
    const wash = c.createLinearGradient(0,-15,0,15);
    wash.addColorStop(0,dark);wash.addColorStop(.3,mid);wash.addColorStop(.61,'#fff9e3');wash.addColorStop(1,mid);
    c.fillStyle = wash;
    c.beginPath();
    c.moveTo(36,0);
    c.bezierCurveTo(32,-18,6,-19,-12,-11);
    c.bezierCurveTo(-22,-8,-32,tail-3,-47,tail-3);
    c.lineTo(-49,tail+3);
    c.bezierCurveTo(-33,tail+3,-21,7,-12,11);
    c.bezierCurveTo(10,19,31,18,36,0);
    c.fill(); c.stroke();
    c.fillStyle = mid;
    c.beginPath(); c.ellipse(17,0,9,11,.35,0,tau); c.ellipse(-6,1,7,6,0,0,tau); c.fill();
    for (const d of [-1,1]) {
      c.fillStyle = dark;
      c.beginPath(); c.arc(26,d*8,2.2,0,tau); c.fill();
      c.beginPath(); c.moveTo(33,d*3);c.quadraticCurveTo(41,d*7,38,d*15);c.stroke();
    }
  }
  destroy() { cancelAnimationFrame(this.frame); this.frame = 0; }
}
