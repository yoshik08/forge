"""Builds FORGE's rigged, per-muscle avatar from MakeHuman's CC0 core assets.

python tools/avatar/build_avatar.py <makehuman checkout>/makehuman/data public/avatar

Inputs (all CC0, see ASSETS.md): base.obj, macro targets, default.mhskel, default_weights.mhw.
Muscle masks, the simplified 27-bone rig, hair, coat and file packing are FORGE's own.
"""
import json, struct, sys
from pathlib import Path
import numpy as np

DATA, OUT = Path(sys.argv[1]), Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
MUSCLES = ['chest', 'upperBack', 'midBack', 'lowerBack', 'frontDelts', 'sideDelts', 'rearDelts', 'biceps', 'triceps',
           'forearms', 'quads', 'hamstrings', 'glutes', 'calves', 'core']

verts, faces, group = [], [], ''
for line in (DATA / '3dobjs/base.obj').open():
    p = line.split()
    if not p: continue
    if p[0] == 'v': verts.append([float(x) for x in p[1:4]])
    elif p[0] == 'g': group = p[1]
    elif p[0] == 'f' and group in ('body', 'helper-l-eye', 'helper-r-eye'):
        ids = [int(x.split('/')[0]) - 1 for x in p[1:]]
        for j in range(1, len(ids) - 1): faces.append((ids[0], ids[j], ids[j + 1], 0 if group == 'body' else 1))
RAW = np.array(verts)

def target(rel):
    out = np.zeros_like(RAW)
    for line in (DATA / 'targets/macrodetails' / (rel + '.target')).open():
        p = line.split()
        if len(p) == 4 and p[0].isdigit(): out[int(p[0])] = [float(x) for x in p[1:]]
    return out

# --- skeleton: merge MakeHuman's 163 bones into 27 -------------------------------------------------
BONES = ['hips', 'spine', 'chest', 'neck', 'head']
PARENT = {'hips': None, 'spine': 'hips', 'chest': 'spine', 'neck': 'chest', 'head': 'neck'}
for s in 'LR':
    for b, p in [('clav', 'chest'), ('uarm', 'clav'), ('farm', 'uarm'), ('hand', 'farm'), ('fingA', 'hand'), ('fingB', 'fingA'), ('thumb', 'hand'),
                 ('uleg', 'hips'), ('lleg', 'uleg'), ('foot', 'lleg'), ('toe', 'foot')]:
        BONES.append(f'{b}.{s}')
        PARENT[f'{b}.{s}'] = p if p in ('chest', 'hips') else f'{p}.{s}'
def merged(name):
    n, _, s = name.partition('.')
    side = f'.{s}' if s else ''
    if n in ('root', 'pelvis', 'spine05'): return 'hips'
    if n in ('spine04', 'spine03'): return 'spine'
    if n in ('spine02', 'spine01', 'breast'): return 'chest'
    if n in ('neck01', 'neck02'): return 'neck'
    if n in ('clavicle', 'shoulder01'): return 'clav' + side
    if n.startswith('upperarm'): return 'uarm' + side
    if n.startswith('lowerarm'): return 'farm' + side
    if n == 'wrist' or n.startswith('metacarpal'): return 'hand' + side
    if n.startswith('finger1-'): return 'thumb' + side
    if n.startswith('finger'): return ('fingA' if n.endswith('-1') else 'fingB') + side
    if n.startswith('upperleg'): return 'uleg' + side
    if n.startswith('lowerleg'): return 'lleg' + side
    if n == 'foot': return 'foot' + side
    if n.startswith('toe'): return 'toe' + side
    return 'head'
rig = json.loads((DATA / 'rigs/default.mhskel').read_text())
raww = json.loads((DATA / 'rigs/default_weights.mhw').read_text())['weights']
W = np.zeros((len(RAW), len(BONES)))
for b, ws in raww.items():
    k = BONES.index(merged(b))
    for i, w in ws: W[i, k] += w
