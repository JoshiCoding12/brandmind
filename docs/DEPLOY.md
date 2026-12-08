# Deploying BrandMind

BrandMind runs on Netlify plus Stripe for payments: static pages from `public/`, four Netlify Functions, and Netlify Blobs for the daily limits, the result cache and the paid halves of reports (Blobs needs no setup). For the order to do things in, and what each step costs, start with [SETUP.md](SETUP.md). All build settings are in [`netlify.toml`](../netlify.toml).

## 1. Before you deploy

1. **Revoke any old OpenAI key.** If a key was ever pasted into the original single-file version and that version was online, treat it as public. Revoke it at platform.openai.com → API keys.
2. **Create a new key** for this site only.
3. **Set a monthly budget cap** at platform.openai.com → Settings → Limits. BrandMind caps itself at `DAILY_SCAN_LIMIT` scans a day (default 100, about $4.50 at roughly $0.045 a scan). The OpenAI cap is the backstop if anything else fails.

## 2. Create the site

1. Push the repository to GitHub.
2. In Netlify: **Add new project → Import an existing project**, then choose the repository.
3. Leave the build settings as Netlify reads them from `netlify.toml`:

   | Setting | Value |
   |---|---|
   | Publish directory | `public` |
   | Build command | `node scripts/inject-site-url.mjs && node scripts/write-runtime-config.mjs` (writes the site URL into canonical and social-preview tags, and whether payments are on, with the price, into `js/runtime-config.js`) |
   | Functions directory | `netlify/functions` |
   | Node version | 22 |

## 3. Environment variables

In **Project configuration → Environment variables**, add the following. Mark the keys and random strings as secret.

| Variable | Value | Scopes |
|---|---|---|
| `OPENAI_API_KEY` | the new key (required for live scans) | Functions |
| `STRIPE_SECRET_KEY` | a Stripe secret or restricted key, `sk_test_` first (turns the paywall on) | **Builds** and Functions |
| `SCAN_SIGNING_SECRET` | a long random string (recommended) | Functions |
| `RATE_LIMIT_SALT` | another long random string (recommended) | Functions |

`STRIPE_SECRET_KEY` needs the Builds scope because the build checks whether it's set, to switch the paywall on in the pages. The build never writes the key anywhere.

Make the random strings with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Everything else is optional; see the configuration table in the [README](../README.md#configuration). Without `OPENAI_API_KEY` the site still deploys and works: scans show a friendly "switched off" message and point to the example report. Without `STRIPE_SECRET_KEY` every scan shows the full report for free. Never set `PAYMENTS_MODE` on Netlify (it's ignored there anyway).

## 4. Deploy and check

Trigger a deploy, then:

- Open the site and run one real scan. Watch **Logs → Functions** for `scan-answers` and `scan-analyze`.
- With a Stripe test key: unlock that report with the test card `4242 4242 4242 4242`, cancel a second checkout, and buy the bundle once. Check the payments under **Payments** in Stripe's test mode.
- Open the example report (click through all four tabs) and the saved-reports page.
- Check the response headers in DevTools (Network → the page → Headers). You should see `Content-Security-Policy` and `Strict-Transport-Security`.

## 5. Connect a custom domain

1. **Get a domain.** Buy it through Netlify (**Domain management → Add a domain → Register a new domain**) or any registrar.
2. **Add it to the site:** **Domain management → Add a domain**. Netlify recommends `www.yourdomain.com` as the primary domain, with the bare domain redirecting to it.
3. **Point DNS at Netlify.** Pick one option:

   **Option A, Netlify DNS (simplest).** At your registrar, replace the nameservers with the four Netlify shows in the domain's DNS panel. Copy any existing records you still need, such as email MX records, into Netlify DNS first. The change can take up to a day to spread.

   **Option B, keep your current DNS provider.** Add these records there:

   | Host | Type | Points to |
   |---|---|---|
   | `www` | CNAME | `your-site-name.netlify.app` |
   | `@` (the bare domain) | ALIAS, ANAME or flattened CNAME | `apex-loadbalancer.netlify.com` |
   | `@`, only if your provider has none of those types | A | `75.2.60.5` |

4. **HTTPS.** Once DNS resolves, Netlify provisions and renews a Let's Encrypt certificate automatically. Check **Domain management → HTTPS**.
5. **Redeploy.** Run **Deploys → Trigger deploy** so the build writes the new domain into the canonical and Open Graph tags. Netlify sets the build's `URL` variable to your custom domain once it's set; `SITE_URL` overrides it.
6. **Refresh the LinkedIn preview.** Paste the URL into LinkedIn's Post Inspector so it fetches the new title, description and image.

Nothing in the code needs to change for a new domain. The functions accept scans from whatever host serves the page.

## A note on HSTS

`public/_headers` sends `Strict-Transport-Security: max-age=31536000`, which tells browsers to use HTTPS for this host for a year. It doesn't use `includeSubDomains` or `preload`, because those affect every subdomain of your domain and are hard to undo. Add them only once you're sure every subdomain will always serve HTTPS.

## Updating the screenshots

The README images in `docs/screenshots` are generated. Start the site (`npm run dev:mock`) and the original (`node scripts/dev-server.mjs legacy 5501`), then run `npm run screenshots`. To refresh only the new design, run `npm run screenshots -- after` (the original isn't needed then).
