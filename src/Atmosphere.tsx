import { createContext, use, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { InkScene } from './ink/InkScene';
import { LandscapeFallback } from './Garden';
import { Petals } from './ink/Petals';

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

type Atmosphere = {
  night: boolean;
  toggleNight: (e: MouseEvent) => void;
  setView: (v: { pan?: number; fade?: number }) => void;
  setPetals: (n: number) => void;
  shed: Petals['shed'];
  burst: (x: number, y: number, n?: number) => void;
  bloom: (x: number, y: number, o?: { ink?: number; pink?: number; size?: number }) => void;
};
const Ctx = createContext<Atmosphere>(null!);
export const useAtmosphere = () => use(Ctx);

export function AtmosphereProvider({ children }: { children: ReactNode }) {
  const inkCanvas = useRef<HTMLCanvasElement>(null);
  const petalCanvas = useRef<HTMLCanvasElement>(null);
  const ink = useRef<InkScene | null>(null);
  const petals = useRef<Petals | null>(null);
  const want = useRef({ view: { pan: 0, fade: 1 }, petals: 0 });
  const [night, setNight] = useState(() => document.documentElement.dataset.theme === 'night');

  useLayoutEffect(() => {
    ink.current = InkScene.create(inkCanvas.current!, document.documentElement.dataset.theme === 'night');
    document.documentElement.dataset.ink = ink.current ? 'webgl' : 'fallback';
    document.documentElement.toggleAttribute('data-lightweight', !ink.current || ink.current.software);
    ink.current?.setView(want.current.view);
    if (!calm()) {
      petals.current = new Petals(petalCanvas.current!);
      petals.current.amount = want.current.petals;
    }
    return () => { ink.current?.destroy(); petals.current?.destroy(); ink.current = petals.current = null; };
  }, []);

  useEffect(() => {
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', night ? '#142123' : '#f1efe7');
  }, [night]);

  const toggleNight = useCallback((e: MouseEvent) => {
    const next = document.documentElement.dataset.theme !== 'night';
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
    const x = left + width / 2, y = top + height / 2;
    const apply = () => {
      document.documentElement.dataset.theme = next ? 'night' : 'day';
      localStorage.setItem('yunjian-theme', next ? 'night' : 'day');
      flushSync(() => setNight(next));
      ink.current?.setNight(next, true);
    };
    if (!document.startViewTransition || calm()) return apply();
    // 换昼夜时，新的天色像一滴墨从按钮处洇开。
    document.startViewTransition(apply).ready.then(() => {
      const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      document.documentElement.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 900, easing: 'cubic-bezier(.5,0,.15,1)', pseudoElement: '::view-transition-new(root)' },
      );
    }).catch(() => {});
  }, []);

  const shed = useCallback<Petals['shed']>((x, y, wind, size) => petals.current?.shed(x, y, wind, size), []);
  const value = useMemo<Atmosphere>(() => ({
    night, toggleNight, shed,
    setView: (v) => {
      const fadeChanged = v.fade !== want.current.view.fade;
      Object.assign(want.current.view, v);
      ink.current?.setView(v);
      if (!ink.current && fadeChanged && v.fade !== undefined) document.documentElement.style.setProperty('--landscape-opacity', String(v.fade));
    },
    setPetals: (n) => { want.current.petals = n; if (petals.current) petals.current.amount = n; },
    burst: (x, y, n) => petals.current?.burst(x, y, n),
    bloom: (x, y, o) => ink.current?.bloom(x, y, o),
  }), [night, toggleNight, shed]);

  return (
    <Ctx value={value}>
      <canvas ref={inkCanvas} className="ink-canvas" aria-hidden="true" />
      <LandscapeFallback />
      {children}
      <canvas ref={petalCanvas} className="petal-canvas" aria-hidden="true" />
    </Ctx>
  );
}
