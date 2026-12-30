"""Rebuild the offline San Francisco terrain and street layout from public data."""
from pathlib import Path
from io import BytesIO
from urllib.request import urlopen
from math import atan2
from base64 import b64encode
import argparse
import json

import numpy as np
from scipy import ndimage
from PIL import Image
import shapefile
import shapely as geo
from shapely.geometry import shape, box, Polygon, LineString
from shapely import affinity

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("cache", type=Path, help="Directory of source files. See tools/README.md.")
parser.add_argument("--download", action="store_true", help="Download missing source files")
args = parser.parse_args()
cache = args.cache
cache.mkdir(exist_ok=True, parents=True)
out = Path(__file__).resolve().parent.parent / "src" / "sfData.json"
rng = np.random.default_rng(16497)
SIZE = 2160
STEP = 12


def source(name, url):
    path = cache / name
    if not path.exists() and args.download:
        with urlopen(url, timeout=60) as r:
            path.write_bytes(r.read())
    return path


def census(name):
    url = f"https://www2.census.gov/geo/tiger/TIGER2024/{name}/tl_2024_06075_{name.lower()}.zip"
    return shapefile.Reader(str(source(name + ".zip", url))).iterShapeRecords()


def project(g):
    return geo.transform(g, lambda xy: (xy + [122.447, -37.77]) * [88000 / 3.8, -111000 / 3.8])


def parts(g):
    if g.geom_type in ("Polygon", "LineString"):
        if not g.is_empty:
            yield g
    else:
        for part in getattr(g, "geoms", []):
            yield from parts(part)


def dem():
    # The PNG bands in this dataset are signed numerical elevation samples in
    # Terrarium encoding. The program never renders or edits a source image.
    def tile(i, j):
        url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/{i}/{j}.png"
        path = source(f"{i}_{j}.png", url)
        bands = np.asarray(Image.open(BytesIO(path.read_bytes())), dtype=np.float32)
        return bands[..., 0] * 256 + bands[..., 1] + bands[..., 2] / 256 - 32768

    return np.block([[tile(i, j) for i in range(653, 657)] for j in range(1582, 1585)])


def elevation(water):
    bounds = np.arange(-SIZE, SIZE + STEP, STEP)
    x, z = np.meshgrid(bounds, bounds)
    lon = x * 3.8 / 88000 - 122.447
    lat = 37.77 - z * 3.8 / 111000
    u = ((lon + 180) * (4096 / 360) - 653) * 256 - 0.5
    v = ((1 - np.arcsinh(np.tan(np.deg2rad(lat))) / np.pi) * 2048 - 1582) * 256 - 0.5
    sampled = ndimage.map_coordinates(dem(), [v, u], order=1, mode="nearest")
    # County water preserves small islands. Outside the county, use the coastal
    # terrain itself to include the Marin Headlands and southern horizon.
    land = (~geo.contains_xy(water, x, z)) & ((sampled > 0.7) |
                ((lat < 37.8098) & (lat > 37.7085) & (lon > -122.518) & (lon < -122.38)))
    # Remove bridge and ship pixels from the sea.
    channel = geo.contains_xy(project(Polygon([(-122.50,37.8125),(-122.473,37.81075),
        (-122.451,37.808),(-122.443,37.826),(-122.48,37.832),(-122.497,37.82)])), x, z)
    land[channel] = False
    smooth = ndimage.gaussian_filter(np.maximum(0, sampled), .77) / 3.8
    shore = ndimage.distance_transform_edt(land) * STEP
    h = np.where(land, np.maximum(1.2, np.minimum(smooth, shore * .56)), -1.25)
    # Carve the tunnel approach on Yerba Buena and provide a level shoulder
    # for the northern landing of the Golden Gate Bridge.
    for (x0,z0,x1,z1), cap in [((1315.368,-486.647,1901.263,-1176.308),16.5),
                                ((-699.368,-1092.474,-762.821,-1813.974),17.5)]:
        dx,dz=x1-x0,z1-z0
        t=np.clip(((x-x0)*dx+(z-z0)*dz)/(dx*dx+dz*dz),0,1)
        d=np.hypot(x-x0-dx*t,z-z0-dz*t)
        h=np.minimum(h,cap+np.maximum(0,d-28)*.32)
    # A compression-friendly grid of elevation samples and vector contours for
    # the navigation map. Clip cells at the coastline by half their spacing.
    strips = []
    for j, line in enumerate(land):
        edges = np.flatnonzero(np.diff(np.r_[False, line, False]))
        for lo, hi in edges.reshape(-1, 2):
            z0 = bounds[j] - STEP / 2
            strips.append(box(lo * STEP - SIZE - STEP / 2, z0, hi * STEP - SIZE - STEP / 2, z0 + STEP))
    ground = geo.union_all(strips).simplify(STEP * .74)
    return np.rint(h * 4).astype('<i2'), ground


