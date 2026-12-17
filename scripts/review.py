"""Decode every frame and check each VO against its intended window in the AAC mix."""
import argparse
import json
import re
import subprocess as sp
from pathlib import Path
import numpy as np
from scipy import signal
from PIL import Image

def read_audio(path, filters='anull'):
    return np.frombuffer(sp.check_output(['ffmpeg','-v','error','-xerror','-i',str(path),'-vn','-af',filters,'-ac','1','-ar','16000','-f','f32le','-']),np.float32)

def audio(path):
    pcm=read_audio(path)
    assert abs(len(pcm)/16000-64)<.025
    meter=sp.run(['ffmpeg','-nostats','-i',str(path),'-vn','-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True,check=True).stderr.split('Summary:')[-1]
    lufs=float(re.search(r'I:\s+(-?[0-9.]+) LUFS',meter)[1])
    peak=float(re.search(r'Peak:\s+(-?[0-9.]+) dBFS',meter)[1])
    print('Integrated',lufs,'LUFS, peak',peak,'dBTP')
    assert abs(lufs+14)<.16 and peak<=-2
    matches=[]
    speech=[]
    for cue in json.load(open('src/words.json')):
        source=np.frombuffer(sp.check_output(['ffmpeg','-v','error','-i',str(Path('public/voiceovers')/cue['file']),'-af',f"atempo={cue['speed']}",'-ac','2','-ar','48000','-f','f32le','-']),np.float32).reshape(-1,2)
        if cue['file']=='blackout-23.mp3':
            source=signal.sosfilt(signal.butter(3,[310,4000],fs=48000,btype='bandpass',output='sos'),np.tanh(source*5),axis=0)
        source=signal.resample_poly(source.mean(axis=1),1,3)
        start=round(cue['at']*16000)
        part=pcm[start:start+len(source)]
        assert len(part)==len(source)
        corr=signal.correlate(part,source,method='fft')/(np.linalg.norm(source)*np.linalg.norm(part))
        j=corr.argmax()
        assert abs(j-len(source)+1)<480
        if corr[j]<.45: print(cue["file"],round(float(corr[j]),3))
        matches.append(float(corr[j]))
        frames=np.flatnonzero(np.abs(source)>.15*source.std())
        speech.append(((start+frames[0])/16000,(start+frames[-1])/16000))
    gap=max(b[0]-a[1] for a,b in zip(speech,speech[1:]))
    print(len(matches),'voices, weakest correlation',round(min(matches),3),'onset',speech[0][0],'max gap',gap)
    assert len(matches)==25 and min(matches)>.38 and speech[0][0]<=.30 and gap<=2.5

def video(path,out):
    streams=json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(path)]))['streams']
    v=streams[0]
    assert (v['codec_name'],v['width'],v['height'],v['pix_fmt'],v['color_space'],v['r_frame_rate'],v['avg_frame_rate'],int(v['nb_frames']),float(v['duration']))==('h264',1080,1920,'yuv420p','bt709','60/1','60/1',3840,64)
    assert len(streams)==2 and streams[1]['codec_name']=='aac' and streams[1]['sample_rate']=='48000' and streams[1]['channels']==2
    p=sp.Popen(['ffmpeg','-v','error','-xerror','-i',str(path),'-an','-vf','scale=180:320','-pix_fmt','rgb24','-f','rawvideo','-'],stdout=sp.PIPE)
    last=None
    freeze=worst=0
    sheet=Image.new('RGB',(1440,2560))
    for i in range(3840):
        frame=p.stdout.read(180*320*3)
        pixels=np.frombuffer(frame,np.uint8).reshape(320,180,3)
        assert pixels.max()>40, i
        freeze=freeze+1 if frame==last else 0
        worst=max(freeze,worst)
        last=frame
        if i%60==30:
            k=i//60
            sheet.paste(Image.fromarray(pixels),((k%8)*180,(k//8)*320))
    assert not p.stdout.read(1) and p.wait()==0
    print('3840 decoded, longest repeated run',worst)
    assert worst<30
    sheet.save(out,quality=94)
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('media',type=Path)
    parser.add_argument('--sheet')
    args=parser.parse_args()
    audio(args.media)
    if args.sheet: video(args.media,args.sheet)
