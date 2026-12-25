import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router';
import { hanzi, hanziYear, useGet, type Site, type Work } from '../api';
import { calm, useAtmosphere } from '../Atmosphere';
import { CherryTree } from '../CherryTree';
import { scrollToSection, Seal } from '../Layout';
import { Notes } from './Notes';
import { WorkLink } from '../WorkPassage';
import { Bloom } from '../Frame';
import { FOLDS, FoldingScreen } from '../FoldingScreen';
import { GardenWindow } from '../Garden';
import { HeroSigil } from '../HeroSigil';
import { experienceFor } from '../experience';

function Hero({ site }: { site?: Site }) {
  const [a, b] = (site?.tagline ?? '以言落笔，以码成画').split(/[，,]/);
  const name = site?.name ?? '云见';
  return (
    <section className="hero" id="scroll-hero" aria-label="卷首">
      <div className="hero-river" aria-hidden="true" />
      <HeroSigil />
      <GardenWindow />
      <div className="hero-canopy"><CherryTree /></div>
      <p className="hero-edition"><span>云见的创作手记</span><span>SELECTED WORKS / 2026</span></p>
      <div className="hero-title hero-title--art">
        <h1 className="hero-name-accessible">{name}</h1>
        <div className="hero-side">
          <p>{a}{b && <><br /><span>{b}</span></>}</p>
          <Seal>{name.slice(0, 2)}</Seal>
        </div>
      </div>
      <p className="hero-footnote">把灵感，写进一座园子。</p>
      <button className="unroll" onClick={() => scrollToSection('screen-room')}>
        <span>展卷</span>
        <svg viewBox="0 0 64 12" aria-hidden="true"><path d="M63 6.5C44 4.8 24 7.6 2 6M10 1.4C7 3.4 4.6 4.9 1.6 6c3.2 1 5.900 2.500 8.600 4.600" /></svg>
      </button>
    </section>
  );
}

const SCROLL_PACE = 1.32;
const WIDE_QUERY = '(min-width: 900px) and (min-aspect-ratio: 11/10)';

function WorkCard({ work, index }: { work: Work; index: number }) {
  const experience = experienceFor(work);
  const [windowOpen, setWindowOpen] = useState(false);
  // 已发布的扇面作品以横幅展出，保留后台存储的原始装帧。
  const frame = work.frame === 'fan' ? 'album' : work.frame;
  return (
    <article className={`work work--${frame}`} style={{ '--delay': `${Math.min(index, 4) * 80}ms` } as CSSProperties}>
      <WorkLink work={work} aria-label={`展阅${work.title}，${experience.label}`}>
        <Bloom src={work.cover} alt={`${work.title}的作品画面`} frame={frame} eager={index < 2} expanded={windowOpen} />
        <div className="inscription">
          <small className="work-order">{String(index + 1).padStart(2, '0')} · {hanziYear(work.year)}</small>
          <h2>{work.title}</h2>
          <p>{work.summary}</p>
          <span className="work-read">展阅作品 <i aria-hidden="true">↗</i></span>
        </div>
      </WorkLink>
      <footer className="work-caption">
        <span className={`experience experience--${experience.kind}`} title={experience.detail}>{experience.label}</span>
        <span className="work-medium">{work.tech.slice(0, 3).join(' / ')}</span>
        <button type="button" className="window-control" aria-label={`${windowOpen ? '合上' : '打开'}${work.title}的窗户`} aria-pressed={windowOpen} onClick={() => setWindowOpen(!windowOpen)}>{windowOpen ? '合窗' : '启窗'}</button>
      </footer>
    </article>
  );
}

