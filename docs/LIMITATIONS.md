# Limitations

Read this before the demo, not after a judge finds it.

## Nothing here has met a real customer

- Every buyer, factory, message and order is invented. No student has paid and no factory has bid.
- The 1,735 messages in the demo come from a script. The 252 in the evaluation were made up for the test, alongside the matcher, so they may share its blind spots.
- The rival bids are simulated. Each invented factory has a hidden lowest price and answers if it can still take first place above it.
- The cost sheet behind ₹610 is an example, not a factory's.

## The AI

- **Its lead over plain keywords is not certain.** 0.93 against 0.90 on 126 messages, and the range of the difference includes zero. [Full results](EVALUATION.md).
- It misses wishes that never name the product. "Something to keep my chai hot till noon" goes nowhere, although a person would send it to the bottles. It also sent "Hoodie for my dog" to the student hoodies.
- The rules know 37 kinds of product. For anything else only meaning is left, and that alone is the weaker method.
- A new order starts with nothing but its title, so its first few matches are the least reliable.
- Hinglish in Latin letters works. Other scripts, such as Devanagari or Tamil, are not read. The app says so and asks for English letters.
- A refusal such as "not a hoodie" is caught by a simple word rule. Sarcasm and unusual phrasing are not. One message is read as one product.
- The thresholds were chosen for four open orders that are easy to tell apart. Hundreds of similar ones would need new thresholds and a new test.
- The map is a flat picture of 384 dimensions. Trust the groups, not the distances.

## Counting buyers

"Verified" means a phone was confirmed or a ₹49 commitment was made. In this prototype **both are simulated**, so they prove nothing yet. Two simple rules flag a sign-up:

| Rule | What it misses |
| --- | --- |
| The same phone is already in this order | Someone with two phones |
| The limit is below half of the lowest guide price | A believable limit from someone who will never pay |

Neither catches a group of friends who sign up for fun. Only real payments can show how many confirmed buyers pay.

One order is one version. The hoodie order is navy, although 128 of its 500 messages named another colour. A new buyer is told that before joining, but we do not know how many people would accept it. A sign-up also has one size, even for two hoodies.

## After a bid is accepted

- Your own payment is simulated and no money moves. The other 499 buyers do nothing: there is no payment deadline and no step where the factory confirms the final count.
- Production, delivery, sizes that do not fit, returns and bad quality are not built. The business page sets money aside for some of this, and that figure is a guess.
- Holding buyers' money needs a [licence in India](https://rbi.org.in/Scripts/BS_ViewMasterDirections.aspx?Id=12896), or a partner who has one.

## The money

- One hoodie order leaves about ₹2,781 of the ₹15,250 fee, before salaries, support and marketing. If those cost ₹60,000 a month, which is a guess, we need 22 orders like it every month.
- Tax treatment is our own reading. An accountant should check it, above all whether we can claim back the tax on payment charges.
- The market estimate is one official figure multiplied by three guesses.

## The shared session

- It needs the internet. The normal demo does not.
- It runs on a free server that pauses after about a week without use. A daily test keeps it awake. If it does pause, the owner has to wake it from the Supabase dashboard.
- The first live update can take a few seconds while the connection opens. The app checks for changes itself until then.
- It holds up to 80 people for 24 hours.
- On one Wi-Fi network 30 phones get in at once, then one every two seconds. The others are told they are in line, and a full session takes under two minutes to fill. One network can bring 200 new phones an hour.
- What is and is not protected: [SECURITY.md](SECURITY.md).

## The app

- The first use of the AI downloads about 20 MB. After that it stays on the device and works offline. If it cannot load, matching goes on with keywords and says so.
- Tested in the Chrome, Firefox and Safari engines on a computer, at phone, tablet and desktop sizes. Playwright's Safari engine is not an iPhone, so try it on a real one before relying on it.
- The moving scene on the landing page is one canvas, because 1,735 separate elements would be slow on a phone.

## Assumptions we made

- The buyer pays the 5% fee, shown as its own line. The factory pays nothing.
- One buyer means one hoodie, unless they ask for more. Limits include our fee.
- A bid can win only if enough buyers would still pay it to reach the target. Among those, rank decides: 65% price, 20% rating, 15% delivery time.
- Bids can only go down, and cannot get slower.
- Factories can bid before the target is reached, but no bid can be accepted until then.
- A buyer whose limit is below the final price is released and owes nothing.
