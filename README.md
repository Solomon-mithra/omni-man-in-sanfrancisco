# Omni-Man in San Francisco

**[Play in your browser](https://solomon-mithra.github.io/omni-man-in-sanfrancisco/)** · [Watch the 20-second promo with sound](https://solomon-mithra.github.io/omni-man-in-sanfrancisco/media/promo.mp4) · [Download the offline game](https://github.com/Solomon-mithra/omni-man-in-sanfrancisco/raw/refs/heads/main/index.html)

[![Omni-Man flies over the bay, smashes through an office and brings down a tower. Click to watch the promo with sound.](media/preview.webp)](https://solomon-mithra.github.io/omni-man-in-sanfrancisco/media/promo.mp4)

Fly as Omni-Man across San Francisco. Pick a window to punch through an office, line up a tower charge, or dive into traffic on the Golden Gate Bridge. Damage stays in the city as you travel. Press **R** to restore it.

## How to play

Open the game in a browser with WebGL 2. Choose **Play** or press **Enter** or **Space** to start at the Bay Bridge. For a quick first hit, press **2** to jump downtown, then click a window. Press **Esc** to pause, resume or exit.

Flight wind follows your speed. Smashing through a building plays separate sounds for the windows, interior walls and collapse. Audio starts on your first click, tap or keypress. Pausing, opening the map or hiding the tab pauses the sound.

| Control | Action |
| --- | --- |
| Click or tap a structure or vehicle | Fly through the selected building or ram a vehicle |
| W, A and D | Fly forward and turn |
| Drag, scroll or pinch | Aim and zoom |
| Shift, S | Boost and brake |
| Space, C | Rise and dive |
| B, V, T | Charge a tower, ram a bridge or target a vehicle |
| E | Release a short-range shockwave |
| M | Open the map. Pick a destination or click anywhere |
| 1 through 8 | Jump to Golden Gate, downtown, Bay Bridge, waterfront, Alcatraz, Twin Peaks, Golden Gate Park or the Mission |
| 9 and 0 | Visit Pier 39 and Oracle Park |
| R, H | Restore the city or hide the controls |

To skip the title screen, open [downtown](https://solomon-mithra.github.io/omni-man-in-sanfrancisco/?place=downtown), the [waterfront](https://solomon-mithra.github.io/omni-man-in-sanfrancisco/?place=waterfront), [Pier 39](https://solomon-mithra.github.io/omni-man-in-sanfrancisco/?place=pier-39) or [Oracle Park](https://solomon-mithra.github.io/omni-man-in-sanfrancisco/?place=oracle-park) directly.

One world unit represents 3.8 metres. Buildings keep their contours and courtyards at close range. Distant blocks use simpler shapes. The base building survey dates to 2010 with updates from the 2018 high-rise inventory. Some newer developments are missing. Façades, interiors behind glass, landmark details and transport are approximations. Vehicle routes loop. The scenery beyond the flight boundary is a backdrop.

## Building impacts

Press **2** to start downtown. Click a window to fly through the building. The camera slows at impact, follows you through the opening and turns back after you clear the far wall. Press **B** for a wider charged strike. Hold **W** or **Shift** to steer your own flight through a wall. Drag to take over the camera or press **S** to brake. Press **R** to restore the city.

Impact speed changes the size of the opening. On survey buildings, the struck wall bends and splits along window bands. Broken pieces retain their original facade materials. Glass splits into smaller shards, heavier cladding tumbles and exposed steel bends. Interior partitions and the exit wall break as you reach them. Damaged survey buildings track missing sections on each floor. A supported building can stay standing. A detached section leans and falls, crushing floors as it descends. Some hits leave a shorter building you can hit again. Hand-built landmarks use connections between individual parts. Heavy debris can land on rooftops and strike traffic.

During a flythrough, desks, chairs, monitors and lounge furniture detach from the rooms you hit. Watch the exit as the camera turns back. Furniture tumbles out with pieces of the interior walls, glass and cladding. Larger objects bounce off the ground or roofs before they disappear.

This is a real-time game approximation. Floor support and crushing use simplified rules. The renderer limits active fragments, dust and settled rubble to keep the city playable. The game tracks up to 640 detached panels and 112 airborne furnishings at once. Partitions are procedural, and fragments can collide with the ground, surveyed rooftops and traffic. Fragment-to-fragment collisions are omitted.

## Character views

Use [Model](https://solomon-mithra.github.io/omni-man-in-sanfrancisco/?view=body) → [Six views](https://solomon-mithra.github.io/omni-man-in-sanfrancisco/?view=sides) for a static orthographic inspection. Click an angle or press 1 to 6 to enlarge it. Press 0 for the grid or Escape for orbit. Turn on Show cape to inspect the drape.

Model, Face and Fists support orbit and zoom. Flight cycles through flight poses. These inspection views are available through direct links only.

## Run locally

Open the downloaded `index.html` directly in a browser. The map, graphics, game code and sound effects are all in that file.

To work on the game, use Node.js 24 and npm. Start the development server from the repository root.

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5187
```

Open [the local game](http://127.0.0.1:5187/). Edit [src/index.html](src/index.html) and the TypeScript and CSS files in [src](src/).

Run `npm test` to check character geometry, city damage, flight controls, fast travel and reset. Run `npm run build` to type-check the source and regenerate the standalone `index.html` and the local `Omni-Man.html` copy. GitHub Pages serves the repository root on `main`. Commit the rebuilt `index.html` with game changes.

## Map and credits

This independent fan game uses Three.js, surveyed building footprints, measured heights, street centerlines and aerial imagery. See [map sources and generation instructions](tools/README.md) for the geographic data, credits and limitations.
