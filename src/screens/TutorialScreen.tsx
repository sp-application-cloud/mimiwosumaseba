import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { audio } from '../audio/engine';
import { createSession, type SessionState } from '../game/session';
import { useNav } from '../nav';
import { useSave } from '../save/SaveContext';
import { Button, Card, Icon, Ripple, Row, Screen, Steps, T, Tap } from '../ui/kit';
import { Cast } from '../ui/Person';
import { color } from '../ui/theme';
import { PlayScreen } from './PlayScreen';

/** 練習問題は1問だけ。短く終わるよう、ステージの最後の問題として出す */
const practiceSession = (): SessionState => ({ ...createSession({ sessionId: 'practice-0001', seed: 'practice-0001', mode: 'listening', level: 1, headphones: false, assist: true, daily: null, avoid: [], startedAt: 0 }), round: 5 });

export function TutorialScreen() {
  const nav = useNav(); const { save, update, setSettings } = useSave();
  const [step, setStep] = useState(0);
  const session = useMemo(practiceSession, []);
  const [done, setDone] = useState<SessionState | null>(null);
  const finish = () => { audio.stopAll(); update((s) => ({ ...s, tutorialDone: true })); nav.home(); };
  const skip = <Tap testID="tutorial-skip" label="スキップ" onPress={finish} style={{ minWidth: 88, height: 48, alignItems: 'center', justifyContent: 'center' }}><T size="sm" c={color.sub}>スキップ</T></Tap>;
  const phones = save.settings.headphones;
  if (step === 2) return <PlayScreen practice session={session} onFinish={(s) => { setDone(s); setStep(3); }} />;
  if (step === 0) return <Screen title="遊び方 1 / 3" right={skip} footer={<Button testID="tutorial-next" label="次へ" onPress={() => setStep(1)} />}>
    <T size="xl" bold>いくつもの声が、同時に聞こえます</T>
    <View style={{ paddingVertical: 12 }}><Cast on width={320} targets={['red']} cast={[{ speakerId: 'blue', label: '青い服の男性' }, { speakerId: 'red', label: '赤い服の女性' }, { speakerId: 'child', label: '子ども' }]} /></View>
    <T>画面で「聞く人」を確認し、その人の話だけに集中してください。聞き終わったら、話の内容について質問します。</T>
    <T c={color.sub}>正解すると60点。速く答えるほど、続けて正解するほど点数が増えます。</T>
  </Screen>;
  if (step === 1) return <Screen title="遊び方 2 / 3" right={skip} footer={<Button testID="tutorial-next" label="練習問題へ" disabled={phones === null} onPress={() => { audio.stopAll(); setStep(2); }} />}>
    <T size="xl" bold>音量を合わせましょう</T>
    <T>会話がふつうに聞こえる大きさにしてください。大きすぎる音で長く聞くと、耳を痛めることがあります。</T>
    <Card><Steps testID="master" label="音量" value={save.settings.master} onChange={(v) => setSettings({ master: v })} /><Button testID="test-voice" silent kind="soft" icon="speaker" label="声を流して確かめる" onPress={() => void audio.playOne('sample_red').catch(() => {})} /></Card>
    <T bold>何で聞きますか？</T>
    <Row style={{ alignItems: 'stretch' }}>{([[true, 'phones', 'ヘッドホン\nイヤホン', 'おすすめ。左右の方向も使います'], [false, 'speaker', 'スピーカー', '左右を問わない問題だけ出します']] as const).map(([v, icon, l, sub]) => (
      <Tap key={l} testID={`device-${v}`} label={l} selected={phones === v} onPress={() => setSettings({ headphones: v })} style={{ flex: 1, borderRadius: 14, padding: 14, alignItems: 'center', gap: 6, backgroundColor: color.surface, borderWidth: 2, borderColor: phones === v ? color.sound : color.line }}><Icon name={icon} size={30} c={phones === v ? color.sound : color.text} /><T bold center>{l}</T><T size="sm" c={color.sub} center>{sub}</T></Tap>))}</Row>
    <T size="sm" c={color.sub}>設定から、いつでも変えられます。左右の聞こえ方のテストも設定にあります。</T>
  </Screen>;
  const ok = done?.answers[0]?.correct;
  return <Screen title="遊び方 3 / 3" footer={<Button testID="tutorial-done" label="ホームへ" icon="home" onPress={finish} />}>
    <View style={{ height: 160, alignItems: 'center', justifyContent: 'center' }}><Ripple size={160} on /><Icon name={ok ? 'check' : 'ear'} size={60} c={color.sound} /></View>
    <T size="xl" bold center>{ok ? 'その調子です' : 'これで準備完了です'}</T>
    <T center>{ok ? '聞く人の話だけを、しっかり聞きとれました。' : '聞きとれなくても大丈夫。最初の段階は2人の会話から始まります。'}</T>
    <T center c={color.sub}>段階が上がると、人数や環境音が増えていきます。始める前に「声を確認する」を押すと、聞く人の声を覚えられます。</T>
  </Screen>;
}
