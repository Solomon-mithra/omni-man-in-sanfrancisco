# San Francisco environment

The playable area uses the [city elevation grid, shorelines, parks and roads](README.md). Surrounding mountains have a coarser elevation grid. One world unit represents about 3.8 metres. The shaders share a fixed daylight direction and vary haze with height, viewing distance and proximity to the Pacific.

## Data and visual references

- [San Francisco Street Tree Inventory](https://data.sf.gov/City-Infrastructure/San-Francisco-Street-Tree-Inventory/tkzw-k3nq), San Francisco Public Works, via DataSF. The inventory uses the [Open Data Commons Public Domain Dedication and License](https://opendatacommons.org/licenses/pddl/1-0/). The included sample uses 33,789 tree positions from 139,015 source records. The generator drops points inside the game's vehicle lanes or building envelopes and selects one representative tree per occupied grid cell. Trunk diameter and species guide each approximate height and crown shape. Trees inside parks use procedural placement.
- [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) by Mapzen. The additional 25 Terrarium grids at zoom 11 cover Marin, the peninsula and the East Bay. Elevations are sampled at 48 world units outside the playable area. USGS 3DEP, GMTED2010 and SRTM and NOAA ETOPO1 contribute to the terrain tiles. See the [terrain attribution guide](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
- [USGS National Map NAIP imagery service](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer) supplies aerial photography for the city and hills. The near street layer uses the road centerlines to keep paint legible in flight. Lane markings, curbs, crosswalks and tram tracks are generated approximations.
- The [San Francisco County Transportation Authority](https://www.sfcta.org/funding/half-cent-transportation-sales-tax) and [aerial views of San Francisco](https://futurelandscapes.ca/aerial-photography-san-francisco) informed the road palette and daylight. The game contains no photographs from these pages.

The ocean surface uses moving normal maps at four scales, Fresnel reflections, shoreline foam and a local approximation to the reflection of nearby structures. Weather, wave motion and sun position are artistic choices. The sky and vegetation use generated textures.

## Optional regeneration

Use the environment described in [the map data notes](README.md). From the project directory, run the following commands to regenerate the additional environmental data.

```sh
/tmp/skybreak-geo/bin/python tools/build_bay.py /tmp/skybreak-sources --download
/tmp/skybreak-geo/bin/python tools/build_trees.py /tmp/skybreak-sources --download
```

Build the footprint and street datasets before regenerating tree positions. These scripts write `src/bayHeights.json` and `src/sfTrees.json`. Omit `--download` when the source cache already contains `sfTrees.csv` and the Terrarium grids named `bay_11_X_Y.png`. No live requests are needed to play.
