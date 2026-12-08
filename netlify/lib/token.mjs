// Signed hand-off between the two scan stages.
//
// Netlify Functions have hard time limits, so a scan runs as two short requests:
// /api/scan/answers asks the eight questions and returns a token holding the
// answers; /api/scan/analyze turns them into a report. The token is signed with
// HMAC-SHA256, so the server can stay stateless and still know the answers it
// analyzes are exactly the ones it produced, unmodified and recent.

import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { env } from './http.mjs';

/** SCAN_SIGNING_SECRET if set, otherwise a key derived from the OpenAI key. */
export function signingSecret() {
  const explicit = env('SCAN_SIGNING_SECRET');
  if (explicit) return explicit;
  const apiKey = env('OPENAI_API_KEY');
  if (!apiKey) return env('SCAN_MODE') === 'mock' ? 'local-mock-only' : null;
  return createHmac('sha256', apiKey).update('brandmind/scan-token/v1').digest('hex');
}

const sign = (body, secret) => createHmac('sha256', secret).update(body).digest('base64url');

export function signToken(payload, secret, { ttlMs = 10 * 60 * 1000, now = Date.now() } = {}) {
  const body = Buffer.from(JSON.stringify({ ...payload, jti: randomUUID(), exp: now + ttlMs })).toString('base64url');
  return `${body}.${sign(body, secret)}`;
}

/** Returns the payload, or null if the token is malformed, forged or expired. */
export function verifyToken(token, secret, { now = Date.now() } = {}) {
  if (typeof token !== 'string' || !secret) return null;
  const [body, sig, extra] = token.split('.');
  if (!body || !sig || extra !== undefined) return null;
  const expected = Buffer.from(sign(body, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (typeof payload?.exp !== 'number' || payload.exp < now) return null;
    return payload;
  } catch {
    return null;
  }
}
