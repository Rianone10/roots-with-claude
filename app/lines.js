/* The tree by surname: one line at a time, from its oldest ancestor down to the chosen person, a couple in each generation.
   The buttons above are the surnames of the great-grandparents; the other one of each couple leads to their own line. */

/** The great-grandparents of `id`, or the furthest known below them: each one begins a line */
function lineHeads(id, side) {
  let row = parentsOf(id).filter(p => !side || p === person(id)[side]);
  for (let step = 0; step < 2; step++) row = row.flatMap(x => (parentsOf(x).length ? parentsOf(x) : [x]));
  return [...new Set(row)];
}
/** From the last one of `line` up to the oldest known, by the parent who goes further back */
function furthest(line) {
  const next = parentsOf(line.at(-1)).filter(p => !line.includes(p));
  return next.length ? furthest([...line, next.reduce((a, b) => (heightOf(b) > heightOf(a) ? b : a))]) : line;
}
/** The line from `id` that goes through `target`, up to its end */
function lineThrough(id, target) {
  const came = new Map([[id, null]]), wave = [id];
  for (const x of wave) for (const p of parentsOf(x)) if (!came.has(p)) { came.set(p, x); wave.push(p); }
  if (!came.has(target)) return null;
  const back = [];
  for (let x = target; x; x = came.get(x)) back.unshift(x);
  return furthest(back);
}

function lineCard(x, id, on, small) {
  const doubts = doubtsOf(x), link = relativesOf(id).get(x), kin = relationText(x, id);
  const who = x === id ? t('centreOfTree') : capital(link && (!link.through || link.through === id) ? t('kinOf', { kin, name: firstName(id) }) : kin);
  return el('a.linecard', { href: address({ card: x }), style: { '--c': colorOf(x) }, class: ['linecard', on && 'on', small && 'small', tree.doubts && !doubts.length && 'faded'].filter(Boolean).join(' ') },
    el('small', {}, who), el('strong', {}, fullName(x)), lifeText(x) !== '' && el('span', {}, lifeText(x)), !small && person(x).birth?.place && el('span', {}, person(x).birth.place.split(',')[0]),
    doubts.length > 0 && el('span.marks', {}, doubts.map(doubtTag)));
}

function treeNames(id) {
  const side = sideOf(tree, id), down = tree.reach === 'down', heads = down ? [] : lineHeads(id, side);
  if (down) tree.line = [id];
  else if (tree.line?.[0] !== id || tree.line.length < 2 && heads.length || side && tree.line[1] !== person(id)[side]) { tree.line = heads.length ? lineThrough(id, heads[0]) : [id]; tree.opened = null; }
  const line = tree.line, counts = new Map(coverage(id, side).map(r => [r.up, r]));
  const follow = x => {
    const child = line.findIndex(c => parentsOf(c).includes(x));
    tree.line = child >= 0 ? furthest([...line.slice(0, child + 1), x]) : lineThrough(id, x);
    tree.opened = null;
    keepingPlace(render);
  };
  const chips = el('div.lines', { role: 'group', 'aria-label': t('bySurname') }, heads.map(x => el('button.chip', { type: 'button', 'aria-pressed': String(line.includes(x)), onclick: () => { tree.line = lineThrough(id, x); tree.opened = null; render(); opening(); } },
    el('i.dot', { style: { '--c': colorOf(x) } }), houseName(x))));
  const about = !down && line.length > 1 && el('div.lineabout', {}, el('p', {}, el('strong', {}, t('lineFrom', { name: fullName(line.at(-1)), to: firstName(id) })), ' ', t('lineSteps', { n: line.length - 1 })),
    el('p.linekey', {}, el('i.on'), t('thisLine'), el('i'), t('theirPartner')));
  const rows = line.map((x, up) => {
    const pair = up ? parentsOf(line[up - 1]) : tree.reach === 'up' ? [id] : [id, ...partnersOf(id)], r = counts.get(up);
    // Where the line goes down: to the card of the child, in the band below
    const below = up > 1 ? parentsOf(line[up - 2]) : up ? (tree.reach === 'up' ? [id] : [id, ...partnersOf(id)]) : [];
    const target = below.length ? (Math.min(below.indexOf(line[up - 1]), 1) + 0.5) / Math.min(below.length, 2) * 100 : 50;
    const under = pair.map(p => {
      const near = tree.reach === 'all' ? siblingsOf(p) : [], climbs = up > 0 && !line.includes(p) && parentsOf(p).length > 0;
      return el('div', {}, near.length > 0 && el('button.text', { type: 'button', 'aria-expanded': String(tree.opened === p), onclick: () => { tree.opened = tree.opened === p ? null : p; keepingPlace(render); document.querySelector('.linesides')?.scrollIntoView({ block: 'nearest' }); } }, `${t('nSiblings', { n: near.length })} ${tree.opened === p ? '▴' : '▾'}`),
        climbs && el('button.text.go', { type: 'button', onclick: () => follow(p) }, t('seeLineOf', { name: firstName(p) })));
    });
    const others = tree.reach === 'all' && up ? pair.flatMap(p => partnersOf(p).filter(o => !pair.includes(o)).map(o => [p, o])) : [];
    return el('section', { class: up ? 'band' : 'band own' }, el('header', {}, el('h2', {}, up ? capital(generationName(up, id)) : firstName(id)), r && el('span', {}, coverageText(r).replace('\n', ' · '))),
      el('div', { class: pair.length > 1 ? 'linepair' : 'linepair one' }, pair.map(p => lineCard(p, id, line.includes(p)))),
      el('div', { class: pair.length > 1 ? 'lineunder' : 'lineunder one' }, under),
      others.length > 0 && el('ul.people.others', {}, others.map(([p, o]) => el('li', {}, personLink(o, t('kin.partnerOf', { name: firstName(p) }))))),
      pair.includes(tree.opened) && el('div.linesides', {}, siblingsOf(tree.opened).flatMap(s => [s, ...partnersOf(s)]).map(s => lineCard(s, id, false, true))),
      up > 0 && el('div.linejoin', { 'aria-hidden': 'true', html: `<svg viewBox="0 0 100 10" preserveAspectRatio="none"><path d="M50 0V5H${target}V10"/></svg>` }));
  }).reverse();
  // With many lines on a phone, the chosen one is brought into sight
  requestAnimationFrame(() => { const on = chips.querySelector('[aria-pressed=true]'); if (on) chips.scrollLeft = on.offsetLeft - chips.offsetLeft - (chips.clientWidth - on.offsetWidth) / 2; });
  return { chips: heads.length > 0 && [chips, about], body: el('div.bands.boxed.treenames', {}, rows, tree.reach !== 'up' && bandsBelow(id)) };
}
/** Draws again without moving what is being read */
function keepingPlace(work) {
  const inside = document.querySelector('.boxed')?.scrollTop ?? 0, outside = scrollY;
  work();
  document.querySelector('.boxed').scrollTop = inside;
  scrollTo(0, outside);
}