def parks():
    path = source("parks.json", "https://data.sfgov.org/resource/3nje-yn2u.geojson?$limit=500")
    areas = [project(shape(f["geometry"])) for f in json.loads(path.read_text())["features"]]
    # The Presidio and a few large green spaces are outside the RPD inventory.
    areas.extend(project(Polygon(p)) for p in [
        [(-122.514,37.790),(-122.483,37.7875),(-122.478,37.7875),(-122.477,37.789),
         (-122.447,37.790),(-122.447,37.806),(-122.46,37.807),(-122.49,37.816)],
        [(-122.515,37.708),(-122.487,37.708),(-122.49,37.730),(-122.515,37.730)],
        [(-122.472,37.742),(-122.458,37.751),(-122.449,37.753),(-122.446,37.747),
         (-122.456,37.741),(-122.46,37.737),(-122.465,37.735)],
        [(-122.521,37.808),(-122.5106,37.79),(-122.5106,37.707),(-122.524,37.707)]
    ])
    return geo.union_all([geo.make_valid(a) for a in areas]).buffer(0)


def streets(ground):
    arterial = {"Market St","The Embarcadero","Van Ness Ave","Geary Blvd","Fulton St","Lombard St",
                "Mission St","Howard St","3rd St","19th Ave","Sloat Blvd","Great Hwy","Broadway",
                "California St","King St","Park Presidio Blvd","Lincoln Way","Sunset Blvd","Divisadero St"}
    inner = ground.buffer(-1)
    geo.prepare(inner)
    seen = set()
    roads, waterfront = [], []
    for r in census("ROADS"):
        cls, name = r.record.MTFCC, r.record.FULLNAME
        if cls not in {"S1100","S1200","S1400","S1630","S1640","S1730"}:
            continue
        if name in {"Golden Gate Brg","Bay Brg"}:
            continue
        width = 10 if cls == "S1100" else 8 if name in arterial or cls == "S1200" else 5.5
        g = project(shape(r.shape)).simplify(.83)
        geom = g if inner.contains(g) else g.intersection(inner)
        for p in parts(geom):
            if p.length < 5:
                continue
            key = p.normalize().wkb
            if key in seen:
                continue
            seen.add(key)
            roads.append((width,p))
            if name=='The Embarcadero':
                waterfront.append(p)
    streetcar = max(waterfront, key=lambda g:g.length)
    print(f"Streetcar length {streetcar.length:.1f}, bounds {streetcar.bounds}")
    return sorted(roads, key=lambda r:r[0]), streetcar


