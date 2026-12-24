"""CardRoom 배경음악 3곡을 만드는 스크립트 (외부 음원·샘플 없음). 사용: python3 tools/music.py 출력폴더"""
import sys, subprocess, numpy as np
from scipy.signal import lfilter, butter, sosfilt, fftconvolve
from scipy.io import wavfile
SR = 44100
rng = np.random.default_rng(7)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def filt(x, f, kind='low', order=2):
    return sosfilt(butter(order, np.array(f) / (SR / 2), kind, output='sos'), x, axis=0)
def T(d): return np.arange(int(d * SR)) / SR
def rel(x, r=.06):
    n = min(len(x), int(r * SR)); x[-n:] *= np.linspace(1, 0, n) ** 1.5; return x

class Song:
    def __init__(s, sec): s.dry = np.zeros((int(sec * SR), 2)); s.wet = np.zeros_like(s.dry); s.duck = np.ones(len(s.dry))
    def add(s, x, t, g=1., pan=0., send=.2):
        i = int(t * SR)
        if i < 0 or i >= len(s.dry): return
        if x.ndim == 1: a = (pan + 1) * np.pi / 4; x = np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.2
        x = x[:len(s.dry) - i] * g; s.dry[i:i + len(x)] += x; s.wet[i:i + len(x)] += x * send
    def finish(s, path, title, rev=2.2, tone=11000, wetg=1., crackle=0., fade=5):
        n = int(rev * SR); ir = rng.standard_normal((n, 2)) * np.exp(-6.5 * np.arange(n) / n)[:, None]
        ir = filt(filt(ir, 5200), 220, 'high'); ir[:int(.012 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum(0))
        w = np.stack([fftconvolve(s.wet[:, c], ir[:, c])[:len(s.dry)] for c in (0, 1)], 1)
        x = s.dry + w * wetg
        if crackle:
            c = np.zeros(len(x)); k = rng.integers(0, len(x), int(len(x) / SR * 7)); c[k] = rng.exponential(.5, len(k)) * rng.choice([-1, 1], len(k))
            c = filt(c, [900, 6500], 'band') * 2.5 + filt(rng.standard_normal(len(x)), [400, 5000], 'band') * .05
            x += (c * crackle)[:, None]
        x = filt(filt(x, 32, 'high'), tone); x /= np.abs(x).max(); x = np.tanh(x * 1.7) / np.tanh(1.7)
        a = int(.4 * SR); x[:a] *= np.linspace(0, 1, a)[:, None]; f = int(fade * SR); x[-f:] *= (np.linspace(1, 0, f) ** 1.6)[:, None]
        wavfile.write('/tmp/mus/t.wav', SR, (x * 30000).astype(np.int16))
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', '/tmp/mus/t.wav', '-af', 'loudnorm=I=-18:TP=-2:LRA=11', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '112k', '-metadata', f'title={title}', '-metadata', 'artist=CardRoom', path], check=True)

# ---------- 악기 ----------
def rhodes(m, d, v=.7):
    t = T(d + .5); f = hz(m); dec = np.exp(-t * (1.1 + m / 90))
    mod = np.sin(2 * np.pi * f * t) * (1.5 * v * np.exp(-t * 3.2) + .25) + np.sin(2 * np.pi * f * 14 * t) * .16 * v * np.exp(-t * 16)
    x = np.sin(2 * np.pi * f * t + mod) * dec + .3 * np.sin(2 * np.pi * f * 1.002 * t) * dec
    x *= np.minimum(1, t / .004); g = np.where(t > d, np.exp(-(t - d) * 9), 1); x = rel(x * g * v)
    trem = .22 * np.sin(2 * np.pi * 4.6 * t + 1); return np.stack([x * (1 + trem), x * (1 - trem)], 1)
def vibes(m, d, v=.7):
    t = T(d + 1.6); f = hz(m)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t * 1.5) + .28 * v * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 5) + .1 * v * np.sin(2 * np.pi * f * 9.8 * t) * np.exp(-t * 22)
    x *= np.minimum(1, t / .003) * (1 + .22 * np.sin(2 * np.pi * 5.2 * t)); return rel(x * np.where(t > d + .5, np.exp(-(t - d - .5) * 4), 1) * v, .2)
