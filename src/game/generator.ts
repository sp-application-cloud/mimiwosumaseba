/**
 * ランダム問題生成。画面にも音声ファイルにも依存しない純粋なロジック。
 * 同じ RoundParams なら必ず同じ問題になる（不具合の再現と、サーバーでの採点の検証に使う）。
 */
import { CATEGORY_LABEL, LINES, VALUES, type Fact, type Line } from '../content/catalog';
import { SCENE_IDS, SPEAKERS, speakerLabel, type SceneId, type SpeakerId } from '../content/speakers';
import { SOUNDS, SOUND_BY_ID, type SoundDef } from '../content/sounds';
import { ASSET_BY_ID } from '../content/catalog';
import { ASSIST, LEVEL, SURVIVAL, type LevelConfig } from './levels';
import { dbToGain, mixDurationMs, safeMasterGain, targetSnrDb } from './mix';
import { Rng } from './rng';
import type { AudioLayer, Briefing, Question, QuestionKind, Round, RoundParams } from './types';

const MAX_TRIES = 40;
/** 音声の前に置く無音（フェードインの分） */
const LEAD_MS = 350;

export function generateRound(p: RoundParams): Round {
  const base = `${p.seed}/${p.mode}/${p.level}/${p.index}/${p.attempt ?? 0}`;
  let fallback: Round | null = null;
  const errors: string[] = [];
  for (let i = 0; i < MAX_TRIES; i++) {
    const seed = `${base}/${i}`;
    let r: Round;
    try { r = build(p, seed); } catch (e) { errors.push(String(e)); continue; }
    const bad = validateRound(r);
    if (bad.length) { errors.push(bad.join('/')); continue; }
    fallback ??= r;
    if (!p.avoid.includes(r.key)) return r;
  }
  // 素材が少なくて「最近出した問題」を避けきれないときは、正しい問題であることを優先する
  if (fallback) return fallback;
  throw new Error(`問題を作れませんでした（${base}）：${errors[0]}`);
}

function build(p: RoundParams, seed: string): Round {
  const rng = new Rng(seed);
  const cfg = LEVEL[p.level];
  const answerMs = Math.round(cfg.answerMs * (p.mode === 'survival' ? SURVIVAL.answerMsScale : 1) * (p.assist ? ASSIST.answerScale : 1));
  // サバイバルは「人の声」と「音」を交互に近い形で切り替える
  const kind = p.mode === 'survival' ? ((p.index + (hashBit(p.seed) ? 1 : 0)) % 3 === 2 ? 'search' : 'listening') : p.mode;
  const part = kind === 'search' ? buildSearch(p, cfg, rng) : kind === 'memory' ? buildMemory(p, cfg, rng) : buildListening(p, cfg, rng);
  const durationMs = mixDurationMs(part.layers) + 250;
  return { ...part, seed, mode: p.mode, level: p.level, answerMs, durationMs, masterGain: safeMasterGain(part.layers, durationMs) };
}
type Part = Omit<Round, 'seed' | 'mode' | 'level' | 'answerMs' | 'durationMs' | 'masterGain'>;
const hashBit = (s: string) => new Rng(s).next() < 0.5;

// ---------------------------------------------------------------- 会話の問題

/** 話す内容（答えの候補）が互いに重ならない台詞を、人物が重複しないように n 個選ぶ */
function pickLines(rng: Rng, scene: SceneId, first: Line[], n: number, allow: (s: SpeakerId) => boolean): Line[] {
  const out = [...first];
  const used = new Set(out.flatMap((l) => l.facts.map(factKey)));
  for (const l of rng.shuffle(LINES.filter((x) => x.scene === scene))) {
    if (out.length >= n) break;
    if (out.some((o) => o.speaker === l.speaker) || !allow(l.speaker)) continue;
    if (l.facts.some((f) => used.has(factKey(f)))) continue;
    out.push(l); l.facts.forEach((f) => used.add(factKey(f)));
  }
  if (out.length < n) throw new Error(`${scene} の台詞が足りません（${out.length}/${n}）`);
  return out;
}
const factKey = (f: Fact) => `${f.category}:${f.value}`;

