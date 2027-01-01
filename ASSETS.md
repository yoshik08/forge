# Assets and data sources

Every external asset in FORGE, where it came from and under what terms. Nothing here is fetched at runtime.

| Asset | Where it is used | Source | Licence |
|---|---|---|---|
| Exercise names, levels, step-by-step text (213 of 237 exercises) | `src/data/exercises.json`, `src/data/steps.json` | [yuhonas/free-exercise-db](https://github.com/yuhonas/free-exercise-db), `dist/exercises.json`, SHA-256 `92bc8e1d…b38dc248`, fetched 2027-01-01 | The Unlicense |
| 2D muscle map | `src/data/bodymap.json` | FORGE v4's muscle-map artwork (`desktop/assets.js` at commit `6d667eb`), (c) 2022 ELABBASSI Hicham | MIT, text in `licenses/muscle-map-MIT.txt` |
| Body mesh, muscle growth shapes, body proportions, skeleton, skin weights | `public/avatar/*.bin` | [MakeHuman](https://github.com/makehumancommunity/makehuman) core assets at commit `a8bc2d54`: `base.obj`, macro targets, `default.mhskel`, `default_weights.mhw` | CC0 1.0. Its LICENSE.md puts "any data contributing to the graphical output" under CC0, and both rig files state `"license": "CC0"` |
| 15 muscle masks, 27-bone rig, form animations, shaders | `tools/avatar`, `src/three` | Made for Forge | Same as this repo |
| Food macros (28 foods) | `src/data/foods.json` | U.S. Department of Agriculture, Agricultural Research Service. [FoodData Central](https://fdc.nal.usda.gov/): SR Legacy (April 2018), FNDDS (October 2024), Branded Foods (October 2026). Each food keeps its FDC id | Public domain, CC0 1.0 |
| Starting food prices | `src/data/foods.json` | Listed below, each with its source and date in the file | Facts, quoted with source |
| Archivo | Interface type | npm `@fontsource-variable/archivo` | SIL Open Font License 1.1 |
| Icons, app icon, rest tone | Interface | Drawn or synthesised for Forge | Same as this repo |

## Notes on the avatar

- Rebuild it with `python3 tools/avatar/build_avatar.py <makehuman checkout>/makehuman/data public/avatar` (needs NumPy), then `node tools/avatar/strip.mjs public/avatar/male.bin public/avatar/female.bin`, which drops the hair and coat the app no longer draws. MakeHuman's program code is AGPL and is not used or copied here.
- Quaternius and Kenney packs were not needed. The existing CC0 body already had separate muscle zones.

## Notes on the exercise data

- **Images are not shipped.** The dataset's README says its images are of unclear ownership, so the import script never copies image paths. A test enforces this.
- **Written by hand for FORGE:** cues, tempos, movement patterns, muscle mapping, rep ranges, rest times and strength references, all in `tools/exercise-tags.txt`. The dataset has none of these and groups all three delts as "shoulders".
- **Exercises not in the dataset** are marked by prefix. `v4-` (14) were carried over from FORGE v4. `fx-` (10) are standard moves written by hand to fill equipment gaps, such as the cable Romanian deadlift.
- To regenerate: `npm run data:exercises`.

## Notes on food data

- **Macros** are per 100 g of raw food, exactly as USDA publishes them. India's IFCT 2017 was not used because its copyright notice appears to require written permission for reuse in a product.
- **Paneer, poha and whey** use USDA branded-label entries. USDA's generic paneer entry lists 22 g of carbs per 100 g, which does not match plain paneer.
- **Soya chunks** use "Textured vegetable protein, dry". **Chana dal and kabuli chana** share USDA's one chickpea entry.
- **Prices** are starting points, not live data. They were read from search results on 2027-01-01 and not checked on each page. Undated shop listings, the chicken price and the vegetable prices are the weakest. People can replace every price in the app.
- **Meals** and their steps were written for FORGE.
- To rebuild: download the SR Legacy, Survey and Branded CSVs, then run `tools/import-foods.py`.

| Food | FDC id | USDA entry | Rupees per kg, litre or edible kg | Price source and date |
|---|---|---|---|---|
| Rice | 169756 | Rice, white, long-grain, regular, raw, unenriched | 48.41 | [Dept. of Consumer Affairs, all-India average](https://fcainfoweb.nic.in/), 2026-12-31 |
| Atta | 168893 | Wheat flour, whole-grain (Includes foods for USDA's Food Distribution  | 38.3 | [Dept. of Consumer Affairs, all-India average](https://fcainfoweb.nic.in/), 2026-12-31 |
| Rolled oats | 173904 | Cereals, oats, regular and quick, not fortified, dry | 164 | [BigBasket listing, Quaker 1 kg](https://www.bigbasket.com/pd/208345/quaker-oats-1-kg-pouch), undated, seen 2027-01-01 |
| Poha | 2265565 | THICK POHA (Deep Foods) | 85 | [BigBasket listing, Tata Sampann thick poha 1 kg](https://www.bigbasket.com/), undated, seen 2027-01-01 |
| Sooji | 168933 | Semolina, unenriched | 47 | [Midpoint of Rs 40 (Uttar Pradesh) and Rs 54 (Tamil Nadu), state-wise retail data](https://dataful.in/datasets/24596), 2026-11-30 |
| Potato | 170026 | Potatoes, flesh and skin, raw | 22.29 | [Dept. of Consumer Affairs, all-India average](https://fcainfoweb.nic.in/), 2026-12-31 |
| Banana | 173944 | Bananas, raw | 40.6 | [Rs 48.69 a dozen, about 100 g peeled each](https://www.kisandeals.com/retail-price/banana), 2026-12-21 |
| Toor dal | 172436 | Pigeon peas (red gram), mature seeds, raw | 137.06 | [Dept. of Consumer Affairs, all-India average](https://fcainfoweb.nic.in/), 2026-12-31 |
| Moong dal | 174256 | Mung beans, mature seeds, raw | 115.64 | [Dept. of Consumer Affairs, all-India average](https://fcainfoweb.nic.in/), 2026-12-31 |
| Masoor dal | 174284 | Lentils, pink or red, raw | 90.64 | [Dept. of Consumer Affairs, all-India average](https://fcainfoweb.nic.in/), 2026-12-31 |
| Chana dal | 173756 | Chickpeas (garbanzo beans, bengal gram), mature seeds, raw | 96.83 | [Dept. of Consumer Affairs, all-India average](https://fcainfoweb.nic.in/), 2026-12-31 |
| Besan | 174288 | Chickpea flour (besan) | 111 | [BigBasket listing, Tata Sampann fine besan 1 kg](https://www.bigbasket.com/), undated, seen 2027-01-01 |
| Rajma | 173744 | Beans, kidney, red, mature seeds, raw | 176.22 | [BigBasket listing, bb Popular chitra 1 kg](https://www.bigbasket.com/pd/40085073/bb-popular-rajma-whitechitra-1-kg), undated, seen 2027-01-01 |
| Kabuli chana | 173756 | Chickpeas (garbanzo beans, bengal gram), mature seeds, raw | 163 | [BigBasket listing, Tata Sampann kabuli chana 1 kg](https://www.bigbasket.com/), undated, seen 2027-01-01 |
| Soya chunks | 2707451 | Textured vegetable protein, dry | 149.96 | [BigBasket listing, Nutrela 1 kg](https://www.bigbasket.com/pd/257382/nutrela-soya-chunks-1-kg-pouch/), undated, seen 2027-01-01 |
| Paneer | 2440033 | PANEER (Karoun Dairies) | 477 | [BigBasket listing, Milky Mist 1 kg](https://www.bigbasket.com/pd/137575), undated, seen 2027-01-01 |
| Curd | 171284 | Yogurt, plain, whole milk | 68 | [Mother Dairy 500 g pack at Rs 34](https://www.businesstoday.in/india/story/mother-dairy-increases-milk-prices-by-rs-2-4-from-nov-12-check-new-rates-566794-2026-11-11), 2026-11-12 |
| Milk | 172217 | Milk, whole, 3.25% milkfat, without added vitamin A and vitamin D | 62.53 | [Dept. of Consumer Affairs, all-India average](https://fcainfoweb.nic.in/), 2026-12-31 |
| Eggs | 171287 | Egg, whole, raw, fresh | 141 | [Delhi retail Rs 7.05 an egg, 50 g edible each](https://www.bizcomnetwork.co.in/egg-rate/delhi-egg-rate), 2026-12-30 |
| Chicken breast | 171077 | Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw | 406 | [Expatistan, Delhi, Rs 203 per 500 g boneless. The site calls it a rough estimate](https://expatistan.com/price/chicken/delhi), undated, seen 2027-01-01 |
| Whey concentrate | 2703610 | Bob's Red Mill Whey Protein Powder | 2122 | [Zepto, MuscleBlaze raw whey 1 kg](https://www.zepto.com/pn/muscleblaze-raw-whey-protein-powder-concentrate-80-unflavoured/pvid/68a5f9aa-8349-49ec-b3f7-4c7c807cbc4a), undated, seen 2027-01-01 |
| Peanuts | 172430 | Peanuts, all types, raw | 191 | [BigBasket listing, bb Popular raw 1 kg](https://www.bigbasket.com/pd/30010383/bb-popular-peanutsmungaphalishengdana-raw-1-kg-pouch/), undated, seen 2027-01-01 |
| Groundnut oil | 171410 | Oil, peanut, salad or cooking | 212.46 | [Dept. of Consumer Affairs, all-India average](https://fcainfoweb.nic.in/), 2026-12-31 |
| Onion | 170000 | Onions, raw | 41.01 | [Dept. of Consumer Affairs, all-India average](https://fcainfoweb.nic.in/), 2026-12-31 |
| Tomato | 170457 | Tomatoes, red, ripe, raw, year round average | 31.89 | [Dept. of Consumer Affairs, all-India average](https://fcainfoweb.nic.in/), 2026-12-31 |
| Spinach | 168462 | Spinach, raw | 28 | [Indore and Jabalpur wholesale rate plus a typical Rs 15 retail margin](https://www.freepressjournal.in/indore/wholesale-vegetable-prices-drop-at-indores-choithram-mandi-retail-consumers-continue-to-pay-higher-rates), 2026-11-27 |
| Green peas | 170419 | Peas, green, raw | 55 | [Indore and Jabalpur wholesale rate plus a typical Rs 15 retail margin](https://www.freepressjournal.in/indore/wholesale-vegetable-prices-drop-at-indores-choithram-mandi-retail-consumers-continue-to-pay-higher-rates), 2026-11-27 |
| Carrot | 170393 | Carrots, raw | 35 | [Indore and Jabalpur wholesale rate plus a typical Rs 15 retail margin](https://www.freepressjournal.in/indore/wholesale-vegetable-prices-drop-at-indores-choithram-mandi-retail-consumers-continue-to-pay-higher-rates), 2026-11-27 |
