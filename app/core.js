/* The data of the page, the language, and small helpers that every other file uses. */

const read = id => JSON.parse(document.getElementById(id).textContent);
const DATA = read('data'), WORDS = read('words');
const PEOPLE = new Map(Object.entries(DATA.people));
const SOURCES = new Map(Object.entries(DATA.sources));

/* --- What the reader chose, kept on this device when the browser allows it */
const memory = {
  get(key) { try { return localStorage.getItem('tree-' + key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem('tree-' + key, value); } catch { /* private window */ } },
};

/* --- Language */
let language = [memory.get('language'), DATA.settings.language, 'en'].find(x => WORDS[x]);
/** The text called `key`; `{name}` is replaced with values.name, and «one|many» is chosen with values.n */
function t(key, values = {}) {
  let text = WORDS[language][key] ?? WORDS.en[key] ?? key;
  if ('n' in values && text.includes('|')) text = text.split('|')[values.n === 1 ? 0 : 1];
  return text.replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
}
const number = (value, digits = 0) => value.toLocaleString(language, { maximumFractionDigits: digits });
function percent(share) {
  const value = share * 100;
  if (value > 0 && value < 0.1) return '<' + number(0.1, 1) + ' %';
  return number(value, value < 10 ? 1 : 0) + ' %';
}

/* --- Dates: 1890, 1890-05, 1890-05-31, and ~, < or > in front */
const yearOf = date => { const found = /\d{4}/.exec(date || ''); return found ? +found[0] : null; };
function dateText(date) {
  const found = /^([~<>]?)(\d{4})(?:-(\d\d)(?:-(\d\d))?)?$/.exec(date || '');
  if (!found) return date || '';
  const [, mark, y, m, d] = found;
  const moment = new Date(0);
  moment.setUTCFullYear(+y, m ? m - 1 : 0, d ? +d : 1);
  const text = m ? moment.toLocaleDateString(language, { timeZone: 'UTC', year: 'numeric', month: 'long', day: d ? 'numeric' : undefined }) : y;
  return mark ? t({ '~': 'about', '<': 'before', '>': 'after' }[mark], { date: text }) : text;
}

/* --- Building the page */
function el(tag, attributes = {}, ...children) {
  const [name, ...classes] = tag.split('.');
  const node = document.createElement(name || 'div');
  if (classes.length) node.className = classes.join(' ');
  for (const [key, value] of Object.entries(attributes)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'style') for (const [k, v] of Object.entries(value)) node.style.setProperty(k, v);
    else if (key === 'html') node.innerHTML = value;  // only for drawings made here, never for texts of the tree
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat(9).filter(x => x !== null && x !== undefined && x !== false));
  return node;
}
const escapeXml = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const simple = text => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const isPhone = () => matchMedia('(max-width: 720px)').matches;

/* --- Where we are: #view/person, and /card when the card of someone (or of a record) is open */
const VIEWS = ['home', 'tree', 'fan', 'everybody', 'time', 'map', 'records'];
const state = { view: 'home', focus: null, card: null };
function readAddress() {
  const [view, focus, card] = decodeURIComponent(location.hash.slice(1)).split('/');
  const main = PEOPLE.has(DATA.settings.main) ? DATA.settings.main : PEOPLE.keys().next().value;
  state.view = PEOPLE.size && VIEWS.includes(view) && (view !== 'records' || SOURCES.size) ? view : 'home';
  state.focus = PEOPLE.has(focus) ? focus : main;
  state.card = card && (PEOPLE.has(card) || (card.startsWith('record:') && SOURCES.has(card.slice(7)))) ? card : null;
}
const address = change => { const s = { ...state, card: null, ...change }; return '#' + [s.view, s.focus, s.card].filter(Boolean).map(encodeURIComponent).join('/'); };
const go = change => { location.hash = address(change); };

const ICONS = {
  everybody: 'M8 13a5 5 0 100-10 5 5 0 000 10zM17.5 14a3 3 0 100-6 3 3 0 000 6zM14 21.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z', more: 'M5 12h.01M12 12h.01M19 12h.01',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', tree: 'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4',
  fan: 'M3 18a9 9 0 0118 0zM8 18a4 4 0 018 0M12 9v5', time: 'M3 6h10M7 12h12M5 18h8', map: 'M12 21s7-6.2 7-11.5a7 7 0 00-14 0C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
  here: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 16a4 4 0 100-8 4 4 0 000 8z', fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  records: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6', search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l5 5', image: 'M12 4v11M8 11l4 4 4-4M4 17v3h16v-3',
};
const icon = name => el('span.icon', { 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24"><path d="${ICONS[name]}"/></svg>` });
