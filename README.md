# EMBERFALL TACTICS — 6 wardens, 5 classes, 8 missions, 7 terrains, 3 enemy doctrines

![license: MIT](https://img.shields.io/badge/license-MIT-green)
![make.fun entry](https://img.shields.io/badge/make.fun-tactics%20game-blue)
![javascript](https://img.shields.io/badge/javascript-ES%20modules-yellow)

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/mizuseii/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/mizuseii/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Entered in the [make.fun best turn-based tactics game bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

A complete turn-based tactics campaign in the browser. Lead six wardens —
two Blades, an Archer, a Lancer, a Pyre mage and a Mender — through eight
handcrafted missions: rout ash-bands, defend Ember Shrines against the
dark, run the Dawn Gates under hunter packs, and finally slay **Vhal, the
Ember Tyrant**.

![Mid-battle: movement range, target brackets, combat forecast and HUD](screenshots/1-cover.jpg)

## Play

Serve the `game/` folder with any static server and open it in desktop Chrome:

```sh
python3 -m http.server -d game 8080
# then open http://localhost:8080
```

No build step, no dependencies, no network requests, no external assets —
every sprite is drawn with canvas shapes and every sound is synthesised with
WebAudio. Progress (unlocked missions, stars, drafted upgrades) auto-saves
to `localStorage`.

Optional URL parameters: `?seed=12345` for a reproducible battle,
`?demo=cover|menu|missions|victory|help` to stage a scene.

## How it plays

- **Your turn:** click a warden, click a blue tile to move (terrain costs
  apply; entering an enemy zone of control stops you), then click a red
  bracket to attack. Hovering a target shows the full **combat forecast** —
  hit %, damage, crit, and the counterattack you are about to eat.
- **5 classes, 5 abilities** (3-round cooldowns): Shieldwall, Ember Volley,
  Second Wind, Ignite, Greater Mend. Mira the Mender heals instead of
  attacking when you click a wounded ally.
- **7 terrains:** Ember Plain, Ashwood (cover −20 hit, cost 2), High Crag
  (cover, +1 range for shooters), Blackwater and Ruin Wall (impassable;
  walls block shots), Ember Shrine, Dawn Gate.
- **Combat truths:** flanking grants +15 hit and +2 damage; defenders
  counter at 70% strength; Archers cannot shoot adjacent foes; the Lancer
  charges +4 after moving 3+ tiles; the Pyre splashes; hexers slow; fire
  burns 4/round; shields absorb.
- **3 enemy doctrines** that genuinely change how the AI scores every
  reachable tile and target: **AGGRESSIVE** charges the nearest warden,
  **DEFENSIVE** holds the shrine and only engages in reach, **HUNTER**
  flanks for the Mender and the wounded, then retreats to cover when hurt.
  Enemies focus wounded targets, seek cover and crags, secure kills, and
  strike the shrine itself in defence missions.
- **8 missions, 4 objective kinds** (rout / defend N rounds / get wardens
  through the gate / kill the boss), star ratings (win · lose nobody ·
  beat par), and a **1-of-3 upgrade draft** after every victory that stacks
  for the whole campaign.
- **Screens:** title, mission select with locks and stars, help overlay,
  pause, victory/defeat with full battle statistics, upgrade draft,
  campaign-complete finale.
- **Polish:** painterly canvas battlefield with per-mission skies, animated
  movement along paths, lunges, arrows and fireballs, particles, floating
  damage numbers, screen shake on crits, phase banners, a turn-order rail,
  a combat log, and a synthesised soundscape (select, move, bow, fire, hit,
  crit, heal, death, victory jingle).

## Controls

| Input | Action |
| --- | --- |
| Mouse | Select warden, move, attack, buttons |
| Arrows / WASD | Move cursor |
| Enter / Space | Confirm tile |
| Tab | Next ready warden |
| Q | Selected warden's ability |
| X | Wait |
| E | End turn |
| Esc | Cancel / pause |
| H | Help |
| M | Mute |

## Screenshots

| | |
| --- | --- |
| ![Title screen](screenshots/2-menu.jpg) | ![Mission select](screenshots/3-missions.jpg) |
| ![Victory over Vhal](screenshots/4-victory.jpg) | |

## Layout

```
main.ts                 entry program: copies game/ + screenshots/, writes dossier.json
vendor/makefun-game.ts  vendored make.fun dossier library (unchanged)
game/index.html         page shell
game/style.css          stage styling
game/js/data.js         terrains, classes, enemies, doctrines, 8 missions, upgrades
game/js/state.js        game state, seeded RNG, save, mission setup, win/lose
game/js/path.js         Dijkstra movement, zone of control, ranges, line of sight
game/js/combat.js       forecasts, attacks, counters, splash, abilities, FX
game/js/ai.js           enemy phase and the 3 doctrines
game/js/render.js       battlefield painting: terrain, units, highlights, particles
game/js/ui.js           screens and HUD
game/js/input.js        mouse/keyboard and the player's turn
game/js/audio.js        WebAudio-synthesised sound
game/js/main.js         boot, render loop, demo staging, test handle
screenshots/            1-cover.jpg (cover), 2-menu.jpg, 3-missions.jpg, 4-victory.jpg
shots.json              screenshot names and the queries that stage them
```

## Entry program

```sh
mkdir -p /tmp/out && MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts
```

copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` under the scorer's caps (text 163840 bytes, ≤4 screenshots
of ≤262144 bytes, game tree ≤993 files / ≤50331648 bytes / paths ≤1000).

## License

MIT — see [LICENSE](LICENSE).
