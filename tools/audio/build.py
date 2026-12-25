"""音声素材を作り、assets/audio と src/content の一覧ファイルを書き出す。使い方は docs/AUDIO_ASSETS.md を参照。
  python tools/audio/build.py [voice|sound|all]
"""
import json, os, subprocess, sys, tempfile, wave
import numpy as np, pyloudnorm, soundfile as sf
from scipy.signal import butter, sosfilt
import pyopenjtalk
import synth
SR = synth.SR
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'audio')
MEI = os.environ.get('VOICE_MEI') or os.path.join(os.path.dirname(pyopenjtalk.__file__), 'htsvoice', 'mei_normal.htsvoice')
M001 = os.environ.get('VOICE_M001') or '/usr/share/hts-voice/nitech-jp-atr503-m001/nitech_jp_atr503_m001.htsvoice'
SPK = json.load(open(os.path.join(ROOT, 'tools/audio/speakers.json')))
LINES = json.load(open(os.path.join(ROOT, 'src/content/lines.json')))
SAMPLE = 'こんにちは。これが、わたしの声です。'
CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
ENV_MS = 40

def say(text, p):
    with tempfile.TemporaryDirectory() as d:
        lab, wav = d + '/a.lab', d + '/a.wav'
        open(lab, 'w').write('\n'.join(pyopenjtalk.extract_fullcontext(text)) + '\n')
        subprocess.run(['hts_engine', '-m', MEI if p['voice'] == 'mei' else M001, '-a', str(p['alpha']), '-fm', str(p['halftone']), '-r', str(p['rate']),
                        '-jf', str(p['intonation']), '-b', '0.15', '-ow', wav, lab], check=True)
        x, sr = sf.read(wav); assert sr == SR, sr
    x = trim(x)
    if p.get('tremolo'):  # お年寄りの声：ゆっくりした声のふるえ（音程と大きさ）
        tt = np.arange(len(x)) / SR; k = p['tremolo']
        x = np.interp(np.arange(len(x)) + k * 60 * np.sin(2 * np.pi * 5.3 * tt), np.arange(len(x)), x) * (1 + .45 * k * np.sin(2 * np.pi * 5.3 * tt + 1))
    if p.get('presence'):  # 低い声がほかの音に埋もれないよう、子音の帯域を持ち上げる
        x = x + (10 ** (p['presence'] / 20) - 1) * sosfilt(butter(1, 1300, 'high', fs=SR, output='sos'), x)
    if p.get('speaker'):  # 店員・案内の声：館内スピーカーを通した音
        y = sosfilt(butter(3, [420, 3600], 'band', fs=SR, output='sos'), np.tanh(x / np.max(np.abs(x)) * 1.6))
        n = int(.045 * SR); e = y.copy(); e[n:] += .28 * y[:-n]; e[2 * n:] += .12 * y[:-2 * n]; x = e
    return x

def trim(x, pad=.03):
    a = np.convolve(np.abs(x), np.ones(480) / 480, 'same'); i = np.where(a > a.max() * .02)[0]
    s, e = max(0, i[0] - int(pad * SR)), min(len(x), i[-1] + int(.06 * SR)); x = x[s:e].copy()
    f = int(.008 * SR); x[:f] *= np.linspace(0, 1, f); x[-f:] *= np.linspace(1, 0, f); return x

def normalize(x, lufs, peak=.7):
    y = np.tile(x, max(1, int(np.ceil(SR * .9 / len(x))))) if len(x) < SR * .9 else x
    x = x * 10 ** ((lufs - pyloudnorm.Meter(SR).integrated_loudness(y)) / 20)
    m = np.max(np.abs(x))
    if m > peak: x = np.where(np.abs(x) > peak * .7, np.sign(x) * (peak * .7 + peak * .3 * np.tanh((np.abs(x) - peak * .7) / (peak * .3))), x)
    return x

def write(name, x, kbps):
    wav = tempfile.mktemp('.wav'); sf.write(wav, x, SR, subtype='PCM_16'); mp3 = os.path.join(OUT, name + '.mp3')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-map_metadata', '-1', '-fflags', '+bitexact', mp3], check=True)
    os.remove(wav)
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', mp3, '-f', 'f32le', '-ac', '1', '-'], capture_output=True, check=True).stdout
    y = np.frombuffer(raw, np.float32); n = int(44100 * ENV_MS / 1000); pk = [float(np.max(np.abs(y[i:i + n]))) for i in range(0, len(y), n)]
    active = y[np.abs(np.convolve(np.abs(y), np.ones(441) / 441, 'same')) > .01]
    return dict(durationMs=round(len(y) / 44.1), rms=round(float(np.sqrt(np.mean(active ** 2))), 4), peaks=''.join(CHARS[min(63, int(np.ceil(p * 63)))] for p in pk))

def main():
    os.makedirs(OUT, exist_ok=True); items = []
    VL = {'mei': 'HTS Voice "Mei" (MMDAgent Project Team / Nagoya Institute of Technology) CC BY 3.0', 'm001': 'HTS Voice "NIT ATR503 M001" (Nagoya Institute of Technology) CC BY 3.0'}
    CAT = {'staffF': 'staff', 'staffM': 'staff', 'child': 'childElder', 'grandma': 'childElder', 'grandpa': 'childElder'}
    def add(i, cat, x, lufs, kbps, spk=None, scenes=(), lic=None):
        m = write(i, normalize(x, lufs), kbps)
        items.append(dict(assetId=i, filePath=f'assets/audio/{i}.mp3', category=cat, speakerId=spk, sceneTags=list(scenes), durationMs=m['durationMs'], language='ja' if spk else None,
          licenseSource=lic or 'original (synthesized in this repository)', commercialUseAllowed=True, attributionRequired=bool(lic), rms=m['rms'], peaks=m['peaks']))
    for s, p in SPK.items(): add(f'sample_{s}', 'sample', say(SAMPLE, p), -20, 64, s, (), VL[p['voice']])
    for l in LINES:
        p = SPK[l['speaker']]; add(l['id'], CAT.get(l['speaker'], 'conversation'), say(l['text'], p), -20, 64, l['speaker'], [l['scene']], VL[p['voice']])
    for k, f in synth.SOUNDS.items(): add(f'snd_{k}', 'sound', trim(f(), .005), -20, 80)
    for k, f in synth.AMBIENCE.items(): add(f'amb_{k}', 'ambience', synth.loop(f()), -24, 64, None, [k])
    for k, f in synth.UI.items(): add(f'ui_{k}', 'ui', f(), -22, 80)
    keep = {i['assetId'] + '.mp3' for i in items}
    for f in os.listdir(OUT):
        if f not in keep: os.remove(os.path.join(OUT, f))
    with open(os.path.join(ROOT, 'src/content/audio-manifest.json'), 'w', encoding='utf-8') as fp:
        fp.write('{\n"envelopeMs": %d,\n"assets": [\n' % ENV_MS + ',\n'.join(json.dumps(i, ensure_ascii=False) for i in items) + '\n]\n}\n')
    with open(os.path.join(ROOT, 'src/content/audioFiles.ts'), 'w', encoding='utf-8') as fp:
        fp.write('// tools/audio/build.py が自動生成。手で編集しない。\n// 音声ファイルの実体（Metro に同梱させるため require で並べる）。ゲームロジックからは参照しない。\nexport const AUDIO_FILES: Record<string, number | string> = {\n'
          + ''.join(f"  {i['assetId']}: require('../../assets/audio/{i['assetId']}.mp3'),\n" for i in items) + '};\n')
    from collections import Counter; print(len(items), Counter(i['category'] for i in items))
main()
