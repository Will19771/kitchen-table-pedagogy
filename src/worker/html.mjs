// A very small way to write HTML safely. Everything put into a template is escaped unless it
// was itself made by `html` or `raw`.

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (letter) => ESCAPES[letter]);

class Safe {
  constructor(markup) {
    this.markup = markup;
  }
  toString() {
    return this.markup;
  }
}

export const raw = (markup) => new Safe(markup);

function render(value) {
  if (value instanceof Safe) return value.markup;
  if (Array.isArray(value)) return value.map(render).join('');
  if (value === null || value === undefined || value === false) return '';
  return escape(value);
}

export function html(strings, ...values) {
  let out = strings[0];
  values.forEach((value, at) => {
    out += render(value) + strings[at + 1];
  });
  return new Safe(out);
}