def piano(m, d, v=.6):
    t = T(d + .35); f = hz(m); x = 0
    for k in range(1, 11):
        fk = f * k * np.sqrt(1 + .0004 * k * k)
        if fk > 9000: break
        x = x + np.exp(-t * (1.2 + .55 * k + m / 70)) * (np.sin(2 * np.pi * fk * t) + .6 * np.sin(2 * np.pi * fk * 1.0009 * t + k)) / k ** (1.75 - .5 * v)
    n = rng.standard_normal(len(t)) * np.exp(-t * 90) * .06
    return rel((x + n) * np.minimum(1, t / .003) * np.where(t > d, np.exp(-(t - d) * 13), 1) * v * .7)
def bass(m, d, v=.8):
    t = T(d + .1); f = hz(m) * (1 - .018 * np.exp(-t * 38)); ph = 2 * np.pi * np.cumsum(f) / SR
    x = sum(np.sin(ph * k) * np.exp(-t * (1.1 + .9 * k)) * a for k, a in ((1, 1), (2, .55), (3, .3), (4, .16), (5, .09)))
    x += filt(rng.standard_normal(len(t)), [700, 2400], 'band') * np.exp(-t * 80) * .22
    return rel(np.tanh(x * 1.2) * np.minimum(1, t / .006) * np.where(t > d, np.exp(-(t - d) * 30), 1) * v)
def guitar(m, d, v=.7):
    n = int((d + 1.2) * SR); P = SR / hz(m) - .5; N = int(P); fr = P - N
    b = filt(rng.uniform(-1, 1, N + 1), 2600 + 3200 * v); b -= b.mean(); ex = np.zeros(n); ex[:len(b)] = b
    g = .9965 - max(0, m - 60) * .00008; a = np.zeros(N + 3); a[0] = 1; c = 1 - fr
    a[N] -= g * .5 * c; a[N + 1] -= g * .5; a[N + 2] -= g * .5 * fr
    x = lfilter([1], a, ex); x = filt(x, 5200) + .25 * filt(x, [180, 320], 'band'); t = np.arange(n) / SR
    return rel(x * np.where(t > d + .4, np.exp(-(t - d - .4) * 5), 1) * v * 1.5, .1)
def pad(ms, d, v=.5, cut=1100):
    t = T(d + 1.6); out = np.zeros((len(t), 2))
    for m in ms:
        for k, det in enumerate((-.09, .05, .1, -.04)):
            f = hz(m + det); ph = (f * t + rng.random()) % 1; out[:, k % 2] += (2 * ph - 1) * .25
    env = np.minimum(1, t / 1.3) * np.where(t > d, np.maximum(0, 1 - (t - d) / 1.6), 1)
    return filt(filt(out, cut), cut * 1.6) * (env * v / len(ms) ** .6)[:, None]
def kick(v=1., deep=48):
    t = T(.32); f = deep + 85 * np.exp(-t * 42); return rel(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 11) * v + filt(rng.standard_normal(len(t)), 2500) * np.exp(-t * 260) * .15 * v)
def snare(v=1.):
    t = T(.24); return rel(filt(rng.standard_normal(len(t)), [900, 6200], 'band') * np.exp(-t * 21) * .7 * v + np.sin(2 * np.pi * 186 * t) * np.exp(-t * 28) * .4 * v)
def rim(v=1.):
    t = T(.09); return rel((np.sin(2 * np.pi * 1650 * t) * .6 + np.sin(2 * np.pi * 920 * t) * .5) * np.exp(-t * 75) * v, .02)
def hat(v=1., d=.05):
    t = T(d + .03); return rel(filt(rng.standard_normal(len(t)), 7200, 'high') * np.exp(-t / d * 3) * .5 * v, .01)
