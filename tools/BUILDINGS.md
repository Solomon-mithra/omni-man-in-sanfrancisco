# Surveyed buildings and hand-built landmarks

The game packs **176,862 polygon parts** from the City and County of San Francisco. These contain 1,980,716 unique-by-ring vertex entries and 3,770 interior rings. A building can have multiple parts. The renderer can group or replace them for landmarks, distance-based rendering and physics. The number of polygon parts describes the data, not the number of distinct properties.

## Sources

* [DataSF Building Footprints](https://data.sf.gov/Geographic-Locations-and-Boundaries/Building-Footprints/ynuv-fyni) provides 177,023 source IDs. The city derived these polygons from a 2010 model and added LiDAR height statistics. The date of a catalog refresh does not describe the date of the survey.
* [DataSF Tall Building Inventory](https://data.sf.gov/Housing-and-Buildings/Tall-Building-Inventory/5kya-mfst) supplies polygons, heights, names, floor counts and façade notes for high-rises and selected prominent buildings. The October 2018 inventory includes two [unbuilt Oceanwide proposals](https://www.sfchronicle.com/realestate/article/notorious-stalled-downtown-towers-auctioned-21297260.php), which the generator omits. Both DataSF sources carry the [Open Data Commons Public Domain Dedication and License](https://opendatacommons.org/licenses/pddl/1-0/).
* [The Skyscraper Center](https://www.skyscrapercenter.com/city/san-francisco) lists architectural heights for the ten tallest completed towers. The generator uses those heights for the corresponding inventory records, including crowns and spires. [Salesforce Tower’s architect](https://pcparch.com/work/salesforce-tower) also reports its 1,070-foot height.

## Data preparation

The generator sorts stable municipal IDs and checks all 177,023 before writing. It projects each shape into the same east/south space as the map, where each unit represents 3.8 metres. It uses the median above-ground LiDAR height for each footprint. When this is below one metre, it prefers the original model's elevation span if available. It removes residual heights under half a metre and very small slivers. The LiDAR method cannot capture every roof variation or distinguish every local feature such as machinery, vegetation and antennas.

The inventory replaces earlier footprints beneath new towers. The generator clips partial overlaps and removes superseded fragments when less than 45% of their original footprint remains. The exterior and courtyard rings are simplified with a 0.047-unit tolerance and snapped to a common 1/64-unit grid. The original geographic footprint determines orientation. Upper stories, window layouts, façades and destruction are game approximations. The survey does not include every recent development.

Fixed-length records store the center of the oriented envelope, centroid offset, width, depth, yaw, height and a pointer into the ring stream. Grouping matching bytes improves gzip compression. The browser decompresses the local data once. The `buildingInfo(i)` lookup reads only the fixed fields. The `building(i)` lookup also reads the exterior and courtyards as absolute X/Z pairs. The `nearbyBuildings(x,z,radius)` lookup returns indices by horizontal distance to each oriented center. Packed indices can change after regeneration.

## Landmark models

The game uses original, breakable assemblies in `src/sfDetails.ts`. Their layout follows the public [USGS NAIP imagery service](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer) in the same coordinate frame as the terrain. These are scaled visual approximations. The following sources informed their proportions.

* [Chase Center](https://projects.sfchronicle.com/guides/chase-center/architecture/) uses a circular arena, white ribbon cladding and two glazed entrances. The [engineering overview](https://www.asce.org/publications-and-news/civil-engineering-source/civil-engineering-magazine/issues/magazine-issue/article/2020/12/chase-center-arena-in-san-francisco-excels-above-and-below-ground) describes the plaza and atria.
* [Oracle Park](https://www.mlb.com/giants/ballpark/history) uses an open bowl, outfield arcade and five lighting towers.
* [Salesforce Transit Center](https://pcparch.com/work/salesforce-transit-center) follows the rooftop park and light wells. The [rooftop planning presentation](https://www.tjpa.org/files/2011/06/Transbay-Community-Meeting_Rooftop-Park.pdf) gives the approximate cross section.
* [Sutro Tower](https://www.sutrotower.com/about) uses a 977-foot total height. [SF Planning](https://sfplanning.s3.amazonaws.com/archives/documents/6728-Sutro%20Tower%20DEIR%2008-0517%281%29.pdf#page=42) describes its hourglass proportions and three masts.

## Regeneration

The offline generator needs Python 3.12, NumPy, Shapely and curl. The game needs none of these at runtime. In the project directory use the environment from [the map setup](README.md) and run the command below.

```sh
/tmp/omni-man-geo/bin/python tools/build_buildings.py /tmp/omni-man-buildings --download
```

Omit `--download` to reuse cached source GeoJSON. On a complete import the generator writes `src/sfBuildings.json`. A different database release may require revising the expected row count and inventory IDs.
