# BrandMind: case study

How a vibe-coded single-file AI app became a product that is safe to put online. This page is for LinkedIn, résumés and interview prep. Every claim in it is backed by the code, the tests or the git history, and the file to point to is named where it helps.

<!-- TODO: add the live URL and your LinkedIn link once the site is deployed. -->
**Live demo:** [URL] · **Code:** [repository URL] · **Technical overview:** [README](README.md)

---

## The story in 60 seconds

BrandMind asks AI eight questions about a business and turns the answers into a report: how visible the business is to AI assistants, what they say about it, and what to fix first.

The first version was one 3,661-line HTML file. It called OpenAI straight from the browser with the API key in the page source. Four of its nine calls used a model OpenAI had retired, and the calls were combined so that one failure failed the whole scan. AI output was inserted into the page as HTML, and I confirmed a stored XSS hole that ran again every time a saved report was opened. The score was a number the model was told to make up ("use non-round numbers").

I audited it, then rebuilt it in phases, each one committed separately:

1. **Security.** Every AI call moved into serverless functions, with the key only on the server, plus abuse limits and a daily spending cap.
2. **Reliability.** Retries with backoff inside a time budget, partial results, and failures that are never cached.
3. **An explainable score.** The model rates a few signals from fixed options; a fixed, tested rubric turns them into points.
4. **Design and UX.** A design system, real URLs, accessibility, and a report a business owner can read.
5. **Proof.** 84 automated tests in CI, a strict Content Security Policy, and documentation.

---

## LinkedIn

### Projects section

> **BrandMind: AI brand perception scanner**
>
> BrandMind asks AI eight questions about a business, four of them with live web search, and turns the answers into a plain-English report: an explainable visibility score, sentiment, whether AI recommends the business, whether it confuses it with a competitor, and what to fix first.
>
> I rebuilt it from a single-file prototype that exposed its OpenAI key in the browser. Now every AI call runs in Netlify Functions, with rate limits and a daily spending cap. The pipeline retries failed calls inside a time budget and still finishes when a couple of answers fail. Strict JSON schemas and a fixed rubric make every point of the score explainable. It has 84 automated tests in CI.
>
> Skills: OpenAI API · LLM pipelines · Structured outputs · Serverless (Netlify Functions) · JavaScript · Web security · Automated testing

### Post

> I rebuilt one of my AI projects from scratch, and the most useful part was the audit.
>
> BrandMind asks AI eight questions about a business and reports what AI assistants say about it. The prototype worked in a demo, but:
> → the OpenAI key was readable in the browser
> → 4 of its 9 calls used a model OpenAI had retired, and one failure failed the whole scan
> → AI output went into the page as HTML (I confirmed a stored XSS)
> → the "score" was a number the model was told to invent
>
> What I changed:
> ✅ Every AI call runs in serverless functions, with rate limits and a daily cost cap
> ✅ Retries with backoff inside a time budget; a scan still finishes if 2 of 8 answers fail
> ✅ The model rates signals through strict JSON schemas; a fixed rubric turns them into a score you can explain point by point
> ✅ 84 automated tests, including a fake OpenAI that fails on purpose
>
> Lesson: an AI feature isn't done when the demo works. It's done when you know what happens when the model is slow, wrong, or attacked.
>
> Try it: [URL] · Code: [repository URL]

---

## Résumé bullets

