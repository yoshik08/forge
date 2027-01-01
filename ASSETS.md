# Assets and data sources

Every external asset in FORGE, where it came from and under what terms. Nothing here is fetched at runtime.

| Asset | Where it is used | Source | Licence |
|---|---|---|---|
| Exercise names, levels, step-by-step text (213 of 237 exercises) | `src/data/exercises.json`, `src/data/steps.json` | [yuhonas/free-exercise-db](https://github.com/yuhonas/free-exercise-db), `dist/exercises.json`, SHA-256 `92bc8e1d…b38dc248`, fetched 2027-01-01 | The Unlicense |
| 2D muscle map | `src/data/bodymap.json` | FORGE v4's `anatomy.js` artwork, (c) 2022 ELABBASSI Hicham | MIT, text in `licenses/muscle-map-MIT.txt` |
| Oxanium, Instrument Sans, JetBrains Mono | Interface type | npm `@fontsource-variable/*` | SIL Open Font License 1.1 |
| Icons, app icon, chimes | Interface | Drawn or synthesised for FORGE | Same as this repo |

## Notes on the exercise data

- **Images are not shipped.** The dataset's README says its images are of unclear ownership, so the import script never copies image paths. A test enforces this.
- **Written by hand for FORGE:** cues, tempos, movement patterns, muscle mapping, rep ranges, rest times and strength references, all in `tools/exercise-tags.txt`. The dataset has none of these and groups all three delts as "shoulders".
- **Exercises not in the dataset** are marked by prefix. `v4-` (14) were carried over from FORGE v4. `fx-` (10) are standard moves written by hand to fill equipment gaps, such as the cable Romanian deadlift.
- To regenerate: `npm run data:exercises`.
