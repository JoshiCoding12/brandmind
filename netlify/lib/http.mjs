// Small HTTP helpers shared by the scan functions.

export class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

const BASE_HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
};

export function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...BASE_HEADERS, ...headers },
  });
}

/** Error response with a stable machine code and a message safe to show users. */
export function fail(status, code, message, extra = {}, headers = {}) {
  return json(status, { error: { code, message, ...extra } }, headers);
}

export const fromHttpError = (err) => fail(err.status, err.code, err.message, err.extra);

export function ndjsonResponse(stream) {
  return new Response(stream, {
    status: 200,
    headers: { 'content-type': 'application/x-ndjson; charset=utf-8', ...BASE_HEADERS },
  });
}

/** Only POST, only JSON, only from this site's own pages (when a browser says where it's from). */
export function assertScanRequest(req) {
  if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed', 'Use POST.');
  const origin = req.headers.get('origin');
  if (origin) {
    let ok = false;
    try { ok = new URL(origin).host === new URL(req.url).host; } catch { ok = false; }
    if (!ok) throw new HttpError(403, 'forbidden_origin', 'Scans can only be started from the BrandMind site.');
  }
  if (!(req.headers.get('content-type') || '').toLowerCase().includes('application/json')) {
    throw new HttpError(415, 'unsupported_media_type', 'Send the request as JSON.');
  }
}

/** Read a JSON body, refusing anything larger than maxBytes before parsing it. */
export async function readJson(req, maxBytes) {
  const declared = Number(req.headers.get('content-length') || 0);
  if (declared > maxBytes) throw new HttpError(413, 'too_large', 'That request is too large.');
  const text = await req.text();
  if (new TextEncoder().encode(text).length > maxBytes) throw new HttpError(413, 'too_large', 'That request is too large.');
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('not an object');
    return value;
  } catch {
    throw new HttpError(400, 'bad_json', 'The request body is not valid JSON.');
  }
}

/** Client IP as Netlify reports it. Used only in hashed form, for daily limits. */
export function clientIp(req, context) {
  return context?.ip
    || req.headers.get('x-nf-client-connection-ip')
    || req.headers.get('x-forwarded-for')?.split(',')[0].trim()
    || 'unknown';
}

export function env(name, fallback = '') {
  const value = process.env[name];
  return value == null || value === '' ? fallback : value;
}

export function envInt(name, fallback) {
  const n = Number.parseInt(env(name, ''), 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}
