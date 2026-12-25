import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { WorkLink } from '../WorkPassage';
import { request, useGet, type ApiError, type MessagePage, type Site, type Work } from '../api';
import { SHAPES } from '../Frame';

const KEY = 'yunjian-token';
const CATEGORIES = ['三维', '影像', '网站', '游戏'];
type Draft = Omit<Work, 'id' | 'petals' | 'features' | 'tech' | 'gallery'> & { features: string; tech: string; gallery: string };

const blank = (): Draft => ({
  slug: '', title: '', category: '网站', year: new Date().getFullYear(), frame: 'album', summary: '', description: '',
  features: '', tech: '', cover: '', gallery: '', video: '', demoUrl: '', repoUrl: '', featured: false, sort: 0,
});
const toDraft = ({ id: _i, petals: _p, ...w }: Work): Draft => ({ ...w, features: w.features.join('\n'), tech: w.tech.join('、'), gallery: w.gallery.join('\n') });
const lines = (s: string, by = /\n/) => s.split(by).map((x) => x.trim()).filter(Boolean);

function Login({ onOk }: { onOk: (t: string) => void }) {
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try { await request('GET', '/api/admin/session', undefined, token.trim()); onOk(token.trim()); } catch (err) { setError((err as ApiError).message); }
  };
  return (
    <form className="login" onSubmit={submit}>
      <h1>砚台</h1>
      <p>在这里添画、改字、收拾留言。口令写在项目目录的 .env 文件里，名为 ADMIN_TOKEN。</p>
      <label><span>管理口令</span><input type="password" autoComplete="current-password" value={token} onChange={(e) => setToken(e.target.value)} required /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="stamp">开砚</button>
    </form>
  );
}

function WorkForm({ work, token, done, cancel }: { work?: Work; token: string; done: (msg: string) => void; cancel: () => void }) {
  const [d, setD] = useState<Draft>(() => (work ? toDraft(work) : blank()));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const bind = (k: keyof Draft) => ({
    value: String(d[k]),
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => { const v = e.target.value; setD((x) => ({ ...x, [k]: k === 'year' || k === 'sort' ? Number(v) : v })); },
    'aria-invalid': Boolean(errors[k]) || undefined,
  });
  const upload = (k: 'cover' | 'gallery' | 'video') => async (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    setErrors({});
    try {
      for (const f of files) {
        setBusy(`正在上传 ${f.name}`);
        const { url } = await request<{ url: string }>('POST', '/api/uploads', f, token);
        setD((x) => ({ ...x, [k]: k === 'gallery' ? [...lines(x.gallery), url].join('\n') : url }));
      }
    } catch (err) { setErrors({ [k]: (err as ApiError).message }); }
    setBusy('');
  };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy('正在保存');
    setErrors({});
    const { sort, ...rest } = d;
    const body = { ...rest, features: lines(d.features), tech: lines(d.tech, /[、,，\n]/), gallery: lines(d.gallery), ...((work || sort) && { sort }) };
    try {
      await request(work ? 'PATCH' : 'POST', work ? `/api/works/${work.slug}` : '/api/works', body, token);
      done(work ? `《${d.title}》已改好` : `《${d.title}》已入卷`);
    } catch (err) {
      const x = err as ApiError;
      setErrors({ ...x.fields, form: x.message });
      setBusy('');
    }
  };
  const field = (k: keyof Draft, label: string, el: React.ReactNode, hint?: string) => (
    <label className={`f f-${k}`}><span>{label}{hint && <small>{hint}</small>}</span>{el}{errors[k] && <em>{errors[k]}</em>}</label>
  );
  return (
    <form className="work-form" onSubmit={save}>
      <h2>{work ? `改《${work.title}》` : '添一幅新作'}</h2>
      {field('title', '作品名', <input {...bind('title')} required />)}
      {field('slug', '网址标识', <input {...bind('slug')} required pattern="[a-z0-9]+(-[a-z0-9]+)*" />, '小写字母、数字、连字符')}
      {field('category', '门类', <select {...bind('category')}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>)}
      {field('year', '年份', <input type="number" {...bind('year')} required />)}
      {field('frame', '窗形', <select {...bind('frame')}>{Object.entries(SHAPES).filter(([k]) => k !== 'fan' || d.frame === k).map(([k, s]) => <option key={k} value={k}>{s.name}</option>)}</select>)}
      {field('sort', '次序', <input type="number" {...bind('sort')} />, work ? '越小越靠前' : '填 0 则排在最后')}
      {field('summary', '一句话介绍', <input {...bind('summary')} />)}
      {field('description', '正文', <textarea rows={6} {...bind('description')} />, '空一行分段')}
      {field('features', '看点', <textarea rows={3} {...bind('features')} />, '每行一条')}
      {field('tech', '用笔', <input {...bind('tech')} />, '用顿号隔开')}
      <div className="f f-cover"><label><span>封面</span><input {...bind('cover')} /></label><input type="file" aria-label="上传封面" accept="image/jpeg,image/png,image/webp" onChange={upload('cover')} />{errors.cover && <em>{errors.cover}</em>}{d.cover && <img src={d.cover} alt="封面预览" />}</div>
      <div className="f f-gallery"><label><span>更多图片<small>每行一个地址</small></span><textarea rows={3} {...bind('gallery')} /></label><input type="file" multiple aria-label="上传更多图片" accept="image/jpeg,image/png,image/webp" onChange={upload('gallery')} />{errors.gallery && <em>{errors.gallery}</em>}</div>
      <div className="f f-video"><label><span>短片</span><input {...bind('video')} /></label><input type="file" aria-label="上传短片" accept="video/mp4" onChange={upload('video')} />{errors.video && <em>{errors.video}</em>}</div>
      {field('demoUrl', '在线体验地址', <input {...bind('demoUrl')} />)}
      {field('repoUrl', '源码地址', <input {...bind('repoUrl')} />)}
      <div className="form-end">
        {errors.form && <p className="form-error" role="alert">{errors.form}</p>}
        <button className="stamp" disabled={Boolean(busy)}>{busy || '保存'}</button>
        <button type="button" className="ink-link" onClick={cancel}>不改了</button>
      </div>
    </form>
  );
}

