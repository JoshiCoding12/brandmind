// POST /api/unlock  { reportId, sessionId }  ->  { data, credits? }
//
// Releases a report's full version (`data`, the paid half), but only once
// Stripe confirms the Checkout session was paid:
//   single  the session must have been bought for this exact report
//   bundle  the session is a pass for BUNDLE_SIZE reports; each new report it
//           unlocks uses one, and `credits` says how many are left
// A confirmed session is remembered per report, so reopening the same link
// works without asking Stripe again, while another report's single payment
// never unlocks this one.

import { assertScanRequest, fail, fromHttpError, HttpError, json, readJson } from '../lib/http.mjs';
import { PaymentError, paymentConfig, readCheckoutSession } from '../lib/payments.mjs';
import {
  isReportId, readPass, readPayment, readStoredReport, recordPayment, writePass,
} from '../lib/reports.mjs';

const SESSION_ID = /^(?:cs_(?:test|live)_[A-Za-z0-9]{8,200}|mock_(?:single|bundle)_[0-9a-f-]{36})$/;

const NOT_PAID = "This payment hasn't gone through, so the full report is still locked. You haven't been charged.";

export default async (req) => {
  try {
    assertScanRequest(req);
    const config = paymentConfig();
    if (!config.enabled) return fail(404, 'payments_off', 'Payments are not switched on for this site.');

    const { reportId, sessionId } = await readJson(req, 1024);
    if (!isReportId(reportId) || typeof sessionId !== 'string' || !SESSION_ID.test(sessionId)) {
      return fail(400, 'invalid_request', 'That payment link is not valid.');
    }
    const stored = await readStoredReport(reportId);
    if (!stored) {
      return fail(404, 'report_not_found', "This report's full version isn't available any more. If you were charged, contact us with your receipt and we'll sort it out.");
    }

    // Already confirmed for this report: no need to ask Stripe again.
    const already = (await readPayment(reportId))?.sessionId === sessionId;
    if (!already) {
      const session = await readCheckoutSession(sessionId, config);
      if (!session.paid) return fail(402, 'not_paid', NOT_PAID);
      if (session.plan === 'bundle') {
        const pass = (await readPass(sessionId)) ?? { size: config.bundleSize || 3, used: [] };
        if (!pass.used.includes(reportId)) {
          if (pass.used.length >= pass.size) {
            return fail(402, 'no_credits', `You've used all ${pass.size} reports in your bundle, so this one is still locked.`);
          }
          pass.used.push(reportId);
          await writePass(sessionId, pass);
        }
      } else if (session.reportId !== reportId) {
        return fail(402, 'not_paid', 'That payment was for a different report, so this one is still locked.');
      }
      await recordPayment(reportId, sessionId);
    }
    const pass = await readPass(sessionId);
    const credits = pass ? Math.max(0, pass.size - pass.used.length) : undefined;
    return json(200, { data: stored.premium, ...(credits === undefined ? {} : { credits }) });
  } catch (err) {
    if (err instanceof HttpError) return fromHttpError(err);
    if (err instanceof PaymentError) {
      console.error('unlock:', err.message);
      return fail(502, 'payment_check_failed', "We couldn't confirm the payment with Stripe just now. If you paid, it's safe: reload this page in a minute to try again.");
    }
    console.error('unlock: unexpected error', err);
    return fail(503, 'server_error', "We couldn't confirm the payment just now. If you paid, it's safe: reload this page in a minute to try again.");
  }
};

export const config = {
  path: '/api/unlock',
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
