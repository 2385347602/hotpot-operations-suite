const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'hotpot.db');

let _db = null;

function getDB() {
  if (_db) return _db;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  _db = new Database(DB_PATH);
  _db.pragma('journal_mode = WAL');
  _db.pragma('foreign_keys = ON');
  return _db;
}

function initDB() {
  const db = getDB();

  db.exec(`
    CREATE TABLE IF NOT EXISTS tables (
      id INTEGER PRIMARY KEY,
      status TEXT DEFAULT 'free',
      started_at TEXT
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      price_tier TEXT NOT NULL,
      price INTEGER NOT NULL,
      available INTEGER DEFAULT 1,
      image_url TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      table_id INTEGER NOT NULL,
      hotpot_type TEXT NOT NULL,
      spicy_level TEXT DEFAULT '麻辣',
      second_broth TEXT DEFAULT '',
      status TEXT DEFAULT 'active',
      batch_count INTEGER DEFAULT 1,
      diner_count INTEGER DEFAULT 1,
      sesame_oil_count INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      menu_item_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      price INTEGER NOT NULL,
      batch INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS config (
      key TEXT PRIMARY KEY,
      value TEXT DEFAULT ''
    );
  `);

  // 迁移旧表
  try { db.exec('ALTER TABLE menu_items ADD COLUMN image_url TEXT DEFAULT \'\''); } catch (e) { /* 已存在 */ }
  try { db.exec('ALTER TABLE orders ADD COLUMN diner_count INTEGER DEFAULT 1'); } catch (e) { /* 已存在 */ }
  try { db.exec('ALTER TABLE orders ADD COLUMN spicy_level TEXT DEFAULT \'麻辣\''); } catch (e) { /* 已存在 */ }
  try { db.exec('ALTER TABLE orders ADD COLUMN second_broth TEXT DEFAULT \'\''); } catch (e) { /* 已存在 */ }
  try { db.exec('ALTER TABLE orders ADD COLUMN sesame_oil_count INTEGER DEFAULT 0'); } catch (e) { /* 已存在 */ }

  const count = db.prepare('SELECT COUNT(*) as c FROM tables').get();
  if (count.c === 0) {
    const insert = db.prepare('INSERT INTO tables (id) VALUES (?)');
    for (let i = 1; i <= 15; i++) insert.run(i);
  }

  const initConfig = db.prepare('INSERT OR IGNORE INTO config (key, value) VALUES (?, ?)');
  initConfig.run('wechat_qr', '');
  initConfig.run('alipay_qr', '');

  return db;
}

module.exports = { getDB, initDB };