function SiteForm({ site, token, done }: { site: Site; token: string; done: (m: string) => void }) {
  const [d, setD] = useState(site);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = async (e: FormEvent) => {
    e.preventDefault();
    try { await request('PATCH', '/api/site', d, token); setErrors({}); done('资料已改好'); } catch (err) { setErrors({ ...(err as ApiError).fields, form: (err as ApiError).message }); }
  };
  const row = (k: keyof Site, label: string, long = false) => (
    <label className="f f-summary"><span>{label}</span>{long ? <textarea rows={4} value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} /> : <input value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} />}{errors[k] && <em>{errors[k]}</em>}</label>
  );
  return (
    <form className="work-form" onSubmit={save}>
      <h2>站点资料</h2>
      {row('name', '名字')}{row('tagline', '题句')}{row('bio', '自述', true)}{row('email', '邮箱')}{row('github', 'GitHub 主页')}{row('bilibili', '哔哩哔哩主页')}
      <div className="form-end">{errors.form && <p className="form-error" role="alert">{errors.form}</p>}<button className="stamp">保存</button></div>
    </form>
  );
}

function Desk({ token, leave }: { token: string; leave: () => void }) {
  const works = useGet<{ items: Work[] }>('/api/works');
  const site = useGet<Site>('/api/site');
  const notes = useGet<MessagePage>('/api/messages?limit=50');
  const [tab, setTab] = useState<'works' | 'notes' | 'site'>('works');
  const [editing, setEditing] = useState<Work | 'new'>();
  const [toast, setToast] = useState('');
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 4000); return () => clearTimeout(t); }, [toast]);
  const done = (m: string) => { setToast(m); setEditing(undefined); works.reload(); site.reload(); scrollTo({ top: 0 }); };
  const remove = async (path: string, label: string, reload: () => void) => {
    if (!confirm(`确定删除${label}？删除后无法恢复。`)) return;
    try { await request('DELETE', path, undefined, token); setToast(`${label}已删除`); reload(); } catch (e) { setToast((e as ApiError).message); }
  };
  return (
    <div className="studio">
      <header>
        <h1>砚台</h1>
        <div className="filters" role="group" aria-label="管理内容">
          {([['works', '作品'], ['notes', '留言'], ['site', '资料']] as const).map(([k, l]) => <button key={k} aria-pressed={tab === k} onClick={() => { setTab(k); setEditing(undefined); }}>{l}</button>)}
          <button onClick={leave}>收砚</button>
        </div>
      </header>
      <p className="toast" role="status">{toast}</p>
      {tab === 'works' && (editing
        ? <WorkForm work={editing === 'new' ? undefined : editing} token={token} done={done} cancel={() => setEditing(undefined)} />
        : <>
          <button className="stamp" onClick={() => setEditing('new')}>添一幅新作</button>
          <ul className="desk-list">
            {works.data?.items.map((w) => (
              <li key={w.slug}><img src={w.cover} alt="" loading="lazy" /><div><WorkLink work={w}>{w.title}</WorkLink><small>{w.category}，{w.year}，收到 {w.petals} 瓣樱花</small></div>
                <button className="ink-link" onClick={() => { setEditing(w); scrollTo({ top: 0 }); }} aria-label={`修改${w.title}`}>修改</button><button className="ink-link" onClick={() => remove(`/api/works/${w.slug}`, `《${w.title}》`, works.reload)} aria-label={`删除${w.title}`}>删除</button></li>
            ))}
          </ul>
        </>)}
      {tab === 'notes' && (
        <ul className="desk-list">
          {notes.data?.items.map((m) => <li key={m.id}><div><p>{m.content}</p><small>{m.name}，{new Date(m.createdAt).toLocaleString('zh-CN')}</small></div><button className="ink-link" onClick={() => remove(`/api/messages/${m.id}`, `${m.name}的留言`, notes.reload)} aria-label={`删除${m.name}的留言`}>删除</button></li>)}
          {notes.data?.items.length === 0 && <li>还没有人留言。</li>}
        </ul>
      )}
      {tab === 'site' && site.data && <SiteForm site={site.data} token={token} done={done} />}
    </div>
  );
}

export default function Studio() {
  const [token, setToken] = useState(() => sessionStorage.getItem(KEY) ?? '');
  useEffect(() => { document.title = '砚台 · 云见'; }, []);
  const put = (t: string) => { t ? sessionStorage.setItem(KEY, t) : sessionStorage.removeItem(KEY); setToken(t); };
  return token ? <Desk token={token} leave={() => put('')} /> : <Login onOk={put} />;
}
