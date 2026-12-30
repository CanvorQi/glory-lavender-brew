# Glory Lavender Brew

A cozy 3D cafe game for the browser: grow herbs, brew tea, serve the town. Plain HTML, CSS and JavaScript with three.js; no build step.

## Run locally

    node tools/serve.mjs

Then open http://localhost:8080 (opening index.html as a file does not work, browsers block modules there).

## Publish on GitHub Pages

Push the contents of this folder to a repository, then choose Settings > Pages > Deploy from a branch > main > / (root).

After changing a model, sound, font or vendor file, raise `ASSETS_VERSION` in `sw.js`. Code changes need nothing.

## Credits

- "Monkeys Spinning Monkeys" by Kevin MacLeod (https://incompetech.com), licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Changes: re-encoded as MP3 and loudness adjusted.
- Footsteps: Sadiquecat, CC0.

## Layout

- `js/data.js` items, recipes, quests, furniture, townsfolk
- `js/state.js` game rules and saving; `tools/test.mjs` tests them
- `js/flora.js` trees, plants, grass, ground and surface textures, generated in code (ported from Fairy Passions)
- `js/world.js`, `cafe.js`, `actors.js`, `nav.js` 3D world, cafe and build mode, characters, path finding
- `js/ui.js`, `main.js` panels, input and game loop
- `js/audio.js` music, ambience and sound effects; recordings are in `audio/`
- `data/*.json` conversations
- `tools/convert_models.py`, `optimize_models.mjs` FBX to GLB conversion (Blender)