/** 話し始める順番と時刻を決める。overlap が大きいほど同時に話す */
function schedule(rng: Rng, lines: Line[], overlap: number, minGap: number): Map<string, number> {
  const at = new Map<string, number>();
  let t = LEAD_MS;
  lines.forEach((l, i) => {
    at.set(l.id, Math.round(t));
    // 人数が多いほど間隔をつめて、全体を長くしすぎない
    const step = ASSET_BY_ID[l.id].durationMs * (1 - overlap) * rng.range(0.85, 1.2);
    if (i < lines.length - 1) t += Math.max(minGap, step);
  });
  return at;
}
function spread(rng: Rng, n: number, headphones: boolean): number[] {
  const width = headphones ? 0.8 : 0.25;
  const xs = n === 1 ? [0] : Array.from({ length: n }, (_, i) => -width + (2 * width * i) / (n - 1));
  return rng.shuffle(xs.map((x) => Math.round(x * 100) / 100));
}
function castOf(lines: Line[], pans: number[], scene: SceneId) {
  return lines.map((l, i) => ({ speakerId: l.speaker, label: speakerLabel(l.speaker, scene), pan: pans[i] })).sort((a, b) => a.pan - b.pan);
}
function ambienceLayer(rng: Rng, scene: SceneId, db: number | null, assist: boolean): AudioLayer[] {
  if (db === null) return [];
  const id = rng.next() < 0.8 ? `amb_${scene}` : rng.pick(['amb_rain', 'amb_wind', 'amb_night']);
  // 環境音の素材は会話より 4dB 小さく作ってあるので、その分を戻して計算する
  return [{ assetId: id, role: 'ambience', startMs: 0, volume: round3(dbToGain(db + 4 + (assist ? ASSIST.distractorDb : 0))), pan: 0, loop: true }];
}
const round3 = (x: number) => Math.round(x * 1000) / 1000;

function buildListening(p: RoundParams, cfg: LevelConfig, rng: Rng): Part {
  const scene = rng.pick(SCENE_IDS);
  const sceneLines = LINES.filter((l) => l.scene === scene);
  const t1 = rng.pick(sceneLines);
  const ok = (s: SpeakerId) => cfg.allowSimilar || !SPEAKERS[t1.speaker].similar.includes(s);
  const targets = cfg.targets === 2 ? pickLines(rng, scene, [t1], 2, () => true) : [t1];
  const lines = pickLines(rng, scene, targets, cfg.voices, ok);

  // 話し始める順番。注目する2人が同時に話して聞きとれなくならないよう、最初と最後に分ける
  let order = rng.shuffle(lines);
  if (targets.length === 2) {
    const [a, b] = rng.shuffle(targets);
    order = [a, ...rng.shuffle(lines.filter((l) => !targets.includes(l))), b];
  }
  let overlap = cfg.overlap;
  let at = schedule(rng, order, overlap, 260);
  for (let k = 0; targets.length === 2 && k < 8; k++) {
    const [a, b] = [order[0], order[order.length - 1]];
    if (at.get(b.id)! - at.get(a.id)! >= ASSET_BY_ID[a.id].durationMs * 0.6) break;
    overlap -= 0.06; at = schedule(rng, order, overlap, 260);
  }
  const pans = spread(rng, lines.length, p.headphones);
  const layers: AudioLayer[] = lines.map((l, i) => ({
    assetId: l.id, role: targets.includes(l) ? 'target' : 'distractor', startMs: at.get(l.id)!, speakerId: l.speaker, pan: pans[i],
    volume: targets.includes(l) ? 1 : round3(dbToGain(cfg.distractorDb + (p.assist ? ASSIST.distractorDb : 0))),
  }));
  layers.push(...ambienceLayer(rng, scene, cfg.ambienceDb, p.assist));
  keepTargetAudible(layers, cfg.minSnrDb - (p.assist ? ASSIST.distractorDb : 0));

  const asked = cfg.listeningQuestions === 2 && p.mode !== 'survival' ? targets : [rng.pick(targets)];
  const questions = asked.map((l) => factQuestion(rng, l, rng.pick(l.facts), lines, scene));
  return {
    key: `L:${asked.map((l, i) => `${l.id}#${questions[i].id}`).join('+')}`, sceneId: scene, needsHeadphones: false, layers, questions,
    briefing: { type: 'speakers', targets: targets.map((l) => l.speaker) }, cast: castOf(lines, pans, scene), script: scriptOf(order, scene),
  };
}

