import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link, Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router';
import { useAtmosphere } from './Atmosphere';
import { FrameDefs } from './Frame';
import { InkOpening } from './InkOpening';

export function Seal({ children = '云见' }: { children?: string }) {
  return <span className="seal" aria-hidden="true">{[...children].map((c, i) => <i key={i}>{c}</i>)}</span>;
}

/** 首页各段的锚点；从别的页面点过来时先回首页再定位。 */
export function scrollToSection(id: string, smooth = true) {
  document.getElementById(id === 'about' ? 'brushes' : id)?.dispatchEvent(new CustomEvent('reveal', { bubbles: true, detail: { smooth } }));
}

export function Layout() {
  const { night, toggleNight, setView, setPetals } = useAtmosphere();
  const { pathname, search } = useLocation();
  const category = new URLSearchParams(search).get('category');
  const navigate = useNavigate();
  const home = pathname === '/';

  // 光晕只移动已绘制的图层，避免每次移动都让全页重新计算继承样式。
  const glow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!matchMedia('(pointer: fine)').matches) return;
    const layer = glow.current!;
    let frame = 0, x = 0, y = 0;
    const paint = () => {
      frame = 0;
      layer.style.transform = `translate3d(${x}px,${y}px,0)`;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      x = e.clientX;
      y = e.clientY;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      window.removeEventListener('pointermove', move);
      cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    if (!home) { setView({ pan: 0, fade: 0.2 }); setPetals(pathname.startsWith('/works/') ? 10 : 0); }
  }, [home, pathname, setView, setPetals]);

  // 手卷里画面铺满全屏，不加遮挡；正文从顶栏下方经过时才垫一层纸色。
  const [veil, setVeil] = useState(false);
  useEffect(() => {
    const on = () => {
      const brushes = document.getElementById('brushes');
      const wide = document.querySelector('.stage--wide');
      setVeil(home && wide ? Boolean(brushes && brushes.getBoundingClientRect().top < 60) : scrollY > (home ? innerHeight * 0.7 : 24));
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [home, pathname]);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const seen = new WeakSet<Element>();
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.setAttribute('data-revealed', '');
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -35px 0px', threshold: .05 });
    const scan = () => document.querySelectorAll('[data-reveal]').forEach(el => {
      if (seen.has(el)) return;
      seen.add(el);
      el.setAttribute('data-reveal-ready', '');
      observer.observe(el);
    });
    const mutations = new MutationObserver(scan);
    scan();
    mutations.observe(document.getElementById('main')!, { childList: true, subtree: true });
    return () => { observer.disconnect(); mutations.disconnect(); };
  }, [pathname]);

  const choose = (next: string) => (e: MouseEvent) => {
    e.preventDefault();
    if (home && category === next) scrollToSection('screen-gallery');
    else navigate('/?category=' + encodeURIComponent(next), { replace: home, preventScrollReset: true, state: home ? undefined : { section: 'screen-gallery' } });
  };

  const go = (id: string) => (e: MouseEvent) => {
    e.preventDefault();
    if (home) scrollToSection(id);
    else navigate('/', { state: { section: id } });
  };

  return (
    <>
      <FrameDefs />
      <InkOpening />
      <div ref={glow} className="ambient-glow" aria-hidden="true" />
      <div className="paper-grain" aria-hidden="true" />
      <a className="skip" href="#main">跳到正文</a>
      <header className="bar" data-veil={veil || undefined}>
        <Link to="/" className="brand" aria-label="云见，回到首页" onClick={e => { if (home) { e.preventDefault(); scrollToSection('scroll-hero'); } }}><Seal /><span>灵感成园<small>YUNJIAN</small></span></Link>
        <div className="bar-menus">
        <nav className="primary-nav" aria-label="作品一级导航">
          {[['梅', '三维'], ['兰', '网站'], ['竹', '游戏'], ['菊', '影像']].map(([mark, name]) => <a key={mark} href={'/?category=' + encodeURIComponent(name)} onClick={choose(name)} aria-current={home && category === name ? 'page' : undefined}><i>{mark}</i><span>{name}</span></a>)}
        </nav>
        <nav className="secondary-nav" aria-label="更多导航">
          <a href="/#brushes" onClick={go('brushes')}>笔墨</a>
          <a href="/#notes" onClick={go('notes')}>留笺</a>
          <button className="sky" onClick={toggleNight} aria-label={night ? '切换到白昼' : '切换到夜晚'} title={night ? '入昼' : '入夜'}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {night
                ? <path d="M12 3.2v2M12 18.8v2M3.2 12h2M18.8 12h2M5.8 5.8l1.4 1.4M16.8 16.8l1.4 1.4M18.2 5.8l-1.4 1.4M7.2 16.8l-1.4 1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z" />
                : <path d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1Z" />}
            </svg>
          </button>
        </nav>
        </div>
      </header>
      <main id="main" className={'page page--' + (home ? 'home' : pathname.startsWith('/works/') ? 'work' : 'inner')} key={pathname}><Outlet /></main>
      <ScrollRestoration />
    </>
  );
}

export function NotFound({ what = '这一页' }: { what?: string }) {
  useEffect(() => { document.title = '未曾着墨 · 云见'; }, []);
  return (
    <section className="blank">
      <h1>此处留白</h1>
      <p>没有找到{what}，也许它已被收起。</p>
      <Link className="ink-link" to="/">回到画卷</Link>
    </section>
  );
}
