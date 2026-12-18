"""Generate local display buffers from FreeSurfer fsaverage5 (Fischl et al., 1999), via Nilearn 0.14.1."""
from pathlib import Path
import importlib.util
import numpy as np
import nibabel as nib
base=Path(importlib.util.find_spec("nilearn").origin).parent/"datasets/data/fsaverage5"
for side in ("left","right"):
    p,f=nib.load(base/f"pial.{side}.gii.gz").agg_data()
    sulc=nib.load(base/f"sulc.{side}.gii.gz").agg_data()
    x,y,z=p.T
    with open(Path(__file__).with_name(side+".bin"),"wb") as out:
        np.column_stack([x,(z-16)*.93,-y-18,sulc]).astype("<f4").tofile(out)
        f.astype("<u2").tofile(out)