/** ターゲットが埋もれる組み合わせなら、妨害音を下限を満たすまで小さくする */
function keepTargetAudible(layers: AudioLayer[], minDb: number) {
  for (let k = 0; k < 40; k++) {
    if (layers.filter((l) => l.role === 'target').every((t) => targetSnrDb(layers, t) >= minDb)) return;
    for (const l of layers) if (l.role !== 'target') l.volume = round3(l.volume * 0.9);
  }
  // 注目する2人どうしの重なりだけが原因で満たせない場合は、この組み合わせを使わない
  throw new Error('ターゲットが聞きとれる音量にできません');
}

function buildMemory(p: RoundParams, cfg: LevelConfig, rng: Rng): Part {
  const scene = rng.pick(SCENE_IDS);
  const first = rng.pick(LINES.filter((l) => l.scene === scene));
  const lines = pickLines(rng, scene, [first], cfg.voices, (s) => cfg.allowSimilar || !SPEAKERS[first.speaker].similar.includes(s));
  const order = rng.shuffle(lines);
  // 全員の話を覚えるモードなので、聞き分けより重なりを小さくする
  const at = schedule(rng, order, Math.max(0.05, cfg.overlap - 0.45) * (p.assist ? 0.5 : 1), 900);
  const pans = spread(rng, order.length, p.headphones);
  const layers: AudioLayer[] = order.map((l, i) => ({ assetId: l.id, role: 'target', startMs: at.get(l.id)!, volume: 1, pan: pans[i], speakerId: l.speaker }));
  layers.push(...ambienceLayer(rng, scene, cfg.ambienceDb, p.assist));

  const makers: (() => Question)[] = [];
  for (const l of rng.shuffle(order)) makers.push(() => factQuestion(rng, l, rng.pick(l.facts), order, scene));
  const extra: (() => Question)[] = [() => { const l = rng.pick(order); return whoQuestion(rng, l, rng.pick(l.facts), order, scene); }];
  if (order.length >= 3) {
    extra.push(() => orderQuestion(rng, 'firstSpeaker', order, scene), () => orderQuestion(rng, 'lastSpeaker', order, scene));
  }
  const questions: Question[] = [];
  for (const mk of rng.shuffle([...rng.shuffle(makers).slice(0, cfg.memoryQuestions), ...extra])) {
    if (questions.length >= cfg.memoryQuestions) break;
    const q = mk();
    // 同じ答えを2回聞かない（前の問題文から答えがわかるのも避ける）
    if (questions.some((o) => o.id === q.id || o.choices[o.correctIndex] === q.choices[q.correctIndex] || reveals(o, q) || reveals(q, o))) continue;
    questions.push(q);
  }
  if (questions.length < cfg.memoryQuestions) throw new Error('質問が足りません');
  return {
    key: `M:${order.map((l) => l.id).sort().join('+')}`, sceneId: scene, needsHeadphones: false, layers, questions,
    briefing: { type: 'everyone' }, cast: castOf(order, pans, scene), script: scriptOf(order, scene),
  };
}
const reveals = (a: Question, b: Question) => a.prompt.includes(`「${b.choices[b.correctIndex]}」`);
const scriptOf = (lines: Line[], scene: SceneId) => lines.map((l) => ({ label: speakerLabel(l.speaker, scene), text: l.text }));

function choicesFrom(rng: Rng, correct: string, wrongFirst: string[], pool: string[], n: number) {
  const wrong: string[] = [];
  for (const v of [...rng.shuffle([...new Set(wrongFirst)]), ...rng.shuffle(pool)]) {
    if (wrong.length >= n - 1) break;
    if (v !== correct && !wrong.includes(v)) wrong.push(v);
  }
  if (wrong.length < 2) throw new Error('選択肢が足りません');
  const choices = rng.shuffle([correct, ...wrong]);
  return { choices, correctIndex: choices.indexOf(correct) };
}