W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
HEAD_OF = {'hips': ['root'], 'spine': ['spine04'], 'chest': ['spine02'], 'neck': ['neck01'], 'head': ['head']}
for s in 'LR':
    HEAD_OF |= {f'clav.{s}': [f'clavicle.{s}'], f'uarm.{s}': [f'upperarm01.{s}'], f'farm.{s}': [f'lowerarm01.{s}'], f'hand.{s}': [f'wrist.{s}'],
                f'fingA.{s}': [f'finger{n}-1.{s}' for n in (2, 3, 4, 5)], f'fingB.{s}': [f'finger{n}-2.{s}' for n in (2, 3, 4, 5)], f'thumb.{s}': [f'finger1-2.{s}'],
                f'uleg.{s}': [f'upperleg01.{s}'], f'lleg.{s}': [f'lowerleg01.{s}'], f'foot.{s}': [f'foot.{s}'], f'toe.{s}': [f'toe2-1.{s}']}
def joint(V, bone): return np.mean([V[rig['joints'][rig['bones'][b]['head']]].mean(0) for b in HEAD_OF[bone]], axis=0)

# --- muscle masks, from landmarks on the neutral base mesh -----------------------------------------
def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
def bell(x, c, w): return np.exp(-.5 * ((x - c) / w) ** 2)
x, y, z = np.abs(RAW[:, 0]), RAW[:, 1], RAW[:, 2]
part = lambda n: W[:, [i for i, b in enumerate(BONES) if b.split('.')[0] == n]].sum(1)
uarm, farm, clav, chest, spine, hips, uleg, lleg = map(part, ['uarm', 'farm', 'clav', 'chest', 'spine', 'hips', 'uleg', 'lleg'])
J = {b: joint(RAW, b) for b in BONES}
def along(a, b):
    """0..1 position along a left-side limb, mirrored for the right."""
    A, B = J[a + '.L'], J[b + '.L']
    P = np.column_stack([x, y, z]); d = B - A
    return ((P - A) @ d) / (d @ d), P - A
t_arm, rel = along('uarm', 'farm')
ax = (J['farm.L'] - J['uarm.L']); ax /= np.linalg.norm(ax)
perp = rel - (rel @ ax)[:, None] * ax
fwd = perp[:, 2] / np.maximum(np.linalg.norm(perp, axis=1), 1e-6)            # +1 front of the arm, -1 back
shoulder = np.clip(uarm + clav, 0, 1) * smooth(1.25, 1.75, x) * (1 - smooth(.28, .5, t_arm)) * smooth(-.42, -.12, t_arm + .25)
arm = uarm * smooth(.2, .42, t_arm) * (1 - smooth(.95, 1.05, t_arm))
t_leg, _ = along('uleg', 'lleg')
trunk = np.clip(chest + spine + hips + clav + .6 * uleg * (1 - smooth(.0, .22, t_leg)), 0, 1)
front = smooth(-.1, .55, z); back = 1 - front
fl = smooth(-.12, .5, z - .05)
legz = smooth(-.28, .42, z - (J['uleg.L'][2] + (J['lleg.L'][2] - J['uleg.L'][2]) * np.clip(t_leg, 0, 1)))
T = (chest + clav + spine)
mask = {
    'chest': trunk * front * np.exp(-.5 * (np.abs((x - .85) / .78) ** 3 + np.abs((y - 4.3) / .62) ** 3)) * 1.9,
    'upperBack': trunk * back * bell(y, 5.05, .78) * (1 - smooth(1.5, 2.1, x)) * 1.8 + part('neck') * back * .9,
    'midBack': trunk * back * bell(y, 3.3, .9) * bell(x, 1.3, .72) * 2.1,
    'lowerBack': trunk * back * bell(y, 1.75, .8) * bell(x, .3, .5) * 2.1,
    'frontDelts': shoulder * smooth(.12, .7, fwd) * 2.3,
    'sideDelts': shoulder * bell(fwd, 0.02, .36) * 2.3,
    'rearDelts': shoulder * smooth(.12, .7, -fwd) * 2.3,
    'biceps': arm * smooth(-.15, .35, fwd) * 2.4,
    'triceps': arm * smooth(-.15, .35, -fwd) * 2.4,
    'forearms': farm * (1 - smooth(4.2, 4.75, x)) * 2.2,
    'quads': np.clip(uleg + .6 * hips * smooth(.35, -.1, y), 0, 1) * legz * smooth(-.14, .03, t_leg) * (1 - smooth(.95, 1.04, t_leg)) * 2.1,
    'hamstrings': uleg * (1 - legz) * smooth(.24, .42, t_leg) * (1 - smooth(.95, 1.04, t_leg)) * 2.1,
    'glutes': np.clip(hips + uleg, 0, 1) * smooth(.15, .5, -z + .1) * bell(y, .1, .85) * 2.4,
    'calves': lleg * bell(along('lleg', 'foot')[0], .33, .25) * (.45 + .55 * (1 - smooth(-.25, .35, z - J['lleg.L'][2]))) * 2.2,
    'core': trunk * (front + .35 * back * smooth(.9, 1.3, x)) * np.exp(-.5 * np.abs((y - 1.55) / 1.6) ** 6) * 1.35,
}
M = np.stack([mask[m] for m in MUSCLES], 1)
M *= (1 - smooth(5.65, 6.1, y))[:, None]
# Soften borders across neighbouring vertices so muscle edges are not ragged.
_e = np.array([(f[i], f[j]) for f in faces for i, j in ((0, 1), (1, 2), (2, 0))]); _e = np.concatenate([_e, _e[:, ::-1]])
_d = np.maximum(np.bincount(_e[:, 0], minlength=len(RAW)), 1)[:, None]
for _ in range(5):
    _s = np.zeros_like(M); np.add.at(_s, _e[:, 0], M[_e[:, 1]]); M = M * .4 + _s / _d * .6
