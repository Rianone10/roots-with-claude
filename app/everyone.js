/* Everybody at once: a bubble for each family, a dot for each person, and lines where a marriage joins two families.
   It also has those without a card of their own, who are only named on the card of a parent or grandparent. */

/** Those named on the card of `id` without a card of their own, or on that of their only partner */
function namedBy(id) {
  const own = person(id).unlisted_children ?? [], mates = partnersOf(id);
  const list = own.length || mates.length !== 1 || partnersOf(mates[0]).length !== 1 ? own : person(mates[0]).unlisted_children ?? [];
  return list.map(x => (typeof x === 'string' ? { name: x } : x));
}

/** Map of everybody, each one once: {name, card, named, parents, partners}. `card` is their own, or the one that names them */
const wholeTree = memo(() => {
  const all = new Map([...PEOPLE.keys()].map(id => [id, { name: fullName(id), card: id, named: false, parents: parentsOf(id), partners: [...partnersOf(id)] }]));
  const elsewhere = [];
  const add = (list, card, parents) => list.forEach((x, i) => {
    const item = typeof x === 'string' ? { name: x } : x, key = `${parents[0]}/${i}`, me = { name: item.name, card, named: true, parents, partners: [] };
    all.set(key, me);
    if (item.partnerFrom) elsewhere.push({ me, key, name: item.partner, card: item.partnerFrom });
    else if (item.partner) {
      me.partners.push(key + '+');
      all.set(key + '+', { name: item.partner, card, named: true, parents: [], partners: [key] });
    }
    add(item.children ?? [], card, [key, ...me.partners]);
  });
  for (const [id, p] of PEOPLE) {
    const mates = [...partnersOf(id)];
    if (p.unlisted_partner) {
      mates.push(id + '+');
      all.get(id).partners.push(id + '+');
      all.set(id + '+', { name: p.unlisted_partner, card: id, named: true, parents: [], partners: [id] });
    }
    add(p.unlisted_children ?? [], id, [id, ...(mates.length === 1 ? mates : [])]);
  }
  // A couple whose two families name them is written on both cards
  for (const { me, name, card } of elsewhere) {
    const other = elsewhere.find(x => x.me.card === card && x.me.name === name && x.name === me.name && x.card === me.card);
    if (other) me.partners.push(other.key);
  }
  return all;
});
/** The same, only with the family of `who`: relatives by blood, their partners, and those named without a card. Not where the partners come from.
    Without `who`, everybody */
const everybody = memo(who => {
  const all = wholeTree();
  if (!who) return all;
  const kin = relativesOf(who), blood = new Set([...kin].filter(([, link]) => !link.through).map(([id]) => id)), family = new Set(kin.keys());
  for (const [key, one] of all) if (one.named && one.parents.some(p => blood.has(p))) { blood.add(key); family.add(key); one.partners.forEach(p => family.add(p)); }
  for (const id of blood) if (all.has(id + '+')) family.add(id + '+');
  const inside = list => list.filter(k => family.has(k));
  return new Map([...all].filter(([key]) => family.has(key)).map(([key, one]) => [key, { ...one, parents: inside(one.parents), partners: inside(one.partners) }]));
});

/** The families: {people: [{key, x, y}], r}, each with who comes from one same first ancestor, going up by the father or, if he is not known, the mother.
    Whoever married in and has no parents nor children here goes with their partner */