function factQuestion(rng: Rng, line: Line, fact: Fact, mix: Line[], scene: SceneId): Question {
  // ほかの人が言ったことを優先して誤答に混ぜる（聞き分けられたかを確かめるため）
  const heard = mix.filter((l) => l !== line).flatMap((l) => l.facts.filter((f) => f.category === fact.category).map((f) => f.value));
  const sameLine = line.facts.filter((f) => f.category === fact.category && f !== fact).map((f) => f.value);
  if (sameLine.length) throw new Error('答えが2つある台詞です');
  return {
    id: `fact:${line.id}:${fact.category}`, kind: 'fact',
    prompt: `${speakerLabel(line.speaker, scene)}の話に出てきた${CATEGORY_LABEL[fact.category]}は？`,
    ...choicesFrom(rng, fact.value, heard, VALUES[fact.category], 4),
  };
}
function speakerChoices(rng: Rng, correct: Line, mix: Line[], scene: SceneId) {
  const labels = mix.map((l) => speakerLabel(l.speaker, scene));
  const others = (['red', 'green', 'blue', 'yellow', 'child', 'grandma', 'grandpa'] as SpeakerId[]).map((s) => speakerLabel(s, scene));
  return choicesFrom(rng, speakerLabel(correct.speaker, scene), labels, others, 4);
}
function whoQuestion(rng: Rng, line: Line, fact: Fact, mix: Line[], scene: SceneId): Question {
  return { id: `who:${line.id}:${fact.category}`, kind: 'who', prompt: `「${fact.value}」と話していたのは誰？`, ...speakerChoices(rng, line, mix, scene) };
}
function orderQuestion(rng: Rng, kind: 'firstSpeaker' | 'lastSpeaker', order: Line[], scene: SceneId): Question {
  const l = kind === 'firstSpeaker' ? order[0] : order[order.length - 1];
  return { id: `${kind}:${l.id}`, kind, prompt: kind === 'firstSpeaker' ? '最初に話し始めたのは誰？' : '最後に話し始めたのは誰？', ...speakerChoices(rng, l, order, scene) };
}

// ---------------------------------------------------------------- 音の問題

const SIDES = ['左', '中央', '右'];
function pickSounds(rng: Rng, n: number, exclude: SoundDef[] = []): SoundDef[] {
  const out: SoundDef[] = [];
  const groups = new Set(exclude.map((s) => s.group));
  for (const s of rng.shuffle(SOUNDS)) {
    if (out.length >= n) break;
    if (groups.has(s.group)) continue;
    groups.add(s.group); out.push(s);
  }
  return out;
}

