# Forge

Training and food, with as little typing as possible. It opens on today's workout with your weights filled in, and one tap logs a set. It works offline, and your data stays on your device.

Live at https://forge-steel-seven.vercel.app. Every push to `main` publishes.

## What is in it

- **Train:** today's workout, filled in from last time. Reps climb first, then weight. Exercises rotate every four weeks, and any of them can be swapped for today or for good.
- **Progress:** a 3D body that shows which muscles need rest, your PRs, sets per muscle and history. Add PRs you already have and your starting weights follow them.
- **Food:** calories, macros and real meals. Enter a budget in rupees and it picks the foods that reach your protein.
- **Settings:** plan, training days, backup and restore.

## Design

True black everywhere for OLED screens, hairlines instead of cards, one typeface (Archivo). White is the only accent. Colour always means something: green is done or a record, amber is recovering, red needs rest or is wrong. No pop-ups, points or ranks.

## Run it

Needs Node.js 22.12 or newer.

```sh
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run build` | Typechecks, then builds to `dist/` |
| `npm test` | Unit tests for the engine |
| `node tests/ui.check.mjs` | Real-browser check of the build at 390px and desktop (needs Playwright) |
| `npm run data:exercises` | Rebuilds the exercise data from its source |

## How it is built

- `src/engine`: plain TypeScript with no interface code. Plans, rotation, overload, swaps, records, recovery, macros and the meal planner.
- `src/three`: the rig, inverse kinematics and ten lift animations. Loaded only when needed.
- `src/store`: Zustand state saved to IndexedDB, plus backup and restore.
- `src/pages`, `src/ui`: React and Tailwind.

Sources and licences are in [ASSETS.md](ASSETS.md). Forge gives general training information, not medical advice.
