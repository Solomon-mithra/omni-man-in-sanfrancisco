# San Francisco waterfront

The map adds 147 breakable groups made from 4,310 oriented boxes. Pier 39 has separate shops, an overlook, marina fingers and sea-lion floats. The northeast waterfront includes the Pier 27 cruise terminal, the Exploratorium sheds and crossings, a wharf under the Ferry Building, ferry berths, promenades and viewing piers. The southern section extends past the Bay Bridge to South Beach Harbor and the industrial waterfront.

## Geographic references

The deck endpoints and widths in `src/sfPiers.ts` follow measurements on the public [USGS NAIP imagery service](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer). Local X grows east and Z grows south. The map uses an approximate conversion of 3.8 metres per world unit. The [Port of San Francisco pier map](https://www.sfport.com/sites/default/files/Planning/Piers_RFI_Map.pdf) and [waterfront overview](https://www.sfport.com/sites/default/files/Walkshops.pdf) informed the sequence of terminals. The [Port visitor guide](https://www.sfport.com/visit/getting-around) describes the ferry gates and numbering. The layout leaves the former Shed C area open after the [2020 fire at Pier 45](https://www.sfport.com/media/7032/download#page=8).

The grouped piers replace 152 records from the [DataSF footprints](https://data.sf.gov/Geographic-Locations-and-Boundaries/Building-Footprints/ynuv-fyni), including 76 whose centers land at water level on the coarser terrain grid. See [Building data](BUILDINGS.md) for survey dates and processing. Individual sheds, deck construction, the positions of boats and the number of pilings are visual approximations. The independent game assemblies do not describe engineering load paths or current berth occupancy.

## Structural checks

Run the following command in the project directory.

```sh
node tools/check_piers.mjs
```

The check verifies that every assembly has finite dimensions, positive physical sizes and a pile, base or hull reaching the water plane. It confirms the 4,500-part budget and looks up every municipal footprint centered at water level. Of those, 73 have direct support beneath the former centroid of their oriented rectangle. For the three composite footprints that straddle open channels, the check verifies support at polygon vertices on both sides. This preserves open water between adjacent sheds.
