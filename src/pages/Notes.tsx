import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, request, useGet, type Message, type MessagePage } from '../api';
import { calm, useAtmosphere } from '../Atmosphere';
import { growBranch } from '../ink/tree';

const LIMIT = 140;
const day = (iso: string) => new Date(iso).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' });

/** 挂笺的花枝：进入视野时才落笔。 */
function Branch() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!;
    let raf = 0, drawn = 0, grown = false, seen = false;
    const paint = () => {
      const w = el.clientWidth;
      if (!seen || !w || w === drawn) return;
      drawn = w;
      cancelAnimationFrame(raf);
      const dpr = Math.min(devicePixelRatio || 1, 2);
      el.width = Math.round(w * dpr);
      el.height = Math.round(el.clientHeight * dpr);
      const c = el.getContext('2d')!;
      c.scale(dpr, dpr);
      const steps = growBranch(500, w), start = performance.now(), instant = grown || calm();
      let i = 0;
      const tick = (now: number) => {
        const t = instant ? Infinity : (now - start) / 1000;
        while (i < steps.length && steps[i].at <= t) steps[i++].run(c);
        if (i < steps.length) raf = requestAnimationFrame(tick);
        else grown = true;
      };
      tick(start);
    };
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { seen = true; io.disconnect(); paint(); } }, { threshold: 0.4 });
    const ro = new ResizeObserver(paint);
    io.observe(el);
    ro.observe(el);
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); };
  }, []);
  return <canvas ref={ref} className="branch" aria-hidden="true" />;
}

export function Notes() {
  const { burst } = useAtmosphere();
  const page = useGet<MessagePage>('/api/messages');
  const [extra, setExtra] = useState<{ fresh: Message[]; older: Message[]; next?: number | null }>({ fresh: [], older: [] });
  const [form, setForm] = useState({ name: '', content: '' });
  const [status, setStatus] = useState<{ busy?: boolean; error?: string; done?: boolean }>({});
  const button = useRef<HTMLButtonElement>(null);

  // 重新读到第一页后，本地追加的内容可能与它重复，按编号去重。
  const seen = new Set<number>();
  const items = [...extra.fresh, ...(page.data?.items ?? []), ...extra.older].filter((m) => !seen.has(m.id) && seen.add(m.id));
  const next = extra.next === undefined ? page.data?.nextBefore : extra.next;
  const left = LIMIT - [...form.content].length;

  useEffect(() => {
    if (!status.done) return;
    const t = setTimeout(() => setStatus({}), 5000);
    return () => clearTimeout(t);
  }, [status.done]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.content.trim()) return setStatus({ error: '写下内容和落款，才能挂上枝头' });
    if (left < 0) return setStatus({ error: `超出了 ${-left} 个字` });
    setStatus({ busy: true });
    try {
      const m = await request<Message>('POST', '/api/messages', form);
      setExtra((x) => ({ ...x, fresh: [m, ...x.fresh] }));
      setForm((f) => ({ ...f, content: '' }));
      setStatus({ done: true });
      const r = button.current!.getBoundingClientRect();
      burst(r.left + r.width / 2, r.top, 18);
    } catch (err) {
      setStatus({ error: (err as ApiError).message });
    }
  };
  const more = async () => {
    try {
      const p = await request<MessagePage>('GET', `/api/messages?before=${next}`);
      setExtra((x) => ({ ...x, older: [...x.older, ...p.items], next: p.nextBefore }));
    } catch (err) {
      setStatus({ error: (err as ApiError).message });
    }
  };

  return (
    <section className="notes" id="notes" data-reveal="">
      <div className="section-title"><span>LETTERS IN BLOOM</span><h2>留笺</h2><i>相逢即是有缘</i></div>
      <form className="garden-panel" onSubmit={submit} noValidate>
        <label>
          <span>想说的话</span><small className="form-hint">留几行字，让它随花枝轻轻摇曳。</small>
          <textarea placeholder="风经过的时候，会读到你的来信。" rows={4} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />
        </label>
        <div className="notes-row">
          <label><span>落款</span><input maxLength={20} autoComplete="nickname" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <button className="stamp" ref={button} disabled={status.busy}>{status.busy ? '研墨中' : '挂上枝头'}</button>
        </div>
        <p className="notes-status" role="status" data-bad={Boolean(status.error) || left < 0 || undefined}>
          {status.error ?? (status.done ? '已挂上枝头，多谢。' : left < 30 ? `还可写 ${left} 字` : '')}
        </p>
      </form>
      <div className="hang garden-panel">
        <Branch />
        <div className="line" tabIndex={0} role="region" aria-label="访客留言">
          {items.map((m, i) => (
            <article className="slip" key={m.id} data-tint={m.id % 3} style={{ marginTop: `${[0, 26, 10, 38, 16][m.id % 5]}px`, animationDelay: `${-(i % 7) * 0.9}s` }}>
              <p>{m.content}</p>
              <footer>{m.name}<time dateTime={m.createdAt}>{day(m.createdAt)}</time></footer>
            </article>
          ))}
          {page.data && !items.length && <p className="line-empty">枝头还空着，等第一张笺。</p>}
          {page.error && !page.data && <p className="line-empty">留言没能取来：{page.error.message}</p>}
          {next && <button className="ink-link line-more" onClick={more}>往前翻</button>}
        </div>
      </div>
    </section>
  );
}
