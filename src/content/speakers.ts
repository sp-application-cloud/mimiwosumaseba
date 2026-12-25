/** 登場人物。声（音声素材）と見た目・呼び名の対応は、どのステージでも変わらない。 */
export type SpeakerId = 'red' | 'green' | 'blue' | 'yellow' | 'staffF' | 'staffM' | 'child' | 'grandma' | 'grandpa';
export type SceneId = 'cafe' | 'station' | 'school' | 'office' | 'restaurant' | 'mall' | 'festival';

export interface Speaker {
  id: SpeakerId;
  /** 画面と問題文に出す呼び名（色だけに頼らず、服装や立場を言葉で示す） */
  label: string;
  /** 声の特徴（準備画面のヒント） */
  voiceHint: string;
  /** 似た声のグループ。やさしい段階では、同じグループの声を妨害役にしない */
  similar: SpeakerId[];
}

export const SPEAKERS: Record<SpeakerId, Speaker> = {
  red: { id: 'red', label: '赤い服の女性', voiceHint: '明るい女性の声', similar: ['staffF', 'green'] },
  green: { id: 'green', label: '緑の服の女性', voiceHint: '低めで落ち着いた女性の声', similar: ['red', 'grandma'] },
  blue: { id: 'blue', label: '青い服の男性', voiceHint: '低い男性の声', similar: ['staffM', 'grandpa', 'yellow'] },
  yellow: { id: 'yellow', label: '黄色い服の男性', voiceHint: '高めで早口の男性の声', similar: ['blue'] },
  staffF: { id: 'staffF', label: '女性の係員', voiceHint: 'スピーカーごしの高い女性の声', similar: ['red'] },
  staffM: { id: 'staffM', label: '男性の係員', voiceHint: 'スピーカーごしの低い男性の声', similar: ['blue', 'grandpa'] },
  child: { id: 'child', label: '子ども', voiceHint: 'とても高い子どもの声', similar: [] },
  grandma: { id: 'grandma', label: 'おばあさん', voiceHint: 'ゆっくり話す女性の声', similar: ['green'] },
  grandpa: { id: 'grandpa', label: 'おじいさん', voiceHint: 'ゆっくり話す男性の声', similar: ['blue', 'staffM'] },
};
export const SPEAKER_IDS = Object.keys(SPEAKERS) as SpeakerId[];

export const SCENES: Record<SceneId, { id: SceneId; label: string; staffF: string; staffM: string }> = {
  cafe: { id: 'cafe', label: 'カフェ', staffF: '女性の店員', staffM: '男性の店員' },
  station: { id: 'station', label: '駅', staffF: '女性の駅員', staffM: '男性の駅員' },
  school: { id: 'school', label: '学校', staffF: '女性の先生', staffM: '男性の先生' },
  office: { id: 'office', label: 'オフィス', staffF: '受付の女性', staffM: '男性の警備員' },
  restaurant: { id: 'restaurant', label: 'レストラン', staffF: '女性の店員', staffM: '男性の店員' },
  mall: { id: 'mall', label: 'ショッピングモール', staffF: '女性の店員', staffM: '男性の店員' },
  festival: { id: 'festival', label: 'お祭り', staffF: '女性の係員', staffM: '男性の係員' },
};
export const SCENE_IDS = Object.keys(SCENES) as SceneId[];

/** 係員は場所によって呼び名が変わる（駅なら駅員、学校なら先生）。声は同じ。 */
export function speakerLabel(id: SpeakerId, scene: SceneId): string {
  return id === 'staffF' ? SCENES[scene].staffF : id === 'staffM' ? SCENES[scene].staffM : SPEAKERS[id].label;
}
