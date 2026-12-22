# Dubai 3D navigation

A lifelike 3D driving map of Dubai that runs in the browser, inspired by the Reality View in Tesla FSD v15.

- **Real city**: 134,000 building footprints, 77,000 routable road segments, bridges, the Metro and Palm monorail, from Downtown and Zabeel to Dubai Marina and the Palm (about 23 x 23 km).
- **Views**: Reality (chase camera), Map (3D aerial, tap anywhere to drive there), Calm (speed and next turn only).
- **Navigation**: search about 5,000 places and every named street, turn-by-turn directions, speed limits, arrival time, voice guidance, rerouting.
- **Light**: day, sunset, night.

## Run it
Serve this folder over HTTP and open it, e.g. `python3 -m http.server` here, then http://localhost:8000. It needs WebGL 2. Live GPS needs HTTPS (or localhost) and appears as an arrow in the trip bar.

Keys: `1` `2` `3` views, `/` search, space pause, arrows and `+` `-` in Map. Drag to look around; right-drag or two fingers rotates the map.

## What is real and what is estimated
- Footprints, streets, names, one-way rules and most turn restrictions are real data. Where no speed limit is recorded, a typical one for the road type is used.
- Only about 11,000 buildings have a recorded height or floor count. The rest are estimated from size, land use and neighbours. Facades are procedural, not photographs.
- Lane counts are estimated from road class and spacing. Tunnels are drawn at ground level.
- Burj Khalifa, Burj Al Arab, Museum of the Future, Dubai Frame, Cayan Tower and Ain Dubai are modelled by hand.
- Traffic is simulated, and signals do not stop cars. This is a demo: do not rely on it for driving.

## Rebuild the data
In an empty folder: `python3 fetch_overture.py`, `python3 build_city.py <this folder>/data`, `python3 build_ground.py <this folder>/data` (all in `tools/`; needs pyarrow, shapely, numpy, rasterio, pillow, requests).

## Credits
Map data © OpenStreetMap contributors (ODbL) and Microsoft ML Buildings (ODbL), via Overture Maps release 2026-12-16.0. Places from Overture Maps. Ground imagery contains modified Copernicus Sentinel data 2026. Rendering with three.js (MIT, `vendor/LICENSE`).
