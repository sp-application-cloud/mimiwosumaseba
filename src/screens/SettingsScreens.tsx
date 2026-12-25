/** 設定・音声チェック・プレミアム案内・規約 */
import { useState } from 'react';
import { View } from 'react-native';
import { audio } from '../audio/engine';
import { runSelfTest, type Check } from '../audio/selfTest';
import { APP, CONTACT } from '../config/appInfo';
import { PREMIUM_PLAN, premiumProvider } from '../monetize/premium';
import { useNav } from '../nav';
import { leaderboard } from '../online/leaderboard';
import { getLog } from '../save/log';
import { defaultSave } from '../save/model';
import { useSave } from '../save/SaveContext';
import { Button, Card, Dialog, Icon, Notice, Row, Screen, Steps, T, Toggle } from '../ui/kit';
import { color } from '../ui/theme';

function SideTest() {
  const play = (pan: number) => void audio.playOne('snd_bell', pan).catch(() => {});
  return <View style={{ gap: 8 }}><T size="sm" c={color.sub}>「左」を押して、左耳から聞こえるか確かめてください。逆に聞こえるときは、イヤホンの左右をつけ替えてください。</T><Row>{([['左', -1], ['中央', 0], ['右', 1]] as const).map(([l, p]) => <Button key={l} testID={`pan-${p}`} kind="soft" silent label={l} style={{ flex: 1 }} onPress={() => play(p)} />)}</Row></View>;
}
export function SettingsScreen() {
  const nav = useNav(); const { save, setSettings, update } = useSave(); const s = save.settings;
  const [ask, setAsk] = useState<'progress' | 'online' | null>(null); const [msg, setMsg] = useState<string | null>(null);
  return <View style={{ flex: 1 }}><Screen title="設定" onBack={nav.back}>
    <Card><T bold>音</T><Steps testID="master" label="音量（全体）" value={s.master} onChange={(v) => setSettings({ master: v })} /><Steps testID="se" label="操作音" value={s.se} onChange={(v) => setSettings({ se: v })} /><Toggle testID="mute" label="消音" value={s.muted} onChange={(v) => setSettings({ muted: v })} />
      <Toggle testID="headphones" label="ヘッドホン・イヤホンを使う" sub="スピーカーでは左右の違いが正しく伝わらないことがあるため、オフにすると方向の問題を出しません" value={s.headphones ?? false} onChange={(v) => setSettings({ headphones: v })} /></Card>
    <Card><T bold>左右のテスト</T><SideTest /></Card>
    <Card><T bold>表示</T><Toggle testID="large-text" label="文字を大きくする" value={s.largeText} onChange={(v) => setSettings({ largeText: v })} /><Toggle testID="reduce-motion" label="動きを減らす" value={s.reduceMotion} onChange={(v) => setSettings({ reduceMotion: v })} /></Card>
    <View style={{ gap: 8 }}><Button testID="replay-tutorial" kind="soft" label="遊び方をもう一度見る" onPress={() => nav.go({ name: 'tutorial' })} /><Button testID="audio-check" kind="soft" label="音声チェック" onPress={() => nav.go({ name: 'audioCheck' })} /><Button testID="credits" kind="soft" label="音声素材のクレジット" onPress={() => nav.go({ name: 'legal', page: 'credits' })} /><Button kind="soft" testID="terms" label="利用規約" onPress={() => nav.go({ name: 'legal', page: 'terms' })} /><Button kind="soft" testID="privacy" label="プライバシーポリシー" onPress={() => nav.go({ name: 'legal', page: 'privacy' })} /></View>
    {msg && <Notice>{msg}</Notice>}
    <View style={{ gap: 8 }}><Button testID="reset" kind="danger" label="端末の記録を消す" onPress={() => setAsk('progress')} />{save.player && <Button kind="danger" label="ランキングの登録を消す" onPress={() => setAsk('online')} />}</View>
    <T size="sm" c={color.sub} center>{APP.title}　バージョン {APP.version}</T>
  </Screen>
    {ask === 'progress' && <Dialog title="端末の記録を消しますか？" body="段階の進み具合・自己ベスト・履歴を消します。元に戻せません。音量などの設定と、ランキングの登録は残ります。"><Button testID="reset-ok" kind="danger" label="記録を消す" onPress={() => { update((d) => ({ ...defaultSave(), settings: d.settings, tutorialDone: d.tutorialDone, player: d.player })); setAsk(null); setMsg('端末の記録を消しました。'); }} /><Button label="やめておく" onPress={() => setAsk(null)} /></Dialog>}
    {ask === 'online' && <Dialog title="ランキングの登録を消しますか？" body="サーバーにある名前とスコアを、すべて消します。元に戻せません。"><Button kind="danger" label="登録を消す" onPress={() => { setAsk(null); void leaderboard.remove(save.player!).then(() => { update((d) => ({ ...d, player: null, pending: [] })); setMsg('ランキングの登録を消しました。'); }, (e: Error) => setMsg(e.message)); }} /><Button label="やめておく" onPress={() => setAsk(null)} /></Dialog>}
  </View>;
}
export function AudioCheckScreen() {
  const nav = useNav(); const [res, setRes] = useState<Check[] | null>(null); const [busy, setBusy] = useState(false); const logs = getLog();
  return <Screen title="音声チェック" onBack={nav.back}>
    <T c={color.sub}>ゲームと同じ方法で音を重ね、同時再生・開始時刻・音量・左右・音割れを調べます。音は鳴りません。</T>
    <Button testID="run-check" label={busy ? '調べています' : 'チェックを始める'} disabled={busy} onPress={() => { setBusy(true); void runSelfTest().then(setRes).finally(() => setBusy(false)); }} />
    {res && <Card testID="check-result">{res.map((c) => <Row key={c.name} style={{ alignItems: 'flex-start' }}><Icon name={c.ok ? 'check' : 'cross'} c={c.ok ? color.good : color.bad} /><View style={{ flex: 1 }}><T bold>{c.name}</T><T size="sm" c={color.sub}>{c.detail}</T></View></Row>)}</Card>}
    <Card><T bold>実際に聞いて確かめる</T><T size="sm" c={color.sub}>2人の会話（左と右）と、カフェの環境音が同時に鳴ります。</T><Button testID="play-demo" silent kind="soft" icon="play" label="重ねて再生" onPress={() => void audio.play({ masterGain: 0.9, durationMs: 4500, layers: [{ assetId: 'cafe_red_01', role: 'target', startMs: 350, volume: 1, pan: -0.8 }, { assetId: 'cafe_blue_01', role: 'target', startMs: 700, volume: 1, pan: 0.8 }, { assetId: 'amb_cafe', role: 'ambience', startMs: 0, volume: 0.5, pan: 0, loop: true }] }, () => {}).catch(() => {})} /><SideTest /></Card>
    <Card><T bold>不具合の記録</T><T size="sm" c={color.sub}>この端末の中だけに残り、外部には送りません。</T>{logs.length === 0 ? <T size="sm">記録はありません</T> : logs.slice(-20).reverse().map((l, i) => <T key={i} size="sm">{new Date(l.at).toLocaleTimeString('ja-JP')} {l.message}</T>)}</Card>
  </Screen>;
}
export function PremiumScreen() {
  const nav = useNav();
  return <Screen title="プレミアム" onBack={nav.back}><View><T size="xl" bold>準備中です</T><T c={color.sub}>次の内容を予定しています。いまは購入できません。</T></View>
    <Card>{PREMIUM_PLAN.map((p) => <View key={p.title} style={{ paddingVertical: 4 }}><T bold>{p.title}</T><T size="sm" c={color.sub}>{p.body}</T></View>)}</Card>
    <Notice>4つのモードとすべての段階、ランキングへの参加は、これからも無料です。</Notice>
    {premiumProvider === null && <T size="sm" c={color.sub} center testID="premium-unconnected">課金の仕組みは、まだつないでいません。</T>}</Screen>;
}
const contact = CONTACT || '準備中（公開までに記載します）';
const DOC: Record<'terms' | 'privacy' | 'credits', { title: string; draft: boolean; parts: [string, string][] }> = {
  terms: { title: '利用規約', draft: true, parts: [['このアプリについて', '音を聞き分けて答えるゲームです。聴力検査・認知症検査などの医療行為ではなく、点数は能力や健康状態を示すものではありません。'], ['音量について', '適切な音量で、休憩をとりながら遊んでください。耳に痛みや違和感があるときは、すぐに中止してください。歩行中や運転中は遊ばないでください。'], ['禁止すること', '点数の改ざん、通信やアプリの妨害、他人を傷つける名前や本名・連絡先を含む名前の登録、音声素材の抜き出しと再配布。'], ['ランキング', '不正が疑われる記録や不適切な名前は、予告なく非表示・削除することがあります。'], ['変更と終了', '内容の変更や提供の終了を行うことがあります。'], ['連絡先', contact]] },
  privacy: { title: 'プライバシーポリシー', draft: true, parts: [['マイク・録音', 'このアプリはマイクを使いません。周囲の音の録音や解析は行いません。'], ['端末に保存する情報', '段階の進み具合、自己ベスト、プレイ履歴、設定、未送信のスコア。アプリを消すか、設定の「端末の記録を消す」で削除できます。'], ['サーバーに保存する情報', 'ランキングに参加した場合だけ、ニックネーム、スコア、回答の内容と時間、受信日時を保存します。本名・電話番号・メールアドレスは集めません。'], ['使う目的', 'ランキングの表示と、不正なスコアの確認。'], ['保存期間と削除', '参加をやめるまで保存します。設定の「ランキングの登録を消す」で、名前とスコアをすぐに削除できます。'], ['広告・分析', '現在、広告と外部の分析サービスは使っていません。使うときは、この内容を更新してお知らせします。'], ['連絡先', contact]] },
  credits: { title: '音声素材のクレジット', draft: false, parts: [['会話の音声（女性・子ども・おばあさん）', 'HTS Voice "Mei"\nCopyright (c) 2009-2013 Nagoya Institute of Technology, Department of Computer Science (MMDAgent Project Team)\nCreative Commons Attribution 3.0\nhttps://creativecommons.org/licenses/by/3.0/\n声の高さ・速さ・音色を変えて使っています。'], ['会話の音声（男性・おじいさん）', 'HTS Voice "NIT ATR503 M001"\nCopyright (c) 2003-2012 Nagoya Institute of Technology, Department of Computer Science\nCopyright (c) 2003-2008 Tokyo Institute of Technology, Interdisciplinary Graduate School of Science and Engineering\nCreative Commons Attribution 3.0\nhttps://creativecommons.org/licenses/by/3.0/\n声の高さ・速さ・音色を変えて使っています。'], ['音声合成', 'Open JTalk / hts_engine API（Nagoya Institute of Technology、Modified BSD License）で作成しました。'], ['台本・効果音・環境音・人物の絵', 'このアプリのために作ったオリジナルです。効果音と環境音は、すべて計算で合成しています。']] },
};
export function LegalScreen({ page }: { page: 'terms' | 'privacy' | 'credits' }) {
  const nav = useNav(); const d = DOC[page];
  return <Screen title={d.title} onBack={nav.back}>{d.draft && <Notice>公開前の下書きです。公開までに内容を確認し、連絡先と施行日を記載します。</Notice>}{d.parts.map(([h, b]) => <View key={h} style={{ gap: 4 }}><T bold>{h}</T><T c={color.sub}>{b}</T></View>)}</Screen>;
}
