# FORGE

A minimal-input training and nutrition RPG. It opens on today's quest with your weights filled in, and one tap logs a set. It works offline, and your data stays on your device.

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
| `npm run dev`, then `/dev/avatar.html` or `/dev/lifts.html?only=squat` | Contact sheets for the avatar and the form animations |

## Deploy

On Vercel, set the project's **Root Directory to the repo root**. Older versions used `forge-ios`, which no longer exists. `vercel.json` holds the rest.

## Coming from FORGE v4

If v5 runs on the same address as v4, your old sessions are added during setup. Otherwise export a JSON backup in v4 and load it under System, Your data. The original v4 data is never changed.

## What is in it

- **Quest:** today's session, filled in from last time. Reps climb first, then weight.
- **Hunter:** a 3D avatar that grows with your ranks, and a map of every muscle's rank and recovery.
- **Gates:** weekly, monthly and three-week challenges that unlock auras and titles.
- **Fuel:** calories, macros and real meals. Enter a budget in rupees and it picks the foods that reach your protein.
- **System:** plan, quest days, feedback, backup and restore.

Every XP, rank and stat formula is in [docs/PROGRESSION.md](docs/PROGRESSION.md).

## How it is built

- `src/engine`: plain TypeScript with no interface code. Plans, rotation, overload, swaps, ranks, XP, gates, macros and the meal planner.
- `src/three`: the rig, inverse kinematics, shaders and ten lift animations. Loaded only when needed.
- `src/store`: Zustand state saved to IndexedDB, plus backup and import.
- `src/pages`, `src/ui`: React and Tailwind.

The older v4 desktop app was removed. Its last version is in git history at commit `6d667eb`, under `desktop/`.

The avatar is rebuilt with `tools/avatar/build_avatar.py` and the food data with `tools/import-foods.py`. Sources and licences are in [ASSETS.md](ASSETS.md). FORGE gives general training information, not medical advice.