const families = memo(who => {
  const all = everybody(who), down = new Map([...all.keys()].map(k => [k, []])), above = new Map();
  for (const [key, one] of all) {
    const up = one.parents.find(p => PEOPLE.has(p) && person(p).sex !== 'F') ?? one.parents[0];
    if (up) { above.set(key, up); down.get(up).push(key); }
  }
  const beside = new Map(), alone = key => !above.has(key) && !down.get(key).length;
  for (const [key, one] of all) if (alone(key)) {
    const mate = one.partners.find(p => !beside.has(p));
    if (mate) beside.set(key, mate);
  }
  const withMates = key => [key, ...all.get(key).partners.filter(p => beside.get(p) === key)];
  const homes = [];
  for (const key of all.keys()) if (!above.has(key) && !beside.has(key)) {
    // Rings around the first one, as wide as their people need, and each branch in its own slice
    const leaves = memo(k => Math.max(withMates(k).length, down.get(k).reduce((sum, c) => sum + leaves(c), 0))), rings = [];
    const place = (k, depth, start, end) => {
      const mates = withMates(k), step = (end - start) / mates.length;
      mates.forEach((m, i) => (rings[depth] ??= []).push({ key: m, angle: start + step * (i + 0.5), slice: step }));
      let at = start;
      for (const c of down.get(k)) { const part = (end - start) * leaves(c) / leaves(k); place(c, depth + 1, at, at + part); at += part; }
    };
    place(key, 0, 0, 2 * Math.PI);
    let r = 0;
    const people = rings.flatMap((ring, depth) => {
      r = depth ? Math.max(r + 24, 17 / Math.min(...ring.map(p => p.slice))) : ring.length > 1 ? 9 : 0;
      return ring.map(p => ({ key: p.key, up: above.get(p.key) ?? beside.get(p.key), mate: beside.has(p.key), x: Math.cos(p.angle) * r, y: Math.sin(p.angle) * r }));
    });
    homes.push({ people, r: r + 16 });
  }
  return homes;
});

/** Couples who had an ancestor in common: {a, b, up, down, tops, path, probable}. `path` goes from one up to that ancestor and down to the other */
const relatedCouples = memo(who => {
  const all = everybody(who), found = [];
  const above = key => {
    const steps = new Map([[key, { up: 0, from: null }]]);
    for (const [k, { up }] of steps) for (const p of all.get(k).parents) if (!steps.has(p)) steps.set(p, { up: up + 1, from: k });
    return steps;
  };
  for (const [a, one] of all) if (one.parents.length) for (const b of one.partners) if (a < b && all.get(b).parents.length) {
    const mine = above(a), theirs = above(b), common = [...mine.keys()].filter(k => theirs.has(k)).sort((x, y) => mine.get(x).up + theirs.get(x).up - mine.get(y).up - theirs.get(y).up);
    if (!common.length) continue;
    const top = common[0], up = mine.get(top).up, down = theirs.get(top).up, climb = steps => { const way = []; for (let k = top; k !== null; k = steps.get(k).from) way.push(k); return way; };
    const path = [...climb(mine).reverse(), ...climb(theirs).slice(1)];
    found.push({ a, b, up, down, path, tops: common.filter(k => mine.get(k).up === up && theirs.get(k).up === down && (k === top || all.get(top).partners.includes(k))),
      probable: path.some(k => k !== top && PEOPLE.has(k) && person(k).parents === 'probable') });
  }
  return found;
});
/** Who they were to each other before the wedding */
const kinOfCouple = c => t(c.up === c.down && c.up >= 2 && c.up <= 4 ? 'kinCousins' + c.up : 'kinFar') + (c.probable ? ` (${t('kinProbable')})` : '');

/** Where each family goes, and the marriages between families. The marriages of the ancestors
    of the owner of the tree count first, then those of people with a card: one is `again` if its two families were already joined */
