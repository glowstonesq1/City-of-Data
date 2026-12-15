# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy>=1.26", "scipy>=1.12"]
# ///
"""Every sound in the game, synthesised from scratch. Run: uv run synth.py  ->  game/audio/*.wav"""
import pathlib
import wave

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

OUT = pathlib.Path(__file__).resolve().parents[2] / "game/audio"
OUT.mkdir(parents=True, exist_ok=True)
SR = 32000
R = np.random.default_rng(90)
T = lambda d: np.arange(int(SR * d)) / SR
TAU = 2 * np.pi


def band(x, lo, hi, order=2):
    if lo <= 0:
        return sosfilt(butter(order, hi, "low", fs=SR, output="sos"), x)
    if hi >= SR / 2:
        return sosfilt(butter(order, lo, "high", fs=SR, output="sos"), x)
    return sosfilt(butter(order, (lo, hi), "band", fs=SR, output="sos"), x)


noise = lambda d: R.standard_normal(int(SR * d))


def env(n, a=.005, d=.2, curve=4.0):
    t = np.arange(n) / SR
    return np.minimum(1, t / a) * np.exp(-curve * np.maximum(0, t - a) / d)


def loop(x, fade=.25):
    """Crossfade the tail into the head so the sample repeats without a seam."""
    k = int(SR * fade)
    w = np.linspace(0, 1, k)
    head = x[:k] * np.sqrt(w) + x[-k:] * np.sqrt(1 - w)
    return np.concatenate([head, x[k:-k]])


def save(name, x, peak=.85):
    x = np.asarray(x, float)
    x = x / (np.abs(x).max() + 1e-9) * peak
    ch = 1 if x.ndim == 1 else 2
    with wave.open(str(OUT / f"{name}.wav"), "wb") as f:
        f.setnchannels(ch)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes((x * 32767).astype("<i2").tobytes())
    print(name, round(len(x) / SR, 2), "s")


def engine(rate, resonances, rough, d=2.0, pulse=.010):
    n = int(SR * d)
    x = np.zeros(n)
    k = round(rate * d)
    for i in range(k):
        s = int(i * n / k + R.normal(0, SR * .0006 * rough))
        m = int(SR * .09)
        t = np.arange(m) / SR
        hit = sum(a * np.sin(TAU * f * t * (1 + R.normal(0, .01))) * np.exp(-t / dec) for f, a, dec in resonances) * R.uniform(1 - .25 * rough, 1)
        hit += R.standard_normal(m) * np.exp(-t / pulse) * .35 * rough
        idx = (s + np.arange(m)) % n  # wraps, so it loops exactly
        np.add.at(x, idx, hit)
    return x


save("engine_auto", engine(23, [(95, 1, .030), (210, .8, .020), (430, .5, .012), (980, .25, .006)], 1.0))
save("engine_bike", engine(27, [(80, 1, .035), (165, .9, .025), (340, .4, .014)], .7))
save("engine_car", band(engine(58, [(58, 1, .05), (116, .7, .04), (232, .3, .02)], .3), 0, 900))
save("engine_bus", band(engine(34, [(42, 1, .06), (85, .9, .05), (170, .5, .03), (520, .15, .01)], .6), 0, 1400))
t = T(2)
save("engine_bicycle", sum(np.where((t * 14 + .0) % 1 < .04, 1, 0) * R.standard_normal(len(t)) * .3 for _ in range(1)) * 1.0)


def horn(freqs, d, buzz=8, gate=None, vib=0):
    t = T(d)
    x = sum(sum(np.sin(TAU * f * h * t + vib * np.sin(TAU * 6 * t)) / h ** .85 for h in range(1, buzz)) for f in freqs)
    e = np.minimum(1, t / .008) * np.minimum(1, (d - t) / .03)
    if gate is not None:
        e = e * gate(t)
    return band(np.tanh(x * .8) * e, 220, 5200)


