/** モード選択・段階の一覧・ステージの準備 */
import { useState } from 'react';
import { View } from 'react-native';
import { audio } from '../audio/engine';
import { DAILY, LEVEL, LEVELS, MODES, MODE_IDS, passCorrect, SURVIVAL, totalRounds, STAGE, type LevelNo, type ModeId } from '../game/levels';
import { shouldOfferAssist } from '../game/progress';
import { useNav } from '../nav';
import { bestKey } from '../save/model';
import { useSave } from '../save/SaveContext';
import { Button, Card, Icon, Notice, Row, Screen, T, Tap, Toggle, type IconName } from '../ui/kit';
import { color } from '../ui/theme';
import { newSession } from './start';

const MODE_ICON: Record<ModeId, IconName> = { listening: 'ear', search: 'speaker', memory: 'star', survival: 'life' };
export function ModesScreen() {
  const nav = useNav(); const { save } = useSave();
  return <Screen title="モードを選ぶ" onBack={nav.back}>{MODE_IDS.map((m) => (
    <Tap key={m} testID={`mode-${m}`} label={MODES[m].label} onPress={() => nav.go({ name: 'levels', mode: m })} style={{ backgroundColor: color.surface, borderRadius: 16, padding: 18 }}>
      <Row style={{ gap: 16 }}><View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: color.raised, alignItems: 'center', justifyContent: 'center' }}><Icon name={MODE_ICON[m]} size={26} c={color.sound} /></View>
        <View style={{ flex: 1 }}><T size="md" bold>{MODES[m].label}</T><T size="sm" c={color.sub}>{MODES[m].summary}</T><T size="sm" c={color.sound}>{LEVEL[save.progress[m].unlocked].name} まで解放</T></View></Row></Tap>))}</Screen>;
}
export function LevelsScreen({ mode }: { mode: ModeId }) {
  const nav = useNav(); const { save } = useSave(); const p = save.progress[mode];
  return <Screen title={MODES[mode].label} onBack={nav.back}><T c={color.sub}>{MODES[mode].how}</T>
    <View style={{ gap: 10 }}>{LEVELS.map((l) => {
      const open = l <= p.unlocked, best = save.best[bestKey(mode, l)];
      return <Tap key={l} testID={`level-${l}`} disabled={!open} label={`${LEVEL[l].name}${open ? '' : '、未解放'}`} onPress={() => nav.go({ name: 'prep', mode, level: l })} style={{ borderRadius: 14, padding: 14, backgroundColor: open ? color.surface : 'transparent', borderWidth: 1, borderColor: open && l === p.unlocked ? color.sound : color.line }}>
        <Row><T size="lg" bold c={open ? color.text : color.sub} style={{ width: 28 }}>{l}</T><View style={{ flex: 1 }}><T bold c={open ? color.text : color.sub}>{LEVEL[l].name}</T><T size="sm" c={color.sub}>{open ? LEVEL[l].summary : `${LEVEL[(l - 1) as LevelNo].name} をクリアすると遊べます`}</T></View>
          {!open ? <Icon name="lock" c={color.sub} /> : <View style={{ alignItems: 'flex-end' }}>{p.cleared.includes(l) && <Row style={{ gap: 4 }}><Icon name="check" size={16} c={color.good} /><T size="sm" c={color.good}>クリア</T></Row>}{best !== undefined && <T size="sm" bold>{best}点</T>}</View>}</Row></Tap>;
    })}</View></Screen>;
}
export function PrepScreen({ mode, level, daily }: { mode: ModeId; level: LevelNo; daily?: boolean }) {
  const nav = useNav(); const { save, setSettings } = useSave();
  const [assist, setAssist] = useState(false);
  const c = LEVEL[level], offer = !daily && shouldOfferAssist(save.progress, mode, level), phones = save.settings.headphones ?? false;
  const best = daily ? undefined : save.best[bestKey(mode, level)];
  const line = (a: string, b: string) => <Row key={a}><T c={color.sub} style={{ width: 96 }}>{a}</T><T style={{ flex: 1 }}>{b}</T></Row>;
  return <Screen title={daily ? '今日のチャレンジ' : MODES[mode].label} onBack={nav.back} footer={<Button testID="start" label="はじめる" icon="play" onPress={() => nav.replace({ name: 'play', session: newSession(save, mode, level, { assist, daily }) })} />}>
    <View><T size="xl" bold>{c.name}</T><T c={color.sub}>{daily ? '全員が同じ問題に挑戦します。何度でも遊べて、最高点が残ります。' : MODES[mode].how}</T></View>
    <Card>{[line('音の構成', mode === 'search' ? `${c.soundKinds}種類の音${c.ambienceDb === null ? '' : 'と環境音'}` : c.summary),
      line('問題数', mode === 'survival' ? `最大${SURVIVAL.rounds}ラウンド・ライフ${SURVIVAL.lives}` : `${STAGE.questions}問（音声${totalRounds(mode, level)}回）`),
      line('回答時間', `1問 ${Math.round((c.answerMs * (mode === 'survival' ? SURVIVAL.answerMsScale : 1) * (assist ? 1.5 : 1)) / 1000)}秒`), ...(daily ? [] : [line('クリア条件', `${passCorrect(mode)}問以上正解`)]), ...(best !== undefined ? [line('自己ベスト', `${best}点`)] : [])]}</Card>
    <Card><Toggle testID="headphones" label="ヘッドホン・イヤホンを使う" sub={phones ? '左右の方向を当てる問題も出ます' : 'スピーカー向けに、方向を問わない問題だけを出します'} value={phones} onChange={(v) => setSettings({ headphones: v })} />
      <Button testID="volume-test" kind="soft" silent icon="speaker" label="音量を確かめる" onPress={() => void audio.playOne('ui_testtone').catch(() => {})} /></Card>
    {offer && <Card style={{ borderWidth: 1, borderColor: color.sound }}><T bold>この段階、むずかしいですか？</T><Toggle testID="assist" label="やさしい設定で遊ぶ" sub="ほかの音を小さくし、回答時間を1.5倍にします。難易度ボーナスはつかず、ランキングの対象外です。クリアすれば次の段階に進めます" value={assist} onChange={setAssist} /></Card>}
    {!offer && !daily && (save.progress[mode].failures[level] ?? 0) > 0 && <Notice>コツ：始める前に「声を確認する」で、聞く人の声の高さと話し方を覚えると聞きとりやすくなります。</Notice>}
  </Screen>;
}
