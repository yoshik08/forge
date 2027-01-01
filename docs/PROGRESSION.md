# Progression rules

Every formula and threshold FORGE uses for XP, ranks, stats and gates. These are game rules chosen for FORGE. They are not health advice and not population strength standards.

The numbers live in `src/engine/ranks.ts`, `src/engine/progress.ts` and `src/engine/gates.ts`. A test fails if the thresholds below stop matching the code.

## Muscle rank

Each of the 15 muscle groups has a score from 0 to 1000, worked out again after every set.

| Part | Weight | How it is measured | Full marks at |
|---|---|---|---|
| Strength | 45% | Best estimated 1RM in the last 56 days, divided by body weight and by the lift's reference | 100% of the reference |
| Weekly volume | 25% | Average weekly sets over the last 28 days | 10 sets a week |
| Consistency | 20% | Weeks out of the last 8 with at least 3 sets | 8 of 8 |
| Overload trend | 10% | Best estimated 1RM, last 28 days against the 28 before | +3%. Holding steady earns 70%, -7% earns none |

- **Estimated 1RM** uses Epley: `weight x (1 + reps / 30)`. Reps are capped at 20, or 30 for body-weight lifts.
- **Sets** count 1 for a main muscle and 0.5 for a helper.
- **Body-weight lifts** count the share of body weight they move, for example 64% for a push-up and 100% for a pull-up.
- **Strength references** are per lift, for example bench press 1.5x, squat 2.0x and deadlift 2.4x body weight. They are the `ref` column in `tools/exercise-tags.txt`. For women they are multiplied by 0.7.
- Body weight is taken as 70 kg until you enter yours.

| Rank | E | D | C | B | A | S | National Level | Shadow Monarch |
|---|---|---|---|---|---|---|---|---|
| Score | 0 | 150 | 300 | 450 | 600 | 750 | 900 | 965 |

Scores use rolling windows, so a muscle you stop training slowly drops. XP and levels never do.

## Recovery state

Each set from the last 72 hours counts from 1 down to 0 in a straight line.

| State | Sets left in the tank |
|---|---|
| Fatigued | 2.5 or more |
| Recovering | 0.5 to 2.5 |
| Fresh | Under 0.5 |

## XP

| Source | XP |
|---|---|
| Each working set | 10 |
| Each 100 kg moved | 1, up to 150 a session |
| Finished quest | 100, or 50 if ended early |
| Penalty Quest | 40 |
| Weight PR | 1.5x that lift's XP |
| Rep PR or volume PR | 1.25x that lift's XP |
| Streak | +2% for each quest in the streak, up to +30% |
| Weekly gate | 150 to 200 |
| Monthly gate | 600 to 800 |
| Red Gate | 1,000 |

A lift's first session never counts as a PR. If a lift sets several records in one session, only the best one pays.

## Hunter Level and rank

Going from level `n` to `n + 1` costs `150 + 50 x n` XP. A typical full session earns 300 to 400.

| Rank | E | D | C | B | A | S | National Level | Shadow Monarch |
|---|---|---|---|---|---|---|---|---|
| Level | 1 | 10 | 20 | 35 | 50 | 70 | 100 | 130 |
| Total XP | 0 | 3,600 | 12,350 | 34,850 | 68,600 | 131,100 | 262,350 | 438,600 |

## Five stats, each 0 to 100

| Stat | Formula |
|---|---|
| STR | Average strength mark of chest, mid back, front delts, quads, hamstrings and glutes |
| END | Average weekly-volume mark of all 15 muscles |
| AGI | Half core volume, half weeks trained out of the last 8. FORGE does not log mobility work, so it is not counted |
| VIT | Half recovery (muscles given 46+ hours between hard sessions, last 14 days), half nutrition (days on target, last 7). On target means eaten calories within 10% and at least 90% of the protein |
| DISC | Half streak (full at 12 quests), half quests finished against scheduled, last 28 days |

## Streak and Penalty Quest

- A quest covers its scheduled day if you finish it before the next scheduled day. One extra session can cover the next day.
- Miss a day and a 10-minute Penalty Quest can save the streak: 5 body-weight moves, 2 rounds, 45 seconds on and 15 off.
- If you train without doing it, or miss a second scheduled day, the streak starts over.

## Dungeon Gates

| Gate | Length | Goal | Reward |
|---|---|---|---|
| Full Clear | 1 week | Every scheduled quest | 200 XP |
| Weak Point | 1 week | Weekly sets for your lowest-ranked muscle | 150 XP |
| Supply Run | 1 week | Protein target on 5 days | 150 XP |
| Iron Month | 28 days | 90% of scheduled quests | 800 XP, "Iron Will", Orbit Shards aura |
| Limit Break | 28 days | +5% estimated 1RM on your most-trained compound lift | 600 XP, "Limit Breaker", Orbit Shards aura |
| Red Gate | 3 weeks | +5% volume on one movement against your last 3 weeks | 1,000 XP, "Red Gate Survivor", Vortex aura |
| Third Red Gate | 3 weeks | The same | 1,000 XP, "Gate Sovereign", Crown aura |
