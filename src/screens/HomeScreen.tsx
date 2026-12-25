import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { APP } from '../config/appInfo';
import { DAILY, LEVEL, LEVELS, MODES, MODE_IDS } from '../game/levels';
import { jstDate } from '../game/dates';
import { restoreSession } from '../game/session';
import { useNav } from '../nav';
import { log } from '../save/log';
import { useSave } from '../save/SaveContext';
import { Button, Card, Dialog, Icon, Notice, Ripple, Row, Screen, T, Tap, type IconName } from '../ui/kit';
import { Portrait } from '../ui/Person';
import { color } from '../ui/theme';

export function HomeScreen() {
  const nav = useNav(); const { save, update, status, storageError } = useSave();
  const [askTutorial, setAsk] = useState(false);
  const best = Math.max(0, ...Object.values(save.best));
  const today = jstDate(Date.now());
  const dailyScore = save.daily?.date === today ? save.daily.score : null;
  // いちばん進んでいるモードを「現在の段階」として見せる
  const top = useMemo(() => MODE_IDS.reduce((a, b) => (save.progress[b].unlocked > save.progress[a].unlocked ? b : a), MODE_IDS[0]), [save.progress]);
  const resume = useMemo(() => {
    if (!save.active || save.active.answers.length === 0) return null;
    try { return restoreSession(save.active.config, save.active.answers); } catch (e) { log('home', '前回の続きを復元できません', e); return null; }
  }, [save.active]);
  const link = (icon: IconName, label: string, to: () => void, id: string) => <Tap testID={id} label={label} onPress={to} style={{ flex: 1, minHeight: 76, borderRadius: 14, backgroundColor: color.surface, alignItems: 'center', justifyContent: 'center', gap: 4 }}><Icon name={icon} /><T size="sm">{label}</T></Tap>;
  return (
    <View style={{ flex: 1 }}>
      <Screen footer={<Button testID="play" label="プレイ" icon="play" onPress={() => (save.tutorialDone ? nav.go({ name: 'modes' }) : setAsk(true))} />}>
        <View style={{ alignItems: 'center', paddingTop: 34, gap: 4 }}>
          <View style={{ height: 176, width: 300, alignItems: 'center', justifyContent: 'center' }}>
            <Ripple size={236} on />
            <View style={{ position: 'absolute', left: 14, bottom: 16 }}><Portrait id="green" size={62} /></View><View style={{ position: 'absolute', right: 14, bottom: 26 }}><Portrait id="blue" size={62} /></View>
            <View style={{ position: 'absolute', left: 54, top: 6 }}><Portrait id="child" size={50} /></View><View style={{ position: 'absolute', right: 52, top: 0 }}><Portrait id="grandma" size={50} /></View>
            <View style={{ borderWidth: 4, borderColor: color.sound, borderRadius: 60 }}><Portrait id="red" size={104} /></View>
          </View>
          <T size="xl" bold center testID="title">{APP.title}</T><T c={color.sub} center>{APP.tagline}</T>
        </View>
        {storageError && <Notice tone="bad">端末に保存できませんでした。空き容量を確認してください。これまでの記録は消していません。</Notice>}
        {status === 'restored' && <Notice>保存データの一部が読めなかったため、1つ前の状態に戻しました。</Notice>}
        {status === 'reset' && <Notice tone="bad">保存データを読めなかったため、初期状態で始めています。読めなかったデータは端末内に残してあります。</Notice>}
        {resume && <Tap testID="resume-session" label="前回の続きから遊ぶ" onPress={() => nav.go({ name: 'play', session: resume })} style={{ borderRadius: 14, padding: 16, borderWidth: 2, borderColor: color.sound }}><Row><Icon name="play" c={color.sound} /><View style={{ flex: 1 }}><T bold>前回の続きから</T><T size="sm" c={color.sub}>{MODES[resume.config.mode].label}　{LEVEL[resume.config.level].name}　{resume.score}点</T></View></Row></Tap>}
        <Tap testID="daily" label="今日のチャレンジ" onPress={() => nav.go({ name: 'prep', mode: DAILY.mode, level: DAILY.level, daily: true })} style={{ borderRadius: 14, padding: 16, backgroundColor: color.raised }}>
          <Row><Icon name="flag" c={color.sound} /><View style={{ flex: 1 }}><T bold>今日のチャレンジ</T><T size="sm" c={color.sub}>全員が同じ6問。毎日0時に更新</T></View>{dailyScore !== null && <T bold testID="daily-score">{dailyScore}点</T>}</Row></Tap>
        <Row style={{ alignItems: 'stretch' }}>
          <Card style={{ flex: 1, gap: 2 }}><T size="sm" c={color.sub}>現在の段階</T><T size="lg" bold>{LEVEL[save.progress[top].unlocked].name}</T><T size="sm" c={color.sub}>{save.progress[top].unlocked} / {LEVELS.length}</T></Card>
          <Card style={{ flex: 1, gap: 2 }}><T size="sm" c={color.sub}>自己ベスト</T><T size="lg" bold testID="home-best">{best ? `${best}点` : 'まだなし'}</T><T size="sm" c={color.sub}>全モードの最高点</T></Card>
        </Row>
        <Row>{link('rank', 'ランキング', () => nav.go({ name: 'ranking' }), 'go-ranking')}{link('chart', '成績', () => nav.go({ name: 'history' }), 'go-history')}{link('gear', '設定', () => nav.go({ name: 'settings' }), 'go-settings')}</Row>
        <Button testID="go-premium" kind="plain" label="プレミアムについて" onPress={() => nav.go({ name: 'premium' })} />
      </Screen>
      {askTutorial && <Dialog title="先に練習しますか？" body="1分ほどで、遊び方と音量の確認ができます。"><Button testID="to-tutorial" label="練習する" onPress={() => { setAsk(false); nav.go({ name: 'tutorial' }); }} /><Button testID="skip-tutorial" kind="plain" label="練習せずに始める" onPress={() => { setAsk(false); update((s) => ({ ...s, tutorialDone: true })); nav.go({ name: 'modes' }); }} /></Dialog>}
    </View>
  );
}
