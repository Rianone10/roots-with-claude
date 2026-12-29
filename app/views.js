/* The pages: home, tree, fan, timeline, map, records, and the card of a person or a record. */

/** Lets a drawing be dragged and enlarged inside `frame`, with mouse, wheel, fingers or keyboard */
function movable(frame, { most = 4, onmove, inPage } = {}) {
  let scale = 1, x = 0, y = 0, w = 1, h = 1, moved = false;
  const fingers = new Map();
  const least = () => Math.min(1, frame.clientWidth / w, frame.clientHeight / h) * 0.95;
  const apply = () => {
    const fw = frame.clientWidth, fh = frame.clientHeight, keep = (v, size, room) => (size * scale <= room ? (room - size * scale) / 2 : Math.min(40, Math.max(room - size * scale - 40, v)));
    x = keep(x, w, fw); y = keep(y, h, fh);
    if (frame.firstElementChild) frame.firstElementChild.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    onmove?.({ x, y, scale });
  };
  const zoom = (factor, cx = frame.clientWidth / 2, cy = frame.clientHeight / 2) => {
    const next = Math.min(most, Math.max(least(), scale * factor));
    x = cx - (cx - x) * next / scale; y = cy - (cy - y) * next / scale; scale = next;
    apply();
  };
  const at = e => { const r = frame.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  frame.addEventListener('pointerdown', e => { if (e.button) return; fingers.set(e.pointerId, at(e)); moved = false; });
  frame.addEventListener('pointermove', e => {
    const before = fingers.get(e.pointerId);
    if (!before) return;
    const now = at(e);
    if (!moved && Math.hypot(now[0] - before[0], now[1] - before[1]) < 5 && fingers.size === 1) return;
    if (!moved) { moved = true; frame.setPointerCapture(e.pointerId); }
    const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
    fingers.set(e.pointerId, now);
    if (other) {
      const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
      zoom(far(now, other) / far(before, other), (now[0] + other[0]) / 2, (now[1] + other[1]) / 2);
      x += (now[0] - before[0]) / 2; y += (now[1] - before[1]) / 2;
    } else { x += now[0] - before[0]; y += now[1] - before[1]; }
    apply();
  });
  for (const name of ['pointerup', 'pointercancel']) frame.addEventListener(name, e => fingers.delete(e.pointerId));
  frame.addEventListener('pointerleave', e => { if (!moved) fingers.delete(e.pointerId); });
  // A drag does not open the card where it ends
  frame.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  frame.addEventListener('dragstart', e => e.preventDefault());
  // In the middle of a page the wheel moves the page, unless it is a pinch
  frame.addEventListener('wheel', e => { if (inPage && !e.ctrlKey) return; e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), ...at(e)); }, { passive: false });
  return {
    zoom, content(width, height) { w = width; h = height; },
    fit() { scale = least(); x = y = 0; apply(); },
    show(cx, cy, wanted) { scale = Math.min(most, Math.max(least(), wanted)); x = frame.clientWidth / 2 - cx * scale; y = frame.clientHeight / 2 - cy * scale; apply(); },
  };
}
const zoomButtons = (mover, ...more) => el('div.zoom', {}, more,
  el('button.round', { type: 'button', 'aria-label': t('zoomIn'), onclick: () => mover.zoom(1.4) }, '+'),
  el('button.round', { type: 'button', 'aria-label': t('zoomOut'), onclick: () => mover.zoom(1 / 1.4) }, '−'));

const personLink = (id, more) => el('a.who', { href: address({ card: id }) }, el('i.dot', { style: { '--c': colorOf(id, state.focus) } }), el('span', {}, fullName(id), more && el('small', {}, more)));
const doubtTag = d => el('span.doubt', { title: d.reason || (d.kind === 'link' ? t('doubtLink') : undefined) }, doubtLabel(d));
const heading = (title, lead) => el('div.heading', {}, el('h1', {}, title), lead && el('p.lead', {}, lead));
const toggle = (label, on, act) => el('button.switch', { type: 'button', role: 'switch', 'aria-checked': String(on), onclick: act }, el('i', { 'aria-hidden': 'true' }), label);

