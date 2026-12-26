# DemandFirst: the whole project in one document

**Don't manufacture and hope people buy. Find buyers, then manufacture.**

| | |
| --- | --- |
| Live site | https://priynshsrivs.github.io/demandfirst/ |
| Code | https://github.com/priynshsrivs/demandfirst |
| Front end | React 19, TypeScript, Vite 8, Tailwind CSS 4 |
| Back end | Supabase: Postgres, sign-in and realtime |
| AI | all-MiniLM-L6-v2, running inside the browser with ONNX Runtime Web |
| Scroll animation | Our own code: CSS `position: sticky`, one canvas and `requestAnimationFrame`. No animation library. |
| Hosting | GitHub Pages, tested and deployed by GitHub Actions |

## Contents

1. [The idea](#1-the-idea)
2. [What the product does](#2-what-the-product-does)
3. [Architecture](#3-architecture)
4. [Full tech stack](#4-full-tech-stack)
5. [Front end](#5-front-end)
6. [The scroll animation](#6-the-scroll-animation)
7. [All other movement](#7-all-other-movement)
8. [Design: colour, type, icons and pictures](#8-design-colour-type-icons-and-pictures)
9. [The AI](#9-the-ai)
10. [Bidding and price rules](#10-bidding-and-price-rules)
11. [Back end](#11-back-end)
12. [Security](#12-security)
13. [Offline use and speed](#13-offline-use-and-speed)
14. [Testing and deployment](#14-testing-and-deployment)
15. [The business](#15-the-business)
16. [What is real and what is simulated](#16-what-is-real-and-what-is-simulated)
17. [Limitations and next steps](#17-limitations-and-next-steps)
18. [Folder map and how to run it](#18-folder-map-and-how-to-run-it)

---

## 1. The idea

**The problem.** A factory makes products first and hopes they sell. At the same time, many people already want the same thing, but they ask in different words and in different places. Nobody adds those requests together, so no factory hears them.

**Our example.** 500 students on four campuses want a VIT hoodie. One writes "Navy VIT hoodie with embroidered logo". Another writes "garam pullover chahiye college ke naam ke saath". A factory will not make one hoodie, and it never learns that 500 people asked.

**The solution.** DemandFirst works in the opposite order:

1. People write what they want in their own words, with the most they would pay.
2. The AI finds the messages that mean the same thing and groups them into one order.
3. Factories compete by lowering their price.
4. A person accepts the best bid that keeps enough buyers. Only then does anyone pay, and only then is anything made.

**What is new.** Reverse commerce already exists. Alibaba and IndiaMART send one buyer's request to many sellers. Pinduoduo groups buyers around a product a merchant already listed. Kickstarter starts from a creator's idea. Our part is the step before all of those: reading scattered messages and working out that hundreds of them are one order.

## 2. What the product does

There are three roles, and one person can try all of them in the demo.

| Role | What they do |
| --- | --- |
| **Buyer** | Writes a demand, sees the match and the reasons, confirms a phone number (simulated), joins the order, pays after a bid is accepted (simulated) |
| **Manufacturer** | Sees confirmed totals only, never personal data. Places a bid and lowers it to win |
| **Admin** | Sees which sign-ups count and which are flagged, and accepts the winning bid |

### The main story, in numbers

| Step | Result |
| --- | --- |
| Hoodie sign-ups | 517 |
| Not counted | 12 unconfirmed and 5 flagged |
| Confirmed buyers | **500**, against a target of 400 |
| Highest price allowed | ₹800, our fee included |
| Bids | ₹720, ₹650 and ₹610 |
| Winner | **₹610**, because all 500 buyers would still pay it |
| Buyer pays | ₹610 + 5% fee (₹30.50) = **₹640.50** |

### Every screen

| Address | Screen | What it shows |
| --- | --- | --- |
| `#/` | Landing | The idea, the scroll story, real AI scores, the comparison with other services |
| `#/pools` | All orders | Every open order and its progress |
| `#/pools/:id` | One order | Specification, buyers who stay at each price, ranked bids |
| `#/buyer` | Buyer | Write a demand, see the match, join and pay |
| `#/maker` | Manufacturer | Place a bid and see the price needed to rank first |
| `#/admin` | Admin | Counted and uncounted sign-ups, accept a bid |
| `#/map` | Demand map | 1,735 messages placed by meaning. A new one travels to its place. |
| `#/ai` | AI | Try any message, read the test results and every mistake |
| `#/pitch` | Business | Costs and market size. Every assumption can be changed. |
| `#/live` | Share it live | Start a session that phones can join by QR code, and attack the server |
| `#/join/:code` | Join | Where the QR code leads |
| anything else | Not found | A page nobody has made yet |

There is also a **guided demo**: eleven steps in under three minutes, and a one-minute version. Every step builds its own state from the starting data, so refreshing, going back or running it twice always works.

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="screenshots/match-dark.webp">
  <img src="screenshots/match.webp" alt="A student's message is matched to the hoodie order with a score of 0.90." width="100%">
</picture></p>

## 3. Architecture

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="github/architecture-dark.webp">
  <img src="github/architecture-light.webp" alt="On your device, the pages use an AI worker and one set of rules, which writes to browser storage. In a shared session the pages call act() on Supabase, which checks every action and writes to Postgres. A private channel sends a version number back." width="100%">
</picture></p>

The app has one interface and three interchangeable modes behind it:

| Mode | Where the data lives | When it is used |
| --- | --- | --- |
| `local` | This browser's `localStorage`, kept in step between tabs | The normal demo. Works offline. |
| `tour` | Memory only, thrown away afterwards | The guided demo |
| `live` | Supabase Postgres, shared between devices | A shared session with phones |

The screens do not know which mode is on. They call the same functions (`postDemand`, `join`, `submitQuote`, `award`, `pay`) and [store.ts](../src/data/store.ts) sends the call to the right place.

**The rules exist twice, on purpose.** They are written in TypeScript for the offline demo ([rules.ts](../src/data/rules.ts)) and in SQL for the server ([rules.sql](../supabase/migrations/20261223120200_rules.sql)). In a shared session the browser may ask, but only the database decides. Automated tests check that both versions give the same answers.

### What happens to one message

```
Buyer types a message
   -> Web Worker: word rules read product, size, colour, price
   -> Web Worker: MiniLM turns the text into 384 numbers
   -> score against every open order, 0.36 or more is a match
   -> the screen shows the match, the reasons and what would change it
   -> Join -> rules check it -> saved in the browser, or by Postgres in a shared session
   -> shared session: every other device hears "version 42" and reads the new state
```

## 4. Full tech stack

### Front end

| Technology | Version | Why we use it |
| --- | --- | --- |
| [React](https://react.dev) | 19.3 | Components and state for every screen |
| [TypeScript](https://www.typescriptlang.org) | 5.9 | Catches mistakes before the code runs |
| [Vite](https://vite.dev) | 8.4 | Development server and production build |
| [Tailwind CSS](https://tailwindcss.com) | 4.3 | Styling, with our own colours, sizes and fonts as tokens |
| [React Router](https://reactrouter.com) | 7.18 | Moving between screens. Hash addresses work on any static host. |
| clsx, tailwind-merge | 2.1, 3.7 | Combining class names |
| [uqr](https://github.com/unjs/uqr) | 0.1 | Draws the QR code on the device |
| Canvas 2D, SVG | browser | Scroll story, demand map, charts |
| Service worker, Cache API | browser | Offline use |

There is no component library and no animation library. Buttons, dialogs, fields and messages are our own, in [src/ui](../src/ui).

### AI

| Technology | Why we use it |
| --- | --- |
| [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2), 8-bit, 23 MB | Pre-trained language model that turns text into 384 numbers |
| [ONNX Runtime Web](https://onnxruntime.ai) 1.31 | Runs the model in the browser with WebAssembly |
| Web Worker | Keeps the page smooth while the model works |
| Our own TypeScript | Tokenizer, attribute reader, score, clustering, explanations, evaluation |

### Back end

| Technology | Why we use it |
| --- | --- |
| [Supabase](https://supabase.com) | Hosted Postgres, guest sign-in and realtime |
| PostgreSQL, PL/pgSQL | Tables, access rules, and every business rule as a function |
| Row level security | A person can read only their own personal rows |
| Supabase Realtime | Tells other devices that something changed |
| pg_cron | Deletes expired sessions and guests every hour |
| supabase-js 2 | The browser's connection to Supabase |

### Pictures, testing and delivery

| Technology | Why we use it |
| --- | --- |
| Blender with Python (NumPy, Pillow, fontTools) | 3D models and renders of the hoodie and the other products |
| AVIF and WebP | Small picture files, two sizes each |
| [Vitest](https://vitest.dev) 5 | Unit and server tests |
| [PGlite](https://pglite.dev) | A throwaway Postgres in memory, used by the attack tests |
| [Playwright](https://playwright.dev) 1.66 | Tests in Chrome, Firefox and WebKit (Safari's engine) |
| axe-core | Accessibility checks |
| Prettier | One code format |
| GitHub Actions, GitHub Pages | Test, build and publish on every push |

## 5. Front end

**Structure.** One file per screen in [src/pages](../src/pages), shared pieces in [src/parts](../src/parts), basic controls in [src/ui](../src/ui). [Shell.tsx](../src/parts/Shell.tsx) holds the header, menu and footer around every screen.

**State.** There is no Redux or similar library. The whole state is one immutable object in [store.ts](../src/data/store.ts), read through React's `useSyncExternalStore`. A `BroadcastChannel` keeps several tabs of the same browser in step.

**Loading.** The landing page is turned into finished HTML at build time ([build-static.ts](../scripts/build-static.ts)). It can be read before any JavaScript runs, and React then takes it over (hydration). The other screens are separate files that load when needed. They are also fetched ahead, so the demo survives a lost connection.

**Responsive design.** Phones get their own layout, not a squeezed desktop: a role switch at the bottom, dialogs that slide up, and a scroll story with the picture above the words. CSS container queries let the hero picture arrange its messages by its own width. Automated tests cover widths of 360, 390, 768, 1280 and 1920 pixels.

**Accessibility.** The site can be used by keyboard alone. Pictures and charts have text versions, headings that animate word by word are still read as one sentence, and people who ask their system for less movement get a complete still version. axe-core checks run in CI.

## 6. The scroll animation

This is the "one scene, six steps" part of the landing page. 1,735 messages turn into groups, one group turns into a hoodie, factories bid, and the price is added up. The code is in [Story.tsx](../src/landing/Story.tsx) (words and layout) and [Stage.tsx](../src/landing/Stage.tsx) (the moving picture).

![Scattered messages, groups, a stitched hoodie, a priced hoodie, falling bids and the final price](screenshots/story.webp)

### How it works

The code samples below are shortened.

**1. The picture stays while the words scroll.** The layout has two columns. The words are an ordinary list with six tall items. The picture beside them has `position: sticky`, so the browser holds it in place. We never take over the scroll wheel: the page scrolls normally.

```css
.story-stage { position: sticky; top: 5.25rem; height: calc(100svh - 6.5rem); }
.story-scene { min-height: 125vh; }   /* each step is a little taller than the screen */
```

**2. Scroll position becomes time.** We measure how far the list has moved and divide by the height of one step. The result, `t`, runs from 0 to 6: one unit per step. Scrolling up runs the story backwards.

```ts
const goalT = () => Math.min(6, Math.max(0, (pin - track.getBoundingClientRect().top) / unit));
```

**3. The movement is smoothed.** A mouse wheel jumps in steps. So the picture does not jump to the new `t`. In each frame it covers part of the remaining distance, which feels like a soft follow. The formula uses the real time between frames, so the speed is the same on 60 Hz and 120 Hz screens. When the picture arrives, the loop stops.

```ts
cur = cur + (to - cur) * (1 - Math.exp(-dt / 85));
```

**4. One canvas draws all messages.** Each of the 1,735 messages is a short rounded line on a single `<canvas>`. As separate page elements they would be too slow for a phone.

**5. Every dot has a place in each scene.** Before the story starts, we calculate four positions:

| Position | Where it comes from |
| --- | --- |
| A: the wall of messages | A tidy random layout. It uses a fixed seed, so it is always the same. |
| B: the map | The real AI output, reduced from 384 numbers to 2 |
| C: the hoodie | One of 500 stitches, traced from the 3D hoodie's own seams |
| D: the bidding ladder | The highest price that buyer would pay |

A dot's position is then a blend between two places, for example `A + (B - A) * ease(progress)`. Each dot starts at a slightly different moment and takes a slightly curved path, so the crowd moves like people and not like a block.

**6. The timeline.**

| `t` | What happens |
| --- | --- |
| 0 to 0.6 | A wall of messages. Some can be read. |
| 0.6 to 1.5 | Messages shrink into dots and travel to their place on the map. The hoodie group lights up. |
| 1.4 to 2.0 | The names and sizes of the groups appear |
| 2.0 to 2.7 | Other groups fade. The 17 uncounted sign-ups turn red and fall away. 500 dots become stitches, and the counter runs to 500. |
| 3.0 to 3.9 | The stitches become the photo-like hoodie, and each part shows its cost |
| 4.0 to 4.9 | The 500 dots move to the price each buyer would pay. The bid line drops through ₹720, ₹650 and ₹610. Buyers it loses turn pale. |
| 5.0 to 6.0 | The price tag adds up line by line to ₹640.50 |

The numbers on screen are not typed into the animation. "Only 200 stay" is counted from the same 500 price limits that the app uses.

**7. It loads only when needed.** The animation code is downloaded when the visitor gets near it. An `IntersectionObserver` starts and stops the drawing, a `ResizeObserver` recalculates the layout when the size changes, and a `MutationObserver` changes the colours when dark mode is switched on.

**8. There is always a still version.** With reduced motion, each step shows a finished picture instead ([Stills.tsx](../src/landing/Stills.tsx)). Without JavaScript, the words, the priced hoodie and the price tag remain.

## 7. All other movement

The rules are written at the top of [motion.css](../src/motion.css). Every movement says something, only `transform`, `opacity` and `clip-path` move, nothing runs for ever, and nobody has to wait. A browser test checks this on eleven screens.

| Effect | How it is made |
| --- | --- |
| **Opening screen:** messages arrive first, then the hoodie is "made" from the hem up | CSS keyframes. `clip-path` uncovers the hoodie while a white line moves up like a machine. |
| **Depth in the hero:** things move slightly with the mouse | The pointer position is stored in two CSS variables, and layers move by different amounts |
| **Hero messages fall as you scroll away** | CSS scroll-driven animation, `animation-timeline: view()`. Browsers without it simply skip the effect. |
| **Thread under the header** shows how far down the page you are | CSS `animation-timeline: scroll(root)` |
| **Headings arrive word by word** | Each word is its own box and rises from behind its line, a few hundredths of a second after the last |
| **Sections appear when you reach them** | One `IntersectionObserver` sets `data-in="yes"`, and CSS does the rest ([motion.ts](../src/lib/motion.ts)) |
| **A product glides from the list to its own page** | The old and new positions are measured, and the Web Animations API moves the picture between them (the FLIP technique) |
| **Dark mode spreads from the switch like a lamp** | View Transitions API with a growing `clip-path` circle. Other browsers switch at once. |
| **Buttons and threads fly when an order is settled** | A two-second canvas drawing with simple gravity ([threads.ts](../src/ui/threads.ts)) |
| **Springy movement** | A CSS `linear()` curve that goes slightly too far and comes back |
| **Icons answer the pointer** | Each icon has its own small movement: an arrow slides, a pencil tilts |

Six small surprises are hidden on the site. The footer counts how many you have found and gives hints. They never touch an order, a bid or a price, and they stay silent during the guided demo.

## 8. Design: colour, type, icons and pictures

**Direction.** Friendly, colourful and professional. Navy is the colour of the hoodie. Marigold is the one bright accent, and it always carries dark text so it stays readable.

| Use | Light mode | Dark mode |
| --- | --- | --- |
| Background | `#F4F6FB` | `#0D1528` |
| Surface | `#FFFFFF` | `#17213C` |
| Text | `#14203A` | `#EDF1FA` |
| Secondary text | `#54607A` | `#A9B4CC` |
| Accent | `#FFBF2F` | `#FFC548` |
| Good | `#1A7046` | `#7FD3A3` |
| Warning | `#8A4B00` | `#F3B562` |
| Error | `#B8281F` | `#FF9D92` |

All colours are CSS variables in [index.css](../src/index.css), so dark mode is one class on the page. Green, orange and red are used only for status, never as decoration.

**Type.** [Geologica](https://fonts.google.com/specimen/Geologica) for headings and [Figtree](https://fonts.google.com/specimen/Figtree) for reading. Both are open fonts and are served from our own site, cut down to the letters we need. The ₹ sign has its own 1 kB file. The fallback font is resized to the same width, so the text does not jump when the real font arrives.

**Icons.** [Phosphor](https://phosphoricons.com), in a two-tone style with a marigold fill. Only the icons we use are included.

**Product pictures.** They are original 3D models, not stock photos. For the hoodie, a Blender script cuts flat pattern pieces, sews them around a body with a cloth simulation, and renders the result ([art](../art)). The 500 stitches in the scroll story come from the same model and camera, which is why they fit the picture exactly.

## 9. The AI

The model is pre-trained. We did not train it. Our work is the system around it: reading, scoring, grouping, explaining and testing.

### Matching one message

| Step | What happens | Code |
| --- | --- | --- |
| 1. Read | Word rules find product, size, colour, material and price, and understand refusals such as "not a hoodie" | [attributes.ts](../src/ai/attributes.ts) |
| 2. Tokenize | The text is cut into the word pieces the model knows | [tokenizer.ts](../src/ai/tokenizer.ts) |
| 3. Embed | MiniLM returns numbers for each piece. Their average, scaled to length 1, is the meaning: 384 numbers. | [minilm.ts](../src/ai/minilm.ts) |
| 4. Score | The message is compared with the average of every order | [scoring.ts](../src/ai/scoring.ts) |
| 5. Decide | The best order wins if it scores 0.36 or more | [scoring.ts](../src/ai/scoring.ts) |
| 6. Explain | The app shows each part of the score. For "what would change this", it edits the message and runs the model again. | [match.ts](../src/ai/match.ts) |

```
score = 0.65 × meaning + 0.30 × product + 0.05 × shared details
```

- **Meaning** is the cosine similarity between the message and the order.
- **Product** is +1 for the same product, 0 if unknown, and −1 for a different or refused product.
- **Shared details** are things like colour and size that are common in that order.

The product part matters. By meaning alone, a VIT t-shirt looks 0.65 similar to the VIT hoodie order. The product check keeps it out.

### Grouping from nothing

[cluster.ts](../src/ai/cluster.ts) can also build the groups without any existing orders. It scores every pair of messages and keeps joining the two most similar groups until nothing scores 0.17 or more (average-linkage clustering). The nearest-neighbour-chain method needs about n² steps instead of n³, so all 1,735 messages can be grouped in the browser.

### The map

A map of 384 dimensions cannot be drawn, so t-SNE reduces it to two. The map is approximate: trust the groups, not the exact distances.

### Results

We labelled 252 synthetic messages with typos, Hinglish, vague wishes and near misses. Half chose the weights and limits. The other half was kept back, and these are its results:

| Method | Precision | Recall | F1 | Grouping, pair F1 |
| --- | ---: | ---: | ---: | ---: |
| Keywords only | **0.97** | 0.84 | 0.90 | 0.80 |
| Meaning only | 0.79 | 0.91 | 0.85 | 0.52 |
| **Both, as the app uses them** | 0.94 | **0.93** | **0.93** | **0.88** |

The lead over keywords is **not** statistically certain on a set this small. It is clearest on vague wishes: 11 of 15 right, against 6 for keywords. Every mistake is listed in [EVALUATION.md](EVALUATION.md).

**Why in the browser?** No message is sent away to be matched, running it costs us nothing, and it works offline. If the model cannot load, matching continues with product words only, and the app says so.

## 10. Bidding and price rules

1. Only confirmed sign-ups count. Unconfirmed and flagged ones are listed separately.
2. The buyer pays the bid plus 5%. That total can never be above the order's ceiling.
3. A bid can only go down, and a new bid cannot be slower than the last one.
4. A bid can win only if enough buyers would still pay it to reach the target.
5. Among those bids, rank decides: **65% price, 20% rating, 15% delivery time**.
6. A person accepts the winner. Buyers whose limit is below the final price are released and owe nothing.

| Bid | Buyer pays | Buyers who stay | Result |
| ---: | ---: | ---: | --- |
| ₹720 | ₹756.00 | 200 | Cannot win: the target is 400 |
| ₹650 | ₹682.50 | 440 | Can win |
| **₹610** | **₹640.50** | **500** | **Wins** |

## 11. Back end

The back end is used by shared sessions. There is no separate application server: the rules run inside Postgres, next to the data. The files are in [supabase/migrations](../supabase/migrations).

### Tables

All tables are in a private schema named `app`, which the public API does not expose.

| Table | What it holds |
| --- | --- |
| `workspaces` | One separate copy of the demo per session, deleted after 24 hours |
| `seats` | Who is host, buyer or manufacturer. Only the server writes it. |
| `pools` | The orders: specification, target, ceiling, result |
| `makers` | The factories |
| `quotes` | Bids and their history |
| `demands` | What each person wrote |
| `memberships` | Who joined which order. One place per person per order. |
| `activity` | The news list |
| `phone_codes` | Hashed codes of the simulated text messages |
| `rate_limits` | Counters against flooding |
| `secrets` | The key for hashes, made inside the database |
| `seed` | The starting data |

### Functions a browser can call

| Function | Purpose |
| --- | --- |
| `new_guest()` | Creates a guest account with a random id. No name or email is asked for. |
| `open_workspace()` | Starts a session and makes you its host |
| `enter_workspace(code)` | Joins with a code from the host's screen |
| `read_state(ws)` | Returns what you are allowed to see |
| `act(ws, action, args)` | **Every change goes through this one function** |

`act()` accepts eleven actions: `post_demand`, `send_code`, `confirm_code`, `pay_deposit`, `join`, `create_pool`, `submit_quote`, `rival`, `award`, `pay` and `reset`. For each request it:

1. checks who you are, and how many requests you have sent;
2. looks up your seat in the database, never in the request;
3. refuses any field the action does not need, such as a price on a payment;
4. locks the order it is about, so two people cannot change it at the same moment;
5. applies the rule and writes the result in one transaction;
6. raises the version number and tells the other devices, if the change is one they can see.

### Live updates

A private realtime channel sends only a version number, for example "version 42". Each device then reads the new state through `read_state()`, so nobody can receive data they may not see. If the channel fails, the app asks again every few seconds.

![A phone places a bid of ₹600, and the ranking on the laptop moves](screenshots/live.webp)

## 12. Security

- **The browser may ask, only the database decides.** Prices, fees, totals and roles are worked out on the server.
- **Row level security** is on for every table. Buyers read only their own data, and factories see only totals.
- **Safe to repeat.** Pressing Join, Bid or Pay twice changes nothing the second time.
- **Limits** on requests per person, per network and overall.
- **Little personal data.** A full phone number is never stored: only a keyed hash and the last two digits. There are no cookies, analytics or third-party scripts.
- **Strict Content Security Policy.** It starts from "nothing is allowed". Inline scripts and styles are blocked.
- **No secret keys** in the code. The one key in the repository is Supabase's publishable key, which is meant to be public.
- **Tests that attack.** 31 tests try to break the rules on every commit, and a daily job attacks the real server.

What is not protected is listed openly in [SECURITY.md](SECURITY.md).

## 13. Offline use and speed

- A service worker keeps the app on the device after the first visit. The AI model has its own cache.
- The model runs in a Web Worker, so typing and scrolling stay smooth.
- The vectors of all 1,735 demo messages are calculated beforehand and stored as 8-bit numbers.
- Screens, the scroll story and the server code load only when they are needed.
- Pictures come in AVIF and WebP, in two sizes. The browser takes the one that fits.

The normal demo needs no internet once the model has loaded. A shared session does.

## 14. Testing and deployment

| Check | What it covers |
| --- | --- |
| 178 unit and server tests | Rules, prices, scoring, clustering, 31 attacks on the database, 4 checks that browser and server agree |
| Browser tests in 7 setups | Every flow in Chrome, Firefox and WebKit, from 360 to 1920 pixels, in light and dark |
| Accessibility and keyboard tests | axe-core, and complete runs without a mouse |
| Offline and motion tests | The demo without a network, and which properties are allowed to move |
| Two-device test | One laptop and two phones, as three browsers, on the real server |
| Daily live attack | Tries to read, forge and flood the real server |

On every push to `main`, GitHub Actions installs the project, checks for known vulnerabilities, checks the format, runs the tests, builds the site, runs the seven browser setups side by side, and publishes only if everything passes. The setup is in [deploy.yml](../.github/workflows/deploy.yml).

## 15. The business

DemandFirst earns a 5% fee, shown to the buyer as its own line. The factory pays nothing.

| One hoodie order | Amount |
| --- | ---: |
| Goods, 500 × ₹610 | ₹3,05,000 |
| Our fee, 5% | ₹15,250 |
| Tax inside the fee (18% GST) | −₹2,326 |
| Payment charges, 2% | −₹6,405 |
| Refunds, 3% of the fee after tax | −₹388 |
| Reserve for problems, 1% | −₹3,050 |
| Messages | −₹300 |
| **Left** | **about ₹2,781** |

This is thin, and we say so. Payment charges are the largest cost. With running costs of ₹60,000 a month, which is a guess, we would need 22 orders like this every month. Every number can be changed on the [Business page](https://priynshsrivs.github.io/demandfirst/#/pitch).

**First market.** Campuses. India has 4.33 crore students in higher education ([AISHE 2021-22](https://pib.gov.in/PressReleasePage.aspx?PRID=1999713)). Every other market figure is our estimate and is labelled as one.

## 16. What is real and what is simulated

| Real | Made up or simulated |
| --- | --- |
| The language model and the matching | Every buyer, factory, message and order |
| The rules for bidding, ranking and pricing | The rival factories that answer your bid |
| The shared server, its access rules and the attack tests | Text messages, payments and the ₹49 commitment |
| The measured AI results | The messages they were measured on. They are synthetic. |

## 17. Limitations and next steps

**Limitations**

- No real customer has used it, and no factory has bid.
- The AI misses some vague wishes. "Something to keep my chai hot till noon" finds no order.
- Hinglish in English letters works. Devanagari and other scripts are not read.
- It was tested with four open orders. Hundreds of similar orders would need new limits and a new test.
- Production, delivery, returns and quality checks are not built.
- It has not been tested on a real iPhone, only in Safari's engine on a computer.

The full list is in [LIMITATIONS.md](LIMITATIONS.md).

**Next steps**

1. Run a pilot with one campus, one product and one factory that will quote.
2. Collect real messages, label them and repeat the AI test.
3. Add a real text message service and a licensed payment partner.
4. Measure how many confirmed buyers really pay. That number decides whether the business works.

## 18. Folder map and how to run it

```
src/ai/        tokenizer, model, scoring, grouping, and the worker they run in
src/data/      the rules, prices, ranking, costs and demo data
src/demo/      the guided demo
src/eggs/      the hidden surprises
src/landing/   the hoodie and the scroll story
src/live/      the shared session
src/pages/     one file per screen
src/parts/     pieces shared by several screens
src/ui/        buttons, fields, dialogs, icons
art/           Blender and Python scripts for the product pictures
scripts/       build steps, the AI evaluation and the demo data
supabase/      database migrations and the tests that attack them
tests/         browser tests
docs/          this file, evaluation, security, limitations, judge questions, slides
```

You need Node 24. No keys are needed.

```bash
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run build` | Checks the types, builds the site and writes the landing page as HTML |
| `npm test` | Runs the unit, rule and attack tests |
| `npm run test:e2e` | Runs the browser tests. First run `npx playwright install` and `npm run build`. |
| `node scripts/evaluate.ts` | Repeats the AI evaluation |

### More documents

- [EVALUATION.md](EVALUATION.md): how the AI was measured, with every mistake
- [SECURITY.md](SECURITY.md): threats, protections and gaps
- [LIMITATIONS.md](LIMITATIONS.md): everything that does not work yet
- [JUDGE_QA.md](JUDGE_QA.md): twenty hard questions with short answers
- [PITCH_OUTLINE.md](PITCH_OUTLINE.md): the ten slides

### Credits

all-MiniLM-L6-v2 (Apache 2.0), ONNX Runtime Web (MIT), Phosphor Icons (MIT), Geologica and Figtree (SIL Open Font License), and the outline of India from MapSVG through svg-maps (CC BY 4.0).