beep = lambda on, off: (lambda t: ((t % (on + off)) < on).astype(float))
save("horn_auto", horn([505, 610], .42, 9, beep(.13, .06)))
save("horn_bike", horn([640, 655], .30, 6))
save("horn_car", horn([415, 520], .48, 8))
tt = T(1.25)  # the musical bus horn
notes = [(392, 0, .2), (494, .2, .2), (587, .4, .2), (494, .6, .2), (587, .8, .45)]
x = np.zeros(len(tt))
for f, s, d in notes:
    h = horn([f, f * 1.5], d, 7)
    i = int(s * SR)
    x[i:i + len(h)] += h[:len(x) - i]
save("horn_bus", x)
t = T(.9)
ring = lambda f0, parts, dec: sum(a * np.sin(TAU * f0 * m * t) * np.exp(-t / (dec / m ** .6)) for m, a in parts)
b = ring(2350, [(1, 1), (2.76, .5), (5.4, .25)], .35)
save("horn_bell", b + np.roll(b, int(.16 * SR)) * (T(.9) > .16))
t = T(5.5)
save("temple_bell", sum(a * np.sin(TAU * f * t + p) * np.exp(-t / d) for f, a, d, p in ((312, 1, 2.6, 0), (314.2, .7, 2.4, 1), (628, .6, 1.7, 2), (860, .45, 1.2, 0), (1290, .35, .7, 1), (1980, .22, .4, 2), (2900, .12, .2, 0))) * np.minimum(1, t / .002))

# ---- weather
r = band(noise(6), 900, 12000) * .55 + band(noise(6), 250, 900) * .35
drops = np.zeros(len(r))
for _ in range(900):
    s = R.integers(0, len(r) - 900)
    f = R.uniform(900, 4200)
    k = np.arange(600) / SR
    drops[s:s + 600] += np.sin(TAU * f * k * (1 + k * 9)) * np.exp(-k / .004) * R.uniform(.1, 1)
save("rain", loop(r * .5 + drops * .5), .6)
t = T(6)
rumble = band(noise(6), 18, 160) * (np.exp(-t / 1.5) + .55 * np.exp(-((t - 1.3) / .6) ** 2) + .4 * np.exp(-((t - 2.7) / .8) ** 2))
crack = band(noise(6), 300, 5000) * np.exp(-t / .09) * .5
save("thunder", np.tanh(rumble * 2.4) + crack)
save("wind", loop(band(noise(8), 120, 620) * (1 + .5 * np.sin(TAU * T(8) * .25))), .4)

# ---- feet, doors, knocks
for i in range(4):
    n = int(SR * .16)
    x = band(R.standard_normal(n), 140, 900) * env(n, .002, .05) + band(R.standard_normal(n), 1800, 6500) * env(n, .004, .035) * .35 + np.sin(TAU * R.uniform(70, 95) * np.arange(n) / SR) * env(n, .001, .04)
    save(f"step_{i}", x, .6)
    w = band(R.standard_normal(int(SR * .3)), 500, 5200) * env(int(SR * .3), .012, .12)
    save(f"splash_{i}", w, .5)
n = int(SR * .35)
save("door", band(R.standard_normal(n), 90, 700) * env(n, .002, .07) + np.roll(band(R.standard_normal(n), 700, 3000) * env(n, .001, .03), int(.07 * SR)) * .5)
save("thud", np.tanh(3 * np.sin(TAU * 62 * T(.5) * (1 - T(.5) * .4)) * np.exp(-T(.5) / .10)) + band(noise(.5), 200, 2600) * np.exp(-T(.5) / .06) * .6)
t = T(.22)
save("bat_hit", (np.sin(TAU * 410 * t) + .7 * np.sin(TAU * 985 * t) + .4 * np.sin(TAU * 1720 * t)) * np.exp(-t / .022) + band(noise(.22), 900, 6000) * np.exp(-t / .006))
save("bounce", np.sin(TAU * 130 * T(.14) * (1 + .6 * np.exp(-T(.14) / .02))) * np.exp(-T(.14) / .028))
save("kick", np.sin(TAU * (90 + 120 * np.exp(-T(.2) / .015)) * T(.2)) * np.exp(-T(.2) / .045) + band(noise(.2), 400, 2400) * np.exp(-T(.2) / .010) * .4)
save("stumps", sum(np.roll((np.sin(TAU * f * T(.5)) * np.exp(-T(.5) / .03)), int(s * SR)) * (T(.5) >= s) for f, s in ((620, 0), (840, .035), (560, .08), (990, .14))))

