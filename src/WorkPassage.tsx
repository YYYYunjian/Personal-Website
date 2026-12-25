import { useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router';
import { calm, useAtmosphere } from './Atmosphere';
import { FOLDS } from './FoldingScreen';
import { inkWipe, type Origin } from './ink/InkWipe';
import { hanziYear, type Work } from './api';
import './work-passage.css';

type WorkLinkProps = { work: Work; children: ReactNode; className?: string; 'aria-label'?: string };

// 普通点击先落墨，再换页。新标签页、复制地址、键盘组合键沿用原生链接行为。
export function WorkLink({ work, children, ...props }: WorkLinkProps) {
  const [origin, setOrigin] = useState<Origin | null>(null);
  const navigate = useNavigate();
  const to = '/works/' + work.slug;
  const enter = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || calm()) return;
    e.preventDefault();
    if (origin) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.detail ? e.clientX : r.left+r.width*.5;
    const y = e.detail ? e.clientY : r.top+r.height*.5;
    setOrigin({ x: Math.min(1, Math.max(0,x/innerWidth)), y: Math.min(1, Math.max(0,y/innerHeight)) });
  };
  return <>
    <Link {...props} to={to} onClick={enter}>{children}</Link>
    {origin && <WorkPassage work={work} origin={origin} onCovered={() => navigate(to)} />}
  </>;
}

type Props = { work: Work; origin?: Origin; onCovered?: () => void };

// 两段在满幅墨色时交接。详情端独立起笔，直接访问、历史导航和「下一幅」都能播放。
export function WorkPassage({ work, origin, onCovered }: Props) {
  const { night } = useAtmosphere();
  const [playing, setPlaying] = useState(() => !calm());
  const ref = useRef<HTMLCanvasElement>(null);
  const brush = useRef<ReturnType<typeof inkWipe>>(null);
  const callback = useRef(onCovered);
  useLayoutEffect(() => { callback.current = onCovered; });
  const arriving = !origin;
  useLayoutEffect(() => {
    if (!playing) return;
    const canvas = ref.current!;
    const layer = canvas.parentElement!;
    // 开发模式会重放布局效果，同一张画布只计算一次墨迹。
    const draw = brush.current ??= inkWipe(canvas, origin ?? { x: .5, y: .49 }, work.id*197+29);
    if (!draw) {
      layer.style.background = 'rgb(var(--passage-base))';
      layer.style.opacity = arriving ? '1' : '0';
    }
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const start = performance.now();
    let frame = 0, done = false;
    const finish = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(frame);
      brush.current = null;
      if (callback.current) callback.current();
      else setPlaying(false);
    };
    const skip = () => {
      // 同步显示标题和封面，跳过题签后不必等第二段动画。
      document.querySelector('.piece')?.setAttribute('data-skip-entry', '');
      finish();
    };
    const tick = (now: number) => {
      if (done) return;
      const elapsed = Math.max(0, now-start);
      const progress = Math.min(1, Math.max(0, (elapsed - (arriving ? 505 : 0)) / (arriving ? 620 : 430)));
      const spread = progress * (.64 + .36*progress);
      if (draw) {
        if (!arriving || progress > 0) draw(spread, arriving);
      } else {
        layer.style.opacity = String(arriving ? 1-progress : progress);
      }
      if (progress >= 1) finish();
      else frame = requestAnimationFrame(tick);
    };
    draw?.(0,arriving);
    frame = requestAnimationFrame(tick);
    // 即使页签转入后台，导航也不会依赖下一帧才能完成。
    const timer = window.setTimeout(finish, arriving ? 1350 : 570);
    media.addEventListener('change', finish);
    if (arriving) {
      // 单击跳过时不把同一次点击转发到底下的封面或外链。
      layer.addEventListener('click', skip);
      window.addEventListener('keydown', skip);
      window.addEventListener('wheel', skip, { passive: true });
      layer.addEventListener('touchmove', skip, { passive: true });
    }
    return () => {
      done = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      media.removeEventListener('change', finish);
      layer.removeEventListener('click', skip);
      window.removeEventListener('keydown', skip);
      window.removeEventListener('wheel', skip);
      layer.removeEventListener('touchmove', skip);
    };
  }, [origin, work.id, arriving, playing]);

  if (!playing) return null;
  const fold = FOLDS.find(f => f.category === work.category);
  return createPortal(
    <div className="work-passage" data-phase={arriving ? 'reveal' : 'ink'} aria-hidden="true">
      <canvas ref={ref} />
      {arriving && <>
        <div className="passage-hills" />
        <svg className="passage-moon" viewBox="-250 -250 500 500" fill="none">
          <path pathLength="1" d="M-204 47A209 209 0 1 1 197 70M181 104A209 209 0 0 1 -189 89" />
          <circle r="217" strokeDasharray="93 6 3 15 58 33 9 121" />
          <path d="M-14 -216H14M0 -224V-208M-6 -216L0 -222L6 -216L0 -210Z" />
        </svg>
        {fold && <img className="passage-sprig" src={`/screen/${fold.art}${night ? '-night' : ''}.webp`} alt="" />}
        <div className="passage-inscription">
          <span className="passage-seal">{fold?.mark ?? '云'}</span>
          <strong style={{ '--letters': Math.max(5, [...work.title].length) } as React.CSSProperties}>{work.title}</strong>
          <span className="passage-foot">{work.category}　·　{hanziYear(work.year)}</span>
        </div>
      </>}
      <div className="passage-sparks" style={{ left: (origin?.x ?? .5)*100+'%', top: (origin?.y ?? .49)*100+'%' }}>
        {Array.from({length: 34}, (_, i) =>
          <i key={i} style={{ rotate: (i*137.508)+'deg', '--reach': (17+(i*11)%44)+'vmax', animationDelay: (i%5)*24+'ms' } as React.CSSProperties} />
        )}
      </div>
    </div>, document.body
  );
}