def ride(v=1.):
    t = T(1.1); x = sum(np.sin(2 * np.pi * f * t + p) for f, p in zip((3127, 4211, 5333, 6170, 7411, 8820), range(6))) / 6
    return rel(x * (np.exp(-t * 3.8) * .28 + np.exp(-t * 45) * .5) * v + filt(rng.standard_normal(len(t)), 6500, 'high') * np.exp(-t * 11) * .16 * v, .2)
def brush(d, v=1.):
    t = T(d); return filt(rng.standard_normal(len(t)), [1700, 6500], 'band') * np.sin(np.pi * t / d) ** 1.6 * .16 * v
hum = lambda a: float(rng.normal(0, a))

# ---------- 1. 늦은 밤 : 로파이 재즈, 78 ----------
def late_night(path):
    bpm = 78; b = 60 / bpm; bars = 40; s = Song(bars * 4 * b + 4); sw = .1 * b
    A = [(37, [53, 56, 60, 63]), (36, [52, 58, 63, 68]), (41, [51, 55, 56, 60]), (39, [49, 55, 60, 65]), (37, [53, 56, 60, 63]), (43, [53, 58, 61, 65]), (41, [51, 55, 56, 60]), (41, [51, 55, 58, 62])]
    B = [(46, [49, 56, 60, 65]), (39, [49, 55, 60, 65]), (44, [48, 55, 58, 63]), (37, [53, 56, 60, 63]), (43, [53, 58, 61, 65]), (36, [52, 58, 61, 68]), (41, [51, 55, 56, 60]), (36, [52, 58, 63, 68])]
    M1 = [(0, 1.5, 72, 1), (0, 2.5, 75, 1), (0, 3.5, 72, 1.5), (1, 1.5, 68, .5), (1, 2, 70, 1.5), (2, .5, 67, .5), (2, 1, 68, 2), (3, 2.5, 72, .5), (3, 3, 70, 1),
          (4, 1.5, 72, 1), (4, 2.5, 75, .5), (4, 3, 77, 1.5), (5, 1, 73, 1), (5, 2.5, 70, 1), (6, 0, 68, 1.5), (6, 2, 67, .5), (6, 2.5, 65, 3)]
    M2 = [(0, 0, 77, 1), (0, 1.5, 75, .5), (0, 2, 73, 1.5), (1, 0, 72, 1), (1, 1.5, 70, 2), (2, .5, 72, .5), (2, 1, 75, 1.5), (2, 3, 79, 1), (3, 0, 77, 2.5),
          (4, 1, 73, .5), (4, 1.5, 77, 1), (4, 3, 73, 1), (5, 0, 76, 1), (5, 1.5, 73, .5), (5, 2, 70, 1), (6, 0, 72, 2), (6, 2.5, 68, .5), (6, 3, 65, 2)]
    plan = [('A', 0, 0), ('A', 1, 1), ('B', 1, 2), ('A', 1, 1), ('A', 2, 0)]
    for sec, (name, drums, mel) in enumerate(plan):
        for k, (root, ch) in enumerate(A if name == 'A' else B):
            t0 = (sec * 8 + k) * 4 * b
            for at, d, v in ((0, 1.6, .55), (1.75, .5, .33), (2.5, 1.3, .45)):
                if at == 1.75 and k % 2: continue
                for q, m in enumerate(ch): s.add(rhodes(m, d * b, v + hum(.03)), t0 + at * b + (sw if at % 1 == .75 else 0) + q * .009 + abs(hum(.005)), .2, 0, .32)
            if sec or k >= 4:
                for at, m, d in ((0, root, 1.3), (1.5, root, .4), (2.5, root + 7 if root < 42 else root - 5, 1.1), (3.75, root + (12 if k % 4 == 1 else 0), .25)):
                    if at == 3.75 and k % 2 == 0: continue
                    s.add(bass(m, d * b, .8), t0 + at * b + (sw if at % 1 == .75 else 0), .34, 0, .04)
            if drums and not (drums == 2 and k >= 6):
                for at in ((0, 2.5) if k % 2 else (0, 1.75, 2.5)): s.add(kick(.9), t0 + at * b + (sw if at % 1 == .75 else 0), .55, 0, .02)
                for at in (1, 3): s.add(snare(.75 + hum(.05)), t0 + at * b + .012, .55, .05, .28)
                for e in range(8): s.add(hat((.75 if e % 2 == 0 else .45) + hum(.06), .13 if e == 7 and k % 4 == 3 else .045), t0 + e * b / 2 + (sw if e % 2 else 0) + hum(.003), .42, .3, .1)
                if k % 4 == 3: s.add(snare(.25), t0 + 3.75 * b + sw, .3, .05, .3)
        for bar, at, m, d in ([], M1, M2)[mel]:
            t = (sec * 8 + bar) * 4 * b + at * b + (sw if at % 1 == .75 else 0) + hum(.008)
            s.add(vibes(m, d * b, .55 + hum(.05)), t, .2, -.22, .5)
    s.add(sum(rhodes(m, 4, .5) for m in (53, 56, 60, 67)), bars * 4 * b, .2, 0, .5); s.add(bass(29 + 12, 3.5, .7), bars * 4 * b, .4, 0, .05)
    s.finish(path, '늦은 밤', 2.0, 9500, .8, .018)