# ---- people without words: formant babble, never a real language
def voice(d, f0, seed):
    r = np.random.default_rng(seed)
    n = int(SR * d)
    t = np.arange(n) / SR
    k = int(d * 5) + 2
    knots = np.linspace(0, d, k)
    pitch = np.interp(t, knots, f0 * r.uniform(.82, 1.25, k))
    ph = np.cumsum(pitch) / SR * TAU
    src = sum(np.sin(ph * h) / h for h in range(1, 14))
    amp = np.clip(np.interp(t, np.linspace(0, d, k * 2), r.uniform(-.5, 1, k * 2)), 0, 1)
    out = np.zeros(n)
    seg = max(1, n // k)
    for i in range(k):
        a, b = i * seg, min(n, (i + 2) * seg)
        if b - a < 800:
            break
        w = np.hanning(b - a)
        f1, f2 = r.uniform(300, 800), r.uniform(900, 2300)
        out[a:b] += (band(src[a:b], f1 * .8, f1 * 1.2) + .55 * band(src[a:b], f2 * .88, f2 * 1.12)) * w
    return out * amp


crowd = sum(np.roll(voice(9, f, i), R.integers(0, SR * 9)) * R.uniform(.3, 1) for i, f in enumerate(np.concatenate([R.uniform(105, 165, 13), R.uniform(185, 255, 13)])))
room = np.exp(-T(.5) / .12) * R.standard_normal(int(SR * .5))
wet = fftconvolve(crowd, room)[:len(crowd)]
save("crowd", loop(crowd / np.abs(crowd).max() + .7 * wet / np.abs(wet).max(), .6), .6)
for i, f in enumerate((128, 112, 205, 232)):
    save(f"voice_{i}", voice(1.5, f, 70 + i), .6)
n = 2.6
cheer = sum(voice(n, f, 200 + i) for i, f in enumerate(R.uniform(220, 420, 18)))
save("cheer", (cheer / np.abs(cheer).max() + band(noise(n), 700, 4200) * .22) * np.minimum(1, T(n) / .18) * np.exp(-np.maximum(0, T(n) - 1.1) / .6))
t = T(.75)
save("whistle", np.sin(TAU * 2850 * t + 5 * np.sin(TAU * 34 * t)) * np.minimum(1, t / .02) * np.minimum(1, (.75 - t) / .05) + band(noise(.75), 2300, 3600) * .12)

# ---- birds of Dadar
def caw(s):
    t = T(.34)
    f = 620 * (1 - .25 * t / .34) * s
    x = sum(np.sin(TAU * np.cumsum(np.full(len(t), 1) * f * h) / SR + 1.3 * np.sin(TAU * 72 * t)) / h for h in range(1, 9))
    return band(np.tanh(x) * np.sin(np.pi * t / .34) ** .6, 500, 4200)


x = np.zeros(int(SR * 1.7))
for s, p in ((0, 1), (.48, .97), (.98, 1.04)):
    c = caw(p)
    x[int(s * SR):int(s * SR) + len(c)] += c
save("crow", x, .6)
t = T(.8)
save("koel", np.concatenate([np.sin(TAU * np.cumsum(820 + 620 * (t / .8) ** 2.2) / SR * k) * np.sin(np.pi * np.minimum(1, t / .8)) ** .7 for k in (1, 1.05, 1.11)]), .45)
save("cooker", np.concatenate([band(noise(1.5), 2600, 9000) * np.minimum(1, T(1.5) / .15) * (.6 + .4 * np.sin(TAU * 21 * T(1.5))) + .5 * np.sin(TAU * 2950 * T(1.5) + 2 * np.sin(TAU * 21 * T(1.5))) * np.minimum(1, T(1.5) / .2), band(noise(.5), 2000, 7000) * np.exp(-T(.5) / .12)]), .45)

# ---- railway
d = 8
t = T(d)
clack = np.zeros(len(t))
for i in range(int(d / .62)):
    for o, a in ((0, 1), (.085, .8), (.30, .9), (.385, .7)):
        s = int((i * .62 + o) * SR)
        m = min(int(SR * .07), len(t) - s)
        if m > 10:
            clack[s:s + m] += (band(R.standard_normal(m + 64), 180, 2200)[:m]) * np.exp(-np.arange(m) / SR / .014) * a
save("train", loop(band(noise(d), 35, 240) * 1.1 + clack * 1.6 + band(noise(d), 1200, 4200) * .08, .62), .8)
save("train_horn", horn([277, 349, 415], 1.6, 7, None, .3))
x = np.zeros(int(SR * 2.4))
for f, s in ((784, 0), (659, .42), (523, .84)):
    k = T(1.4)
    c = (np.sin(TAU * f * k) + .4 * np.sin(TAU * 2 * f * k) + .15 * np.sin(TAU * 3 * f * k)) * np.exp(-k / .42) * np.minimum(1, k / .004)
    i = int(s * SR)
    x[i:i + len(c)] += c[:len(x) - i]
save("station_chime", band(x, 300, 4200), .6)

# ---- stalls and interface
save("sizzle", loop(band(noise(4), 2600, 11000) * (.6 + .4 * np.abs(band(noise(4), 0, 14)) * 14)), .4)
t = T(1.3)
pour = band(noise(1.3), 500, 3800) * .4 + sum(np.sin(TAU * (500 + 900 * t / 1.3 + 160 * np.sin(TAU * f * t)) * t) * .22 for f in (17, 23, 31))
save("chai_pour", pour * np.minimum(1, t / .05) * np.minimum(1, (1.3 - t) / .15), .5)
save("ui_tick", np.sin(TAU * 1320 * T(.05)) * np.exp(-T(.05) / .010), .35)
t = T(.22)
save("ui_open", np.sin(TAU * np.cumsum(520 + 700 * (t / .22)) / SR) * np.exp(-t / .07), .4)
x = np.zeros(int(SR * .5))
for f, s in ((988, 0), (1319, .07)):
    k = T(.4)
    i = int(s * SR)
    c = np.sin(TAU * f * k) * np.exp(-k / .11) + .3 * np.sin(TAU * f * 2.01 * k) * np.exp(-k / .05)
    x[i:i + len(c)] += c
save("coin", x, .45)
x = np.zeros(int(SR * 1.5))
for f, s in ((587, 0), (740, .11), (880, .22), (1175, .36)):
    k = T(1.0)
    i = int(s * SR)
    c = (np.sin(TAU * f * k) + .25 * np.sin(TAU * 3 * f * k)) * np.exp(-k / .28)
    x[i:i + len(c)] += c[:len(x) - i]
save("discover", x, .45)

# ---- music: original theme over tanpura and tabla, 96 bpm, 16 bars, loops
bpm, beats = 96.0, 64
L = int(SR * beats * 60 / bpm)
mix = np.zeros((L + SR * 4, 2))


def put(x, at, gain=1.0, pan=0.0):
    i = int(at * 60 / bpm * SR)
    n = min(len(x), len(mix) - i)
    mix[i:i + n, 0] += x[:n] * gain * np.sqrt((1 - pan) / 2)
    mix[i:i + n, 1] += x[:n] * gain * np.sqrt((1 + pan) / 2)


def pluck(f, d, bright=.5, seed=0):
    n, p = int(SR * d), max(2, int(SR / f))
    buf = np.random.default_rng(seed).uniform(-1, 1, p)
    buf = buf * bright + np.convolve(buf, np.ones(5) / 5, "same") * (1 - bright)
    out = np.empty(n)
    for i in range(0, n, p):
        m = min(p, n - i)
        out[i:i + m] = buf[:m]
        buf = .498 * (buf + np.roll(buf, 1))
    return out * np.minimum(1, np.arange(n) / 60)


SA = 146.83  # D
for bar in range(16):  # tanpura: pa sa sa Sa with a jawari buzz
    for k, (m, g) in enumerate(((.75, .5), (1, .6), (1, .6), (.5, .8))):
        x = pluck(SA * m, 4.5, .55, bar * 4 + k)
        put(np.tanh(x * 2.2) * .5, bar * 4 + k, .16 * g, (-.5, .5, .2, 0)[k])
tn = T(.45)
dha = np.sin(TAU * (92 + 60 * np.exp(-tn / .03)) * tn) * np.exp(-tn / .16)
na = (np.sin(TAU * 395 * tn) + .6 * np.sin(TAU * 792 * tn) + .3 * np.sin(TAU * 1190 * tn)) * np.exp(-tn / .05)
tin = (np.sin(TAU * 392 * tn) + .4 * np.sin(TAU * 590 * tn)) * np.exp(-tn / .13)
ge = np.sin(TAU * (70 + 45 * np.minimum(1, tn / .12)) * tn) * np.exp(-tn / .20)
ke = band(R.standard_normal(len(tn)), 300, 2600) * np.exp(-tn / .012)
for bar in range(2, 16):  # keherwa with small fills
    for beat, hits in ((0, (dha, na)), (.5, (ge,)), (1, (na,)), (1.5, (tin,)), (2, (na,)), (2.5, (ke,)), (3, (dha, na)), (3.5, (na,))):
        for h in hits:
            put(h, bar * 4 + beat, .26 if h is not ke else .12, .15 if h is na or h is tin else -.1)
    if bar % 4 == 3:
        for q in np.arange(2.75, 4, .25):
            put(na if int(q * 4) % 2 else ke, bar * 4 + q, .16, .2)
scale = [0, 2, 4, 7, 9, 12, 14, 16, 19]  # Bhupali: sa re ga pa dha
phrase = [(4, 1), (3, .5), (2, .5), (3, 1), (1, 1), (2, .5), (1, .5), (0, 2), (None, 1), (1, .5), (2, .5), (3, 1), (4, 1), (5, 1.5), (4, .5), (3, 1), (2, 1), (3, 2)]
answer = [(5, 1), (6, .5), (5, .5), (4, 1), (3, 1), (4, .5), (3, .5), (2, 2), (None, 1), (3, .5), (4, .5), (5, 1), (4, .5), (3, .5), (2, 1), (1, 1), (0, 3), (None, 1)]
at = 8.0
for block, line in enumerate((phrase, answer, phrase)):
    for deg, d in line:
        if deg is not None and at < beats - 1:
            f = SA * 2 * 2 ** (scale[deg] / 12)
            x = pluck(f, 1.9, .8, int(at * 7))
            put(x, at, .34, .25)
            put(pluck(f * 2, 1.2, .9, int(at * 9)), at + .012, .09, -.3)
            if d >= 1.5:
                for q in np.arange(.25, d, .25):  # santoor tremolo on long notes
                    put(pluck(f, .9, .7, int(at * 11 + q * 4)), at + q, .11, .25)
        at += d
for bar in range(4, 16):  # harmonium bed
    root = (0, 0, 7, 5)[(bar // 2) % 4]
    d = 4 * 60 / bpm
    t = T(d)
    for m in (root, root + 7, root + 12):
        f = SA * 2 ** (m / 12)
        x = sum(np.sin(TAU * f * h * t + .4 * np.sin(TAU * 5.2 * t)) / h ** 1.3 for h in range(1, 8))
        put(x * np.minimum(1, t / .35) * np.minimum(1, (d - t) / .35), bar * 4, .030, 0)
mix[:len(mix) - L] += mix[L:] if len(mix) - L <= L else 0  # tail wraps into the start
save("theme", mix[:L], .7)