/* --- Home */
const REGION_COLORS = ['#2563a8', '#b4491f', '#0f7b6c', '#7b3f8c', '#a87900', '#b83265', '#3f7d20', '#5a55b5', '#8a5a33', '#1d7f9c'];
const regionColor = region => {
  if (region === null) return '#cfd6d1';
  const all = [...new Set(Object.values(DATA.places).map(p => p.region).filter(Boolean))].sort();
  return REGION_COLORS[all.indexOf(region) % REGION_COLORS.length];
};
function originsBox(id) {
  const shares = origins(id), label = s => s.region ?? t('noRegion');
  return el('div.origins', {},
    el('div.bar', { role: 'img', 'aria-label': shares.map(s => `${label(s)} ${percent(s.share)}`).join(', ') },
      shares.map(s => el('i', { style: { 'flex-grow': s.share, '--c': regionColor(s.region) } }, s.probable > 0 && el('b', { style: { width: s.probable / s.share * 100 + '%' } })))),
    el('ul', {}, shares.map(s => el('li', {}, el('i.dot', { style: { '--c': regionColor(s.region) } }),
      el('span', {}, label(s), s.probable > 0.0005 && el('small', {}, t('ofItProbable', { share: percent(s.probable) }))), el('strong', {}, percent(s.share))))));
}
/** Everybody as options of a selector: first those close to the owner of the tree, then the rest by surname */
function peopleOptions() {
  const main = DATA.settings.main, close = new Set([main, ...partnersOf(main), ...childrenOf(main), ...siblingsOf(main)]);
  for (const p of parentsOf(main)) {
    for (const x of [p, ...siblingsOf(p)]) [x, ...partnersOf(x), ...childrenOf(x)].forEach(y => close.add(y));
    parentsOf(p).forEach(g => close.add(g));
  }
  const option = id => el('option', { value: id, selected: id === state.focus }, fullName(id) + (birthYear(id) ? ` (${birthYear(id)})` : ''));
  const rest = [...PEOPLE.keys()].filter(x => !close.has(x)).sort((a, b) => simple(person(a).surname || '').localeCompare(simple(person(b).surname || '')) || byAge(a, b));
  return [el('optgroup', { label: t('pickNear') }, [...close].filter(x => PEOPLE.has(x)).map(option)), rest.length > 0 && el('optgroup', { label: t('pickRest') }, rest.map(option))];
}
const picker = () => el('label.picker', {}, el('span', {}, t('pick')), el('div.chosen', {}, el('strong', { 'aria-hidden': 'true' }, fullName(state.focus)), el('select', { onchange: e => go({ focus: e.target.value }) }, peopleOptions())));
/** Before the first person: the page is already there, with the places that the answers will fill */
function welcomePage() {
  return el('div.home.welcome', {}, heading(t('welcome'), t('welcomeLead')),
    el('div.bands', { 'aria-hidden': 'true' }, [3, 2, 1].map(up => el('section.band', {}, el('header', {}, el('h2', {}, capital(t('gen.up' + up)))), el('div.seats', {}, Array.from({ length: 2 ** up }, () => el('i'))))),
      el('section.band', {}, el('div.seats', {}, el('b', {}, t('you'))))),
    el('p.lead', {}, t('welcomeNext')));
}
const figure = (n, label) => el('p.figure', {}, el('strong', {}, number(n)), el('span', {}, label));
/** What the figures count: only the family of `id` */
function figuresOf(id) {
  const family = [...everybody(id).keys()].filter(x => PEOPLE.has(x)), up = [...ancestorsOf(id).values()].filter(a => a.up), years = family.map(birthYear).filter(Boolean);
  const link = [...relativesOf(id)].filter(([x]) => x !== id).map(([, l]) => l), records = new Set(family.flatMap(x => [...(person(x).sources ?? []), ...(person(x).life ?? []).flatMap(l => l.sources ?? [])]).filter(x => SOURCES.has(x)));
  return { people: everybody(id).size, up: up.length, generations: 1 + Math.max(0, ...up.map(a => a.up)), records: records.size, years: years.length ? new Date().getFullYear() - Math.min(...years) : 0,
    places: new Set(family.flatMap(x => [person(x).birth?.place, person(x).death?.place]).filter(Boolean)).size,
    down: link.filter(l => l.up === 0).length, blood: link.filter(l => l.up && l.down).length, inLaw: link.filter(l => l.through).length };
}
function homePage() {
  if (!PEOPLE.size) return welcomePage();
  const id = state.focus, n = figuresOf(id), name = firstName(id), all = [...PEOPLE.keys()], since = Math.min(...all.map(birthYear).filter(Boolean));
  const drawn = new Set([...everybody(id).keys()].filter(x => PEOPLE.has(x)).map(rootOf)), known = [...houses()].filter(([root]) => drawn.has(root)).map(([, h]) => h);
  return el('div.home', {},
    el('div.hero', {}, el('div', {}, picker(), el('h1', {}, DATA.settings.title || t('title')),
      el('p.lead', {}, t(since < Infinity ? 'homeLead' : 'homeLeadUndated', { count: number(everybody().size), g: 1 + Math.max(...all.map(heightOf)), year: since })),
      el('p.seen', {}, t('eyesOf'), ' ', el('a', { href: address({ card: id }) }, fullName(id)), ': ', n.up ? t('homeSummary', { up: number(n.up), down: number(n.down), blood: number(n.blood), inLaw: number(n.inLaw) }) : t('homeNone')),
      el('section.panel', {}, el('h2', {}, t('origins', { name })), originsBox(id), el('p.note', {}, t('originsNote'))),
      el('div.figures', {}, figure(n.people, t('peopleWord', { n: n.people })), n.up > 0 && figure(n.up, t('directOf', { n: n.up, name })), figure(n.generations, t('generationsWord', { n: n.generations })),
        n.records > 0 && figure(n.records, t('recordsWord', { n: n.records })), n.years > 0 && figure(n.years, t('yearsWord', { n: n.years })), n.places > 0 && figure(n.places, t('placesWord', { n: n.places })))),
      PEOPLE.size > 1 && starsBox(id)),
    PEOPLE.size > 1 && [el('ul.houses', {}, known.map(h => el('li', {}, el('i', { style: { '--c': h.color } }), h.name)), known.length < drawn.size && el('li', {}, el('i', { style: { '--c': OTHER_COLOR } }), t('otherHouses'))), everyoneBox(id)]);
}

