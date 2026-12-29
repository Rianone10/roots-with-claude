/* The frame around the pages: bar, search, card, and what happens when the address changes. */

const at = id => document.getElementById(id);
let before = null;

function showOver(content) { before = document.activeElement; at('over').replaceChildren(content); at('over').hidden = false; document.body.classList.add('covered'); content.querySelector('.close')?.focus(); }
function closeOver() { at('over').hidden = true; at('over').replaceChildren(); document.body.classList.remove('covered'); before?.focus?.(); }

const views = () => VIEWS.filter(v => (PEOPLE.size ? v !== 'records' || SOURCES.size : v === 'home'));
const viewLink = v => el('a', { href: address({ view: v }), 'aria-current': state.view === v ? 'page' : undefined }, icon(v), el('span', {}, t(v)));
function openSearch() {
  const list = el('ul.people');
  const input = el('input', { type: 'search', placeholder: t('search'), 'aria-label': t('search'), oninput: () => {
    const words = simple(input.value).split(/\s+/).filter(Boolean);
    const found = words.length ? [...PEOPLE.keys()].filter(x => { const s = simple([fullName(x), ...spellingsOf(x), person(x).nickname, person(x).birth?.place].join(' ')); return words.every(w => s.includes(w)); }).sort(byAge) : [];
    const named = words.length ? [...everybody().values()].filter(x => x.named && words.every(w => simple(x.name).includes(w))) : [];
    list.replaceChildren(...found.slice(0, 40).map(x => el('li', { onclick: closeOver }, personLink(x, [lifeText(x), person(x).birth?.place].filter(Boolean).join(' · ')))), ...named.slice(0, 40).map(x => el('li', { onclick: closeOver }, el('a.who', { href: address({ card: x.card }) }, el('i.dot', { style: { '--c': '#8b958f' } }), el('span', {}, x.name, el('small', {}, t('namedOn', { name: fullName(x.card) })))))),
      ...(words.length && !found.length && !named.length ? [el('li.note', {}, t('nobody'))] : []));
  } });
  showOver(el('div.searchbox', { role: 'dialog', 'aria-modal': 'true', 'aria-label': t('search') }, el('div', {}, input, el('button.round.close', { type: 'button', 'aria-label': t('close'), onclick: closeOver }, '×')), list));
  input.focus();
}

const REST = ['everybody', 'map'];
function openRest(rest) {
  showOver(el('div.searchbox.rest', { role: 'dialog', 'aria-modal': 'true', 'aria-label': t('moreViews') }, el('div', {}, el('h2', {}, t('moreViews')), el('button.round.close', { type: 'button', 'aria-label': t('close'), onclick: closeOver }, '×')),
    el('nav', { onclick: closeOver }, rest.map(viewLink))));
}

function frame() {
  document.documentElement.lang = language;
  const title = DATA.settings.title || t('title');
  document.title = title;
  at('top').replaceChildren(el('a.brand', { href: address({ view: 'home' }) }, el('i', { 'aria-hidden': 'true' }), el('span', {}, title)), el('nav', {}, views().map(viewLink)),
    ...(PEOPLE.size ? [el('p.eyes', {}, el('span', {}, t('eyesOf')), el('a.chip', { href: address({ card: state.focus }) }, el('i.dot', { style: { '--c': colorOf(state.focus) } }), firstName(state.focus))),
      el('button.searchbar', { type: 'button', onclick: openSearch }, icon('search'), el('span', {}, t('search')))] : []),
    el('select.language', { 'aria-label': t('language'), onchange: e => { language = e.target.value; memory.set('language', language); landscape(); } }, Object.keys(WORDS).map(l => el('option', { value: l, selected: l === language }, l.toUpperCase()))));
  // On a phone five fit, and the rest are behind the last button
  const few = ['home', 'tree', 'fan', 'records', 'time'].filter(v => views().includes(v)), rest = views().filter(v => REST.includes(v));
  at('dock').replaceChildren(...few.map(viewLink), ...(rest.length ? [el('button', { type: 'button', 'aria-current': rest.includes(state.view) ? 'page' : undefined, onclick: () => openRest(rest) }, icon('more'), el('span', {}, t('moreViews')))] : []));
}

const PAGES = { home: homePage, tree: treePage, fan: fanPage, everybody: everybodyPage, time: timePage, map: mapPage, records: recordsPage };
function render() { clearInterval(atlas.timer); at('page').replaceChildren(PAGES[state.view]()); document.body.dataset.view = state.view; }
function card() {
  const box = at('card');
  box.hidden = !state.card;
  document.body.classList.toggle('withcard', Boolean(state.card));
  if (!state.card) { box.replaceChildren(); return; }
  const record = state.card.startsWith('record:');
  box.replaceChildren(el('button.round.close', { type: 'button', 'aria-label': t('close'), onclick: () => go({}) }, '×'), el('div.inside', {}, record ? recordCard(state.card.slice(7)) : personCard(state.card)));
  box.scrollTop = 0;
}
function landscape() { frame(); render(); card(); }

/** The rows have the oldest on top and open at the chosen person, with their parents above and, if there are, a bit of who comes after.
    On a wide screen they move inside their box, and on a phone with the page */
function opening() {
  const own = document.querySelector('.band.own'), box = own?.closest('.boxed');
  if (box && !isPhone()) {
    box.scrollTop = 0;
    box.scrollTop = own.getBoundingClientRect().bottom - box.getBoundingClientRect().top - box.clientHeight * (own.nextElementSibling ? 0.75 : 1);
  }
  scrollTo(0, own && isPhone() ? own.getBoundingClientRect().bottom + scrollY - innerHeight + at('dock').offsetHeight + 14 : 0);
}

addEventListener('hashchange', () => {
  const old = { ...state };
  readAddress();
  if (!at('over').hidden) closeOver();
  if (old.view !== state.view || old.focus !== state.focus) { frame(); render(); if (old.view !== state.view || state.view === 'tree') opening(); }
  card();
});
addEventListener('keydown', e => { if (e.key === 'Escape') { if (!at('over').hidden) closeOver(); else if (state.card) go({}); } });
let width = innerWidth;
addEventListener('resize', () => { if (width !== innerWidth) { width = innerWidth; render(); } });

readAddress();
landscape();
opening();
