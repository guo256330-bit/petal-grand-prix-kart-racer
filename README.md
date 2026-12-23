# petal-grand-prix-kart-racer

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/guo256330-bit/petal-grand-prix-kart-racer/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/guo256330-bit/petal-grand-prix-kart-racer/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Petal Grand Prix** — an original top-down kart racer. Eight karts line up
on a two-column grid under the start gantry, and you start sixth: three laps
of the blossom-lined Blossom Loop against seven AI rivals who hunt the
racing line, jostle for position and use their own items. Drive through
glowing ? crates to draw a TURBO boost, a SHIELD bubble or a PEEL to drop
behind you, hit the teal chevron boost pads, stay off the slow grass, and
cross the checkered line first. Live position and lap counter, race clock
with best lap, item slot, speedometer and a minimap with every kart on it —
plus countdown lights, final-lap banner, confetti and a full results table.
Canvas-drawn circuit, karts and grandstand, synthesized engine and item
sounds — no images, no fonts, no library, no network requests: fully
offline in a desktop browser.

Controls: ↑↓←→ or WASD to drive, E / Space use item, P pause, R restart,
M mute, Enter / click to start and race again.

## Run it

```sh
node serve.ts   # then open the printed URL, or just open game/index.html
node tests/kart.test.mjs
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` + `game/src/` — the game (`track.js` the sampled
  centerline circuit, `race.js` kart physics, rival AI, items and laps,
  `render.js` circuit, karts and HUD, `audio.js` WebAudio synth,
  `main.js` input, loop and screenshot scenes, `style.css` page shell)
- `main.ts` — hand-in entrypoint; copies `game/` and `screenshots/` out
  and writes `dossier.json` with the vendored make.fun library
- `vendor/makefun-game.ts` — the kit library, unchanged
- `screenshots/` — four 1280×720 renders of the game
- `tests/kart.test.mjs` — automated tests, including a full autopilot race

---

<sub>Entered on [make.fun](https://make.fun/?ref=rwjq3143&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
