/** 音源探索で使う音。group が同じ音は聞きまちがえやすいので、同じ問題に一緒に出さない。 */
export interface SoundDef { id: string; assetId: string; label: string; group: string }

const def = (id: string, label: string, group: string): SoundDef => ({ id, assetId: `snd_${id}`, label, group });

export const SOUNDS: SoundDef[] = [
  def('bell', '卓上ベル', 'chime'), def('doorbell', '玄関のチャイム', 'doorbell'), def('crossing', '踏切', 'crossing'),
  def('phone', '黒電話', 'phone'), def('whistle', '笛', 'whistle'), def('taiko', '太鼓', 'drum'),
  def('clapper', '拍子木', 'knock'), def('clock', '時計の秒針', 'tick'), def('drop', '水のしずく', 'drop'),
  def('knock', 'ドアのノック', 'knock'), def('carhorn', '車のクラクション', 'horn'), def('bikebell', '自転車のベル', 'chime'),
  def('shutter', 'カメラのシャッター', 'tick'), def('applause', '拍手', 'applause'), def('frog', 'カエル', 'frog'),
  def('suzumushi', '鈴虫', 'insect'), def('crow', 'カラス', 'crow'), def('bird', '小鳥', 'bird'),
  def('dog', '犬', 'dog'), def('cat', '猫', 'cat'), def('ambulance', '救急車のサイレン', 'siren'),
  def('windchime', '風鈴', 'chime'), def('microwave', '電子レンジ', 'beep'), def('alarm', '目ざまし時計', 'beep'),
  def('xylophone', '木琴', 'melody'), def('trumpet', 'ラッパ', 'horn'), def('piano', 'ピアノ', 'melody'),
  def('gong', '銅鑼（どら）', 'gong'), def('snare', '小太鼓', 'drum'), def('broom', 'ほうき', 'broom'), def('typing', 'キーボード', 'tick'),
];
export const SOUND_BY_ID: Record<string, SoundDef> = Object.fromEntries(SOUNDS.map((s) => [s.id, s]));
