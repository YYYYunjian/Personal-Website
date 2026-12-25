import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { hanzi, type Work } from './api';
import { calm, useAtmosphere } from './Atmosphere';
import './brush-cloud.css';

type Box = { x: number; y: number; w: number; h: number };

// 先落主笔，再向外散开。按实际字宽找最近的空位，字库或屏宽变化时重新排布。
function compose(list: HTMLUListElement) {
  const width = list.clientWidth;
  if (!width) return;
  const words = Array.from(list.querySelectorAll('li'));
  const sizes = words.map(el => ({ w: el.offsetWidth, h: el.offsetHeight }));
  const compact = width < 550;
  const gap = compact ? 3 : 9;
  const boxes: Box[] = [];
  const start = Math.max(compact ? 356 : 340, Math.min(485, width * .54));
  let height = start;
  for (const [i, { w, h }] of sizes.entries()) {
    const angle = i * -2.4 + 1.45;
    const spread = Math.min(.4, Math.sqrt(i) * .119);
    const cx = width * (.5 + Math.cos(angle) * spread);
    const cy = start * (.5 + Math.sin(angle) * spread);
    // 最接近目标的位置只可能在目标点、边缘或已排好的字旁。
    const xs = [cx - w / 2, 0, width - w], ys = [cy - h / 2, 0, height - h];
    for (const b of boxes) {
      xs.push(b.x - gap - w, b.x + b.w + gap);
      ys.push(b.y - gap - h, b.y + b.h + gap);
    }
    let best = Infinity;
    let slot = { x: (width - w) / 2, y: height + gap, w, h };
    for (const left of xs) for (const top of ys) {
      const x = Math.round(Math.max(0, Math.min(width - w, left)));
      const y = Math.round(Math.max(0, Math.min(height - h, top)));
      const score = ((x + w / 2 - cx) / width) ** 2 + ((y + h / 2 - cy) / start) ** 2;
      if (score >= best || boxes.some(b => x < b.x + b.w + gap && x + w + gap > b.x &&
        y < b.y + b.h + gap && y + h + gap > b.y)) continue;
      best = score;
      slot = { x, y, w, h };
    }
    boxes.push(slot);
    height = Math.max(height, slot.y + h);
  }
  list.style.height = height + 'px';
  boxes.forEach(({ x, y }, i) => {
    words[i].style.left = x + 'px';
    words[i].style.top = y + 'px';
  });
}

export function BrushCloud({ works, pick, selected }: {
  works: Work[]; pick: (tech: string) => void; selected?: string;
}) {
  const list = useRef<HTMLUListElement>(null);
  const { burst, bloom } = useAtmosphere();
  const [active, setActive] = useState<string>();
  const words = useMemo(() => {
    const counts = new Map<string, number>();
    for (const work of works) for (const name of new Set(work.tech)) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...counts].sort((a, b) => b[1] - a[1]);
  }, [works]);
  const focus = words.find(([name]) => name === active);

  useLayoutEffect(() => {
    const el = list.current;
    if (!el || !words.length) return;
    compose(el);
    const observer = new ResizeObserver(() => compose(el));
    observer.observe(el);
    for (const word of el.children) observer.observe(word);
    return () => observer.disconnect();
  }, [words]);

  return (
    <section id="brushes" className="brush-cloud" data-reveal="" aria-labelledby="brush-title">
      <header className="brush-title">
        <div>
          <h2 id="brush-title">常用的笔</h2>
          <span aria-hidden="true">笔墨</span>
        </div>
        <p>{hanzi(words.length)}支笔<i />{hanzi(works.length)}件作品</p>
      </header>
      <div className="brush-scene">
        <div aria-hidden="true" className="brush-moon" />
        <ul className="brush-words" ref={list} aria-label="按创作工具查看作品">
          {words.map(([name, count], index) => {
            const weight = (count - 1) / Math.max(1, words[0][1] - 1);
            return (
              <li key={name} style={{ '--weight': weight, '--delay': Math.min(index, 16) * 54 + 'ms' } as CSSProperties}>
                <button type="button" aria-label={`${name}，${count} 件作品`} aria-pressed={selected === name}
                  onMouseEnter={() => setActive(name)} onMouseLeave={() => setActive(undefined)}
                  onFocus={() => setActive(name)} onBlur={() => setActive(undefined)}
                  onClick={e => {
                    if (!calm()) {
                      const { x, y, width, height } = e.currentTarget.getBoundingClientRect();
                      bloom(x + width / 2, y + height / 2, { ink: .22, pink: .32, size: .8 });
                      burst(x + width / 2, y + height / 2, 10);
                    }
                    setActive(undefined);
                    pick(name);
                  }}>
                  <span>{name}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="brush-caption">
          {focus ? <span>{focus[0]} · {hanzi(focus[1])}件作品 ↗</span> : words.length ? '选一支笔，展阅相关作品' : '静候落笔'}
        </p>
      </div>
    </section>
  );
}
