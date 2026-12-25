import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { calm } from './Atmosphere';
import { InkWater, type InkStroke } from './ink/InkWater';
import { LilyBrush } from './ink/LilyBrush';
import './opening.css';

function WaterAndInk() {
  const water = useRef<HTMLCanvasElement>(null);
  const flower = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = water.current!, plant = flower.current!;
    const cover = canvas.closest('.ink-opening')!;
    const waterContext = canvas.getContext('2d'), flowerContext = plant.getContext('2d');
    if (!waterContext || !flowerContext) return;
    const night = document.documentElement.dataset.theme === 'night';
    canvas.width = innerWidth < 700 ? 480 : 720;
    canvas.height = Math.round(canvas.width * .36);
    let image = waterContext.createImageData(canvas.width, canvas.height);
    let worker: Worker | undefined, local: InkWater | undefined;
    let stroke: InkStroke | undefined, sent = 0;
    let ready = false;
    // 同一块像素缓冲在两条线程之间交接。上一帧未返回时不排队，跳过开屏即终止计算。
    const fallback = () => {
      worker?.terminate();
      worker = undefined;
      image = waterContext.createImageData(canvas.width, canvas.height);
      local = new InkWater(canvas.width, night);
    };
    try {
      worker = new Worker(new URL('./ink/inkWater.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<ImageData | 'ready'>) => {
        if (!worker) return;
        if (e.data === 'ready') { ready = true; return; }
        image = e.data;
        waterContext.putImageData(image, 0, 0);
      };
      worker.onerror = fallback;
      worker.onmessageerror = fallback;
      worker.postMessage({ width: canvas.width, night });
    } catch { fallback(); }
    const lily = new LilyBrush(flowerContext, night);
    const start = performance.now();
    const timeline = cover.getAnimations()[0];
    let frame = 0;
    const draw = (now: number) => {
      // 落墨、运笔和退场共用开屏时间轴，低帧率下仍按相同的顺序绘制。
      const t = Number(timeline?.currentTime ?? now - start) / 1000;
      const seconds = t - .62;
      if (seconds - sent >= .028 && image.data.byteLength) {
        // 弱网下若线程脚本还没到，本地接管，让墨滴与水面仍然同步。
        if (worker && !ready) fallback();
        const input = { image, seconds, stroke };
        if (worker) worker.postMessage(input, [image.data.buffer]);
        else {
          local!.render(input);
          waterContext.putImageData(image, 0, 0);
        }
        sent = seconds;
        stroke = undefined;
      }
      lily.render(t);
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !sent) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || e.clientY < rect.top || e.clientY > rect.bottom) return;
      const k = 1000 / rect.width;
      stroke = { x: (e.clientX - rect.left)*k, y: (e.clientY - rect.top)*k, dx: e.movementX*k, dy: e.movementY*k };
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      worker?.terminate();
      window.removeEventListener('pointermove', move);
    };
  }, []);

  return <>
    <canvas className="opening-water" ref={water} aria-hidden="true" />
    <canvas className="opening-lily" ref={flower} aria-hidden="true" />
    <svg viewBox="-320 -339 640 482" className="opening-art opening-surface" fill="none" aria-hidden="true">
    <defs>
      <radialGradient id="drop-glass" cx=".32" cy=".78" r=".8">
        <stop stopColor="var(--drop)" /><stop offset=".47" stopColor="var(--drop)" />
        <stop offset=".67" stopColor="currentColor" /><stop offset=".89" stopColor="var(--drop)" />
      </radialGradient>

    </defs>
    <g className="opening-moon">
      <path d="M-143-116A146 146 0 0 1 108-246M115-238A146 146 0 0 1 143-114" pathLength="1" stroke="var(--pollen)" strokeWidth=".8" />
      <circle cy="-145" r="159" stroke="currentColor" opacity=".2" strokeWidth=".54" strokeDasharray="57 8 17 205 36 2 19 101" />
    </g>
    <g className="ink-drop" fill="url(#drop-glass)">
      <path d="M0-38C-.4-19-10-16-10-8A10 10 0 0 0 10-8C10-16 1-22 0-38Z" />
      <ellipse cx="-4.6" cy="-9" rx="1.7" ry="3.8" fill="#fff" opacity=".62" transform="rotate(20 -5 -9)" />
      <path d="M-5 -2 Q4 5 8 -8" stroke="#d6efff" strokeWidth=".68" fill="none" opacity=".75" />
      <g fill="var(--drop)">
        <circle r="2.8" cy="-43" /><circle r="1.5" cy="-52" />
        <circle r="1" cy="-37" cx="-5" /><circle r=".8" cy="-27" cx="6" />
      </g>
    </g>
    <g className="ink-splash" fill="var(--drop)">
      {[-1, 1].map(dir => <g key={dir} transform={`scale(${dir} ${dir < 0 ? .8 : 1})`}>
        <path d="M0 0Q20 2 40-23Q28 1 71 1Q28 6 0 0Z" />
        <ellipse cx="48" cy="-33" rx="2.2" ry="4.8" transform="rotate(39 48 -33)" />
        <path d="M4 -1 Q32 -4 52 -18 Q39 -4 80 0 Q61 4 4 -1Z" opacity=".63" />
        <circle cx="83" cy="-15" r=".9" /><circle cx="57" cy="-21" r="1.5" />
        <circle cx="31" cy="-49" r="1.5" /><circle cx="72" cy="-24" r="2.1" />
      </g>)}
    </g>
    <path d="M-76 0Q-17 2 56 0M-142 1H-86M85 0H151" stroke="currentColor" opacity=".42" />
    <g stroke="currentColor">
      {[0, 1, 2].map(i => <g className="ink-ring" style={{animationDelay: (.65 + i * .33) + 's'}} key={i}>
        <ellipse rx="283" ry="46" strokeWidth=".85" strokeDasharray="314 9 107 21 81 63 184 24" />
        <path d="M-225 20C-132 46 82 49 195 26M51-41C126-41 196-31 239-18" strokeWidth="1.4" />
      </g>)}
    </g>
    <g className="waterlines" stroke="currentColor" strokeLinecap="round">
      <path stroke="var(--pool-light)" strokeWidth="1.3" d="M-164 2Q-93 20-12 14 M3 6Q60 7 84 2 M31 22Q167 16 190 2 M-53 3L-21 4" />
      <path d="M-102-1Q-113 7-35 9M-25 9Q109 9 99 0M-46 1Q-16 6 52 1M117 1H135M-131 4H-115" />
      <path d="M-159 13Q-76 32 119 18M132 16L148 13M-65 31Q41 37 103 26" strokeWidth=".65" />
    </g>
    </svg>
  </>;
}
/** 只在直接打开卷首时播放，卷内导航和从详情页返回都不重复。 */
export function InkOpening() {
  const { pathname, hash, search, state } = useLocation();
  const cover = pathname === '/' && !hash && !search && !state?.section;
  const [playing, setPlaying] = useState(() => cover && !calm());
  useEffect(() => {
    if (!playing) return;
    const finish = () => setPlaying(false);
    if (!cover) { finish(); return; }
    const key = (e: KeyboardEvent) => {
      if (['Escape', 'Enter', ' ', 'Tab'].includes(e.key)) finish();
    };
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    reduced.addEventListener('change', finish);
    window.addEventListener('keydown', key);
    window.addEventListener('scroll', finish, { passive: true });
    const timer = window.setTimeout(finish, 5550);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', key);
      window.removeEventListener('scroll', finish);
      reduced.removeEventListener('change', finish);
    };
  }, [playing, cover]);

  if (!playing || !cover) return null;
  return (
    <button type="button" className="ink-opening" aria-label="跳过开屏动画"
      onClick={() => setPlaying(false)}
      onAnimationStart={e => { if (e.animationName === 'opening-exit') e.currentTarget.classList.add('opening-fading'); }}
      onAnimationEnd={e => { if (e.target === e.currentTarget) setPlaying(false); }}>
      <span className="opening-river" aria-hidden="true" />
      <WaterAndInk />
      <span className="opening-signature" aria-hidden="true">云见<i>印</i></span>
      <span className="opening-skip">跳过 <span aria-hidden="true">↗</span></span>
    </button>
  );
}

