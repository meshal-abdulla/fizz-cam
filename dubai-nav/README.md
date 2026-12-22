# Dubai 3D navigation

A lifelike 3D driving map of Dubai that runs in the browser, inspired by the Reality View in Tesla FSD v15.

- **Real city**: about 220,000 building footprints, the routable street network, bridges, the Metro and Palm monorail, from the Palm and Dubai Marina to Deira and DXB Airport (about 32 x 27 km).
- **Opening trip**: from the courtyard of Wafi Mall, past Raffles, over Al Garhoud Bridge to DXB Terminal 3 (9.6 km).
- **Wafi**: Raffles Dubai, The Obelisk, both roof pyramids, granite obelisks, seated and standing pharaohs, jackals, queens and wall reliefs, Khan Murjan's gateway, cream paving, flower beds, cycads and yellow-and-black kerbs, modelled in `js/wafi.js` after photographs.
- **Airport**: Concourses A, B and C, the gate bridges and the control tower, modelled in `js/airport.js`. The camera glances at them in passing (can be switched off).
- **Along the way**: the Pharaohs' Club car park under the Pyramids building at Wafi, shaded parking after the tennis courts (`js/parking.js`), the Mövenpick Grand Al Bustan and the Emirates Group headquarters (`js/garhoud.js`), raised pavements on both sides of every street (`js/kerbs.js`).
- **FM radio** (`js/radio.js`): 15 UAE stations at their Dubai frequencies, with dial, station keys, list, volume and lock-screen controls. Sound comes from the stations' own live streams, softened while the voice speaks. An artifact page may not play sound from other sites, so there each station offers a link to its own player; served from an ordinary web address, the radio plays in the app.
- **Clear view**: the eye button hides any item on its own, or everything at once. Tap the view or press `H` to bring it back.
- **Your car**: a grey Lexus LX 600 with the full-width rear light bar and plate Dubai Q 89990.
- **Traffic**: cars follow, yield, stop at red lights and never overlap. Your car stops at red too (`js/signals.js`).
- **Views**: Reality (chase camera), Map (3D aerial, tap anywhere to drive there), Calm (speed and next turn only).
- **Navigation**: search about 6,900 places and every named street, turn-by-turn directions, speed limits, arrival time, voice guidance, rerouting.
- **Light**: day, sunset, night.

## Run it
Serve this folder over HTTP and open it, e.g. `python3 -m http.server` here, then http://localhost:8000. It needs WebGL 2. Live GPS needs HTTPS (or localhost) and appears as an arrow in the trip bar.

Keys: `1` `2` `3` views, `/` search, space pause, arrows and `+` `-` in Map. Drag to look around; right-drag or two fingers rotates the map.

## What is real and what is estimated
- Footprints, streets, names, one-way rules and most turn restrictions are real data. Where no speed limit is recorded, a typical one for the road type is used.
- Only about 18,000 of the buildings have a recorded height or floor count. The rest are estimated from size, land use and neighbours. Facades are procedural, not photographs.
- Lane counts are estimated from road class and spacing. Tunnels are drawn at ground level.
- Burj Khalifa, Burj Al Arab, Museum of the Future, Dubai Frame, Cayan Tower, Ain Dubai, Wafi and the airport concourses are modelled by hand.
- At Wafi, the pyramids, tower and hotel were placed by matching a hotel photograph to the map. The statues were placed by eye from photographs, so their exact spots, sizes and carvings are approximate. A few that would have stood in a traffic lane are left out.
- The concourses follow their mapped footprints; their height, the control tower's position and the low buildings in front of them are estimates. The obelisk's place and height on the Wafi roundabout come from a hotel photograph; its pedestal, the shade of gold and the court netting are approximations.
- Road and bridge heights are estimated.
- Khan Murjan's front follows its reflection in a photograph of the mall door, so its carving and height are approximate, and so is the low walled court behind it. Bed outlines and plant positions are estimates.
- The shaded parking follows the mapped service road; the number and layout of bays are estimates. At the Emirates headquarters, which end carries which sign was inferred from photographs. Heights of the Emirates car parks are estimates.
- The Pharaohs' Club car park follows a description by someone who knows it (open side, gates at the way in and out, one row on each side). Its length, bay count, columns, signs and colours are estimates.
- Radio: the ARN stations' streams (Tag, Dubai 92, Shoma, Hit, Al Arabiya, Al Khaleejiya, City, Dubai Eye, Virgin) and Channel 4's were read from the stations' own player pages in December 2026; Emarat FM's frequency from admn.ae. The streams of Emarat FM, Sharjah Radio, Quran Radio, Big and Luv come from the public Radio Browser directory and delivered audio when tested. The nine ARN stream addresses were accepted by the server but not listened to. Channel 4's address refused the test. Stations without a stream that could be confirmed are left out.
- Traffic is simulated: a car that is stuck edges past, backs up or takes another way, and is only ever removed out of sight. Signal positions are mapped; their timing is invented. This is a demo: do not rely on it for driving.

## Rebuild the data
In an empty folder: `python3 fetch_overture.py`, `python3 build_city.py <this folder>/data`, `python3 build_ground.py <this folder>/data` (all in `tools/`; needs pyarrow, shapely, numpy, rasterio, pillow, requests).

## Credits
Map data © OpenStreetMap contributors (ODbL) and Microsoft ML Buildings (ODbL), via Overture Maps release 2026-12-16.0. Places from Overture Maps. Ground imagery contains modified Copernicus Sentinel data 2026. Wafi and the Lexus were modelled by eye from photographs on Wikimedia Commons, raffles.com, wafi.com, dubaitravelguide.info, movenpick.accor.com, archgroupintl.com and theemiratesgroup.com; no photographs are included. Rendering with three.js (MIT, `vendor/LICENSE`).
