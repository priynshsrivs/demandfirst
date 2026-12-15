# DemandFirst

**Don't manufacture and hope people buy. Find buyers, then manufacture.**

DemandFirst is reverse e-commerce with an AI layer. Buyers post what they want in plain language. AI clusters scattered demand into verified pools. Manufacturers bid down in a reverse auction to fulfil each pool, and buyers pay only after a quote is accepted, with a transparent 5% platform fee.

**Live demo:** https://priynshsrivs.github.io/demandfirst/

![Landing page](docs/screenshots/01-landing.png)

## Setup (3 commands)

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # clustering and attribute-extraction tests
```

No keys are needed. All data runs on a local mock API in the browser (`localStorage`, synced across tabs with `BroadcastChannel`). Optional: copy `.env.example` to `.env` and set `VITE_EMBEDDINGS_URL` to your own server-side embeddings proxy.

Other scripts: `npm run build` (typecheck and production build), `npm run screenshots` (needs `npx vite preview --port 4173` running and Chrome installed).

## What works end to end

| Role | Flow |
| --- | --- |
| Buyer | Post a demand, see it embedded and matched to a pool with a "why you were grouped" explanation, verify by OTP or a ₹49 refundable commitment, join, track progress, pay after the award with the 5% fee itemised. If nothing matches, start a new pool. |
| Manufacturer | Browse pools with at least 80% verified buyers (aggregate units, buyers' ceiling, locations), submit a quote with a live predicted rank and "price to win" hint, bid down. Rival manufacturers counter-bid automatically when they still have room above their hidden floor. |
| Admin / institution | KPIs (open pools, verified share, GMV, commission earned), close an auction and award the top-ranked quote, verification breakdown, demand by city, commission by month, and an **AI clustering lab** that re-clusters every raw demand from scratch with a threshold slider. |
| Everyone | Pool pages with progress bar, deadline countdown, bulk price tiers, live leaderboard, activity feed; hyperlocal demand map; `/pitch` business page; dark and light mode; one-click **Reset demo**; guided **Demo mode**. |

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (React 19 + TypeScript + Tailwind v4 + shadcn/ui)"]
    UI["Pages: Landing, Pools, Buyer, Manufacturer, Admin, Map, Pitch"]
    Tour["Demo mode (12-step tour)"]
    Store["Local mock API<br/>store.ts: actions + selectors"]
    AI["AI layer<br/>attributes.ts, embeddings.ts, clustering.ts"]
    LS[("localStorage")]
    BC(["BroadcastChannel<br/>live sync between tabs"])
  end
  EP["Optional embeddings proxy<br/>VITE_EMBEDDINGS_URL<br/>(key stays server-side)"]
  HF["Hugging Face CDN<br/>all-MiniLM-L6-v2 via Transformers.js"]
  OSM["OpenStreetMap tiles"]

  UI --> Store
  Tour --> UI
  UI --> AI
  AI -- "1. if configured" --> EP
  AI -- "2. default" --> HF
  AI -- "3. offline fallback" --> AI
  Store <--> LS
  Store <--> BC
  UI --> OSM
```

### How the clustering works

1. **Attribute extraction** (`src/lib/attributes.ts`): deterministic rules pull out product (with synonyms: hoodie, hoody, sweatshirt, pullover), sizes (S–XXL, 1 L, 200 pages, A4), colours, materials, customisation (embroidered logo, engraving, insulated) and the price ceiling ("under 800", "budget 750", "₹420").
2. **Embeddings** (`src/lib/embeddings.ts`), tried in order and never throwing:
   1. your own endpoint, if `VITE_EMBEDDINGS_URL` is set (POST `{texts}`, returns `{embeddings}`);
   2. **all-MiniLM-L6-v2** running in the browser through Transformers.js (real 384-dimension sentence embeddings, about 23 MB downloaded once from the Hugging Face CDN);
   3. a deterministic lexical-hash embedding (synonym-normalised words, character trigrams and bigrams hashed into 384 dimensions), so the demo never fails offline.
3. **Scoring** (`src/lib/clustering.ts`): hybrid score = 70% cosine similarity to the pool centroid + 20% attribute coverage + 10% product agreement (a different product is penalised). Match threshold is 0.50.
4. **Clustering lab**: average-linkage agglomerative clustering on the pairwise hybrid score (threshold 0.42), then shared attributes per cluster.
5. **Explanation**: every match lists the cosine score, shared attributes, attributes kept as variants (sizes, colours), whether the buyer's ceiling covers the best bid, and the most similar existing demands.

Measured on the seed data, both providers recover the 4 seeded pools exactly and leave the 3 unrelated demands unclustered. With MiniLM, correct matches score 0.73–0.86 and the best wrong pool scores at most 0.29 (see `src/lib/clustering.test.ts` for the offline model).

