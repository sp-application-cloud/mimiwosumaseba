"""効果音・環境音をすべて計算で合成する（録音素材は使っていない）。SR=48000、モノラル。"""
import numpy as np
from scipy.signal import butter, sosfilt, lfilter

SR = 48000
rng = np.random.default_rng(20261225)

def t(d): return np.arange(int(SR * d)) / SR
def noise(d): return rng.standard_normal(int(SR * d))
def bp(x, lo, hi, n=2): return sosfilt(butter(n, [lo, hi], 'band', fs=SR, output='sos'), x)
def lp(x, f, n=2): return sosfilt(butter(n, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, n=2): return sosfilt(butter(n, f, 'high', fs=SR, output='sos'), x)
def env(x, a=0.004, r=0.02):
    n = len(x); e = np.ones(n); na, nr = int(a * SR), int(r * SR)
    e[:na] = np.linspace(0, 1, na); e[n - nr:] *= np.linspace(1, 0, nr); return x * e
def put(buf, x, at, g=1.0):
    i = int(at * SR); n = min(len(x), len(buf) - i)
    if n > 0: buf[i:i + n] += g * x[:n]
    return buf
def partials(f0, ratios, decays, amps, d):
    tt = t(d); return sum(a * np.exp(-tt / k) * np.sin(2 * np.pi * f0 * r * tt) for r, k, a in zip(ratios, decays, amps))
def phase(f): return 2 * np.pi * np.cumsum(f) / SR
def harm(f, n, tilt=1.0): p = phase(f); return sum(np.sin(k * p) / k ** tilt for k in range(1, n + 1) )
def formant(x, fs, bws, gs):
    out = np.zeros_like(x)
    for f, b, g in zip(fs, bws, gs):
        r = np.exp(-np.pi * b / SR); th = 2 * np.pi * f / SR
        out += g * lfilter([1 - r], [1, -2 * r * np.cos(th), r * r], x)
    return out
def seq(d, items):
    b = np.zeros(int(SR * d))
    for at, x, g in items: put(b, x, at, g)
    return b

# ---------- 生活音・効果音（音源探索で使う） ----------
def bell():       return env(partials(2093, [1, 2.76, 5.4], [.45, .2, .08], [1, .4, .2], 1.2), .001, .2)
def doorbell():   # ピンポーン
    f = lambda q, k: partials(q, [1, 2, 3], [k, k * .5, k * .3], [1, .25, .1], 1.0)
    return seq(1.5, [(0, env(f(659, .35)), 1), (.42, env(f(523, .5)), 1)])
def crossing():   # 踏切 カンカンカンカン
    k = lambda: env(partials(700, [1, 1.07, 2.4, 3.1], [.16, .16, .06, .04], [1, .9, .4, .2], .32), .001, .05)
    return seq(1.5, [(i * .36, k(), 1) for i in range(4)])
def phone():      # 黒電話 ジリリリ
    tt = t(1.3); am = (np.sin(2 * np.pi * 22 * tt) > -.3).astype(float); am = lp(am, 120)
    return env((np.sin(2 * np.pi * 1450 * tt) + .8 * np.sin(2 * np.pi * 1790 * tt) + .4 * np.sin(2 * np.pi * 3550 * tt)) * am, .01, .15)
def whistle():    # 笛 ピーッ
    tt = t(.9); f = 2650 + 130 * np.sign(np.sin(2 * np.pi * 34 * tt))
    return env(np.sin(phase(lp(f, 300))) * (1 + .3 * np.sin(2 * np.pi * 34 * tt)) + .08 * bp(noise(.9), 2000, 5000), .02, .08)
def taiko():      # 太鼓 ドン
    tt = t(.9); f = 78 + 60 * np.exp(-tt / .04)
    return env(np.sin(phase(f)) * np.exp(-tt / .22) + .5 * np.sin(phase(f * 1.6)) * np.exp(-tt / .1) + .5 * lp(noise(.9), 900) * np.exp(-tt / .02), .001, .1)
def clapper():    # 拍子木 チョン
    x = lambda: env(partials(1250, [1, 2.3, 3.7], [.05, .03, .02], [1, .7, .5], .3) + .6 * bp(noise(.3), 900, 5000) * np.exp(-t(.3) / .008), .0005, .05)
    return seq(1.0, [(0, x(), 1), (.4, x(), .9)])
def clock():      # 秒針 チッ、チッ
    x = lambda f: bp(noise(.06), f, f * 2.2) * np.exp(-t(.06) / .006)
    return seq(1.8, [(i * .45, x(2600 if i % 2 else 2000), 1) for i in range(4)])
def drop():       # 水滴 ポチャン
    x = lambda q: env(np.sin(phase(q + q * 1.1 * t(.16) / .16)) * np.exp(-t(.16) / .045), .002, .02)
    return seq(1.1, [(0, x(620), 1), (.13, x(900), .5), (.6, x(700), .9), (.72, x(1000), .4)])
def knock():      # ノック コンコン
    x = lambda: env(partials(230, [1, 2.1, 3.4], [.035, .025, .015], [1, .8, .5], .2) + .5 * lp(noise(.2), 1500) * np.exp(-t(.2) / .006), .0005, .03)
    return seq(1.0, [(0, x(), 1), (.2, x(), 1), (.4, x(), .95)])
def carhorn():    # クラクション プップー
    x = lambda d: env(harm(np.full(int(SR * d), 420.), 9, .7) + harm(np.full(int(SR * d), 500.), 9, .7), .012, .05)
    return lp(seq(1.1, [(0, x(.16), 1), (.26, x(.6), 1)]), 4500)
def bikebell():   # 自転車 チリンチリン
    x = lambda: env(partials(3100, [1, 1.5, 2.2], [.12, .08, .04], [1, .6, .3], .3), .0005, .05)
    return seq(1.2, [(o + i * .055, x(), .8) for o in (0, .5) for i in range(5)])
def shutter():    # カメラ カシャッ
    x = lambda k: bp(noise(.09), 1500, 9000) * np.exp(-t(.09) / k)
    return seq(.6, [(0, x(.012), 1), (.05, x(.03), .7), (.17, x(.015), .9)])
def applause():   # 拍手 パチパチ
    b = np.zeros(int(SR * 1.7))
    for _ in range(90):
        q = rng.uniform(900, 2000); put(b, bp(noise(.05), q, q * 2) * np.exp(-t(.05) / .007), rng.uniform(0, 1.6), rng.uniform(.4, 1))
    return env(b, .05, .3)
def frog():       # カエル ケロケロ
    def x():
        tt = t(.2); src = harm(np.full(len(tt), 95.), 40, .5); return env(formant(src, [650, 1750], [90, 160], [1, .9]) * (np.sin(np.pi * tt / .2) ** .5), .01, .03)
    return seq(1.5, [(i * .25 + (.1 if i > 2 else 0), x(), 1) for i in range(6)])
def suzumushi():  # 鈴虫 リーンリーン
    tt = t(.75); x = np.sin(2 * np.pi * 4100 * tt) * (.55 + .45 * np.sin(2 * np.pi * 29 * tt)) * np.sin(np.pi * tt / .75) ** .8
    return seq(1.7, [(0, x, 1), (.85, x, 1)])
def crow():       # カラス カー
    def x():
        d = .5; tt = t(d); f = 560 - 130 * tt / d + 12 * lp(noise(d), 60) * 8
        s = harm(f, 16, .4) * (1 + .5 * np.sign(np.sin(2 * np.pi * 75 * tt))) + .6 * noise(d)
        return env(formant(s, [1150, 1700, 2900], [180, 220, 400], [1, .9, .4]) * np.sin(np.pi * np.minimum(1, tt / d + .12)) ** .6, .02, .1)
    return seq(1.4, [(0, x(), 1), (.7, x(), 1)])
def bird():       # 小鳥 チュンチュン
    def x(q): tt = t(.09); return env(np.sin(phase(q + 1600 * np.sin(np.pi * tt / .09) - 5000 * tt)), .006, .02)
    return seq(1.2, [(0, x(4200), 1), (.13, x(4500), .9), (.45, x(4200), 1), (.58, x(4500), .9), (.71, x(4600), .8)])
def dog():        # 犬 ワンワン
    def x():
        d = .23; tt = t(d); f = 330 + 260 * np.exp(-((tt - .06) / .05) ** 2) - 300 * tt
        s = harm(f, 20, .5) + .7 * noise(d) * np.exp(-tt / .05)
        a = formant(s, [450, 800], [120, 150], [1, .3]); b = formant(s, [900, 1500, 2600], [140, 180, 300], [1, .7, .3])
        m = np.clip(tt / .05, 0, 1); return env((a * (1 - m) + b * m) * np.exp(-np.maximum(0, tt - .1) / .05), .008, .04)
    return seq(1.1, [(0, x(), 1), (.42, x(), 1)])
def cat():        # 猫 ニャー
    d = .95; tt = t(d); u = tt / d; f = 520 + 260 * np.sin(np.pi * np.minimum(1, u * 1.15)) ** 1.2 + 6 * np.sin(2 * np.pi * 6 * tt)
    s = harm(f, 14, .6); a = formant(s, [380, 2500, 3300], [120, 200, 300], [1, .9, .3]); b = formant(s, [1000, 1700, 3000], [150, 180, 300], [1, .8, .3])
    m = np.clip((u - .12) / .25, 0, 1) * (1 - .5 * np.clip((u - .7) / .3, 0, 1))
    return env((a * (1 - m) + b * m) * np.sin(np.pi * u) ** .5, .03, .15)
def ambulance():  # 救急車 ピーポーピーポー
    f = np.concatenate([np.full(int(SR * .5), q) for q in (960., 770., 960., 770.)]); p = phase(lp(f, 60)); 
    x = np.sin(p) + .3 * np.sin(3 * p) + .1 * np.sin(5 * p); x[:50] = 0; return env(x, .03, .08)
def windchime():  # 風鈴 チリーン
    x = lambda g: env(partials(2750, [1, 2.02, 2.93, 4.1], [.7, .4, .2, .1], [1, .5, .35, .15], 1.4), .001, .3) * g
    return seq(1.8, [(0, x(1), 1), (.16, x(.6), 1), (.62, x(.5), 1)])
def microwave():  # 電子レンジ ピーッピーッピーッ
    x = env(np.sign(np.sin(2 * np.pi * 2000 * t(.28))) * .6 + np.sin(2 * np.pi * 2000 * t(.28)), .003, .01)
    return lp(seq(1.4, [(i * .46, x, 1) for i in range(3)]), 7000)
def alarm():      # 目ざまし ピピピピ
    x = env(np.sin(2 * np.pi * 3000 * t(.05)) + .3 * np.sin(2 * np.pi * 6000 * t(.05)), .002, .005)
    return seq(1.35, [(o + i * .1, x, 1) for o in (0, .72) for i in range(4)])
def xylophone():  # 木琴 ドミソド
    n = lambda q: env(partials(q, [1, 3.9, 9.2], [.13, .05, .02], [1, .35, .15], .5), .001, .05)
    return seq(1.3, [(i * .2, n(q), 1) for i, q in enumerate((523, 659, 784, 1047))])
def trumpet():    # ラッパ パッパラー
    def n(q, d): tt = t(d); f = q * (1 + .006 * np.sin(2 * np.pi * 5.5 * tt)); b = np.clip(tt / .05, 0, 1); return env(lp(harm(f, 14, .75), 5200) * b, .02, .05)
    return seq(1.5, [(0, n(466, .15), 1), (.19, n(466, .15), 1), (.38, n(698, .95), 1)])
def piano():      # ピアノ
    n = lambda q: env(partials(q, [1, 2.001, 3.004, 4.01, 5.02], [.8, .5, .35, .25, .15], [1, .55, .35, .2, .1], 1.2), .003, .2)
    return seq(1.6, [(i * .16, n(q), .8) for i, q in enumerate((262, 330, 392, 523))])
def gong():       # 銅鑼 ジャーン
    d = 1.9; r = [1, 1.48, 1.93, 2.55, 3.14, 3.9, 4.7, 5.6, 6.8]; x = partials(128, r, [1.3, 1.1, .9, .8, .7, .6, .5, .4, .3], [1, .9, .9, .8, .7, .7, .6, .5, .4], d)
    return env(x + .8 * bp(noise(d), 900, 5500) * np.minimum(1, t(d) / .12) * np.exp(-t(d) / .6), .002, .4)
def snare():      # 小太鼓 タタタン
    x = lambda g: g * (hp(noise(.2), 1200) * np.exp(-t(.2) / .045) + .8 * np.sin(2 * np.pi * 190 * t(.2)) * np.exp(-t(.2) / .04))
    return seq(1.0, [(0, x(.7), 1), (.13, x(.7), 1), (.26, x(1), 1), (.52, x(1), 1)])
def broom():      # ほうき サッサッ
    def x(): tt = t(.3); return bp(noise(.3), 2200, 8000) * np.sin(np.pi * tt / .3) ** 1.5
    return seq(1.4, [(i * .45, x(), 1) for i in range(3)])
def typing():     # キーボード カタカタ
    x = lambda: bp(noise(.05), 1500, 4500) * np.exp(-t(.05) / .005) + .5 * partials(420, [1, 2.7], [.012, .008], [1, .6], .05)
    b = np.zeros(int(SR * 1.5)); at = 0.
    while at < 1.4: put(b, x(), at, rng.uniform(.6, 1)); at += rng.uniform(.07, .16)
    return b

SOUNDS = dict(bell=bell, doorbell=doorbell, crossing=crossing, phone=phone, whistle=whistle, taiko=taiko, clapper=clapper,
  clock=clock, drop=drop, knock=knock, carhorn=carhorn, bikebell=bikebell, shutter=shutter, applause=applause, frog=frog,
  suzumushi=suzumushi, crow=crow, bird=bird, dog=dog, cat=cat, ambulance=ambulance, windchime=windchime, microwave=microwave,
  alarm=alarm, xylophone=xylophone, trumpet=trumpet, piano=piano, gong=gong, snare=snare, broom=broom, typing=typing)

# ---------- 環境音（12秒・くり返し再生できるよう前後をつなぐ） ----------
AMB = 12.0
def loop(x, fade=1.0):
    n = int(fade * SR); w = np.sqrt(np.linspace(0, 1, n)); y = x[:-n].copy(); y[:n] = x[:n] * w + x[-n:] * np.sqrt(1 - np.linspace(0, 1, n)); return y
def babble(d, voices, lo=200, hi=2200):  # 言葉にならないざわめき
    out = np.zeros(int(SR * d))
    for _ in range(voices):
        f0 = rng.uniform(100, 240); f = f0 * (1 + .12 * np.clip(lp(noise(d), 2.5) * 60, -1, 1)); src = harm(f, 12, .8) + .3 * noise(d)
        q = rng.uniform(.85, 1.2); syl = np.clip(lp(noise(d), 4.5) * 70, 0, 1)
        out += formant(src, [520 * q, 1300 * q, 2500 * q], [140, 200, 300], [1, .5, .2]) * lp(syl, 12)
    return bp(out, lo, hi)
def n1(x): return x / (np.sqrt(np.mean(x ** 2)) + 1e-9)
def sprinkle(d, fn, n, g): 
    b = np.zeros(int(SR * d))
    for _ in range(n): put(b, fn(), rng.uniform(0, d - .3), g * rng.uniform(.4, 1))
    return b
D = AMB + 1.0
def clink(): q = rng.uniform(2400, 4200); return partials(q, [1, 1.6, 2.7], [.09, .05, .03], [1, .5, .3], .3)
def step(): return lp(noise(.09), 700) * np.exp(-t(.09) / .018)
def swell(d, f, depth): return 1 + depth * np.sin(2 * np.pi * f * t(d) + rng.uniform(0, 6))
def amb_cafe():       return n1(babble(D, 7)) + .5 * n1(lp(noise(D), 500)) + sprinkle(D, clink, 14, 1.5)
def amb_station():    return .8 * n1(babble(D, 5, 200, 1500)) + n1(lp(noise(D), 260)) * swell(D, 1 / 6.5, .6) + sprinkle(D, step, 50, 6)
def amb_school():     return n1(babble(D, 8, 350, 3000)) + .3 * n1(lp(noise(D), 400))
def amb_office():     return n1(lp(noise(D), 350)) + .35 * n1(babble(D, 2, 200, 1200)) + sprinkle(D, lambda: bp(noise(.04), 1500, 4500) * np.exp(-t(.04) / .005), 70, 2.2)
def amb_restaurant(): return n1(babble(D, 9)) + .3 * n1(bp(noise(D), 2500, 7000)) * swell(D, .2, .5) + sprinkle(D, clink, 26, 1.7)
def amb_mall():       return n1(babble(D, 8, 200, 1700)) + .7 * n1(lp(noise(D), 300)) + sprinkle(D, step, 40, 5)
def amb_festival():
    b = np.zeros(int(SR * D)); [put(b, taiko(), i * .8, .9 if i % 4 else 1.4) for i in range(int(D / .8))]
    return n1(babble(D, 10, 200, 2600)) + 1.2 * lp(b, 400)
def amb_rain():       return n1(hp(noise(D), 1200)) * .8 + .5 * n1(lp(noise(D), 600)) + sprinkle(D, lambda: bp(noise(.02), 2000, 6000) * np.exp(-t(.02) / .003), 260, 2.5)
def amb_wind():       
    g = np.clip(.5 + lp(noise(D), .35) * 90, .15, 1.4); return n1(bp(noise(D), 180, 700)) * g + .4 * n1(bp(noise(D), 600, 1500)) * g ** 2
def amb_night():      
    tt = t(D); a = sum(np.sin(2 * np.pi * q * tt) * np.clip(np.sin(2 * np.pi * r * tt + k), 0, 1) * (.6 + .4 * np.sin(2 * np.pi * 31 * tt)) for q, r, k in ((3900, .7, 0), (4600, .53, 2), (3300, .9, 4)))
    return .6 * n1(a) + .4 * n1(lp(noise(D), 400))
AMBIENCE = dict(cafe=amb_cafe, station=amb_station, school=amb_school, office=amb_office, restaurant=amb_restaurant, mall=amb_mall, festival=amb_festival, rain=amb_rain, wind=amb_wind, night=amb_night)

# ---------- アプリの操作音 ----------
def ui(notes, d, k=.12): return seq(d, [(a, env(partials(q, [1, 2], [k, k * .5], [1, .2], .4), .003, .05), 1) for a, q in notes])
UI = dict(
  tap=lambda: ui([(0, 880)], .15, .03), correct=lambda: ui([(0, 784), (.1, 1175)], .55), wrong=lambda: ui([(0, 330), (.14, 262)], .55),
  timeup=lambda: ui([(0, 392), (.16, 392), (.32, 294)], .75), count=lambda: ui([(0, 587)], .22, .06), go=lambda: ui([(0, 1175)], .4, .15),
  clear=lambda: ui([(0, 523), (.12, 659), (.24, 784), (.36, 1047)], .95, .2), unlock=lambda: ui([(0, 659), (.1, 988), (.2, 1319)], .8, .25), testtone=lambda: ui([(0, 660), (.3, 660)], .7, .15))
