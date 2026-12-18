"""Stereo transients timed to the two organ choices and cortical reveal."""
import sys, wave
import numpy as np

rate = 48000
mix = np.zeros((rate * 8, 2))
rng = np.random.default_rng(110)
def cue(at, freq, level, pan=0, glide=0, length=.32):
    t = np.arange(round(length*rate))/rate
    env = np.minimum(t*500, 1)*np.exp(-7*t/length)
    sound = np.sin(np.pi*t*(2*freq+glide*t))
    i = round(at*rate)
    mix[i:i+len(t)] += (sound*env*level)[:,None]*[1-pan,1+pan]

for at in (.012,3.93,5.21):
    cue(at,124,.115,glide=-420,length=.58)
    cue(at,580,.039,glide=4900)
for at, note, pan in [(2.16,740,-.45),(2.96,880,.45),(5.31,1109,0)]:
    cue(at,note,.042,pan)
    cue(at+.035,note*1.5,.019,pan,length=.44)
for i in range(2):
    t = np.arange(rate//2)/rate
    noise = np.convolve(rng.normal(size=len(t)),np.hanning(21)/4,'same')
    mix[round(rate*3.68):round(rate*3.68)+len(t),i] += .033*noise*np.exp(-((t-.235)/.082)**2)
with wave.open(sys.argv[1],'wb') as f:
    f.setparams((2,2,rate,0,'NONE',''))
    f.writeframes((mix*32767).astype('<i2').tobytes())