# ---------- 2. 벨벳 룸 : 스윙 재즈, 112 ----------
def velvet(path):
    bpm = 112; b = 60 / bpm; s8 = .64
    F = [(38, 'm', [53, 57, 60, 64]), (46, '7', [50, 56, 60, 65]), (40, 'h', [50, 55, 58, 65]), (45, '7', [49, 55, 58, 65]), (38, 'm', [53, 57, 60, 64]), (43, '7', [53, 57, 59, 64]), (36, 'm', [51, 55, 58, 62]), (41, '7', [51, 55, 57, 62]),
         (46, 'M', [50, 53, 57, 60]), (43, 'm', [53, 58, 62, 65]), (40, 'h', [50, 55, 58, 65]), (45, '7', [49, 55, 60, 65]), (38, 'm', [53, 57, 60, 64]), (46, '7', [50, 56, 60, 65]), (40, 'h', [50, 55, 58, 65]), (45, '7', [49, 55, 58, 65])]
    M = [[(0, 0, 69, 1.4), (0, 2, 65, .5), (0, 2.5, 67, .5), (0, 3, 69, 1), (1, 0, 68, 2.4), (1, 3, 65, .5), (1, 3.5, 62, .5), (2, 0, 64, 1.5), (2, 2, 67, .5), (2, 2.5, 70, 1.4), (3, .5, 69, .5), (3, 1, 67, .5), (3, 1.5, 64, 1), (3, 3, 61, 1), (4, 0, 62, 3),
          (5, 2, 71, .5), (5, 2.5, 72, .5), (5, 3, 74, 1), (6, 0, 75, 1.5), (6, 2, 74, .5), (6, 2.5, 72, 1), (7, .5, 69, 1), (7, 2, 72, .5), (7, 2.5, 75, 1.4),
          (8, 0, 74, 2.4), (8, 3, 70, 1), (9, 0, 69, .5), (9, .5, 70, 1), (9, 2, 74, 1.5), (10, 0, 70, 1), (10, 1.5, 67, .5), (10, 2, 64, 1.5), (11, 0, 65, .5), (11, .5, 64, .5), (11, 1, 61, 1), (11, 2.5, 64, 1), (12, 0, 62, 2.5), (14, 1, 62, .5), (14, 1.5, 64, .5), (14, 2, 67, 1), (15, 0, 65, 1), (15, 1.5, 61, 1)],
         [(0, .5, 74, .5), (0, 1, 77, .5), (0, 1.5, 76, .5), (0, 2, 74, .5), (0, 2.5, 72, .5), (0, 3, 69, 1), (1, .5, 70, .5), (1, 1, 74, .5), (1, 1.5, 77, 1), (1, 3, 80, 1), (2, 0, 79, 1.5), (2, 2, 76, .5), (2, 2.5, 74, .5), (2, 3, 70, 1), (3, .5, 69, .5), (3, 1, 73, .5), (3, 1.5, 76, .5), (3, 2, 77, 1.4), (4, 0, 76, .5), (4, .5, 74, 2),
          (5, .5, 71, .5), (5, 1, 74, .5), (5, 1.5, 77, .5), (5, 2, 76, 1.4), (6, 0, 74, .5), (6, .5, 75, .5), (6, 1, 79, 1.5), (6, 3, 75, 1), (7, 0, 74, 1), (7, 1.5, 72, .5), (7, 2, 69, 1.5), (8, 0, 70, .5), (8, .5, 74, .5), (8, 1, 77, .5), (8, 1.5, 81, 2), (9, .5, 79, .5), (9, 1, 77, .5), (9, 1.5, 74, 1.5), (10, 0, 76, 1), (10, 1.5, 74, .5), (10, 2, 70, 1), (11, 0, 73, 1), (11, 1.5, 76, .5), (11, 2, 72, 1.4), (12, 0, 74, 3), (14, 2, 70, .5), (14, 2.5, 67, .5), (14, 3, 64, 1), (15, 0, 61, 1), (15, 1.5, 65, .5), (15, 2, 64, 1)]]
    third = {'m': 3, 'h': 3, '7': 4, 'M': 4}; fifth = {'m': 7, 'h': 6, '7': 7, 'M': 7}
    ch = 3; s = Song((4 + ch * 16) * 4 * b + 4); off = 4 * 4 * b
    form = [(-4 + k, F[12 + k]) for k in range(4)] + [(c * 16 + k, F[k]) for c in range(ch) for k in range(16)]
    sj = lambda at: (int(at) + (s8 if at % 1 else 0)) * b
    for idx, (bar, (r, q, v)) in enumerate(form):
        t0 = off + bar * 4 * b; nxt = form[idx + 1][1][0] if idx + 1 < len(form) else 38
        walk = [r, r + third[q], r + fifth[q], nxt + (1 if (idx % 2) else -1)] if idx % 3 else [r, r + fifth[q], r + 12 if r < 41 else r + third[q], nxt + 1]
        for k, m in enumerate(walk): s.add(bass(m, .92 * b, .8 + hum(.04)), t0 + k * b + hum(.004), .4, -.05, .06)
        for at, g in ((0, .8), (1, 1), (1.5, .55), (2, .8), (3, 1), (3.5, .55)): s.add(ride(g * .8 + hum(.05)), t0 + sj(at), .12, .35, .14)
        for at in (1, 3): s.add(hat(.7, .035), t0 + at * b, .16, -.3, .05); 
        for at in (0, 2): s.add(brush(1.7 * b), t0 + at * b, .5, .1, .15)
        if idx % 4 == 3: s.add(snare(.3), t0 + sj(3.5), .3, .1, .3)
        if bar >= 0:
            for at, d in ([(0, .5), (1.5, 1.2)], [(1.5, .4), (3.5, .5)], [(.5, .6), (2.5, 1)], [(1, .4), (2.5, .4)])[(idx * 7 + bar // 16) % 4]:
                for k, m in enumerate(v): s.add(piano(m, d * b, .42 + hum(.04)), t0 + sj(at) + k * .004, .13, .28, .22)
        else:
            for k, m in enumerate(v): s.add(piano(m, 3 * b, .4), t0 + k * .05, .13, .28, .3)
    for c in range(ch):
        for bar, at, m, d in M[(0, 1, 0)[c]]:
            t = off + (c * 16 + bar) * 4 * b + sj(at) + .012 + hum(.006)
            s.add(vibes(m + (12 if c == 0 else 0) - (12 if c == 0 else 0), d * b, .62 + hum(.05)), t, .2, -.2, .38)
            if c == 2 and d >= 1: s.add(piano(m - 12, d * b, .4), t, .1, .28, .3)
    end = off + ch * 16 * 4 * b
    for k, m in enumerate((50, 53, 57, 60, 64)): s.add(piano(m, 3.5, .45), end + k * .06, .16, .2, .5)
    s.add(bass(38, 3.4, .8), end, .4, 0, .06); s.add(ride(1), end, .14, .35, .3); s.add(vibes(76, 3, .5), end + .4, .18, -.2, .6)
    s.finish(path, '벨벳 룸', 1.7, 11500, .75, .004, 3)

# ---------- 3. 마지막 카드 : 기타와 패드, 66 ----------
def last_card(path):
    bpm = 66; b = 60 / bpm
    A = [(40, [52, 59, 62, 66, 67, 71]), (36, [48, 55, 59, 62, 64, 71]), (45, [57, 60, 64, 67, 71, 72]), (47, [47, 57, 59, 64, 66, 69])]
    B = [(43, [50, 55, 59, 62, 66, 71]), (42, [50, 54, 57, 62, 66, 69]), (36, [48, 55, 59, 64, 66, 71]), (47, [47, 57, 59, 63, 66, 69])]
    pat = [(0, 0), (.5, 2), (1, 3), (1.5, 4), (2, 1), (2.5, 3), (3, 5), (3.5, 4)]; pat2 = [(0, 0), (.5, 3), (1, 5), (1.75, 4), (2, 1), (2.5, 4), (3, 3), (3.5, 2)]
    M1 = [(0, 2, 78, 1), (0, 3, 76, 1), (1, 0, 74, 3), (2, 1, 71, 1), (2, 2, 72, 1), (2, 3, 76, 1), (3, 0, 74, 1.5), (3, 2, 69, 2)]
    M2 = [(0, 1, 74, 1), (0, 2, 78, 2), (1, 0, 76, 1), (1, 1, 74, 1), (1, 2, 69, 2), (2, 0, 71, 1.5), (2, 2, 76, 1), (2, 3, 78, 1), (3, 0, 75, 3)]
    plan = [(A, 0, None), (A, 1, None), (A, 2, M1), (B, 2, M2), (A, 2, M1), (B, 2, M2), (A, 1, None), (A, 0, M1)]
    s = Song(len(plan) * 4 * 4 * b + 5)
    for sec, (C, lev, mel) in enumerate(plan):
        for k, (r, v) in enumerate(C):
            t0 = (sec * 4 + k) * 4 * b
            for at, q in (pat if (sec + k) % 2 == 0 else pat2):
                s.add(guitar(v[q], (4 - at) * b * .55, (.72 if at in (0, 2) else .52) + hum(.05)), t0 + at * b + hum(.007), .2, .16 if q % 2 else -.2, .35)
            s.add(pad([v[1], v[2], v[3], v[4]], 3.7 * b, .5, 700 + 350 * lev), t0, .2 if lev else .13, 0, .5)
            if lev:
                s.add(bass(r, 1.8 * b, .8), t0, .4, 0, .06); s.add(bass(r if k % 2 else r + 7, 1.2 * b, .6), t0 + 2.5 * b, .36, 0, .06)
                s.add(kick(.8, 42), t0, .5, 0, .08); s.add(kick(.5, 42), t0 + .42 * b, .5, 0, .08)
            if lev == 2:
                s.add(rim(.8), t0 + 2 * b, .2, .15, .7); s.add(kick(.6, 42), t0 + 2.5 * b, .5, 0, .05)
                for e in range(8): s.add(hat(.5 if e % 2 else .3, .04), t0 + e * b / 2 + hum(.004), .13, .4, .2)
                if k == 3: s.add(rim(.4), t0 + 3.5 * b, .2, -.2, .7)
        for bar, at, m, d in mel or []: s.add(rhodes(m, d * b, .5 + hum(.04)), (sec * 4 + bar) * 4 * b + at * b + hum(.008), .17, 0, .7)
    for k, m in enumerate((40, 52, 59, 66, 67, 71)): s.add(guitar(m, 4, .6), len(plan) * 16 * b + k * .07, .22, 0, .5)
    s.finish(path, '마지막 카드', 3.4, 10000, .95, .003)

if __name__ == '__main__':
    out = sys.argv[1]
    late_night(f'{out}/late-night.mp3'); velvet(f'{out}/velvet-room.mp3'); last_card(f'{out}/last-card.mp3')