function Handscroll({ site, works, error, retry, filter, setFilter }: {
  site?: Site; works?: Work[]; error?: Error; retry: () => void;
  filter: { category?: string; tech?: string }; setFilter: (f: { category?: string; tech?: string }) => void;
}) {
  const stage = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const go = useRef<(id: string, smooth?: boolean) => void>(() => {});
  const { setView, setPetals, burst } = useAtmosphere();
  const [wide, setWide] = useState(() => matchMedia(WIDE_QUERY).matches);
  const [opened, setOpened] = useState(false);
  const previous = useRef(filter);
  const selected = FOLDS.find(f => f.category === filter.category);
  const hasSelection = Boolean(selected || filter.tech);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    works?.forEach(w => m.set(w.category, (m.get(w.category) ?? 0) + 1));
    return m;
  }, [works]);
  const shown = useMemo(() => hasSelection ? works?.filter(w =>
    (!filter.category || w.category === filter.category) && (!filter.tech || w.tech.includes(filter.tech)),
  ) : [], [works, filter.category, filter.tech, hasSelection]);

  useEffect(() => {
    const mq = matchMedia(WIDE_QUERY);
    const change = () => setWide(mq.matches);
    mq.addEventListener('change', change);
    return () => mq.removeEventListener('change', change);
  }, []);

  useLayoutEffect(() => {
    const el = stage.current!, rail = track.current!;
    let distance = 0, origin = 0, stageHeight = innerHeight, current = NaN, written = NaN, raf = 0, last = 0, alive = true, onCanvas = false;
    let animation = 0, autoFrame = 0;
    const reduced = calm();
    const measure = () => {
      if (!alive) return;
      if (wide) {
        distance = Math.max(0, rail.scrollWidth - innerWidth);
        el.style.height = `${innerHeight + distance * SCROLL_PACE}px`;
        origin = el.getBoundingClientRect().top + scrollY;
      } else {
        el.style.removeProperty('height');
        rail.style.removeProperty('transform');
        origin = el.getBoundingClientRect().top + scrollY;
      }
      stageHeight = el.offsetHeight;
    };
    const position = (id: string) => {
      const target = document.getElementById(id);
      if (!target) return scrollY;
      if (!wide || !rail.contains(target)) return Math.max(0, target.getBoundingClientRect().top + scrollY - 108);
      const x = Math.max(0, Math.min(distance, rail.getBoundingClientRect().right - target.getBoundingClientRect().right));
      return origin + x * SCROLL_PACE;
    };
    const stop = () => { cancelAnimationFrame(animation); animation = 0; };
    go.current = (id, smooth = true) => {
      stop();
      measure();
      const destination = position(id);
      if (!smooth || reduced) {
        let attempts = 0;
        const snap = () => {
          measure();
          const end = position(id);
          scrollTo({ top: end, behavior: 'instant' });
          current = NaN;
          // 动态内容进入布局后，浏览器可能需要一帧更新可滚动范围。
          if (Math.abs(scrollY - end) > 2 && attempts++ < 12) animation = requestAnimationFrame(snap);
        };
        snap();
        return;
      }
      const start = scrollY, change = destination - start;
      const duration = Math.min(2100, Math.max(950, Math.abs(change) * .45));
      let began = 0;
      const ease = (t: number) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const travel = (now: number) => {
        began ||= now;
        const t = Math.min(1, (now - began) / duration);
        scrollTo({ top: start + change * ease(t), behavior: 'instant' });
        if (t < 1) animation = requestAnimationFrame(travel);
        else animation = 0;
      };
      animation = requestAnimationFrame(travel);
    };
    const reveal = (event: Event) => {
      const target = event.target as HTMLElement;
      const id = target.id === 'works' ? 'screen-room' : target.id;
      if (!id) return;
      go.current(id, (event as CustomEvent).detail.smooth);
    };
    const followScreenLink = () => {
      if (location.hash === '#screen-room') go.current('screen-room');
    };
    const frame = (now: number) => {
      if (!alive) return;
      const dt = Math.min(48, now - (last || now));
      last = now;
      const relative = scrollY - origin;
      const target = Math.max(0, Math.min(distance, relative / SCROLL_PACE));
      if (!Number.isFinite(current) || reduced || Math.abs(target - current) > innerWidth * 1.6) current = target;
      else current += (target - current) * (1 - Math.exp(-dt / 105));
      if (Math.abs(target - current) < .04) current = target;
      if (wide && current !== written) {
        written = current;
        rail.style.transform = `translate3d(${current.toFixed(2)}px,0,0)`;
        el.style.setProperty('--scroll-progress', String(distance ? current / distance : 0));
      }
      const open = wide ? current > innerWidth * .56 : relative > innerHeight * .68;
      if (open !== onCanvas) { onCanvas = open; setOpened(open); }
      const below = relative > stageHeight - innerHeight * .25;
      setView({ pan: wide && distance ? current / distance * 1.5 : 0, fade: below ? .15 : open ? .3 : .82 });
      raf = requestAnimationFrame(frame);
    };
    const key = (event: KeyboardEvent) => {
      if (!wide || !onCanvas || (event.target as HTMLElement).closest('input,textarea,select')) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        stop();
        scrollBy({ top: (event.key === 'ArrowLeft' ? 1 : -1) * innerWidth * .5, behavior: reduced ? 'instant' : 'smooth' });
      }
      if (event.key === 'Escape') go.current('screen-room');
    };
    const focus = (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      const article = target.closest<HTMLElement>('.work, .screen-leaf');
      if (!wide || !article || !rail.contains(article)) return;
      const rect = article.getBoundingClientRect();
      if (rect.left < 20 || rect.right > innerWidth - 20) {
        // 聚焦单扇时按整座屏风定位，避免追着转动中的折面滚动。
        if (article.matches('.screen-leaf')) return go.current('screen-room', false);
        const x = Math.max(0, Math.min(distance, rail.getBoundingClientRect().right - rect.right - innerWidth * .06));
        stop();
        scrollTo({ top: origin + x * SCROLL_PACE, behavior: 'instant' });
      }
    };
    const horizontalWheel = (event: WheelEvent) => {
      if (!wide || Math.abs(event.deltaX) < Math.abs(event.deltaY) || Math.abs(event.deltaX) < 2) return;
      if (scrollY < origin || scrollY > origin + distance * SCROLL_PACE) return;
      event.preventDefault();
      stop();
      scrollBy({ top: event.deltaX, behavior: 'instant' });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(rail);
    window.addEventListener('resize', measure);
    window.addEventListener('wheel', stop, { passive: true });
    window.addEventListener('touchstart', stop, { passive: true });
    window.addEventListener('keydown', key);
    rail.addEventListener('focusin', focus);
    el.addEventListener('wheel', horizontalWheel, { passive: false });
    window.addEventListener('hashchange', followScreenLink);
    document.addEventListener('reveal', reveal);
    document.fonts.ready.then(() => { if (alive) measure(); });
    raf = requestAnimationFrame(frame);
    // 分类更换后，卷首定位到这一类的题签。卷内仍使用原来的横向轨道。
    const changed = previous.current.category !== filter.category || previous.current.tech !== filter.tech;
    previous.current = filter;
    if (changed) autoFrame = requestAnimationFrame(() => {
      measure();
      autoFrame = requestAnimationFrame(() => go.current(hasSelection ? 'screen-gallery' : 'screen-room'));
    });
    return () => {
      alive = false;
      stop();
      cancelAnimationFrame(raf);
      cancelAnimationFrame(autoFrame);
      ro.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchstart', stop);
      window.removeEventListener('keydown', key);
      rail.removeEventListener('focusin', focus);
      el.removeEventListener('wheel', horizontalWheel);
      window.removeEventListener('hashchange', followScreenLink);
      document.removeEventListener('reveal', reveal);
    };
  }, [wide, shown, filter.category, filter.tech, hasSelection, setView]);

  useEffect(() => { setPetals(wide ? 18 : 9); }, [wide, setPetals]);

  const choose = (category: string, event?: MouseEvent<HTMLButtonElement>) => {
    if (event && !calm()) {
      const r = event.currentTarget.getBoundingClientRect();
      burst(r.left + r.width * .5, r.top + r.height * .55, 9);
    }
    if (filter.category === category) go.current('screen-gallery');
    else setFilter({ category });
  };

  return (
    <section ref={stage} className={`stage${wide ? ' stage--wide' : ''}`} id="works" data-open={opened || undefined} aria-label="水墨樱花作品长卷">
      <div className="stage-view">
        <div className="scroll-silk" aria-hidden="true" />
        <div className="track" ref={track}>
          <Hero site={site} />
          <section className="screen-room" id="screen-room" aria-labelledby="screen-heading">
            <header className="screen-intro">
              <p className="screen-eyebrow">THE FOUR GENTLEMEN</p>
              <h2 id="screen-heading">四君子<span> · 四重境</span></h2>
              <p className="screen-caption">借一窗花影<br />收万千灵感</p>
              <span className="section-seal" aria-hidden="true">入园</span>
            </header>
            <div className="screen-collection">
              <FoldingScreen category={filter.category} counts={works ? counts : undefined} choose={choose} />
              <div className="screen-footnote"><span>轻触屏风，展阅作品</span><span>梅 · 兰 · 竹 · 菊</span></div>
              {error && !works && <div className="track-note" role="alert"><p>作品暂未取来，{error.message}</p><button className="ink-link" onClick={retry}>再试一次</button></div>}
            </div>
          </section>
          <section className="screen-gallery" id="screen-gallery" aria-label={selected ? `${selected.category}作品` : '作品画卷'} hidden={!hasSelection}>
            {hasSelection && <>
              <header className="gallery-heading">
                <span className="chapter-number">第{hanzi(selected ? FOLDS.indexOf(selected) + 1 : 5)}境</span>
                <h2>{selected?.category ?? filter.tech}<span>{selected?.mark ?? '笔'}</span></h2>
                <p>{selected?.note ?? `以 ${filter.tech} 落笔的作品`}</p>
                <span className="chapter-count">共 {hanzi(shown?.length ?? 0)} 幅 / SELECTED WORKS</span>
                <button className="close-screen" onClick={() => go.current('screen-room')}><span aria-hidden="true">→</span> 重选一境</button>
              </header>
              {shown?.map((work, index) => <WorkCard key={work.slug} work={work} index={index} />)}
              {shown?.length === 0 && <p className="track-note">这一境还在酝酿，静候新作。</p>}
            </>}
          </section>
          {hasSelection && <section className="scroll-colophon">
            <span className="colophon-circle" aria-hidden="true">续</span>
            <p>长卷有尽，<br />创作无涯。</p>
            <button className="ink-link" onClick={() => go.current('screen-room')}>再访一境 →</button>
            <button className="colophon-about" onClick={() => scrollToSection('about')}>下卷 · 其人 <span aria-hidden="true">↓</span></button>
          </section>}
        </div>
        <div className="scroll-compass" aria-hidden={!opened}>
          <button onClick={() => go.current('screen-room')} tabIndex={opened ? 0 : -1}>四境</button><i />
          {FOLDS.map(fold => <button key={fold.mark} tabIndex={opened ? 0 : -1} aria-pressed={filter.category === fold.category} onClick={e => choose(fold.category, e)}><b>{fold.mark}</b><span>{fold.category}</span></button>)}
          <span className="scroll-compass-hint" aria-hidden="true">← 徐徐展卷</span>
        </div>
        <div className="scroll-scale" aria-hidden="true"><span /><i /><p>一卷山水 · 万象于心</p></div>
      </div>
    </section>
  );
}



