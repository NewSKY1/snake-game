# Snake Arena

A canvas snake game with AI rivals, written in vanilla JavaScript (ES modules) with no libraries and no audio files.

## Run it

ES modules don't load from `file://`, so serve the folder:

```bash
npm start            # then open http://localhost:5173
```

Or, in VS Code, right-click `index.html` and choose **Open with Live Server**.

## Project structure

```
snake game/
├── index.html          page markup: HUD, board, menus, arrow buttons
├── css/style.css       all styling
├── js/
│   ├── main.js         entry point: wires everything together, main loop
│   ├── config.js       every tunable number: difficulties, food, power-ups, boss, skins
│   ├── game.js         rules: ticks, collisions, lives, scoring, power-ups, arena
│   ├── ai.js           enemy decision making
│   ├── render.js       canvas drawing
│   ├── ui.js           HUD, screens, kill feed, leaderboard, skin picker
│   ├── input.js        keyboard, swipe, on-screen arrows
│   ├── audio.js        Web Audio sound effects
│   ├── storage.js      localStorage: settings, top-5 lists, skin unlocks
│   ├── effects.js      particles and floating text
│   ├── state.js        shared state + snake factory
│   ├── events.js       tiny event bus (game -> UI)
│   └── utils.js        directions, bounds, helpers
├── assets/favicon.svg
├── server.js           zero-dependency static server used by `npm start`
└── snake_backup.html   the single-file version before the refactor
```

## Rules

- Steer with arrow keys / WASD, swipe, or the on-screen arrows (shown on touch screens and narrow windows).
- You have 3 lives. Each life starts with a 3-2-1 countdown.
- Bite an enemy's dashed tail to kill it. Hitting a head, a body, a wall or yourself costs a life.
- Food: green +1, yellow +3, red +5, gold star +10. You grow by the points eaten.
- Combo: eat 3+ foods with less than 3 seconds between each one for ×2 score.
- Difficulty multiplies the score: Easy ×1, Medium ×2, Hard ×3.

### Power-ups

| Icon | Effect |
| --- | --- |
| ⚡ Speed | You move faster for 5 s |
| 🛡️ Shield | Absorbs one lethal hit, including walls |
| 🧲 Magnet | Pulls nearby food toward you for 6 s |
| 🐢 Slow AI | All enemies move at half speed for 5 s |

### Modes

- **Shrinking arena** (toggle on the start screen): walls close in by one cell every 12 s, enemies don't respawn. Kill or outlast every rival to win.
- **Boss (Hard):** Titan 👑 is a long, slow snake. It takes 3 tail bites to kill. Each bite tears off part of its tail, and it drops a big pile of food when it dies.

### Skins

Unlocked by your best single-game score: Ember (500), Tiger (1000), Aurora (2000).
