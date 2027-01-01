"""Builds src/data/foods.json from USDA FoodData Central CSV downloads (public domain, CC0 1.0).

python tools/import-foods.py <folder with the unzipped sr_legacy and survey CSVs> <branded n.csv>
Every food is matched by its FDC id; macros are per 100 g exactly as published, rounded to 0.1.
Prices are dated starting points in rupees per kg of edible food. The app lets people replace each one.
"""
import csv, glob, json, sys
from pathlib import Path

ROOT, BRANDED = sys.argv[1], sys.argv[2]
DOCA = ('Dept. of Consumer Affairs, all-India average', 'https://fcainfoweb.nic.in/', '2026-12-31')
BB = lambda path, what: (f'BigBasket listing, {what}', f'https://www.bigbasket.com/{path}', 'undated, seen 2027-01-01')
VEG = ('Indore and Jabalpur wholesale rate plus a typical Rs 15 retail margin', 'https://www.freepressjournal.in/indore/wholesale-vegetable-prices-drop-at-indores-choithram-mandi-retail-consumers-continue-to-pay-higher-rates', '2026-11-27')
# key: (name, FDC id, role, step g, unit, rupees per kg, (source, url, date))
FOODS = {
    'rice': ('Rice', 169756, 'carb', 5, 'dry', 48.41, DOCA),
    'atta': ('Atta', 168893, 'carb', 5, 'dry', 38.30, DOCA),
    'oats': ('Rolled oats', 173904, 'carb', 5, 'dry', 164, BB('pd/208345/quaker-oats-1-kg-pouch', 'Quaker 1 kg')),
    'poha': ('Poha', 2265565, 'carb', 5, 'dry', 85, BB('', 'Tata Sampann thick poha 1 kg')),
    'sooji': ('Sooji', 168933, 'carb', 5, 'dry', 47, ('Midpoint of Rs 40 (Uttar Pradesh) and Rs 54 (Tamil Nadu), state-wise retail data', 'https://dataful.in/datasets/24596', '2026-11-30')),
    'potato': ('Potato', 170026, 'carb', 10, 'raw', 22.29, DOCA),
    'banana': ('Banana', 173944, 'carb', 50, 'peeled', 40.6, ('Rs 48.69 a dozen, about 100 g peeled each', 'https://www.kisandeals.com/retail-price/banana', '2026-12-21')),
    'toor': ('Toor dal', 172436, 'protein', 5, 'dry', 137.06, DOCA),
    'moong': ('Moong dal', 174256, 'protein', 5, 'dry', 115.64, DOCA),
    'masoor': ('Masoor dal', 174284, 'protein', 5, 'dry', 90.64, DOCA),
    'chanadal': ('Chana dal', 173756, 'protein', 5, 'dry', 96.83, DOCA),
    'besan': ('Besan', 174288, 'protein', 5, 'dry', 111, BB('', 'Tata Sampann fine besan 1 kg')),
    'rajma': ('Rajma', 173744, 'protein', 5, 'dry', 176.22, BB('pd/40085073/bb-popular-rajma-whitechitra-1-kg', 'bb Popular chitra 1 kg')),
    'chana': ('Kabuli chana', 173756, 'protein', 5, 'dry', 163, BB('', 'Tata Sampann kabuli chana 1 kg')),
    'soya': ('Soya chunks', 2707451, 'protein', 5, 'dry', 149.96, BB('pd/257382/nutrela-soya-chunks-1-kg-pouch/', 'Nutrela 1 kg')),
    'paneer': ('Paneer', 2440033, 'protein', 10, 'fresh', 477, BB('pd/137575', 'Milky Mist 1 kg')),
    'curd': ('Curd', 171284, 'protein', 25, 'fresh', 68, ('Mother Dairy 500 g pack at Rs 34', 'https://www.businesstoday.in/india/story/mother-dairy-increases-milk-prices-by-rs-2-4-from-nov-12-check-new-rates-566794-2026-11-11', '2026-11-12')),
    'milk': ('Milk', 172217, 'protein', 50, 'ml', 62.53, DOCA),
    'egg': ('Eggs', 171287, 'protein', 50, 'whole', 141, ('Delhi retail Rs 7.05 an egg, 50 g edible each', 'https://www.bizcomnetwork.co.in/egg-rate/delhi-egg-rate', '2026-12-30')),
    'chicken': ('Chicken breast', 171077, 'protein', 10, 'raw', 406, ('Expatistan, Delhi, Rs 203 per 500 g boneless. The site calls it a rough estimate', 'https://expatistan.com/price/chicken/delhi', 'undated, seen 2027-01-01')),
    'whey': ('Whey concentrate', 2703610, 'protein', 5, 'powder', 2122, ('Zepto, MuscleBlaze raw whey 1 kg', 'https://www.zepto.com/pn/muscleblaze-raw-whey-protein-powder-concentrate-80-unflavoured/pvid/68a5f9aa-8349-49ec-b3f7-4c7c807cbc4a', 'undated, seen 2027-01-01')),
    'peanut': ('Peanuts', 172430, 'fat', 5, 'raw', 191, BB('pd/30010383/bb-popular-peanutsmungaphalishengdana-raw-1-kg-pouch/', 'bb Popular raw 1 kg')),
    'oil': ('Groundnut oil', 171410, 'fat', 1, 'ml', 212.46, DOCA),
    'onion': ('Onion', 170000, 'veg', 10, 'raw', 41.01, DOCA),
    'tomato': ('Tomato', 170457, 'veg', 10, 'raw', 31.89, DOCA),
    'spinach': ('Spinach', 168462, 'veg', 10, 'raw', 28, VEG),
    'peas': ('Green peas', 170419, 'veg', 10, 'raw', 55, VEG),
    'carrot': ('Carrot', 170393, 'veg', 10, 'raw', 35, VEG),
}
NUT = {'1008': 'k', '2047': 'k', '208': 'k', '1003': 'p', '203': 'p', '1005': 'c', '205': 'c', '1004': 'f', '204': 'f', '1079': 'fib', '291': 'fib'}
want = {str(v[1]) for v in FOODS.values()}
desc, val = {}, {}
for d in glob.glob(ROOT + '/*/*/'):
    if not Path(d, 'food.csv').exists() or not Path(d, 'food_nutrient.csv').exists(): continue
    for r in csv.DictReader(open(d + 'food.csv', encoding='utf-8')):
        if r['fdc_id'] in want: desc[r['fdc_id']] = r['description']
    for r in csv.DictReader(open(d + 'food_nutrient.csv', encoding='utf-8')):
        if r['fdc_id'] in want and r['nutrient_id'] in NUT: val.setdefault(r['fdc_id'], {}).setdefault(NUT[r['nutrient_id']], float(r['amount']))
