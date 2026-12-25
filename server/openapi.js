import { CATEGORIES, FRAMES } from './validate.js';

const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema, example) => ({ 'application/json': { schema, ...(example !== undefined && { example }) } });
const ok = (description, schema, example) => ({ description, content: json(schema, example) });
const err = (description, code, message) => ok(description, ref('Error'), { error: { code, message } });
const str = (description, extra) => ({ type: 'string', description, ...extra });
const strings = (description) => ({ type: 'array', items: { type: 'string' }, description });
const slug = { name: 'slug', in: 'path', required: true, description: '作品标识', schema: { type: 'string' }, example: 'hulingtang' };
const admin = [{ adminToken: [] }];
const E = {
  auth: err('口令缺失或错误', 'unauthorized', '需要管理口令'),
  missing: err('不存在', 'not_found', '没有找到这件作品'),
  invalid: ok('字段校验失败', ref('Error'), { error: { code: 'validation_failed', message: '有字段填写不正确', fields: { slug: '只能用小写字母、数字和连字符' } } }),
  busy: err('过于频繁', 'rate_limited', '写得太快了，请稍后再试'),
};

const workFields = {
  slug: str('唯一标识，用于网址', { pattern: '^[a-z0-9]+(-[a-z0-9]+)*$' }),
  title: str('作品名，最多 40 字'),
  category: str('分类', { enum: CATEGORIES }),
  year: { type: 'integer', description: '年份' },
  frame: str('首页窗形：月洞、扇面、横幅、海棠、八方、立轴', { enum: FRAMES }),
  summary: str('一句话介绍，最多 80 字'),
  description: str('正文，空行分段'),
  features: strings('看点'),
  tech: strings('所用技术'),
  cover: str('封面地址'),
  gallery: strings('更多图片地址'),
  video: str('短片地址，可为空'),
  demoUrl: str('在线体验地址，可为空'),
  repoUrl: str('源码地址，可为空'),
  featured: { type: 'boolean', description: '是否为代表作' },
  sort: { type: 'integer', description: '排序，越小越靠前' },
};
const sample = {
  id: 1, slug: 'hulingtang', title: '狐靈堂', category: '三维', year: 2026, frame: 'moon',
  summary: '把小说里的樱庭，一砖一瓦写成代码。', description: '……', features: ['九个机位，缓动运镜'],
  tech: ['Three.js', 'GLSL'], cover: '/works/hulingtang.jpg', gallery: ['/works/hulingtang-2.jpg'],
  video: '', demoUrl: '/demos/hulingtang/index.html', repoUrl: '', featured: true, sort: 10, petals: 6,
  createdAt: '2026-12-23T15:00:00Z', updatedAt: '2026-12-23T15:00:00Z',
};
const site = { name: '云见', tagline: '以言落笔，以码成画', bio: '……', email: '', github: '', bilibili: '' };
const message = { id: 1, name: '过客', content: '樱花开得真好。', createdAt: '2026-12-23T15:00:00Z' };

