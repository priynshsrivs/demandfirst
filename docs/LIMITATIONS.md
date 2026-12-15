# Known limitations (be upfront with judges)

1. **No real backend yet.** All data lives in the browser (`localStorage`) and syncs between tabs of the same browser with `BroadcastChannel`. Two different laptops do not share state. Supabase (auth, Postgres, realtime) is on the roadmap, not wired in.
2. **Payments, SMS and the ₹49 commitment are simulated.** The OTP is shown on screen as a "demo SMS"; checkout and escrow do not move money. Production would use an SMS gateway (e.g. MSG91) and UPI escrow (e.g. Razorpay Route).
3. **Manufacturers are seeded personas.** Their counter-bids come from a simple rule (each has a hidden floor price and retakes #1 if it can stay above it), not from real factories.
4. **Pools hold aggregate counts.** The hoodie pool has 500 buyers, but only a sample of representative demand texts is stored for clustering and explanations.
5. **Commission history (Jul–Nov) is illustrative pilot data.** December is computed live from what happens in the demo. The market-size figure on `/pitch` is our own bottom-up estimate.
6. **Embedding model download.** The real model (all-MiniLM-L6-v2, about 23 MB) loads from the Hugging Face CDN on first use and takes 10–20 seconds. Demo mode deliberately uses the offline fallback so stage Wi-Fi can't stall the story. The fallback is a lexical-hash embedding with synonym normalisation: robust for this data, but not truly semantic.
7. **Thresholds are tuned on small data.** Match threshold 0.50 and clustering threshold 0.42 were tuned on about 30 demands across 4 categories. Real data would need evaluation against labelled pools and probably per-category thresholds.
8. **Attribute extraction is rule-based.** It knows a fixed list of products, colours, materials and sizes. An LLM or a trained extractor would generalise better.
9. **Fake-demand detection is basic.** OTP and deposits raise the cost of fake demand; the "flagged" counts are seeded, and there is no device fingerprinting or anomaly model yet.
10. **No authentication.** The role switcher lets anyone act as buyer, manufacturer or admin, which is right for a demo and wrong for production.
11. **Lighthouse mobile performance is 95 on the live site (91 on a local preview), not 100.** The main cost is self-hosted fonts and the CSS bundle on simulated slow 4G.

# Assumptions made

- Commission is charged to the buyer, itemised at checkout (₹610 + 5% = ₹640.50), not deducted from the manufacturer.
- "500 buyers" means 500 units of one hoodie each; the demo buyer becomes buyer 501.
- A pool can be awarded once it reaches its target quantity and has at least one quote; the top-ranked quote (not simply the cheapest) wins.
- Manufacturers only see pools with at least 80% verified buyers.
- Ranking weights are 65% price, 20% rating, 15% delivery speed.
- Hash routing (`/#/pitch`) so the static build works on GitHub Pages without server rewrites.
- GitHub Pages for hosting, since no Supabase or Vercel keys were provided.
