"""Original illustrative paired hemispheres with warped cellular folds."""
from pathlib import Path
import numpy as np
from scipy.spatial import ConvexHull,cKDTree
def sphere(n):
    i=np.arange(n)
    y=(i+.5)*2/n-1
    r=np.sqrt(1-y*y)
    return np.column_stack([r*np.cos(i*2.39996323),y,r*np.sin(i*2.39996323)])
p=sphere(40962)
f=ConvexHull(p).simplices.copy()
a,b,c=p[f].transpose(1,0,2)
rev=(np.cross(b-a,c-a)*a).sum(1)<0
f[rev]=f[rev,::-1]
for side,s in [('left',-1),('right',1)]:
    x,y,z=p.T
    q=p+.092*np.sin(p[:,[1,2,0]]*8+s)+.035*np.sin(p[:,[2,0,1]]*17+2*y[:,None])
    q/=np.linalg.norm(q,axis=1)[:,None]
    d=cKDTree(sphere(93)*[.75,1,1.45]).query(q*[.75,1,1.45],2)[0]
    groove=np.exp(-((d[:,1]-d[:,0])/.071)**2)
    scale=1-.115*groove-.045*d[:,0]
    pos=np.column_stack([s*33.7+33*x*scale,53*y*scale+7-11*z*z+11*np.exp(-((z+.45)/.39)**2)*np.maximum(-y,0),89*z*scale])
    with open(Path(__file__).with_name(side+'.bin'),'wb') as out:
        np.column_stack([pos,2.35*groove-.5]).astype('<f4').tofile(out)
        f.astype('<u2').tofile(out)
