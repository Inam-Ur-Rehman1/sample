"""Render stereo ambience, prop contacts and ducked dialogue from approved clips."""
import json, subprocess as sp
import numpy as np
from scipy import signal,ndimage
from pathlib import Path
S=48000
N=S*64
rng=np.random.default_rng(9281)
def decode(path,filter='anull'):
    return np.frombuffer(sp.check_output(['ffmpeg','-v','error','-i',str(path),'-af',filter,'-ac','2','-ar',str(S),'-f','f32le','-']),np.float32).reshape(-1,2)
def norm(x):
    return x/np.sqrt(np.mean(x*x)+1e-12)
def band(x,a,b):
    return signal.sosfilt(signal.butter(3,[a,b],fs=S,btype='bandpass',output='sos'),x,axis=0)
vo=np.zeros((N,2))
fx=np.zeros_like(vo)
windows=[]
for i,l in enumerate(json.load(open('src/words.json'))):
    x=decode(Path('public/voiceovers')/l['file'],f"atempo={l['speed']}")
    if i==23:
        x=band(np.tanh(x*5),310,4000)
    x=norm(x)
    j=round(l['at']*S)
    assert j+len(x)<=N and not vo[j:j+len(x)].any()
    vo[j:j+len(x)]=x
    a=np.flatnonzero(abs(x[:,0])>.15)
    windows.append(((j+a[0])/S,(j+a[-1])/S))
print('Onset',windows[0][0],'max cue gap',max(c-b for (_,b),(c,_) in zip(windows,windows[1:])))
for k in range(2):
    for i in range(4):
        delay=int((.039+.021*i+.009*k)*S)
        fx[delay:,k]+=vo[:-delay,k]*.065*(.65**i)
def hit(a,d,f,g,slide=0,dec=5,pan=0,noise=0):
    j=round(a*S)
    x=np.arange(min(round(d*S),N-j))/S
    w=np.minimum(1,x*670)*np.minimum(1,(d-x)*70)*np.exp(-dec*x/d)
    y=np.sin(np.pi*x*(2*f+slide*x))+noise*rng.normal(size=len(x))
    fx[j:j+len(x)]+=(g*y*w)[:,None]*[1-pan,1+pan]
def room(a,b,lo,hi,g):
    j=int(S*a);n=int(S*b)-j
    x=np.arange(n)/S
    w=np.clip(np.minimum(x,b-a-x)*2,0,1)
    fx[j:j+n]+=norm(band(rng.normal(size=(n,2)),lo,hi))*g*w[:,None]
room(0,64,74,312,.061)
room(16,27,1500,9000,.082)
room(54,63.9,610,7600,.127)
hit(.52,1.72,131,2.2,-157)
hit(.72,.86,444,.56,-509)
for t in [5.55,5.64,6.55,7.66,7.78,7.87]:
    hit(t,.146,672 if t<7 else 213,.83,-965,6,.2,.44)
for t in (8.356,9.556):
    hit(t,.206,837,.89,3260,6,-.12)
    hit(t+.03,.25,396,.39,142)
for t in (11.68,11.99,12.19):
    hit(t,.12,345,.69,-1060)
for t in rng.uniform(16.19,23.58,110):
    hit(t,.054,rng.uniform(620,3250),rng.uniform(.05,.24),1990,6,rng.uniform(-.72,.72),.24)
room(18.5,19.24,1800,5100,.2)
for t in np.arange(23.6,25.7,.5):hit(t,.08,1840,.73,0,6,.22,.24)
room(26.13,27.62,65,330,.37)
hit(26.32,1.2,120,.42,72,1)
hit(27.64,.36,88,1.1,-128)
for t in [29.5,29.69,30.17,30.66,33.81]:hit(t,.13,119,.5,52,3,0,.28)
for i,t in enumerate([31.08,31.68,32.22,32.94]):
    hit(t,.39,122,.88,-225,6,.49-i*.17,.07)
for t in np.arange(36.43,38.55,.286):
    hit(t,.13,551,.62,-2011,6,.27,.24)
for t in np.arange(34.4,42,.71):
    hit(t,.28,52,1.13,-57);hit(t+.174,.17,66,.85,-57)
for t in np.arange(44.2,62.6,.091):
    if 53.95<t<55.18:continue
    hit(t,.086,62,.16+.45*min((t-44.2)/10,1),-250,2,np.sin(t)*.29,.061)
hit(47.54,.11,890,.6,-2150,5,.24,.33)
for i in range(12):
    t=49.3+(i+.94)/2.65
    hit(t,.218,155,1.12,-459,6,.24*(-1)**i,.14)
hit(53.39,.5,84,1.19,-100)
room(55.53,56.31,1900,10900,.23)
hit(55.53,.41,142,.88,-183,5,0,.33)
room(59.16,59.38,700,3500,.23)
room(61.48,61.73,700,3500,.16)
m=norm(decode('public/audio/score-blackout-floor-30.mp3')[:N])
duck=ndimage.uniform_filter1d(ndimage.maximum_filter1d(abs(vo[:,0]),size=13800).clip(0,1),size=7900)
t=np.arange(N)/S
sw=np.interp(t,[0,.05,53.86,54,54.95,55.5,61.6,63.8,64],[.65,1,1,0,0,1.15,1,.63,.54])
m[-9600:]=m[-9600:]*(1-np.linspace(0,1,9600)[:,None])+m[:9600]*np.linspace(0,1,9600)[:,None]
y=np.tanh(.29*(vo+.96*fx+(.63*sw*(1-.57*duck))[:,None]*m))
Path('approved').mkdir(exist_ok=True)
sp.run(['ffmpeg','-y','-v','error','-f','f32le','-ar','48000','-ac','2','-i','-','-af','loudnorm=I=-14:TP=-3.5:LRA=7,aresample=48000','-sample_fmt','s16','approved/blackout-floor-30.flac'],input=y.astype('float32').tobytes(),check=True)
# Leave extra AAC headroom at the two most sibilant dialogue attacks.
out=Path('approved/blackout-floor-30.flac')
pcm=decode(out).copy()
for center in (46.1,55.08):
    pcm*=np.interp(t-center,[-.145,-.073,.073,.145],[1,.705,.705,1])[:,None]
sp.run(['ffmpeg','-y','-v','error','-f','f32le','-ar','48000','-ac','2','-i','-','-af','aresample=192000,volume=0.18dB,alimiter=limit=0.57:level=false:attack=5:release=80:latency=true,aresample=48000','-sample_fmt','s16',str(out)],input=pcm.tobytes(),check=True)