function buildSearch(p: RoundParams, cfg: LevelConfig, rng: Rng): Part {
  // 左右の問題は、ヘッドホンを使っているときだけ出す
  const kinds: QuestionKind[] = ['soundCount', 'soundCount', 'soundLast', 'soundFirst', 'soundAbsent'];
  if (p.headphones) kinds.push('soundSide', 'soundSide');
  const kind = rng.pick(kinds);
  const scene = rng.pick(SCENE_IDS);
  const sounds = pickSounds(rng, cfg.soundKinds);
  const target = sounds[0];
  const count = kind === 'soundCount' ? 1 + rng.int(cfg.maxCount) : 1;

  // 鳴らす順番：対象を count 回、ほかの音を1回ずつ。上の段階ではほかの音も繰り返す
  let events: SoundDef[] = [...Array<SoundDef>(count).fill(target), ...sounds.slice(1)];
  if (cfg.level >= 5 && kind === 'soundCount') events.push(...rng.shuffle(sounds.slice(1)).slice(0, 2));
  events = rng.shuffle(events);
  if (kind === 'soundLast') events = [...events.filter((s) => s !== target), target];
  if (kind === 'soundFirst') events = [target, ...events.filter((s) => s !== target)];

  const pans = new Map<string, number>();
  const sideIndex = rng.int(3);
  sounds.forEach((s) => pans.set(s.id, p.headphones ? [-0.9, 0, 0.9][rng.int(3)] : 0));
  if (kind === 'soundSide') pans.set(target.id, [-0.9, 0, 0.9][sideIndex]);

  const layers: AudioLayer[] = [];
  let t = LEAD_MS;
  events.forEach((s, i) => {
    const dur = ASSET_BY_ID[s.assetId].durationMs;
    const isTarget = s === target;
    layers.push({
      assetId: s.assetId, role: isTarget ? 'target' : 'distractor', startMs: Math.round(t), pan: pans.get(s.id)!,
      volume: isTarget ? 1 : round3(dbToGain((cfg.distractorDb + (p.assist ? ASSIST.distractorDb : 0)) / 2)),
    });
    const next = events[i + 1];
    if (!next) return;
    // 同じ音どうしは切れ目がわかるように離す。順番を問う音は、始まりをはっきりずらす
    const step = dur * (1 - cfg.overlap * 0.8) * rng.range(0.9, 1.3);
    t += next === s ? dur + 350 : Math.max(kind === 'soundCount' ? 350 : 600, step);
  });
  spaceSame(layers);
  layers.push(...ambienceLayer(rng, scene, cfg.ambienceDb, p.assist));
  keepTargetAudible(layers, Math.min(cfg.minSnrDb, 3) - (p.assist ? ASSIST.distractorDb : 0));

  const heard = sounds.map((s) => s.label);
  const absent = pickSounds(rng, 3, sounds);
  let q: Question, briefing: Briefing;
  if (kind === 'soundCount') {
    const wrong = [count - 2, count - 1, count + 1, count + 2, count + 3].filter((n) => n >= 1).slice(0, 4);
    const nums = [count, ...rng.shuffle(wrong).slice(0, 3)].sort((a, b) => a - b).map((n) => `${n}回`);
    q = { id: `count:${target.id}:${count}`, kind, prompt: `「${target.label}」の音は、何回鳴った？`, choices: nums, correctIndex: nums.indexOf(`${count}回`) };
    briefing = { type: 'sound', soundId: target.id, task: 'count' };
  } else if (kind === 'soundSide') {
    q = { id: `side:${target.id}:${sideIndex}`, kind, prompt: `「${target.label}」の音は、どちらから聞こえた？`, choices: SIDES, correctIndex: sideIndex };
    briefing = { type: 'sound', soundId: target.id, task: 'side' };
  } else if (kind === 'soundAbsent') {
    const present = rng.shuffle(sounds).slice(0, 3);
    const choices = rng.shuffle([absent[0], ...present]);
    q = { id: `absent:${absent[0].id}`, kind, prompt: '鳴らなかった音は？', choices: choices.map((s) => s.label), correctIndex: choices.indexOf(absent[0]) };
    briefing = { type: 'sounds', candidates: choices.map((s) => s.id), task: 'absent' };
  } else {
    const c = choicesFrom(rng, target.label, heard, absent.map((s) => s.label), 4);
    q = { id: `${kind}:${target.id}`, kind, prompt: kind === 'soundLast' ? '最後に鳴り始めた音は？' : '最初に鳴り始めた音は？', ...c };
    const byLabel = Object.fromEntries(SOUNDS.map((s) => [s.label, s.id]));
    briefing = { type: 'sounds', candidates: c.choices.map((l) => byLabel[l]), task: kind === 'soundLast' ? 'last' : 'first' };
  }
  return {
    key: `S:${q.id}:${sounds.map((s) => s.id).sort().join('+')}`, sceneId: scene, needsHeadphones: kind === 'soundSide', layers, questions: [q], briefing, cast: [],
    script: layers.filter((l) => l.role !== 'ambience').map((l, i) => ({ label: `${i + 1}`, text: SOUND_BY_ID[l.assetId.slice(4)].label })),
  };
}
/** 間に別の音が入っていても、同じ音の終わりと始まりが重なったら回数がわからない。重なる分だけ後ろへずらす */
function spaceSame(layers: AudioLayer[]) {
  const lastEnd = new Map<string, number>();
  let shift = 0;
  for (const l of layers) {
    l.startMs += shift;
    const end = lastEnd.get(l.assetId);
    if (end !== undefined && l.startMs < end + 300) { const d = Math.round(end + 300 - l.startMs); shift += d; l.startMs += d; }
    lastEnd.set(l.assetId, l.startMs + ASSET_BY_ID[l.assetId].durationMs);
  }
}

// ---------------------------------------------------------------- 検査

/** 出題してよい問題かを調べる。問題があれば理由を返す（空なら合格） */
export function validateRound(r: Round): string[] {
  const e: string[] = [];
  for (const q of r.questions) {
    if (new Set(q.choices).size !== q.choices.length) e.push(`選択肢が重複: ${q.id}`);
    if (q.correctIndex < 0 || q.correctIndex >= q.choices.length) e.push(`正解がない: ${q.id}`);
    if (q.choices.length < 3 || q.choices.length > 4) e.push(`選択肢の数: ${q.id}`);
  }
  if (r.layers.some((l) => !ASSET_BY_ID[l.assetId])) e.push('一覧にない音声');
  if (r.layers.some((l) => l.startMs < 0 || l.volume <= 0 || Math.abs(l.pan) > 1)) e.push('音声の設定値が範囲外');
  if (r.durationMs > 20000) e.push('再生が長すぎる');
  return e;
}
