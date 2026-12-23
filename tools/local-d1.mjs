// A stand-in for the Worker's database, for tests and for the demonstration.
//
// It gives the small part of Cloudflare D1's interface that this project uses, on top of the
// SQLite built into Node. The tables come from the same migration files that a real database
// is made from, so the tests run the real SQL.

import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export const MIGRATIONS = new URL('../migrations/', import.meta.url);

export function localD1(migrations = MIGRATIONS) {
  const db = new DatabaseSync(':memory:');
  for (const name of readdirSync(migrations).filter((file) => file.endsWith('.sql')).sort()) {
    db.exec(readFileSync(new URL(name, migrations), 'utf8'));
  }

  const statement = (sql, args = []) => ({
    bind: (...next) => statement(sql, next),
    async first(column) {
      const row = db.prepare(sql).get(...args);
      if (!row) return null;
      return column ? row[column] : { ...row };
    },
    async all() {
      return { success: true, meta: {}, results: db.prepare(sql).all(...args).map((row) => ({ ...row })) };
    },
    async run() {
      const done = db.prepare(sql).run(...args);
      return { success: true, meta: { changes: Number(done.changes), last_row_id: Number(done.lastInsertRowid) } };
    },
  });

  return {
    prepare: (sql) => statement(sql),
    // Like D1, a batch is one transaction: every statement takes effect or none does.
    async batch(statements) {
      db.exec('BEGIN');
      try {
        const answers = [];
        for (const one of statements) answers.push(await one.run());
        db.exec('COMMIT');
        return answers;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    async exec(sql) {
      db.exec(sql);
    },
    close: () => db.close(),
  };
}
