export const CATEGORIES = ['三维', '影像', '网站', '游戏'];
export const FRAMES = ['moon', 'fan', 'album', 'begonia', 'octagon', 'scroll'];

export class HttpError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    Object.assign(this, { status, code, fields });
  }
}

const text = (max, { required = false } = {}) => (v) => {
  if (typeof v !== 'string') return '应为字符串';
  if (required && !v.trim()) return '不能为空';
  if ([...v].length > max) return `最多 ${max} 个字`;
};
// 只接受站内路径或 http(s) 链接，挡住 javascript: 之类的地址。
const link = (v) => {
  if (typeof v !== 'string') return '应为字符串';
  if (v && !/^(\/(?!\/)|https?:\/\/)\S*$/i.test(v)) return '应为站内路径（/ 开头）或 http(s) 链接';
};
const list = (check, max) => (v) => {
  if (!Array.isArray(v)) return '应为数组';
  if (v.length > max) return `最多 ${max} 项`;
  for (const item of v) { const e = check(item); if (e) return e; }
};
const oneOf = (options) => (v) => (options.includes(v) ? undefined : `应为 ${options.join(' / ')} 之一`);

const WORK = {
  slug: (v) => (typeof v === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v) && v.length <= 60 ? undefined : '只能用小写字母、数字和连字符'),
  title: text(40, { required: true }),
  category: oneOf(CATEGORIES),
  year: (v) => (Number.isInteger(v) && v >= 1990 && v <= 2100 ? undefined : '应为 1990 至 2100 的整数'),
  frame: oneOf(FRAMES),
  summary: text(80),
  description: text(4000),
  features: list(text(80, { required: true }), 12),
  tech: list(text(30, { required: true }), 12),
  cover: link,
  gallery: list(link, 20),
  video: link,
  demoUrl: link,
  repoUrl: link,
  featured: (v) => (typeof v === 'boolean' ? undefined : '应为布尔值'),
  sort: (v) => (Number.isInteger(v) ? undefined : '应为整数'),
};
const SITE = {
  name: text(20, { required: true }), tagline: text(60), bio: text(600),
  email: (v) => (v === '' || (typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) ? undefined : '邮箱格式不对'),
  github: link, bilibili: link,
};
const MESSAGE = { name: text(20, { required: true }), content: text(140, { required: true }) };

function check(schema, body, required = []) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'invalid_body', '请求体应为 JSON 对象');
  const fields = {};
  const value = {};
  for (const key of required) if (body[key] === undefined) fields[key] = '必填';
  for (const [key, rule] of Object.entries(schema)) {
    if (body[key] === undefined) continue;
    const error = rule(body[key]);
    if (error) fields[key] = error;
    else value[key] = typeof body[key] === 'string' ? body[key].trim() : body[key];
  }
  if (Object.keys(fields).length) throw new HttpError(422, 'validation_failed', '有字段填写不正确', fields);
  return value;
}

export const parseNewWork = (b) => check(WORK, b, ['slug', 'title', 'category', 'year']);
export const parseWorkPatch = (b) => check(WORK, b);
export const parseSite = (b) => check(SITE, b);
export const parseMessage = (b) => check(MESSAGE, b, ['name', 'content']);