/* --- Tree */
/** A selector with what it is for written inside, above */
const labelled = (label, select) => el('label.pick', {}, el('small', {}, label), select);
/** One of a few options: joined buttons, or a selector where they do not fit. `options` are [value, words] */
function choiceOf(label, options, value, act, compact) {
  if (compact) return labelled(label, el('select', { onchange: e => act(e.target.value) }, options.map(([v, words]) => el('option', { value: v, selected: v === value }, words))));
  return el('div.joined', { role: 'group', 'aria-label': label }, options.map(([v, words]) => el('button', { type: 'button', 'aria-pressed': String(v === value), onclick: () => act(v) }, words)));
}
/** Who is seen: how much of the family, and which side. The tree and its image have the same two choices */
function whoChoices(choice, id, redraw) {
  const compact = isPhone(), roles = choice.reach === 'down' ? [] : ['father', 'mother'].filter(r => PEOPLE.has(person(id)[r]));
  // With buttons, asking for ancestors while the descendants are on, or the other way round, gives both: the whole tree
  const reach = r => { choice.reach = !compact && choice.reach !== 'all' && r !== choice.reach ? 'all' : r; redraw(); };
  return [choiceOf(t('whoIsSeen'), ['up', 'down', 'all'].map(r => [r, t('reach.' + r)]), choice.reach, reach, compact),
    roles.length > 0 && choiceOf(t('whichSide'), [['', t('bothSides')], ...roles.map(r => [r, t('side.' + r)])], sideOf(choice, id) ?? '', r => { choice.side = r || undefined; redraw(); }, compact)];
}
/** The side chosen, if this person has it and there are ancestors to see. It is kept for when there are */
const sideOf = (choice, id) => (choice.reach !== 'down' && PEOPLE.has(person(id)[choice.side]) ? choice.side : undefined);
const tree = { side: undefined, reach: 'all', doubts: false, mode: null, line: null, opened: null };
function treePage() {
  const id = state.focus, mode = tree.mode ?? (isPhone() ? 'list' : 'drawing');
  const views = [['list', t('list')], ['names', t('bySurname')], ['drawing', t('drawing')]], names = mode === 'names' ? treeNames(id) : null;
  return el('div.treepage', {}, el('h1', {}, t('tree')), el('p.lead', {}, t('treeLead')),
    el('div.tools', {},
      el('div.views', {}, labelled(t('treeOf'), el('select', { onchange: e => go({ focus: e.target.value }) }, peopleOptions())), choiceOf(t('tree'), views, mode, m => { tree.mode = m; render(); opening(); }),
        el('button.tool', { type: 'button', 'aria-label': t('image'), title: t('image'), onclick: () => openPoster({ side: sideOf(tree, id), reach: tree.reach }) }, icon('image'), el('span', {}, t('imageShort')))),
      el('div.who-seen', {}, whoChoices(tree, id, () => { render(); opening(); })), names?.chips),
    names ? names.body : mode === 'list' ? treeList(id) : treeDrawing(id),
    el('div.under', {}, toggle(t('showDoubts'), tree.doubts, () => { tree.doubts = !tree.doubts; render(); opening(); })));
}
function treeDrawing(id) {
  const scene = compose(id, { side: sideOf(tree, id), reach: tree.reach, doubtsOnly: tree.doubts });
  const stage = el('div.stage', { role: 'group', 'aria-label': t('tree') }), rail = el('div.rail');
  const mover = movable(stage, { most: 3, onmove: at => {
    rail.replaceChildren(...scene.labels.map(l => el('div', { style: { top: at.y + l.y * at.scale + 'px', height: CARD.row * at.scale + 'px' } }, el('strong', {}, l.name), at.scale > 0.35 && l.known.split('\n').filter(Boolean).map(s => el('span', {}, s)))));
  } });
  stage.append(el('div.sheet', { style: { width: scene.w + 'px', height: scene.h + 'px' }, html: `<svg width="${scene.w}" height="${scene.h}" viewBox="0 0 ${scene.w} ${scene.h}" aria-hidden="true">${toSvg(scene)}</svg>` },
    scene.cards.map(c => el('a.hit', { href: address({ card: c.id }), 'aria-label': c.label, style: { left: c.x + 'px', top: c.y + 'px', width: CARD.w + 'px', height: CARD.h + 'px' } }))));
  mover.content(scene.w, scene.h);
  const own = scene.cards.find(c => c.id === id);
  const close = scene.cards.filter(c => c.y === own.y).map(c => c.x + CARD.w / 2), ends = [Math.min(...close), Math.max(...close)];
  if (ends[1] - ends[0] > 700) ends.fill(own.x + CARD.w / 2);
  const home = () => mover.show((ends[0] + ends[1]) / 2, own.y + CARD.h / 2 - Math.min(own.y, stage.clientHeight * 0.38), isPhone() ? 0.7 : 0.95);
  requestAnimationFrame(home);
  const small = (name, label, act) => el('button.round', { type: 'button', 'aria-label': label, title: label, onclick: act }, icon(name));
  return el('div.board.railed', {}, rail, stage, zoomButtons(mover, small('here', t('centreOn', { name: firstName(id) }), home), small('fit', t('fitAll'), () => mover.fit())));
}
/** Each generation in a band, couples side by side: made to be read with a thumb */
function personTile(x, id) {
  if (!x) return el('span.tile.empty', {}, '?');
  const doubts = doubtsOf(x);
  return el('a.tile', { href: address({ card: x }), style: { '--c': colorOf(x, id) }, class: 'tile' + (tree.doubts && !doubts.length ? ' faded' : '') }, el('strong', {}, person(x).name || '?'), el('span', {}, person(x).surname || ''), el('small', {}, lifeText(x)), doubts.length > 0 && el('em', { 'aria-label': doubts.map(doubtLabel).join(', ') }, '?'));
}
/** One generation in a band: its name, how much of it is known, the people, and those of the side branches folded */
function bandOf(up, id, plan, r, content) {
  const left = r ? r.total - r.known - r.probable : 0, sides = [...new Set(plan.items.filter(i => i.up === up && i.role === 'side').map(i => i.id))].filter(x => !ancestorsOf(id).has(x));
  return el('section', { class: up ? 'band' : 'band own' }, el('header', {}, el('h2', {}, capital(generationName(up, id, plan.items))), r && el('span', {}, coverageText(r).replace('\n', ' · '))), content,
    sides.length > 0 && el('details', {}, el('summary', {}, `${t('sides')} (${sides.length})`), el('ul.people', {}, sides.map(x => el('li', {}, personLink(x, relationText(x, id)))))), left > 0 && el('p.note', {}, t('left', { n: number(left) })));
}
const coupleTiles = (pair, id) => el('div.couple', {}, pair.map(x => personTile(x, id)));
/** Those who come after `id`, a band for each generation */
function bandsBelow(id, plan = arrange(id, { side: sideOf(tree, id), reach: tree.reach })) {
  const rows = [];
  for (let up = -1; up >= plan.bottom; up--) {
    const heirs = [...new Set(plan.items.filter(i => i.up === up && i.role === 'down').map(i => i.id))];
    rows.push(bandOf(up, id, plan, null, el('div.couples', {}, heirs.map(x => coupleTiles([x, ...partnersOf(x)], id)))));
  }
  return rows;
}
function treeList(id) {
  const side = sideOf(tree, id), plan = arrange(id, { side, reach: tree.reach }), known = new Map(coverage(id, side).map(r => [r.up, r])), rows = [];
  const couple = pair => coupleTiles(pair, id);
  if (tree.reach !== 'down') for (const { up, columns } of generations(id, side)) {
    rows.unshift(bandOf(up, id, plan, known.get(up), columns.length > 1 ? el('div.columns2', {}, columns.map(pairs => el('div', {}, pairs.map(couple)))) : el('div.couples', {}, columns[0].map(couple))));
  }
  return el('div.bands.boxed', {}, rows, bandOf(0, id, plan, null, el('div.couples', {}, couple(tree.reach === 'up' ? [id] : [id, ...partnersOf(id)]))), bandsBelow(id, plan));
}

