// 由 openapi.js 生成 docs/API.md：npm run docs
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openapi } from './openapi.js';

const { info, tags, paths, components } = openapi;
const typeOf = (s) => (s.$ref ? s.$ref.split('/').pop() : s.type === 'array' ? `${typeOf(s.items)}[]` : [s.type].flat().join(' \\| '));
const note = (s, d) => [d ?? s.description, s.enum && `可选：${s.enum.join('、')}`].filter(Boolean).join('。');
const block = (v) => ['```json', JSON.stringify(v, null, 2), '```'];

const out = [`# ${info.title}`, '', `版本 ${info.version}。${info.description}`, '', '本文件由 `npm run docs` 从 `server/openapi.js` 生成，请勿手改。网页版见 `/docs`，机器可读版见 `/api/openapi.json`。', ''];
for (const { name } of tags) {
  out.push(`## ${name}`, '');
  for (const [path, methods] of Object.entries(paths)) {
    for (const [method, op] of Object.entries(methods)) {
      if (!op.tags.includes(name)) continue;
      out.push(`### ${op.summary}${op.security ? '（需口令）' : ''}`, '', `\`${method.toUpperCase()} ${path}\``, '');
      if (op.description) out.push(op.description, '');
      if (op.parameters) {
        out.push('| 参数 | 位置 | 类型 | 说明 |', '| --- | --- | --- | --- |');
        for (const p of op.parameters) out.push(`| \`${p.name}\`${p.required ? '（必填）' : ''} | ${p.in === 'path' ? '路径' : '查询'} | ${typeOf(p.schema)} | ${note(p.schema, p.description)} |`);
        out.push('');
      }
      const body = op.requestBody?.content['application/json'];
      if (body) out.push('请求体：', '', ...block(body.example), '');
      for (const [status, r] of Object.entries(op.responses)) {
        const example = r.content?.['application/json'].example;
        out.push(`**${status}** ${r.description}`, '', ...(example && status < 300 ? [...block(example), ''] : []));
      }
    }
  }
}
out.push('## 数据结构', '');
for (const [name, s] of Object.entries(components.schemas)) {
  out.push(`### ${name}`, '', '| 字段 | 类型 | 说明 |', '| --- | --- | --- |');
  for (const [k, v] of Object.entries(s.properties)) out.push(`| \`${k}\` | ${typeOf(v)} | ${note(v)} |`);
  out.push('');
}
const dir = join(import.meta.dirname, '..', 'docs');
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'API.md'), out.join('\n'));
console.log('已生成 docs/API.md');
