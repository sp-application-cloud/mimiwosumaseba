import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { MODES, MODE_IDS, LEVEL, LEVELS } from '../game/levels';
import { useNav } from '../nav';
import { PERIOD_LABEL, type Board, type BoardMode, type Period, type RankRow } from '../online/api';
import { leaderboard } from '../online/leaderboard';
import { NICKNAME, nicknameError } from '../online/nickname';
import { bestKey } from '../save/model';
import { useSave } from '../save/SaveContext';
import { Button, Card, Dialog, Notice, Row, Screen, Segments, T, Tap } from '../ui/kit';
import { color } from '../ui/theme';
import { pct, sec } from './ResultScreen';

export function NicknameForm({ onDone }: { onDone?: () => void }) {
  const { save, update, sync } = useSave();
  const [v, setV] = useState(save.player?.nickname ?? ''); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const submit = async () => {
    const e = nicknameError(v); if (e) { setErr(e); return; }
    setBusy(true); setErr(null);
    try { const p = save.player ? await leaderboard.rename(save.player, v) : await leaderboard.register(v); update((s) => ({ ...s, player: p })); void sync(); onDone?.(); } catch (x) { setErr(x instanceof Error ? x.message : '登録できませんでした'); } finally { setBusy(false); }
  };
  return <View style={{ gap: 10 }}><T size="sm" c={color.sub}>ほかの人に公開されます。本名や連絡先は入れないでください。</T>
    <TextInput testID="nickname" accessibilityLabel="ニックネーム" value={v} onChangeText={setV} maxLength={NICKNAME.max * 2} placeholder={`${NICKNAME.min}〜${NICKNAME.max}文字`} placeholderTextColor={color.sub} style={{ minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: err ? color.bad : color.line, color: color.text, fontSize: 17, paddingHorizontal: 14, backgroundColor: color.bg }} />
    {err && <T size="sm" c={color.bad} testID="nickname-error">{err}</T>}<Button testID="nickname-save" label={busy ? '送信中' : save.player ? '名前を変える' : 'この名前で参加する'} disabled={busy} onPress={() => void submit()} /></View>;
}
function MyBest() {
  const { save } = useSave(); const has = Object.keys(save.best).length > 0;
  return <Card><T bold>この端末の自己ベスト</T>{!has && <T size="sm" c={color.sub}>まだ記録がありません。最初の1回を遊んでみましょう。</T>}
    {MODE_IDS.map((m) => { const b = LEVELS.map((l) => ({ l, s: save.best[bestKey(m, l)] })).filter((x) => x.s !== undefined).sort((a, b2) => b2.s - a.s)[0]; return b ? <Row key={m}><T style={{ flex: 1 }}>{MODES[m].label}</T><T size="sm" c={color.sub}>{LEVEL[b.l].name}</T><T bold style={{ width: 72, textAlign: 'right' }}>{b.s}点</T></Row> : null; })}</Card>;
}
export function RankingScreen() {
  const nav = useNav(); const { save, sync, syncError } = useSave();
  const [period, setPeriod] = useState<Period>('total'); const [mode, setMode] = useState<BoardMode>('all');
  const [board, setBoard] = useState<Board | null>(null); const [state, setState] = useState<'loading' | 'ok' | 'cached' | 'error'>('loading'); const [edit, setEdit] = useState(false); const [report, setReport] = useState<RankRow | null>(null); const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!leaderboard.connected) return;
    const key = `ranking.${period}.${mode}`; setState('loading'); setBoard(null);
    try { const b = await leaderboard.board(save.player, period, mode); setBoard(b); setState('ok'); void AsyncStorage.setItem(key, JSON.stringify(b)).catch(() => {}); } catch {
      const c = await AsyncStorage.getItem(key).catch(() => null);
      try { if (c) { setBoard(JSON.parse(c)); setState('cached'); return; } } catch { /* 読めなければエラー表示 */ }
      setState('error');
    }
  }, [period, mode, save.player]);
  useEffect(() => { void load(); }, [load]);
  if (!leaderboard.connected) return <Screen title="ランキング" onBack={nav.back}>
    <Card testID="ranking-unconnected"><T size="md" bold>オンラインランキングは準備中です</T><T c={color.sub}>まだサーバーに接続していないため、ほかの人の順位は表示できません。自己ベストは、この端末に記録しています。</T></Card><MyBest /></Screen>;
  const row = (r: RankRow, k: string) => <Tap key={k} label={`${r.rank}位 ${r.nickname} ${r.score}点`} disabled={r.me || !save.player} onPress={() => setReport(r)} style={{ borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8, minHeight: 56, justifyContent: 'center', backgroundColor: r.me ? color.raised : color.surface, borderWidth: r.me ? 1 : 0, borderColor: color.sound }}><Row><T bold size="md" style={{ width: 44 }}>{r.rank}</T><View style={{ flex: 1 }}><T bold lines={1}>{r.nickname}{r.me ? '（自分）' : ''}</T><T size="sm" c={color.sub}>正答率 {pct(r.accuracy)}・平均 {sec(r.avgResponseMs)}</T></View><T bold size="md">{r.score}</T></Row></Tap>;
  return <View style={{ flex: 1 }}><Screen title="ランキング" onBack={nav.back}>
    <Segments testID="period" value={period} onChange={setPeriod} items={(['total', 'day', 'week'] as Period[]).map((p) => ({ value: p, label: PERIOD_LABEL[p] }))} />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{(['all', ...MODE_IDS] as BoardMode[]).map((m) => <Tap key={m} testID={`board-${m}`} label={m === 'all' ? 'すべて' : MODES[m].label} selected={mode === m} onPress={() => setMode(m)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: mode === m ? color.sound : color.line }}><T size="sm" bold={mode === m} c={mode === m ? color.sound : color.sub}>{m === 'all' ? 'すべて' : MODES[m].label}</T></Tap>)}</View>
    <T size="sm" c={color.sub}>{mode === 'all' ? 'モードごとの自己ベストを合計した点数です。' : 'このモードの自己ベストです。'}{period === 'day' ? '毎日0時（日本時間）に集計し直します。' : period === 'week' ? '毎週月曜0時（日本時間）に集計し直します。' : '全期間の記録です。'}日間・週間は、スコアがサーバーに届いた日時で数えます。</T>
    {!save.player && <Card><T bold>ランキングに参加する</T><NicknameForm /></Card>}
    {save.pending.length > 0 && <Notice>{`未送信のスコアが${save.pending.length}件あります。${syncError ? '通信が戻ったら自動で送ります。' : ''}`}</Notice>}
    {msg && <Notice>{msg}</Notice>}
    {state === 'loading' && <T center c={color.sub}>読み込んでいます</T>}
    {state === 'cached' && board && <Notice tone="bad">{`通信できないため、${new Date(board.updatedAt).toLocaleString('ja-JP')} 時点の順位を表示しています。`}</Notice>}
    {state === 'error' && <Card><T bold>ランキングを読み込めませんでした</T><T c={color.sub}>ゲームは通信なしでも遊べます。</T><Button testID="ranking-retry" kind="soft" label="もう一度読み込む" onPress={() => { void sync(); void load(); }} /></Card>}
    {board && <View style={{ gap: 8 }} testID="ranking-rows">{board.rows.length === 0 && <T center c={color.sub}>まだ記録がありません。最初の1人になりましょう。</T>}{board.rows.map((r) => row(r, r.publicId))}{board.me && board.me.rank > board.rows.length && <>{<T center c={color.sub}>自分の順位</T>}{row(board.me, 'me')}</>}</View>}
    <MyBest />{save.player && <Button testID="edit-name" kind="plain" label={`名前を変える（${save.player.nickname}）`} onPress={() => setEdit(true)} />}
  </Screen>
    {edit && <Dialog title="名前を変える"><NicknameForm onDone={() => { setEdit(false); void load(); }} /><Button kind="plain" label="閉じる" onPress={() => setEdit(false)} /></Dialog>}
    {report && <Dialog title="この名前を通報しますか？" body={`「${report.nickname}」を、不適切な名前として運営に知らせます。`}><Button kind="danger" label="通報する" onPress={() => { const id = report.publicId; setReport(null); void leaderboard.report(save.player!, id).then(() => setMsg('通報を受け付けました。'), (e: Error) => setMsg(e.message)); }} /><Button kind="plain" label="閉じる" onPress={() => setReport(null)} /></Dialog>}
  </View>;
}
