import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { hanziYear, request, useGet, visitorId, type ApiError, type Work } from '../api';
import { useAtmosphere } from '../Atmosphere';
import { WorkLink, WorkPassage } from '../WorkPassage';
import { NotFound } from '../Layout';
import { FOLDS } from '../FoldingScreen';
import { WorkAlbum, folio } from '../WorkAlbum';
import '../work-detail.css';
import { experienceFor } from '../experience';

const liked = (slug: string) => localStorage.getItem(`petal:${slug}`) === '1';

function PetalButton({ work }: { work: Work }) {
  const { burst } = useAtmosphere();
  const [state, set] = useState({ n: work.petals, given: liked(work.slug), error: '' });
  const el = useRef<HTMLButtonElement>(null);
  const give = async () => {
    const r = el.current!.getBoundingClientRect();
    burst(r.left + 24, r.top + r.height / 2, 16);
    if (state.given) return;
    try {
      const { petals } = await request<{ petals: number }>('POST', `/api/works/${work.slug}/petals`, { visitorId: visitorId() });
      localStorage.setItem(`petal:${work.slug}`, '1');
      set({ n: petals, given: true, error: '' });
    } catch (e) {
      set((s) => ({ ...s, error: (e as ApiError).message }));
    }
  };
  return (
    <>
      <button className="petal-btn" ref={el} onClick={give} aria-pressed={state.given}>
        <svg viewBox="-12 -13 24 24" aria-hidden="true">{[0, 72, 144, 216, 288].map((a) => <path key={a} transform={`rotate(${a})`} d="M0 0C-5-2.500-4.700-8-1.400-9.500L0-8.300 1.400-9.500C4.700-8 5-2.500 0 0Z" />)}</svg>
        {state.given ? '已赠樱花' : '赠一瓣樱花'}{state.n > 0 && <b>{state.n}</b>}
      </button>
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
    </>
  );
}

export function WorkPage() {
  const { slug = '' } = useParams();
  const { data: detail, error, reload } = useGet<Work>(`/api/works/${encodeURIComponent(slug)}`);
  const all = useGet<{ items: Work[] }>('/api/works').data?.items;
  // 列表有完整的作品数据，导航时先用已加载的内容承接满幅墨色。
  const work = detail ?? (!error ? all?.find(item => item.slug === slug) : undefined);
  const { night } = useAtmosphere();
  useEffect(() => { if (work) document.title = `${work.title} · 云见`; }, [work]);

  if (error?.status === 404) return <NotFound what="这件作品" />;
  if (error && !work) return <section className="blank" role="alert"><h1>墨迹未干</h1><p>{error.message}</p><button className="ink-link" onClick={reload}>再试一次</button></section>;
  if (!work) return <div className="blank" aria-busy="true" />;

  const experience = experienceFor(work);
  const i = all?.findIndex((w) => w.slug === slug) ?? -1;
  const next = all && all.length > 1 && i >= 0 ? all[(i + 1) % all.length] : undefined;
  const host = (() => { try { return new URL(work.repoUrl).host; } catch { return '源码'; } })();

  const fold = FOLDS.find(f => f.category === work.category);
  const back = '/?category=' + encodeURIComponent(work.category);

  return (
    <article className="piece">
      <WorkPassage work={work} />
      <div className="piece-toolbar">
        <span>作品集 {all && i >= 0 && <small>{folio(i + 1)} <i>/</i> {folio(all.length)}</small>}</span>
        <i aria-hidden="true" />
        <Link to={back} state={{ section: 'screen-gallery' }}>回到画卷 →</Link>
      </div>

      <div className="piece-layout">
        <header className="piece-title">
          <div className="piece-moon" aria-hidden="true">
            {fold && <img src={`/screen/${fold.art}${night ? '-night' : ''}.webp`} alt="" />}
          </div>
          <div className="piece-mark">
            <b aria-hidden="true">{fold?.mark ?? '云'}</b>{work.category}
            <i aria-hidden="true" />{hanziYear(work.year)}
          </div>
          <h1 style={{ '--letters': Math.max(5, [...work.title].length) } as React.CSSProperties}>{work.title}</h1>
          <p>{work.summary}</p>
        </header>

        <WorkAlbum key={work.video + work.cover} work={work} />

        <section className="piece-copy" aria-label="作品介绍">
          <div className="piece-prose">
            {work.description.split(/\n\s*\n/).filter(Boolean).map((p, k) => <p key={k}>{p}</p>)}
          </div>
          <div className="piece-experience">
            <span className={`experience experience--${experience.kind}`}>{experience.label}</span>
            {!work.demoUrl && <p>{experience.detail}</p>}
          </div>
          <div className="piece-actions">
            {work.demoUrl && <a className="enter-work" href={work.demoUrl} target="_blank" rel="noreferrer">在线体验 <span aria-hidden="true">↗</span></a>}
            {work.repoUrl && <a className="ink-link" href={work.repoUrl} target="_blank" rel="noreferrer">{host === 'github.com' ? 'GitHub 源码' : host}</a>}
            <PetalButton key={work.slug} work={work} />
          </div>
        </section>
      </div>

      <footer className="piece-end">
        {(work.features.length > 0 || work.tech.length > 0) && (
          <section className="piece-notes">
            <h2>创作札记</h2>
            <div>
              {work.features.length > 0 && <ul>{work.features.map((f, n) => <li key={n}>{f}</li>)}</ul>}
              {work.tech.length > 0 && <p><span>创作工具</span>{work.tech.map((tool, n) => <b key={n}>{tool}</b>)}</p>}
            </div>
          </section>
        )}
        {next && (
          <WorkLink className="piece-next" work={next}>
            <img src={next.cover} alt="" loading="lazy" />
            <span>下一幅 <i>·</i> {next.category}</span>
            <strong>{next.title}</strong>
            <svg viewBox="0 0 60 12" aria-hidden="true"><path d="M0 10h58L48 2" /></svg>
          </WorkLink>
        )}
      </footer>
    </article>
  );
}