Pick four to six. Each one is in the "built X using Y, resulting in Z" form, and the numbers come from the code. Fill in the `[N]` placeholders after deploying (see [Numbers to fill in](#numbers-to-fill-in)).

**Recommended four**

- **Rebuilt an AI web app's security model** by moving every OpenAI call from the browser into Netlify Functions, with input validation, an origin check, a 1 KB request limit, edge rate limits, per-visitor (1) and site-wide (100) daily scan caps, and salted IP hashes. Result: the API key is never sent to the browser, and the worst possible day costs about $4.50 at about $0.045 a scan.
- **Built a two-stage LLM pipeline** on the OpenAI Responses API: eight questions in parallel, four with the web search tool, with progress streamed to the browser and an HMAC-signed token handing the answers to the analysis stage. Result: a scan finishes even if two of the eight answers fail, and the user sees each answer arrive.
- **Made the pipeline fault-tolerant** with retries using jittered exponential backoff and `Retry-After`, per-attempt timeouts, and a 26-second budget per stage. Failed results are never cached. Result: rate limits and slow responses are absorbed instead of failing the scan.
- **Replaced an LLM-invented score with an explainable one.** The model rates signals through strict JSON schemas; a deterministic, unit-tested rubric turns them into a 0–100 score. Result: every point is explained in the report, and the same ratings always give the same score.

**More options**

- **Built a server-enforced paywall on Stripe Checkout** with two Netlify Functions and plain `fetch`: each scan's paid half is stored server-side under a random id and released only after Stripe confirms the session was paid for that exact report, with bundle credits counted on the server. Result: a $4 unlock nets $3.58, enough to cover about 80 free scans at $0.045 each, and nothing in the browser can open the paid half.
- **Wrote 84 automated tests** on Node's built-in test runner, with a fake OpenAI and a fake Stripe covering streaming, retries, partial failure, schema failures, refusals, replayed or forged tokens, unpaid and mismatched payments, and bundle credits, run by GitHub Actions on every push. A mock mode runs the full flow, payments included, with no keys.
- **Cut cost per scan** by dropping a redundant ninth call, running the two analyses in parallel, and caching finished reports for 24 hours in Netlify Blobs. Result: a repeat scan of the same brand costs nothing; [N]% of scans were served from cache in the first [N] weeks.
- **Fixed a confirmed stored XSS** by rendering all AI output as text nodes and adding a strict Content Security Policy with no `unsafe-inline`, enforced by tests.
- **Redesigned the report UX** as four accessible, linkable tabs (WAI-ARIA tabs pattern). Result: the first view of a report went from 7,953px to 1,371px tall on desktop, and from 12,386px to 2,494px on a phone.

---

## Skills shown

| Area | Skills | Where |
|---|---|---|
| AI integration | OpenAI Responses API, web search tool, structured outputs with strict JSON Schema, prompt design, prompt-injection hardening, validating model output | [`netlify/lib/openai.mjs`](netlify/lib/openai.mjs), [`schemas.mjs`](netlify/lib/schemas.mjs), [`prompts.mjs`](netlify/lib/prompts.mjs), [`report.mjs`](netlify/lib/report.mjs) |
| Automation and pipelines | Parallel fan-out, streaming progress (NDJSON), two-stage hand-off with signed tokens, caching | [`netlify/functions/`](netlify/functions) |
| Reliability | Retries, exponential backoff with jitter, `Retry-After`, timeouts, deadlines, partial results, graceful degradation | [`withRetry` in openai.mjs](netlify/lib/openai.mjs), [`retry.test.mjs`](tests/retry.test.mjs) |
| Security | Secrets kept server-side, XSS prevention, Content Security Policy, input validation, rate limiting, cost caps, privacy (no stored IPs) | [`public/_headers`](public/_headers), [`limits.mjs`](netlify/lib/limits.mjs), [`validate.js`](public/js/shared/validate.js) |
| Serverless | Netlify Functions 2.0, Netlify Blobs, environment-based config | [`netlify.toml`](netlify.toml), [`.env.example`](.env.example) |
| Testing and CI | `node:test`, test doubles for external APIs, GitHub Actions, mock modes, headless Chrome screenshots over the DevTools protocol | [`tests/`](tests), [`.github/workflows/test.yml`](.github/workflows/test.yml), [`scripts/screenshots.mjs`](scripts/screenshots.mjs) |
| Front end | Framework-free JavaScript modules, accessible UI, responsive design, design tokens, print-to-PDF | [`public/js/`](public/js), [`public/css/`](public/css) |

---

## Interview questions, with answer notes

These are the five questions an interviewer is most likely to ask about this project. The notes are prompts for your own words, not a script.

### 1. "Walk me through what happens when someone clicks Scan."

What they're checking: whether you understand the whole system, not just one file.

- The browser validates the input with the same module the server uses ([`shared/validate.js`](public/js/shared/validate.js)), then posts to `/api/scan/answers`.
- That function checks the method, origin, size and input, looks for a cached report from the last 24 hours, and only then reserves a scan against the visitor's and the site's daily budget.
- It asks eight questions in parallel: four with OpenAI's web search tool (what the internet says now), four from model knowledge (what AI already believes, often older and harder to change). Progress streams back as one event per answer.
- With at least six answers, it returns them inside an HMAC-signed token that expires in ten minutes and can be used three times. The browser can't edit the answers in between.
- `/api/scan/analyze` checks the token and runs two analyses in parallel, each against a strict JSON schema: one rates the signals behind the score, one writes the improvement plan.
- The server validates both, calculates the score with the rubric, caches the complete report for 24 hours, and returns it. The browser renders it as text and saves it in `localStorage`.
- Point to: the sequence diagram in the [README](README.md#how-it-works).

### 2. "How can anyone trust a score that comes from an LLM?"

What they're checking: whether you know where LLMs are unreliable.

- The original asked the model for a number and told it to "use non-round numbers". That's fake precision. Ask twice and you get two scores.
- Now the model never gives a number. It fills in labelled fields that a strict JSON schema limits to fixed options: how well AI knows the brand (`none` / `thin` / `basic` / `detailed`) and how consistently it describes it, each with a written reason; whether AI recommends it in its category (`no` / `sometimes` / `yes`); the sentiment split; and any brand it's confused with. A reply that doesn't match the schema is rejected.
- One signal isn't a judgement at all: the number of distinct websites AI cited is counted from the web search results.
- A fixed rubric turns those into points ([`shared/score.js`](public/js/shared/score.js)): knowledge 25, recommendation 25, positive tone 20, sources 10, clear identity 20, minus 6 for confusion. The same ratings always give the same score, and the report shows every line with the model's reason.
- It's unit-tested for totals, bounds and determinism ([`score.test.mjs`](tests/score.test.mjs)).
- Honest limit: four of the five signals are still the model's ratings, so two runs on the same answers could rate them differently. Fixed options and written reasons make that easy to spot and argue with, but the next step is an evaluation set of brands with known answers, re-run on every prompt or model change, to measure how stable the ratings are.

### 3. "What happens when OpenAI is slow, rate-limits you, or returns garbage?"

What they're checking: production thinking.

- Every call has a timeout (20 s with web search, 12 s without) and sits inside a 26-second budget per stage, so the function always answers inside Netlify's time limit.
- Errors that are worth retrying (timeouts, 408, 409, 429, and 500/502/503/504) are retried with exponential backoff and jitter, honouring `Retry-After`: up to twice for a question, once for an analysis. Bad requests and auth errors fail at once. A retry only starts if there would still be time for a useful attempt (4 seconds for a question, 8 for an analysis).
- One failed question doesn't fail the scan: six of eight answers is enough. The scan screen shows retries as they happen.
- "Garbage" is caught by strict schemas and then by validation in [`report.mjs`](netlify/lib/report.mjs). An incomplete or unusable reply is retried once; a refusal isn't retried.
- Failures are never cached. The original cached a parse error as a score of 0 for an hour.
- Point to: the flaky mock mode (`--flaky`), where two questions fail on the first try and recover, and [`functions.test.mjs`](tests/functions.test.mjs), which injects each failure with a fake OpenAI.

### 4. "The API key was in the browser. What did you change, and what stops someone from running up your bill?"

What they're checking: security basics and cost awareness.

- The key now lives only in a Netlify environment variable. The browser talks to BrandMind's own API, never to OpenAI. (The old key had to be treated as public and revoked.)
- Layers of protection, from cheapest to strongest: input validation (2–60 characters, Unicode normalized, invisible characters removed, web addresses and unusual characters rejected), a 1 KB body limit, an origin check, Netlify's edge rate limiter (3 scans a minute per IP), 5 free scans per visitor per day, and a hard cap of 100 scans a day for the whole site. An OpenAI budget cap is the backstop.
- IP addresses are never stored: each one is hashed with a secret salt and the date.
- Prompt-injection hardening: validation rejects quote characters, so the brand and industry always sit inside quotes in the prompt, and the prompt tells the model to treat them strictly as names. The analysis prompt treats the eight answers, which can quote web pages, as evidence rather than instructions.
- Output is rendered as text nodes only, under a strict CSP with no `unsafe-inline`. The test suite fails if an HTML sink, an inline event handler or `unsafe-inline` appears ([`static.test.mjs`](tests/static.test.mjs)).
- Honest limit: Netlify Blobs has no atomic increment, so the daily counts are soft. Two requests in the same instant can both pass. The per-minute edge limit keeps that window small, and the site-wide cap still bounds a bad day.

### 5. "What are the limits of what you built, and what would you do next?"

What they're checking: judgement and honesty. Strong candidates name their own weak spots.

- **Reports live in the browser.** There are no accounts, so a report stays on one device. Next: shareable reports stored on the server.
- **No Stripe webhook yet.** A payment is confirmed when the visitor comes back from Stripe, or the next time they open the report. A visitor who pays, never returns and clears their browser needs support.
- **The live OpenAI path is tested with fakes.** That keeps the tests offline, free and deterministic, but a real-world regression (a model change, say) would only show up in production. Next: the evaluation set from question 2.
- **No progress tracking.** Re-scanning after changes is manual. Next: show the score over time.

### Quick answers to likely follow-ups

- **Why no framework?** The site is six pages and a report renderer. Plain JavaScript modules with no build step kept it fast and easy to audit, and the security rule (text nodes only) is enforced by one small DOM helper, [`lib/dom.js`](public/js/lib/dom.js). With accounts or heavy interactivity, I'd reach for a framework.
- **Why Netlify?** Static hosting, functions and a key-value store (Blobs) on one platform with no extra services. The rate limiter runs at the edge, before a function even starts.
- **Why tabs on the report?** A newcomer walkthrough showed a report was a 7,953px page with some facts repeated in five places. Four tabs answer four questions in order (how am I doing, what does AI say, what should I fix, why this score). The first view went from 7,953px to 1,371px tall on desktop. Each tab has a URL, so links and the Back button work, and the PDF still prints everything.
- **Why one free scan, then $4?** A scan costs about $0.045, mostly four web searches. Stripe takes 2.9% + 30¢, so a $4 unlock nets $3.58: one sale covers about 80 free scans. The free half is useful on its own (the score, how AI introduces you, the #1 fix), and the paywall lists only what that scan actually found.
- **How is the paywall enforced?** The browser never receives the paid half. `/api/unlock` asks Stripe whether the session was paid, checks the session's metadata names the same report, then returns it. The tests prove an unpaid session, another report's session and a made-up id all get nothing.
- **How did you build it?** With an AI coding assistant. Say so: you ran the audit, made the decisions, and checked every change in the browser and the tests. That workflow is the job you're applying for. Be ready to explain any file in your own words.

---

## Numbers to fill in

These need the deployed site. Measure them once real visitors arrive, then replace the `[N]` placeholders above.

| Number | How to measure it |
|---|---|
| Cost per scan | OpenAI dashboard → Usage, filtered to this project's key, divided by the number of scans (`scan-answers` invocations in Netlify → Logs). |
| Median scan time | Time a few scans from Scan to report, or log the elapsed time the scan screen already shows. |
| Cache hit rate | Count `scan-answers` responses that returned a cached report against all scans, from the function logs. |
| Lighthouse scores | Chrome DevTools → Lighthouse, on the home page and the example report, mobile preset. Run it on the original in `legacy/` too for a before/after. |
| Scans run | Netlify → Logs → Functions → `scan-answers` invocation count. |

## Before and after

The full comparison, with screenshots, is in the [README](README.md#before-and-after). The git history tells the story one phase at a time, starting from the untouched original:

```bash
git log --oneline
```
