# TURNSTONE

A voxel sandbox inside a hollow cube of stone — and every forty seconds the whole hollow **tips a
quarter turn**.

[![Make Minecraft bounty](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/c/make-minecraft-01)
[![Rank](https://make.fun/badge/make-minecraft-01/OpitMedia/turnstone/rank.svg)](https://make.fun/c/make-minecraft-01)
[![Reward](https://make.fun/badge/make-minecraft-01/OpitMedia/turnstone/reward.svg)](https://make.fun/c/make-minecraft-01)

Built with Freebuff for [make.fun](https://make.fun)'s *Make Minecraft (with a twist!)* bounty.

## The twist

Floor becomes wall, wall becomes ceiling. Gravity follows the turn at once, the gravel pours into
new piles, and the cinder you were walking toward is suddenly overhead. A build that was a bridge is
now a shelf; a shaft that went down now goes sideways. **A good build is one that works in all four
orientations**, so you build pockets, ledges and stairs rather than corridors.

## The run

Eight **Cinders** are buried in the six walls, each at the end of a short burrow you can see glowing
from across the hollow. Your **lantern is already burning down**: mining eats time, every cinder
adds light, gravel that lands on you costs it. Find all eight, and the **Heart** at the exact centre
of the hollow wakes — then build your way out to it and touch it before the light dies.

- Score: cinders × 250, blocks mined × 3, turns survived × 60, light left × 4, plus 1,200 for waking the Heart.
- Lose: the lantern runs out.
- Restart: `R`, or the button on the end card.

## Controls

| | |
|---|---|
| `WASD` | walk |
| `Space` | jump (jump onto a placed block to climb) |
| Mouse | look (click to capture the pointer) |
| Left click | mine, hold to break |
| Right click | place the selected block |
| `1`–`5` | pick plinth / soil / rock / gravel / glowmoss |
| `E` | wake the Heart once you are beside it |
| `R` | new hollow |
| `Esc` | pause |

## Play it

The game is static files under `game/` with no build step and no network request — every texture is
painted at load, every sound is synthesised.

```sh
node serve.ts          # http://localhost:8080
```

## Hand-in

`main.ts` copies `game/` and `screenshots/` into the output directory and writes `dossier.json` with
make.fun's dossier library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

```
game/index.html        the page, the HUD and the title/end cards
game/src/main.js       boot, input and the loop
game/src/world.js      the voxel grid, chunk dirtying and the aim ray
game/src/worldgen.js   the hollow: six faces of terrain, burrows, cinders, the Heart
game/src/mesher.js     chunk meshing with per-vertex ambient occlusion
game/src/renderer.js   WebGL: atlas, chunks, lighting from the current up, the aim box
game/src/player.js     the body: sweep collision, the view, turning with gravity
game/src/spin.js       the twist: the quarter-turn clock and the roll of the camera
game/src/avalanche.js  loose gravel falling along the current down
game/src/game.js       the rules: cinders, fuel, the Heart, win and lose
game/src/atlas.js      every texture, painted procedurally
game/src/audio.js      every sound, synthesised with Web Audio
tools/sim.mjs          headless gameplay checks
tools/shot.mjs         the screenshot driver used by the CI workflow
```

MIT licensed.
