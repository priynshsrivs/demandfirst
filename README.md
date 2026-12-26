<h1 align="center">
  <a href="https://priynshsrivs.github.io/demandfirst/"><picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/github/banner-dark.webp">
    <img src="docs/github/banner-light.webp" alt="DemandFirst. Don't manufacture and hope people buy. Find buyers, then manufacture." width="100%">
  </picture></a>
</h1>

<p align="center">
  <a href="https://priynshsrivs.github.io/demandfirst/"><img src="docs/github/button-demo.png" alt="Open the live demo" height="52"></a>
  <a href="https://priynshsrivs.github.io/demandfirst/#/ai"><img src="docs/github/button-ai.png" alt="Try to fool the AI" height="52"></a>
  <a href="https://priynshsrivs.github.io/demandfirst/#/live"><img src="docs/github/button-phone.png" alt="Bid from your phone" height="52"></a>
</p>

<p align="center">
  <a href="docs/PROJECT.md">The whole project in one document</a> ·
  <a href="docs/EVALUATION.md">Is the AI needed?</a> ·
  <a href="docs/JUDGE_QA.md">Twenty hard questions</a> ·
  <a href="docs/SECURITY.md">Security</a> ·
  <a href="docs/LIMITATIONS.md">Limitations</a> ·
  <a href="docs/PITCH_OUTLINE.md">Ten slides</a>
</p>

<p align="center"><a href="https://github.com/priynshsrivs/demandfirst/actions/workflows/deploy.yml"><img src="https://github.com/priynshsrivs/demandfirst/actions/workflows/deploy.yml/badge.svg" alt="Tests in seven browser setups"></a> <a href="https://github.com/priynshsrivs/demandfirst/actions/workflows/live.yml"><img src="https://github.com/priynshsrivs/demandfirst/actions/workflows/live.yml/badge.svg" alt="Daily attack on the live server"></a></p>

People ask for the same thing in different words and in different places. DemandFirst reads the messages, works out which ones are the same order, and lets factories bid to make it. Buyers pay only after a price is accepted, and only if it is inside their own limit.

<p><picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/screenshots/story.webp">
  <source media="(prefers-color-scheme: dark)" srcset="docs/github/film-dark.webp">
  <img src="docs/github/film-light.webp" alt="Scattered messages gather into groups by meaning. The hoodie group becomes one order of 500 buyers, factories bid, ₹610 keeps all 500, and each buyer pays ₹640.50." width="100%">
</picture></p>

