"""Synthesize the projector lull sound effects (stdlib only). Usage: python3 synth-lull-sounds.py <out-dir>, then afconvert -f m4af -d aac -b 80000 each WAV."""
import math, random, struct, sys, wave, os

SR = 44100
out = sys.argv[1]
os.makedirs(out, exist_ok=True)


def buf(seconds):
    return [0.0] * int(seconds * SR)


def add_tone(b, start, freq, amp, decay, length=None):
    """Exponentially decaying sine."""
    n0 = int(start * SR)
    length = length or decay * 6
    n = min(len(b) - n0, int(length * SR))
    w = 2 * math.pi * freq / SR
    k = math.exp(-1 / (decay * SR))
    a = amp
    ph = random.random() * 6.28
    attack = int(0.002 * SR)
    for i in range(n):
        env = a * (i / attack if i < attack else 1)
        b[n0 + i] += env * math.sin(ph + w * i)
        a *= k


def bell(b, start, f, amp, decay):
    for ratio, rel, d in ((1, 1, 1), (2.76, 0.45, 0.6), (5.40, 0.25, 0.35), (8.93, 0.12, 0.2)):
        add_tone(b, start, f * ratio, amp * rel, decay * d)


def jingle(b, start, amp):
    """One small jingle bell: inharmonic metallic partials plus a click."""
    base = random.uniform(2600, 4200)
    for ratio in (1, 1.47, 2.09, 2.56, 3.13):
        add_tone(b, start + random.uniform(0, 0.004), base * ratio, amp * random.uniform(0.3, 1) / ratio**0.5, random.uniform(0.05, 0.12))
    n0 = int(start * SR)
    for i in range(int(0.008 * SR)):
        if n0 + i < len(b):
            b[n0 + i] += amp * 0.5 * (random.random() * 2 - 1) * (1 - i / (0.008 * SR))


def fade(b, fin, fout):
    nin, nout = int(fin * SR), int(fout * SR)
    for i in range(nin):
        b[i] *= i / nin
    for i in range(nout):
        b[-1 - i] *= i / nout


def normalize(b, peak):
    m = max(abs(x) for x in b) or 1
    return [x * peak / m for x in b]


def write(name, b):
    with wave.open(os.path.join(out, name + ".wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, x)) * 32767)) for x in b))


random.seed(12)

# Camel train: soft tinkling bells swaying in time with a slow plod (~4.5 s).
camels = buf(4.8)
scale = [1568, 1760, 2093, 2349, 2637, 3136]  # G6 pentatonic-ish
t = 0.1
step = 0
while t < 4.3:
    swell = math.sin(math.pi * t / 4.4)  # approach then recede
    bell(camels, t, random.choice(scale), 0.35 * (0.4 + 0.6 * swell), 0.35)
    if random.random() < 0.45:
        bell(camels, t + 0.09, random.choice(scale), 0.18 * swell, 0.3)
    t += 0.42 + random.uniform(-0.05, 0.05)
    step += 1
fade(camels, 0.05, 0.4)
write("camel-bells", normalize(camels, 0.55))

# Shooting star: rising airy whoosh, bright shimmer cascade, warm low bloom (~2.4 s).
star = buf(2.6)
lp = 0.0
bp_prev = 0.0
for i in range(len(star)):
    t = i / SR
    # whoosh envelope peaks near 0.75 s
    env = (t / 0.75) ** 2 if t < 0.75 else math.exp(-(t - 0.75) * 3.2)
    cutoff = 300 + 5200 * min(1, t / 0.8)
    alpha = 1 - math.exp(-2 * math.pi * cutoff / SR)
    lp += alpha * ((random.random() * 2 - 1) - lp)
    hp = lp - bp_prev
    bp_prev += 0.02 * (lp - bp_prev)
    star[i] += 0.9 * env * hp
    # rising glide
    f = 500 + 1400 * min(1, t / 0.8) ** 1.5
    star[i] += 0.12 * env * math.sin(2 * math.pi * f * t)
for _ in range(38):
    s = random.uniform(0.55, 1.9)
    bell(star, s, random.choice([2093, 2637, 3136, 3520, 4186, 5274]), 0.22 * math.exp(-(s - 0.55) * 1.2), 0.25)
for f, a in ((98, 0.5), (147, 0.3), (196, 0.2)):
    add_tone(star, 0.7, f, a, 0.55)
fade(star, 0.01, 0.35)
write("shooting-star", normalize(star, 0.8))

# Santa's sleigh: jingle bells shaken in a trotting rhythm, swelling past (~6 s).
sleigh = buf(6.4)
beat = 60 / 150 / 2  # eighth notes at 150 bpm
t = 0.05
k = 0
while t < 6.0:
    swell = math.sin(math.pi * min(1, t / 6.1)) ** 0.8
    accent = 1.0 if k % 2 == 0 else 0.6
    for _ in range(random.randint(4, 7)):
        jingle(sleigh, t + random.uniform(0, 0.03), 0.25 * accent * (0.25 + 0.75 * swell))
    t += beat
    k += 1
fade(sleigh, 0.3, 0.6)
write("sleigh-bells", normalize(sleigh, 0.7))
print("ok")
