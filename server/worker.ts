/** Cloudflare Workers の入口。DB は D1（wrangler.toml の設定）。 */
import { handle, type Db } from './core';
interface Stmt { bind(...a: unknown[]): Stmt; run(): Promise<{ meta: { changes: number } }>; all<T>(): Promise<{ results: T[] }> }
interface Env { DB: { prepare(sql: string): Stmt } }
export default {
  fetch(req: Request, env: Env): Promise<Response> {
    const db: Db = {
      run: async (sql, ...a) => ({ changes: (await env.DB.prepare(sql).bind(...a).run()).meta.changes }),
      all: async <T,>(sql: string, ...a: (string | number | null)[]) => (await env.DB.prepare(sql).bind(...a).all<T>()).results,
    };
    return handle(req, db);
  },
};
