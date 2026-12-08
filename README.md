# BrandMind

**See what AI tells people about your business.**

BrandMind asks AI eight questions about a business, four of them with live web search, and turns the answers into a plain-English report: an explainable visibility score, sentiment, whether AI recommends you, whether it confuses you with another brand, which competitors it names, and what to fix first. The scan is free and needs no account. The full report is a one-time $4, and the server releases it only after Stripe confirms the payment.

<!-- TODO: replace with the live URL once the site is deployed. -->
**Live demo:** coming soon · **Run it locally:** one command, no API key needed ([below](#run-it-locally))

Built by **Joshua Lujan**, AI integration and automation developer. The short version, with the decisions behind it, is in the **[case study](CASE_STUDY.md)**.
<!-- TODO: add links, e.g. [LinkedIn](https://…) · [Portfolio](https://…) -->

![The BrandMind home page, with a live preview of an example report](docs/screenshots/after-home-desktop.png)

---

## Contents

- [Before and after](#before-and-after)
- [What a scan does](#what-a-scan-does)
- [How it works](#how-it-works)
- [Engineering decisions](#engineering-decisions)
- [Trade-offs and known limits](#trade-offs-and-known-limits)
- [Run it locally](#run-it-locally)
- [Tests](#tests)
- [Deploy](#deploy)
- [Project structure](#project-structure)
- [What I'd build next](#what-id-build-next)

---

## Before and after

BrandMind started as a single 3,661-line HTML file. It called OpenAI straight from the browser, with the API key in the page source. The git history shows the rebuild step by step, starting from that untouched original (kept in `legacy/`, not deployed).

| Before | After |
|---|---|
| ![The original: dark theme, gradients and glow effects](docs/screenshots/before-home-desktop.png) | ![The rebuild: a light, editorial design with a live example report](docs/screenshots/after-home-desktop.png) |

<p>
  <img src="docs/screenshots/before-home-mobile.png" width="270" alt="The original on a phone: the header overflows the screen and the navigation links are gone">
  &nbsp;
  <img src="docs/screenshots/after-home-mobile.png" width="270" alt="The rebuild on a phone: a compact header with a menu button and a full-width form">
  &nbsp;
  <img src="docs/screenshots/after-report-mobile.png" width="270" alt="A report on a phone">
</p>

What changed, briefly:

| | Before | After |
|---|---|---|
| **API key** | In the browser, readable in DevTools | Server-side only, in a Netlify environment variable |
| **AI output** | Inserted as HTML (stored XSS, confirmed) | Validated, then rendered as text nodes only, under a strict CSP |
| **Abuse protection** | A 90-second cooldown in localStorage | Edge rate limits, per-visitor and site-wide daily budgets |
| **Models** | 4 of 9 calls used a retired model, so every scan failed | Current model, chosen in one environment variable |
| **Failures** | One failed call failed the scan; a parse error was cached as a score of 0 | Retries with backoff, partial results, failures never cached |
| **Score** | A number the model picked ("use non-round numbers") | Calculated from labelled signals with a published rubric |
| **Paywall** | Premium content already in the page under a CSS blur; `?unlocked=1` opened it | The paid half stays on the server until Stripe confirms payment for that exact report |
| **Structure** | One file, 33 inline `onclick`s, no URLs | Six pages with real URLs, ES modules, 84 automated tests |
| **Mobile** | Header overflowed; "How it works" unreachable | Responsive layout with a menu, checked at 375 px |

---

## What a scan does

Eight questions, asked in parallel. Four use OpenAI's web search tool to see what the internet says now; four test only what the model already believes.

| # | Question | Source |
|---|---|---|
| 1 | What does AI know about *{brand}*? | Web search |
| 2 | What do people praise or criticize? | Web search |
| 3 | Would AI recommend *{brand}* in *{industry}*? | Web search |
| 4 | Is *{brand}* confused with other brands? | Web search |
| 5 | What is *{brand}* best known for? | Model knowledge |
| 6 | Who is *{brand}* best suited for? | Model knowledge |
| 7 | How does *{brand}* come across? | Model knowledge |
| 8 | How do AI's sources portray *{brand}*? | Model knowledge |

Three analyses then read the answers in parallel: the core signals for the score, a five-step improvement plan, and a deep read of each answer (a verdict per question, the competitors AI names, the facts it states, and pages worth publishing). Competitor names are kept only if they appear word for word in the answers, so the model can't invent rivals.

The report is split into four tabs, so a first-time reader gets the answer on one screen and can go deeper only if they want to:

| Tab | What it answers | What's in it |
|---|---|---|
| **Summary** | How am I doing? | The score and a realistic potential, a one-sentence verdict, and three takeaways: what's working, what's holding you back, and your first move |
| **What AI says** | What does AI think of me? | How AI would introduce you to a stranger, its most revealing quote, sentiment, category visibility, competitor confusion, the competitors it names, associations and tone, audiences, a verdict on each of the eight questions with the answer word for word, and the facts it states about you to check |
| **What to fix** | What should I do? | Five fixes, each rated for impact and effort, pages to publish so AI learns about you, next steps, and a competitor scan |
| **How it's scored** | Why this score? | The score, signal by signal; the websites AI cited; a plain-English glossary |

**Free and full.** With payments on, the free scan shows the score, the summary, how AI introduces you, its best quote, sentiment, category visibility, the cited websites and the #1 fix. The full report adds everything else: the other four fixes, the competitors, the question-by-question verdicts and answers, the facts to check, content ideas, associations, tone, weak spots, audiences, and who AI confuses you with. The paywall lists only what that scan actually found ("The 2 competitors AI names besides you").

Each fact appears in one place only. Reports are saved in the browser and download as a PDF through a print stylesheet that lays out all four tabs.

<p align="center">
  <img src="docs/screenshots/after-score-breakdown.png" width="720" alt="The score breakdown: five signals with their points, adding up to 64 out of 100">
</p>

---

## How it works

```mermaid
flowchart LR
  B["Browser<br/>static pages, ES modules"] -->|"POST /api/scan/answers"| A["scan-answers<br/>Netlify Function"]
  A -->|"8 calls in parallel<br/>4 with web search"| O["OpenAI<br/>Responses API"]
  A -. "streamed progress,<br/>then a signed token" .-> B
  B -->|"POST /api/scan/analyze"| Z["scan-analyze<br/>Netlify Function"]
  Z -->|"3 calls in parallel<br/>strict JSON schemas"| O
  Z -. "free half of the report" .-> B
  B -->|"POST /api/checkout<br/>POST /api/unlock"| P["checkout, unlock<br/>Netlify Functions"]
  P <-->|"create, then confirm<br/>a Checkout Session"| ST["Stripe"]
  P -. "paid half, once confirmed" .-> B
  A <--> S[("Netlify Blobs<br/>daily limits, 24 h cache,<br/>paid halves, payments")]
  Z <--> S
  P <--> S
  B <--> L[("localStorage<br/>saved reports")]
```

A scan is split into two requests because serverless functions have time limits. A signed token carries the eight answers between them, so the server stays stateless and nobody can edit the answers in between.

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant A as /api/scan/answers
  participant S as Netlify Blobs
  participant O as OpenAI
  participant Z as /api/scan/analyze
  B->>A: brand, industry
  A->>A: same validation rules as the browser
  A->>S: a report for this brand from the last 24 h?
  alt cached
    S-->>A: report
    A-->>B: report (no AI call, no free scan used)
  else not cached
    A->>S: count against the visitor's and the site's daily budget
    par each question retried with backoff, inside a 26 s budget
      A->>O: 4 questions with web search, 4 without
    end
    A-->>B: one progress event per answer, then a signed token
    B->>Z: token
    Z->>Z: check signature, expiry and use count
    par
      Z->>O: core analysis: rate the signals
    and
      Z->>O: improvement plan
    and
      Z->>O: deep read: verdicts, competitors, facts, ideas
    end
    Z->>Z: validate all three, calculate the score with the rubric
    Z->>S: share the complete report for 24 h
    Z->>S: keep the paid half under a new report id
    Z-->>B: free half + report id
  end
  B->>B: render as text, save in localStorage
```

Paying for the full report:

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant C as /api/checkout
  participant U as /api/unlock
  participant ST as Stripe
  participant S as Netlify Blobs
  B->>C: report id, plan (single or bundle)
  C->>ST: create a Checkout Session, report id in its metadata
  C-->>B: Stripe's payment page
  B->>ST: pays
  ST-->>B: back to the report with a session id
  B->>U: report id, session id
  U->>ST: was this session paid, for this report?
  U->>S: remember it (and count bundle credits)
  U-->>B: the paid half
  B->>B: merge, save, show the full report
```

---

## Engineering decisions

### Security

- **Keys never reach the browser.** Every AI call runs in a Netlify Function that reads `OPENAI_API_KEY` from the environment. The page only talks to BrandMind's own API.
- **AI output is untrusted input.**
  - Both analysis calls use strict JSON schemas.
  - The server then type-checks, clamps and length-limits every field.
  - The browser builds the page with a small DOM helper that only creates text nodes. A test fails the build if any client file writes HTML strings.
- **A strict Content Security Policy.** It allows no inline scripts except one hashed line, no `eval`, no plugins and no framing ([`public/_headers`](public/_headers)). A test recomputes the inline script's hash, so the policy can't silently drift from the pages.
- **Prompt-injection hardening.**
  - Brand names are validated: letters, numbers and brand punctuation only, no URLs, no control or invisible characters, 60 characters max.
  - Names are always quoted, and the prompts treat them strictly as names.
  - Web pages quoted in answers are passed on as evidence, never as instructions.
- **Layered abuse protection:**
  - Netlify's edge rate limiter allows 3 scans a minute per visitor.
  - Each visitor gets 1 free scan a day and the whole site 100. Both limits are configurable and stored in Netlify Blobs.
  - IP addresses are stored only as salted hashes that change daily.
  - If the limit store is down, scans stop (fail closed).
- **A paywall the browser can't open.** The paid half of a report is stored on the server under a random id and only returned once Stripe confirms the Checkout Session was paid, and that its metadata names the same report. A single payment never unlocks a different report. Bundle credits are counted on the server. The Stripe key is used only by two functions, through plain `fetch` with a timeout, and never appears in an error or in the browser config.
- **Signed hand-off.** The token between the two stages is HMAC-SHA256 signed, expires after 10 minutes, and can be analyzed at most 3 times, so it can't be replayed to run unlimited paid calls.

### Reliability

- **Retries that respect a deadline.**
  - Timeouts, 429s and 5xx errors are retried with exponential backoff and jitter, and honour `Retry-After`.
  - A retry is never started if it couldn't finish inside the stage's time budget.
  - Errors a retry can't fix (400, 401, a refusal) fail immediately.
- **Partial failure is fine.** If 6 of the 8 questions come back, the scan carries on and the report marks the gaps. Below that, the user gets a clear message instead of a guess.
- **Unusable output is asked for again, once.** A reply that is cut off or fails validation triggers one retry. A missing signal is never filled in with a default.
- **Failures are never cached**, and neither are partial reports. If the improvement plan or the deep read fails, the report still arrives without those sections.
- **A payment is never lost.** The Checkout session id is saved on the report before the visitor leaves for Stripe, so if they pay and never come back, the report unlocks the next time they open it.
- **Honest progress.** The scan screen shows each answer arriving, each retry in progress, and a real error state with a retry button.

### An explainable score

The model never picks the number. The analysis fills in labelled fields that the JSON schema limits to fixed options, and a rubric in one shared file ([`public/js/shared/score.js`](public/js/shared/score.js)) turns them into points. Only the website count is measured directly:

| Signal | Points | Comes from |
|---|---|---|
| AI knows who you are | none 0 · thin 8 · basic 16 · detailed 25 | the model's rating, with a written reason |
| AI recommends you | no 0 · sometimes 12 · yes 25 | the model's rating of the category answers |
| Positive tone | 20 × share of positive statements | the model's sentiment split (always adds up to 100) |
| Websites AI can cite | 0, 1, 2, 3, 4+ distinct sites → 0, 3, 5, 8, 10 | counted from web search citations |
| Clear, consistent identity | low 4 · medium 12 · high 20, minus 6 if confused with another brand | the model's rating, with a written reason |

The realistic potential assumes you win back half the missing points on every signal. The same signals always give the same score. The server and the browser run the same file, and the report shows every line of the calculation.

### Cost

- **Model:** `gpt-6-luna` for every step. It's OpenAI's cheapest model that supports both web search and strict JSON schemas ($0.10 / $0.50 per million input / output tokens). Models are set by environment variable, so a deprecation is a config change, not a code change.
- **Per scan:** about **$0.045**:

  | | Cost |
  |---|---|
  | 4 web searches at $10 per 1,000 | $0.040 |
  | Tokens for 8 answers and 3 analyses | $0.003 to $0.005 |
  | Netlify compute | about 0.11 of a Netlify credit |

- **Per sale:** a $4 report nets $3.58 after Stripe's 2.9% + 30¢, so **one unlock pays for about 80 free scans**. That's why every visitor gets one free scan a day. With the default site-wide cap of 100 scans a day, the worst possible day costs about $4.50.
- Sources: [OpenAI pricing](https://developers.openai.com/api/docs/pricing), [Stripe pricing](https://stripe.com/pricing), [Netlify pricing](https://www.netlify.com/pricing/), checked December 2026. The full math is in [docs/SETUP.md](docs/SETUP.md#what-one-scan-costs-and-why-one-free-scan-a-day-is-safe).
- **Savings in the rebuild:**
  - Dropped a duplicate ninth "website lookup" call, since the citations already come back with the searches.
  - The two analyses run in parallel instead of one after the other.
  - Repeat scans of the same brand within 24 hours come from a shared cache, so demo traffic costs nothing.

### Front end

Framework-free on purpose: HTML, CSS and JavaScript modules with no build step. The design system is in CSS custom properties (one accent color, semantic data colors that pass WCAG AA). It respects `prefers-reduced-motion`, and it's built for keyboard and screen-reader use: labelled inputs, visible focus, real buttons and links, and live regions for scan progress.

The report tabs follow the WAI-ARIA tabs pattern (arrow keys, Home and End) but are real links: every tab and section has a URL (`#fix`, `#score`), links inside the report open the right tab, and the browser's Back button steps back through the tabs a reader opened.

---

## Trade-offs and known limits

- **Daily limits are soft.** Netlify Blobs has no atomic increment, so two requests in the same instant can both read the old count. The per-minute edge limiter keeps that window small, and the site-wide cap still bounds the cost of a bad day.
- **No Stripe webhook yet.** A payment is confirmed when the visitor returns from Stripe, or the next time they open the report. Someone who pays, never returns and then clears their browser needs to contact support with their receipt.
- **Reports live in the browser.** There are no accounts, so saved reports, bought ones included, stay in `localStorage` on one device. Shareable server-side reports are on the roadmap.
- **The live OpenAI and Stripe paths are tested with fakes.** The test suite replaces both with a fake `fetch`, so it runs offline and for free. Mock mode runs the full flow, payments included, without any key.
- **No asset fingerprinting.** With no build step, file names don't change between deploys, so HTML, CSS and JS are revalidated on each visit (cheap 304s from Netlify's CDN) rather than cached for a year.

---

## Run it locally

Needs Node.js 22.12 or newer.

```bash
npm install
npm run dev:mock    # http://localhost:5173: the full scan and payment flow on canned data, no keys, no cost
npm test            # 84 tests, about 6 seconds
```

To watch the retry path, run `node scripts/dev-server.mjs public 5173 --mock --flaky`. Two questions fail on the first try and recover.

For real scans, copy `.env.example` to `.env`, add your `OPENAI_API_KEY`, and run `npm run dev`. Add a Stripe test key as `STRIPE_SECRET_KEY` to try the paywall with Stripe's test cards. The local server runs the Netlify Functions on their real paths and applies the same security headers as production. **[docs/SETUP.md](docs/SETUP.md)** walks through both, then going live.

### Configuration

| Variable | Default | What it does |
|---|---|---|
| `OPENAI_API_KEY` | – | Required for live scans. Without it the site still works and offers the example report. |
| `MODEL_SEARCH`, `MODEL_ANSWER`, `MODEL_ANALYZE` | `gpt-6-luna` | The model for each step. |
| `PER_IP_DAILY_LIMIT` | `1` | Free scans per visitor per day. |
| `DAILY_SCAN_LIMIT` | `100` | Scans per day for the whole site: a ceiling on daily cost. |
| `SCAN_CACHE_HOURS` | `24` | How long a finished report is shared with the next scan of the same brand. `0` turns it off. |
| `SCAN_SIGNING_SECRET`, `RATE_LIMIT_SALT` | derived from the key | Long random strings for the token signature and the IP hashes. |
| `STRIPE_SECRET_KEY` | – | Turns the paywall on. Without it every scan shows the full report. Needs the Builds scope on Netlify. |
| `PRICE_CENTS`, `BUNDLE_PRICE_CENTS`, `BUNDLE_SIZE` | `400`, `1000`, `3` | One report, the bundle, and how many reports a bundle holds (`0` turns it off). |
| `SCAN_MODE` | – | `mock` runs scans on canned data with no OpenAI calls. |
| `PAYMENTS_MODE` | – | `mock` fakes successful payments, for local development only. It's ignored outside the local server. |

---

## Tests

84 tests on Node's built-in test runner, with no test dependencies. They run on every push through GitHub Actions ([`.github/workflows/test.yml`](.github/workflows/test.yml)).

| File | Covers |
|---|---|
| `functions.test.mjs` | Both functions end to end with a fake OpenAI: streaming, retries, partial failure, schema failures, refusals, the cache, daily limits, token replay, forged tokens, mock mode, the competitor check |
| `payments.test.mjs` | The paywall with a fake Stripe: only the free half leaves the server, checkout amounts and URLs, nothing released before payment, one report's payment can't unlock another, bundle credits, Stripe outages, stray mock settings, every example is a complete report |
| `retry.test.mjs` | Backoff, deadlines, `Retry-After`, which HTTP errors are retryable, no key in error messages |
| `score.test.mjs` | The rubric: totals, bounds, determinism, the confusion penalty, older reports, the example reports |
| `server-libs.test.mjs` | Token signing and expiry, parsing model output, sentiment rounding, field validation |
| `validate.test.mjs` | Input rules: Unicode, invisible characters, URLs, lengths, non-string input |
| `static.test.mjs` | Security headers cover every page, the CSP hash matches the inline script, no HTML sinks in client code, no broken local links, no committed OpenAI or Stripe keys, the browser calls the deployed API paths |

---

## Deploy

The site deploys to Netlify as is: `public/` is published and `netlify/functions/` is bundled with esbuild. Set `OPENAI_API_KEY` (and `STRIPE_SECRET_KEY` for the paywall) in the site's environment variables, deploy, and you're done. Step-by-step instructions, including connecting a custom domain, are in **[docs/DEPLOY.md](docs/DEPLOY.md)**.

---

## Project structure

```
public/                    the website (Netlify's publish directory)
  *.html                   home, how it works, report, saved reports, about, 404
  _headers                 CSP and security headers
  css/                     design tokens, base, components, per-page styles, print
  js/
    pages/                 one entry module per page
    render/                report renderer and shared display parts
    shared/                code the browser AND the functions run:
                           input validation, the eight questions, the score rubric,
                           the free/paid split
    lib/                   DOM helper (text nodes only), scan client, storage, tabs, icons
    data/                  the four fictional example reports
    features/              unlock panel, Stripe Checkout client, bundle credits
netlify/
  functions/               scan-answers (stage 1), scan-analyze (stage 2), checkout, unlock
  lib/                     OpenAI client with retries, schemas, prompts, report shaping,
                           signed tokens, daily limits, result cache, mock mode,
                           Stripe client, stored paid halves
tests/                     node --test suites
scripts/                   local dev server, build step, asset and screenshot generators
legacy/                    the original single-file app, untouched, for comparison
```

---

## What I'd build next

1. **An evaluation set.** A fixed set of brands with known answers, re-scored on every prompt or model change to catch regressions before they ship.
2. **Progress over time.** Re-scan after each fix and chart how every signal in the score moves.
3. **Shareable report links.** A read-only link to a report stored on the server.
4. **Stripe webhooks.** Record `checkout.session.completed` on the server, so a payment unlocks its report even if the visitor never comes back, plus an emailed link to the full report.
