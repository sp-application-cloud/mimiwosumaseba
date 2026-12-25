/** 手元で動かすランキングサーバー：npm run server（http://localhost:8787） */
import { createServer } from 'node:http';
import { handle } from './core';
import { openSqlite } from './sqlite';
const db = openSqlite(process.env.RANKING_DB ?? ':memory:'), port = Number(process.env.PORT ?? 8787);
createServer(async (q, s) => {
  const chunks: Buffer[] = []; for await (const c of q) chunks.push(c as Buffer);
  const r = await handle(new Request(`http://localhost:${port}${q.url}`, { method: q.method, headers: q.headers as Record<string, string>, body: chunks.length ? Buffer.concat(chunks) : undefined }), db);
  s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(Buffer.from(await r.arrayBuffer()));
}).listen(port, () => console.log(`ランキングサーバー：http://localhost:${port}`));
