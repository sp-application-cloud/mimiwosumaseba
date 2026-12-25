import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { audio } from '../audio/engine';
import { CONTENT_VERSION } from '../content/catalog';
import { LEVEL, MODES, passCorrect, RECENT_LIMIT, SURVIVAL, type LevelNo } from '../game/levels';
import { applyResult, shouldOfferAssist } from '../game/progress';
import { summarize, type SessionState } from '../game/session';
import { onPlayFinished } from '../monetize/ads';
import { useNav } from '../nav';
import { leaderboard } from '../online/leaderboard';
import { enqueue } from '../online/queue';
import { bestKey, HISTORY_LIMIT } from '../save/model';
import { useSave } from '../save/SaveContext';
import { Button, Card, Icon, Notice, Row, Screen, T } from '../ui/kit';
import { color } from '../ui/theme';
import { newSession } from './start';

export const sec = (ms: number) => `${(ms / 1000).toFixed(1)}秒`;
export const pct = (x: number) => `${Math.round(x * 100)}%`;
export function ResultScreen({ session, finishedAt, aborted }: { session: SessionState; finishedAt: number; aborted: boolean }) {
  const nav = useNav(); const { save, update, sync, sent, syncError, syncing } = useSave();
  const r = summarize(session, finishedAt, aborted);
  const key = bestKey(r.mode, r.level);
  const [info] = useState(() => {
    const prev = r.daily ? (save.daily?.date === r.daily ? save.daily.score : undefined) : save.best[key];
    return { prev, isBest: !aborted && !r.assist && r.score > 0 && r.score > (prev ?? 0), unlocked: applyResult(save.progress, r).unlockedLevel };
  });
  // やさしい設定・今日のチャレンジ・途中でやめたプレイは、ランキングの対象外
  const rankable = !aborted && !r.assist && !r.daily;
  const saved = useRef(false);
  useEffect(() => {
    if (saved.current) return; saved.current = true;
    update((s) => {
      if (s.history.some((h) => h.sessionId === r.sessionId)) return s;
      const c = session.config;
      return {
        ...s, active: null, progress: applyResult(s.progress, r).progress, history: [r, ...s.history].slice(0, HISTORY_LIMIT),
        recentKeys: [...s.recentKeys, ...session.roundKeys].slice(-RECENT_LIMIT),
        best: rankable ? { ...s.best, [key]: Math.max(r.score, s.best[key] ?? 0) } : s.best,
        daily: r.daily && !aborted ? { date: r.daily, score: Math.max(r.score, s.daily?.date === r.daily ? s.daily.score : 0) } : s.daily,
        pending: rankable && s.player && leaderboard.connected && r.score > 0 ? enqueue(s.pending, {
          contentVersion: CONTENT_VERSION, config: c, finishedAt, claimedScore: r.score,
          answers: session.answers.map((a) => ({ round: a.round, attempt: a.attempt, question: a.question, questionId: a.questionId, choice: a.choice, responseMs: a.responseMs })),
        }) : s.pending,
      };
    });
    audio.se(info.unlocked ? 'unlock' : r.cleared || info.isBest ? 'clear' : 'tap');
    void sync();
  }, []); // eslint-disable-line

  const leave = (f: () => void) => { void onPlayFinished().finally(f); };
  const again = (assist = false) => leave(() => nav.replace({ name: 'play', session: newSession(save, r.mode, r.level, { assist, daily: !!r.daily }) }));
  const wrong = session.answers.filter((a) => !a.correct);
  const s = sent[r.sessionId];
  const rank = !rankable ? (aborted ? '途中でやめたプレイは対象外です' : r.daily ? '今日のチャレンジは対象外です' : 'やさしい設定は対象外です')
    : !leaderboard.connected ? 'ランキングは未接続です（端末に記録しました）' : !save.player ? '参加するには、ランキング画面で名前を登録してください'
    : s && 'rank' in s ? (s.rank ? `${MODES[r.mode].label}で ${s.rank}位` : '送信しました') : s ? s.rejected : syncing ? '送信中です' : syncError ? '未送信です。通信が戻ったら自動で送ります' : r.score > 0 ? '送信待ちです' : '0点のため送信しません';
  const cell = (a: string, b: string, id?: string) => <View key={a} style={{ width: '50%', paddingVertical: 6 }}><T size="sm" c={color.sub}>{a}</T><T size="md" bold testID={id}>{b}</T></View>;
  const nextLevel = info.unlocked ?? (r.cleared && !r.daily && r.level < save.progress[r.mode].unlocked ? ((r.level + 1) as LevelNo) : null);
  return <Screen title={`${r.daily ? '今日のチャレンジ' : MODES[r.mode].label}　${LEVEL[r.level].name}`} footer={<>
    {nextLevel && <Button testID="next-level" label={`次の段階へ（${LEVEL[nextLevel].name}）`} icon="play" onPress={() => leave(() => nav.replace({ name: 'prep', mode: r.mode, level: nextLevel }))} />}
    <Row><Button testID="again" kind={nextLevel ? 'soft' : 'main'} label="もう一度" icon="again" style={{ flex: 1 }} onPress={() => again(r.assist)} /><Button testID="to-home" kind="soft" label="ホームへ" icon="home" style={{ flex: 1 }} onPress={() => leave(nav.home)} /></Row></>}>
    <View style={{ alignItems: 'center', paddingVertical: 8 }}>
      <T c={r.cleared ? color.good : color.sub} bold testID="outcome">{aborted ? '途中で終了' : r.daily ? '挑戦完了' : r.cleared ? 'クリア' : `あと${Math.max(1, passCorrect(r.mode) - r.correct)}問の正解でクリアでした`}</T>
      <T bold style={{ fontSize: 60, lineHeight: 76 }} testID="total-score">{r.score}</T><T c={color.sub}>点</T>
      {info.isBest && <Row style={{ marginTop: 6 }}><Icon name="star" c={color.sound} /><T bold c={color.sound} testID="new-best">自己ベスト更新{info.prev ? `（前回 ${info.prev}点）` : ''}</T></Row>}
      {!info.isBest && info.prev !== undefined && <T size="sm" c={color.sub}>自己ベスト {info.prev}点</T>}
    </View>
    {info.unlocked && <Notice testID="unlocked">{LEVEL[info.unlocked].name} が遊べるようになりました（{LEVEL[info.unlocked].summary}）。</Notice>}
    <Card><View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{[cell('正解数', `${r.correct} / ${r.total}問`, 'correct-count'), cell('正答率', pct(r.accuracy)), cell('平均回答時間', r.total ? sec(r.avgResponseMs) : '—'), cell('最大連続正解', `${r.maxStreak}問`), cell('難易度', LEVEL[r.level].name), ...(r.mode === 'survival' ? [cell('到達ラウンド', `${r.roundsReached} / ${SURVIVAL.rounds}`)] : [])]}</View></Card>
    <Card><Row><Icon name="rank" c={color.sub} /><View style={{ flex: 1 }}><T size="sm" c={color.sub}>ランキング</T><T testID="rank-status">{rank}</T></View></Row></Card>
    {!r.cleared && !r.daily && !aborted && !r.assist && shouldOfferAssist(save.progress, r.mode, r.level) && <Card style={{ borderWidth: 1, borderColor: color.sound }}><T bold>やさしい設定で試しませんか？</T><T size="sm" c={color.sub}>ほかの音を小さくし、回答時間を1.5倍にします。難易度ボーナスとランキングは対象外です。</T><Button testID="again-assist" kind="soft" label="やさしい設定でもう一度" onPress={() => again(true)} /></Card>}
    {wrong.length > 0 && <View style={{ gap: 10 }}><T bold>まちがえた問題</T>{wrong.map((a, i) => <Card key={i}><T bold>{a.prompt}</T><Row><Icon name="check" size={18} c={color.good} /><T>{a.choices[a.correctIndex]}</T></Row><Row><Icon name={a.timedOut ? 'clock' : 'cross'} size={18} c={color.bad} /><T c={color.sub}>{a.timedOut ? '時間切れ' : a.choices[a.choice!]}</T></Row></Card>)}</View>}
  </Screen>;
}
