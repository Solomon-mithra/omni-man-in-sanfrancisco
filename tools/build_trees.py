"""Prepare street tree positions and size classes from the DataSF inventory."""
import argparse
import base64
import csv
import gzip
import json
from pathlib import Path
import subprocess
import numpy as np
import shapely as geo

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("cache",type=Path)
parser.add_argument("--download",action="store_true")
args=parser.parse_args()
args.cache.mkdir(parents=True,exist_ok=True)
src=Path(__file__).resolve().parent.parent/"src"
raw=args.cache/"sfTrees.csv"
if args.download and not raw.exists():
    url=("https://data.sf.gov/resource/tkzw-k3nq.csv?$select=longitude,latitude,mapdbh,species"
         "&$where=longitude%20IS%20NOT%20NULL%20AND%20planttype=%27Tree%27&$limit=300000&$order=treeid")
    subprocess.run(["curl","--fail","--compressed","--silent","--show-error","--location",
                    "--retry","2","--max-time","90",url,"-o",str(raw)],check=True)
plants=[]
with raw.open() as f:
    for item in csv.DictReader(f):
        try:
            x=(float(item["longitude"])+122.447)*88000/3.8
            z=(37.77-float(item["latitude"]))*111000/3.8
            d=max(2,min(45,float(item["mapdbh"] or "6")))
        except ValueError:
            continue
        species=item['species'].lower()
        typ=1 if "palm" in species else 2 if any(s in species for s in ["pine","cypress","cedar","fir "]) else 0
        if abs(x)<2000 and abs(z)<1900:plants.append([x,z,d,typ])
plants=np.array(plants)
mapdata=json.loads((src/"sfData.json").read_bytes())
paths=np.frombuffer(base64.b64decode(mapdata["roads"]),dtype='<i2')
roads={5.5:[],8:[],10:[]}
i=0
while i<len(paths):
    n=int(paths[i])
    roads[paths[i+1]/8].append(geo.LineString(paths[i+2:i+2+n].reshape(-1,2)/8))
    i+=2+n
# Reject points in vehicle lanes and along the inside edge of buildings.
# Test at the final quantized coordinates read by the game.
plants[:,:2]=np.rint(plants[:,:2]*8)/8
trees=geo.points(plants[:,:2])
valid=np.ones(len(plants),dtype=bool)
for width,lines in roads.items():
    hits=geo.STRtree(lines).query(trees,predicate='dwithin',distance=width*.332+.075)
    valid[hits[0]]=False
city=json.loads((src/"sfBuildings.json").read_bytes())
n=city["count"]
header=np.frombuffer(gzip.decompress(base64.b64decode(city["packed"])),dtype='u1',count=n*24).reshape(24,n).T.copy()
centers=header[:,:8].copy().view('<f4')
dims=header[:,12:16].copy().view('<u2')/256+.135
yaw=-header[:,16:18].copy().view('<i2')/10000
vx=np.hstack([np.cos(yaw),np.sin(yaw)])*dims[:,0:1]
vz=np.hstack([-np.sin(yaw),np.cos(yaw)])*dims[:,1:2]
bounds=geo.polygons(np.stack([centers-vx-vz,centers+vx-vz,centers+vx+vz,centers-vx+vz],axis=1))
hits=geo.STRtree(bounds).query(trees,predicate='intersects')
valid[hits[0]]=False
plants=plants[valid]
plants=plants[np.argsort(-plants[:,2]-9*(plants[:,3]==1))]
indices=np.unique(np.floor(plants[:,:2]/3.8),axis=0,return_index=True)[1]
plants=plants[indices]
values=np.stack([plants[:,0]*8,plants[:,1]*8,plants[:,2]+plants[:,3]*64],axis=1)
packed=base64.b64encode(np.rint(values).astype('<i2').tobytes()).decode()
(src/"sfTrees.json").write_text(json.dumps(dict(data=packed)))
print(len(trees),"tree points",np.count_nonzero(valid),"outside lanes",len(plants),"selected")
