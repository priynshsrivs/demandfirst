# Is the AI really needed? What we measured

<!-- Written by scripts/evaluate.ts. Run `node scripts/evaluate.ts` to repeat it; do not edit by hand. -->

**Short answer.** On 126 messages the system had never seen, using meaning and product words together scored highest: F1 0.93, against 0.90 for keywords and 0.85 for meaning alone. The lead over meaning alone is clear. The lead over keywords is **not** statistically certain on a set this small.

## The test set

- 252 short demands in [data/eval-demands.tsv](../data/eval-demands.tsv), written and labelled for this test. They are **synthetic, and come from the same team that built the matcher**. Real students will write things we did not think of.
- They cover typos, Hinglish, mixed sizes, indirect wishes ("something warm with a hood"), near misses (a t-shirt is not a hoodie, a lunchbox is not a flask) and noise.
- Half (126) chose the weights and thresholds. The other half (126) was kept back, and every figure below comes from it. Both halves have the same mix of products and styles.
- 68 of the 126 belong in one of the four open pools. The rest belong in none, and sending one of those to a pool is an error.

## The three methods

1. **Keywords only.** Synonyms, typo tolerance and a rule for which noun is the product. It is the same product reader the app uses, not a weak stand-in.
2. **Meaning only.** all-MiniLM-L6-v2 turns each message into 384 numbers; the nearest pool wins if it is close enough.
3. **Both, as the app uses them.** 0.65 × meaning + 0.3 × same product (minus if it is a different one) + 0.05 × shared details. A message joins a pool at 0.36 or more.

## Sending a message to the right pool

| Method | Precision | Recall | F1 | 95% range of F1 | Right pool | Wrong pool | Missed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Keywords only | 0.97 | 0.84 | 0.90 | 0.84 to 0.95 | 57 of 68 | 2 | 11 |
| Meaning only | 0.79 | 0.91 | 0.85 | 0.78 to 0.91 | 62 of 68 | 16 | 6 |
| Both, as the app uses them | 0.94 | 0.93 | 0.93 | 0.88 to 0.98 | 63 of 68 | 4 | 5 |

A message sent to the wrong pool counts twice, as one wrong and one missed. The ranges come from 2,000 bootstrap resamples. On the same resamples, the combined method minus keywords is **-0.005 to +0.085**, which includes zero. Minus meaning alone it is +0.028 to +0.144.

Keywords have the best precision. If a wrong match cost far more than a missed one, keywords alone would be the better choice.

## Grouping from nothing

Here the pools are forgotten and each method groups the 126 messages by itself. Every pair of messages is checked: should these two be together, and are they? ARI is the adjusted Rand index, where 0 is chance and 1 is perfect.

| Method | Pair precision | Pair recall | Pair F1 | ARI |
| --- | ---: | ---: | ---: | ---: |
| Keywords only | 0.91 | 0.72 | 0.80 | 0.79 |
| Meaning only | 0.47 | 0.59 | 0.52 | 0.48 |
| Both, as the app uses them | 0.87 | 0.89 | 0.88 | 0.87 |

## Where each method wins

| Kind of message | Messages | Keywords only | Meaning only | Both, as the app uses them |
| --- | ---: | ---: | ---: | ---: |
| Plain English | 25 | 24 | **25** | **25** |
| Mixed sizes and prices | 7 | **7** | **7** | **7** |
| Typos | 17 | **17** | 14 | 16 |
| Hinglish | 16 | **15** | 13 | **15** |
| Indirect wishes | 15 | 6 | **12** | 11 |
| Near misses | 34 | **32** | 21 | 31 |
| Not a demand | 12 | **12** | **12** | **12** |

Keywords win on typos, because we listed the common ones, and on near misses. Meaning wins on indirect wishes, which often name no product.

## Every mistake the app's method made

| Message | Belongs in | Was sent to |
| --- | --- | --- |
| bottle chahiye jo bag mein leak na kare | bottles | no pool |
| Reusable alternative to the plastic ones from the canteen, for water, one litre | bottles | no pool |
| I refill at the cooler every hour; want a big insulated one with a tight lid | bottles | no pool |
| Ruled paper bound in sets for the whole semester | notebooks | no pool |
| Lined books for assignments, recycled if possible | notebooks | no pool |
| bagpack for clg, black | no pool | hoodies |
| Hoodie for my dog, size small | no pool | hoodies |
| Refurbished notebook PC, i5, under 30000 | no pool | notebooks |
| Electric kettle, 1.5 litre, steel | no pool | bottles |

We did not tune the system to fix these. Reading rules added later, for refusals such as "not a hoodie", plurals, sizes, colours and accessories, moved none of the scores above at the two decimals shown.

## A check on the demo data

All 1,735 messages in the demo go through the same matcher, and every one lands where it should. This is **not** evidence of quality. The messages were generated from templates and the pools were built from them. It only shows that nothing is broken.

## What this does not show

- How it does on real messages. The first thing a pilot must do is collect some and label them.
- Products outside the lists. The product reader knows a fixed catalogue; for anything else only meaning is left, which is the weaker method.
- Other languages. The model was trained mostly on English. Hinglish in Latin letters works here because our lists carry it, and Hindi in Devanagari has not been tested.
- Scale. Four pools are easy to tell apart. Four hundred would not be.
