# Going live: real scans and real payments

Everything below is done by you, in your own accounts. Keys and passwords go into `.env` on your computer and into Netlify's environment variables. They never go into the code, a chat, or a commit.

The order matters. Each step works on its own, so you can stop after any of them.

| Step | What you get | Costs you |
|---|---|---|
| 1. OpenAI key | Real AI scans, locally | about $0.045 a scan |
| 2. Stripe test key | The whole paywall, locally, with fake cards | nothing |
| 3. Deploy to Netlify | The site online, paywall in test mode | nothing on the Free plan |
| 4. Stripe live key | Real payments | 2.9% + 30¢ per sale |

---

## What one scan costs, and why one free scan a day is safe

| Per scan | Cost | Source |
|---|---|---|
| 4 web searches at $10 per 1,000 | $0.040 | OpenAI pricing, web search tool |
| Tokens for 8 answers and 3 analyses, `gpt-6-luna` at $0.10 / $0.50 per 1M | $0.003 to $0.005 | OpenAI pricing |
| Netlify compute (two short functions) | about 0.11 of a credit | Netlify pricing |
| **Total** | **about $0.045** | |

| Per sale | You keep | |
|---|---|---|
| One full report, $4 | **$3.58** | Stripe takes 2.9% + 30¢ = $0.42 |
| Bundle of 3, $10 | **$9.41** ($3.14 a report) | Stripe takes $0.59 |

**Break-even: one $4 unlock pays for about 80 free scans.** A scan of a brand someone already scanned in the last 24 hours comes from the cache and costs nothing.

The worst possible day is capped by `DAILY_SCAN_LIMIT` (default 100 scans, about $4.50). To pick your own ceiling: monthly budget ÷ 30 ÷ $0.045. For example, a $20 a month budget means `DAILY_SCAN_LIMIT=15`.

Sources: [OpenAI API pricing](https://developers.openai.com/api/docs/pricing), [Stripe pricing](https://stripe.com/pricing), [Netlify pricing](https://www.netlify.com/pricing/). Prices checked December 2026.

---

## 1. Real AI scans

1. **Revoke the old key.** If a key was ever in the original single-file version and that version was online, treat it as public: platform.openai.com → **API keys** → revoke it.
2. **Create a new key** for this site only, in the same place.
3. **Set a monthly budget cap**: platform.openai.com → **Settings → Limits**. This is the backstop if everything else fails.
4. **Add it locally.** Copy `.env.example` to `.env` and paste the key after `OPENAI_API_KEY=`.
5. **Run it:** `npm run dev`, open http://localhost:5173 and scan your own business.

The terminal prints what's on when the server starts, for example `live scans, payments off`.

## 2. The paywall, with test payments

1. **Create a Stripe account** at stripe.com. You don't need to activate it for test mode.
2. **Copy a test secret key**: Stripe Dashboard → **Developers → API keys**, with **Test mode** on. It starts with `sk_test_`.
   - Safer option: create a **restricted key** with only **Checkout Sessions: Write**. BrandMind only creates and reads Checkout Sessions, so that's all it needs.
3. **Add it to `.env`** after `STRIPE_SECRET_KEY=`, then restart `npm run dev`. The terminal should now say `Stripe payments`.
4. **Try it.** Run a scan, open **What to fix**, click **Unlock for $4**. On Stripe's page, pay with the test card `4242 4242 4242 4242`, any future date, any CVC and any postcode. You come back to the full report.
5. Also try: **Cancel** on Stripe's page (the report stays locked and says you weren't charged), and **3 full reports for $10** (the header shows your remaining credits).

Prices are optional settings: `PRICE_CENTS` (default `400`), `BUNDLE_PRICE_CENTS` (default `1000`), `BUNDLE_SIZE` (default `3`, `0` turns the bundle off).

## 3. Deploy to Netlify

Pushing to GitHub needs your OK, then follow [DEPLOY.md](DEPLOY.md). In **Project configuration → Environment variables** add:

| Variable | Value | Scopes |
|---|---|---|
| `OPENAI_API_KEY` | your new OpenAI key | Functions |
| `STRIPE_SECRET_KEY` | your `sk_test_` key for now | **Builds and Functions** |
| `SCAN_SIGNING_SECRET` | a long random string | Functions |
| `RATE_LIMIT_SALT` | another long random string | Functions |
| `DAILY_SCAN_LIMIT` | your ceiling from the cost table, e.g. `15` | Functions |

`STRIPE_SECRET_KEY` needs the Builds scope because the build writes "payments on" and the price into the pages. The key itself is never written anywhere. Mark the keys and strings as secret. After changing any of these, trigger a new deploy.

Then test the paywall again on the live site with the `4242` card.

## 4. Real payments

1. **Activate your Stripe account.** Stripe asks for your details as a seller (an individual is fine) and a bank account for payouts.
2. **Pages Stripe expects on the site** before it approves live payments: what you sell and its price (already there), a way to contact you, a refund policy, and terms. These are short pages. I can write them once you give me the name you'll sell under and a contact email.
3. **Swap the key**: replace `STRIPE_SECRET_KEY` in Netlify with your live key (`sk_live_`, or a live restricted key), and redeploy.
4. **Buy one report yourself** with a real card, then refund it from the Stripe Dashboard. That proves the whole path.

---

## What you give me, and what you keep

**Never send me:** API keys, Stripe keys, passwords or card numbers. I don't need them. Everything that needs one reads it from `.env` or Netlify.

**Things I do need from you:**

- Your OK on the price: $4 for one report, $10 for three.
- Your OK to push to GitHub (and which repository), when you're ready to deploy.
- For step 4: the name you'll sell under and a contact email, for the contact, refund and terms pages.
- Optional: your GitHub, LinkedIn and portfolio URLs for the About page (`AUTHOR.links` in `public/js/config.js`).

## How the paywall stays honest

- A scan sends the browser only the free half: the score, the summary, how AI introduces you, the best quote, sentiment, category visibility, the cited websites and the #1 fix.
- The rest stays on the server until Stripe confirms the payment, for that exact report. Changing anything in the browser can't unlock it.
- If someone pays and closes the tab before coming back, the report unlocks the next time they open it in the same browser.
- Bundle credits are counted on the server, not in the browser.
- Known gap: there's no Stripe webhook yet. A visitor who pays, never comes back, and then clears their browser would need to contact you with their receipt. Webhooks are the next item on the roadmap.
