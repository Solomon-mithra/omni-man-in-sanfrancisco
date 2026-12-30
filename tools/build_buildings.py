"""Generate packed city building footprints from the municipal DataSF catalog."""
import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
import gzip
import json
import math
from pathlib import Path
import struct
from time import sleep
import urllib.parse
import subprocess

import numpy as np
import shapely as geo
from shapely.geometry import shape

COUNT = 177023
PAGE = 10000
FOOTPRINTS = 'ynuv-fyni'
TOWERS = '5kya-mfst'
FIELDS = 'sf16_bldgid,shape,hgt_mediancm,hgt_maxcm,gnd_mediancm,p2010_zmaxn88ft,p2010_zminn88ft'
OUTPUT = Path(__file__).resolve().parents[1] / 'src' / 'sfBuildings.json'


def fetch(directory, name, dataset, params):
    target = directory / name
    if target.exists():
        return
    url = f'https://data.sf.gov/resource/{dataset}.geojson?{urllib.parse.urlencode(params)}'
    for attempt in range(4):
        try:
            payload = subprocess.check_output(['curl', '--compressed', '--max-time','110',
                                               '--fail', '--silent', '--show-error', '--location',url])
            json.loads(payload)['features']
            target.write_bytes(payload)
            print('Downloaded', target.name, flush=True)
            return
        except Exception:
            if attempt == 3:
                raise
            sleep(3 * (1 + attempt))


def download(directory):
    directory.mkdir(exist_ok=True, parents=True)
    fetch(directory,'towers.geojson',TOWERS,{'$limit':1000})
    def page(start):
        fetch(directory,f'part-{start}.geojson',FOOTPRINTS,
              {'$select':FIELDS,'$order':'sf16_bldgid','$limit':PAGE,'$offset':start})
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(page,range(0,COUNT,PAGE)))

# DataSF IDs to architectural heights in metres. City roof heights sometimes
# omit architectural crowns or spires. See BUILDINGS.md for the source.
ARCH = {506:326.1, 326:260.0, 261:246.9, 281:237.4, 399:211.8,
        451:196.6, 333:188.4, 456:184.5, 271:184.4, 269:183.0}
CELL = 40
GRID = 1/64


def project(g):
    return geo.transform(g, lambda xy: (xy+[122.447,-37.77])*[88000/3.8,-111000/3.8])


def polygons(g):
    if g.geom_type=='Polygon' and not g.is_empty:
        yield g
    elif hasattr(g,'geoms'):
        for child in g.geoms:
            yield from polygons(child)


def tall_buildings(directory):
    features=json.loads((directory/'towers.geojson').read_bytes())['features']
    result=[]
    for item in features:
        p=item['properties']
        uid=int(p['objectid'])
        if uid in (365,430):
            continue  # Oceanwide Center proposals were never built.
        outline=geo.make_valid(project(shape(item['geometry'])))
        meta={'name':p['name'].split(' [')[0]}
        if uid==333:
            meta['name']='The Avery'
        if uid==451:
            meta['name']='Millennium Tower'
        if p['stories_above_grade']:
            meta['stories']=int(float(p['stories_above_grade']))
        if p['facade_material']:
            meta['facade']=p['facade_material']
        meters=ARCH.get(uid,float(p['height_ft'])*.3048)
        for part in polygons(outline):
            if part.area>.03:
                result.append((part,meters,meta))
    return result