BRAND = {'2265565': 'THICK POHA (Deep Foods)', '2440033': 'PANEER (Karoun Dairies)', '2703610': "Bob's Red Mill Whey Protein Powder"}
for r in csv.DictReader(open(BRANDED, encoding='utf-8')):
    if r['fdc_id'] in BRAND and r['nutrient_id'] in NUT:
        desc[r['fdc_id']] = BRAND[r['fdc_id']]; val.setdefault(r['fdc_id'], {}).setdefault(NUT[r['nutrient_id']], float(r['amount']))
out = []
for key, (name, fdc, role, step, unit, rs, (src, url, date)) in FOODS.items():
    v = val[str(fdc)]
    assert all(k in v for k in 'kpcf'), (key, v)
    out.append({'id': key, 'name': name, 'fdc': fdc, 'usda': desc[str(fdc)], 'role': role, 'step': step, 'unit': unit,
                **{k: round(v.get(k, 0), 1) for k in ('k', 'p', 'c', 'f', 'fib')}, 'rs': rs, 'src': src, 'url': url, 'date': date})
Path(__file__).parent.parent.joinpath('src/data/foods.json').write_text('[\n' + ',\n'.join(json.dumps(x, ensure_ascii=False) for x in out) + '\n]\n')
for x in out: print(f"{x['id']:9} {x['k']:6} kcal P{x['p']:5} C{x['c']:5} F{x['f']:5}  Rs{x['rs']:8}  {1000 / x['p'] * x['rs'] / 1000 if x['p'] > 3 else 0:6.1f} per 10 g protein  {x['usda'][:60]}")
