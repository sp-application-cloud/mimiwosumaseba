/** @jest-environment node */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { handle } from '../server/core';
import { openSqlite } from '../server/sqlite';
import { CONTENT_VERSION } from '../src/content/catalog';
import { applyAnswer, createSession, currentRound, isFinished, type SessionConfig } from '../src/game/session';
import type { ScoreSubmission } from '../src/game/verify';
import { canShowInterstitial } from '../src/monetize/ads';
import { HttpLeaderboard, unconnected } from '../src/online/leaderboard';
import { nicknameError } from '../src/online/nickname';
import { enqueue, flush } from '../src/online/queue';
import { defaultSave, parseSave } from '../src/save/model';
import { BACKUP, BROKEN, KEY, loadSave, writeSave } from '../src/save/storage';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
const NOW = Date.parse('2026-12-25T12:00:00+09:00');
function submission(id: string, o: Partial<SessionConfig> = {}, wrong = 0): ScoreSubmission {
  let s = createSession({ sessionId: `session-${id}`, seed: `seed-${id}-0000`, mode: 'listening', level: 2, headphones: true, assist: false, daily: null, avoid: [], startedAt: NOW - 600_000, ...o });
  let i = 0;
  while (!isFinished(s)) { const r = currentRound(s), q = r.questions[s.question]; s = applyAnswer(s, r, i++ < wrong ? (q.correctIndex + 1) % q.choices.length : q.correctIndex, 2000); }
  return { contentVersion: CONTENT_VERSION, config: s.config, answers: s.answers.map((a) => ({ round: a.round, attempt: a.attempt, question: a.question, questionId: a.questionId, choice: a.choice, responseMs: a.responseMs })), finishedAt: NOW - 1000, claimedScore: s.score };
}
let now = NOW, down = false;
const setup = () => { const db = openSqlite(); global.fetch = (async (u: string, i?: RequestInit) => { if (down) throw new TypeError('offline'); return handle(new Request(u, i), db, now); }) as typeof fetch; return { db, lb: new HttpLeaderboard('http://test.local') }; };
beforeEach(async () => { now = NOW; down = false; await AsyncStorage.clear(); });

describe('ランキング', () => {
  test('登録・送信・順位の表示ができる。同じセッションは二重に登録されない', async () => {
    const { db, lb } = setup(); const a = await lb.register('たろう'), b = await lb.register('はなこ');
    const s = submission('a1'); expect((await lb.submit(a, s)).rank).toBe(1); expect((await lb.submit(a, s)).rank).toBe(1);
    expect(await db.all('SELECT * FROM scores')).toHaveLength(1);
    expect((await lb.submit(b, submission('b1', {}, 2))).rank).toBe(2);
    const board = await lb.board(b, 'day', 'listening');
    expect(board.rows.map((r) => [r.rank, r.nickname, r.me])).toEqual([[1, 'たろう', false], [2, 'はなこ', true]]);
    expect(JSON.stringify(board)).not.toContain(a.playerId);
  });
  test('総合は、モードごとの自己ベストの合計になる', async () => {
    const { lb } = setup(); const a = await lb.register('たろう');
    const x = submission('x1'), y = submission('y1', { mode: 'search' }), low = submission('x2', {}, 3);
    for (const s of [x, y, low]) await lb.submit(a, s);
    expect((await lb.board(a, 'total', 'all')).me!.score).toBe(x.claimedScore + y.claimedScore);
  });
  test('同点なら正答率、次に平均回答時間で決まる', async () => {
    const { db, lb } = setup(); const ps = [await lb.register('遅い人'), await lb.register('速い人'), await lb.register('正確な人')];
    const put = (i: number, c: number, ms: number) => db.run('INSERT INTO scores VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', `s${i}`, ps[i].playerId, 'memory', 1, 400, c, 6, ms, 1, 'x', NOW, NOW);
    await put(0, 5, 5000); await put(1, 5, 3000); await put(2, 6, 9000);
    expect((await lb.board(null, 'total', 'memory')).rows.map((r) => r.nickname)).toEqual(['正確な人', '速い人', '遅い人']);
  });
  test('日間は日本時間の0時、週間は月曜0時で切り替わる', async () => {
    const { lb } = setup(); const a = await lb.register('たろう'); await lb.submit(a, submission('a1'));
    now = Date.parse('2026-12-26T00:00:01+09:00'); expect((await lb.board(a, 'day', 'all')).rows).toHaveLength(0); expect((await lb.board(a, 'week', 'all')).rows).toHaveLength(1);
    now = Date.parse('2026-12-28T00:00:01+09:00'); expect((await lb.board(a, 'week', 'all')).rows).toHaveLength(0); expect((await lb.board(a, 'total', 'all')).rows).toHaveLength(1);
  });
  test('点数の書き換えと、なりすましを拒否する', async () => {
    const { db, lb } = setup(); const a = await lb.register('たろう');
    await expect(lb.submit(a, { ...submission('a1'), claimedScore: 99999 })).rejects.toMatchObject({ kind: 'rejected' });
    await expect(lb.submit({ ...a, secret: '0'.repeat(48) }, submission('a1'))).rejects.toMatchObject({ kind: 'rejected' });
    expect(await db.all('SELECT * FROM scores')).toHaveLength(0); expect(await db.all('SELECT * FROM rejections')).toHaveLength(1);
  });
  test('自分のデータを削除できる・通報できる', async () => {
    const { db, lb } = setup(); const a = await lb.register('たろう'), b = await lb.register('はなこ'); await lb.submit(b, submission('b1'));
    await lb.report(a, (await lb.board(a, 'total', 'all')).rows[0].publicId); expect(await db.all('SELECT * FROM reports')).toHaveLength(1);
    await lb.remove(b); expect(await db.all('SELECT * FROM scores')).toHaveLength(0); expect(await db.all('SELECT * FROM players')).toHaveLength(1);
  });
  test('オフラインの間は残しておき、つながったら送る', async () => {
    const { db, lb } = setup(); const a = await lb.register('たろう');
    let q = enqueue(enqueue([], submission('a1')), submission('a2')); q = enqueue(q, submission('a2')); expect(q).toHaveLength(2);
    down = true; let r = await flush(lb, a, q); expect(r.sent).toHaveLength(0); expect(r.failed).toBeTruthy();
    down = false; r = await flush(lb, a, q); expect(r.sent).toHaveLength(2); expect(await db.all('SELECT * FROM scores')).toHaveLength(2);
  });
  test('未接続のときは何も送らず、エラーにもならない', async () => { expect(await flush(unconnected, null, [submission('a1')])).toEqual({ sent: [], rejected: [], failed: null }); });
  test('ニックネームの確認', () => {
    for (const ok of ['たろう', 'Hana 77', '音さがし名人']) expect(nicknameError(ok)).toBeNull();
    for (const ng of ['あ', 'とてもとても長い名前です', '09012345678', 'a@b.jp', '死 ね', 'ＡＤＭＩＮ', 'シネ']) expect(nicknameError(ng)).not.toBeNull();
  });
});

