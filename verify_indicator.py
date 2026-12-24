import numpy as np,subprocess as sp
def check(p,i,final=False):
 n=264 if i==3 else 525
 stream=sp.check_output(['ffmpeg','-v','error','-ss',str(i*8.75 if final else 0),'-i',str(p),'-frames:v',str(n),'-vf','crop=840:36:120:1028','-pix_fmt','gray','-f','rawvideo','-'])
 a=np.frombuffer(stream,np.uint8).reshape(n,36,840)
 weights=(a[:,14:19]>120).sum(axis=1)
 pos=(weights@np.arange(840))/weights.sum(axis=1)
 target=1.5*(116+244*(1-np.cos(.75*(i*8.75+np.arange(n)/60))))-120-.5
 err=abs(pos-target).max()
 print(i,err)
 assert err<2
if __name__=='__main__':
 for i in [0,1,2,3,7]:check('release/blindspot.mp4',i,True)
