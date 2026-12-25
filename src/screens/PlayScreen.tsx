/** プレイ画面：対象の確認 → 音声の再生 → 回答 → 正誤 → 次の問題 */
import { useKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Platform, useWindowDimensions, View } from 'react-native';
import { audio, AudioLoadError, type Playback } from '../audio/engine';
import { SCENES, SPEAKERS, speakerLabel } from '../content/speakers';
import { SOUND_BY_ID } from '../content/sounds';
import { LEVEL, MODES, SURVIVAL, totalRounds } from '../game/levels';
import { applyAnswer, currentRound, isFinished, replaceRound, type JudgedAnswer, type SessionState } from '../game/session';
import type { Round } from '../game/types';
import { useNav } from '../nav';
import { log } from '../save/log';
import { useSave } from '../save/SaveContext';
import { Button, Card, Dialog, Icon, Notice, Ripple, Row, Screen, T, Tap } from '../ui/kit';
import { Cast, Portrait } from '../ui/Person';
import { color } from '../ui/theme';

type Phase = 'loading' | 'briefing' | 'playing' | 'answer' | 'feedback' | 'error';
const TASK = { count: '何回鳴るか数えよう', side: 'どちらから鳴るか聞きとろう', first: '最初に鳴り始める音を聞きとろう', last: '最後に鳴り始める音を聞きとろう', absent: '鳴らない音を1つ見つけよう' };

export function instruction(r: Round): string {
  const b = r.briefing;
  if (b.type === 'speakers') return `${b.targets.map((s) => speakerLabel(s, r.sceneId)).join('と')}の話を聞こう`;
  if (b.type === 'everyone') return '全員の話を覚えよう';
  if (b.type === 'sound') return `「${SOUND_BY_ID[b.soundId].label}」の音が\n${TASK[b.task]}`;
  return TASK[b.task];
}