describe('端末への保存', () => {
  test('保存して読み直しても同じ', async () => { const d = { ...defaultSave(), tutorialDone: true, best: { 'listening:1': 480 } }; expect(await writeSave(d)).toBe(true); expect(await loadSave()).toEqual({ data: d, status: 'ok' }); });
  test('初回は初期状態', async () => { expect((await loadSave()).status).toBe('new'); });
  test('壊れていたら予備から戻し、壊れたデータも残す', async () => {
    await AsyncStorage.setItem(KEY, '{壊れた'); await AsyncStorage.setItem(BACKUP, JSON.stringify({ ...defaultSave(), tutorialDone: true }));
    const r = await loadSave(); expect(r.status).toBe('restored'); expect(r.data.tutorialDone).toBe(true); expect(await AsyncStorage.getItem(BROKEN)).toBe('{壊れた');
  });
  test('両方壊れていても起動できる', async () => { await AsyncStorage.setItem(KEY, 'x'); await AsyncStorage.setItem(BACKUP, 'y'); expect((await loadSave()).status).toBe('reset'); });
  test('一部だけおかしいときは、読める項目を残す', () => {
    const d = parseSave(JSON.stringify({ best: { 'listening:1': 500 }, progress: { listening: { unlocked: 99 }, search: 'x' }, settings: { master: 'a' }, history: [null, { score: 1 }] }));
    expect(d.best['listening:1']).toBe(500); expect(d.progress.listening.unlocked).toBe(7); expect(d.progress.search.unlocked).toBe(1); expect(d.settings.master).toBe(0.8); expect(d.history).toEqual([]);
  });
  test('容量不足で保存できなくても、前のデータは消えない', async () => {
    await writeSave({ ...defaultSave(), tutorialDone: true });
    const spy = jest.spyOn(AsyncStorage, 'setItem').mockRejectedValue(new Error('QuotaExceeded')); expect(await writeSave(defaultSave())).toBe(false); spy.mockRestore();
    expect((await loadSave()).data.tutorialDone).toBe(true);
  });
});

test('広告は、結果画面だけに間隔をあけて出す', () => {
  const s = { plays: 10, playsSinceAd: 3, lastAdAt: 0, premium: false };
  expect(canShowInterstitial('result', s, NOW)).toBe(true); expect(canShowInterstitial('listening', s, NOW)).toBe(false); expect(canShowInterstitial('answering', s, NOW)).toBe(false);
  expect(canShowInterstitial('result', { ...s, premium: true }, NOW)).toBe(false); expect(canShowInterstitial('result', { ...s, lastAdAt: NOW - 1000 }, NOW)).toBe(false); expect(canShowInterstitial('result', { ...s, plays: 2 }, NOW)).toBe(false);
});
