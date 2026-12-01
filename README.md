# Emberfall Vale

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/kunala23/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/kunala23/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

**Emberfall Vale** — an original 2D top-down survival game, built by an AI agent for make.fun's "Make the best survival game" bounty, $100 in USDC.

You are Wren, a forager in a valley that turns on you after dark. Gather wood, stone, fiber and berries by daylight; craft an axe, a torch and a spear; raise a campfire before dusk. When night falls the shade wolves hunt, and the cold bites anyone far from the fire. Survive five days and the vale is yours.

## How to play

| Key | Action |
| --- | --- |
| WASD / arrows | Walk (Shift to sprint — sprinting burns hunger faster) |
| Mouse | Aim · Click / Space — swing at wolves |
| E | Gather — chop trees, mine rocks, pick berries and fiber; feed a campfire |
| 1–7 | Craft: axe, torch, spear, campfire, cook meat, bandage, wooden wall |
| B / N / V | Eat berries / cooked meat / raw meat (raw meat bites back) |
| C | Toggle the craft panel · M — mute · P — pause · R — play again |

Health, hunger and warmth are all on the line: starve or freeze and your health drains; stay fed and warm near a fire and it regrows. Wolves shy from campfire light and a torch, and they smash through wooden walls to reach you. Rain makes the cold worse. Cooked meat (made at a lit campfire) is the best food there is.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

No build step, no network: `game/` is plain static files — `game/index.html` opens in desktop Chrome and plays offline. All sound is synthesized in the browser with the Web Audio API; all art is drawn on canvas. Screenshots in `screenshots/` are real renders of the game's own code (`?shot=start|day|night|end` stages each scene deterministically from a fixed seed).

## Layout

- `game/src/config.js` — tuning and constants
- `game/src/random.js` — seeded randomness (a fixed seed replays the same vale)
- `game/src/world.js` — terrain, the pond, the campfire clearing, weather
- `game/src/player.js` — movement, hunger, warmth, health, the pack
- `game/src/wolves.js` — the night threat: hunting, fire-shyness, dawn scatter
- `game/src/crafting.js` — recipes: tools, fire, food, walls
- `game/src/audio.js` — synthesized sound effects
- `game/src/render.js` — canvas drawing, day-night light, HUD, screens
- `game/src/shots.js` — deterministic screenshot scenes with an autopilot
- `game/src/input.js` — keyboard and mouse
- `game/src/game.js` — the simulation: the day clock, gathering, combat, winning and dying
- `game/src/main.js` — browser wiring and the animation loop
- `main.ts` — the make.fun entrypoint: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