function About({ site, works, pick }: { site: Site; works: Work[]; pick: (tech: string) => void }) {
  const tech = useMemo(() => {
    const m = new Map<string, number>();
    works.forEach((w) => w.tech.forEach((t) => m.set(t, (m.get(t) ?? 0) + 1)));
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [works]);
  const cats = useMemo(() => {
    const m = new Map<string, number>();
    works.forEach((w) => m.set(w.category, (m.get(w.category) ?? 0) + 1));
    return [...m];
  }, [works]);
  return (
    <section className="about" id="about" data-reveal="">
      <div className="section-title"><span>THE MAKER</span><h2>其人</h2><i>以热爱为笔</i></div>
      <div className="about-body garden-panel">
        <p className="about-bio">{site.bio}</p>
        <p>卷中现有作品{hanzi(works.length)}件：{cats.map(([c, n]) => `${c}${hanzi(n)}`).join('、')}。</p>
      </div>
      <div className="brushes garden-panel">
        <h3>常用的笔</h3>
        <ul>
          {tech.map(([t, n]) => (
            <li key={t}><button onClick={() => pick(t)} style={{ fontSize: `${(.96 + Math.min(n, 5) * 0.1).toFixed(2)}rem` }} aria-label={`${t}，用于 ${n} 件作品`}>{t}<sup>{n}</sup></button></li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Footer({ site }: { site?: Site }) {
  return (
    <footer className="foot"><p className="foot-colophon">山水一程，幸得相逢。<small>CRAFTED WITH CURIOSITY · 云见</small></p>
      <Seal />
      <nav aria-label="页脚">
        {site?.email && <a href={`mailto:${site.email}`}>{site.email}</a>}
        {site?.github && <a href={site.github} target="_blank" rel="noreferrer">GitHub</a>}
        {site?.bilibili && <a href={site.bilibili} target="_blank" rel="noreferrer">哔哩哔哩</a>}
        <Link to="/docs">接口文档</Link>
        <Link to="/studio">砚台</Link>
      </nav>
    </footer>
  );
}

export function Home() {
  const site = useGet<Site>('/api/site');
  const works = useGet<{ items: Work[] }>('/api/works');
  const [params, setParams] = useSearchParams();
  const category = params.get('category') ?? undefined;
  const tech = params.get('tech') ?? undefined;
  const filter = useMemo(() => ({ category: FOLDS.some(f => f.category === category) ? category : undefined, tech }), [category, tech]);
  const setFilter = (next: { category?: string; tech?: string }) => {
    setParams(next.category ? { category: next.category } : next.tech ? { tech: next.tech } : {}, { replace: true, preventScrollReset: true });
  };
  const { state, key: routeKey } = useLocation();
  const navigation = useNavigationType();
  const ready = Boolean(works.data && site.data);
  const cachedOnMount = useRef(ready);

  useEffect(() => {
    document.title = `${site.data?.name ?? '云见'} · ${site.data?.tagline ?? '以言落笔，以码成画'}`;
  }, [site.data]);

  useEffect(() => {
    const id = state?.section ?? (location.hash.slice(1) || (routeKey === 'default' && (filter.category || filter.tech) ? 'screen-gallery' : ''));
    // 从作品返回时，缓存让画卷可以立即恢复。首次打开带锚点的链接仍须等待排版后定位。
    if (navigation === 'POP' && cachedOnMount.current && scrollY > 0) return;
    if (ready && id) {
      let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => scrollToSection(id, false)); });
      return () => cancelAnimationFrame(frame);
    }
  }, [ready, state, routeKey, navigation]);

  return (
    <>
      <Handscroll site={site.data} works={works.data?.items} error={works.error} retry={() => { works.reload(); site.reload(); }} filter={filter} setFilter={setFilter} />
      {site.data && works.data && <About site={site.data} works={works.data.items} pick={(tech) => setFilter({ tech })} />}
      <Notes />
      <Footer site={site.data} />
    </>
  );
}
