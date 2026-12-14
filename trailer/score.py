"""Original score for the Emergent World trailer, synthesised from scratch.

Everything here is generated with numpy/scipy (additive plucks for a guzheng-like
string, a breathy bamboo-flute lead, saw pads, synthetic taiko and brass, FM bells,
wind and sea). No samples or third-party recordings are used.

    python trailer/score.py out.wav
"""
import sys
import numpy as np
from scipy import signal

SR = 48000
BPM = 96
BEAT = 60 / BPM
BAR = 4 * BEAT
TOTAL = 141.0
rng = np.random.default_rng(20261214)

N = int(TOTAL * SR)
dry = np.zeros((2, N))
wet = np.zeros((2, N))   # sent to the hall reverb
room = np.zeros((2, N))  # shorter, darker room (drums)


def bar(n, beat=0.0):
    return n * BAR + beat * BEAT


NAMES = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def hz(name):
    n = NAMES[name[0]]
    i = 1
    if name[i] == '#':
        n += 1
        i += 1
    elif name[i] == 'b':
        n -= 1
        i += 1
    octave = int(name[i:])
    midi = 12 * (octave + 1) + n
    return 440.0 * 2 ** ((midi - 69) / 12)


def place(buf, x, t, gain=1.0, pan=0.0):
    """Mix mono or stereo x into buf at time t with constant-power pan."""
    i = int(round(t * SR))
    if i >= N:
        return
    if x.ndim == 1:
        a = np.cos((pan + 1) * np.pi / 4)
        b = np.sin((pan + 1) * np.pi / 4)
        x = np.vstack([x * a, x * b])
    j = min(N, i + x.shape[1])
    s = max(0, -i)
    buf[:, i + s:j] += gain * x[:, s:j - i]


def env(n, a=0.01, r=0.1, hold=None):
    e = np.ones(n)
    na = max(1, int(a * SR))
    nr = max(1, int(r * SR))
    e[:na] = np.linspace(0, 1, na) ** 1.5
    if nr < n:
        e[-nr:] *= np.linspace(1, 0, nr) ** 2
    return e


def lp(x, f, order=2):
    b, a = signal.butter(order, min(f, SR / 2 - 100) / (SR / 2), 'low')
    return signal.lfilter(b, a, x, axis=-1)


def hp(x, f, order=2):
    b, a = signal.butter(order, f / (SR / 2), 'high')
    return signal.lfilter(b, a, x, axis=-1)


def bp(x, lo, hi, order=2):
    b, a = signal.butter(order, [lo / (SR / 2), min(hi, SR / 2 - 100) / (SR / 2)], 'band')
    return signal.lfilter(b, a, x, axis=-1)


def sweep_lp(x, f0, f1, block=512, curve=1.0):
    """Time-varying low-pass (block-wise biquad with carried state)."""
    y = np.zeros_like(x)
    zi = np.zeros(2)
    nb = (len(x) + block - 1) // block
    for k in range(nb):
        t = (k / max(1, nb - 1)) ** curve
        f = f0 * (f1 / f0) ** t
        b, a = signal.butter(2, min(f, SR / 2 - 200) / (SR / 2), 'low')
        seg = x[k * block:(k + 1) * block]
        out, zi = signal.lfilter(b, a, seg, zi=zi)
        y[k * block:(k + 1) * block] = out
    return y


# ───────────────────────── instruments ─────────────────────────

