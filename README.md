# 3RDCLIPS — Color Gravity Puzzle  (v2)

A flat 2D anime arcade puzzle game in plain HTML5 Canvas + JavaScript. No install, no internet.

## Launch (Windows)
Double-click **`launch.bat`** (or `index.html`).

## What's new in v2
- **20 stages** (5 original + 15 new, every one proven solvable by a built-in solver) with a stage-select screen, stars and unlocks.
- **New tiles:** cracked orange floor (vanishes after you leave it), twin portals (A to A, B to B), gold coins riding on tiles.
- **Move limit** on every stage (par + a little slack). Beat par for 3 stars.
- **Money:** earn it from stage clears, stars, gold coins and a collector bonus (collect every coin).
- **Power Shop:** spend money on powers that make stages easier. Prices are in `save.js`.

| Power | Key | What it does |
|---|---|---|
| Hint | H | Shows the next move of the shortest route (free if no route exists) |
| Rewind | Z | Undo your last move (one free per stage) |
| +5 Moves | M | Adds 5 hops to the move limit |
| Leap | L | Next hop jumps 2 tiles in a line over gaps/walls |
| Bridge | B | Lay a floor tile on an adjacent gap |
| Extra Chance | — | Revive after running out of moves or getting stuck (+5 moves; rewinds 3 if stuck) |
| Double Coins | — | Doubles the money from your next stage clear (used automatically) |

Progress, money and powers are saved in the browser (localStorage). **RESET SAVE** on the menu wipes it.

## Controls
Move: Arrow Keys / WASD / click an adjacent tile. Restart: R. Menu/back: Esc.
With Leap/Bridge armed, press a direction (or click the target tile).

## Recording Mode (unchanged)
The 45-second 1080x1920 seamless loop and the **DOWNLOAD 45s VIDEO (.WEBM)** button work exactly as before, and the scripted loop is still verified frame-exact.

## Editing levels
`levels.js` — each level has `grid`, `par`, `slack` (move limit = par + slack).
Legend: `S` start, `E` exit, `#` floor, `B` blue, `P` pink, `Y` yellow, `W` wall, `.` gap, `X` cracked floor, `T`/`U` portal pairs. Lowercase `c b p y x t u` = same tile with a gold coin.

Dev tools (need Node.js): `node tools/test-basic.js` prints every level's par and checks the recording loop.
`tools/gen-level.js` + `tools/build-levels.js` are the level search / par / coin placement scripts used to make stages 6-20.
Open `index.html?test=1` in a browser to run the same self-checks on-page.
