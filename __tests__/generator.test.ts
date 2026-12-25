import { ASSET_BY_ID, CATEGORY_LABEL, LINES, LINE_BY_ID, VALUES } from '../src/content/catalog';
import { speakerLabel } from '../src/content/speakers';
import { SOUNDS, SOUND_BY_ID } from '../src/content/sounds';
import { generateRound, validateRound } from '../src/game/generator';
import { LEVEL, LEVELS, MODE_IDS, STAGE, questionsPerRound, totalRounds, type LevelNo, type ModeId } from '../src/game/levels';
import { PEAK_CEILING, peakUpperBound, targetSnrDb } from '../src/game/mix';
import type { Round, RoundParams } from '../src/game/types';

const P = (mode: ModeId, level: LevelNo, i: number, o: Partial<RoundParams> = {}): RoundParams => ({ mode, level, seed: `test-${i}`, index: i % 12, headphones: i % 2 === 0, assist: false, avoid: [], ...o });
const each = (n: number, fn: (r: Round, p: RoundParams) => void) => {
  for (const m of MODE_IDS) for (const l of LEVELS) for (let i = 0; i < n; i++) { const p = P(m, l, i); fn(generateRound(p), p); }
};
const voices = (r: Round) => r.layers.filter((l) => l.speakerId);

describe('素材データ', () => {
  test('台本の答えは、すべて分類ごとに1つだけで、音声がある', () => {
    for (const l of LINES) {
      expect(ASSET_BY_ID[l.id]).toBeDefined();
      expect(new Set(l.facts.map((f) => f.category)).size).toBe(l.facts.length);
    }
    for (const s of SOUNDS) expect(ASSET_BY_ID[s.assetId]).toBeDefined();
    for (const c of Object.keys(CATEGORY_LABEL) as (keyof typeof VALUES)[]) expect(VALUES[c].length).toBeGreaterThanOrEqual(4);
  });
  test('すべての音声に、商用利用の可否と出どころが記録されている', () => {
    for (const a of Object.values(ASSET_BY_ID)) { expect(a.commercialUseAllowed).toBe(true); expect(a.licenseSource.length).toBeGreaterThan(5); }
  });
});

