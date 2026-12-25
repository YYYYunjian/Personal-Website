import { useEffect, useRef, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import { hanzi } from './api';
import { calm, useAtmosphere } from './Atmosphere';
import './folding-screen.css';

export const FOLDS = [
  { category: '三维', mark: '梅', art: 'plum', pinyin: 'MÉI', note: '凌寒疏影，照见山河。' },
  { category: '网站', mark: '兰', art: 'orchid', pinyin: 'LÁN', note: '幽谷清芬，落笔成境。' },
  { category: '游戏', mark: '竹', art: 'bamboo', pinyin: 'ZHÚ', note: '虚实相生，入境游心。' },
  { category: '影像', mark: '菊', art: 'chrysanthemum', pinyin: 'JÚ', note: '秋光入画，留住一瞬。' },
] as const;

type Props = {
  category?: string;
  counts?: Map<string, number>;
  choose: (category: string, event: MouseEvent<HTMLButtonElement>) => void;
};

export function FoldingScreen({ category, counts, choose }: Props) {
  const rig = useRef<HTMLDivElement>(null);
  const { night } = useAtmosphere();

  useEffect(() => {
    const el = rig.current!;
    // 观察固定大小的外框，折扇的投影宽度不参与长卷测量。
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio >= .17) el.dataset.spread = '';
      else if (!entry.isIntersecting) delete el.dataset.spread;
    }, { threshold: [0, .17] });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const light = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || calm()) return;
    const el = e.currentTarget;
    const box = el.getBoundingClientRect();
    el.style.setProperty('--sun-x', `${100 * (e.clientX - box.left) / box.width}%`);
    el.style.setProperty('--sun-y', `${100 * (e.clientY - box.top) / box.height}%`);
  };
  const rest = () => {
    rig.current?.style.removeProperty('--sun-x');
    rig.current?.style.removeProperty('--sun-y');
  };

  return (
    <div ref={rig} className="foldscreen" role="group" aria-label="梅兰竹菊，四个作品分类"
      onPointerMove={light} onPointerLeave={rest} onPointerCancel={rest}>
      {FOLDS.map((fold, index) => {
        const active = category === fold.category;
        const count = counts?.get(fold.category) ?? 0;
        return (
          <button className={`screen-leaf screen-leaf--${fold.mark}${active ? ' screen-leaf--active' : ''}`}
            style={{ '--panel': index } as CSSProperties}
            key={fold.category} aria-expanded={active} aria-controls="screen-gallery"
            aria-label={`${fold.mark}，${fold.category}，${counts ? count + ' 件作品，' : ''}点击展卷`}
            onClick={event => choose(fold.category, event)}>
            <span className="leaf-stand" aria-hidden="true" />
            <span className="leaf-silk">
              <span className="leaf-number">0{index + 1}<i> / {fold.pinyin}</i></span>
              <span className="leaf-art" aria-hidden="true">
                <img alt="" src={`/screen/${fold.art}${night ? '-night' : ''}.webp`} width="600" height="720" draggable={false} />
              </span>
              <span className="leaf-title"><strong>{fold.mark}</strong><span>{fold.category}</span></span>
              <span className="leaf-note">{fold.note}</span>
              <span className="leaf-foot">
                <span>{counts ? hanzi(count) : '…'} 件<span>作品</span></span>
                <span className="leaf-action">{active ? '续阅' : '展卷'} <b aria-hidden="true">←</b></span>
              </span>
              <span className="leaf-inlay" aria-hidden="true" />
            </span>
            {index < FOLDS.length - 1 && <span className="leaf-hinge" aria-hidden="true"><i /><i /><i /></span>}
          </button>
        );
      })}
    </div>
  );
}