def make_lots(roads, land, park):
    # Buffer the street centerlines, dissolve the road surface, and fit oriented
    # rectangles to the resulting city blocks. Each lot can fail independently.
    delim = box(-1660,-1185,1700,1805)
    buildable = land.intersection(delim).buffer(-4.2).difference(park)
    space = geo.union_all([p.buffer(w/2+1.0, quad_segs=1, join_style="bevel") for w,p in roads])
    blocks = list(parts(buildable.difference(space)))
    print(f"{len(blocks)} blocks",flush=True)
    lots = []
    for block in blocks:
        if block.area < 43 or block.area > 39500:
            continue
        hull = np.array(block.minimum_rotated_rectangle.exterior.coords)
        sides = np.diff(hull, axis=0)
        dx, dz = sides[np.argmax(np.linalg.norm(sides,axis=1))]
        ang = atan2(dz,dx)
        center = tuple(np.mean(hull[:4], axis=0))
        c, s = np.cos(ang), np.sin(ang)
        aligned = affinity.rotate(block,-ang,origin=center,use_radians=True)
        geo.prepare(aligned)
        x0,z0,x1,z1 = aligned.bounds
        if z1-z0 < 4.6:
            continue
        # Smaller blocks downtown, larger footprints in low-rise neighborhoods.
        step = 14 if center[0]>850 and -1110<center[1]<-100 else 18.5
        nx = max(1,round((x1-x0)/step))
        nz = max(1,round((z1-z0)/step))
        spacingX,spacingZ = (x1-x0)/nx,(z1-z0)/nz
        for i in range(nx):
            for j in range(nz):
                x = x0+(i+.5)*spacingX
                z = z0+(j+.5)*spacingZ
                if not geo.contains_xy(aligned,x,z):
                    continue
                w = min(19,spacingX-.65)*rng.uniform(.84,.998)
                d = min(20,spacingZ-.65)*rng.uniform(.84,.998)
                for _ in range(5):
                    if w < 3.85 or d < 3.85:
                        break
                    if aligned.contains(box(x-w*.5,z-d*.5,x+w*.5,z+d*.5)):
                        u,v=x-center[0],z-center[1]
                        lots.append((center[0]+u*c-v*s,center[1]+u*s+v*c,w,d,-ang))
                        break
                    w *= .81
                    d *= .81
    # The city kit adds a wide elevated approach over the narrow mapped
    # freeway ramps, so reserve a clear corridor on either side of its deck.
    ramp = LineString([(1259,-420),(1358,-537)]).buffer(17)
    lots = [lot for lot in lots if not geo.contains_xy(ramp,*lot[:2])]
    # Keep clusters of park trees clear of travel
    # lanes, water and building footprints.
    bridges=geo.union_all([ramp,LineString([(-702,-1087),(-763,-1814)]).buffer(12)])
    parks = park.difference(space).intersection(land.buffer(-6)).difference(bridges)
    geo.prepare(parks)
    px, pz = rng.uniform(-2150,2150,(2,110000))
    trees = np.stack([px,pz],axis=1)[geo.contains_xy(parks,px,pz)]
    print(f"{len(trees)} park tree clusters")
    return np.array(lots), trees


def packed(a):
    return b64encode(a.astype('<i2').tobytes()).decode('ascii')


def paths(items):
    chunks = []
    for tag, p in items:
        xy = np.array(p.coords).ravel()
        chunks.extend([len(xy),round(tag * 8)])
        chunks.extend(np.rint(xy*8))
    return packed(np.asarray(chunks))


def rings(geom, tolerance):
    for p in parts(geom.simplify(tolerance)):
        if p.area>4:
            for ring in [p.exterior,*p.interiors]:
                yield (0,ring)


def main():
    # Elevated lakes and reservoirs get their own surface paint. Treating
    # their shoreline as the sea would cut trenches through the city's hills.
    samples = [(r.record.MTFCC,project(shape(r.shape))) for r in census('AREAWATER')]
    water = geo.union_all([p for kind,p in samples if kind in {'H2051','H2053'}])
    inland = geo.union_all([p for kind,p in samples if kind in {'H2030','H2040'}])
    h, coast = elevation(water)
    park = parks().intersection(coast)
    roads, streetcar = streets(coast)
    lots, trees = make_lots(roads, coast.difference(inland), park)
    print(f"{len(roads)} roads, {len(lots)} lots. Median parcel {np.median(lots[:,2:4],axis=0)}.")
    data = dict(half=SIZE, step=STEP, heights=packed(h),
                trees=packed(np.rint(trees*8)),lots=packed(np.rint(lots*[8,8,8,8,4000])),
                roads=paths(roads),streetcar=paths([(8,streetcar)]),lakes=paths(rings(inland,1)),parks=paths(rings(park,2)),land=paths(rings(coast,3)))
    out.write_text(json.dumps(data,separators=(',',':'))+'\n')
    print(f"Wrote {out.name} ({out.stat().st_size:,} bytes)")


if __name__ == '__main__':
    main()
