// Small helpers for requests and answers.

export class Problem extends Error {
  constructor(status, message, extra = {}, headers = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
    this.headers = headers;
  }
}

export const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body, null, 2) + '\n', {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

export const text = (body, type = 'text/plain', cache = 'public, max-age=300') =>
  new Response(body, { headers: { 'content-type': `${type}; charset=utf-8`, 'cache-control': cache } });

const tooLarge = (max) => new Problem(413, `The request is too large. The most this address accepts is ${max.toLocaleString('en-GB')} bytes.`);

// Read a request body, and stop reading as soon as it is longer than allowed.
export async function readText(request, max) {
  if (Number(request.headers.get('content-length') ?? 0) > max) throw tooLarge(max);
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw tooLarge(max);
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.byteLength;
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(all);
  } catch {
    throw new Problem(400, 'The request body is not valid UTF-8 text.');
  }
}

// `whenEmpty`, if given, is the answer for a request with no body at all.
export async function readJson(request, max, whenEmpty) {
  const body = await readText(request, max);
  if (whenEmpty !== undefined && body.trim() === '') return whenEmpty;
  try {
    return JSON.parse(body);
  } catch {
    throw new Problem(400, 'The request body is not valid JSON.');
  }
}

export function bearer(request) {
  const match = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') ?? '');
  return match ? match[1] : null;
}

// Compare two strings without stopping at the first difference.
export function sameText(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i += 1) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

export const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
