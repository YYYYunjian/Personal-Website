import { useEffect, useId, useRef } from 'react';
import type { WindowModel } from './ink/WindowModel';
import './work-window.css';

type WindowShape = { d: string; ratio: number };

export function WorkWindow({ shape, src, expanded = false }: { shape: WindowShape; src: string; expanded?: boolean }) {
  const root = useRef<HTMLSpanElement>(null);
  const model = useRef<WindowModel | null>(null);
  const state = useRef({ hover: false, focus: false, expanded });
  const update = useRef(() => {});
  const clip = useId();

  useEffect(() => {
    const node = root.current!, bloom = node.parentElement!;
    const host = node.closest<HTMLAnchorElement>('.work > a');
    if (!host) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let alive = true, loading = false, failed = false, visible = false, disposeTimer = 0;
    let surface: HTMLCanvasElement | undefined;
    const release = () => {
      model.current?.dispose();
      model.current = null;
      surface?.remove();
      surface = undefined;
      delete bloom.dataset.model;
      node.dataset.renderer = failed ? 'fallback' : 'pending';
    };
    const status = () => {
      const open = state.current.hover || state.current.focus || state.current.expanded;
      node.dataset.expanded = String(open);
      model.current?.reduced(reduced.matches);
      model.current?.open(open);
    };
    update.current = status;
    const fallback = () => {
      if (!alive) return;
      failed = true;
      delete bloom.dataset.model;
      node.dataset.renderer = 'fallback';
      window.clearTimeout(disposeTimer);
      disposeTimer = window.setTimeout(release, 0);
    };
    const load = async () => {
      if (!alive || !visible || loading || model.current || failed || document.hidden) return;
      loading = true;
      try {
        // 释放过的 WebGL 上下文不能复用，重新入画时使用新的画布。
        surface = document.createElement('canvas');
        surface.className = 'window-model';
        const context = surface.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
        if (!context) { fallback(); return; }
        const { WindowModel } = await import('./ink/WindowModel');
        if (!alive || !visible || !surface) {
          context.getExtension('WEBGL_lose_context')?.loseContext();
          return;
        }
        node.appendChild(surface);
        model.current = new WindowModel(surface, { ...shape, src }, () => {
          if (!alive || failed || !model.current) return;
          bloom.dataset.model = 'ready';
          node.dataset.renderer = 'webgl';
        }, fallback);
        model.current.visibility(visible && !document.hidden);
        status();
      } catch {
        fallback();
      } finally {
        loading = false;
      }
    };
    const enter = (event: PointerEvent) => { if (event.pointerType !== 'touch') {state.current.hover=true;status();} };
    const leave = () => {state.current.hover=false;status();model.current?.rest();};
    const focus = () => {state.current.focus=host.matches(':focus-visible');status();};
    const blur = () => {state.current.focus=false;status();};
    const move = (event: PointerEvent) => {
      if (event.pointerType==='touch') return;
      const r=bloom.getBoundingClientRect();
      model.current?.pointer((event.clientX-r.left)/r.width,(event.clientY-r.top)/r.height);
    };
    const io = new IntersectionObserver(entries => {
      // 连续快速滚动可能同批送达进入、离开两条记录，以最后一次为准。
      visible = entries.at(-1)!.isIntersecting;
      window.clearTimeout(disposeTimer);
      if (visible) {
        model.current?.visibility(!document.hidden);
        void load();
      }
      else {
        model.current?.visibility(false);
        // 卷外作品释放 GPU 资源，重新入画时恢复当前开合状态。
        disposeTimer = window.setTimeout(release, 1400);
      }
    },{rootMargin:'80px'});
    io.observe(bloom);
    const theme=new MutationObserver(()=>model.current?.night(document.documentElement.dataset.theme==='night'));
    theme.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    const visibility = () => {
      model.current?.visibility(!document.hidden && visible);
      if (!document.hidden) void load();
    };
    document.addEventListener('visibilitychange',visibility);
    host.addEventListener('pointerenter',enter);
    host.addEventListener('pointerleave',leave);
    host.addEventListener('pointercancel',leave);
    host.addEventListener('pointermove',move,{passive:true});
    host.addEventListener('focus',focus);
    host.addEventListener('blur',blur);
    reduced.addEventListener('change',status);
    status();
    return ()=>{
      alive=false;update.current=()=>{};
      window.clearTimeout(disposeTimer);
      io.disconnect();theme.disconnect();
      document.removeEventListener('visibilitychange',visibility);
      host.removeEventListener('pointerenter',enter);
      host.removeEventListener('pointerleave',leave);
      host.removeEventListener('pointercancel',leave);
      host.removeEventListener('pointermove',move);
      host.removeEventListener('focus',focus);
      host.removeEventListener('blur',blur);
      reduced.removeEventListener('change',status);
      release();
    };
  },[shape,src]);

  useEffect(()=>{state.current.expanded=expanded;update.current();},[expanded]);

  return <span ref={root} className="work-window" data-renderer="pending" data-expanded="false" aria-hidden="true">
    <span className="window-fallback">
      <svg className="fallback-frame" viewBox="0 0 1 1" preserveAspectRatio="none" fill="none">
        <defs><clipPath id={clip}><path d={shape.d} /></clipPath></defs>
        <path d={shape.d} />
      </svg>
      {[0,1].map(side=><span key={side} className={'fallback-door fallback-door--'+side}>
        <svg viewBox="0 0 1 1" preserveAspectRatio="none" fill="none">
          <g clipPath={'url(#'+clip+')'}>
            <path className="fallback-border" d={shape.d} />
            <path d="M.223 0V1M.777 0V1M0 .216H1M0 .784H1" />
            <path className="fallback-stile" d="M.49 0V1M.51 0V1" />
            {[1, -1].map(x => [1, -1].map(y =>
              <path key={x+':'+y} transform={`translate(.5 .5) scale(${x} ${y})`}
                d="M.277 .256H.249V.312H.193V.368H.277V.34H.221M.305 .284V.228H.277" />
            ))}
            <path className="fallback-handle" d="M.49 .48V.52M.51 .48V.52" />
          </g>
        </svg>
      </span>)}
    </span>
  </span>;
}
