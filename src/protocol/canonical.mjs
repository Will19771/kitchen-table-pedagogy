// Canonical JSON, hashes and random codes.
//
// The same plan must always give the same hash, whoever writes it out and in whatever order
// its keys happen to be. So keys are sorted, there is no white space, and anything that JSON
// cannot hold exactly is refused.

export function canonical(value) {
  if (value === null) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('Only finite numbers can be hashed.');
    return JSON.stringify(value);
  }
  if (typeof value === 'string') return JSON.stringify(value.normalize('NFC'));
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (typeof value === 'object') {
    const keys = Object.keys(value).filter((key) => value[key] !== undefined).sort();
    return '{' + keys.map((key) => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
  }
  throw new TypeError('This value cannot be hashed: ' + typeof value);
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export const hashOf = (value) => sha256Hex(canonical(value));

// Crockford's alphabet: no I, L, O or U, so a code read aloud or copied by hand survives.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const systemBytes = (count) => crypto.getRandomValues(new Uint8Array(count));

// 256 is a multiple of 32, so taking five bits of each byte gives every letter the same chance.
export function randomCode(length, bytes = systemBytes) {
  return [...bytes(length)].map((byte) => ALPHABET[byte & 31]).join('');
}

export const isCode = (text, length) =>
  typeof text === 'string' && text.length === length && [...text].every((letter) => ALPHABET.includes(letter));

// "4K7Q-2XMD" is easier to keep than "4K7Q2XMD". Dashes, spaces and lower case are forgiven on the way in.
export const showCode = (code) => code.replace(/(.{4})(?=.)/g, '$1-');
export const readCode = (text) => String(text ?? '').toUpperCase().replace(/[\s-]/g, '').replace(/[IL]/g, '1').replace(/O/g, '0');

export const slug = (text) => typeof text === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(text) && text.length <= 60;