/* --- Fan */
/** Generations up to the furthest ancestor, by the longest way */
const heightOf = memo(id => Math.max(0, ...parentsOf(id).map(p => heightOf(p) + 1)));
/** The first rings have names and empty places. The others are thin and only show who is known, to see how far each branch goes */
const NAMED_RINGS = 6;
function fanPage() {
  const id = state.focus, height = heightOf(id), depth = Math.max(height, Math.min(NAMED_RINGS, height + 1)), parts = [];
  const core = 70, ring = 62, thin = 24, edge = up => core + ring * Math.min(up, NAMED_RINGS) + thin * Math.max(0, up - NAMED_RINGS), R = edge(depth);
  const at = (r, a) => [R + 10 + r * Math.cos(a), R + 10 - r * Math.sin(a)].map(v => v.toFixed(1)).join(' ');
  const draw = (who, up, from, to) => {
    const far = up > NAMED_RINGS;
    if (up > depth || (far && !who)) return;
    const r0 = edge(up - 1), r1 = edge(up), centre = Math.PI - (from + to) / 2 * Math.PI, wide = Math.max((to - from) * Math.PI, far ? 3 / r0 : 0);  // never too narrow to be seen
    const a0 = centre + wide / 2, a1 = centre - wide / 2, color = who ? colorOf(who, id) : '#ffffff';
    const shape = `M${at(r0, a0)}A${r0} ${r0} 0 0 1 ${at(r0, a1)}L${at(r1, a1)}A${r1} ${r1} 0 0 0 ${at(r1, a0)}Z`;
    const middle = (a0 + a1) / 2, r = (r0 + r1) / 2, room = (a0 - a1) * r, turned = room < 64;
    let label = '';
    if (who && !far && (turned ? (a0 - a1) * r0 > 11 : true)) {
      const deg = turned ? (middle > Math.PI / 2 ? 180 - middle * 180 / Math.PI : -middle * 180 / Math.PI) : 90 - middle * 180 / Math.PI;
      const max = turned ? ring - 8 : Math.min(room - 10, 130), lines = [person(who).name, person(who).surname].filter(Boolean);
      const size = Math.min(12, ...lines.map(s => 12 * max / widthOf(s, { size: 12, bold: true })), turned ? (a0 - a1) * r / 2.3 : 12);
      if (size > 4) label = `<text transform="translate(${at(r, middle)}) rotate(${deg.toFixed(1)})" text-anchor="middle" font-size="${size.toFixed(1)}" font-weight="700" fill="#fff">${lines.map((s, i) => `<tspan x="0" dy="${i ? '1.15em' : lines.length > 1 ? '-.15em' : '.35em'}">${escapeXml(s)}</tspan>`).join('')}</text>`;
    }
    const doubtful = who && doubtsOf(who).length;
    parts.push(`${who ? `<a href="${escapeXml(address({ card: who }))}" aria-label="${escapeXml(fullName(who))}"><title>${escapeXml(fullName(who))}</title>` : ''}<path d="${shape}" fill="${color}" stroke="${who ? '#fff' : '#c4cec8'}" stroke-width="${who ? Math.min(2, wide * r0 / 6).toFixed(2) : 1}"${doubtful ? ' fill-opacity=".62"' : ''}/>${label}${who ? '</a>' : ''}`);
    const half = (from + to) / 2;
    if (who) { draw(PEOPLE.has(person(who).father) ? person(who).father : null, up + 1, from, half); draw(PEOPLE.has(person(who).mother) ? person(who).mother : null, up + 1, half, to); }
  };
  const p = person(id);
  draw(PEOPLE.has(p.father) ? p.father : null, 1, 0, 0.5);
  draw(PEOPLE.has(p.mother) ? p.mother : null, 1, 0.5, 1);
  parts.push(`<circle cx="${R + 10}" cy="${R + 10}" r="${core - 6}" fill="#2a2521"/><text x="${R + 10}" y="${R - 14}" text-anchor="middle" font-size="16" font-weight="700" fill="#fff">${escapeXml(firstName(id))}</text>`);
  const w = 2 * R + 20, h = R + core + 10, stage = el('div.stage'), mover = movable(stage, { most: 4 });
  stage.append(el('div.sheet', { style: { width: w + 'px', height: h + 'px' }, html: `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${parts.join('')}</svg>` }));
  mover.content(w, h);
  requestAnimationFrame(() => mover.fit());
  return el('div', {}, heading(t('fan'), t(depth > NAMED_RINGS ? 'fanFar' : 'fanLead')), el('div.board.fan', {}, stage, zoomButtons(mover)));
}

