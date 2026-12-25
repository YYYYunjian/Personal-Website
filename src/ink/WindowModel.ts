import * as T from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import lightURL from './window-light.bin?url';

// 预先烘焙原 RoomEnvironment 的中性反射。按粗糙度排列四层，每层六个面，
// 每个像素只存一个半精度亮度。多个窗户复用解码结果，GPU 纹理随各自的场景释放。
async function loadLight() {
  const response = await fetch(lightURL);
  if (!response.ok) throw new Error('木窗环境贴图不可用');
  const values = new Uint16Array(await response.arrayBuffer());
  const faces = Array.from({ length: 6 }, () => ({
    width: 64, height: 64, mipmaps: [] as T.CompressedTextureMipmap[],
  }));
  let offset = 0;
  for (const size of [64, 32, 16, 8]) {
    for (const face of faces) {
      const data = new Uint16Array(size * size * 4);
      for (let i = 0; i < data.length; i += 4) {
        data[i] = data[i+1] = data[i+2] = values[offset++];
        data[i+3] = 0x3c00; // 1.0
      }
      face.mipmaps.push({ data, width: size, height: size });
    }
  }
  if (offset !== values.length) throw new Error('木窗环境贴图尺寸错误');
  return faces;
}
let light: ReturnType<typeof loadLight> | undefined;

export type WindowSpec = { d: string; ratio: number; src: string };
const ease = (v: number) => { const t = T.MathUtils.clamp(v, 0, 1); return t*t*(3-2*t); };

function polygon(points: T.Vector2[], sx = 1, sy = sx) {
  return points.map(p => new T.Vector2(p.x*sx, p.y*sy));
}

function half(points: T.Vector2[], side: number, seam = 0) {
  const output: T.Vector2[] = [];
  const inside = (p: T.Vector2) => p.x*side >= seam;
  points.forEach((b, i) => {
    const a = points[(i+points.length-1)%points.length];
    if (inside(a) !== inside(b)) {
      const t = (side*seam-a.x)/(b.x-a.x);
      output.push(new T.Vector2(side*seam, a.y+(b.y-a.y)*t));
    }
    if (inside(b)) output.push(b.clone());
  });
  return output;
}

function shape(points: T.Vector2[], hole?: T.Vector2[]) {
  const s = new T.Shape(points);
  if (hole) s.holes.push(new T.Path(hole));
  return s;
}

/** 每个可见作品一个按需绘制的三维场景，窗扇围绕实际铰链轴旋转。 */
export class WindowModel {
  private renderer: T.WebGLRenderer;
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(30, 1, .1, 40);
  private rig = new T.Group();
  private left = new T.Group();
  private right = new T.Group();
  private geometries = new Set<T.BufferGeometry>();
  private materials = new Set<T.Material>();
  private textures = new Set<T.Texture>();
  private windowMaterials: T.MeshPhysicalMaterial[] = [];
  private windowParts: T.Mesh[] = [];
  private key = new T.DirectionalLight();
  private fill = new T.DirectionalLight();
  private sky = new T.HemisphereLight();
  private artUniform = { value: 0 };
  private origin = { value: new T.Vector2(.5, .5) };
  private ro?: ResizeObserver;
  private alive = true;
  private raf = 0;
  private last = 0;
  private amount = 0;
  private target = 0;
  private look = new T.Vector2();
  private tilt = new T.Vector2();
  private lightTarget = new T.Vector2();
  private still = false;
  private visible = true;
  private w: number;
  private h: number;
  private span = 1.34;
  private readonly openAngle = T.MathUtils.degToRad(92);
  private assetsPending = 0;
  private presented = false;

