/**
 * 全站共用的水墨底：一幅预先烘焙的山水长卷，加上一层实时流体墨迹。
 * 山水只在尺寸变化时绘制一次，逐帧只做合成与流体，普通显卡也能稳住帧率。
 */
export const PAN_MAX = 1.5;
const WIDE = 1 + PAN_MAX;

// 仅在本地选择渲染路径。浏览器未提供硬件信息时，仍使用完整效果。
function softwareRenderer(gl: WebGL2RenderingContext) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
  return /swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render|\bwarp\b/i.test(name);
}

const VERT = `#version 300 es
in vec2 p; out vec2 v; void main(){ v = p*.5+.5; gl_Position = vec4(p,0.,1.); }`;

const HEAD = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 v; out vec4 o;`;

const NOISE = `
float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
float h2(vec2 q){ vec3 a=fract(vec3(q.xyx)*.1031); a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); }
float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(h1(i),h1(i+1.),f); }
float n2(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 x){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n2(x); x=x*2.03+17.7; a*=.5; } return s; }`;

// R 墨色  G 月轮  B 纸纹  A 月晕
const BAKE = `${HEAD}
uniform float aspect;
${NOISE}
float ridge(float x){ float a=.5,s=0.; for(int i=0;i<6;i++){ float n=1.-abs(2.*n1(x)-1.); s+=a*n*n; x=x*2.07+3.1; a*=.47; } return s; }
void main(){
  float x=(1.-v.x)*${WIDE.toFixed(2)}*aspect, y=v.y;
  float ink=0.;
  vec2 mp=vec2(x-min(.92,aspect*.52),y-.665);
  float md=length(mp), disc=smoothstep(.0925,.0895,md+.002*n1(atan(mp.y,mp.x)*6.));
  float cloud=fbm(vec2(x*2.2,y*5.)+4.);
  ink+=exp(-md*md*9.)*(.05+.26*smoothstep(.3,.75,cloud));
  for(int i=0;i<5;i++){
    float f=float(i)/4., s=float(i)*13.7;
    float env=mix(.38,1.,smoothstep(.3,.95,x+.12*f))*(.62+.55*n1(x*.9+s));
    float r=mix(.25,-.03,f)+mix(.40,.30,f)*env*ridge(x*mix(.95,.8,f)+s+2.3);
    r+=.010*(fbm(vec2(x*26.,s))-.5)*(1.+f);
    float d=r-y, inside=smoothstep(-.001,.003,d);
    float tone=mix(.17,.78,f*f*.6+f*.4);
    float cun=fbm(vec2(x*19.+d*16.,y*30.-x*9.)+s);
    float wash=exp(-max(d,0.)*mix(12.,7.5,f))*mix(.5,1.35,cun);
    float stroke=smoothstep(.52,.72,fbm(vec2(x*46.+d*52.,d*13.)+s*2.))*exp(-max(d,0.)*9.)*.42*f;
    float rim=exp(-abs(d-.0015)*420.)*smoothstep(.28,.6,n1(x*31.+s))*.55;
    ink=ink*(1.-inside*mix(.72,.96,f))+inside*tone*(wash+stroke)+rim*tone;
  }
  // 山脚留白，云气从谷底漫上来
  ink*=mix(.12,1.,smoothstep(.0,.2,y+.10*fbm(vec2(x*2.4,y*4.))-.03));
  float fiber=fbm(vec2(x*210.,y*210.))*.55+n2(vec2(x*520.,y*34.))*.22+n2(vec2(x*30.,y*560.))*.23;
  o=vec4(clamp(ink,0.,1.),disc,fiber,exp(-md*4.2));
}`;

const COMPOSE = `${HEAD}
uniform sampler2D scene,dye,vel; uniform vec2 texel; uniform float pan,fade,night,time,aspect;
${NOISE}
void main(){
  vec2 w=texture(vel,v).xy*texel;
  vec2 s=vec2((${WIDE.toFixed(2)}-1.-pan+v.x)/${WIDE.toFixed(2)},v.y);
  s-=clamp(w*.05,-.012,.012)*vec2(1./${WIDE.toFixed(2)},1.);
  vec4 sc=texture(scene,s); float fib=sc.b;
  float x=(1.-s.x)*${WIDE.toFixed(2)}*aspect;
  float m=n2(vec2(x*1.5-time*.035,v.y*4.5+time*.012))*.65+n2(vec2(x*3.4+time*.05,v.y*9.))*.35;
  float mist=smoothstep(.42,.86,m)*smoothstep(.62,.30,v.y);
  float moon=smoothstep(.55,.95,fade), ink=sc.r*(1.-.62*mist)*(1.-sc.g*moon)*fade;
  vec2 d=texture(dye,v).rg;
  float gx=texture(dye,v+vec2(texel.x,0.)).r-texture(dye,v-vec2(texel.x,0.)).r;
  float gy=texture(dye,v+vec2(0.,texel.y)).r-texture(dye,v-vec2(0.,texel.y)).r;
  float body=1.-exp(-d.r*1.5);
  float wet=clamp(body*.82+min(length(vec2(gx,gy))*1.1,.22),0.,.92)*(.72+.56*fib);
  float pk=(1.-exp(-d.g*1.8))*(.7+.5*fib);

  vec3 paper=vec3(.945,.937,.906)-(fib-.5)*.055;
  vec3 day=mix(paper,vec3(.978,.970,.938),sc.g*moon*.8);
  day=mix(day,vec3(.145,.220,.195),clamp(ink,0.,.95));
  day=mix(day,vec3(.862,.520,.590),pk*.72);
  day=mix(day,vec3(.080,.098,.112),wet);

  vec3 sky=mix(vec3(.113,.178,.177),vec3(.059,.096,.105),smoothstep(.12,.95,v.y));
  sky+=vec3(.20,.205,.18)*sc.a*sc.a*moon*.85+(fib-.5)*.022;
  vec3 ngt=mix(sky,vec3(.028,.040,.050),clamp(ink*1.35,0.,.94));
  ngt=mix(ngt,vec3(.945,.925,.855)-(fib-.5)*.12,sc.g*moon);
  ngt+=vec3(.05,.066,.07)*mist*fade;
  ngt=mix(ngt,vec3(.780,.420,.510),pk*.62);
  ngt=mix(ngt,vec3(.700,.755,.760),wet*.46);
  o=vec4(mix(day,ngt,night),1.);
}`;

const SPLAT = `${HEAD} uniform vec2 at; uniform vec3 val; uniform float aspect,radius;
void main(){ vec2 d=v-at; d.x*=aspect; o=vec4(exp(-dot(d,d)/radius)*val,0.); }`;
const ADVECT = `${HEAD} uniform sampler2D vel,src; uniform vec2 texel; uniform float dt,decay;
void main(){ o=texture(src,v-dt*texture(vel,v).xy*texel)/(1.+decay*dt); }`;
const CURL = `${HEAD} uniform sampler2D vel; uniform vec2 texel;
void main(){ float l=texture(vel,v-vec2(texel.x,0.)).y,r=texture(vel,v+vec2(texel.x,0.)).y,b=texture(vel,v-vec2(0.,texel.y)).x,t=texture(vel,v+vec2(0.,texel.y)).x; o=vec4(.5*(r-l-t+b),0.,0.,1.); }`;
const VORT = `${HEAD} uniform sampler2D vel,curl; uniform vec2 texel; uniform float dt;
void main(){ float l=texture(curl,v-vec2(texel.x,0.)).x,r=texture(curl,v+vec2(texel.x,0.)).x,b=texture(curl,v-vec2(0.,texel.y)).x,t=texture(curl,v+vec2(0.,texel.y)).x,c=texture(curl,v).x;
  vec2 f=.5*vec2(abs(t)-abs(b),abs(r)-abs(l)); f/=length(f)+1e-4; f*=14.*c*vec2(1.,-1.); o=vec4(clamp(texture(vel,v).xy+f*dt,-900.,900.),0.,1.); }`;
const DIV = `${HEAD} uniform sampler2D vel; uniform vec2 texel;
void main(){ float l=texture(vel,v-vec2(texel.x,0.)).x,r=texture(vel,v+vec2(texel.x,0.)).x,b=texture(vel,v-vec2(0.,texel.y)).y,t=texture(vel,v+vec2(0.,texel.y)).y; o=vec4(.5*(r-l+t-b),0.,0.,1.); }`;
const PRESS = `${HEAD} uniform sampler2D prs,dvg; uniform vec2 texel;
void main(){ float l=texture(prs,v-vec2(texel.x,0.)).x,r=texture(prs,v+vec2(texel.x,0.)).x,b=texture(prs,v-vec2(0.,texel.y)).x,t=texture(prs,v+vec2(0.,texel.y)).x; o=vec4((l+r+b+t-texture(dvg,v).x)*.25,0.,0.,1.); }`;
const GRAD = `${HEAD} uniform sampler2D prs,vel; uniform vec2 texel;
void main(){ float l=texture(prs,v-vec2(texel.x,0.)).x,r=texture(prs,v+vec2(texel.x,0.)).x,b=texture(prs,v-vec2(0.,texel.y)).x,t=texture(prs,v+vec2(0.,texel.y)).x; o=vec4(texture(vel,v).xy-.5*vec2(r-l,t-b),0.,1.); }`;

type Target = { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number };
type Pair = { a: Target; b: Target };
type Prog = { id: WebGLProgram; loc: Map<string, WebGLUniformLocation | null> };
type Uniforms = Record<string, number | number[] | Target>;

export class InkScene {
  readonly software: boolean;
  private gl: WebGL2RenderingContext;
  private prog: Record<string, Prog> = {};
  private scene!: Target;
  private vel!: Pair;
  private dye!: Pair;
  private prs!: Pair;
  private curl!: Target;
  private dvg!: Target;
  private raf = 0;
  private last = 0;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private wetUntil = 0;
  private simulated = 0;
  private composed = 0;
  private pendingPointer: PointerEvent | null = null;
  private viewportWidth = 0;
  private viewportHeight = 0;
  private night: number;
  private nightTo: number;
  private view = { pan: 0, fade: 1 };
  private shown = { pan: 0, fade: 1 };
  private pointer = { x: -1, y: -1 };
  private aspect = 1;
  private cover: Element | null;

  /** 不支持 WebGL2 或浮点渲染时返回 null，页面退回纯色纸面。 */
  static create(canvas: HTMLCanvasElement, night: boolean) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null;
    try { return new InkScene(canvas, gl, night); } catch (e) { console.warn('水墨背景未能启用', e); return null; }
  }

  private constructor(private canvas: HTMLCanvasElement, gl: WebGL2RenderingContext, night: boolean) {
    this.gl = gl;
    this.software = softwareRenderer(gl);
    this.cover = document.querySelector('.ink-opening');
    this.night = this.nightTo = night ? 1 : 0;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const sources = { bake: BAKE, compose: COMPOSE, splat: SPLAT, advect: ADVECT, curl: CURL, vort: VORT, div: DIV, press: PRESS, grad: GRAD };
    for (const [k, src] of Object.entries(sources)) this.prog[k] = this.compile(src);
    this.resize();
    window.addEventListener('resize', this.onResize);
    window.addEventListener('pointermove', this.onMove, { passive: true });
    window.addEventListener('pointerdown', this.onDown, { passive: true });
    this.wake();
  }

  private wake() {
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.resizeTimer);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerdown', this.onDown);
    this.freeTargets();
    for (const p of Object.values(this.prog)) this.gl.deleteProgram(p.id);
  }

  setNight(on: boolean, instant = false) {
    this.nightTo = on ? 1 : 0;
    if (instant) { this.night = this.nightTo; this.compose(performance.now()); }
    else this.wake();
  }
  setView(v: Partial<{ pan: number; fade: number }>) {
    Object.assign(this.view, v);
    this.wake();
  }

  /** 落一滴墨。坐标为视口像素。 */
  drop(px: number, py: number, { ink = 0, pink = 0, radius = 0.0012, vx = 0, vy = 0 } = {}) {
    const at = [px / innerWidth, 1 - py / innerHeight];
    const { gl, aspect } = this;
    // 在高斯墨点周围直接相加。矩形外的贡献小于峰值的 0.001%，无需复制整张浓度图。
    const reach = Math.sqrt(12 * radius);
    const add = (target: Target, x: number, y: number) => {
      const { w, h } = target;
      gl.scissor(Math.floor((at[0] - reach / aspect) * w), Math.floor((at[1] - reach) * h),
        Math.ceil(2 * reach * w / aspect) + 1, Math.ceil(2 * reach * h) + 1);
      this.draw('splat', target, { at, aspect, radius, val: [x, y, 0] });
    };
    gl.enable(gl.SCISSOR_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    if (vx || vy) add(this.vel.a, vx, vy);
    if (ink || pink) add(this.dye.a, ink, pink);
    gl.disable(gl.BLEND);
    gl.disable(gl.SCISSOR_TEST);
    const now = performance.now();
    if (now > this.wetUntil) this.simulated = now - 17;
    this.wetUntil = now + 9000;
    this.wake();
  }

  /** 墨滴入水，四下散开。 */
  bloom(px: number, py: number, { ink = 0, pink = 0, size = 1 } = {}) {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.4 * Math.sin(i * 7.3);
      const r = (10 + 9 * (i % 3)) * size;
      this.drop(px + Math.cos(a) * r, py + Math.sin(a) * r, {
        ink: ink / 5, pink: pink / 5, radius: 0.0007 * size, vx: Math.cos(a) * 170 * size, vy: -Math.sin(a) * 170 * size,
      });
    }
  }

  private resizeTimer = 0;
  private onResize = () => {
    clearTimeout(this.resizeTimer);
    // 手机地址栏收放会频繁触发，宽度没变就不重画山水。
    this.resizeTimer = window.setTimeout(() => {
      const barOnly = innerWidth === this.viewportWidth && matchMedia('(pointer: coarse)').matches &&
        Math.abs(innerHeight - this.viewportHeight) < this.viewportHeight * .23;
      if (!barOnly && (innerWidth !== this.viewportWidth || innerHeight !== this.viewportHeight)) this.resize();
    }, 160);
  };
  private onMove = (e: PointerEvent) => {
    if (this.reduced || document.hidden || this.cover?.isConnected || e.pointerType === 'touch') return;
    if (this.pointer.x < 0) this.pointer = { x: e.clientX, y: e.clientY };
    this.pendingPointer = e;
  };
  private stroke(e: PointerEvent) {
    const { x, y } = this.pointer;
    this.pointer = { x: e.clientX, y: e.clientY };
    const dx = e.clientX - x, dy = e.clientY - y, dist = Math.hypot(dx, dy);
    if (dist < 1 || dist > 500) return;
    const steps = Math.min(6, Math.ceil(dist / 14));
    const speed = Math.min(1, dist / 46);
    for (let i = 1; i <= steps; i++) {
      this.drop(x + (dx * i) / steps, y + (dy * i) / steps, {
        ink: (0.05 + 0.085 * speed) * (4 / (steps + 3)), radius: 0.00011 + 0.00022 * speed, vx: dx * 3.4, vy: -dy * 3.4,
      });
    }
  }
  private onDown = (e: PointerEvent) => {
    if (this.reduced || this.cover?.isConnected) return;
    if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
    this.bloom(e.clientX, e.clientY, { pink: 1.5, size: 1 });
  };

  private compile(frag: string): Prog {
    const { gl } = this;
    const id = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      gl.attachShader(id, s);
      gl.deleteShader(s);
    }
    gl.bindAttribLocation(id, 0, 'p');
    gl.linkProgram(id);
    if (!gl.getProgramParameter(id, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(id) ?? 'link');
    return { id, loc: new Map() };
  }

  private target(w: number, h: number, channels: 1 | 2 | 4): Target {
    const { gl } = this;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    const format = channels === 1 ? gl.RED : channels === 2 ? gl.RG : gl.RGBA;
    const storage = channels === 1 ? gl.R16F : channels === 2 ? gl.RG16F : gl.RGBA8;
    gl.texImage2D(gl.TEXTURE_2D, 0, storage, w, h, 0, format, channels === 4 ? gl.UNSIGNED_BYTE : gl.HALF_FLOAT, null);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer');
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fbo, w, h };
  }

  private freeTargets() {
    if (!this.scene) return;
    for (const t of [this.scene, this.curl, this.dvg, this.vel.a, this.vel.b, this.dye.a, this.dye.b, this.prs.a, this.prs.b]) {
      this.gl.deleteTexture(t.tex);
      this.gl.deleteFramebuffer(t.fbo);
    }
  }

  private resize() {
    const { gl, canvas } = this;
    this.viewportWidth = innerWidth;
    this.viewportHeight = innerHeight;
    const budget = this.software ? 540_000 : 2_400_000;
    const dpr = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(budget / (innerWidth * innerHeight)));
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
    this.aspect = innerWidth / innerHeight;
    this.freeTargets();
    const k = Math.min(1, Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)) / (canvas.width * WIDE));
    this.scene = this.target(Math.round(canvas.width * WIDE * k), Math.round(canvas.height * k), 4);
    const size = (n: number): [number, number] => (this.aspect > 1 ? [Math.round(n * this.aspect), n] : [n, Math.round(n / this.aspect)]);
    const [sw, sh] = size(this.software ? 108 : 144);
    const [dw, dh] = size(innerWidth < 800 || this.software ? 360 : 512);
    const pair = (w: number, h: number, n: 1 | 2): Pair => ({ a: this.target(w, h, n), b: this.target(w, h, n) });
    this.vel = pair(sw, sh, 2);
    this.prs = pair(sw, sh, 1);
    this.dye = pair(dw, dh, 2);
    this.curl = this.target(sw, sh, 1);
    this.dvg = this.target(sw, sh, 1);
    this.draw('bake', this.scene, { aspect: this.aspect });
    this.compose(performance.now());
  }

  private draw(name: string, to: Target | null, uniforms: Uniforms) {
    const { gl } = this;
    const p = this.prog[name];
    gl.useProgram(p.id);
    let unit = 0;
    for (const [k, val] of Object.entries(uniforms)) {
      if (!p.loc.has(k)) p.loc.set(k, gl.getUniformLocation(p.id, k));
      const loc = p.loc.get(k)!;
      if (typeof val === 'number') gl.uniform1f(loc, val);
      else if (Array.isArray(val)) val.length === 2 ? gl.uniform2fv(loc, val) : gl.uniform3fv(loc, val);
      else { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, val.tex); gl.uniform1i(loc, unit++); }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.fbo ?? null);
    gl.viewport(0, 0, to?.w ?? this.canvas.width, to?.h ?? this.canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  private pass(name: string, pair: Pair, uniforms: Uniforms, key = 'src') {
    this.draw(name, pair.b, { [key]: pair.a, ...uniforms });
    [pair.a, pair.b] = [pair.b, pair.a];
  }

  private simulate(dt: number) {
    const { vel, dye, prs, curl, dvg } = this;
    const texel = [1 / vel.a.w, 1 / vel.a.h];
    this.draw('curl', curl, { vel: vel.a, texel });
    this.pass('vort', vel, { curl, texel, dt }, 'vel');
    this.draw('div', dvg, { vel: vel.a, texel });
    for (let i = 0; i < 10; i++) this.pass('press', prs, { dvg, texel }, 'prs');
    this.pass('grad', vel, { prs: prs.a, texel }, 'vel');
    this.pass('advect', vel, { vel: vel.a, texel, dt, decay: 1.7 });
    this.pass('advect', dye, { vel: vel.a, texel, dt, decay: 0.62 });
  }

  private compose(now: number) {
    this.composed = now;
    this.draw('compose', null, {
      scene: this.scene, dye: this.dye.a, vel: this.vel.a, texel: [1 / this.dye.a.w, 1 / this.dye.a.h],
      pan: this.shown.pan, fade: this.shown.fade, night: this.night, time: (now / 1000) % 3600, aspect: this.aspect,
    });
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (!this.reduced) this.wake();
    // 开屏已自行计算水流，首页只保留首帧山水。开始淡出时提前恢复。
    if (this.cover) {
      if (this.cover.isConnected && !this.cover.classList.contains('opening-fading')) return;
      this.cover = null;
    }
    const dt = Math.min(0.033, (now - this.last) / 1000);
    this.last = now;
    const { shown, view } = this;
    const moving = shown.pan !== view.pan || Math.abs(shown.fade - view.fade) + Math.abs(this.night - this.nightTo) > 0.0005;
    shown.pan = view.pan;
    if (this.reduced) {
      shown.fade = view.fade;
      this.night = this.nightTo;
      if (moving) this.compose(now);
      return;
    }
    shown.fade += (view.fade - shown.fade) * Math.min(1, dt * 6);
    this.night += (this.nightTo - this.night) * Math.min(1, dt * 7);
    if (document.hidden) return;
    // 一帧只处理一次输入，按路径补点。横卷位置跟随显示帧，流体和远处的雾独立计时。
    const input = this.pendingPointer;
    this.pendingPointer = null;
    if (input) this.stroke(input);
    const elapsed = now - this.simulated;
    const step = now < this.wetUntil && elapsed >= (input ? 15 : 32);
    if (step) {
      this.simulate(Math.min(.05, elapsed / 1000));
      this.simulated = now;
    }
    if (moving || step || input || now - this.composed >= 80) this.compose(now);
  };
}