export const openapi = {
  openapi: '3.1.0',
  info: {
    title: '云见作品站接口',
    version: '1.0.0',
    description: '所有接口以 /api 开头，收发 JSON。出错时统一返回 { error: { code, message, fields? } }。标注「需口令」的接口须带请求头 Authorization: Bearer <管理口令>。',
  },
  servers: [{ url: '/' }],
  tags: [{ name: '作品' }, { name: '留笺' }, { name: '站点' }, { name: '管理' }],
  paths: {
    '/api/works': {
      get: {
        tags: ['作品'], operationId: 'listWorks', summary: '作品列表',
        description: '按排序返回全部作品，条件可叠加。',
        parameters: [
          { name: 'category', in: 'query', description: '分类', schema: { type: 'string', enum: CATEGORIES } },
          { name: 'tech', in: 'query', description: '技术名，须完全一致', schema: { type: 'string' } },
          { name: 'q', in: 'query', description: '在标题、介绍与正文里查找', schema: { type: 'string' } },
        ],
        responses: { 200: ok('作品列表', { type: 'object', properties: { items: { type: 'array', items: ref('Work') }, total: { type: 'integer' } } }, { items: [sample], total: 1 }) },
      },
      post: {
        tags: ['作品'], operationId: 'createWork', summary: '新增作品', security: admin,
        description: '必填 slug、title、category、year，其余可稍后补。',
        requestBody: { required: true, content: json(ref('WorkInput'), { slug: 'my-new-work', title: '新作', category: '网站', year: 2026, summary: '一句话介绍', tech: ['React'] }) },
        responses: { 201: ok('已创建', ref('Work'), sample), 401: E.auth, 409: err('slug 已被占用', 'slug_taken', '这个标识已被占用'), 422: E.invalid },
      },
    },
    '/api/works/{slug}': {
      get: {
        tags: ['作品'], operationId: 'getWork', summary: '作品详情', parameters: [slug],
        responses: { 200: ok('作品', ref('Work'), sample), 404: E.missing },
      },
      patch: {
        tags: ['作品'], operationId: 'updateWork', summary: '修改作品', security: admin, parameters: [slug],
        description: '只传要改的字段。',
        requestBody: { required: true, content: json(ref('WorkInput'), { summary: '新的介绍', featured: true }) },
        responses: { 200: ok('修改后的作品', ref('Work'), sample), 401: E.auth, 404: E.missing, 409: err('slug 已被占用', 'slug_taken', '这个标识已被占用'), 422: E.invalid },
      },
      delete: {
        tags: ['作品'], operationId: 'deleteWork', summary: '删除作品', security: admin, parameters: [slug],
        description: '收到的花瓣一并删除，已上传的图片文件会保留。',
        responses: { 204: { description: '已删除' }, 401: E.auth, 404: E.missing },
      },
    },
    '/api/works/{slug}/petals': {
      post: {
        tags: ['作品'], operationId: 'addPetal', summary: '赠一瓣樱花', parameters: [slug],
        description: '相当于点赞。同一访客对同一作品只计一次，重复请求返回 added: false。',
        requestBody: { required: true, content: json({ type: 'object', required: ['visitorId'], properties: { visitorId: str('浏览器生成的随机标识，8 至 64 位字母、数字或连字符') } }, { visitorId: '3f0c9a52-7a1e-4d0b-9f55-0c1b7c1d2e3f' }) },
        responses: { 200: ok('当前花瓣数', { type: 'object', properties: { petals: { type: 'integer' }, added: { type: 'boolean' } } }, { petals: 7, added: true }), 404: E.missing, 422: E.invalid, 429: E.busy },
      },
    },
    '/api/messages': {
      get: {
        tags: ['留笺'], operationId: 'listMessages', summary: '留言列表',
        description: '从新到旧。翻页时把上次返回的 nextBefore 作为 before 传入。',
        parameters: [
          { name: 'limit', in: 'query', description: '每页条数，1 至 50，默认 12', schema: { type: 'integer' } },
          { name: 'before', in: 'query', description: '只取编号小于它的留言', schema: { type: 'integer' } },
        ],
        responses: { 200: ok('留言', { type: 'object', properties: { items: { type: 'array', items: ref('Message') }, total: { type: 'integer' }, nextBefore: { type: ['integer', 'null'] } } }, { items: [message], total: 1, nextBefore: null }) },
      },
      post: {
        tags: ['留笺'], operationId: 'createMessage', summary: '写一张留言',
        description: '立即公开。同一地址十分钟内最多五条。',
        requestBody: { required: true, content: json({ type: 'object', required: ['name', 'content'], properties: { name: str('落款，最多 20 字'), content: str('内容，最多 140 字') } }, { name: '过客', content: '樱花开得真好。' }) },
        responses: { 201: ok('已写入', ref('Message'), message), 422: E.invalid, 429: E.busy },
      },
    },
    '/api/messages/{id}': {
      delete: {
        tags: ['留笺'], operationId: 'deleteMessage', summary: '删除留言', security: admin,
        parameters: [{ name: 'id', in: 'path', required: true, description: '留言编号', schema: { type: 'integer' }, example: 1 }],
        responses: { 204: { description: '已删除' }, 401: E.auth, 404: err('不存在', 'not_found', '没有找到这条留言') },
      },
    },
    '/api/site': {
      get: { tags: ['站点'], operationId: 'getSite', summary: '站点资料', responses: { 200: ok('资料', ref('Site'), site) } },
      patch: {
        tags: ['站点'], operationId: 'updateSite', summary: '修改站点资料', security: admin,
        description: '只传要改的字段。联系方式留空则页面不显示。',
        requestBody: { required: true, content: json(ref('Site'), { email: 'hello@example.com' }) },
        responses: { 200: ok('修改后的资料', ref('Site'), site), 401: E.auth, 422: E.invalid },
      },
    },
    '/api/health': {
      get: { tags: ['站点'], operationId: 'health', summary: '服务状态', responses: { 200: ok('正常', { type: 'object', properties: { status: { type: 'string' } } }, { status: 'ok' }) } },
    },
    '/api/uploads': {
      post: {
        tags: ['管理'], operationId: 'upload', summary: '上传图片或短片', security: admin,
        description: '请求体直接放文件内容，不用表单。支持 JPG、PNG、WebP、MP4，最大 60 MB，以文件实际内容判断类型。',
        requestBody: { required: true, content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } } },
        responses: { 201: ok('文件地址', { type: 'object', properties: { url: { type: 'string' } } }, { url: '/uploads/9b2f6c1e.jpg' }), 401: E.auth, 413: err('文件过大', 'too_large', '内容太大了'), 415: err('类型不支持', 'unsupported_type', '只支持 JPG、PNG、WebP 和 MP4') },
      },
    },
    '/api/admin/session': {
      get: {
        tags: ['管理'], operationId: 'checkSession', summary: '校验管理口令', security: admin,
        responses: { 200: ok('口令有效', { type: 'object', properties: { ok: { type: 'boolean' } } }, { ok: true }), 401: E.auth, 429: E.busy },
      },
    },
  },
  components: {
    securitySchemes: { adminToken: { type: 'http', scheme: 'bearer' } },
    schemas: {
      Work: {
        type: 'object',
        properties: { id: { type: 'integer' }, ...workFields, petals: { type: 'integer', description: '收到的花瓣数' }, createdAt: str('创建时间，UTC'), updatedAt: str('修改时间，UTC') },
      },
      WorkInput: { type: 'object', properties: workFields },
      Message: { type: 'object', properties: { id: { type: 'integer' }, name: str('落款'), content: str('内容'), createdAt: str('时间，UTC') } },
      Site: { type: 'object', properties: { name: str('名字'), tagline: str('题句'), bio: str('自述'), email: str('邮箱'), github: str('GitHub 主页'), bilibili: str('哔哩哔哩主页') } },
      Error: { type: 'object', properties: { error: { type: 'object', properties: { code: str('错误码'), message: str('说明'), fields: { type: 'object', description: '各字段的问题' } } } } },
    },
  },
};
