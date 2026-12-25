# Bike Jikiaze

## Run it
The game needs a small local web server; opening index.html directly will not work.

    cd bike-jikiaze
    python3 -m http.server 8000

Then open http://localhost:8000. It works offline; only the web font needs a connection.

## What is where
- `assets/people` - people: textures (.webp) and packed models and animations (.json)
- `assets/props` - trees, plants, street props: textures and packed models
- `assets/tex` - brick, ground, shop interiors, sky
- `js` - this game: `data.js` (map layout and businesses), `terrain.js` (heights), `world.js` (buildings), `life.js` (people, dogs, cars), `game.js` (main loop)
- `lib` - renderer, plus bike and car models written as code (`lib/models`)
- `vendor` - three.js, fflate and meshoptimizer (all MIT)

The .json model files are compressed in this game's own format. They are not .glb or .fbx, so Blender will not open them; `lib/worldfile.js` shows how they are unpacked.

## Licences
- Renderer and models from drcollect/bike-lisbon: MIT, see `lib/LICENSE.txt`
- Other sources: see `lib/THIRD_PARTY.txt`. People are Microsoft Rocketbox (MIT); surfaces and trees are from Poly Haven and ambientCG (CC0)
- Map layout and business names: (c) OpenStreetMap contributors, ODbL. Keep this credit if you share the game
- Heights: NASA SRTM, through Open Topo Data
