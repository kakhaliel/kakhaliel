# Legend of Iram: playable prototype

First playable slice of the game: one knight in the Anbara outskirts, fighting giant sand scorpions.
It runs in any modern browser, on phones (touch) and computers (keyboard).

## What is in it

- Isometric desert map (34 × 34 tiles) with a caravan road, palms and rocks you collide with.
- The male knight: walk, sword attack, spin attack, dash (dodges hits) and health potions.
- Seven scorpions (levels 1 to 3) that wander, chase, telegraph their sting and respawn.
- XP, levels (more HP and damage each level), death and respawn.
- HUD: portrait, HP and XP bars, minimap, joystick and skill buttons with cooldowns.
- Progress is kept in the browser (localStorage) between visits.

Not in it yet: multiplayer, other classes, gear, the city, sounds.

## Controls

| Action | Phone | Computer |
| --- | --- | --- |
| Move | Joystick on the left half of the screen | WASD or arrow keys |
| Attack | Sword button, or tap the right side | Space or J |
| Spin | Circle button | K |
| Dash | Double arrow button | L |
| Potion | Red flask button | H |

## Run it locally

No build step. Serve this folder with any static server and open it:

```
cd legend-of-iram/prototype
python3 -m http.server 8000
# open http://localhost:8000
```

## Files

- `index.html`: page shell; loads Phaser and `src/main.js`.
- `src/main.js`: boot, asset loading and the title screen.
- `src/world.js`: map, props, collisions, spawning and the game loop.
- `src/player.js`, `src/scorpion.js`: the knight and the enemy.
- `src/hud.js`: on-screen interface and touch controls.
- `src/fx.js`: damage numbers, slashes and particles.
- `src/config.js`: tuning numbers and isometric math.
- `assets/`: game-sized WebP versions of the art in `../concept`.
- `lib/`: Phaser 3.80.1 (MIT license, see `lib/PHASER-LICENSE.md`).
