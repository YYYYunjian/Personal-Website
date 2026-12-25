import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createApp } from './app.js';
import { openDatabase } from './db.js';

const root = join(import.meta.dirname, '..');
const envFile = join(root, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

if (!process.env.ADMIN_TOKEN) {
  process.env.ADMIN_TOKEN = randomBytes(18).toString('base64url');
  const old = existsSync(envFile) ? `${readFileSync(envFile, 'utf8').trimEnd()}\n` : '';
  writeFileSync(envFile, `${old}ADMIN_TOKEN=${process.env.ADMIN_TOKEN}\n`);
  console.log('已生成管理口令，保存在 .env 的 ADMIN_TOKEN');
}

const dataDir = process.env.DATA_DIR ?? join(root, 'data');
const port = Number(process.env.PORT ?? 5180);
const host = process.env.HOST ?? '127.0.0.1';
const app = createApp({
  store: openDatabase(join(dataDir, 'yunjian.db')),
  adminToken: process.env.ADMIN_TOKEN,
  uploadDir: join(dataDir, 'uploads'),
  distDir: join(root, 'dist'),
  trustProxy: process.env.TRUST_PROXY === '1' ? 1 : false,
});
app.listen(port, host, (error) => {
  if (error) throw error;
  console.log(`云见作品站  http://${host}:${port}`);
});