export function PlayScreen({ session, onFinish, practice }: { session: SessionState; onFinish?: (s: SessionState) => void; practice?: boolean }) {
  useKeepAwake();
  const nav = useNav(); const { save, update, setSettings } = useSave(); const { width: ww } = useWindowDimensions();
  const [state, setState] = useState(session);
  const [phase, setPhase] = useState<Phase>('loading');
  const [paused, setPaused] = useState(false);
  const [quit, setQuit] = useState(false);
  const [left, setLeft] = useState(1);
  const [progress, setProgress] = useState(0);
  const [judged, setJudged] = useState<JudgedAnswer | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const phaseRef = useRef<Phase>('loading'); const go = useCallback((p: Phase) => { phaseRef.current = p; setPhase(p); }, []);
  const playback = useRef<Playback | null>(null);
  // 回答時間は、一時停止していた時間を除いて測る
  const answeredAt = useRef(0);
  const clock = useRef({ start: 0, used: 0, running: false });
  const survival = state.config.mode === 'survival';
  // 出題中の問題。正誤の表示中は、答えた問題をそのまま残す
  const [round, setRound] = useState<Round | null>(null);
  const [qIndex, setQIndex] = useState(0);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; audio.stopAll(); }; }, []);

  const prepare = useCallback(async (s: SessionState) => {
    go('loading'); setJudged(null); setProgress(0);
    let cur = s;
    for (let i = 0; i < 4; i++) {
      const r = currentRound(cur);
      try {
        await audio.load(r.layers.map((l) => l.assetId));
        if (!alive.current) return;
        setState(cur); setRound(r); setQIndex(cur.question); go('briefing');
        return;
      } catch (e) {
        log('play', e instanceof AudioLoadError ? `問題を差し替えます（${e.assetIds.join(', ')}）` : '問題を準備できません', e);
        cur = replaceRound(cur);
      }
    }
    if (alive.current) go('error');
  }, [go]);
  useEffect(() => { void prepare(session); }, [prepare, session]);

  // 中断しても続きから遊べるように、回答のたびに保存する
  const persist = useCallback((s: SessionState | null) => {
    if (practice) return;
    update((d) => ({ ...d, active: s ? { config: s.config, answers: s.answers.map(({ round: r, attempt, question, questionId, choice, responseMs }) => ({ round: r, attempt, question, questionId, choice, responseMs })) } : null }));
  }, [practice, update]);

  const startAnswer = useCallback((q: number) => { setQIndex(q); clock.current = { start: performance.now(), used: 0, running: true }; setLeft(1); go('answer'); }, [go]);
  const listen = useCallback(async () => {
    if (phaseRef.current !== 'briefing' || !round) return;
    go('playing'); setCount(null);
    try {
      const h = await audio.play(round, () => { playback.current = null; if (alive.current && phaseRef.current === 'playing') startAnswer(state.question); });
      if (!alive.current || (phaseRef.current as Phase) !== 'playing') { h.stop(); return; }
      playback.current = h;
    } catch (e) { log('play', '再生できません', e); void prepare(replaceRound(state)); }
  }, [go, prepare, round, startAnswer, state]);

  const answer = useCallback((choice: number | null) => {
    // 二重タップしても1回だけ受け付ける
    if (phaseRef.current !== 'answer' || !round) return;
    const c = clock.current; const ms = c.used + (c.running ? performance.now() - c.start : 0);
    phaseRef.current = 'feedback'; c.running = false; answeredAt.current = performance.now();
    const next = applyAnswer(state, round, choice, choice === null ? round.answerMs : ms);
    const a = next.answers[next.answers.length - 1];
    setState(next); setJudged(a); setPhase('feedback'); persist(isFinished(next) ? null : next);
    audio.se(a.correct ? 'correct' : a.timedOut ? 'timeup' : 'wrong');
  }, [persist, round, state]);

  const finish = useCallback((s: SessionState, aborted: boolean) => {
    audio.stopAll(); persist(null);
    if (onFinish) onFinish(s); else nav.replace({ name: 'result', session: s, finishedAt: Date.now(), aborted });
  }, [nav, onFinish, persist]);
  const next = useCallback(() => {
    // 選択肢を二重に押したとき、同じ場所に出る「次へ」まで押されて結果を見逃すのを防ぐ
    if (phaseRef.current !== 'feedback' || performance.now() - answeredAt.current < 450) return;
    audio.stopAll();
    if (isFinished(state)) finish(state, false);
    else if (state.question > 0) { setJudged(null); startAnswer(state.question); }
    else void prepare(state);
  }, [finish, prepare, startAnswer, state]);

  // 回答の残り時間・再生の進み具合
  useEffect(() => {
    if (phase !== 'answer' && phase !== 'playing') return;
    const t = setInterval(() => {
      if (!round) return;
      if (phase === 'playing') { if (playback.current) setProgress(playback.current.positionMs() / round.durationMs); return; }
      const c = clock.current; if (!c.running) return;
      const used = c.used + performance.now() - c.start;
      setLeft(Math.max(0, 1 - used / round.answerMs)); if (used >= round.answerMs) answer(null);
    }, 100);
    return () => clearInterval(t);
  }, [answer, phase, round]);

  const pause = useCallback(() => {
    const p = phaseRef.current;
    if (p === 'playing') { void playback.current?.pause(); setPaused(true); }
    else if (p === 'answer') { const c = clock.current; if (c.running) { c.used += performance.now() - c.start; c.running = false; } setPaused(true); }
    else if (p === 'briefing') { audio.stopAll(); setPaused(true); }
  }, []);
  const resume = useCallback(() => {
    setPaused(false); setQuit(false);
    if (phaseRef.current === 'playing') void playback.current?.resume();
    else if (phaseRef.current === 'answer') { clock.current.start = performance.now(); clock.current.running = true; }
  }, []);
  // 着信・ほかのアプリへの切り替え・イヤホンが抜けたとき
  useEffect(() => audio.onInterrupted(pause), [pause]);
  const askQuit = useCallback(() => { pause(); setQuit(true); }, [pause]);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const h = BackHandler.addEventListener('hardwareBackPress', () => { askQuit(); return true; }); return () => h.remove();
  }, [askQuit]);

  // サバイバルは自動で始まり、自動で次へ進む
  useEffect(() => {
    if (!survival || paused || phase !== 'briefing') return;
    let n = Math.ceil(LEVEL[state.config.level].briefingMs / 1000); setCount(n);
    const t = setInterval(() => { n--; if (n <= 0) { clearInterval(t); audio.se('go'); void listen(); } else { setCount(n); if (n <= 3) audio.se('count'); } }, 1000);
    return () => clearInterval(t);
  }, [survival, paused, phase, listen, state.config.level]);
  useEffect(() => { if (!survival || phase !== 'feedback') return; const t = setTimeout(next, 2200); return () => clearTimeout(t); }, [survival, phase, next]);

  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location.search.includes('e2e')) (window as unknown as Record<string, unknown>).__play = { round, phase, qIndex, state };

  const w = Math.min(ww, 480) - 40;
  const total = totalRounds(state.config.mode, state.config.level);
  const roundNo = Math.min(total, (judged ? judged.round : state.round) + 1);
  const targets = round?.briefing.type === 'speakers' ? round.briefing.targets : [];
  const q = round?.questions[qIndex];
  const sampleIds = useMemo(() => (round?.briefing.type === 'speakers' ? round.briefing.targets : []), [round]);
  // 2問出す回では、2問目の答えがわからないよう、台本と聞き直しは最後の質問のあとに出す
  const roundDone = phase === 'feedback' && !!round && qIndex >= round.questions.length - 1;

  const top = (
    <Row style={{ gap: 0 }}>
      <Tap testID="volume" label={save.settings.muted ? '消音を解除' : '消音にする'} onPress={() => setSettings({ muted: !save.settings.muted })} style={{ width: 46, height: 48, alignItems: 'center', justifyContent: 'center' }}><Icon name={save.settings.muted ? 'mute' : 'speaker'} c={save.settings.muted ? color.bad : color.text} /></Tap>
      <Tap testID="pause" silent label="一時停止" disabled={phase !== 'playing' && phase !== 'answer' && phase !== 'briefing'} onPress={pause} style={{ width: 46, height: 48, alignItems: 'center', justifyContent: 'center' }}><Icon name="pause" c={phase === 'feedback' || phase === 'loading' ? color.line : color.text} /></Tap>
    </Row>
  );
  return (
    <View style={{ flex: 1 }}>
      <Screen title={practice ? '練習問題' : state.config.daily ? '今日のチャレンジ' : MODES[state.config.mode].label} onBack={askQuit} right={top}
        footer={phase === 'briefing' && !survival ? <Button testID="listen" silent label="音声を聞く" icon="play" onPress={() => void listen()} />
          : phase === 'briefing' && count !== null ? <View style={{ minHeight: 54, justifyContent: 'center' }}><T center size="lg" bold c={color.sound} testID="countdown">{count}秒後に始まります</T></View>
          // 片手で届くよう、選択肢は画面の下に置く
          : phase === 'answer' && q ? <>{q.choices.map((c, i) => <Tap key={c} testID={`choice-${i}`} silent label={c} onPress={() => answer(i)} style={{ minHeight: 62, borderRadius: 14, backgroundColor: color.raised, justifyContent: 'center', paddingHorizontal: 18 }}><T size="md" bold center>{c}</T></Tap>)}</>
          : phase === 'feedback' ? <Button testID="next" label={isFinished(state) ? (practice ? '練習を終える' : '結果を見る') : '次へ'} onPress={next} /> : undefined}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T size="sm" c={color.sub} testID="round-no">{practice ? '' : `${LEVEL[state.config.level].name}　${survival ? 'ラウンド' : '音声'} ${roundNo} / ${total}　`}{round && !survival ? SCENES[round.sceneId].label : ''}</T>
          <Row style={{ gap: 12 }}>
            {state.lives !== null && <Row style={{ gap: 3 }}>{Array.from({ length: SURVIVAL.lives }, (_, i) => <Icon key={i} name="life" size={18} c={i < state.lives! ? color.bad : color.line} />)}<T size="sm" testID="lives">残り{state.lives}</T></Row>}
            <T size="sm" bold testID="score">{state.score}点</T>
          </Row>
        </Row>

        {phase === 'loading' && <View style={{ height: 260, alignItems: 'center', justifyContent: 'center' }}><Ripple size={140} on /><T c={color.sub}>音声を準備しています</T></View>}
        {phase === 'error' && <Card><T bold>音声を読み込めませんでした</T><T c={color.sub}>通信状態を確認して、もう一度お試しください。ここまでの記録は残っています。</T><Button label="もう一度試す" onPress={() => void prepare({ ...state, attempt: 0 })} /></Card>}

        {round && (phase === 'briefing' || phase === 'playing') && <>
          <T size="lg" bold testID="instruction">{instruction(round)}</T>
          {round.needsHeadphones && <Row><Icon name="phones" size={20} c={color.sound} /><T size="sm" c={color.sound}>ヘッドホンで聞いてください</T></Row>}
          {round.cast.length > 0 ? <View style={{ paddingVertical: 12 }}><Cast cast={round.cast} targets={targets} width={w} on={phase === 'playing'} /></View>
            : <View style={{ height: 170, alignItems: 'center', justifyContent: 'center' }}><Ripple size={170} on={phase === 'playing'} /><Icon name="ear" size={58} c={color.sound} /></View>}
        </>}
        {phase === 'briefing' && round && <>
          {sampleIds.map((s) => (
            <Tap key={s} testID={`sample-${s}`} silent label={`${speakerLabel(s, round.sceneId)}の声を確認`} onPress={() => void audio.playOne(`sample_${s}`).catch(() => {})} style={{ backgroundColor: color.surface, borderRadius: 14, padding: 12, minHeight: 64 }}>
              <Row><Portrait id={s} size={44} /><View style={{ flex: 1 }}><T bold>声を確認する</T><T size="sm" c={color.sub}>{SPEAKERS[s].voiceHint}</T></View><Icon name="speaker" c={color.sound} /></Row></Tap>))}
          {(round.briefing.type === 'sound' ? [round.briefing.soundId] : round.briefing.type === 'sounds' ? round.briefing.candidates : []).map((id) => (
            <Tap key={id} testID={`sound-${id}`} silent label={`${SOUND_BY_ID[id].label}の音を確認`} onPress={() => void audio.playOne(SOUND_BY_ID[id].assetId).catch(() => {})} style={{ backgroundColor: color.surface, borderRadius: 14, paddingHorizontal: 16, minHeight: 52, justifyContent: 'center' }}>
              <Row><T bold style={{ flex: 1 }}>{SOUND_BY_ID[id].label}</T><T size="sm" c={color.sub}>音を確認</T><Icon name="speaker" c={color.sound} /></Row></Tap>))}
          {round.questions.length > 1 && <T size="sm" c={color.sub}>この音声について、質問が{round.questions.length}つあります。</T>}
        </>}
        {phase === 'playing' && <View style={{ gap: 8 }} accessibilityLiveRegion="polite"><View style={{ height: 6, borderRadius: 3, backgroundColor: color.raised, overflow: 'hidden' }}><View style={{ height: 6, width: `${progress * 100}%`, backgroundColor: color.sound }} /></View><T size="sm" c={color.sub} center testID="playing">再生中</T></View>}

        {phase === 'answer' && round && q && <>
          <Row><Icon name="clock" size={20} c={left < 0.3 ? color.bad : color.sub} /><View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: color.raised, overflow: 'hidden' }}><View style={{ height: 8, width: `${left * 100}%`, backgroundColor: left < 0.3 ? color.bad : color.sound }} /></View><T size="sm" bold style={{ width: 44, textAlign: 'right' }}>{Math.ceil((left * round.answerMs) / 1000)}秒</T></Row>
          {round.questions.length > 1 && <T size="sm" c={color.sub}>質問 {qIndex + 1} / {round.questions.length}</T>}
          <T size="lg" bold testID="prompt" style={{ marginTop: 20 }}>{q.prompt.replace(/(の話に出てきた|の音は、)/, '$1\n')}</T>
        </>}

        {phase === 'feedback' && judged && round && <>
          <Row style={{ gap: 12 }}><View style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: judged.correct ? color.good : color.bad }}><Icon name={judged.correct ? 'check' : judged.timedOut ? 'clock' : 'cross'} size={30} c={color.bg} /></View>
            <View style={{ flex: 1 }}><T size="lg" bold c={judged.correct ? color.good : color.bad} testID="judge">{judged.correct ? '正解' : judged.timedOut ? '時間切れ' : '不正解'}</T>{judged.correct ? <><T bold>＋{judged.score.total}点</T><T size="sm" c={color.sub}>正解{judged.score.base}・速さ{judged.score.speed}・連続{judged.score.streak}・難易度{judged.score.bonus}</T></> : <T>正解は「{judged.choices[judged.correctIndex]}」</T>}</View></Row>
          <T bold>{judged.prompt}</T>
          {!judged.correct && !judged.timedOut && <T size="sm" c={color.sub}>あなたの答え：{judged.choices[judged.choice!]}</T>}
          {roundDone && <>
            <Card><T size="sm" bold c={color.sub}>流れた{round.cast.length ? '会話' : '音（鳴った順）'}</T>{round.script.map((l, i) => <Row key={i} style={{ alignItems: 'flex-start' }}><T size="sm" c={color.sub} style={{ width: round.cast.length ? 96 : 20 }}>{l.label}</T><T size="sm" style={{ flex: 1 }}>{l.text}</T></Row>)}</Card>
            {!survival && <Row><Button kind="soft" silent icon="again" label="聞き直す" style={{ flex: 1 }} onPress={() => void audio.play(round, () => {}).catch(() => {})} />
              {targets.length > 0 && <Button kind="soft" silent icon="ear" label="聞く人だけ" style={{ flex: 1 }} onPress={() => void audio.play({ ...round, masterGain: 1, layers: round.layers.filter((l) => l.role === 'target').slice(0, targets.length) }, () => {}).catch(() => {})} />}</Row>}
          </>}
        </>}
        {save.settings.muted && <Notice tone="bad">消音になっています。右上のスピーカーのボタンで音を出せます。</Notice>}
      </Screen>
      {paused && (quit
        ? <Dialog title={practice ? '練習をやめますか？' : 'プレイをやめますか？'} body={practice ? '設定から、いつでも練習できます。' : 'ここまでの成績は記録に残ります。段階の進み具合は変わりません。'}><Button testID="resume" label="続ける" onPress={resume} silent /><Button testID="quit" kind="danger" label="やめる" onPress={() => { setPaused(false); if (practice || state.answers.length === 0) { audio.stopAll(); persist(null); if (practice && onFinish) onFinish(state); else nav.back(); } else finish(state, true); }} silent /></Dialog>
        : <Dialog title="一時停止中" body={phase === 'answer' ? '回答時間も止まっています。' : '止めたところから再開します。'}><Button testID="resume" icon="play" label="再開する" onPress={resume} silent /><Button kind="plain" label="やめる" onPress={() => setQuit(true)} silent /></Dialog>)}
      {quit && !paused && <Dialog title={practice ? '練習をやめますか？' : 'プレイをやめますか？'} body="ここまでの成績は記録に残ります。"><Button testID="resume" label="続ける" onPress={() => setQuit(false)} silent /><Button testID="quit" kind="danger" label="やめる" onPress={() => { if (practice && onFinish) onFinish(state); else if (state.answers.length === 0) nav.back(); else finish(state, !isFinished(state)); }} silent /></Dialog>}
    </View>
  );
}