const everyoneMap = memo(who => memo(wide => {
  const all = everybody(who), homes = families(who).map(h => ({ ...h, people: h.people.map(p => ({ ...p })) })), home = new Map(homes.flatMap((h, i) => h.people.map(p => [p.key, i])));
  const joins = [], inside = new Set(homes.flatMap(h => h.people.filter(p => p.mate).map(p => p.key))), direct = ancestorsOf(who ?? DATA.settings.main);
  for (const [key, one] of all) for (const mate of one.partners) if (key < mate && (home.get(key) !== home.get(mate) || !(inside.has(key) || inside.has(mate)))) joins.push({ a: key, b: mate, from: home.get(key), to: home.get(mate) });
  const late = j => [j.a, j.b].reduce((sum, k) => sum + (direct.has(k) ? 0 : all.get(k).named ? 10 : 1), 0), group = homes.map((_, i) => i);
  for (const join of joins.sort((a, b) => late(a) - late(b))) {
    const [one, other] = [group[join.from], group[join.to]];
    join.again = one === other;
    group.forEach((g, i) => { if (g === other) group[i] = one; });
  }
  // The largest in the middle and the rest around; then some rounds of pushing and pulling
  const spots = homes.map(() => null), order = homes.map((_, i) => i).sort((a, b) => homes[b].r - homes[a].r);
  order.forEach((h, i) => { const a = i * 2.4, d = 60 * Math.sqrt(i); spots[h] = { x: Math.cos(a) * d * wide, y: Math.sin(a) * d }; });
  const ROUNDS = Math.max(60, Math.min(500, Math.round(2e7 / homes.length ** 2)));
  for (let round = 0; round < ROUNDS; round++) {
    const heat = 0.3 * (1 - round / ROUNDS) + 0.05;
    for (const { from, to } of joins) {
      const a = spots[from], b = spots[to], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, pull = (d - homes[from].r - homes[to].r - 26) / d * heat * 0.5;
      a.x += dx * pull; a.y += dy * pull; b.x -= dx * pull; b.y -= dy * pull;
    }
    for (const s of spots) { s.x *= 1 - 0.02 * heat / wide; s.y *= 1 - 0.02 * heat * wide; }
    for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) {
      const a = spots[i], b = spots[j], dx = b.x - a.x || 0.1, dy = b.y - a.y || 0.1, d = Math.hypot(dx, dy), lack = homes[i].r + homes[j].r + 14 - d;
      if (lack <= 0) continue;
      const share = homes[j].r / (homes[i].r + homes[j].r);
      a.x -= dx / d * lack * share; a.y -= dy / d * lack * share; b.x += dx / d * lack * (1 - share); b.y += dy / d * lack * (1 - share);
    }
  }
  // Each family turns so that who married into another one looks at it
  const at = new Map(), put = (h, turn) => homes[h].people.forEach(p => at.set(p.key, { x: spots[h].x + p.x * Math.cos(turn) - p.y * Math.sin(turn), y: spots[h].y + p.x * Math.sin(turn) + p.y * Math.cos(turn) }));
  homes.forEach((_, h) => put(h, 0));
  for (let round = 0; round < 3; round++) homes.forEach((_, h) => {
    const mine = joins.filter(j => j.from === h || j.to === h);
    if (!mine.length) return;
    const long = turn => { put(h, turn); return mine.reduce((sum, j) => sum + Math.hypot(at.get(j.a).x - at.get(j.b).x, at.get(j.a).y - at.get(j.b).y), 0); };
    const turns = Array.from({ length: 36 }, (_, i) => i * Math.PI / 18), sizes = turns.map(long);
    put(h, turns[sizes.indexOf(Math.min(...sizes))]);
  });
  const left = Math.min(...spots.map((s, h) => s.x - homes[h].r)) - 12, top = Math.min(...spots.map((s, h) => s.y - homes[h].r)) - 12;
  for (const spot of [...spots, ...at.values()]) { spot.x -= left; spot.y -= top; }
  return { homes: homes.map((h, i) => ({ r: h.r, people: h.people, ...spots[i] })), at, joins,
    w: Math.max(...spots.map((s, h) => s.x + homes[h].r)) + 12, h: Math.max(...spots.map((s, h) => s.y + homes[h].r)) + 12 };
}));