describe('ランダム問題生成', () => {
  test('全モード・全段階で、正解がちょうど1つある正しい問題になる', () => {
    each(60, (r) => {
      expect(validateRound(r)).toEqual([]);
      for (const q of r.questions) expect(q.choices.filter((c) => c === q.choices[q.correctIndex])).toHaveLength(1);
    });
  });
  test('正解が、実際に流れる音声の台本と一致する', () => {
    const seen = new Set<string>();
    each(80, (r) => {
      const lines = voices(r).map((l) => LINE_BY_ID[l.assetId]);
      const order = [...voices(r)].sort((a, b) => a.startMs - b.startMs).map((l) => LINE_BY_ID[l.assetId]);
      const snd = r.layers.filter((l) => l.assetId.startsWith('snd_')).sort((a, b) => a.startMs - b.startMs);
      for (const q of r.questions) {
        seen.add(q.kind);
        const ans = q.choices[q.correctIndex];
        const [, id, cat] = q.id.split(':');
        if (q.kind === 'fact') {
          const line = lines.find((l) => l.id === id)!;
          expect(q.prompt).toBe(`${speakerLabel(line.speaker, r.sceneId)}の話に出てきた${CATEGORY_LABEL[cat as keyof typeof CATEGORY_LABEL]}は？`);
          expect(line.facts.find((f) => f.category === cat)!.value).toBe(ans);
        } else if (q.kind === 'who') {
          const value = q.prompt.match(/「(.+)」/)![1];
          const who = lines.filter((l) => l.facts.some((f) => f.value === value));
          expect(who).toHaveLength(1); expect(speakerLabel(who[0].speaker, r.sceneId)).toBe(ans);
        } else if (q.kind === 'firstSpeaker') expect(speakerLabel(order[0].speaker, r.sceneId)).toBe(ans);
        else if (q.kind === 'lastSpeaker') expect(speakerLabel(order[order.length - 1].speaker, r.sceneId)).toBe(ans);
        else {
          const label = (a: string) => SOUND_BY_ID[a.slice(4)].label;
          if (q.kind === 'soundCount') expect(`${snd.filter((l) => l.assetId === `snd_${id}`).length}回`).toBe(ans);
          if (q.kind === 'soundLast') { expect(label(snd[snd.length - 1].assetId)).toBe(ans); expect(snd[snd.length - 1].startMs - snd[snd.length - 2].startMs).toBeGreaterThanOrEqual(500); }
          if (q.kind === 'soundFirst') { expect(label(snd[0].assetId)).toBe(ans); expect(snd[1].startMs - snd[0].startMs).toBeGreaterThanOrEqual(500); }
          if (q.kind === 'soundAbsent') { const played = snd.map((l) => label(l.assetId)); expect(played).not.toContain(ans); q.choices.filter((c) => c !== ans).forEach((c) => expect(played).toContain(c)); }
          if (q.kind === 'soundSide') { const pan = snd.find((l) => l.assetId === `snd_${id}`)!.pan; expect(pan < -0.5 ? '左' : pan > 0.5 ? '右' : '中央').toBe(ans); }
        }
      }
    });
    expect([...seen].sort()).toEqual(['fact', 'firstSpeaker', 'lastSpeaker', 'soundAbsent', 'soundCount', 'soundFirst', 'soundLast', 'soundSide', 'who']);
  });
  test('同じ人・同じ答えが、1つの問題の中で重ならない', () => {
    each(60, (r) => {
      const v = voices(r);
      expect(new Set(v.map((l) => l.speakerId)).size).toBe(v.length);
      const facts = v.flatMap((l) => LINE_BY_ID[l.assetId].facts.map((f) => `${f.category}:${f.value}`));
      expect(new Set(facts).size).toBe(facts.length);
    });
  });
  test('段階どおりの人数・環境音になる', () => {
    for (const l of LEVELS) for (let i = 0; i < 40; i++) {
      const r = generateRound(P('listening', l, i));
      expect(voices(r)).toHaveLength(LEVEL[l].voices);
      expect(r.layers.some((x) => x.role === 'ambience')).toBe(LEVEL[l].ambienceDb !== null);
      expect(r.layers.filter((x) => x.role === 'target')).toHaveLength(LEVEL[l].targets);
    }
  });
  test('ターゲットの声が、決めた下限より埋もれない', () => {
    for (const l of LEVELS) for (let i = 0; i < 80; i++) {
      const r = generateRound(P('listening', l, i));
      for (const t of r.layers.filter((x) => x.role === 'target')) expect(targetSnrDb(r.layers, t)).toBeGreaterThanOrEqual(LEVEL[l].minSnrDb - 1e-6);
    }
  });
  test('重ねても音割れしない音量になる', () => {
    each(40, (r) => { expect(peakUpperBound(r.layers, r.durationMs) * r.masterGain).toBeLessThanOrEqual(PEAK_CEILING + 1e-6); expect(r.masterGain).toBeGreaterThan(0.2); });
  });
  test('スピーカーのときは、左右を問う問題を出さない', () => {
    for (const m of ['search', 'survival'] as ModeId[]) for (const l of LEVELS) for (let i = 0; i < 150; i++) {
      const r = generateRound(P(m, l, i, { headphones: false }));
      expect(r.needsHeadphones).toBe(false); expect(r.questions.every((q) => q.kind !== 'soundSide')).toBe(true);
    }
  });
  test('同じシードなら同じ問題、違うシードなら違う組み合わせになる', () => {
    expect(generateRound(P('listening', 4, 3))).toEqual(generateRound(P('listening', 4, 3)));
    const keys = new Set(Array.from({ length: 60 }, (_, i) => JSON.stringify(generateRound(P('listening', 4, 0, { seed: `s${i}` })).layers)));
    expect(keys.size).toBeGreaterThan(55);
  });
  test('最近出した問題を避ける', () => {
    for (const m of MODE_IDS) { const a = generateRound(P(m, 3, 0)); expect(generateRound(P(m, 3, 0, { avoid: [a.key] })).key).not.toBe(a.key); }
  });
  test('正解の位置がかたよらない', () => {
    const c = [0, 0, 0, 0];
    for (let i = 0; i < 800; i++) c[generateRound(P('listening', 3, i)).questions[0].correctIndex]++;
    c.forEach((n) => expect(n).toBeGreaterThan(150));
  });
  test('1ステージの長さが1〜3分の目安におさまる', () => {
    for (const m of MODE_IDS) for (const l of LEVELS) {
      let ms = 0;
      for (let i = 0; i < totalRounds(m, l); i++) { const r = generateRound(P(m, l, i, { index: i })); ms += r.durationMs + r.questions.length * 6500 + 4500; }
      expect(ms / 1000).toBeGreaterThan(40); expect(ms / 1000).toBeLessThan(240);
      if (m !== 'survival') expect(questionsPerRound(m, l) * totalRounds(m, l)).toBe(STAGE.questions);
    }
  });
});
