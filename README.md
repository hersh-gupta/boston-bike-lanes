# Boston bike lane map, 2007–2026

**[Open the map](https://bostonbikenetwork.netlify.app/)**

An interactive 3D map of Boston's bike network, year by year. The taller a lane stands, the more it separates bikes from traffic.

![The map in 2026](docs/preview.jpg)

- **Protected**: a curb, parked cars or a raised lane
- **Flexposts**: plastic posts are the only separation
- **One direction**: only one direction of travel is separated
- **Painted**: plain, buffered and contraflow lanes
- **Off-street paths** (dashed) and **shared streets** for context

Drag, pinch and tilt the map, play or scrub the years, filter by category, choose a neighborhood for its own miles and chart, and select a street for its history. The web address keeps up with the year, view, neighborhood and selected street, so any view can be shared as a link. It works on phones and has light and dark modes.

## Run it locally

There is no build step. Serve the folder over HTTP, because browsers block the data files when the page is opened directly:

    python -m http.server 8000

Then open http://localhost:8000.

## Publish

The live site is on Netlify, which redeploys when `main` changes. It needs no build command, and the publish directory is the repo root.

## Files

| Path | What it is |
|---|---|
| `index.html`, `app.js` | The page. Uses three.js r128 from cdnjs and the Overpass font from Google Fonts. |
| `data/` | What the page loads: network history, streets, buildings, land and water, each lane's miles by neighborhood, and a simplified map of the surrounding towns and their bike lanes |
| `scripts/` | Rebuilds `data/` from the source layers |

## Refresh the data

Needs Node 20 or later. Run in a separate working folder; downloads are cached in `raw/` there.

    node path/to/repo/scripts/fetch.mjs
    node path/to/repo/scripts/build.mjs
    node path/to/repo/scripts/pack.mjs path/to/repo/data
    node path/to/repo/scripts/hoods.mjs path/to/repo/data
    node path/to/repo/scripts/around.mjs path/to/repo/data
    node path/to/repo/scripts/nearby.mjs path/to/repo/data

`build.mjs` cuts the 2026 network into 20 m pieces, matches each piece to the older snapshots by position, bearing and name, and chains the install years into a history. It prints miles by year next to each snapshot's own totals.

Rows in `events` (`data/network.json`) are `[year, class, flag]`:

- **class**: 3 protected, 4 flexposts, 2 one direction, 1 painted, 0 shared street, -1 off-street path
- **year**: 0 means undated
- **flag**: 1 approximate year, 2 lost its separation (placed at 2025, because the city gives no date)

## Limits of the data

- The 2026 network is a City of Boston draft.
- The city dates a lane by its latest change. Older snapshots recover earlier stages back to about 2016; some upgrades before that are missing their earlier stage.
- The barrier type is recorded only for 2026. Earlier years assume the same barrier.
- Most off-street paths have no date and appear in every year.
- Miles are measured along map lines, so a divided road drawn as two lines counts twice.
- Nearby towns' lanes are context only, from MassDOT's inventory for the end of 2025. They are not in any totals, show only for 2025 and 2026, and don't separate flexposts from curbs.
- Lanes are split at the Boston Planning Department's neighborhood boundaries. A street along a boundary counts on one side only.
- For information only, not for route planning.

## Sources

Green for separated and blue for painted follows the city's own [Boston Bicycle Network Map](https://experience.arcgis.com/experience/925eb7fd89c24c5f9c07bcc20ee9ea74/).

City of Boston bike network layers: [2026 draft](https://services.arcgis.com/sFnw0xNflSi8J0uh/arcgis/rest/services/DRAFT_Bike_Network_with_Separation_Material_2026/FeatureServer), [2024](https://data.boston.gov/dataset/existing-bike-network-2024), [2023](https://data.boston.gov/dataset/boston-bicycle-network-2023), [2022](https://data.boston.gov/dataset/existing-bike-network-20221), 2021 and [about 2016](https://gis.boston.gov/arcgis/rest/services/CityServices/BikeNetwork/MapServer). Streets and water: City of Boston. Buildings: Boston Planning Department. Surrounding area: MassDOT roads and town boundaries, MassGIS ponds and rivers.

Nearby towns' bike lanes: MassDOT [Bike Inventory 2025](https://gis.massdot.state.ma.us/arcgis/rest/services/Multimodal/BikeInventoryYearEndFiles/FeatureServer/5).

## License

The code is under the [MIT License](LICENSE). The map data comes from the agencies listed under Sources and keeps their terms.

If you publish a copy, change the site address in the `og:` and `canonical` tags at the top of `index.html`, so shared links show your page and cover image (`docs/cover.png`).
