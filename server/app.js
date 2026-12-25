import express from 'express';
import compression from 'compression';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { openapi } from './openapi.js';
import { HttpError, parseMessage, parseNewWork, parseSite, parseWorkPatch } from './validate.js';

const digest = (s) => createHash('sha256').update(s).digest();

/** 固定窗口限流，按来源地址计数。 */
function limiter(max, windowMs) {
  const hits = new Map();
  const live = (key) => {
    const now = Date.now();
    if (hits.size > 5000) for (const [k, h] of hits) if (h.reset < now) hits.delete(k);
    let h = hits.get(key);
    if (!h || h.reset < now) hits.set(key, (h = { n: 0, reset: now + windowMs }));
    return h;
  };
  return {
    blocked: (key) => live(key).n >= max,
    hit: (key) => { live(key).n++; },
  };
}

function sniff(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (buf.toString('latin1', 4, 8) === 'ftyp') return 'mp4';
  return null;
}

export function createApp({ store, adminToken, uploadDir, distDir, trustProxy = false }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxy);
  app.use(compression());
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
    // 在线演示是自带内联脚本的独立网页，不套用主站策略。
    if (!req.path.startsWith('/demos/')) {
      res.set('Content-Security-Policy', "default-src 'self'; img-src 'self' https: data: blob:; media-src 'self' https:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'self'");
    }
    next();
  });

  const api = express.Router();
  const expected = digest(adminToken);
  const badLogins = limiter(10, 10 * 60_000);
  const messageLimit = limiter(5, 10 * 60_000);
  const petalLimit = limiter(60, 60_000);
  const slowDown = () => new HttpError(429, 'rate_limited', '写得太快了，请稍后再试');

  const requireAdmin = (req, _res, next) => {
    if (badLogins.blocked(req.ip)) throw new HttpError(429, 'rate_limited', '口令错误次数过多，请十分钟后再试');
    const token = /^Bearer (.+)$/.exec(req.get('authorization') ?? '')?.[1] ?? '';
    if (!timingSafeEqual(digest(token), expected)) {
      if (token) badLogins.hit(req.ip);
      throw new HttpError(401, 'unauthorized', token ? '管理口令不正确' : '需要管理口令');
    }
    next();
  };
  const findWork = (slug) => {
    const work = store.getWork(slug);
    if (!work) throw new HttpError(404, 'not_found', '没有找到这件作品');
    return work;
  };
  const uniqueSlug = (fn) => {
    try { return fn(); } catch (e) {
      if (/UNIQUE constraint failed: works\.slug/.test(e.message)) throw new HttpError(409, 'slug_taken', '这个标识已被占用');
      throw e;
    }
  };

  // 上传要读原始字节，须排在 JSON 解析之前；先验口令再收文件。
  api.post('/uploads', requireAdmin, express.raw({ type: () => true, limit: '60mb' }), async (req, res) => {
    const ext = Buffer.isBuffer(req.body) ? sniff(req.body) : null;
    if (!ext) throw new HttpError(415, 'unsupported_type', '只支持 JPG、PNG、WebP 和 MP4');
    mkdirSync(uploadDir, { recursive: true });
    const name = `${randomUUID()}.${ext}`;
    await writeFile(join(uploadDir, name), req.body);
    res.status(201).json({ url: `/uploads/${name}` });
  });

  api.use(express.json({ limit: '100kb' }));

  api.get('/health', (_req, res) => res.json({ status: 'ok' }));
  api.get('/openapi.json', (_req, res) => res.json(openapi));
  api.get('/admin/session', requireAdmin, (_req, res) => res.json({ ok: true }));

  api.get('/works', (req, res) => {
    const pick = (k) => (typeof req.query[k] === 'string' ? req.query[k].trim().slice(0, 60) : '');
    const items = store.listWorks({ category: pick('category'), tech: pick('tech'), q: pick('q') });
    res.json({ items, total: items.length });
  });
  api.post('/works', requireAdmin, (req, res) => {
    const input = parseNewWork(req.body);
    res.status(201).json(uniqueSlug(() => store.createWork(input)));
  });
  api.get('/works/:slug', (req, res) => res.json(findWork(req.params.slug)));
  api.patch('/works/:slug', requireAdmin, (req, res) => {
    findWork(req.params.slug);
    const patch = parseWorkPatch(req.body);
    res.json(uniqueSlug(() => store.updateWork(req.params.slug, patch)));
  });
  api.delete('/works/:slug', requireAdmin, (req, res) => {
    findWork(req.params.slug);
    store.deleteWork(req.params.slug);
    res.status(204).end();
  });
  api.post('/works/:slug/petals', (req, res) => {
    const work = findWork(req.params.slug);
    const visitor = req.body?.visitorId;
    if (typeof visitor !== 'string' || !/^[\w-]{8,64}$/.test(visitor)) {
      throw new HttpError(422, 'validation_failed', '有字段填写不正确', { visitorId: '应为 8 至 64 位字母、数字或连字符' });
    }
    if (petalLimit.blocked(req.ip)) throw slowDown();
    petalLimit.hit(req.ip);
    res.json(store.addPetal(work.id, visitor));
  });

  api.get('/messages', (req, res) => {
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));
    const before = Number.parseInt(req.query.before, 10) || null;
    res.json(store.listMessages(limit, before));
  });
  api.post('/messages', (req, res) => {
    const input = parseMessage(req.body);
    if (messageLimit.blocked(req.ip)) throw slowDown();
    messageLimit.hit(req.ip);
    res.status(201).json(store.createMessage(input));
  });
  api.delete('/messages/:id', requireAdmin, (req, res) => {
    if (!store.deleteMessage(Number(req.params.id) || 0)) throw new HttpError(404, 'not_found', '没有找到这条留言');
    res.status(204).end();
  });

  api.get('/site', (_req, res) => res.json(store.getSite()));
  api.patch('/site', requireAdmin, (req, res) => res.json(store.updateSite(parseSite(req.body))));
  api.use((_req, _res) => { throw new HttpError(404, 'not_found', '没有这个接口'); });
  app.use('/api', api);

  app.use('/uploads', express.static(uploadDir, { maxAge: '30d', fallthrough: false }));
  if (distDir && existsSync(distDir)) {
    app.use('/assets', express.static(join(distDir, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
    app.use(express.static(distDir, { setHeaders: (res) => res.set('Cache-Control', 'no-cache') }));
    app.get('/{*path}', (req, res, next) => {
      // 带扩展名的多半是缺失的文件，别用首页冒充。
      if (/\.\w+$/.test(req.path)) return next();
      res.set('Cache-Control', 'no-cache').sendFile(join(distDir, 'index.html'));
    });
  }
  app.use((_req, _res) => { throw new HttpError(404, 'not_found', '页面不存在'); });

  app.use((e, _req, res, _next) => {
    let { status = 500, code, message, fields } = e;
    if (!(e instanceof HttpError)) {
      if (e.type === 'entity.too.large') [code, message] = ['too_large', '内容太大了'];
      else if (e.type === 'entity.parse.failed') [code, message] = ['invalid_json', '请求体不是合法的 JSON'];
      else if (status === 404) [code, message] = ['not_found', '文件不存在'];
      else if (status >= 500) { console.error(e); [status, code, message] = [500, 'internal', '服务器出了点问题']; }
      else code = 'bad_request';
    }
    res.status(status).json({ error: { code, message, ...(fields && { fields }) } });
  });
  return app;
}
