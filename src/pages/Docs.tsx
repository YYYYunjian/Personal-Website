import { useEffect, useState, type FormEvent } from 'react';
import { useGet } from '../api';

type Schema = { $ref?: string; type?: string | string[]; description?: string; enum?: string[]; items?: Schema; properties?: Record<string, Schema> };
type Body = { description?: string; content?: Record<string, { schema: Schema; example?: unknown }> };
type Op = {
  tags: string[]; operationId: string; summary: string; description?: string; security?: unknown;
  parameters?: { name: string; in: string; required?: boolean; description?: string; schema: Schema; example?: unknown }[];
  requestBody?: Body; responses: Record<string, Body>;
};
type Spec = { info: { title: string; description: string }; tags: { name: string }[]; paths: Record<string, Record<string, Op>>; components: { schemas: Record<string, Schema> } };

const typeOf = (s: Schema): string => (s.$ref ? s.$ref.split('/').pop()! : s.type === 'array' ? `${typeOf(s.items!)}[]` : [s.type].flat().join(' | '));
const note = (s: Schema, d = s.description) => [d, s.enum && `可选：${s.enum.join('、')}`].filter(Boolean).join('。');
const JSON_TYPE = 'application/json';

function Fields({ rows }: { rows: { name: string; required?: boolean; type: string; note: string }[] }) {
  return (
    <div className="table"><table>
      <thead><tr><th>字段</th><th>类型</th><th>说明</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.name}><td><code>{r.name}</code>{r.required && <em>必填</em>}</td><td>{r.type}</td><td>{r.note}</td></tr>)}</tbody>
    </table></div>
  );
}

/** 公开的读取接口可以直接在页面里试。 */
function Try({ path, op }: { path: string; op: Op }) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(op.parameters?.filter((p) => p.example).map((p) => [p.name, String(p.example)]) ?? []));
  const [out, setOut] = useState<{ status: string; text: string }>();
  const send = async (e: FormEvent) => {
    e.preventDefault();
    const query = new URLSearchParams();
    let url = path;
    for (const p of op.parameters ?? []) {
      const v = values[p.name]?.trim();
      if (p.in === 'path') url = url.replace(`{${p.name}}`, encodeURIComponent(v || '-'));
      else if (v) query.set(p.name, v);
    }
    try {
      const res = await fetch(query.size ? `${url}?${query}` : url);
      setOut({ status: `${res.status}`, text: JSON.stringify(await res.json(), null, 2) });
    } catch { setOut({ status: '失败', text: '连不上服务器' }); }
  };
  return (
    <form className="try" onSubmit={send}>
      {op.parameters?.map((p) => <label key={p.name}><span>{p.name}</span><input value={values[p.name] ?? ''} onChange={(e) => setValues({ ...values, [p.name]: e.target.value })} /></label>)}
      <button className="stamp">发送请求</button>
      {out && <pre tabIndex={0}><b>{out.status}</b>{'\n'}{out.text}</pre>}
    </form>
  );
}

function Endpoint({ path, method, op }: { path: string; method: string; op: Op }) {
  const body = op.requestBody?.content?.[JSON_TYPE];
  const success = Object.entries(op.responses).find(([s]) => +s < 300);
  const example = success?.[1].content?.[JSON_TYPE]?.example;
  return (
    <section className="endpoint" id={op.operationId}>
      <h3>{op.summary}{op.security ? <em>需口令</em> : null}</h3>
      <p className="route" data-method={method}><b>{method.toUpperCase()}</b><code>{path}</code></p>
      {op.description && <p>{op.description}</p>}
      {op.parameters && <Fields rows={op.parameters.map((p) => ({ name: p.name, required: p.required, type: typeOf(p.schema), note: note(p.schema, p.description) }))} />}
      <div className="samples">
        {body && <figure><figcaption>请求体</figcaption><pre tabIndex={0}>{JSON.stringify(body.example, null, 2)}</pre></figure>}
        {example !== undefined && <figure><figcaption>返回 {success![0]}</figcaption><pre tabIndex={0}>{JSON.stringify(example, null, 2)}</pre></figure>}
      </div>
      <ul className="codes">{Object.entries(op.responses).map(([s, r]) => <li key={s}><code>{s}</code> {r.description}</li>)}</ul>
      {method === 'get' && !op.security && <Try path={path} op={op} />}
    </section>
  );
}

export default function Docs() {
  const { data: spec, error, reload } = useGet<Spec>('/api/openapi.json');
  useEffect(() => { document.title = '接口文档 · 云见'; }, []);
  if (error && !spec) return <section className="blank" role="alert"><h1>墨迹未干</h1><p>{error.message}</p><button className="ink-link" onClick={reload}>再试一次</button></section>;
  if (!spec) return <div className="blank" aria-busy="true" />;
  const groups = spec.tags.map(({ name }) => ({
    name,
    ops: Object.entries(spec.paths).flatMap(([path, ms]) => Object.entries(ms).filter(([, op]) => op.tags.includes(name)).map(([method, op]) => ({ path, method, op }))),
  }));
  return (
    <div className="docs">
      <nav aria-label="接口目录">
        {groups.map((g) => (
          <div key={g.name}><h2>{g.name}</h2><ul>{g.ops.map(({ op, method }) => <li key={op.operationId}><a href={`#${op.operationId}`} data-method={method}>{op.summary}</a></li>)}</ul></div>
        ))}
        <div><h2>其他</h2><ul><li><a href="#schemas">数据结构</a></li><li><a href="/api/openapi.json" target="_blank" rel="noreferrer">OpenAPI 文件</a></li></ul></div>
      </nav>
      <div className="docs-body">
        <h1>接口文档</h1>
        <p>{spec.info.description}</p>
        {groups.map((g) => g.ops.map((e) => <Endpoint key={e.op.operationId} {...e} />))}
        <section className="endpoint" id="schemas">
          <h3>数据结构</h3>
          {Object.entries(spec.components.schemas).map(([name, s]) => (
            <div key={name}><h4>{name}</h4><Fields rows={Object.entries(s.properties ?? {}).map(([k, v]) => ({ name: k, type: typeOf(v), note: note(v) }))} /></div>
          ))}
        </section>
      </div>
    </div>
  );
}