Open the [live site](https://priynshsrivs.github.io/demandfirst/) and press "Run the demo" to see all of it: eleven steps, under three minutes. There is a one-minute version too.

## Say it your way. It finds everyone who means the same.

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/match-dark.webp">
  <img src="docs/screenshots/match.webp" alt="A student's message is matched to the hoodie order with a score of 0.90. 500 people want this too, and the best price so far is ₹640.50." width="100%">
</picture></p>

1. Simple rules read the product, size, colour and price from the text. The same reading tells a buyer when the order is not what they asked for ("You asked for black. This order is navy."), and gives the factory its size split.
2. A small language model, [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2), turns the text into 384 numbers that stand for its meaning.
3. `score = 0.65 × meaning + 0.30 × same product + 0.05 × shared details`. A different product counts against it. At 0.36 or more, the message joins.
4. The app shows every part of that sum.

## Factories compete on price

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/order-dark.webp">
  <img src="docs/screenshots/order.webp" alt="Who stays at each price. A bid of ₹720 keeps 200 buyers and needs 400. ₹650 keeps 440. ₹610 keeps all 500." width="100%">
</picture></p>

500 confirmed buyers want a VIT hoodie. The order needs 400. The highest limit is ₹800. The buyer pays the bid plus our 5%.

| Bid | Buyer pays | Buyers who would stay | |
| ---: | ---: | ---: | --- |
| ₹720 | ₹756.00 | 200 | Cannot win: fewer than 400 |
| ₹650 | ₹682.50 | 440 | Can win |
| **₹610** | **₹640.50** | **500** | **Wins** |

Another 17 sign-ups are listed but never counted: 12 were not confirmed and 5 were flagged.

How a bid wins:

- Enough buyers must still be willing to pay it to reach the target.
- Among those bids, rank decides: 65% price, 20% rating, 15% delivery time.
- A bid can only go down, and can never go over the ceiling.
- A person accepts the winner. Buyers whose limit is below the final price are released and owe nothing.

One hoodie order brings ₹15,250 in fees. After tax, payment charges, refunds, a reserve and messages, about ₹2,781 is left. You can change every assumption on the [Business page](https://priynshsrivs.github.io/demandfirst/#/pitch).

## Bid from a phone, watch the laptop

![A phone places a bid of ₹600, and the ranking on the laptop moves](docs/screenshots/live.webp)

[Start a shared session](https://priynshsrivs.github.io/demandfirst/#/live), scan the code with a phone, and bid from the phone. Then press "Send all" to attack the server and read its refusals.

## Is the AI needed? We measured it.

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/ai-dark.webp">
  <img src="docs/screenshots/ai.webp" alt="The measured results. Keywords only 0.90, meaning only 0.85, both together 0.93, each with its range." width="100%">
</picture></p>

Results on 126 synthetic messages the system had never seen:

| Method | Precision | Recall | F1 (95% range) | Grouping from nothing, pair F1 |
| --- | ---: | ---: | ---: | ---: |
| Keywords only | **0.97** | 0.84 | 0.90 (0.84 to 0.95) | 0.80 |
| Meaning only | 0.79 | 0.91 | 0.85 (0.78 to 0.91) | 0.52 |
| Both, as the app uses them | 0.94 | **0.93** | **0.93** (0.88 to 0.98) | **0.88** |

The lead over keywords is **not** statistically certain on a set this small, and keywords do better on precision and typos. Every mistake is listed in [EVALUATION.md](docs/EVALUATION.md).

## What is real, and what is not

| Real | Made up or simulated |
| --- | --- |
| The language model and the matching. They run on your device. | Every buyer, factory, message and order |
| The rules for bidding, ranking and pricing | The rival factories that answer your bid |
| The shared server, its access rules, and the tests that attack it | Text messages, payments and the ₹49 commitment |
| The measured AI results | The messages they were measured on. They are synthetic. |

## How it is built

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/github/architecture-dark.webp">
  <img src="docs/github/architecture-light.webp" alt="On your device, the pages use an AI worker (tokenizer, MiniLM, scoring) and one set of rules, which writes to browser storage. After a code is scanned, the pages call act() on Supabase. Every action goes through it to Postgres, which has row level security on every table. A private channel then sends a version number back to the pages." width="100%">
</picture></p>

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

<details>
<summary><b>All commands, and using your own server</b></summary>

| Command | What it does |
| --- | --- |
| `npm run build` | Type check, build, prerender the landing page, write the security headers |
| `npm test` | 178 unit and server tests. The attacks run against a throwaway Postgres in memory. |
| `npm run test:e2e` | Every flow in Chrome, Firefox and WebKit. Run `npx playwright install` and `npm run build` first. |
| `npm run test:devices` | One laptop and two phones, as three browsers, sharing a live session on the real server |
| `npm run test:live` | Attacks the real server over the internet |
| `node scripts/evaluate.ts` | Repeats the AI evaluation |

To use your own server, run the files in [supabase/migrations](supabase/migrations) in order on a new Supabase project, and put its address and publishable key in [src/live/config.ts](src/live/config.ts).

</details>

<details>
<summary><b>Presenting it: the one-minute version and a checklist</b></summary>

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

</details>

<details>
<summary><b>More screens</b></summary>

| | |
| --- | --- |
| ![1,735 messages placed by meaning](docs/screenshots/map.webp) | ![A factory places a bid and sees its rank](docs/screenshots/maker.webp) |
| ![The admin accepts the winning bid](docs/screenshots/admin.webp) | ![What is left from one order](docs/screenshots/business.webp) |

![Three screens on a phone, in dark mode](docs/screenshots/phone.webp)

</details>

<details>
<summary><b>Where things are in the code</b></summary>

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

</details>

Six more things are hidden on the site. The hoodie on the start page is ticklish.

## Credits

- Language model: [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2), Apache 2.0, run by [ONNX Runtime Web](https://onnxruntime.ai), MIT
- Outline of India: [MapSVG](https://mapsvg.com/maps/india) through [svg-maps](https://www.npmjs.com/package/@svg-maps/india), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), simplified
- Type: [Geologica](https://fonts.google.com/specimen/Geologica) and [Figtree](https://fonts.google.com/specimen/Figtree), SIL Open Font License
- Icons: [Phosphor](https://phosphoricons.com), MIT
- Student numbers: [AISHE 2021-22](https://pib.gov.in/PressReleasePage.aspx?PRID=1999713). Every other market figure is our guess, and is labelled as one.
