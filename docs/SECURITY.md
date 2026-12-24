# Security

DemandFirst has two modes, and they need different protection.

- **On this device.** The normal demo. Everything lives in one browser and there is nothing to steal. Whoever holds the device can change its data, and that harms nobody else.
- **A shared session.** One order on a laptop and several phones. It runs on a real server (Supabase: Postgres, sign-in and realtime), and this is where security matters. The rest of this page is about it.

The rule behind the design: **the browser may ask, only the database decides.** A page that has been tampered with can send any request it likes. It gets the same answers as an honest one.

## Who might attack, and what stops them

| Someone tries to | What stops them |
| --- | --- |
| Read other people's demands, limits or phone details | The tables sit in a schema the API does not expose. Behind that, every table has row level security, and a person can select only their own rows. The one function that reads for you leaves out everyone else's words, limits and account ids. |
| Act as the host, or as another factory | The seat is stored in the database when you join. It is looked up from your sign-in on every request. Nothing you send can change it. A join code gives a buyer or factory seat, never the host's. |
| Raise a bid, slow it down, or go over the ceiling | Checked in the function that places bids, and again by a trigger on the table itself. |
| Bid after closing, or accept without permission | Checked inside the same transaction, with the order locked. |
| Choose their own price, fee or total | The server works these out. A request with a field its action does not need is refused outright. |
| Be counted twice | One membership per person per order is a unique key in the table. The same phone on a second account is listed but not counted. |
| Press Pay or Join many times at once | Both are safe to repeat. Three payments sent at the same moment make one charge with one reference. |
| Put a script in a demand or a bid note | Text is length-limited, stripped of control and direction-changing characters, stored as plain text and always drawn as text. The page's policy blocks inline scripts as a second line. |
| Slip a database command into a request | Values are only ever passed as values. No SQL is built from text. |
| Flood the server or guess codes | Limits per person: 60 actions and 240 reads a minute, 12 code requests in 10 minutes, 5 guesses per text code, 12 join codes in 5 minutes, 6 new sessions an hour. Limits per network: 200 guests an hour, and Supabase itself allows 30 sign-ins at once, then one every two seconds. Overall: 600 guests an hour, 300 sessions, 80 people in each. |
| Listen to another session, or fake an update | The realtime channel is private to its members, and nobody can send on it, members included. It carries only a version number. The data is then read through the checked route. |
| Damage the main demo | Each session is its own copy. Reset affects that copy and nothing else. |

Every row has an automated test that plays the attacker: [supabase/tests/attacks.test.ts](../supabase/tests/attacks.test.ts) runs on each commit against the same migrations in an in-memory Postgres. [supabase/tests/live.ts](../supabase/tests/live.ts) repeats the important ones over the internet against the real server, and a scheduled job runs it daily. You can also press **Send all** on the app's [Share it live](https://priynshsrivs.github.io/demandfirst/#/live) page and read the refusals yourself.

## What we store, and for how long

| What | Where | How long |
| --- | --- | --- |
| Your demand, limit and quantity in a shared session | Database, readable by you alone. Limits are added up for everyone else. | 24 hours, with the session |
| Mobile number | **Never stored.** The database keeps a keyed hash, to spot a repeat, and the last two digits, to show you. | 24 hours |
| Text message code | Keyed hash | It stops working after 5 minutes or 5 wrong tries, and goes with the session |
| Network address | Keyed hash, to count guests | About a day |
| Guest account | A random id and a random password. No name, no email address that works. | Two days |
| Everything in the demo on your device | That browser only, with the last two digits of any number typed | Until you reset it |
| Light or dark, if you chose one | That browser only | Until you clear its data |

No analytics, no cookies, no third-party scripts, fonts or maps. The language model runs on your device, so a demand is not sent anywhere to be matched.

Supabase, like any host, keeps its own short-lived request logs. Phone numbers are sent in the body of the request, not in its address, so they do not appear there.

## The page itself

- The policy starts from "nothing is allowed" and opens only what the app uses: its own files, WebAssembly for the model, and one server. No inline scripts and no inline styles.
- GitHub Pages cannot send security headers. There, the policy is a tag inside the page. That covers everything except one rule: other sites can still put the app in a frame. A small script notices and shows a notice instead of the app.
- On a host that can send headers, the same build adds the missing ones. [How to switch](#moving-to-a-host-that-sends-headers).

## Keys

- The only key in this repository is Supabase's *publishable* key. It is meant to be public: it identifies the project and grants nothing.
- No admin key is used anywhere: not in the browser, the repository, GitHub Actions or an edge function. The database creates guest accounts itself so that none is needed.
- The key for the hashes above is made inside the database and has never left it.

## What is not protected

Read this part first if you are deciding whether to trust it.

1. **The text message is simulated.** The code is shown on the screen, so confirming a number proves nothing about who owns it. Every count of "verified buyers" depends on this. A real SMS gateway is the first thing a pilot needs.
2. **The ₹49 commitment and all payments are simulated.** No money moves and no card details are asked for.
3. **Counting can be fooled.** Someone who uses the ₹49 route instead of a phone is counted once per account, and accounts are free. The two rules that flag a sign-up are simple. See [LIMITATIONS.md](LIMITATIONS.md).
4. **Titles of new orders and notes on bids are visible to the whole session.** They have to be. The app says so and asks people not to enter anything private.
5. **A join link joins at once.** Whoever has the link can sit in the session. There is no button to remove a person; the session ends by itself after 24 hours.
6. **Guest accounts use Supabase's own tables in a way it does not document.** A database function writes the row itself. A Supabase update could break it, and then nobody new could join. The cleaner way is their *Anonymous sign-ins* switch, which needs the project owner to turn it on in the dashboard.
7. **The guest limit can be used up on purpose.** 600 new guests in an hour, from three or more networks, would stop others joining until the hour ends. The demo on each device keeps working.
8. **The sign-in token is in the browser's local storage.** A script running in the page could read it. The policy is there to make sure none can. The token opens one demo session and nothing else.
9. **On GitHub Pages the frame protection is a script, not a header.**
10. **There has been no independent security review.** The tests show that the attacks we thought of fail.

## Check it yourself

```bash
npm test             # rules, attacks as every role, and proof that the browser and the database agree
npm run test:live    # the same attacks against the real server
npm audit
```

Last full run, 23 December 2026: all attack tests passed, `npm audit` reported 0 vulnerabilities, and a search of every commit and of the built site for keys found only the publishable one. Supabase's own security advisor reports five notes that some tables have row level security and no policy. That is intended: nobody may read them. It also warns that leaked-password checks are off, which does not apply to random 192-bit passwords.

## For the project owner

### Moving to a host that sends headers

The build already contains a header file for Netlify and Cloudflare Pages (`dist/_headers`) and one for Vercel (`vercel.json`). Each has a free plan. Signing in is something only you can do.

1. Create a site from this repository.
2. Build command: `npm run build`. Output folder: `dist`. Nothing else needs changing: the paths are relative, and the square codes use whatever address the page is on.
3. Check the result at [securityheaders.com](https://securityheaders.com).

### Closing or opening sign-ups

Supabase gives every project a public sign-up address. A trigger closes it, so nobody can store an email address here. The same trigger blocks "Add user" in the dashboard. To remove it, run `drop trigger only_guests on auth.users;` in the SQL editor.

### If you find a problem

Open an issue without the details, or message the owner of the repository on GitHub, and we will reply there.