/* --- Timeline: the years stay on top while the lives scroll */
const time = { all: false };
function timePage() {
  const id = state.focus, now = new Date().getFullYear();
  const wanted = time.all ? [...PEOPLE.keys()] : [...ancestorsOf(id).keys()];
  const lives = [], undated = [];
  for (const x of wanted) {
    const p = person(x), b = birthYear(x), d = deathYear(x);
    if (!b && !d) { undated.push(x); continue; }
    const from = b ?? d - 60, to = d ?? (p.living ? now : p.death || from < now - 100 ? from + 60 : now);
    lives.push({ id: x, from, to: Math.max(to, from + 1), vague: !b || (!d && !p.living) || /^[~<>]/.test(p.birth?.date || '') });
  }
  lives.sort((a, b) => a.from - b.from || a.id.localeCompare(b.id));
  const button = el('div.chips', {}, el('button.chip', { type: 'button', 'aria-pressed': String(!time.all), onclick: () => { time.all = false; render(); } }, t('ancestorsOnly')), el('button.chip', { type: 'button', 'aria-pressed': String(time.all), onclick: () => { time.all = true; render(); } }, t('everyone')));
  if (!lives.length) return el('div', {}, heading(t('time'), t('timeLead')), button);
  const start = Math.floor(Math.min(...lives.map(l => l.from)) / 10) * 10, end = Math.max(now, ...lives.map(l => l.to)), place = y => (y - start) / (end - start) * 100;
  const span = end - start, step = [10, 20, 25, 50, 100].find(s => span / s <= 9) ?? 100, years = [];
  for (let y = Math.ceil(start / step) * step; y <= end; y += step) years.push(y);
  // Historic events, on as many lines as they need so that no name covers another
  const lanes = [], events = (DATA.settings.events ?? WORDS[language].events).filter(e => (e.to ?? e.from) >= start && e.from <= end).sort((a, b) => a.from - b.from);
  const wide = Math.min(innerWidth, 1500) - (isPhone() ? 166 : 304);
  const placed = events.map(e => {
    const need = widthOf(e.name, { size: 11 }) * (isPhone() ? 0.9 : 1.05) + 12, left = Math.max(0, Math.min(place(e.from) / 100 * wide, wide - need));
    let lane = lanes.findIndex(edge => edge <= left);
    if (lane < 0) lane = lanes.push(0) - 1;
    lanes[lane] = left + need;
    return { ...e, lane, left: left / wide * 100 };
  });
  const row = l => el('a.life', { href: address({ card: l.id }) }, el('span.name', {}, fullName(l.id), el('small', {}, lifeText(l.id))),
    el('span.track', {}, el('i', { class: l.vague ? 'vague' : undefined, style: { left: place(l.from) + '%', width: place(l.to) - place(l.from) + '%', '--c': colorOf(l.id, id) } })));
  return el('div', {}, heading(t('time'), t('timeLead')), button,
    el('div.lives', {}, el('div.axis', {}, el('span.name'), el('div.track', { style: { height: 26 + lanes.length * 17 + 'px' } },
      placed.map(e => [el('i.era', { style: { left: place(Math.max(e.from, start)) + '%', width: Math.max(0.3, place(Math.min(e.to ?? e.from, end)) - place(Math.max(e.from, start))) + '%' } }), el('span.event', { style: { left: e.left + '%', top: e.lane * 17 + 'px' } }, e.name)]),
      years.map(y => el('b', { style: { left: place(y) + '%' } }, y)))),
    lives.map(row)), undated.length > 0 && el('p.note', {}, t('undated', { names: undated.slice(0, 12).map(fullName).join(', ') + (undated.length > 12 ? '…' : '') })));
}

