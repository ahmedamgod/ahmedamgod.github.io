# Generates the game's sound effects (no external assets needed).
# Usage: python3 make_sfx.py <out_dir>   (writes .wav; convert to .ogg with ffmpeg)
import numpy as np, wave, sys, os
SR = 22050
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
rng = np.random.default_rng(7)

def save(name, x):
    x = np.clip(x / (np.max(np.abs(x)) + 1e-9) * 0.9, -1, 1)
    with wave.open(os.path.join(out, name + ".wav"), "w") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x * 32767).astype(np.int16).tobytes())

def t(d): return np.arange(int(SR * d)) / SR
def env(d, a=0.002, r=None):
    n = int(SR * d); e = np.ones(n)
    ai = max(1, int(SR * a)); e[:ai] = np.linspace(0, 1, ai)
    if r: e *= np.exp(-np.arange(n) / (SR * r))
    return e
def lowpass(x, k):
    k = max(1, int(k)); return np.convolve(x, np.ones(k) / k, mode="same")
def noise(d): return rng.uniform(-1, 1, int(SR * d))

def gun(d, r, lp, boom_f, boom):
    n = lowpass(noise(d), lp) * env(d, 0.001, r)
    b = np.sin(2 * np.pi * boom_f * t(d) * np.exp(-t(d) * 8)) * env(d, 0.001, r * 1.5) * boom
    return n + b
save("shot_pistol", gun(0.35, 0.05, 3, 120, 0.6))
save("shot_rifle", gun(0.3, 0.04, 2, 90, 0.8))
save("shot_shotgun", gun(0.6, 0.11, 5, 70, 1.0))
save("shot_sniper", np.concatenate([gun(0.9, 0.15, 4, 55, 1.2)]))
save("punch", lowpass(noise(0.15), 12) * env(0.15, 0.002, 0.03))
save("hit", np.sin(2*np.pi*900*t(0.08)) * env(0.08, 0.001, 0.02) + 0.3*noise(0.08)*env(0.08,0.001,0.01))
def tone(fs, d, shape=0.15):
    x = np.zeros(0)
    for f in fs:
        tt = t(d); x = np.concatenate([x, (np.sin(2*np.pi*f*tt) + 0.3*np.sin(4*np.pi*f*tt)) * env(d, 0.005, shape)])
    return x
save("correct", tone([660, 880, 1320], 0.11))
save("wrong", np.sign(np.sin(2*np.pi*140*t(0.45))) * 0.5 * env(0.45, 0.005, 0.25))
save("click", np.sin(2*np.pi*1200*t(0.04)) * env(0.04, 0.001, 0.008))
save("open_crate", lowpass(noise(0.4), 20) * env(0.4, 0.01, 0.12) + tone([520], 0.4, 0.1)[:int(SR*0.4)] * 0.5)
save("pickup", tone([700, 1050], 0.08))
save("heal", tone([440, 554, 659, 880], 0.12, 0.3))
save("knock", tone([300, 220, 150], 0.18, 0.2))
save("kill", tone([880, 1175], 0.09, 0.1))
save("zone", tone([500, 400, 500, 400], 0.15, 0.4))
save("airdrop", tone([392, 523, 659, 784], 0.14, 0.3))
save("countdown", tone([880], 0.12, 0.08))
save("go", tone([1320], 0.35, 0.3))
# loops
d = 2.0; tt = t(d)
plane = (np.sin(2*np.pi*85*tt) + 0.6*np.sin(2*np.pi*170*tt) + 0.4*np.sin(2*np.pi*42.5*tt)) * (1 + 0.15*np.sin(2*np.pi*6*tt)) + 0.5*lowpass(noise(d), 30)
save("plane_loop", plane)
save("wind_loop", lowpass(noise(d), 60) * (1 + 0.3*np.sin(2*np.pi*0.5*tt)))
save("step", lowpass(noise(0.09), 25) * env(0.09, 0.003, 0.02))
print("ok")
