# San Francisco map data

The browser reads the generated terrain, footprints, aerial photographs and trees locally. See [buildings](BUILDINGS.md), [environment](ENVIRONMENT.md) and [piers](PIERS.md) for data provenance and limitations. Regeneration is optional. The game makes no map requests at runtime.

## Sources and credits

* [2024 TIGER/Line](https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.2024.html), U.S. Census Bureau. San Francisco County (06075) [roads](https://www2.census.gov/geo/tiger/TIGER2024/ROADS/tl_2024_06075_roads.zip) and [area water](https://www2.census.gov/geo/tiger/TIGER2024/AREAWATER/tl_2024_06075_areawater.zip).
* [RPD Parks](https://data.sfgov.org/Culture-and-Recreation/RPD-Parks/3nje-yn2u), San Francisco Recreation and Parks Department, via DataSF. [Open Data Commons Public Domain Dedication and License](https://opendatacommons.org/licenses/pddl/1-0/).
* [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) by Mapzen on AWS, Terrarium elevation data at zoom 12. United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey. Global ETOPO1 terrain data from the U.S. National Oceanic and Atmospheric Administration. [Terrain attribution details](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).

The city uses a local projection centered on 37.77° N, 122.447° W. One game unit represents approximately 3.8 metres. Positive X points east and positive Z points south. Shorelines and streets are simplified. Elevations use a 12-unit grid with adjusted bridge approaches. The Presidio and several larger green areas include hand-shaped boundaries. The original generated lot layer now provides only a background ground tint. Visible building shapes come from DataSF. The game streams survey geometry from local data, then generates material detail and damage in Three.js.

## Regeneration

Use a separate Python environment to keep the offline processing packages out of the Three.js build. From the project directory, run the following commands.

```sh
uv venv --python 3.12 /tmp/skybreak-geo
uv pip install --python /tmp/skybreak-geo/bin/python numpy==2.6.0 scipy==1.18.1 shapely==2.2.0 pillow==13.0.0 pyshp==3.2.0
/tmp/skybreak-geo/bin/python tools/build_sf.py /tmp/skybreak-sources --download
```

Omit `--download` to work offline with a populated cache. Its inputs are `ROADS.zip`, `AREAWATER.zip`, `parks.json`, and the twelve Terrarium elevation grids named `X_Y.png` for X from 653 to 656 and Y from 1582 to 1584. The generator decodes the grids as numeric elevations. It writes a compact, little-endian base64 representation of the height field, park and shoreline paths, street centerlines, tram route, lots, and tree placements. Source updates can change the generated layout.


Run `node tools/aerial.mjs` to refresh the four 2880-pixel tiles from the [USGS NAIP service](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer). The tiles share their bounds with the elevation grid.

## Architectural references

The [Golden Gate Bridge district](https://www.goldengate.org/bridge/history-research/statistics-data/design-construction-stats/) provided tower and span dimensions. [SOM](https://www.som.com/projects/555-california-street/) describes the faceted bronze and granite façade of 555 California Street. [Larson Engineering](https://www.larsonengr.com/project/181-fremont/) describes 181 Fremont’s curtain wall and spire. The [Ferry Building’s history](https://www.ferrybuildingmarketplace.com/about/) gives the scale of its clock tower and nave. The game models these structures with simplified geometry. Its clock faces are decorative.