/* --- Map: birthplaces, on the outline of the countries (it needs no connection) */
const atlas = { all: true, until: null, timer: null };
const mercator = (lat, lon) => [(lon + 180) / 360 * 1000, (0.5 - Math.log(Math.tan(Math.PI / 4 + Math.max(-80, Math.min(84, lat)) * Math.PI / 360)) / (2 * Math.PI)) * 1000];
let landPath;
function land() {
  return landPath ??= read('world').map(ring => {
    let [x, y] = ring;
    const out = [mercator(y / 100, x / 100)];
    for (let i = 2; i < ring.length; i += 2) { x += ring[i]; y += ring[i + 1]; out.push(mercator(y / 100, x / 100)); }
    return 'M' + out.map(p => p.map(v => v.toFixed(3)).join(' ')).join('L') + 'Z';
  }).join('');
}
function mapPage() {
  clearInterval(atlas.timer);
  const id = state.focus, near = new Set([...ancestorsOf(id).keys()]), list = atlas.all ? [...PEOPLE.keys()] : [...near];
  const spotOf = x => DATA.places[person(x).birth?.place], keyOf = s => `${s.lat},${s.lon}`;
  const located = list.filter(x => Number.isFinite(spotOf(x)?.lat)), chip = (label, on) => el('button.chip', { type: 'button', 'aria-pressed': String(atlas.all === on), onclick: () => { atlas.all = on; render(); } }, label);
  const page = el('div', {}, heading(t('map'), t('mapLead')), el('div.chips', {}, chip(t('everyone'), true), chip(t('ancestorsOnly'), false)));
  if (!located.length) { page.append(el('p.note', {}, t('noPlaces'))); return page; }
  const years = located.map(birthYear).filter(Boolean), first = Math.min(...years), last = Math.max(...years);
  const stage = el('div.stage.sea', { role: 'img', 'aria-label': t('map') }), names = el('div.places'), side = el('div.placelist');
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), layer = document.createElementNS(NS, 'g');
  svg.innerHTML = `<path class="land" d="${land()}"/>`;
  svg.append(layer);
  stage.append(svg, names);
  // The view is a point of the map and how many pixels each unit takes
  let cx = 500, cy = 500, zoom = 1, chosen = null;
  const draw = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    svg.setAttribute('viewBox', `${cx - w / zoom / 2} ${cy - h / zoom / 2} ${w / zoom} ${h / zoom}`);
    const until = atlas.until ?? Infinity, shown = located.filter(x => (birthYear(x) ?? -Infinity) <= until || atlas.until === null), spots = new Map();
    for (const x of shown) { const s = spotOf(x), k = keyOf(s); if (!spots.has(k)) spots.set(k, { ...s, name: s.name ?? person(x).birth.place, people: [] }); spots.get(k).people.push(x); }
    const lines = new Map();
    for (const x of shown) for (const p of parentsOf(x)) {
      const a = spotOf(p), b = spotOf(x);
      if (a && shown.includes(p) && keyOf(a) !== keyOf(b)) { const k = keyOf(a) + '>' + keyOf(b); lines.set(k, { a, b, n: (lines.get(k)?.n ?? 0) + 1, color: colorOf(x, id) }); }
    }
    layer.innerHTML = [...lines.values()].map(l => {
      const [x1, y1] = mercator(l.a.lat, l.a.lon), [x2, y2] = mercator(l.b.lat, l.b.lon), bend = 0.16;
      return `<path class="move" d="M${x1} ${y1}Q${(x1 + x2) / 2 - (y2 - y1) * bend} ${(y1 + y2) / 2 + (x2 - x1) * bend} ${x2} ${y2}" stroke="${l.color}" stroke-width="${Math.min(5, 1.5 + l.n * 0.6)}"/>`;
    }).join('');
    const taken = [], order = [...spots.values()].sort((a, b) => b.people.length - a.people.length);
    const dots = order.map(s => { const [mx, my] = mercator(s.lat, s.lon); return Object.assign(s, { px: (mx - cx) * zoom + w / 2, py: (my - cy) * zoom + h / 2 }); });
    names.replaceChildren(...order.map(s => {
      const { px, py } = s, r = Math.min(20, 5 + 2.4 * Math.sqrt(s.people.length));
      if (px < -30 || py < -30 || px > w + 30 || py > h + 30) return null;
      // The name goes to the right or, if something is there, to the left; with no room, only the dot stays
      const long = widthOf(s.name, { size: 13, bold: true }) + r + 8, boxes = [[px, px + long, ''], [px - long, px, 'left']];
      const free = boxes.find(([a, b]) => !taken.some(t => t[0] < b && t[1] > a && Math.abs(t[2] - py) < 16) && !dots.some(d => d !== s && d.px + 8 > a && d.px - 8 < b && Math.abs(d.py - py) < 14));
      if (free) taken.push([free[0], free[1], py]);
      return el('button.spot', { type: 'button', 'aria-label': `${s.name}: ${t('births', { n: s.people.length })}`, style: { left: px + 'px', top: py + 'px', '--r': r + 'px', '--c': colorOf(s.people[0], id) }, onclick: () => { chosen = keyOf(s); draw(); } }, free && el('span', { class: free[2] || undefined }, s.name));
    }).filter(Boolean));
    const now = chosen && spots.get(chosen);
    side.replaceChildren(...(now
      ? [el('button.chip', { type: 'button', onclick: () => { chosen = null; draw(); } }, '←'), el('h2', {}, now.name), el('p.note', {}, [now.region, t('births', { n: now.people.length })].filter(Boolean).join(' · ')), el('ul.people', {}, now.people.sort(byAge).map(x => el('li', {}, personLink(x, lifeText(x)))))]
      : [el('ul.places-all', {}, order.map(s => el('li', {}, el('button', { type: 'button', onclick: () => { chosen = keyOf(s); [cx, cy] = mercator(s.lat, s.lon); zoom = Math.max(zoom, 90); draw(); } }, el('span', {}, s.name), el('small', {}, number(s.people.length))))))]));
  };
  const frameAll = () => {
    const pts = located.map(x => mercator(spotOf(x).lat, spotOf(x).lon)), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    // The middle nine tenths decide the frame: one faraway place does not make the rest tiny
    const cut = (v, q) => v.slice().sort((a, b) => a - b)[Math.round((v.length - 1) * q)];
    const [x0, x1, y0, y1] = [cut(xs, 0.05), cut(xs, 0.95), cut(ys, 0.05), cut(ys, 0.95)];
    cx = (x0 + x1) / 2; cy = (y0 + y1) / 2;
    zoom = Math.min(260, Math.max(0.8, Math.min(stage.clientWidth / (x1 - x0 + 0.01), stage.clientHeight / (y1 - y0 + 0.01)) * 0.72));
    draw();
  };
  const scaleBy = (f, px = stage.clientWidth / 2, py = stage.clientHeight / 2) => {
    const next = Math.max(0.6, Math.min(1500, zoom * f)), dx = px - stage.clientWidth / 2, dy = py - stage.clientHeight / 2;
    cx += dx / zoom - dx / next; cy += dy / zoom - dy / next; zoom = next; draw();
  };
  const fingers = new Map(), point = e => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  stage.addEventListener('pointerdown', e => { if (!e.target.closest('.spot')) { fingers.set(e.pointerId, point(e)); stage.setPointerCapture(e.pointerId); } });
  stage.addEventListener('pointermove', e => {
    const before = fingers.get(e.pointerId);
    if (!before) return;
    const now = point(e), other = [...fingers].find(([k]) => k !== e.pointerId)?.[1];
    fingers.set(e.pointerId, now);
    if (other) scaleBy(Math.hypot(now[0] - other[0], now[1] - other[1]) / (Math.hypot(before[0] - other[0], before[1] - other[1]) || 1), (now[0] + other[0]) / 2, (now[1] + other[1]) / 2);
    else { cx -= (now[0] - before[0]) / zoom; cy -= (now[1] - before[1]) / zoom; draw(); }
  });
  for (const name of ['pointerup', 'pointercancel']) stage.addEventListener(name, e => fingers.delete(e.pointerId));
  stage.addEventListener('wheel', e => { e.preventDefault(); scaleBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), ...point(e)); }, { passive: false });
  requestAnimationFrame(frameAll);
  const label = el('output', {}, t('everyone')), range = el('input', { type: 'range', min: first, max: last, value: atlas.until ?? last, 'aria-label': t('until', { year: '' }) });
  const setYear = y => { atlas.until = y >= last ? null : y; range.value = y; label.textContent = t('until', { year: y }); draw(); };
  range.addEventListener('input', () => setYear(+range.value));
  label.textContent = t('until', { year: atlas.until ?? last });
  const play = el('button.chip', { type: 'button', onclick: () => {
    if (atlas.timer) { clearInterval(atlas.timer); atlas.timer = null; play.textContent = '▶ ' + t('play'); return; }
    let y = +range.value >= last ? first : +range.value;
    play.textContent = '❚❚ ' + t('pause');
    atlas.timer = setInterval(() => { setYear(y); y += Math.max(1, Math.round((last - first) / 120)); if (y > last) { setYear(last); play.click(); } }, 130);
  } }, '▶ ' + t('play'));
  atlas.timer = null;
  page.append(last > first && el('div.years', {}, play, range, label) || '', el('div.mapgrid', {}, el('div.board', {}, stage, zoomButtons({ zoom: f => scaleBy(f * f) })), side));
  return page;
}

