# DemandFirst

**Don't manufacture and hope people buy. Find buyers, then manufacture.**

People ask for the same thing in different words and in different places. DemandFirst reads the messages, works out which ones are the same order, and lets factories bid to make it. Buyers pay only after a price is accepted, and only if it is inside their own limit.

**Live: https://priynshsrivs.github.io/demandfirst/**

[![Tests in seven browser setups](https://github.com/priynshsrivs/demandfirst/actions/workflows/deploy.yml/badge.svg)](https://github.com/priynshsrivs/demandfirst/actions/workflows/deploy.yml) [![Daily attack on the live server](https://github.com/priynshsrivs/demandfirst/actions/workflows/live.yml/badge.svg)](https://github.com/priynshsrivs/demandfirst/actions/workflows/live.yml)

![The landing page: a navy VIT hoodie on marigold, with five of the messages that asked for it and the price they add up to, ₹640.50 each](docs/screenshots/landing.webp)

[Is the AI needed? What we measured](docs/EVALUATION.md) · [Twenty hard questions](docs/JUDGE_QA.md) · [Security](docs/SECURITY.md) · [Limitations](docs/LIMITATIONS.md) · [Ten slides](docs/PITCH_OUTLINE.md)

## Three things to try

1. **[Open the site](https://priynshsrivs.github.io/demandfirst/) and press "Run the demo".** Eleven steps, under three minutes. There is a one-minute version too.
2. **[Try to fool the matcher](https://priynshsrivs.github.io/demandfirst/#/ai).** Type any demand. You see where it goes, why, and what would have changed the answer.
3. **[Share it live](https://priynshsrivs.github.io/demandfirst/#/live).** Start a session, scan the code with a phone, and bid from the phone. The ranking on the laptop moves. Then press "Send all" to attack the server and read its refusals.

Six more things are hidden on the site. The hoodie on the start page is ticklish.

## What is real, and what is not

| Real | Made up or simulated |
| --- | --- |
| The language model and the matching. They run on your device. | Every buyer, factory, message and order |
| The rules for bidding, ranking and pricing | The rival factories that answer your bid |
| The shared server, its access rules, and the tests that attack it | Text messages, payments and the ₹49 commitment |
| The measured AI results | The messages they were measured on. They are synthetic. |

## The order in the demo

500 confirmed buyers want a VIT hoodie. The order needs 400. The highest limit is ₹800. The buyer pays the bid plus our 5%.

| Bid | Buyer pays | Buyers who would stay | |
| ---: | ---: | ---: | --- |
| ₹720 | ₹756.00 | 200 | Cannot win: fewer than 400 |
| ₹650 | ₹682.50 | 440 | Can win |
| **₹610** | **₹640.50** | **500** | **Wins** |

Another 17 sign-ups are listed but never counted: 12 were not confirmed and 5 were flagged.

## How a message finds its order

1. Simple rules read the product, size, colour and price from the text. The same reading tells a buyer when the order is not what they asked for ("You asked for black. This order is navy."), and gives the factory its size split.
2. A small language model, [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2), turns the text into 384 numbers that stand for its meaning.
3. `score = 0.65 × meaning + 0.30 × same product + 0.05 × shared details`. A different product counts against it. At 0.36 or more, the message joins.
4. The app shows every part of that sum.

Results on 126 messages the system had never seen:

| Method | Precision | Recall | F1 (95% range) | Grouping from nothing, pair F1 |
| --- | ---: | ---: | ---: | ---: |
| Keywords only | **0.97** | 0.84 | 0.90 (0.84 to 0.95) | 0.80 |
| Meaning only | 0.79 | 0.91 | 0.85 (0.78 to 0.91) | 0.52 |
| Both, as the app uses them | 0.94 | **0.93** | **0.93** (0.88 to 0.98) | **0.88** |

The lead over keywords is **not** statistically certain on a set this small, and keywords do better on precision and typos. Every mistake is listed in [EVALUATION.md](docs/EVALUATION.md).

## How a bid wins

- Enough buyers must still be willing to pay it to reach the target.
- Among those bids, rank decides: 65% price, 20% rating, 15% delivery time.
- A bid can only go down, and can never go over the ceiling.
- A person accepts the winner. Buyers whose limit is below the final price are released and owe nothing.

One hoodie order brings ₹15,250 in fees. After tax, payment charges, refunds, a reserve and messages, about ₹2,781 is left. You can change every assumption on the [Business page](https://priynshsrivs.github.io/demandfirst/#/pitch).

## How it is built

```mermaid
flowchart LR
  subgraph device["Your device"]
    ui["Pages<br/>React, TypeScript, Tailwind"]
    ai["AI worker<br/>tokenizer, MiniLM, scoring"]
    rules["Rules<br/>one set of pure functions"]
    disk[("Browser storage")]
  end
  subgraph server["Shared session only: Supabase"]
    act["One function for every action"]
    db[("Postgres<br/>row level security")]
    bell(["Private channel<br/>carries a version number"])
  end
  ui --> ai
  ui --> rules --> disk
  ui -- "scan the code" --> act --> db --> bell --> ui
```

- **Normal demo:** everything runs on your device. After the first load it works offline.
- **Shared session:** the same rules, written again in SQL. The browser may ask, only the database decides. A test checks that both versions give the same answers.
- **The product pictures** are original 3D models, built and rendered by the scripts in [art/](art).
- **The movement** is CSS and a little code of our own, without an animation library. Only transform, opacity and clip-path move, so a phone keeps up. With reduced motion every page is simply finished. Tests check both.

## Security in short

- Buyers can read only their own data. Factories see only totals. Nobody can become the host by asking.
- Prices, fees and totals are worked out on the server. Unknown fields are refused.
- Join, bid and pay are safe to repeat. Requests are limited per person and per network.
- A full phone number is never stored. There are no cookies, analytics or third-party scripts.
- The key in this repository is meant to be public. There is no admin key anywhere.

On every commit, 31 tests attack the database rules and 4 more check that the server and the browser agree on them. A daily job attacks the real server. What is **not** protected is listed in [SECURITY.md](docs/SECURITY.md).

## Run it yourself

You need Node 24. No keys are needed.

```bash
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run build` | Type check, build, prerender the landing page, write the security headers |
| `npm test` | 178 unit and server tests. The attacks run against a throwaway Postgres in memory. |
| `npm run test:e2e` | Every flow in Chrome, Firefox and WebKit. Run `npx playwright install` and `npm run build` first. |
| `npm run test:devices` | One laptop and two phones, as three browsers, sharing a live session on the real server |
| `npm run test:live` | Attacks the real server over the internet |
| `node scripts/evaluate.ts` | Repeats the AI evaluation |

To use your own server, run the files in [supabase/migrations](supabase/migrations) in order on a new Supabase project, and put its address and publishable key in [src/live/config.ts](src/live/config.ts).

## Presenting it

The one-minute version, step by step:

| Time | Screen | The point |
| --- | --- | --- |
| 0:00 | Landing page | Factories guess what will sell. |
| 0:08 | A student's message is matched | The model finds 499 others. |
| 0:24 | The hoodie order | ₹720 cannot win. |
| 0:38 | The bids | ₹610 takes the lead. |
| 0:48 | The student's receipt | ₹640.50, nothing hidden. |

Before you go on stage:

1. Open the site on the laptop you will use, while it is online, and open the AI page. When it says "Language model ready", the demo no longer needs Wi-Fi.
2. Run the demo once. It always starts from the same state and leaves your own data alone, so you can run it again straight away.
3. If you want phones to join, start the shared session shortly before. It needs the internet and lasts 24 hours. On one Wi-Fi network 30 phones get in at once and the rest one every two seconds, so ask a full room to use mobile data.

The arrow keys and a presenter's clicker move between steps.

## Screens

| | |
| --- | --- |
| ![Messages gather into groups as you scroll](docs/screenshots/story.webp) | ![A student's message is matched, with the reasons](docs/screenshots/match.webp) |
| ![The order: who would stay at each price](docs/screenshots/order.webp) | ![A factory places a bid and sees its rank](docs/screenshots/maker.webp) |
| ![The admin accepts the winning bid](docs/screenshots/admin.webp) | ![1,735 messages placed by meaning](docs/screenshots/map.webp) |
| ![The measured AI results](docs/screenshots/ai.webp) | ![What is left from one order](docs/screenshots/business.webp) |

A bid placed on a phone moves the ranking on the laptop:

![A phone and a laptop showing the same bid](docs/screenshots/live.webp)

![Three screens on a phone, in dark mode](docs/screenshots/phone.webp)

## Where things are

```
src/ai/        tokenizer, model, scoring, grouping, and the worker they run in
src/data/      the rules, prices, ranking, costs, and the demo's data
src/demo/      the guided demo
src/eggs/      what is hidden on the site (no peeking)
src/landing/   the hoodie and the scroll story
src/live/      the shared session
src/pages/     one file per screen
src/parts/     pieces shared by several screens
src/ui/        buttons, fields, dialogs, messages
art/           scripts that model and render the products in Blender
scripts/       build steps, the evaluation, and the generators for the demo data
supabase/      database migrations and the tests that attack them
tests/         browser tests
docs/          evaluation, security, limitations, judge questions, slides
```

## Credits

- Language model: [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2), Apache 2.0, run by [ONNX Runtime Web](https://onnxruntime.ai), MIT
- Outline of India: [MapSVG](https://mapsvg.com/maps/india) through [svg-maps](https://www.npmjs.com/package/@svg-maps/india), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), simplified
- Type: [Geologica](https://fonts.google.com/specimen/Geologica) and [Figtree](https://fonts.google.com/specimen/Figtree), SIL Open Font License
- Icons: [Phosphor](https://phosphoricons.com), MIT
- Student numbers: [AISHE 2021-22](https://pib.gov.in/PressReleasePage.aspx?PRID=1999713). Every other market figure is our guess, and is labelled as one.