/** The drawing as SVG text. No names: they come out when somebody is touched */
function everyoneSvg(map, from, who) {
  const all = everybody(who), direct = ancestorsOf(from), out = [], n = v => v.toFixed(1), at = key => map.at.get(key);
  const color = key => (all.get(key).named ? '#a39b90' : colorOf(key));
  for (const home of map.homes) {
    const nearest = home.people.map(p => p.key).filter(k => direct.has(k)).sort((a, b) => direct.get(a).up - direct.get(b).up)[0];
    const first = nearest ?? home.people.map(p => p.key).find(k => !all.get(k).named), tint = first ? color(first) : OTHER_COLOR;
    out.push(`<circle cx="${n(home.x)}" cy="${n(home.y)}" r="${n(home.r)}" fill="${tint}" fill-opacity="${nearest ? 0.1 : 0.06}" stroke="${tint}" stroke-opacity="${nearest ? 0.45 : 0.22}"/>`);
  }
  const line = (a, b, style) => out.push(`<path d="M${n(at(a).x)} ${n(at(a).y)}L${n(at(b).x)} ${n(at(b).y)}" fill="none" ${style}/>`);
  for (const { key, up, mate } of map.homes.flatMap(h => h.people)) if (up) {
    const strong = direct.has(key) && direct.has(up);
    line(up, key, `stroke="${color(key)}" stroke-opacity="${strong ? 0.75 : 0.4}" stroke-width="${strong ? 1.6 : 1}"${mate ? ' stroke-dasharray="2 3"' : ''}`);
  }
  for (const j of map.joins) line(j.a, j.b, j.again ? 'stroke="#d99a00" stroke-width="3"' : `stroke="#6b6258" stroke-opacity="${direct.has(j.a) && direct.has(j.b) ? 0.85 : 0.45}" stroke-width="1.6"`);
  for (const c of relatedCouples(who)) out.push(`<path d="M${c.path.map(k => `${n(at(k).x)} ${n(at(k).y)}`).join('L')}" fill="none" stroke="#c22f2f" stroke-width="2.6" stroke-dasharray="7 4"/>`);
  for (const [key, one] of all) {
    const r = key === from ? 7.5 : direct.has(key) ? 5.6 : one.named ? 3.4 : 4.2;
    out.push(`<circle cx="${n(at(key).x)}" cy="${n(at(key).y)}" r="${r}" fill="${color(key)}" stroke="${direct.has(key) ? '#2a2521' : '#fff'}" stroke-width="${key === from ? 3 : direct.has(key) ? 1.3 : 0.8}"/>`);
  }
  return out.join('');
}

/** The drawing inside `stage`, with the name of whoever is under the mouse or the finger. On the home page it stays still, so that
    a finger or the wheel moves the page; `free` lets it be dragged and enlarged */
function everyoneStage(from, stage, who, free) {
  const map = everyoneMap(who)(isPhone() ? 0.75 : 1.5), all = everybody(who), title = who ? t('familyOf', { name: firstName(who) }) : t('everyoneTitle'), at = key => map.at.get(key);
  const sheet = el('div.sheet', { style: { width: map.w + 'px', height: map.h + 'px' }, html: `<svg width="${n1(map.w)}" height="${n1(map.h)}" viewBox="0 0 ${n1(map.w)} ${n1(map.h)}" role="img" aria-label="${escapeXml(title)}">${everyoneSvg(map, from, who)}<g class="near"></g></svg>` });
  const near = sheet.querySelector('.near'), tip = el('div.tip', { role: 'status', hidden: true });
  let view = { x: 0, y: 0, scale: 1 }, shown = null;
  const locate = () => {
    if (!shown) return;
    const spot = at(shown), x = view.x + spot.x * view.scale, y = view.y + spot.y * view.scale, half = tip.offsetWidth / 2 + 6;
    tip.style.left = Math.max(half, Math.min(stage.clientWidth - half, x)) + 'px';
    tip.style.top = (y > tip.offsetHeight + 22 ? y - tip.offsetHeight - 14 : y + 16) + 'px';
  };
  const mover = free && movable(stage, { most: 6, onmove: now => { view = now; locate(); } });
  const show = key => {
    if (key === shown) return;
    shown = key;
    tip.hidden = !key;
    stage.classList.toggle('found', Boolean(key));
    if (!key) { near.innerHTML = ''; return; }
    const one = all.get(key), kin = [...one.parents, ...one.partners, ...[...all].filter(([, x]) => x.parents.includes(key)).map(([k]) => k)], here = at(key);
    near.innerHTML = kin.map(k => `<path d="M${n1(here.x)} ${n1(here.y)}L${n1(at(k).x)} ${n1(at(k).y)}" stroke="#2a2521" stroke-width="2.2"/><circle cx="${n1(at(k).x)}" cy="${n1(at(k).y)}" r="6" fill="none" stroke="#2a2521" stroke-width="2"/>`).join('')
      + `<circle cx="${n1(here.x)}" cy="${n1(here.y)}" r="9.5" fill="none" stroke="#2a2521" stroke-width="3"/>`;
    const more = one.named ? t('namedOn', { name: fullName(one.card) }) : [relationText(key, from), lifeText(key)].filter(Boolean).join(' · ');
    tip.replaceChildren(el('strong', {}, one.name), ...(more ? [el('span', {}, more)] : []), ...(one.partners.length ? [el('span', {}, '⚭ ' + one.partners.map(k => all.get(k).name).join(', '))] : []),
      ...relatedCouples(who).filter(c => c.a === key || c.b === key).map(c => el('span', {}, `${firstWord(c.a)} ${t('and')} ${firstWord(c.b)}: ${kinOfCouple(c)}`)),
      el('a', { href: address({ card: one.card }), onclick: () => { if (!document.getElementById('over').hidden) closeOver(); } }, t('openCard')));
    locate();
  };
  const under = e => {
    const box = stage.getBoundingClientRect(), x = (e.clientX - box.left - view.x) / view.scale, y = (e.clientY - box.top - view.y) / view.scale;
    let best = null, least = (e.pointerType === 'mouse' ? 13 : 24) / view.scale;
    for (const [key, spot] of map.at) { const d = Math.hypot(spot.x - x, spot.y - y); if (d < least) { least = d; best = key; } }
    return best;
  };
  stage.append(sheet, tip);
  stage.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !e.buttons && !tip.contains(e.target)) show(under(e)); });
  stage.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') show(null); });
  stage.addEventListener('click', e => {
    if (tip.contains(e.target)) return;
    const key = under(e);
    if (key && key === shown && e.pointerType === 'mouse') tip.querySelector('a').click(); else show(key);
  });
  const fit = () => {
    const scale = Math.min(stage.clientWidth / map.w, stage.clientHeight / map.h, 2.2);
    if (free) { mover.show(map.w / 2, map.h / 2, scale); return; }
    view = { x: (stage.clientWidth - map.w * scale) / 2, y: (stage.clientHeight - map.h * scale) / 2, scale };
    sheet.style.transform = `translate(${view.x}px, ${view.y}px) scale(${scale})`;
  };
  if (free) { mover.content(map.w, map.h); requestAnimationFrame(fit); } else new ResizeObserver(fit).observe(stage);
  return { mover, map };
}
const firstWord = key => (PEOPLE.has(key) ? firstName(key) : everybody().get(key).name.split(' ')[0]);
const n1 = v => v.toFixed(1);

