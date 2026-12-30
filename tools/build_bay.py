"""Sample low-resolution terrain around the play area for the visible horizon."""
from pathlib import Path
from base64 import b64encode
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen
import json
import argparse
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("cache",type=Path)
parser.add_argument("--download",action="store_true")
args=parser.parse_args()
args.cache.mkdir(parents=True, exist_ok=True)
path=Path(__file__).resolve().parent.parent/"src"/"bayHeights.json"
half=7200
spacing=48
samples=np.arange(-half,half+spacing,spacing)
X,Z=np.meshgrid(samples,samples)
lon=X*3.8/88000-122.447
lat=37.77-Z*3.8/111000
zoom=11
u=(lon+180)*(2**zoom/360)
v=(1-np.arcsinh(np.tan(np.deg2rad(lat)))/np.pi)*2**(zoom-1)
xs=range(int(u.min()),int(u.max())+1)
ys=range(int(v.min()),int(v.max())+1)
def tile(ij):
    x,y=ij
    source=args.cache/f"bay_{zoom}_{x}_{y}.png"
    if not source.exists() and args.download:
        url=f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{zoom}/{x}/{y}.png"
        with urlopen(url,timeout=45) as response:
            source.write_bytes(response.read())
    # Decode the signed numerical elevations stored in Terrarium bands.
    elevation=np.asarray(Image.open(source),dtype=float)
    return ij,elevation[:,:,0]*256+elevation[:,:,1]+elevation[:,:,2]/256-32768

with ThreadPoolExecutor(6) as threads:
    tiles=dict(threads.map(tile,[(x,y)for x in xs for y in ys]))
region=np.block([[tiles[(x,y)]for x in xs]for y in ys])
elevation=map_coordinates(gaussian_filter(region,.88),
                           [(v-ys.start)*256-.5,(u-xs.start)*256-.5],order=1)
grid=np.clip(np.rint(elevation/3.8),0,255).astype('uint8')
grid[(abs(X)<2160)&(abs(Z)<2160)]=0
path.write_text(json.dumps(dict(half=half,step=spacing,samples=b64encode(grid.tobytes()).decode())))
print("Bay region",xs,ys,grid.shape,grid.max())
