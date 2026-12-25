import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';
import { calm, useAtmosphere } from './Atmosphere';
import { FoxPond } from './ink/FoxPond';
import './hero-sigil.css';

// 各簇花心在原画中的相对位置。
const flowers = [[.21, .416], [.29, .56], [.265, .695], [.43, .72]];
const petalCount = 24;

export function HeroSigil() {
  const art = useRef<HTMLButtonElement>(null);
  const petals = useRef<HTMLSpanElement>(null);
  const cursor = useRef(0);
  const lastFlower = useRef(-1);
  const resetTimer = useRef(0);
  const { bloom } = useAtmosphere();
  const surface = useRef<HTMLCanvasElement>(null);
  const pond = useRef<FoxPond | null>(null);
  useEffect(() => {
    const context = surface.current?.getContext('2d');
    if (context) pond.current = new FoxPond(context);
    return () => {
      window.clearTimeout(resetTimer.current);
      pond.current?.destroy();
      pond.current = null;
    };
  }, []);

  // 循环使用有限的花瓣。每片仅在被拂动时播放一次，动画结束后回到透明状态。
  const scatter = (flower: number, count: number) => {
    const layer = petals.current;
    if (!layer || calm()) return;
    const reach = layer.clientWidth;
    for (let i = 0; i < count; i++) {
      const petal = layer.children[cursor.current++ % petalCount] as HTMLElement;
      const [x, y] = flowers[flower < 0 ? i % flowers.length : flower];
      const drift = reach * (.1 + Math.random() * .23) * (Math.random() > .62 ? 1 : -1);
      const lift = reach * (.07 + Math.random() * .19);
      const turn = drift < 0 ? -1 : 1;
      const fall = reach * (.2 + Math.random() * .32);
      const size = .6 + Math.random() * .65;
      petal.getAnimations().forEach(a => a.cancel());
      petal.style.left = x * 100 + '%';
      petal.style.top = y * 100 + '%';
      const pose = (dx: number, dy: number, angle: number, fold: number) =>
        `translate(${dx}px, ${dy}px) rotate(${angle * turn}deg) scale(${size * fold}, ${size})`;
      petal.animate([
        { opacity: 0, transform: pose(0, 0, 0, .2) },
        { opacity: .94, transform: pose(.42 * drift, -.78 * lift, 72, 1), offset: .15 },
        { opacity: .98, transform: pose(.82 * drift, -lift, 145, .48), offset: .31 },
        { opacity: .92, transform: pose(drift, -.46 * lift, 207, -.87), offset: .5 },
        { opacity: .78, transform: pose(.74 * drift, fall * .31, 300, -.3), offset: .72 },
        { opacity: 0, transform: pose(1.2 * drift, fall, 422, .83) },
      ], { duration: 1850 + Math.random() * 1100, delay: Math.random() * 180, easing: 'cubic-bezier(.2,.4,.51,1)' });
    }
  };

  const move = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === 'touch' || calm()) return;
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - left) / width;
    const y = (event.clientY - top) / height;
    const style = event.currentTarget.style;
    pond.current?.pass(x*1000, y*1000);
    style.setProperty('--eye-power', String(Math.max(0,1-Math.hypot(x-.643,y-.31)*4)));
    style.setProperty('--tail-power', String(Math.max(0,1-Math.hypot(x-.69,y-.74)*3.8)));
    style.setProperty('--fox-x', `${(x - .5) * 6}deg`);
    style.setProperty('--fox-y', `${(.5 - y) * 4}deg`);
    style.setProperty('--glint-x', x * 100 + '%');
    style.setProperty('--glint-y', y * 100 + '%');
    const flower = flowers.findIndex(([u, v]) => Math.hypot(x - u, y - v) < .085);
    if (flower >= 0 && flower !== lastFlower.current) scatter(flower, 4);
    lastFlower.current = flower;
  };

  const leave = (event: PointerEvent<HTMLButtonElement>) => {
    lastFlower.current = -1;
    pond.current?.leave();
    for (const variable of ['--eye-power', '--tail-power', '--fox-x', '--fox-y', '--glint-x', '--glint-y']) {
      event.currentTarget.style.removeProperty(variable);
    }
  };

  const blossom = (event: MouseEvent<HTMLButtonElement>) => {
    const el = event.currentTarget;
    if (calm()) return;
    const box = el.getBoundingClientRect();
    const x = event.detail ? event.clientX - box.left : box.width * .51;
    const y = event.detail ? event.clientY - box.top : box.height * .48;
    pond.current?.summon(1000*x/box.width,1000*y/box.height);
    bloom(box.left+x, box.top+y, { ink: .74, size: 1.2 });
    scatter(-1, 14);
    el.dataset.bloom = 'true';
    window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => {
      if (art.current) delete art.current.dataset.bloom;
    }, 1500);
  };

  return <button
    ref={art}
    className="hero-sigil"
    type="button"
    aria-label="云见，白狐与彼岸花。轻触画卷，拂落蓝色花瓣，唤出双鱼"
    onPointerMove={move}
    onPointerLeave={leave}
    onPointerCancel={leave}
    onClick={blossom}
  >
    <span className="hero-sigil-art" aria-hidden="true">
      <img src="/white-fox-ink.webp" alt="" draggable="false" fetchPriority="high" />
      <svg className="hero-sigil-thread" viewBox="0 0 1000 1000" fill="none">
        <path className="fox-tail" d="M807 486C782 636 635 756 499 767C611 797 742 624 773 714C800 787 694 881 584 879M849 451Q808 644 648 706M544 801Q680 788 731 737" />
        <path className="fox-brow" d="M608 303Q606 289 621 277Q610 297 618 306M622 282Q624 275 637 271M634 323Q663 297 676 301M654 332Q673 326 695 304"/>
      </svg>
      <span className="hero-sigil-eye" />
      <span className="hero-sigil-glint" />
      <svg className="hero-sigil-rim" viewBox="0 0 1000 1000" fill="none">
        <circle cx="500" cy="472" r="454" strokeDasharray="415 62 8 17 2 140 310 454 103 25 12 80 247 1000" />
        <circle cx="500" cy="472" r="468" strokeDasharray="66 520 251 811 64 16 3 33 374 840" />
        <path fill="currentColor" stroke="none" d="M953 459L956 470L964 472L956 474L953 485L950 474L942 472L950 470Z"/>
      </svg>
    </span>
    <canvas ref={surface} className="fox-pond" width="1" height="1" aria-hidden="true" />
    <span ref={petals} className="hero-sigil-petals" aria-hidden="true">
      {Array.from({ length: petalCount }, (_, i) => <i key={i} />)}
    </span>
    <span className="hero-sigil-caption" aria-hidden="true">轻触 · 花落鱼游</span>
  </button>;
}
