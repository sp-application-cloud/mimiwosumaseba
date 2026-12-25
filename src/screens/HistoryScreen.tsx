import { View } from 'react-native';
import { LEVEL, MODES, MODE_IDS } from '../game/levels';
import { useNav } from '../nav';
import { useSave } from '../save/SaveContext';
import { Button, Card, Row, Screen, T } from '../ui/kit';
import { color } from '../ui/theme';
import { pct, sec } from './ResultScreen';

export function HistoryScreen() {
  const nav = useNav(); const { save } = useSave(); const h = save.history;
  if (!h.length) return <Screen title="成績" onBack={nav.back}><Card><T size="md" bold>まだ記録がありません</T><T c={color.sub}>1回遊ぶと、点数や正答率がここに残ります。</T><Button label="モードを選ぶ" onPress={() => nav.go({ name: 'modes' })} /></Card></Screen>;
  const sum = (f: (x: (typeof h)[number]) => number, a = h) => a.reduce((s, x) => s + f(x), 0);
  const total = sum((x) => x.total), recent = h.filter((x) => !x.aborted).slice(0, 20).reverse(), max = Math.max(1, ...recent.map((x) => x.score));
  return <Screen title="成績" onBack={nav.back}>
    <Card><View style={{ flexDirection: 'row' }}>{[['プレイ回数', `${h.length}回`], ['正答率', total ? pct(sum((x) => x.correct) / total) : '—'], ['平均回答', total ? sec(sum((x) => x.avgResponseMs * x.total) / total) : '—']].map(([a, b]) => <View key={a} style={{ flex: 1 }}><T size="sm" c={color.sub}>{a}</T><T size="lg" bold>{b}</T></View>)}</View></Card>
    {recent.length > 1 && <Card><T bold>最近のスコア</T><View accessibilityLabel={`最近${recent.length}回のスコア。最高${max}点`} style={{ flexDirection: 'row', alignItems: 'flex-end', height: 96, gap: 4 }}>{recent.map((x) => <View key={x.sessionId} style={{ flex: 1, maxWidth: 26, height: Math.max(3, (x.score / max) * 92), borderRadius: 3, backgroundColor: x.cleared ? color.sound : color.line }} />)}</View><T size="sm" c={color.sub}>左が古く、右が新しい記録です。オレンジはクリアした回、いちばん高い棒が{max}点です。</T></Card>}
    <Card><T bold>モード別</T>{MODE_IDS.map((m) => { const a = h.filter((x) => x.mode === m), t = sum((x) => x.total, a); return <Row key={m}><T style={{ flex: 1 }}>{MODES[m].label}</T><T size="sm" c={color.sub}>{a.length}回</T><T bold style={{ width: 60, textAlign: 'right' }}>{t ? pct(sum((x) => x.correct, a) / t) : '—'}</T></Row>; })}</Card>
    <T bold>履歴</T>
    <View style={{ gap: 8 }} testID="history-list">{h.slice(0, 50).map((x) => <Card key={x.sessionId} style={{ paddingVertical: 10, gap: 0 }}><Row><View style={{ flex: 1 }}><T bold>{x.daily ? '今日のチャレンジ' : MODES[x.mode].label}</T><T size="sm" c={color.sub}>{new Date(x.finishedAt).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}　{LEVEL[x.level].name}　{x.correct}/{x.total}問{x.aborted ? '　途中で終了' : ''}{x.assist ? '　やさしい設定' : ''}</T></View><T bold size="md">{x.score}点</T></Row></Card>)}</View>
    {h.length > 50 && <T size="sm" c={color.sub}>新しい50件を表示しています。</T>}
  </Screen>;
}