### Reverse auction ranking

`score = 0.65 × (best price / price) + 0.20 × (rating / 5) + 0.15 × (fastest delivery / delivery)`. Bids can only go down. The quote dialog binary-searches the highest price at which a manufacturer would rank #1.

## Seed data

- **VIT custom batch hoodie** (hero): 500 buyers across VIT Vellore, Chennai, AP and Bhopal, target 400, ceiling ₹800, quotes ₹720 (Ludhiana Woollens), ₹650 (Erode Apparel Works) and **₹610 (Tiruppur Knit Co., wins)**. Buyer pays ₹610 + ₹30.50 fee = ₹640.50.
- **Insulated campus steel bottle**: 412 of 600, two quotes.
- **A4 ruled notebooks, set of 6**: 1,180 of 1,500, three quotes.
- **65% mechanical keyboard**: 37 of 150, no quotes (shows the empty state).
- **Riviera fest tees**: a delivered pilot pool, for commission history.

## 60-second demo script

Click **Demo mode** in the header. It resets the data and pins the offline embedding model so stage Wi-Fi can't stall it. Press **Next** on each card.

| Time | Screen | Say |
| --- | --- | --- |
| 0:00 | Landing | "500 VIT students want the same hoodie, spread over 4 campuses. No factory sees that as one order." |
| 0:08 | Buyer | "A student types what they want, in their own words, with a price ceiling." |
| 0:15 | Match | "We embed it, compare it with every pool by cosine similarity and extract attributes. This panel says exactly why it was grouped: same product, navy, campus logo. Size L stays a variant." |
| 0:25 | Join | "OTP verification filters fake demand. Now they're buyer 501." |
| 0:30 | Pool | "Target 400 met. Each volume tier drops the price. Three verified manufacturers bid down: ₹720, ₹650, ₹610." |
| 0:38 | Manufacturer | "Factories see pre-sold, verified demand: units, ceiling, location. They see their rank live." |
| 0:44 | Admin | "Bidding closes, the top-ranked quote wins: ₹610." |
| 0:48 | Checkout | "Only now does the buyer pay: ₹610 plus a 5% fee shown upfront, ₹640.50 against an ₹800 ceiling." |
| 0:54 | Admin, map, pitch | "We book about ₹15,000 commission on one campus order. That's DemandFirst: find buyers, then manufacture." |

The full tour has 12 steps and runs in under 3 minutes. Tip: open the manufacturer view in a second tab: bids and joins sync live between tabs.

## Screens

| | |
| --- | --- |
| ![Pools](docs/screenshots/02-pools.png) | ![AI match](docs/screenshots/03-buyer-ai-match.png) |
| ![Pool detail](docs/screenshots/04-pool-detail.png) | ![Manufacturer quote](docs/screenshots/05-maker-quote.png) |
| ![Admin](docs/screenshots/06-admin.png) | ![Checkout](docs/screenshots/07-checkout.png) |
| ![Map](docs/screenshots/08-map.png) | ![Pitch](docs/screenshots/09-pitch.png) |
| ![Dark mode](docs/screenshots/10-pool-detail-dark.png) | ![Mobile](docs/screenshots/11-mobile-landing.png) |

## Quality checks

- Lighthouse on the live landing page (mobile, simulated slow 4G): 95 performance, 100 accessibility, 100 best practices, 100 SEO. Desktop preset: 100 in all four.
- Keyboard: skip link, visible focus rings, Radix dialogs and tabs with focus trapping, Escape closes dialogs, labelled form fields, `aria-live` for match results.
- No console errors across the scripted run of every screen (`npm run screenshots` fails if any appear).
- No secrets in the repo. The optional embeddings endpoint is meant to be your own proxy that holds the key server-side.

## Known limitations

See [docs/LIMITATIONS.md](docs/LIMITATIONS.md). Pitch outline: [docs/PITCH_OUTLINE.md](docs/PITCH_OUTLINE.md).

## Project layout

```
src/
  lib/attributes.ts     rule-based attribute extraction
  lib/embeddings.ts     endpoint -> MiniLM in browser -> offline fallback
  lib/clustering.ts     hybrid score, pool matching, agglomerative clustering, explanations
  lib/ranking.ts        reverse-auction scoring and price-to-win
  lib/match.ts          glue between the store and the AI layer
  data/seed.ts          hero pool and supporting pools
  data/store.ts         local mock API, persistence, cross-tab sync, simulated rival bids
  demo/tour.tsx         guided demo mode
  pages/                Landing, Pools, PoolDetail, Buyer, Maker, Admin, MapPage, Pitch
```