/* --- Records */
const archive = { kind: null };
const isImage = name => /\.(jpe?g|png|gif|webp|avif)$/i.test(name);
function recordsPage() {
  const all = [...SOURCES].sort((a, b) => (yearOf(b[1].date) ?? 0) - (yearOf(a[1].date) ?? 0)), kinds = [...new Set(all.map(([, s]) => s.kind ?? 'other'))];
  const chip = (label, kind) => el('button.chip', { type: 'button', 'aria-pressed': String(archive.kind === kind), onclick: () => { archive.kind = kind; render(); } }, label);
  return el('div', {}, heading(t('records'), t('recordsLead')), kinds.length > 1 && el('div.chips', {}, chip(t('all'), null), kinds.map(k => chip(t('record.' + k), k))),
    recordCards(all.filter(([, s]) => !archive.kind || (s.kind ?? 'other') === archive.kind)));
}
/** The cards of the records, a few more each time that the end comes near. A picture is only there while its card is near the screen:
    a phone runs out of memory with hundreds of them open, and closes the page */
const CARDS_EACH_TIME = 24;
function recordCards(list) {
  const cards = el('div.records'), end = el('div', { 'aria-hidden': 'true' });
  const pictures = new IntersectionObserver(seen => seen.forEach(({ target, isIntersecting }) => {
    if (!isIntersecting) { target.replaceChildren(); return; }
    const full = DATA.files[target.dataset.file], small = DATA.small?.[target.dataset.file];
    if (!target.firstChild) target.append(el('img', { src: small ?? full, alt: '', decoding: 'async', onerror: e => { if (small && e.target.getAttribute('src') === small) e.target.src = full; } }));
  }), { rootMargin: '500px' });
  let shown = 0;
  const more = () => {
    for (const [id, s] of list.slice(shown, shown + CARDS_EACH_TIME)) {
      const file = (s.files ?? []).find(isImage), picture = file ? el('span.pic', { 'data-file': file }) : el('span.nopic', {}, icon('records'));
      cards.append(el('a.record', { href: address({ card: 'record:' + id }) }, picture,
        el('span', {}, el('small', {}, [t('record.' + (s.kind ?? 'other')), dateText(s.date)].filter(Boolean).join(' · ')), el('strong', {}, s.title))));
      if (file) pictures.observe(picture);
    }
    shown += CARDS_EACH_TIME;
  };
  const ending = new IntersectionObserver(seen => {
    if (!seen.at(-1).isIntersecting) return;
    more();
    // Seen again from the new end: with a tall screen, more may be needed at once
    ending.unobserve(end);
    if (shown < list.length) ending.observe(end);
  }, { rootMargin: '900px' });
  more();
  if (shown < list.length) ending.observe(end);
  return [cards, end];
}