def pack(entries):
    print(f'Preparing {len(entries):,} footprints.',flush=True)
    outlines=np.array([e[0] for e in entries],dtype=object)
    # Snap to a shared city grid so adjacent buildings agree on party walls.
    clean=geo.set_precision(geo.simplify(outlines,.047,preserve_topology=True),GRID)
    repaired=[]
    for g,(_,h,meta) in zip(clean,entries):
        for p in polygons(g):
            if p.area>.015:
                repaired.append((p,h,meta))
    outlines=geo.orient_polygons(np.array([r[0] for r in repaired],dtype=object))
    # GEOS can report a non-finite intermediate caliper on collinear edges.
    # Validate the resulting envelopes explicitly.
    with np.errstate(invalid='ignore',divide='ignore'):
        rect=geo.oriented_envelope(outlines)
    if not np.isfinite(geo.get_coordinates(rect)).all():
        raise ValueError('Non-finite footprint envelope')
    corners=geo.get_coordinates(rect).reshape(-1,5,2)
    centers=np.rint(corners[:,:4].mean(axis=1)/GRID).astype(np.int32)
    centroid=geo.get_coordinates(geo.centroid(outlines))
    offset=np.rint((centroid-centers*GRID)*256).astype(np.int32)
    delta=np.diff(corners[:,:3],axis=1)
    dims=np.linalg.norm(delta,axis=2)
    longest=delta[np.arange(len(delta)),np.argmax(dims,axis=1)]
    yaw=-np.arctan2(longest[:,1],longest[:,0])
    yaw=(yaw+np.pi/2)%np.pi-np.pi/2
    dims=np.rint(np.sort(dims,axis=1)*128).astype(np.int32)
    cells=np.floor_divide(centers,CELL*64)
    keys=cells[:,0]+256*cells[:,1]
    order=np.lexsort((centers[:,0],centers[:,1],keys))
    rings=bytearray()
    records=bytearray()
    towers={}
    bins=[]
    for index,i in enumerate(order):
        key=int(keys[i])
        if not bins or bins[-1][0]!=key:
            bins.append([key,index,index+1])
        else:
            bins[-1][2]=index+1
        _,meters,meta=repaired[i]
        if meta:
            towers[index]=meta
        cx,cz=centers[i]
        dx,dz=offset[i]
        d,w=dims[i]
        records.extend(struct.pack('<ffhhHHhHI',cx*GRID,cz*GRID,dx,dz,w,d,
                                   round(yaw[i]*10000),round(meters*100),len(rings)))
        poly=outlines[i]
        rings.extend(struct.pack('<H',1+len(poly.interiors)))
        for r in [poly.exterior,*poly.interiors]:
            points=np.rint(geo.get_coordinates(r)[:-1]/GRID).astype(np.int32)-centers[i]
            if np.abs(points).max()>32767:
                raise ValueError('Out-of-range footprint')
            rings.extend(struct.pack('<H',len(points)))
            rings.extend(points.astype('<i2').tobytes())
    # Group equal-significance bytes and store consecutive outline lengths.
    # This is reversible and lets gzip compress the small, repeated values
    # without sacrificing the precision used for the geometry.
    header=np.frombuffer(records,dtype='u1').reshape(-1,24)
    offsets=header[:,20:].copy().view('<u4').ravel()
    lengths=np.diff(offsets,prepend=[0]).astype('<u4')
    header[:,20:]=lengths.view('u1').reshape(-1,4)
    points=np.frombuffer(rings,dtype='u1').reshape(-1,2)
    payload=gzip.compress(header.T.tobytes()+points.T.tobytes(),compresslevel=6,mtime=0)
    data={'count':len(order),'towers':towers,'cell':CELL,'bins':bins,
          'packed':base64.b64encode(payload).decode('ascii')}
    OUTPUT.write_text(json.dumps(data,separators=(',',':'))+'\n')
    print(f'Wrote {len(order):,} buildings in {OUTPUT.stat().st_size:,} bytes.',flush=True)


def select_height(p):
    """LiDAR above-ground height, with the original model fallback at lost roofs."""
    measured=float(p.get('hgt_mediancm') or 0)*.01
    if measured>=1:
        return measured
    top=float(p.get('p2010_zmaxn88ft') or 0)
    base=float(p.get('p2010_zminn88ft') or 0)
    if top>base>0:
        # Original mass can be shared by a row of homes. Avoid tall shared
        # maxima when an independent LiDAR data point is absent.
        return (top-base)*.3048
    return max(0,measured)


def city(directory):
    towers=tall_buildings(directory)
    footprint=[t[0] for t in towers]
    tree=geo.STRtree(footprint)
    entries=list(towers)
    seen=set()
    coverage=geo.box(-2150,-2150,2150,2150)
    for start in range(0,COUNT,PAGE):
        raw=(directory/f'part-{start}.geojson').read_bytes()
        features=json.loads(raw)['features']
        original=project(geo.get_parts(geo.from_geojson(raw)))
        assert len(features)==len(original)
        bad=~geo.is_valid(original)
        original[bad]=geo.make_valid(original[bad])
        for f,g in zip(features,original):
            p=f['properties']
            seen.add(p['sf16_bldgid'])
            h=select_height(p)
            if h<.5:
                continue
            if not g.intersects(coverage):
                continue
            # The municipal inventory captures newer towers missing from the
            # older footprint layer. Remove earlier buildings underneath them,
            # preserving adjacent podiums and structures that only partly overlap.
            nearby=tree.query(g,predicate='intersects')
            if len(nearby):
                covered=geo.union_all([footprint[i] for i in nearby])
                before=g.area
                g=g.difference(covered)
                if g.area<.45*before:
                    continue
            for poly in polygons(g):
                if poly.area>.05:
                    entries.append((poly,h,None))
        print('Processed',len(seen),'source footprints',flush=True)
    if len(seen)!=COUNT:
        raise ValueError(f'Expected {COUNT} distinct municipal building IDs, received {len(seen)}.')
    return entries


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache',type=Path)
    parser.add_argument('--download',action='store_true',help='Download missing DataSF pages.')
    args=parser.parse_args()
    if args.download:
        download(args.cache)
    pack(city(args.cache))
