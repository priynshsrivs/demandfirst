# Twenty hard questions

Short answers you can say out loud. Each one is true of the project as it stands. If you do not know something, say so: these answers do.

## The idea

**1. Why not just run a WhatsApp poll?**
If one group has already agreed on one hoodie, a poll is enough. A poll cannot find the 96 people in Chennai who asked for the same thing in other words. It does not check who is real, take a price limit from each person, or get factories to bid against each other.

**2. How is this different from Pinduoduo?**
There, a merchant lists a product at a team price and buyers bring in friends to unlock it. Here no product exists until people ask for one. Strangers are grouped by what they wrote, and factories bid for the group.

**3. Reverse commerce already exists. What is new?**
We agree, and the landing page says so. Alibaba and IndiaMART take one buyer's request to many sellers. Kickstarter starts from a maker's idea. Our part is the step before: reading scattered messages and working out that 500 of them are one order.

**4. What stops a big company from copying you?**
Nothing technical. The model is open and the rules fit on a page. What takes time is trust: factories that delivered, and campuses that would order again. We have neither yet, so speed on the first campus matters more than code.

## The AI

**5. Is the AI really needed?**
Partly. Keywords alone score 0.90 on messages the system had not seen. Adding meaning gives 0.93, and on 126 messages that lead is not statistically certain. It earns its place on vague wishes: 11 of 15 right, against 6 for keywords. If real messages show no gain, we should remove it, and the app already runs without it.

**6. You wrote the test and the matcher. Why should we believe the score?**
Believe it only a little. We kept half the messages back, compared against a strong keyword method instead of a weak one, and published every mistake. The messages are synthetic, so it is still our own exam. The first job of a pilot is to collect real messages and test again.

**7. Show me it failing.**
Type "something to keep my chai hot till noon". A person would send it to the bottles. Ours sends it nowhere. We left that example on the page.

**8. What about a product it has never seen, or a message in Hindi?**
A new product makes you the first person in a new order. Our rules do not know its name, so only meaning is left to match later messages, and alone that is weaker: 0.85. Hinglish in English letters works, 15 of 16 right. Devanagari is not read, and the app says so.

**9. Some of them want black and the order is navy. Is that one order?**
It is one product, and a factory starts with one version of it. Of the 500, 204 wrote navy, 168 named no colour and 128 named another one. Before you join, the app says "You asked for black. This order is navy." and offers to start a separate order. How many would take navy anyway is something only a pilot can tell us.

**10. Why run it in the browser? Will that scale?**
No message is sent away to be matched, it costs us nothing to run, and it works offline. Reading one message takes about 10 ms on our laptop, after a one-time 20 MB download. With thousands of open orders we would search on a server first and use the same score on the closest few.

## Trust

**11. What stops fake demand?**
Only confirmed sign-ups count, one phone gives one place, and absurd limits are flagged. 17 of the 517 hoodie sign-ups are listed but not counted. In this prototype the text message is simulated, so today it proves nothing. Someone with several phones would still get through.

**12. What if buyers do not pay after a bid is accepted?**
Nothing is made before payment. This order has room: 500 confirmed against a target of 400, so 100 can drop out. If more do, the factory must be free to walk away. That step is not built. The share of confirmed buyers who really pay is the number that decides whether this business works, and we do not have it yet.

**13. Who pays when the hoodies are bad?**
We set aside 1% of the order in our numbers, and that is a guess. In a pilot we would approve one sample first and pay the factory in two parts. We have not built an inspection process.

**14. Can I hack it?**
Please try. Open "Share it live", start a session and press "Send all". It sends real attacks to the real server and shows each refusal. We also list what is not protected, in docs/SECURITY.md.

## The business

**15. Why would a factory join?**
It gets an order with a known size and a known price ceiling, pays nothing, and can leave until it bids. On this one the order is worth ₹3,05,000 before a hoodie is made. No factory has told us yes yet. Ten conversations in Tiruppur are the next step.

**16. Do you make money?**
A little. The fee on this order is ₹15,250. After tax, payment charges, refunds, a reserve and messages, ₹2,781 is left. That is 0.9% of the goods, before any salary. The fee breaks even at 3.9%. If payment charges fell from 2% to 1%, about ₹5,984 would be left. At ₹60,000 a month of running costs, which is a guess, that means 22 orders like this every month today, or 11 at the lower charge. You can change every number on the Business page.

**17. Why would they not skip you next time?**
Some will, if one organiser places the same order again. The factory never sees who the buyers are, so without us it would have to gather 500 people itself. We have to make repeating an order easier than going around us.

**18. How big is this?**
India has 4.33 crore students in higher education, from a government survey. After that we are guessing. If one in ten joins two ₹500 orders a year, that is ₹433 crore in orders and ₹21.7 crore in fees.

**19. Are you allowed to hold people's money?**
Not by ourselves. Collecting for sellers is regulated by the Reserve Bank, so we would use a licensed payment company. Today every payment is simulated and labelled so.

## The demo

**20. Is any of this real?**
The language model, the matching, the bidding rules, the server and its protections are real. The buyers, factories, orders, text messages and payments are not. No real order has gone through it yet. The next step is one campus, one product and real money, to learn how many confirmed buyers pay.