/** What the marks mean, and under it the couples who were relatives */
function crowdKey(id, map, who) {
  const all = everybody(who), related = relatedCouples(who), key = (mark, words) => el('li', {}, el('i.' + mark), words);
  return [el('ul.legend', {}, key('direct', t('legendDirect', { name: firstName(id) })), key('rest', t('legendRest')), [...all.values()].some(x => x.named) && key('named', t('legendNamed')),
    map.joins.length > 0 && key('join', t('legendJoin')), map.joins.some(j => j.again) && key('again', t('legendAgain')), related.length > 0 && key('kin', t('legendKin'))),
  related.length > 0 && el('ul.relatives', {}, related.map(c => el('li', {}, el('strong', {}, `${all.get(c.a).name} ${t('and')} ${all.get(c.b).name}`), `: ${kinOfCouple(c)}`,
    el('small', {}, t('kinCommon', { names: c.tops.map(k => all.get(k).name).join(` ${t('and')} `), a: c.up, b: c.down, x: firstWord(c.a), y: firstWord(c.b) })))))];
}
/** On the home page, the family of the chosen person; the button leads to everybody */
function everyoneBox(id) {
  const stage = el('div.stage.crowd.still'), { map } = everyoneStage(id, stage, id);
  if (isPhone()) stage.style.height = Math.min(innerHeight * 0.62, map.h / map.w * innerWidth + 20) + 'px';
  return el('section.everyone', {}, el('h2', {}, t('familyOf', { name: firstName(id) })), el('div.board', {}, stage, el('p.note', {}, t('everyoneNote'))), crowdKey(id, map, id),
    el('p.centred', {}, el('a.chip', { href: address({ view: 'everybody' }) }, t('seeEverybody'))));
}
/** The page with everybody in the tree, that can be dragged and enlarged */
function everybodyPage() {
  const id = state.focus, stage = el('div.stage.crowd'), { mover, map } = everyoneStage(id, stage, undefined, true);
  return el('div.everyone', {}, heading(t('everyoneTitle'), t('everyoneNote')), el('div.board', {}, stage, zoomButtons(mover)), crowdKey(id, map));
}
