/** 手元での確認と自動テスト用の保存先（Node.js 22 以降の内蔵 SQLite） */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Db } from './core';
export function openSqlite(file = ':memory:'): Db {
  const { DatabaseSync } = require('node:sqlite');
  const d = new DatabaseSync(file);
  d.exec(readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  return { run: async (sql, ...a) => ({ changes: Number(d.prepare(sql).run(...a).changes) }), all: async (sql, ...a) => d.prepare(sql).all(...a) };
}
