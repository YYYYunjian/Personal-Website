import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { seedSite, seedWorks, yunbinlu } from './seed.js';

const JSON_FIELDS = ['features', 'tech', 'gallery'];
const COLUMNS = {
  slug: 'slug', title: 'title', category: 'category', year: 'year', frame: 'frame',
  summary: 'summary', description: 'description', features: 'features', tech: 'tech',
  cover: 'cover', gallery: 'gallery', video: 'video', demoUrl: 'demo_url',
  repoUrl: 'repo_url', featured: 'featured', sort: 'sort',
};

const toRow = (work) =>
  Object.fromEntries(
    Object.entries(work)
      .filter(([k]) => COLUMNS[k])
      .map(([k, v]) => [COLUMNS[k], JSON_FIELDS.includes(k) ? JSON.stringify(v) : k === 'featured' ? Number(v) : v]),
  );

const fromRow = (r) => r && {
  id: r.id, slug: r.slug, title: r.title, category: r.category, year: r.year, frame: r.frame,
  summary: r.summary, description: r.description,
  features: JSON.parse(r.features), tech: JSON.parse(r.tech),
  cover: r.cover, gallery: JSON.parse(r.gallery), video: r.video,
  demoUrl: r.demo_url, repoUrl: r.repo_url, featured: Boolean(r.featured), sort: r.sort,
  petals: r.petals, createdAt: r.created_at, updatedAt: r.updated_at,
};

export function openDatabase(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS works (
      id INTEGER PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      year INTEGER NOT NULL,
      frame TEXT NOT NULL DEFAULT 'album',
      summary TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      features TEXT NOT NULL DEFAULT '[]',
      tech TEXT NOT NULL DEFAULT '[]',
      cover TEXT NOT NULL DEFAULT '',
      gallery TEXT NOT NULL DEFAULT '[]',
      video TEXT NOT NULL DEFAULT '',
      demo_url TEXT NOT NULL DEFAULT '',
      repo_url TEXT NOT NULL DEFAULT '',
      featured INTEGER NOT NULL DEFAULT 0,
      sort INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
    );
    CREATE TABLE IF NOT EXISTS petals (
      work_id INTEGER NOT NULL REFERENCES works(id) ON DELETE CASCADE,
      visitor TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
      PRIMARY KEY (work_id, visitor)
    );
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
    );
    CREATE TABLE IF NOT EXISTS site (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);

  const SELECT = 'SELECT w.*, (SELECT COUNT(*) FROM petals p WHERE p.work_id = w.id) AS petals FROM works w';

  const store = {
    listWorks({ category, tech, q } = {}) {
      const where = [];
      const args = [];
      if (category) { where.push('w.category = ?'); args.push(category); }
      if (tech) { where.push('EXISTS (SELECT 1 FROM json_each(w.tech) t WHERE t.value = ?)'); args.push(tech); }
      if (q) {
        where.push("(instr(lower(w.title || ' ' || w.summary || ' ' || w.description), lower(?)) > 0)");
        args.push(q);
      }
      const sql = `${SELECT}${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY w.sort, w.id`;
      return db.prepare(sql).all(...args).map(fromRow);
    },
    getWork: (slug) => fromRow(db.prepare(`${SELECT} WHERE w.slug = ?`).get(slug)),
    createWork(work) {
      const sort = work.sort ?? db.prepare('SELECT COALESCE(MAX(sort), 0) + 10 AS s FROM works').get().s;
      const row = toRow({ ...work, sort });
      const keys = Object.keys(row);
      db.prepare(`INSERT INTO works (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...Object.values(row));
      return store.getWork(work.slug);
    },
    updateWork(slug, patch) {
      const row = toRow(patch);
      const keys = Object.keys(row);
      if (keys.length) {
        db.prepare(`UPDATE works SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE slug = ?`)
          .run(...Object.values(row), slug);
      }
      return store.getWork(patch.slug ?? slug);
    },
    deleteWork: (slug) => db.prepare('DELETE FROM works WHERE slug = ?').run(slug).changes > 0,
    addPetal(workId, visitor) {
      const added = db.prepare('INSERT OR IGNORE INTO petals (work_id, visitor) VALUES (?, ?)').run(workId, visitor).changes > 0;
      const { n } = db.prepare('SELECT COUNT(*) AS n FROM petals WHERE work_id = ?').get(workId);
      return { petals: n, added };
    },
    listMessages(limit, before) {
      const rows = before
        ? db.prepare('SELECT * FROM messages WHERE id < ? ORDER BY id DESC LIMIT ?').all(before, limit)
        : db.prepare('SELECT * FROM messages ORDER BY id DESC LIMIT ?').all(limit);
      return {
        items: rows.map((r) => ({ id: r.id, name: r.name, content: r.content, createdAt: r.created_at })),
        total: db.prepare('SELECT COUNT(*) AS n FROM messages').get().n,
        nextBefore: rows.length === limit ? rows.at(-1).id : null,
      };
    },
    createMessage({ name, content }) {
      const { lastInsertRowid } = db.prepare('INSERT INTO messages (name, content) VALUES (?, ?)').run(name, content);
      const r = db.prepare('SELECT * FROM messages WHERE id = ?').get(lastInsertRowid);
      return { id: r.id, name: r.name, content: r.content, createdAt: r.created_at };
    },
    deleteMessage: (id) => db.prepare('DELETE FROM messages WHERE id = ?').run(id).changes > 0,
    getSite: () => Object.fromEntries(db.prepare('SELECT key, value FROM site').all().map((r) => [r.key, r.value])),
    updateSite(patch) {
      const put = db.prepare('INSERT INTO site (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
      for (const [k, v] of Object.entries(patch)) put.run(k, v);
      return store.getSite();
    },
    close: () => db.close(),
  };

  db.exec('BEGIN IMMEDIATE');
  try {
    if (!db.prepare('SELECT 1 FROM site LIMIT 1').get()) {
      store.updateSite(seedSite);
      seedWorks.forEach((w, i) => store.createWork({ ...w, sort: (i + 1) * 10 }));
    }
    // 新库和旧库都只补录一次，保留后台已有的版本及日后的改名、删除。
    if (db.prepare('PRAGMA user_version').get().user_version < 1) {
      if (!store.getWork(yunbinlu.slug)) store.createWork(yunbinlu);
      db.exec('PRAGMA user_version = 1');
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    db.close();
    throw err;
  }
  return store;
}
