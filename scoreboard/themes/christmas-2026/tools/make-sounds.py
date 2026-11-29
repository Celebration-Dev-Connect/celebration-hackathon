# Synthesizes the Christmas theme's sounds: soft bell tones, mono 16-bit 22.05 kHz WAV.
import math, random, struct, sys, wave
out = sys.argv[1]
SR = 22050
N = {n: 440 * 2 ** ((i - 9) / 12) for i, n in enumerate("C C# D D# E F F# G G# A A# B".split())}
def f(note):  # "G5"
    name, octv = note[:-1], int(note[-1])
    return N[name] * 2 ** (octv - 4)
def bell(freq, dur, vol=0.5):
    n = int(SR * dur); s = []
    for i in range(n):
        t = i / SR; env = math.exp(-3.2 * t) * min(1, t * 200)
        v = (math.sin(2*math.pi*freq*t) + 0.45*math.sin(2*math.pi*freq*2.01*t) + 0.2*math.sin(2*math.pi*freq*3.02*t)) / 1.65
        s.append(v * env * vol)
    return s
def seq(notes, step, tail=1.0, vol=0.5):
    total = int(SR * (step * len(notes) + tail)); buf = [0.0] * total
    for k, nn in enumerate(notes):
        for chord_note in nn.split("+"):
            if chord_note == "-": continue
            b = bell(f(chord_note), tail + step, vol); o = int(SR * step * k)
            for i, v in enumerate(b):
                if o + i < total: buf[o + i] += v
    return buf
def drumroll(dur, vol=0.35):
    random.seed(7); n = int(SR * dur); out=[]
    for i in range(n):
        t=i/SR; hit = (i % int(SR/28)) < SR*0.012
        out.append((random.uniform(-1,1) * (0.25 + 0.75*hit)) * vol * (0.4 + 0.6*t/dur))
    return out
def write(name, s):
    peak = max(1e-9, max(abs(x) for x in s)); s = [x / peak * 0.8 for x in s]
    with wave.open(f"{out}/{name}.wav", "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(b"".join(struct.pack("<h", int(x * 32767)) for x in s))
# Joy to the World opening (public domain): C B A G F E D C
write("first", seq(["C6+E6", "B5", "A5", "G5", "-", "F5", "E5", "D5", "C5+E5+G5"], 0.2, 1.2))
write("second", seq(["G5", "C6", "E6+G6"], 0.16, 0.9))
write("toast", seq(["E6"], 0.1, 0.6, 0.35))
write("countdown", seq(["A5", "-", "A5", "-", "A5", "-", "E6"], 0.25, 0.5))
write("reveal", drumroll(2.6) + seq(["C5+E5+G5+C6"], 0.1, 1.2))
# Hark! The Herald opening (public domain): G C C B C E E D
write("champion", seq(["G4", "C5", "C5", "B4", "C5", "E5", "E5", "D5", "-", "G5+C5+E5"], 0.22, 1.6))