/* --- Cards */
const recordLinks = ids => (ids ?? []).filter(x => SOURCES.has(x)).map(x => el('a.cite', { href: address({ card: 'record:' + x }), title: SOURCES.get(x).title }, t('record.' + (SOURCES.get(x).kind ?? 'other'))));
const paragraphs = text => String(text).split(/\n\s*\n/).map(p => el('p', {}, p.split('\n').flatMap((s, i) => (i ? [el('br'), s] : [s]))));
/** Descendants without a card, by generation: grey, and they open nothing */
function namedFamily(id) {
  const chips = list => el('ul.named', {}, list.map(x => el('li', {}, x.name, x.partner && el('small', {}, '⚭ ' + x.partner)))), whole = x => (typeof x === 'string' ? { name: x } : x);
  const parts = [];
  let level = [{ list: namedBy(id) }];
  for (let down = 1; level.some(g => g.list.length); down++) {
    const has = level.filter(g => g.list.length);
    if (down > 1 || !childrenOf(id).length) parts.push(el('h3', {}, down < 4 ? t(['children', 'grandchildren', 'greatGrandchildren'][down - 1]) : t('laterOnes')));
    has.forEach(g => parts.push(g.of && el('p.note', {}, t('childrenOf', { name: g.of })), chips(g.list)));
    level = has.flatMap(g => g.list.map(x => ({ of: [x.name, x.partner].filter(Boolean).join(' ⚭ '), list: (x.children ?? []).map(whole) })));
  }
  return parts.length > 0 && el('section', {}, parts, el('p.note', {}, t('namedNote')));
}
function personCard(id) {
  const p = person(id), fact = (label, value) => value && el('div', {}, el('dt', {}, label), el('dd', {}, value));
  const when = e => [dateText(e?.date), e?.place].filter(Boolean).join(', '), doubts = doubtsOf(id), group = (label, ids, more) => ids.length > 0 && el('section', {}, el('h3', {}, label), el('ul.people', {}, ids.map(x => el('li', {}, personLink(x, more?.(x))))));
  const photo = p.photo && DATA.files[p.photo], relation = relationText(id, state.focus);
  return [
    el('header', {}, photo ? el('img.face', { src: photo, alt: '' }) : el('span.face', { style: { '--c': colorOf(id, state.focus) } }, (p.name || p.surname || '?').charAt(0)),
      el('div', {}, relation && el('small', {}, capital(relation)), el('h2', {}, fullName(id)), el('p', {}, lifeText(id)))),
    doubts.length > 0 && el('ul.doubts', {}, doubts.map(d => el('li', {}, doubtTag(d), ' ', d.reason || (d.kind === 'link' ? t('doubtLink') : '')))),
    el('dl', {}, fact(t('alsoWritten'), spellingsOf(id).join(' / ')), fact(t('nickname'), p.nickname), fact(t('born'), when(p.birth)), fact(t('died'), when(p.death)), fact(t('work'), p.work)),
    DATA.mode !== 'private' && p.living && el('p.note', {}, t('living')),
    p.life?.length > 0 && el('section', {}, el('h3', {}, t('life')), el('ul.story', {}, p.life.map(x => el('li', {}, x.text, ' ', recordLinks(x.sources))))),
    group(t('parents'), parentsOf(id)), parentsOf(id).length > 0 && p.parents && el('p.note', {}, t('parents.' + p.parents)),
    group(t('partners'), partnersOf(id), x => when(coupleOf(id, x))), p.unlisted_partner && [!partnersOf(id).length && el('h3', {}, t('partners')), el('ul.named', {}, el('li', {}, p.unlisted_partner))], group(t('children'), childrenOf(id), lifeText), namedFamily(id), group(t('siblings'), siblingsOf(id), lifeText),
    parentsOf(id).length > 0 && el('section', {}, el('h3', {}, t('originsShort')), originsBox(id)),
    p.sources?.length > 0 && el('section', {}, el('h3', {}, `${t('records')} (${p.sources.length})`), el('ul.people', {}, p.sources.filter(x => SOURCES.has(x)).map(x => el('li', {}, el('a.who', { href: address({ card: 'record:' + x }) }, el('span', {}, SOURCES.get(x).title, el('small', {}, dateText(SOURCES.get(x).date)))))))),
    p.notes && el('section', {}, el('h3', {}, t('notes')), paragraphs(p.notes)),
    id !== state.focus && el('p', {}, el('a.button', { href: address({ focus: id }) }, t('centre'))),
  ];
}
function recordCard(id) {
  const s = SOURCES.get(id), people = [...PEOPLE.keys()].filter(x => (person(x).sources ?? []).includes(id) || (person(x).life ?? []).some(l => (l.sources ?? []).includes(id)));
  const fact = (label, value) => value && el('div', {}, el('dt', {}, label), el('dd', {}, value));
  return [
    el('header', {}, el('div', {}, el('small', {}, t('record.' + (s.kind ?? 'other'))), el('h2', {}, s.title))),
    ['doubtful', 'index'].includes(s.reading) && el('p', {}, el('span.doubt', {}, t('reading.' + s.reading))),
    el('dl', {}, fact(t('date'), dateText(s.date)), fact(t('place'), s.place), fact(t('archive'), s.archive)),
    /^https?:\/\//.test(s.link || '') && el('p', {}, el('a.button', { href: s.link, target: '_blank', rel: 'noopener noreferrer' }, t('openLink') + ' ↗')),
    (s.files ?? []).map(f => (isImage(f) ? el('button.picture', { type: 'button', 'aria-label': t('zoomIn'), onclick: () => openPicture(DATA.files[f], s.title) }, el('img', { src: DATA.files[f], alt: s.title, loading: 'lazy' })) : el('p', {}, el('a', { href: DATA.files[f], target: '_blank' }, f)))),
    s.text && el('section', {}, el('h3', {}, t('text')), el('div.quote', {}, paragraphs(s.text))), s.note && el('div.note', {}, paragraphs(s.note)),
    people.length > 0 && el('section', {}, el('h3', {}, t('names')), el('ul.people', {}, people.map(x => el('li', {}, personLink(x, lifeText(x)))))),
  ];
}
function openPicture(src, title) {
  const stage = el('div.stage'), mover = movable(stage, { most: 8 }), image = el('img', { src, alt: title, draggable: 'false' });
  image.addEventListener('load', () => { image.style.width = image.naturalWidth + 'px'; mover.content(image.naturalWidth, image.naturalHeight); mover.fit(); });
  stage.append(image);
  showOver(el('div.viewer', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, stage, zoomButtons(mover), el('button.round.close', { type: 'button', 'aria-label': t('close'), onclick: closeOver }, '×')));
}
