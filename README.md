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

## Deploy

On Vercel, set the project's **Root Directory to the repo root**. Older versions used `forge-ios`, which no longer exists. `vercel.json` holds the rest.

## Coming from FORGE v4

If v5 runs on the same address as v4, your old sessions are added during setup. Otherwise export a JSON backup in v4 and load it under System, Your data. The original v4 data is never changed.

## How it is built

- `src/engine`: plain TypeScript with no interface code. Plan generation, rotation, overload, swaps.
- `src/store`: Zustand state saved to IndexedDB, plus backup and import.
- `src/pages`, `src/ui`: React and Tailwind.
- `desktop/`: the older v4 Windows and iOS wrappers. Not part of v5.

Sources and licences are in [ASSETS.md](ASSETS.md). FORGE gives general training information, not medical advice.
