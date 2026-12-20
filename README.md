# Rip-Tide

An ocean hoverboard racing game. The first runnable prototype is the Midnight Reef 3D map inspector.

## Run Midnight Reef

Use Node.js 22.18+ or 24+ and npm. From this folder, run

```sh
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173/) in a WebGL 2 browser. After initial setup only `npm run dev` is needed. Stop with Ctrl+C.

Drag to look, use WASD to fly and Q/E to descend or climb. Hold Shift to boost, scroll to change speed and click the minimap to jump. On touch devices drag to look, use the on-screen stick to move and the buttons to climb, descend and boost. Pinch to zoom a model. Portrait and landscape both work.

- Press 1 for free flight, 2 for the map, 3 for Rider, 4 to dive 5 to preview the lap, 6 for the buoy preview and 7 for Olive-07. In Rider, drag to steer and use WASD to move. Rope-linked floats mark the open-water edges and the banks define the narrow channels. Move or drag during the lap preview to take over in Rider mode.
- The top-right minimap shows the full lap. T toggles the route guide on the water, R resets the view, H hides the interface and F toggles fullscreen.
- The route lives in `src/course.ts`. `src/track.ts` fits an up-to-80 m riding corridor to the banks and `src/boundary.ts` draws the linked floats. Island footprints and water are in `src/ocean.ts`. Scenery is in `src/reef.ts`. Camera and interface logic live in `src/main.ts`.
- Run `npm run build` to type-check and bundle. `npm test` checks the lap centreline, corridor and shoreline clearance at multiple heights, and rider movement against both edges.

## Views
Add `?view=` to the address, or use the dropdown at the top. Everything is built in Three.js code in the comic-funk-verse style.

| View | What it shows |
|---|---|
| (none) | Midnight Reef map: free flight, map, rider, dive and lap preview |
| `olive` | Olive-07 hoverboard (final) |
| `scarab` | Scarab hoverboard |
| `stingray` | Stingray hoverboard with the moving tail |
| `buoy` | Channel buoy |
| `board`, `board-stock` | Old Olive-07 versions, hidden from the dropdown |

`water-lab.html` is the water physics lab page.

## Assets
- Board code is in `src/boards/`. Reference sheets, concept art and render views are in the Rip-Tide vault.

## Concept
- **Race:** riders compete on hoverboards across a variety of maps.
- **Combat:** shoot other players to slow them down or knock them out.
- **Boosters:** pick up power-ups on the track while racing.
- **Physics:** movement, drifting, collisions and jumps follow real physics, with animations to match.

## Roadmap
- Playable web build
- Online multiplayer
- Multiple maps and tracks

## Documentation
Game logic, character design, level design and art are documented in Obsidian (learningVault), one note per task workflow.

## Status
The inspector uses Three.js, TypeScript and Vite. Terrain, animated water and the lap are provisional. Free flight passes through scenery. Board physics, race rules and multiplayer are future work.
