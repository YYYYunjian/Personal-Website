import { useEffect, useRef } from 'react';
import { calm, useAtmosphere } from './Atmosphere';
import { growTree, TREE, type Blossom } from './ink/tree';

let treeGrown = false;
type Flower = Blossom & { dx: number; dy: number; vx: number; vy: number };

function draw(c: CanvasRenderingContext2D, f: Flower) {
  const { sprite, size, x, y, dx, dy } = f;
  if (dx === 0 && dy === 0) {
    c.drawImage(sprite, x - size / 2, y - size / 2, size, size);
    return;
  }
  c.save();
  c.translate(x + dx, y + dy);
  c.rotate(dx * .045 - dy * .03);
  const s = size * (1 + Math.min(.28, Math.hypot(dx, dy) * .024));
  c.drawImage(sprite, -s / 2, -s / 2, s, s);
  c.restore();
}

export function CherryTree() {
  const root = useRef<HTMLDivElement>(null);
  const { shed } = useAtmosphere();

  useEffect(() => {
    const el = root.current!;
    const [wood, canopy] = Array.from(el.querySelectorAll('canvas'), canvas => canvas.getContext('2d')!);
    const flowers: Flower[] = [];
    let visible = false;
    let growth = 0, motion = 0, timer = 0, release = 0, drawn = 0;
    let origin = 0, radius = 0, last = 0, lastShed = -Infinity;
    let pointer: { x: number; y: number; time: number; wind: number } | undefined;

    // 枝干和晕染留在底层。花冠只重绘正在摇动的区域，静止后停止请求帧。
    const sway = (now: number) => {
      const dt = Math.min(.032, Math.max(.004, (now - last) / 1000));
      last = now;
      motion = 0;
      const wind = pointer ? pointer.wind * Math.exp(-Math.max(0, now - pointer.time) / 170) : 0;
      let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
      let moving = false;
      for (const f of flowers) {
        let tx = 0, ty = 0;
        if (pointer) {
          const x = f.x - pointer.x, y = f.y - pointer.y;
          const d = Math.hypot(x, y);
          if (d < radius) {
            const pull = (1 - d / radius) ** 2;
            const reach = Math.min(18, radius * .18) / Math.max(10, d);
            tx = (x * reach + wind) * pull;
            ty = (y * reach - 5) * pull;
          }
        }
        const dx = tx - f.dx, dy = ty - f.dy;
        if (dx === 0 && dy === 0 && !f.vx && !f.vy) continue;
        const margin = f.size + Math.max(Math.abs(f.dx), Math.abs(f.dy)) + 3;
        f.vx += (dx * 215 - f.vx * 19) * dt;
        f.vy += (dy * 215 - f.vy * 19) * dt;
        f.dx += f.vx * dt;
        f.dy += f.vy * dt;
        if (Math.abs(dx) + Math.abs(dy) < .04 && Math.abs(f.vx) + Math.abs(f.vy) < .3) {
          f.dx = tx; f.dy = ty; f.vx = f.vy = 0;
        } else moving = true;
        left = Math.min(left, f.x - margin); right = Math.max(right, f.x + margin);
        top = Math.min(top, f.y - margin); bottom = Math.max(bottom, f.y + margin);
      }
      if (left < right) {
        // 裁剪到设备像素，避免反复重画时边缘留下细线。
        const { a: scale, e: offset } = canopy.getTransform();
        left = (Math.floor(left * scale + offset) - offset) / scale;
        top = Math.floor(top * scale) / scale;
        const w = Math.ceil((right - left) * scale) / scale, h = Math.ceil((bottom - top) * scale) / scale;
        canopy.save();
        canopy.beginPath(); canopy.rect(left, top, w, h); canopy.clip();
        canopy.clearRect(left, top, w, h);
        for (const f of flowers) {
          if (f.x + f.dx + f.size >= left && f.x + f.dx - f.size <= left + w &&
              f.y + f.dy + f.size >= top && f.y + f.dy - f.size <= top + h) draw(canopy, f);
        }
        canopy.restore();
      }
      if (moving) motion = requestAnimationFrame(sway);
    };
    const wake = () => { if (!motion) motion = requestAnimationFrame(sway); };
    const leave = () => { clearTimeout(release); if (pointer) { pointer = undefined; wake(); } };
    const brush = (e: PointerEvent) => {
      if (!visible || calm() || !e.isPrimary || !flowers.length) return;
      clearTimeout(release);
      const box = el.getBoundingClientRect();
      const x = e.clientX - box.left - origin, y = e.clientY - box.top;
      const time = performance.now();
      const pressed = e.type === 'pointerdown';
      const wind = pointer && time - pointer.time < 120 ? (x - pointer.x) * 16 / Math.max(8, time - pointer.time) : 0;
      pointer = { x, y, time, wind: Math.max(-14, Math.min(14, wind)) };
      wake();
      if (time - lastShed < (pressed ? 60 : 115)) return;
      const reach = (radius * .6) ** 2;
      const nearby = flowers.filter(f => f.y > 16 && (f.x - x) ** 2 + (f.y - y) ** 2 < reach);
      if (!nearby.length) return;
      lastShed = time;
      const n = Math.min(nearby.length, pressed ? 8 : Math.abs(wind) > 8 ? 3 : 2);
      for (let i = 0; i < n; i++) {
        const f = nearby[Math.floor(i * nearby.length / n)];
        shed(box.left + origin + f.x + f.dx, box.top + f.y + f.dy, pointer.wind, f.size);
      }
    };

    const paint = () => {
      if (!visible) return;
      const h = el.clientHeight;
      if (!h || h === drawn) return;
      drawn = h;
      cancelAnimationFrame(growth);
      cancelAnimationFrame(motion);
      motion = 0; pointer = undefined; flowers.length = 0;
      const u = h / TREE.height;
      const dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3_000_000 / (TREE.width * u * h)));
      origin = TREE.left * u;
      radius = Math.max(74, Math.min(122, u * .16));
      for (const c of [wood, canopy]) {
        c.canvas.width = Math.round(TREE.width * u * dpr);
        c.canvas.height = Math.round(h * dpr);
        c.setTransform(dpr, 0, 0, dpr, origin * dpr, 0);
      }
      const steps = growTree(u);
      let i = 0;
      const start = performance.now() + 250;
      const instant = treeGrown || calm();
      const tick = (now: number) => {
        const t = instant ? Infinity : (now - start) / 1000;
        while (i < steps.length && steps[i].at <= t) {
          const step = steps[i++];
          if (step.blossom) {
            const flower = { ...step.blossom, dx: 0, dy: 0, vx: 0, vy: 0 };
            flowers.push(flower);
            draw(canopy, flower);
            if (pointer) wake();
          } else step.run(wood);
        }
        if (i < steps.length) growth = requestAnimationFrame(tick);
        else { growth = 0; treeGrown = true; }
      };
      tick(performance.now());
    };
    // 直达作品、笔墨或留言时，不在卷外生成整棵树的枝条和花冠。
    const view = new IntersectionObserver(entries => {
      visible = entries.at(-1)!.isIntersecting;
      if (visible) paint();
      else {
        leave();
        if (growth) {
          cancelAnimationFrame(growth);
          growth = drawn = 0;
        }
      }
    }, { rootMargin: '120px' });
    view.observe(el.closest('.hero')!);
    const resize = new ResizeObserver(() => { clearTimeout(timer); timer = window.setTimeout(paint, 150); });
    resize.observe(el);
    const end = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        clearTimeout(release);
        release = window.setTimeout(leave, 230);
      } else if (e.type === 'pointerleave') leave();
    };
    el.addEventListener('pointermove', brush, { passive: true });
    el.addEventListener('pointerdown', brush, { passive: true });
    el.addEventListener('pointerup', end);
    el.addEventListener('pointerleave', end);
    el.addEventListener('pointercancel', leave);
    window.addEventListener('scroll', leave, { passive: true });
    window.addEventListener('blur', leave);
    return () => {
      cancelAnimationFrame(growth); cancelAnimationFrame(motion); clearTimeout(timer); clearTimeout(release); resize.disconnect();
      view.disconnect();
      el.removeEventListener('pointermove', brush);
      el.removeEventListener('pointerdown', brush);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointerleave', end);
      el.removeEventListener('pointercancel', leave);
      window.removeEventListener('scroll', leave);
      window.removeEventListener('blur', leave);
    };
  }, [shed]);
  return <div className="tree" ref={root} aria-hidden="true"><canvas /><canvas className="tree-flowers" /></div>;
}

