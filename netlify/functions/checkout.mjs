// POST /api/checkout  { reportId, returnId, plan }  ->  { url, sessionId }
//
// Starts a Stripe Checkout payment for a report's full version: plan "single"
// (this report) or "bundle" (this report plus credits for later ones). The
// browser is sent to Stripe's own page, so card details never touch BrandMind.
// Stripe sends the visitor back to report.html with the session id, and
// /api/unlock checks that payment with Stripe before releasing anything.
//
// returnId is the browser's own id for its saved copy of the report, used only
// to build the link back to it.

import { assertScanRequest, fail, fromHttpError, HttpError, json, readJson } from '../lib/http.mjs';
import { createCheckoutSession, PaymentError, paymentConfig, PLANS } from '../lib/payments.mjs';
import { isReportId, readPayment, readStoredReport } from '../lib/reports.mjs';

const RETURN_ID = /^[a-z0-9]{1,24}$/;

export default async (req) => {
  try {
    assertScanRequest(req);
    const config = paymentConfig();
    if (!config.enabled) return fail(404, 'payments_off', 'Payments are not switched on for this site.');

    const { reportId, returnId, plan = 'single' } = await readJson(req, 1024);
    if (!isReportId(reportId) || typeof returnId !== 'string' || !RETURN_ID.test(returnId)
      || !PLANS.includes(plan) || (plan === 'bundle' && !config.bundleSize)) {
      return fail(400, 'invalid_request', 'That report link is not valid.');
    }
    const stored = await readStoredReport(reportId);
    if (!stored) {
      return fail(404, 'report_not_found', "This report's full version isn't available any more. Run a new scan to unlock a full report.");
    }

    const back = `${new URL(req.url).origin}/report.html?id=${encodeURIComponent(returnId)}`;
    // Already paid (say, in another tab): go straight back instead of charging twice.
    const paid = await readPayment(reportId);
    if (paid?.sessionId) {
      return json(200, { url: `${back}&session_id=${encodeURIComponent(paid.sessionId)}`, sessionId: paid.sessionId });
    }

    const session = await createCheckoutSession({
      reportId,
      plan,
      brand: stored.brand || 'your brand',
      successUrl: `${back}&session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${back}&checkout=cancelled`,
    }, config);
    return json(200, { url: session.url, sessionId: session.id });
  } catch (err) {
    if (err instanceof HttpError) return fromHttpError(err);
    if (err instanceof PaymentError) {
      console.error('checkout:', err.message);
      return fail(502, 'payment_unavailable', "We couldn't open the payment page just now. You haven't been charged. Please try again in a minute.");
    }
    console.error('checkout: unexpected error', err);
    return fail(503, 'server_error', "We couldn't open the payment page just now. You haven't been charged. Please try again in a minute.");
  }
};

export const config = {
  path: '/api/checkout',
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