def pluck(f, dur=2.5, bright=1.0, vib=0.0, bend=0.0, decay=1.0):
    """Guzheng-like plucked string: additive partials with frequency-dependent decay,
    slight inharmonicity, a pick transient and optional left-hand vibrato / bend."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    # pitch curve: optional press-bend after the attack, and vibrato that grows in
    fc = np.ones(n)
    if bend:
        fc *= 2 ** (bend / 12 * np.clip((t - 0.18) / 0.25, 0, 1))
    if vib:
        fc *= 1 + vib * np.sin(2 * np.pi * 5.2 * t) * np.clip((t - 0.25) / 0.5, 0, 1)
    phase = 2 * np.pi * np.cumsum(fc) / SR
    K = int(min(28, (SR / 2.2) // f))
    for k in range(1, K + 1):
        inh = np.sqrt(1 + 0.00012 * k * k)
        amp = (1 / k ** 1.15) * (0.55 + 0.45 * bright) ** (k - 1) * (1.0 if k % 7 else 0.35)
        tau = (2.6 * decay) / (1 + 0.55 * (k - 1) * (0.6 + bright)) * (220 / max(f, 110)) ** 0.35
        out += amp * np.sin(k * inh * phase + rng.uniform(0, 6.28)) * np.exp(-t / tau)
    pick = rng.standard_normal(min(n, int(0.012 * SR)))
    pick = bp(pick, f * 1.5, min(9000, f * 12)) * np.linspace(1, 0, len(pick)) ** 2
    out[:len(pick)] += 0.5 * pick
    out *= env(n, 0.002, 0.08)
    return out / 2.2


def flute_line(notes, t0, gain=0.35, pan=-0.1, octave=0, breath=0.10, send=0.55):
    """Bamboo-flute (dizi-like) legato line. notes = [(name, beats), ...]; name None = rest."""
    segs = []
    t = t0
    for name, beats in notes:
        d = beats * BEAT
        if name is not None:
            segs.append((t, d, hz(name) * 2 ** octave))
        t += d
    if not segs:
        return
    start = segs[0][0]
    end = segs[-1][0] + segs[-1][1] + 0.4
    n = int((end - start) * SR)
    tt = np.arange(n) / SR
    f = np.zeros(n)
    amp = np.zeros(n)
    for i, (ts, d, fr) in enumerate(segs):
        a = int((ts - start) * SR)
        b = min(n, int((ts - start + d) * SR))
        f[a:b] = fr
        # glide from previous note
        if i > 0 and abs(segs[i - 1][0] + segs[i - 1][1] - ts) < 1e-6:
            g = min(int(0.07 * SR), b - a)
            f[a:a + g] = np.linspace(segs[i - 1][2], fr, g)
        else:
            # scoop up into an isolated note
            g = min(int(0.09 * SR), b - a)
            f[a:a + g] = fr * 2 ** (np.linspace(-0.4, 0, g) / 12)
        seg_t = np.arange(b - a) / SR
        vib = 1 + 0.0065 * np.sin(2 * np.pi * 5.4 * seg_t) * np.clip((seg_t - 0.3) / 0.6, 0, 1)
        f[a:b] *= vib
        e = np.clip(seg_t / 0.06, 0, 1) * (0.88 + 0.12 * np.exp(-seg_t / 0.4))
        rel = int(0.12 * SR)
        nxt_tied = i + 1 < len(segs) and abs(ts + d - segs[i + 1][0]) < 1e-6
        if not nxt_tied:
            tail = min(rel, b - a)
            e[-tail:] *= np.linspace(1, 0, tail)
        # long notes swell slightly
        if d > 1.2:
            e *= 0.9 + 0.1 * np.clip(seg_t / d, 0, 1)
        amp[a:b] = np.maximum(amp[a:b], e)
    amp = lp(amp, 30, 1)
    ph = 2 * np.pi * np.cumsum(f) / SR
    tone = np.sin(ph) + 0.42 * np.sin(2 * ph + 0.3) + 0.16 * np.sin(3 * ph + 1.1) + 0.06 * np.sin(4 * ph)
    noise = rng.standard_normal(n)
    br = bp(noise, 1200, 7000) * 0.5 + bp(noise, 300, 1200) * 0.3
    x = (tone * 0.85 + breath * br * (0.4 + 0.6 * amp)) * amp
    x = lp(x, 6500)
    place(dry, x, start, gain * 0.55, pan)
    place(wet, x, start, gain * send, pan)


def saw(f, n, detune=0.0, phase=None):
    t = np.arange(n) / SR
    ph = phase if phase is not None else rng.uniform()
    return 2 * ((f * (1 + detune) * t + ph) % 1.0) - 1


def pad(chord, t, dur, gain=0.12, cutoff=2200, attack=0.8, release=1.2, voices=5, send=0.9, width=0.8):
    n = int((dur + release) * SR)
    L = np.zeros(n)
    R = np.zeros(n)
    for name in chord:
        f = hz(name)
        for v in range(voices):
            d = (v - (voices - 1) / 2) * 0.0035
            s = saw(f, n, d)
            p = (v / max(1, voices - 1) - 0.5) * 2 * width
            L += s * np.cos((p + 1) * np.pi / 4)
            R += s * np.sin((p + 1) * np.pi / 4)
    e = np.ones(n)
    na = int(attack * SR)
    e[:na] = np.linspace(0, 1, na) ** 2
    nr = int(release * SR)
    e[-nr:] *= np.linspace(1, 0, nr) ** 2
    x = np.vstack([lp(L, cutoff, 2), lp(R, cutoff, 2)]) * e / (len(chord) * voices) ** 0.5
    place(dry, x, t, gain * 0.5)
    place(wet, x, t, gain * send)


def choir(chord, t, dur, gain=0.1, attack=1.2, release=2.0):
    """Synthetic 'ah' choir: detuned saws through vowel formants with slow vibrato."""
    n = int((dur + release) * SR)
    tt = np.arange(n) / SR
    L = np.zeros(n)
    R = np.zeros(n)
    for name in chord:
        f0 = hz(name)
        for v in range(4):
            vib = 1 + 0.005 * np.sin(2 * np.pi * (4.6 + 0.4 * v) * tt + v)
            ph = np.cumsum(f0 * (1 + (v - 1.5) * 0.004) * vib) / SR
            s = 2 * ((ph + rng.uniform()) % 1) - 1
            if v % 2:
                R += s
            else:
                L += s
    out = []
    for ch in (L, R):
        y = bp(ch, 600, 860) * 1.0 + bp(ch, 1050, 1350) * 0.55 + bp(ch, 2450, 2750) * 0.22
        out.append(y)
    e = np.ones(n)
    e[:int(attack * SR)] = np.linspace(0, 1, int(attack * SR)) ** 2
    e[-int(release * SR):] *= np.linspace(1, 0, int(release * SR)) ** 2
    x = np.vstack(out) * e / (len(chord) * 2) ** 0.5
    place(dry, x, t, gain * 0.35)
    place(wet, x, t, gain)


def bass(name, t, dur, gain=0.3):
    f = hz(name)
    n = int((dur + 0.3) * SR)
    tt = np.arange(n) / SR
    x = np.sin(2 * np.pi * f * tt) + 0.3 * lp(saw(f, n), 400)
    x *= env(n, 0.02, 0.3)
    place(dry, x, t, gain)


def taiko(t, gain=1.0, pitch=1.0, pan=0.0, big=False):
    d = 1.6 if big else 0.9
    n = int(d * SR)
    tt = np.arange(n) / SR
    f = (48 + 70 * np.exp(-tt / 0.045)) * pitch
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / (0.42 if big else 0.26))
    skin = lp(rng.standard_normal(n), 900) * np.exp(-tt / 0.03) * 0.8
    x = np.tanh((body + skin) * 1.6)
    place(dry, x, t, gain * 0.55, pan)
    place(room, x, t, gain * 0.5, pan)


def tom(t, gain=0.5, f0=130, pan=0.0):
    n = int(0.5 * SR)
    tt = np.arange(n) / SR
    f = f0 * (0.75 + 0.6 * np.exp(-tt / 0.04))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / 0.16)
    x += bp(rng.standard_normal(n), 800, 4000) * np.exp(-tt / 0.012) * 0.4
    place(dry, x, t, gain * 0.6, pan)
    place(room, x, t, gain * 0.4, pan)


def hat(t, gain=0.12, pan=0.3, dec=0.035, metal=False):
    n = int(0.25 * SR)
    tt = np.arange(n) / SR
    if metal:
        x = sum(np.sin(2 * np.pi * f * tt) for f in (3127, 4719, 6211, 8423)) / 3
        x = x * np.exp(-tt / dec)
    else:
        x = hp(rng.standard_normal(n), 7000) * np.exp(-tt / dec)
    place(dry, x, t, gain, pan)
    place(room, x, t, gain * 0.3, pan)


def clank(t, gain=0.15, pan=0.0):
    """Industrial anvil tick (inharmonic, metallic)."""
    n = int(0.6 * SR)
    tt = np.arange(n) / SR
    x = sum(a * np.sin(2 * np.pi * f * tt) * np.exp(-tt / d) for f, a, d in
            ((523, 1, 0.25), (1412, 0.6, 0.12), (2617, 0.4, 0.06), (3998, 0.3, 0.04)))
    x += hp(rng.standard_normal(n), 3000) * np.exp(-tt / 0.006)
    place(dry, x, t, gain * 0.6, pan)
    place(room, x, t, gain * 0.5, pan)


def bell(name, t, gain=0.12, pan=0.0, dur=4.0):
    f = hz(name)
    n = int(dur * SR)
    tt = np.arange(n) / SR
    parts = ((1, 1, 3.0), (2.01, 0.5, 1.8), (2.76, 0.35, 1.2), (5.40, 0.22, 0.6), (8.93, 0.12, 0.3))
    x = sum(a * np.sin(2 * np.pi * f * r * tt) * np.exp(-tt / d) for r, a, d in parts)
    x *= env(n, 0.002, 0.5)
    place(dry, x, t, gain * 0.5, pan)
    place(wet, x, t, gain * 0.8, pan)


def brass(chord, t, dur=2.4, gain=0.3, hit=True):
    """Low cinematic brass: stacked saws, filter opens on the attack, gently driven."""
    n = int((dur + 0.8) * SR)
    s = np.zeros(n)
    for name in chord:
        f = hz(name)
        for d in (-0.004, 0, 0.0045):
            s += saw(f, n, d)
    s /= len(chord) * 3
    e = np.ones(n)
    a = int(0.06 * SR)
    e[:a] = np.linspace(0, 1, a)
    e[-int(0.8 * SR):] *= np.linspace(1, 0, int(0.8 * SR)) ** 2
    if hit:
        e *= 0.55 + 0.45 * np.exp(-np.arange(n) / SR / 0.5)
    y = sweep_lp(s, 2400 if hit else 600, 380, curve=0.35)
    y = np.tanh(2.2 * y * e)
    place(dry, y, t, gain * 0.7)
    place(wet, y, t, gain * 0.6)


def boom(t, gain=1.0, d=3.5):
    n = int(d * SR)
    tt = np.arange(n) / SR
    f = 30 + 40 * np.exp(-tt / 0.12)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / 1.1)
    x += lp(rng.standard_normal(n), 220) * np.exp(-tt / 0.25) * 0.6
    x = np.tanh(1.4 * x)
    place(dry, x, t, gain * 0.9)
    place(wet, x, t, gain * 0.35)


def riser(t_end, d=4.0, gain=0.25, tonal=True):
    n = int(d * SR)
    tt = np.arange(n) / SR
    u = tt / d
    noise = rng.standard_normal(n)
    y = sweep_lp(noise, 300, 9000, curve=1.6) * (u ** 2.2)
    if tonal:
        f = 110 * 2 ** (u * 3)
        y += 0.25 * np.sin(2 * np.pi * np.cumsum(f) / SR) * u ** 2
    st = np.vstack([y, np.roll(y, 230)])
    place(dry, st, t_end - d, gain * 0.5)
    place(wet, st, t_end - d, gain * 0.7)


def reverse_swell(chord, t_end, d=2.0, gain=0.2):
    n = int(d * SR)
    x = np.zeros(n)
    for name in chord:
        x += pluck(hz(name), d, bright=1.2)[:n]
    x = x[::-1] * np.linspace(0, 1, n) ** 2
    place(wet, x, t_end - d, gain)
    place(dry, x, t_end - d, gain * 0.3)


def gliss(t, notes, d=0.45, gain=0.25, pan=0.2):
    for i, name in enumerate(notes):
        place(dry, pluck(hz(name), 2.2, bright=1.1), t + i * d / len(notes), gain * 0.6, pan - 0.4 + 0.8 * i / len(notes))
        place(wet, pluck(hz(name), 2.2, bright=1.1), t + i * d / len(notes), gain * 0.5, pan)


def heartbeat(t, gain=0.5):
    for dt, g in ((0, 1.0), (0.22, 0.7)):
        n = int(0.4 * SR)
        tt = np.arange(n) / SR
        x = np.sin(2 * np.pi * (52 + 25 * np.exp(-tt / 0.03)) * tt) * np.exp(-tt / 0.09)
        place(dry, x, t + dt, gain * g)


def ambience(t0, t1, wind=0.08, sea=0.06):
    n = int((t1 - t0) * SR)
    tt = np.arange(n) / SR
    w = rng.standard_normal((2, n))
    w = np.vstack([bp(w[0], 250, 1400), bp(w[1], 280, 1500)])
    lfo = 0.6 + 0.4 * np.sin(2 * np.pi * 0.11 * tt + np.array([[0], [1.3]])) * np.sin(2 * np.pi * 0.047 * tt)
    s = lp(rng.standard_normal((2, n)), 700)
    waves = (0.5 + 0.5 * np.sin(2 * np.pi * tt / 6.3) ** 3).clip(0, 1) ** 2
    e = np.ones(n)
    e[:int(1.5 * SR)] = np.linspace(0, 1, int(1.5 * SR))
    e[-int(2.5 * SR):] = np.linspace(1, 0, int(2.5 * SR))
    place(dry, (w * lfo * wind + s * waves * sea) * e, t0)


# ───────────────────────── arrangement ─────────────────────────
CH = {
    'Dm': ['D3', 'A3', 'D4', 'F4', 'A4'],
    'Bb': ['Bb2', 'F3', 'Bb3', 'D4', 'F4'],
    'F': ['F2', 'C3', 'F3', 'A3', 'C4'],
    'C': ['C3', 'G3', 'C4', 'E4', 'G4'],
    'Gm': ['G2', 'D3', 'G3', 'Bb3', 'D4'],
    'A': ['A2', 'E3', 'A3', 'C#4', 'E4'],
    'Dsus': ['D3', 'A3', 'D4', 'E4', 'A4'],
}
ROOT = {'Dm': 'D2', 'Bb': 'Bb1', 'F': 'F2', 'C': 'C2', 'Gm': 'G1', 'A': 'A1', 'Dsus': 'D2'}
ARP = {
    'Dm': ['D3', 'A3', 'D4', 'F4', 'A4', 'F4', 'D4', 'A3'],
    'Bb': ['Bb2', 'F3', 'Bb3', 'D4', 'F4', 'D4', 'Bb3', 'F3'],
    'F': ['F2', 'C3', 'F3', 'A3', 'C4', 'A3', 'F3', 'C3'],
    'C': ['C3', 'G3', 'C4', 'E4', 'G4', 'E4', 'C4', 'G3'],
    'Gm': ['G2', 'D3', 'G3', 'Bb3', 'D4', 'Bb3', 'G3', 'D3'],
    'A': ['A2', 'E3', 'A3', 'C#4', 'E4', 'C#4', 'A3', 'E3'],
    'Dsus': ['D3', 'A3', 'D4', 'E4', 'A4', 'E4', 'D4', 'A3'],
}
OST = {k: [v[0], v[0], v[1], v[0], v[2], v[0], v[1], v[2]] for k, v in ARP.items()}

prog = {}
def chords(b0, names):
    for i, c in enumerate(names):
        prog[b0 + i] = c

chords(6, ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'C', 'Dm', 'Dsus'])     # life + eras, bars 6-14
chords(15, ['Dm', 'Bb', 'F', 'C', 'Gm', 'A'])                        # expansion 15-20
chords(21, ['F', 'C', 'Dm', 'Bb'])                                    # trade 21-24
chords(25, ['Dm', 'Dm', 'Bb', 'C', 'Dm', 'A'])                        # war 25-30
chords(31, ['Dm', 'Gm', 'Dm', 'Bb', 'A'])                             # famine 31-35
chords(36, ['Dm', 'Bb', 'C', 'A'])                                    # industry 36-39
chords(40, ['Bb', 'F', 'C', 'Dm', 'Bb', 'C'])                         # stars 40-45
chords(46, ['Dm', 'C'])                                               # montage 46-47
chords(48, ['Bb', 'F', 'C', 'Dm', 'Dm', 'Dm', 'Dm'])                  # finale + logo 48-54


def build():
    # ── intro 0-15 s: wind, sea, two plucks, riser into the street
    ambience(0, 17, wind=0.09, sea=0.07)
    pad(['D2', 'A2', 'D3'], 0.6, 14.2, gain=0.05, cutoff=500, attack=4, release=1.5)
    place(dry, pluck(hz('D4'), 5, bright=0.6, vib=0.004), 0.8, 0.35, -0.2)
    place(wet, pluck(hz('D4'), 5, bright=0.6, vib=0.004), 0.8, 0.45)
    place(dry, pluck(hz('A4'), 5, bright=0.6, vib=0.005, bend=0), 5.0, 0.3, 0.2)
    place(wet, pluck(hz('A4'), 5, bright=0.6), 5.0, 0.4)
    place(dry, pluck(hz('G4'), 4, bright=0.5), 7.5, 0.2, 0.1)
    place(wet, pluck(hz('C5'), 4, bright=0.5), 8.75, 0.25)
    bell('D5', 5.0, gain=0.06)
    riser(15.0, d=5.0, gain=0.22)
    reverse_swell(['D3', 'A3', 'D4', 'F4'], 15.0, d=2.2, gain=0.25)

    # ── life + eras (bars 6-14): flute theme over guzheng arpeggios
    boom(15.0, 0.55)
    gliss(14.62, ['D4', 'F4', 'G4', 'A4', 'C5', 'D5', 'F5', 'G5', 'A5'], d=0.38, gain=0.22)
    for b in range(6, 15):
        c = prog[b]
        pad(CH[c], bar(b), BAR, gain=0.075, cutoff=1500 + 120 * (b - 6), attack=0.6, release=0.9)
        for k, name in enumerate(ARP[c]):
            if b == 14 and k > 3:
                break
            place(dry, pluck(hz(name), 2.0, bright=0.7), bar(b, k * 0.5), 0.13, -0.5 + k / 8)
            place(wet, pluck(hz(name), 2.0, bright=0.7), bar(b, k * 0.5), 0.07)
        if b >= 10:
            bass(ROOT[c], bar(b), BAR * 0.95, gain=0.12)
    flute_line([('A4', 1.5), ('G4', .5), ('A4', 1), ('C5', 1),
                ('D5', 2), ('C5', 1), ('A4', 1),
                ('G4', 1.5), ('A4', .5), ('F4', 1), ('G4', 1),
                ('G4', 1), ('E4', 1), ('D4', 2),
                ('A4', 1.5), ('G4', .5), ('A4', 1), ('D5', 1),
                ('F5', 2), ('E5', 1), ('D5', 1),
                ('C5', 1.5), ('D5', .5), ('E5', 1), ('G4', 1),
                ('A4', 4)], bar(6), gain=0.30)
    # era dissolves (≈30.0, 31.9, 33.8, 35.6): bells
    for tb, nm in ((30.0, 'A5'), (31.875, 'D6'), (33.75, 'F5'), (35.625, 'A5')):
        bell(nm, tb, gain=0.07, pan=0.3)

    # ── expansion (bars 15-20): ostinato + light drums
    boom(bar(15), 0.4)
    for b in range(15, 21):
        c = prog[b]
        pad(CH[c], bar(b), BAR, gain=0.08, cutoff=2400, attack=0.3, release=0.8)
        bass(ROOT[c], bar(b), BAR * 0.95, gain=0.16)
        for k in range(8):
            name = OST[c][k]
            place(dry, pluck(hz(name), 1.2, bright=0.9, decay=0.6), bar(b, k * 0.5), 0.12, 0.35 if k % 2 else -0.35)
        for k in range(4):
            tom(bar(b, k), gain=0.22 if k % 2 == 0 else 0.12, f0=110)
            hat(bar(b, k + 0.5), gain=0.05)
        if b % 2 == 0:
            taiko(bar(b), gain=0.4)
    flute_line([('D5', 2), ('A4', 2), ('C5', 2), ('A4', 2),
                ('C5', 2), ('A4', 2), ('G4', 2), ('E4', 2),
                ('D5', 2), ('Bb4', 2), ('C#5', 4)], bar(15), gain=0.24, octave=0)

    # ── trade (bars 21-24): brighter, bells and woodblock groove
    for b in range(21, 25):
        c = prog[b]
        pad(CH[c], bar(b), BAR, gain=0.085, cutoff=3200, attack=0.2, release=0.7)
        bass(ROOT[c], bar(b), BAR * 0.95, gain=0.16)
        for k in range(8):
            name = ARP[c][k]
            place(dry, pluck(hz(name) * 2, 1.4, bright=1.0, decay=0.7), bar(b, k * 0.5), 0.09, -0.4 + k / 10)
        for k in range(4):
            taiko(bar(b, k), gain=0.32 if k == 0 else 0.16, pitch=1.3)
            hat(bar(b, k + 0.5), gain=0.07)
            hat(bar(b, k + 0.75), gain=0.035)
        bell(ARP[c][4].replace('3', '5').replace('4', '5'), bar(b), gain=0.06, pan=-0.3)
        bell(ARP[c][3].replace('3', '5').replace('4', '6'), bar(b, 2), gain=0.05, pan=0.3)
    flute_line([('C5', 1), ('A4', 1), ('C5', 1), ('F5', 1), ('E5', 2), ('G4', 2),
                ('A4', 1.5), ('C5', .5), ('D5', 2), ('F5', 1), ('D5', 1), ('D5', 2)], bar(21), gain=0.22)

    # ── war (bars 25-30): taiko, brass, driving low strings
    riser(bar(25), d=2.5, gain=0.2)
    boom(bar(25), 0.8)
    for b in range(25, 31):
        c = prog[b]
        brass([ROOT[c].replace('1', '2').replace('2', '2')] + [CH[c][0], CH[c][1]], bar(b), dur=BAR * 0.9, gain=0.22)
        bass(ROOT[c], bar(b), BAR * 0.95, gain=0.2)
        for k in range(16):
            name = CH[c][0]
            place(dry, pluck(hz(name), 0.5, bright=1.1, decay=0.25), bar(b, k * 0.25), 0.07 if k % 4 else 0.12, 0.25)
        pattern = [0, 1.5, 2, 3, 3.5] if b % 2 else [0, 0.75, 1.5, 2, 2.5, 3, 3.5]
        for k in pattern:
            taiko(bar(b, k), gain=0.75 if k == 0 else 0.45, pitch=1.0 if k in (0, 2) else 1.25, pan=0.15 if k % 1 else -0.15)
        for k in range(4):
            tom(bar(b, k + 0.5), gain=0.16, f0=170, pan=0.4)
        pad(CH[c], bar(b), BAR, gain=0.06, cutoff=1800, attack=0.4, release=0.6)
    choir(['D4', 'A4', 'D5'], bar(29), BAR * 2, gain=0.08, attack=1.5, release=0.6)
    riser(bar(31), d=3.0, gain=0.25)

    # ── famine (bars 31-35): hard drop to a drone, solo string and heartbeat
    boom(bar(31), 0.9, d=5)
    ambience(bar(31), bar(36), wind=0.11, sea=0.0)
    pad(['D2', 'A2', 'D3', 'F3'], bar(31), BAR * 5, gain=0.06, cutoff=600, attack=1.5, release=2.0)
    solo = [('A4', bar(31)), ('F4', bar(31, 2)), ('G4', bar(32)), ('D4', bar(32, 2)),
            ('F4', bar(33)), ('E4', bar(33, 2)), ('D4', bar(33, 3)), ('D4', bar(34)),
            ('C#4', bar(35)), ('E4', bar(35, 2))]
    for nm, t in solo:
        place(dry, pluck(hz(nm), 4.0, bright=0.5, vib=0.006, bend=0.5 if nm == 'G4' else 0), t, 0.2, -0.1)
        place(wet, pluck(hz(nm), 4.0, bright=0.5, vib=0.006), t, 0.25)
    for b in range(31, 36):
        heartbeat(bar(b), 0.4)
        heartbeat(bar(b, 2), 0.3)
    choir(['D4', 'F4', 'A4'], bar(33), BAR * 3, gain=0.05)

    # ── industry (bars 36-39): mechanical pulse and build
    for b in range(36, 40):
        c = prog[b]
        bass(ROOT[c], bar(b), BAR * 0.95, gain=0.18)
        pad(CH[c], bar(b), BAR, gain=0.07, cutoff=1000 + 600 * (b - 36), attack=0.2, release=0.5)
        for k in range(16):
            clank(bar(b, k * 0.25), gain=0.09 if k % 4 == 0 else 0.035, pan=0.4 if k % 2 else -0.4)
            name = OST[c][k % 8]
            place(dry, pluck(hz(name), 0.6, bright=1.0, decay=0.3), bar(b, k * 0.25), 0.07, 0.2)
        for k in range(4):
            taiko(bar(b, k), gain=0.35 if k % 2 == 0 else 0.18, pitch=1.15)
    riser(bar(40), d=bar(4) * 1.0, gain=0.35)
    reverse_swell(['Bb2', 'F3', 'Bb3', 'D4'], bar(40), d=2.5, gain=0.3)

    # ── stars (bars 40-45): full climax
    boom(bar(40), 1.0, d=4)
    gliss(bar(40) - 0.4, ['D4', 'F4', 'G4', 'A4', 'C5', 'D5', 'F5', 'G5', 'A5', 'C6', 'D6'], d=0.4, gain=0.25)
    for b in range(40, 46):
        c = prog[b]
        pad(CH[c], bar(b), BAR, gain=0.1, cutoff=4200, attack=0.15, release=0.8, voices=6)
        choir(CH[c][1:], bar(b), BAR, gain=0.075, attack=0.3, release=0.8)
        bass(ROOT[c], bar(b), BAR * 0.95, gain=0.22)
        brass([ROOT[c].replace('1', '2'), CH[c][0], CH[c][1]], bar(b), dur=BAR * 0.95, gain=0.15, hit=True)
        for k in range(8):
            name = ARP[c][k]
            place(dry, pluck(hz(name) * 2, 1.4, bright=1.1, decay=0.7), bar(b, k * 0.5), 0.08, -0.5 + k / 8)
        for k in (0, 1, 1.5, 2, 3, 3.5):
            taiko(bar(b, k), gain=0.6 if k in (0, 2) else 0.35, pitch=1.0 if k in (0, 2) else 1.3)
        for k in range(8):
            hat(bar(b, k * 0.5 + 0.25), gain=0.04)
        bell(['D6', 'F6', 'A5', 'C6', 'D6', 'E6'][b - 40], bar(b), gain=0.05, pan=0.4)
    flute_line([('F5', 1.5), ('E5', .5), ('D5', 1), ('C5', 1),
                ('C5', 2), ('A4', 1), ('C5', 1),
                ('G5', 1.5), ('E5', .5), ('D5', 1), ('C5', 1),
                ('D5', 3), ('A4', 1),
                ('F5', 1.5), ('G5', .5), ('F5', 1), ('D5', 1),
                ('E5', 2), ('G5', 2),
                ('A5', 7.5)], bar(40), gain=0.34, send=0.7, breath=0.07)

    # ── montage (bars 46-47): a hit on every beat
    for b in (46, 47):
        c = prog[b]
        pad(CH[c], bar(b), BAR, gain=0.1, cutoff=4500, attack=0.1, release=0.5, voices=6)
        choir(CH[c][1:], bar(b), BAR, gain=0.08, attack=0.2, release=0.5)
        bass(ROOT[c], bar(b), BAR, gain=0.22)
        for k in range(4):
            taiko(bar(b, k), gain=0.75, pitch=1.0)
            taiko(bar(b, k + 0.5), gain=0.3, pitch=1.4)
            brass([ROOT[c].replace('1', '2'), CH[c][0]], bar(b, k), dur=BEAT * 0.6, gain=0.13)
    riser(bar(48), d=2.5, gain=0.35)

    # ── finale (bars 48-50) and logo (bar 51 →)
    boom(bar(48), 1.0, d=5)
    for b in (48, 49, 50):
        c = prog[b]
        pad(CH[c], bar(b), BAR, gain=0.085, cutoff=2600, attack=0.3, release=1.2)
        choir(CH[c][1:], bar(b), BAR, gain=0.08, attack=0.5, release=1.2)
        bass(ROOT[c], bar(b), BAR, gain=0.16)
    flute_line([('D5', 4), ('C5', 4), ('E5', 3), ('D5', 1)], bar(48), gain=0.26, send=0.8)
    reverse_swell(['D3', 'A3', 'D4', 'F4', 'A4'], bar(51), d=2.5, gain=0.3)
    boom(bar(51), 1.1, d=6)
    taiko(bar(51), gain=0.9, big=True)
    pad(['D2', 'A2', 'D3', 'A3', 'E4', 'F4', 'A4'], bar(51), 9.5, gain=0.11, cutoff=2200, attack=0.05, release=3.5, voices=6)
    choir(['D4', 'A4', 'D5', 'E5'], bar(51), 8.5, gain=0.09, attack=0.4, release=3.5)
    bell('D6', bar(51), gain=0.09)
    bell('A5', bar(51, 0.02), gain=0.06, pan=-0.3)
    for i, nm in enumerate(['A4', 'C5', 'D5', 'F5', 'E5', 'D5']):
        place(dry, pluck(hz(nm), 4, bright=0.6, vib=0.004), bar(52) + i * BEAT * (1 if i < 4 else 1.5), 0.15, -0.2 + i * 0.08)
        place(wet, pluck(hz(nm), 4, bright=0.6), bar(52) + i * BEAT * (1 if i < 4 else 1.5), 0.17)
    place(dry, pluck(hz('D4'), 7, bright=0.5, vib=0.005), bar(54), 0.22)
    place(wet, pluck(hz('D4'), 7, bright=0.5), bar(54), 0.3)
    ambience(bar(53), TOTAL, wind=0.05, sea=0.05)


def hall_ir(rt=3.4, n_s=4.0, damp=5200):
    n = int(n_s * SR)
    t = np.arange(n) / SR
    ir = rng.standard_normal((2, n)) * np.exp(-6.9 * t / rt)
    # darker tail: blend in progressively more low-passed noise
    dark = lp(ir, damp * 0.35)
    mix = np.clip(t / rt, 0, 1)
    ir = ir * (1 - mix) + dark * mix
    ir[:, :int(0.018 * SR)] = 0
    return ir / np.sqrt((ir ** 2).sum(axis=1, keepdims=True))


def main(path):
    build()
    hall = hall_ir()
    rm = hall_ir(rt=1.1, n_s=1.4, damp=3500)
    rev = np.vstack([signal.oaconvolve(wet[c], hall[c])[:N] for c in range(2)])
    rrm = np.vstack([signal.oaconvolve(room[c], rm[c])[:N] for c in range(2)])
    mix = dry + 0.55 * rev + 0.35 * rrm + 0.2 * room
    mix = hp(mix, 28)
    # section dynamics: keep the opening restrained so the war and the stars can open up
    auto = [(0, 1.5), (14.6, 1.5), (15.4, -3.6), (29.6, -3.6), (30.4, -2.3), (37.1, -2.3), (37.9, -0.9),
            (52.1, -0.9), (52.9, -0.6), (62.1, -0.6), (62.9, 0.0), (90.0, 0.0), (90.4, -1.8), (99.6, 1.0),
            (100.2, 0.0), (114.8, 0.0), (115.2, 0.3), (119.8, 0.3), (120.2, 0.0), (127.2, 0.0), (127.6, 2.3),
            (TOTAL, 2.3)]
    tt = np.arange(N) / SR
    mix *= 10 ** (np.interp(tt, [p[0] for p in auto], [p[1] for p in auto]) / 20)
    # gentle bus compression (RMS follower) and soft limiting
    lvl = np.sqrt(lp(np.mean(mix ** 2, axis=0), 8, 1).clip(1e-9))
    thr = np.percentile(lvl, 92)
    gain = np.where(lvl > thr, (thr / lvl) ** 0.35, 1.0)
    mix *= gain
    mix /= np.max(np.abs(mix)) + 1e-9
    mix = np.tanh(1.25 * mix) / np.tanh(1.25)
    mix *= 0.89
    # fades
    fo = int(3.0 * SR)
    mix[:, -fo:] *= np.linspace(1, 0, fo) ** 1.5
    from scipy.io import wavfile
    wavfile.write(path, SR, (mix.T * 32767).astype(np.int16))
    print('wrote', path, TOTAL, 's')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'score.wav')