  constructor(private canvas: HTMLCanvasElement, private spec: WindowSpec, private ready: () => void, private fail: () => void) {
    this.w = 2.6;
    this.h = this.w/spec.ratio;
    this.renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    try {
      this.build();
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  private build() {
    const { canvas, spec } = this;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.7));
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = .96;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.assetsPending++;
    light ??= loadLight();
    light.then(faces => {
      if (!this.alive) return;
      const texture = new T.CompressedCubeTexture(faces, undefined, T.HalfFloatType);
      texture.isPMREMTexture = true;
      texture.colorSpace = T.LinearSRGBColorSpace;
      texture.needsUpdate = true;
      this.textures.add(texture);
      this.scene.environment = texture;
      this.scene.environmentIntensity = .24;
    }, () => { light = undefined; }).then(() => {
      // 贴图下载和着色器编译期间继续显示可交互的窗扇。
      if (this.alive) return this.renderer.compileAsync(this.scene, this.camera);
    }).then(() => {
      this.assetsPending--;
      this.wake();
    }).catch(() => { if (this.alive) this.fail(); });
    this.scene.add(this.rig);
    this.key.position.set(-3.6, 5, 7);
    this.key.castShadow = true;
    const shadowSize = innerWidth < 800 ? 512 : 768;
    this.key.shadow.mapSize.set(shadowSize, shadowSize);
    const bound = Math.max(this.w, this.h)*.85;
    Object.assign(this.key.shadow.camera, { left: -bound, right: bound, top: bound, bottom: -bound, near: .1, far: 18 });
    this.key.shadow.bias = -.00025;
    this.key.shadow.normalBias = .008;
    this.key.shadow.radius = 3.2 * shadowSize / 1024;
    this.fill.position.set(3, .4, 5);
    this.scene.add(this.key, this.fill, this.sky);
    this.night(document.documentElement.dataset.theme === 'night');

    const path = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${spec.d}" /></svg>`);
    const source = path.paths[0].toShapes()[0];
    // 横幅只有四段很短的角弧，月洞和海棠窗则保留更多采样点。
    const points = source.getPoints(spec.ratio === 16/9 ? 8 : 28).map(p => new T.Vector2((p.x-.5)*this.w, (.5-p.y)*this.h));
    if (points[0].distanceTo(points.at(-1)!) < .00001) points.pop();
    const wood = this.wood(), cross = this.materialOf(wood.clone());
    for (const key of ['map', 'normalMap', 'roughnessMap'] as const) {
      const texture = wood[key]!.clone();
      texture.rotation = Math.PI * .5;
      this.textures.add(texture);
      cross[key] = texture;
    }
    const dark = this.material({ color: '#332b24', roughness: .69 });
    const brass = this.material({ color: '#bca16d', metalness: .78, roughness: .36, envMapIntensity: .7 });
    const aged = this.material({ color: '#776044', metalness: .72, roughness: .49 });
    const board = this.material({ color: '#c9bea8', roughness: .85, clearcoat: .08 });

    // 背板、倒角与内凹的画面均有实际厚度。
    this.solid(points, .098, board, this.rig, -.09, .011);
    this.solid(polygon(points, 1.023), .08, dark, this.rig, -.105, .012);
    const lip = this.ring(polygon(points, 1.013), polygon(points, .988), .019, brass, this.rig, .008, .0025);
    lip.castShadow = false;
    this.art(points);

    // 固定窗套采用三层线脚，嵌入窄黄铜线，留下真正的接缝阴影。
    const outer = this.ring(polygon(points, 1.022), polygon(points, .97), .092, wood, this.rig, .049, .007);
    const mould = this.ring(polygon(points, 1.006), polygon(points, .994), .022, cross, this.rig, .142, .003);
    const inlay = this.ring(polygon(points, .986), polygon(points, .98), .009, aged, this.rig, .146, .001);
    this.windowParts.push(outer, mould, inlay);

    const metal = this.materialOf(brass.clone());
    this.windowMaterials.push(wood, cross, aged, metal);
    this.rig.add(this.left, this.right);
    for (const side of [-1, 1]) {
      const door = side < 0 ? this.left : this.right;
      const outside = half(polygon(points, .961), side, .009);
      const inside = half(polygon(points, .901), side, .044);
      // 铰链轴取自每种窗形的真实边缘，弧面上的固定片也能落在框上。
      const hingeY = this.h*.135;
      const section = this.clipLine(new T.Vector2(0, hingeY), new T.Vector2(side*this.w, hingeY), outside);
      const pivot = section[0][1].x + side*.01;
      // 合页在窗扇前表面，关窗时木框凹在转轴后方。
      door.position.set(pivot, 0, .204);
      const leaf = this.ring(outside, inside, .049, wood, door, -.054, .005);
      leaf.position.x = -pivot;
      this.windowParts.push(leaf);

      // 窗棂逐段裁切到同一扇轮廓，榫接处不会伸出窗套。
      const bars: T.Matrix4[] = [];
      const bar = (a: T.Vector2, b: T.Vector2, wide: number) => {
        const pieces = this.clipLine(a, b, inside);
        pieces.forEach(([p, q]) => {
          const delta = q.clone().sub(p);
          if (delta.length() < .006) return;
          bars.push(new T.Matrix4()
            .makeRotationZ(Math.atan2(delta.y, delta.x))
            .scale(new T.Vector3(delta.length()+.005, wide, .026))
            .setPosition((p.x+q.x)*.5-pivot, (p.y+q.y)*.5, -.028));
        });
      };
      // 留空画心，镜像的回纹与四角横竖棂咬合。
      const corner = new T.Vector2(this.w*.277, this.h*.284);
      const unit = Math.min(this.w, this.h)*.028;
      const join = (x: number, y: number) => new T.Vector2(side*x, y);
      bar(join(corner.x, -this.h), join(corner.x, this.h), .02);
      for (const y of [-1, 1]) {
        bar(join(0, y*corner.y), join(this.w, y*corner.y), .02);
        const motif = [[0, -1],[-1,-1],[-1,0],[-1,1],[-3,1],[-3,3],[0,3],[0,2],[-2,2]]
          .map(([u,v]) => join(corner.x+u*unit, y*(corner.y+v*unit)));
        for (let k = 1; k < motif.length; k++) bar(motif[k-1], motif[k], .014);
        bar(join(corner.x+unit, y*corner.y), join(corner.x+unit, y*(corner.y-2*unit)), .014);
        bar(join(corner.x+unit, y*(corner.y-2*unit)), join(corner.x, y*(corner.y-2*unit)), .014);
      }

      const lattice = new T.InstancedMesh(this.geometry(new RoundedBoxGeometry(1, 1, 1, 1, .09)), cross, bars.length);
      bars.forEach((matrix, i) => lattice.setMatrixAt(i, matrix));
      lattice.receiveShadow = true;
      door.add(lattice);
      this.windowParts.push(lattice);

      // 黄铜拉环、背片与铆钉随窗扇一起转动。
      const plate = this.mesh(this.geometry(new RoundedBoxGeometry(.039,.1,.01,2,.004)), aged, door);
      plate.position.set(side*.027-pivot,-.017,.005);
      const handle = this.mesh(this.geometry(new T.TorusGeometry(.03,.0055,12,32)), metal, door);
      handle.scale.x = .76;
      handle.position.set(side*.027-pivot,-.03,.02);
      this.windowParts.push(plate,handle);
      for (const yy of [-.055,0,.022]) {
        const rivet = this.mesh(this.geometry(new T.SphereGeometry(yy === 0 ? .011 : .0058,12,8)), metal, door);
        rivet.position.set(side*.027-pivot,yy,.011);
        this.windowParts.push(rivet);
      }
      for (const y of [-hingeY,hingeY]) {
        for (let k = 0; k < 3; k++) {
          const hinge = this.mesh(this.geometry(new T.CylinderGeometry(.013,.013,.031,12)), k===1?metal:aged, door);
          hinge.position.set(0, y+(k-1)*.032,0);
          this.windowParts.push(hinge);
        }
        const strap = this.mesh(this.geometry(new RoundedBoxGeometry(.056,.026,.009,1,.004)), aged, door);
        strap.position.set(-side*.022,y,0);
        this.windowParts.push(strap);
      }
    }
    this.windowMaterials.forEach(m => { m.transparent = true; });

    this.contactShadow();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement!);
    canvas.addEventListener('webglcontextlost', this.contextLost);
    this.resize();
  }

  /** 近处阴影贴住背板，远处的柔影落在纸面。窗扇在画上的投影由灯光实时计算。 */
  private contactShadow() {
    const paper = document.createElement('canvas');
    const size = 512;
    paper.width = paper.height = size;
    const ctx = paper.getContext('2d')!;
    const scale = size / this.span;
    const path = new Path2D(this.spec.d);
    ctx.setTransform(scale, 0, 0, scale, (size-scale)*.5, (size-scale)*.5);
    ctx.fillStyle = '#23170d';
    for (const [blur, opacity, x, y] of [[14,.2,.021,.047], [4,.18,.008,.016]]) {
      ctx.filter = 'blur(' + blur + 'px)';
      ctx.globalAlpha = opacity;
      ctx.translate(x, y);
      ctx.fill(path);
      ctx.translate(-x, -y);
    }
    const texture = new T.CanvasTexture(paper);
    texture.colorSpace = T.SRGBColorSpace;
    this.textures.add(texture);
    const material = this.materialOf(new T.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, depthWrite: false }));
    const shadow = new T.Mesh(this.geometry(new T.PlaneGeometry(this.w*this.span, this.h*this.span)), material);
    shadow.position.z = -.19;
    shadow.renderOrder = -1;
    this.rig.add(shadow);
  }

  private geometry<G extends T.BufferGeometry>(geometry: G): G { this.geometries.add(geometry); return geometry; }
  private materialOf<M extends T.Material>(material: M): M { this.materials.add(material); return material; }
  private material(options: T.MeshPhysicalMaterialParameters) {
    return this.materialOf(new T.MeshPhysicalMaterial(options));
  }
  private mesh(geometry: T.BufferGeometry, material: T.Material, parent: T.Object3D) {
    const mesh = new T.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  private solid(points: T.Vector2[], depth: number, material: T.Material, parent: T.Object3D, z: number, bevel: number) {
    const geometry = this.geometry(new T.ExtrudeGeometry(shape(points), {
      depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel*.7, bevelSegments: 2, steps: 1, curveSegments: 40,
    }));
    const mesh = this.mesh(geometry, material, parent);
    mesh.position.z = z;
    return mesh;
  }
  private ring(outer: T.Vector2[], inner: T.Vector2[], depth: number, material: T.Material, parent: T.Object3D, z: number, bevel: number) {
    const geometry = this.geometry(new T.ExtrudeGeometry(shape(outer, inner), {
      depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel*.7, bevelSegments: 2, steps: 1, curveSegments: 40,
    }));
    const mesh = this.mesh(geometry, material, parent);
    mesh.position.z = z;
    return mesh;
  }
  private texture(url: string, color = false) {
    this.assetsPending++;
    const texture = new T.TextureLoader().load(url, () => {
      if (!this.alive) { texture.dispose(); return; }
      this.assetsPending--;
      this.wake();
    }, undefined, () => { if (this.alive) this.fail(); });
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    if (color) texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 2;
    this.textures.add(texture);
    return texture;
  }
  private wood() {
    const map = this.texture('/materials/walnut-color.webp', true);
    const normalMap = this.texture('/materials/walnut-normal.png');
    const roughnessMap = this.texture('/materials/walnut-roughness.webp');
    for (const tex of [map, normalMap, roughnessMap]) {
      tex.repeat.set(1.4, .7);
    }
    return this.material({
      color: '#bd8e73', map, normalMap, roughnessMap, roughness: .81,
      normalScale: new T.Vector2(.54,.54), clearcoat: .12, clearcoatRoughness: .38,
      envMapIntensity: .52,
    });
  }
  private art(points: T.Vector2[]) {
    const geometry = this.geometry(new T.ShapeGeometry(shape(polygon(points,.985))));
    const position = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    for (let i=0;i<uv.count;i++) uv.setXY(i, position.getX(i)/this.w+.5, position.getY(i)/this.h+.5);
    this.assetsPending++;
    const texture = new T.TextureLoader().load(this.spec.src, image => {
      if (!this.alive) { texture.dispose(); return; }
      const ratio = image.image.width/image.image.height;
      if (ratio > this.spec.ratio) {
        image.repeat.x = this.spec.ratio/ratio;
        image.offset.x = (1-image.repeat.x)*.5;
      } else {
        image.repeat.y = ratio/this.spec.ratio;
        image.offset.y = (1-image.repeat.y)*(this.spec.ratio < 1 ? .82 : .5);
      }
      this.assetsPending--;
      this.wake();
    }, undefined, () => { if (this.alive) this.fail(); });
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 2;
    this.textures.add(texture);
    const material = this.material({ map: texture, roughness: .91, clearcoat: .035, metalness: 0, envMapIntensity: .35 });
    material.onBeforeCompile = shader => {
      shader.uniforms.artReveal = this.artUniform;
      shader.uniforms.bloomOrigin = this.origin;
      shader.vertexShader = 'varying vec2 frameUV;\n' + shader.vertexShader.replace(
        '#include <uv_vertex>', '#include <uv_vertex>\nframeUV = uv;'
      );
      shader.fragmentShader = 'uniform float artReveal; uniform vec2 bloomOrigin; varying vec2 frameUV;\n' +
        shader.fragmentShader.replace('#include <map_fragment>', `
          #include <map_fragment>
          vec2 delta = frameUV - bloomOrigin;
          float dist = length(delta) + .018 * sin(21. * delta.x) * sin(16. * delta.y);
          float radius = 1.95 * artReveal - .28;
          float colorMix = 1. - smoothstep(radius-.23, radius+.23, dist);
          float tone = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722));
          diffuseColor.rgb = mix(vec3(tone)*vec3(1.09,1.04,.97), diffuseColor.rgb, .18+.82*colorMix);
        `);
    };
    const mesh = this.mesh(geometry, material, this.rig);
    mesh.position.z = .018;
    mesh.castShadow = false;
  }
  private clipLine(a: T.Vector2, b: T.Vector2, boundary: T.Vector2[]) {
    const delta = b.clone().sub(a), cuts = [0,1];
    const cross = (x: T.Vector2, y: T.Vector2) => x.x*y.y-x.y*y.x;
    boundary.forEach((q,i) => {
      const p=boundary[(i+boundary.length-1)%boundary.length], edge=q.clone().sub(p), d=cross(delta,edge);
      if (Math.abs(d)<1e-9) return;
      const offset=p.clone().sub(a), t=cross(offset,edge)/d, u=cross(offset,delta)/d;
      if (t>0&&t<1&&u>=0&&u<=1) cuts.push(t);
    });
    cuts.sort((x,y)=>x-y);
    const inside = (p: T.Vector2) => {
      let yes=false;
      for(let i=0,j=boundary.length-1;i<boundary.length;j=i++){
        const v=boundary[i],w=boundary[j];
        if((v.y>p.y)!==(w.y>p.y)&&p.x<(w.x-v.x)*(p.y-v.y)/(w.y-v.y)+v.x) yes=!yes;
      }
      return yes;
    };
    const pieces: [T.Vector2,T.Vector2][]=[];
    for(let i=1;i<cuts.length;i++){
      if(inside(a.clone().addScaledVector(delta,(cuts[i-1]+cuts[i])*.5)))
        pieces.push([a.clone().addScaledVector(delta,cuts[i-1]),a.clone().addScaledVector(delta,cuts[i])]);
    }
    return pieces;
  }

  night(night: boolean) {
    this.key.color.set(night?'#d5e5ef':'#fff0d8');
    this.key.intensity = night?1.8:2.65;
    this.fill.color.set(night?'#edc48c':'#d3e3ed');
    this.fill.intensity = night?.46:.56;
    this.sky.color.set(night?'#bfcfdd':'#fff8ea');
    this.sky.groundColor.set(night?'#25323d':'#938371');
    this.sky.intensity = night?.8:1.05;
    this.wake();
  }
  reduced(value: boolean) {
    this.still=value;
    if(value){ this.amount=this.target; this.tilt.set(0,0); this.look.set(0,0); this.lightTarget.set(0,0); }
    this.wake();
  }
  open(value: boolean) {
    this.target=value?1:0;
    if(this.still) this.amount=this.target;
    this.wake();
  }
  pointer(x: number,y: number) {
    if(this.still) return;
    x = T.MathUtils.clamp(x, 0, 1);
    y = T.MathUtils.clamp(y, 0, 1);
    if (this.amount < .08) this.origin.value.set(x, 1-y);
    this.look.set((x-.5)*.16,(.5-y)*.12);
    this.lightTarget.set((x-.5)*1.2,(.5-y)*.7);
    this.wake();
  }
  rest() { this.look.set(0,0); this.lightTarget.set(0,0); this.wake(); }
  visibility(value: boolean) {
    this.visible=value;
    if(value) this.wake();
    else {cancelAnimationFrame(this.raf);this.raf=0;this.last=0;}
  }
  private resize() {
    if(!this.alive)return;
    const parent=this.canvas.parentElement!, width=parent.clientWidth, height=parent.clientHeight;
    if(width<1||height<1)return;
    const canvasWidth=width*this.span, canvasHeight=height*this.span;
    this.renderer.setSize(canvasWidth,canvasHeight,false);
    this.camera.aspect=canvasWidth/canvasHeight;
    const distance = 3.85 * Math.max(this.w, this.h);
    this.camera.fov = T.MathUtils.radToDeg(2 * Math.atan(this.h*this.span*.5 / distance));
    this.camera.position.set(0,0,distance);
    this.camera.updateProjectionMatrix();
    this.wake();
  }
  private contextLost = (event: Event) => { event.preventDefault(); if(this.alive)this.fail(); };
  private wake() {
    if(!this.alive||!this.visible||this.raf)return;
    this.raf=requestAnimationFrame(this.tick);
  }
  private tick = (time: number) => {
    this.raf=0;
    if (!this.alive) return;
    // 贴图下载期间由同一时间线的 CSS 窗扇接管，避免空纹理和开窗回跳。
    if (this.assetsPending) return;
    if (!this.presented && !this.still) {
      const root = this.canvas.parentElement!;
      this.amount = Number(getComputedStyle(root).getPropertyValue('--sash-open')) || 0;
    }
    const dt=Math.min(.18,(time-(this.last||time-16))/1000);
    this.last=time;
    const step = dt / 1.45;
    this.amount = this.target ? Math.min(1, this.amount + step) : Math.max(0, this.amount - step);
    // 共用一条可逆时间线，前 68% 只开合，后 32% 只淡入淡出。
    const turn = ease(this.amount/.68), opacity = 1-ease((this.amount-.68)/.32);
    this.left.rotation.y=-turn*this.openAngle;
    this.right.rotation.y=turn*this.openAngle;
    this.windowMaterials.forEach(m=>{m.opacity=opacity;m.depthWrite=opacity>.97;});
    this.windowParts.forEach(mesh=>{mesh.visible=opacity>.002;mesh.castShadow=opacity>.16;});
    this.key.shadow.intensity = .82*opacity;
    this.artUniform.value = ease(this.amount/.88);
    this.tilt.lerp(this.look,1-Math.exp(-dt*8));
    this.rig.rotation.set(-.035 + this.tilt.y, -.065 + this.tilt.x, 0);
    this.key.position.x=T.MathUtils.damp(this.key.position.x,-3.6+this.lightTarget.x,6,dt);
    this.key.position.y=T.MathUtils.damp(this.key.position.y,5+this.lightTarget.y,6,dt);
    try {
      this.renderer.render(this.scene,this.camera);
      if (!this.presented) {
        this.presented = true;
        this.ready();
      }
    } catch { this.fail();return; }
    this.canvas.dataset.open=this.amount.toFixed(3);
    this.canvas.dataset.angle=T.MathUtils.radToDeg(turn*this.openAngle).toFixed(1);
    this.canvas.dataset.windowOpacity=opacity.toFixed(3);
    const moving=this.target!==this.amount||this.tilt.distanceTo(this.look)>.0001||
      Math.abs(this.key.position.x+3.6-this.lightTarget.x)>.001||Math.abs(this.key.position.y-5-this.lightTarget.y)>.001;
    if(moving)this.wake();
    else this.last=0;
  };
  dispose() {
    if (!this.alive) return;
    this.alive=false;
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    this.canvas.removeEventListener('webglcontextlost',this.contextLost);
    for (const part of this.windowParts) if (part instanceof T.InstancedMesh) part.dispose();
    this.geometries.forEach(g=>g.dispose());
    this.materials.forEach(m=>m.dispose());
    this.textures.forEach(t=>t.dispose());
    this.key.shadow.dispose();
    this.renderer.dispose();
    if (!this.renderer.getContext().isContextLost()) this.renderer.forceContextLoss();
  }
}
