# DemandFirst: 10-slide pitch outline

Each slide maps to a screen in the live app, so you can switch to the product at any point.

1. **Title.** DemandFirst. "Don't manufacture and hope people buy. Find buyers, then manufacture." Team names, VIT. *(Landing hero)*

2. **The problem.** 500 VIT students want a batch hoodie. They're spread across 4 campuses and dozens of WhatsApp groups. Each pays retail or goes without. Meanwhile small manufacturers produce speculatively and discount unsold stock. *(Landing: problem framing)*

3. **The insight.** Reverse commerce is not new. What's missing is a way to recognise that "navy VIT hoodie, L, under 800", "hoody with vit chennai logo" and "warm sweatshirt with hood and campus logo" are the same order. That's the novelty: AI clustering of fragmented consumer demand.

4. **The product.** Three steps: post a demand in plain words; AI pools it with similar demand and explains why; verified manufacturers bid down in a reverse auction. Buyers pay only after a quote is accepted. *(Landing: how it works)*

5. **Live demo.** Demo mode, 60–90 seconds: post, match with explanation, OTP join, pool progress and tiers, leaderboard ₹720 / ₹650 / ₹610, award, checkout ₹640.50. *(Demo mode)*

6. **How the AI works.** Sentence embeddings (all-MiniLM-L6-v2, in the browser) with an offline fallback; cosine similarity to pool centroids; attribute extraction (product, size, colour, material, price ceiling); hybrid score 70/20/10; explainable output. Show the clustering lab with the threshold slider. *(Admin: AI clustering lab)*

7. **Trust.** Fake demand is the failure mode of every pre-order idea. OTP or a ₹49 refundable commitment; flagged demand is hidden from manufacturers; manufacturers are verified; funds are held in escrow until delivery. *(Admin: verification panel)*

8. **Business model.** 3–5% commission (₹15,250 on the hoodie pool alone), manufacturer plans ₹999–2,999 a month, institutional dashboard licences, analytics reports, logistics referrals. *(/pitch: revenue model)*

9. **Market and competition.** Beachhead: India's 4 crore+ higher-education students buying merch, stationery and hostel essentials in batches; then hostels, RWAs and corporate gifting. Comparison with Alibaba RFQ, IndiaMART, Pinduoduo and Kickstarter: none pool free-text consumer demand. *(Landing: comparison table; /pitch: market)*

10. **Roadmap and ask.** Month 1–2: VIT pilot across 4 campuses with 10 Tiruppur and Erode makers, real OTP and UPI escrow. Month 3–6: Supabase backend, manufacturer KYC, institutional dashboard sold to 5 colleges. Ask: a pilot with VIT's student council and introductions to apparel clusters. *(/pitch: roadmap)*
