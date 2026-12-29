import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, before, test } from 'node:test';
import { createApp } from './app.js';
import { openDatabase } from './db.js';
import { openapi } from './openapi.js';

const TOKEN = 'test-token';
let server, base, dir, store;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'yunjian-'));
  store = openDatabase(':memory:');
  const app = createApp({ store, adminToken: TOKEN, uploadDir: dir });
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); store.close(); rmSync(dir, { recursive: true }); });

async function call(method, path, body, { token, raw } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(body && !raw && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }) },
    body: raw ? body : body && JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}
const admin = { token: TOKEN };

test('作品列表可按分类、技术与关键词筛选', async () => {
  const all = await call('GET', '/api/works');
  assert.equal(all.body.total, 13);
  const three = await call('GET', `/api/works?category=${encodeURIComponent('三维')}&tech=Three.js`);
  assert.ok(three.body.total > 0);
  assert.ok(three.body.items.every((w) => w.category === '三维' && w.tech.includes('Three.js')));
  const q = await call('GET', `/api/works?q=${encodeURIComponent('鹈鹕')}`);
  assert.deepEqual(q.body.items.map((w) => w.slug), ['pelican']);
});

test('云鬓录可从网站分类、创作工具和关键词找到，详情提供画册和在线入口', async () => {
  const list = await call('GET', '/api/works?' + new URLSearchParams({ category: '网站' }));
  assert.equal(list.body.items[0].slug, 'yunbinlu');
  const search = await call('GET', '/api/works?' + new URLSearchParams({ tech: 'Blender', q: '国风发型' }));
  assert.deepEqual(search.body.items.map(w => w.slug), ['yunbinlu']);
  const { body } = await call('GET', '/api/works/yunbinlu');
  assert.equal(body.demoUrl, 'http://121.43.232.89/');
  assert.equal(body.repoUrl, 'https://github.com/YYYYunjian/Hair');
  assert.equal(new Set([body.cover, ...body.gallery]).size, 4);
});

test('旧库只补录一次云鬓录，保留原有作品和互动，也尊重后台删除', () => {
  const file = join(dir, 'upgrade.db');
  let db = openDatabase(file);
  db.deleteWork('yunbinlu');
  db.deleteWork('xueli');
  const work = db.updateWork('huzhou', { title: '自定标题', sort: 9 });
  db.addPetal(work.id, 'reader');
  db.createMessage({ name: '客', content: '旧留言' });
  const original = db.listWorks();
  db.close();

  const legacy = new DatabaseSync(file);
  legacy.exec('PRAGMA user_version = 0');
  legacy.close();

  db = openDatabase(file);
  assert.equal(db.getWork('yunbinlu').title, '云鬓录');
  assert.deepEqual(db.listWorks().filter(w => w.slug !== 'yunbinlu'), original);
  assert.equal(db.listMessages(10).items[0].content, '旧留言');
  db.deleteWork('yunbinlu');
  db.close();
  db = openDatabase(file);
  assert.deepEqual(db.listWorks(), original);
  db.close();
});

test('写接口都要口令', async () => {
  for (const [path, methods] of Object.entries(openapi.paths)) {
    for (const [method, op] of Object.entries(methods)) {
      if (!op.security) continue;
      const res = await call(method.toUpperCase(), path.replace('{slug}', 'hulingtang').replace('{id}', '1'));
      assert.equal(res.status, 401, `${method} ${path}`);
    }
  }
});

test('作品增改删', async () => {
  const input = { slug: 'new-work', title: '新作', category: '网站', year: 2026, tech: ['React'] };
  assert.equal((await call('POST', '/api/works', input, admin)).status, 201);
  assert.equal((await call('POST', '/api/works', input, admin)).status, 409);
  const patched = await call('PATCH', '/api/works/new-work', { summary: '改过', featured: true }, admin);
  assert.equal(patched.body.summary, '改过');
  assert.equal(patched.body.featured, true);
  assert.deepEqual(patched.body.tech, ['React']);
  assert.equal((await call('PATCH', '/api/works/new-work', { slug: 'hulingtang' }, admin)).status, 409);
  assert.equal((await call('DELETE', '/api/works/new-work', null, admin)).status, 204);
  assert.equal((await call('GET', '/api/works/new-work')).status, 404);
});

test('拒绝危险链接与错误字段', async () => {
  const res = await call('PATCH', '/api/works/hulingtang', { demoUrl: 'javascript:alert(1)', repoUrl: '//evil.example', year: '2026' }, admin);
  assert.equal(res.status, 422);
  assert.deepEqual(Object.keys(res.body.error.fields).sort(), ['demoUrl', 'repoUrl', 'year']);
});

test('同一访客只能赠一瓣', async () => {
  const visitorId = 'visitor-0001';
  assert.deepEqual((await call('POST', '/api/works/huzhou/petals', { visitorId })).body, { petals: 1, added: true });
  assert.deepEqual((await call('POST', '/api/works/huzhou/petals', { visitorId })).body, { petals: 1, added: false });
  assert.equal((await call('POST', '/api/works/huzhou/petals', {})).status, 422);
});

test('留言：校验、翻页、限流、删除', async () => {
  assert.equal((await call('POST', '/api/messages', { name: '客', content: '   ' })).status, 422);
  for (let i = 1; i <= 5; i++) assert.equal((await call('POST', '/api/messages', { name: '客', content: `第${i}张` })).status, 201);
  assert.equal((await call('POST', '/api/messages', { name: '客', content: '第六张' })).status, 429);
  const p1 = (await call('GET', '/api/messages?limit=3')).body;
  assert.deepEqual(p1.items.map((m) => m.content), ['第5张', '第4张', '第3张']);
  const p2 = (await call('GET', `/api/messages?limit=3&before=${p1.nextBefore}`)).body;
  assert.deepEqual(p2.items.map((m) => m.content), ['第2张', '第1张']);
  assert.equal(p2.nextBefore, null);
  assert.equal((await call('DELETE', `/api/messages/${p1.items[0].id}`, null, admin)).status, 204);
});

test('上传按实际内容判断类型', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const ok = await call('POST', '/api/uploads', png, { ...admin, raw: true });
  assert.equal(ok.status, 201);
  assert.equal((await fetch(base + ok.body.url)).headers.get('content-type'), 'image/png');
  assert.equal((await call('POST', '/api/uploads', Buffer.from('<script>alert(1)</script>'), { ...admin, raw: true })).status, 415);
});

test('站点资料与错误格式', async () => {
  assert.equal((await call('PATCH', '/api/site', { email: 'bad' }, admin)).status, 422);
  assert.equal((await call('PATCH', '/api/site', { email: 'a@b.cn' }, admin)).body.email, 'a@b.cn');
  assert.equal((await call('GET', '/api/nope')).body.error.code, 'not_found');
});

test('口令连错会被暂时拦下', async () => {
  let last;
  for (let i = 0; i < 11; i++) last = await call('GET', '/api/admin/session', null, { token: 'wrong' });
  assert.equal(last.status, 429);
});
