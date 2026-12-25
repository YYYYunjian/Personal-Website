import { useRef, type CSSProperties, type PointerEvent } from 'react';
import { WorkWindow } from './WorkWindow';

/** 园林窗形，按 0–1 归一，随窗口比例伸缩。 */
export const SHAPES: Record<string, { name: string; d: string; ratio: number }> = {
  moon: { name: '月洞', ratio: 1, d: 'M.5 0A.5 .5 0 0 1 .5 1A.5 .5 0 0 1 .5 0Z' },
  fan: { name: '横幅（旧扇面）', ratio: 16 / 9, d: 'M0 0H1V1H0Z' },
  album: { name: '横幅', ratio: 16 / 9, d: 'M.028 0H.972A.028 .05 0 0 0 1 .05V.95A.028 .05 0 0 0 .972 1H.028A.028 .05 0 0 0 0 .95V.05A.028 .05 0 0 0 .028 0Z' },
  begonia: { name: '海棠', ratio: 1.16, d: 'M.19 .19A.348 .348 0 0 1 .81 .19A.348 .348 0 0 1 .81 .81A.348 .348 0 0 1 .19 .81A.348 .348 0 0 1 .19 .19Z' },
  octagon: { name: '八方', ratio: 1.4, d: 'M.18 0H.82L1 .252V.748L.82 1H.18L0 .748V.252Z' },
  scroll: { name: '立轴', ratio: 0.72, d: 'M0 0H1V1H0Z' },
};

export function FrameDefs() {
  return (
    <svg className="defs" aria-hidden="true">
      <defs>
        {Object.entries(SHAPES).map(([k, s]) => (
          <clipPath key={k} id={`w-${k}`} clipPathUnits="objectBoundingBox"><path d={s.d} /></clipPath>
        ))}
        <filter id="brush" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency=".035 .05" numOctaves="3" seed="8" />
          <feDisplacementMap in="SourceGraphic" scale="7" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id="chop" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency=".16" numOctaves="2" seed="3" />
          <feDisplacementMap in="SourceGraphic" scale="1.6" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    </svg>
  );
}

/** 平日是水墨，靠近时颜色从指尖处洇开。 */
export function Bloom({ src, alt, frame, eager, expanded }: { src: string; alt: string; frame: string; eager?: boolean; expanded?: boolean }) {
  const el = useRef<HTMLDivElement>(null);
  const shape = SHAPES[frame] ?? SHAPES.album;
  const move = (e: PointerEvent) => {
    if (el.current?.dataset.model === 'ready' || e.pointerType === 'touch') return;
    const r = el.current!.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.current!.style.setProperty('--mx', (x * 100) + '%');
    el.current!.style.setProperty('--my', (y * 100) + '%');
    el.current!.style.setProperty('--tilt-x', ((x - .5) * 8).toFixed(2) + 'deg');
    el.current!.style.setProperty('--tilt-y', ((.5 - y) * 8).toFixed(2) + 'deg');
  };
  const leave = () => {
    el.current?.style.setProperty('--tilt-x', '0deg');
    el.current?.style.setProperty('--tilt-y', '0deg');
  };
  const loading = eager ? 'eager' : 'lazy';
  return (
    <div className="bloom" ref={el} onPointerEnter={move} onPointerMove={move} onPointerLeave={leave} style={{ '--ratio': shape.ratio } as CSSProperties}>
      <div className="bloom-clip" style={{ clipPath: `url(#w-${frame in SHAPES ? frame : 'album'})` }}>
        <img className="bloom-ink" src={src} alt={alt} loading={loading} draggable={false} />
        <img className="bloom-color" src={src} alt="" loading={loading} draggable={false} />
      </div>
      <svg className="bloom-rim" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true"><path d={shape.d} vectorEffect="non-scaling-stroke" /></svg>
      <WorkWindow shape={shape} src={src} expanded={expanded} />
    </div>
  );
}
