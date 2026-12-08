// Browser side of a scan. No API keys live here: the browser only talks to
// BrandMind's own Netlify Functions, which hold the OpenAI key on the server.
//
//   1. POST /api/scan/answers  -> streams one line per answered question, then a signed token
//   2. POST /api/scan/analyze  -> turns that token into the report data
//
// Events passed to onEvent (the contract the scan screen renders):
//   { type: 'step',   step: 'prepare'|'gather'|'analyze'|'report', status: 'active'|'done' }
//   { type: 'answer', index: 0-7, status: 'done'|'failed' }

export class ScanError extends Error {
  constructor(message, { code = 'scan_failed', field = null } = {}) {
    super(message);
    this.name = 'ScanError';
    this.code = code;
    this.field = field;
  }
}

const FALLBACK = 'Something went wrong on our side. Please try again in a moment.';

/** Turn an HTTP error response into a ScanError the UI knows how to show. */
async function errorFrom(res) {
  let info = {};
  try { info = (await res.json())?.error ?? {}; } catch { /* e.g. Netlify's plain-text 429 */ }
  if (res.status === 404 || info.code === 'not_configured') {
    return new ScanError('Live scans are switched off on this deployment. The sample report shows everything a scan produces.', { code: 'unavailable' });
  }
  if (res.status === 429) {
    return new ScanError(info.message || 'Too many scans in a short time. Please wait a minute and try again.', { code: 'rate_limited' });
  }
  if (info.code === 'invalid_input') return new ScanError(info.message, { code: 'invalid_input', field: info.field });
  return new ScanError(info.message || FALLBACK, { code: info.code || 'scan_failed' });
}

async function post(path, body) {
  let res;
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ScanError("Couldn't reach BrandMind. Check your connection and try again.", { code: 'network' });
  }
  if (!res.ok) throw await errorFrom(res);
  return res;
}

/** Yield each JSON line of a newline-delimited JSON response as it arrives. */
async function* ndjson(res) {
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  const parse = (line) => {
    try { return JSON.parse(line); } catch { throw new ScanError(FALLBACK, { code: 'bad_stream' }); }
  };
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      let nl;
      while ((nl = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (line) yield parse(line);
      }
    }
  } catch (err) {
    if (err instanceof ScanError) throw err;
    throw new ScanError('The connection dropped during the scan. Please try again.', { code: 'network' });
  }
  if (buffer.trim()) yield parse(buffer.trim());
}

/** Run a full scan. Resolves with the report data object. */
export async function runScan({ brand, industry }, onEvent = () => {}) {
  onEvent({ type: 'step', step: 'prepare', status: 'active' });
  const answersRes = await post('/api/scan/answers', { brand, industry });
  onEvent({ type: 'step', step: 'prepare', status: 'done' });

  onEvent({ type: 'step', step: 'gather', status: 'active' });
  let token = null;
  for await (const event of ndjson(answersRes)) {
    if (event.type === 'answer') onEvent({ type: 'answer', index: event.index, status: event.status });
    else if (event.type === 'answers') token = event.token;
    else if (event.type === 'error') throw new ScanError(event.message || FALLBACK, { code: event.code });
  }
  if (!token) throw new ScanError('The scan was interrupted before it finished. Please try again.', { code: 'interrupted' });
  onEvent({ type: 'step', step: 'gather', status: 'done' });

  onEvent({ type: 'step', step: 'analyze', status: 'active' });
  const analyzeRes = await post('/api/scan/analyze', { token });
  let data;
  try {
    ({ data } = await analyzeRes.json());
  } catch {
    throw new ScanError(FALLBACK, { code: 'bad_response' });
  }
  if (!data || typeof data !== 'object') throw new ScanError(FALLBACK, { code: 'bad_response' });
  onEvent({ type: 'step', step: 'analyze', status: 'done' });

  onEvent({ type: 'step', step: 'report', status: 'active' });
  onEvent({ type: 'step', step: 'report', status: 'done' });
  return data;
}