order = np.argsort(M, 1)[:, -2:][:, ::-1]
top = np.take_along_axis(M, order, 1)
mix = np.divide(top[:, 0], top.sum(1), out=np.ones(len(RAW)), where=top.sum(1) > 1e-8)
conf = np.clip((top[:, 0] - .34) * 2.6, 0, 1)

def build(sex):
    macro = sum(target(f'{e}-{sex}-young') for e in ('african', 'asian', 'caucasian')) / 3
    low = target(f'universal-{sex}-young-minmuscle-averageweight')
    high = target(f'universal-{sex}-young-maxmuscle-averageweight')
    ideal = target(f'proportions/{sex}-young-averagemuscle-averageweight-idealproportions')
    base = RAW + macro + low * .55 + ideal * (.6 if sex == 'male' else .35)
    grow = np.clip(smooth(-7.6, -7.0, y) * (1 - smooth(5.5, 6.0, y)) * (1 - part('hand') - part('fingA') - part('fingB') - part('thumb')), 0, 1)
    delta = (high - low * .55) * grow[:, None]
    body = [f for f in faces if f[3] == 0]; eyes = [f for f in faces if f[3] == 1]
    used = sorted({i for f in body + eyes for i in f[:3]})
    at = {v: i for i, v in enumerate(used)}
    V, D, S = base[used], delta[used], W[used]
    eye_ids = {at[i] for f in eyes for i in f[:3]}
    H = at and base[:, 1].max()
    G = np.column_stack([order[used], np.round(mix[used] * 255), np.round(conf[used] * 255)]).astype(np.uint8)
    # Suit zones: 0 suit, 1 gloves and boots, 2 eyes, 3 face.
    zone = np.zeros(len(used), np.uint8)
    hand = (part('hand') + part('fingA') + part('fingB') + part('thumb'))[used]
    foot = (part('foot') + part('toe'))[used]
    zone[(hand > .5) | (foot > .5) | (V[:, 1] < -6.6)] = 1
    zone[(part('head')[used] > .5)] = 3
    for i in eye_ids: zone[i] = 2
    idx = {'body': [(at[a], at[b], at[c]) for a, b, c, _ in body], 'eyes': [(at[a], at[b], at[c]) for a, b, c, _ in eyes]}
    # A fitted suit, not skin: relax away surface detail on the torso, and melt the toes into boots.
    xa, ya, za = np.abs(RAW[used][:, 0]), RAW[used][:, 1], RAW[used][:, 2]
    trunkw = trunk[used] * smooth(-1.1, -.4, ya) * (1 - smooth(5.0, 5.5, ya))
    bust = trunkw * front[used] * bell(ya, 4.0, .85) * (1 - smooth(1.7, 2.1, xa))
    feet = smooth(.35, .9, foot) * (1 - smooth(-7.0, -6.6, ya))
    V, D = relax(V, D, idx['body'], [(np.clip(trunkw, 0, 1) * .5, 10), (np.clip(bust * 1.2, 0, 1) * .6, 42 if sex == 'female' else 34), (feet * .6, 26)])
    Nf = normals(V, idx['body']); V = V + Nf * (feet * .07)[:, None]
    # Boot toe box: wrap the toes onto one rounded shape.
    for sg in (1, -1):
        zb = J['toe.L'][2] - .15; sel = (foot > .5) & (V[:, 0] * sg > 0) & (V[:, 2] > zb) & (ya < -7.0)
        q = V[sel]; zt = q[:, 2].max() + .04; s01 = np.clip((q[:, 2] - zb) / (zt - zb), 0, 1)
        ball = q[s01 < .25]; xc, hw = (ball[:, 0].max() + ball[:, 0].min()) / 2, (ball[:, 0].max() - ball[:, 0].min()) / 2
        y0, y1 = q[:, 1].min(), ball[:, 1].max()
        cap = np.sqrt(np.clip(1 - s01 ** 3.2, .0, 1)); hh = (y1 - y0) / 2 * (1 - .42 * s01)
        yc = y0 + hh; a = np.arctan2((q[:, 1] - yc) / hh, (q[:, 0] - xc) / hw)
        sup = lambda f: np.sign(f) * np.abs(f) ** .75
        wrap = np.column_stack([xc + sup(np.cos(a)) * hw * (.18 + .82 * cap), yc + sup(np.sin(a)) * hh * (.35 + .65 * cap), q[:, 2]])
        k = smooth(.0, .3, s01)[:, None]; V[sel] = q * (1 - k) + wrap * k
    V, D, S, G, zone = list(V), list(D), list(S), list(G), list(zone)
    N = normals(np.array(V), idx['body'])

    # --- hair: layered spikes seeded on the scalp ---
    rng = np.random.default_rng(7)
    hb = BONES.index('head'); hp = joint(base, 'head')
    vs = np.array(V[:len(used)]); top_y = vs[:, 1].max()
    eye = vs[sorted(eye_ids)].mean(0)
    H = top_y - eye[1]; mid_z = hp[2] + .12
    # Hairline: high on the forehead, dropping behind the temples to the ears.
    line = lambda q: eye[1] + H * float(np.clip(.02 + .6 * smooth(mid_z - .1, mid_z + .62, np.array(q[2])), 0, .62))
    scalp = [i for i in range(len(used)) if zone[i] == 3 and vs[i, 1] > line(vs[i]) and N[i] @ (vs[i] - np.array([0, eye[1], mid_z])) > 0]
    nape = [i for i in range(len(used)) if zone[i] == 3 and eye[1] - .75 < vs[i, 1] <= eye[1] + .05 and vs[i, 2] < hp[2] - .12]
    hair = []; HN = []; h0 = len(V)
    for i in scalp + nape: zone[i] = 4
    picks = [(i, 0) for i in rng.choice(scalp, min(170, len(scalp)), replace=False)] + [(i, 1) for i in rng.choice(nape, min(60, len(nape)), replace=False)]
    for i, low_row in picks:
        p, n = vs[i], N[i]
        high01 = np.clip((p[1] - eye[1]) / max(.1, top_y - eye[1]), 0, 1)
        flow = np.array([p[0] * .55 + rng.normal(0, .16), -.35 + .75 * high01 + rng.normal(0, .12), -.55 + rng.normal(0, .18)])
        if p[2] > mid_z + .35: flow = np.array([p[0] * .9 + rng.normal(.1, .3), .35 if rng.random() < .6 else -.55, .55])     # fringe
        if low_row: flow = np.array([p[0] * .25, -1.0, -.35 + rng.normal(0, .1)])
        if sex == 'female': flow = np.array([p[0] * (.5 if p[2] < mid_z + .3 else 1.5), -1.15 + .5 * high01, -.55 if p[2] < mid_z + .3 else .2])
        d = n * .38 + flow * 1.05; d /= np.linalg.norm(d)
        L = (rng.uniform(.5, .95) if not low_row else rng.uniform(.4, .65)) * (1.55 if sex == 'female' else 1)
        side = np.cross(d, n); side /= max(1e-6, np.linalg.norm(side)); wide = rng.uniform(.24, .38)
        up = np.cross(side, d)
        root = p - n * .07
        ring = [root + side * wide, root + up * wide * .6, root - side * wide]
        bend = root + d * L * .55 + n * .06 + np.array([0, -.03, 0])
        mid = [bend + side * wide * .7, bend + up * wide * .5, bend - side * wide * .7]
        tip = root + d * L + np.array([0, -.16 * L - (.35 * L if sex == 'female' else 0), 0])
        k = len(V)
        for q in ring + mid + [tip]:
            V.append(q); D.append(np.zeros(3)); w = np.zeros(len(BONES)); w[hb] = 1; S.append(w); G.append(np.array([0, 0, 255, 0], np.uint8)); zone.append(4); HN.append(n)
        for a in range(3):
            b = (a + 1) % 3
            hair += [(k + a, k + b, k + 3 + a), (k + b, k + 3 + b, k + 3 + a), (k + 3 + a, k + 3 + b, k + 6)]
    idx['hair'] = hair

    # --- coat: an offset shell of the torso and arms, plus tails that hang from the waist ---
    coat = []; remap = {}
    t01 = t_arm[used]
    inside = lambda i: (zone[i] == 0 and V[i][1] > 1.05 and S[i][BONES.index('neck')] < .35 and
                        S[i][BONES.index('hand.L')] + S[i][BONES.index('hand.R')] < .35)
    def shell(i):
        if i not in remap:
            remap[i] = len(V); off = .11 + .05 * float(smooth(3.2, 1.0, np.array(V[i][1])))
            V.append(V[i] + N[i] * off); D.append(D[i] * 1.02); S.append(S[i]); G.append(G[i].copy()); zone.append(5)
        return remap[i]
    for a, b, c in idx['body']:
        if inside(a) and inside(b) and inside(c): coat.append((shell(a), shell(b), shell(c)))
    hip, sp = BONES.index('hips'), BONES.index('spine')
    legL, legR = BONES.index('uleg.L'), BONES.index('uleg.R'); shinL, shinR = BONES.index('lleg.L'), BONES.index('lleg.R')
    waist = np.array([v for v, zn, sk in zip(V, zone, S) if zn == 5 and 1.05 < v[1] < 1.6 and sk[hip] + sk[sp] > .5])
    rx, cz = np.abs(waist[:, 0]).max() + .06, (waist[:, 2].max() + waist[:, 2].min()) / 2
    rz = (waist[:, 2].max() - waist[:, 2].min()) / 2 + .06
    rows, cols = 12, 40
    k0 = len(V)
    for r in range(rows):
        u = r / (rows - 1); yy = 1.5 - u * 6.3
        for cc in range(cols):
            a = np.radians(28 + (360 - 56) * cc / (cols - 1))          # open at the front (+z)
            split = abs(np.cos(a / 2 + np.pi / 2)) if False else 0
            flare = 1 + .5 * u ** 1.25 + .05 * u * np.sin(a * 9)
            px, pz = np.sin(a) * rx * flare, cz + np.cos(a) * rz * flare - .28 * u * (1 - np.cos(a)) * .5
            edge = .55 * u * (abs(np.sin(a * 6.5)) ** 3) * (r == rows - 1)
            V.append(np.array([px, yy + edge, pz])); D.append(np.array([px * .03, 0, 0]))
            w = np.zeros(len(BONES)); left = float(smooth(-.9, .9, np.array(px)))
            leg = .62 * float(smooth(.05, .6, np.array(u))); w[hip] = 1 - leg; w[legL] = leg * left; w[legR] = leg * (1 - left)
            if u < .12: w *= .5; w[sp] += .5
            S.append(w); G.append(np.array([14, 14, 255, 0], np.uint8)); zone.append(6 if r >= rows - 2 or cc in (0, cols - 1) else 5)
    for r in range(rows - 1):
        for cc in range(cols - 1):
            a = k0 + r * cols + cc; coat += [(a, a + 1, a + cols), (a + 1, a + cols + 1, a + cols)]
    # High collar, open at the throat.
    k0 = len(V); nk, ch = BONES.index('neck'), BONES.index('chest'); base_n = joint(base, 'neck'); cr, cc2 = 5, 26
    for r in range(cr):
        u = r / (cr - 1)
        for cc in range(cc2):
            a = np.radians(42 + (360 - 84) * cc / (cc2 - 1)); R = 1.02 + .18 * u
            V.append(np.array([np.sin(a) * R * .86, base_n[1] - .55 + .95 * u + .18 * (1 - np.cos(a)) * (1 - u) * .5 - .1 * np.cos(a), base_n[2] - .02 + np.cos(a) * R * .82 - .1 * u]))
            D.append(np.zeros(3)); w = np.zeros(len(BONES)); w[nk] = .35 * u; w[ch] = 1 - .35 * u; S.append(w)
            G.append(np.array([14, 14, 255, 0], np.uint8)); zone.append(6 if r == cr - 1 or cc in (0, cc2 - 1) else 7)
    for r in range(cr - 1):
        for cc in range(cc2 - 1):
            a = k0 + r * cc2 + cc; coat += [(a, a + 1, a + cc2), (a + 1, a + cc2 + 1, a + cc2)]
    idx['coat'] = coat

    V, D, S, G, zone = np.array(V), np.array(D), np.array(S), np.array(G), np.array(zone, np.uint8)
    lo, hi = V[:len(used), 1].min(), vs[:, 1].max()
    scale = (1.80 if sex == 'male' else 1.70) / (hi - lo)
    joints = np.array([joint(base, b) for b in BONES]); gj = np.array([joint(base + delta, b) for b in BONES]); joints = joints * .6 + gj * .4
    joints[:, 0] = np.where([b.endswith(('.L', '.R')) for b in BONES], joints[:, 0], 0)
    zc = joints[0, 2]
    place = lambda P: np.column_stack([P[:, 0], P[:, 1] - lo, P[:, 2] - zc]) * scale
    P, Jn = place(V), place(joints); Dn = D * scale
    NN = np.zeros_like(P)
    for name in idx:
        n = normals(P + Dn * .4, idx[name]); hit = np.abs(n).sum(1) > 0; NN[hit] = n[hit]
    hn = np.array(HN) * .75 + NN[h0:h0 + len(HN)] * .45; NN[h0:h0 + len(HN)] = hn / np.linalg.norm(hn, axis=1, keepdims=True)
    o4 = np.argsort(S, 1)[:, -4:][:, ::-1]; w4 = np.take_along_axis(S, o4, 1); w4 /= w4.sum(1, keepdims=True)
    q = np.round(w4 * 255).astype(int); q[:, 0] += 255 - q.sum(1)
    groups, flat = [], []
    for name in ('body', 'eyes', 'hair', 'coat'):
        groups.append([name, sum(len(f) for f in flat) * 3, len(idx[name]) * 3]); flat.append(np.array(idx[name]))
    tri = np.concatenate(flat)
    assert len(P) < 65536
    blobs = [np.round(P * 10000).astype('<i2'), np.round(Dn * 10000).astype('<i2'), np.round(NN * 127).astype('i1'), G.astype('u1'), zone.reshape(-1, 1).astype('u1'),
             o4.astype('u1'), q.astype('u1'), tri.astype('<u2')]
    names = ['position', 'delta', 'normal', 'mask', 'zone', 'skinIndex', 'skinWeight', 'index']
    head, body_bytes, off = {'quant': 10000, 'count': len(P), 'muscles': MUSCLES, 'bones': [[b, BONES.index(PARENT[b]) if PARENT[b] else -1, *np.round(Jn[i], 5).tolist()] for i, b in enumerate(BONES)],
                                'groups': groups, 'arrays': {}}, b'', 0
    for n, b in zip(names, blobs):
        raw = b.tobytes(); raw += b'\0' * (-len(raw) % 4)
        head['arrays'][n] = [off, b.size, str(b.dtype), b.shape[1]]; body_bytes += raw; off += len(raw)
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
    path = OUT / f'{sex}.bin'
    path.write_bytes(struct.pack('<4sI', b'FRGA', len(h)) + h + body_bytes)
    print(path, f'{len(P)} vertices, {len(tri)} triangles, {path.stat().st_size:,} bytes')
    for i, m in enumerate(MUSCLES): print('  ', m, int(((G[:, 0] == i) & (G[:, 3] > 128)).sum()), end='')
    print()

def relax(V, D, tri, passes):
    """Laplacian smoothing of the base and grown shapes, weighted per vertex."""
    t = np.array(tri); e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    deg = np.bincount(e[:, 0], minlength=len(V))[:, None]
    def run(P):
        P = P.copy()
        for w, n in passes:
            for _ in range(n):
                s = np.zeros_like(P); np.add.at(s, e[:, 0], P[e[:, 1]])
                P = P + np.where(deg > 0, s / np.maximum(deg, 1) - P, 0) * w[:, None]
        return P
    a, b = run(V), run(V + D)
    return a, b - a

def normals(P, tri):
    t = np.array(tri); n = np.zeros_like(P)
    f = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]])
    for k in range(3): np.add.at(n, t[:, k], f)
    l = np.linalg.norm(n, axis=1, keepdims=True)
    return np.divide(n, l, out=np.zeros_like(n), where=l > 1e-12)

build('male'); build('female')
