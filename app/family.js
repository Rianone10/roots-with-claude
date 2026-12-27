/* Who is what to whom: relatives, how much of each generation is known, where someone comes from. Nothing is drawn here. */

const person = id => PEOPLE.get(id);
const fullName = id => { const p = person(id); return [p.name, p.surname].filter(Boolean).join(' ') || '?'; };
/** The other ways in which the family wrote the surname, from `spellings` in settings.json */
const spellingsOf = id => { const own = simple(person(id).surname || ''); return own ? (DATA.settings.spellings ?? []).filter(group => group.some(s => simple(s) === own)).flat().filter(s => simple(s) !== own) : []; };
const firstName = id => person(id).name || person(id).surname || '?';
const parentsOf = id => [person(id).father, person(id).mother].filter(x => PEOPLE.has(x));
const childrenById = new Map([...PEOPLE.keys()].map(id => [id, []]));
for (const id of PEOPLE.keys()) parentsOf(id).forEach(parent => childrenById.get(parent).push(id));
const birthYear = id => yearOf(person(id).birth?.date);
const deathYear = id => yearOf(person(id).death?.date);
const byAge = (a, b) => (birthYear(a) ?? 9999) - (birthYear(b) ?? 9999) || a.localeCompare(b);
for (const list of childrenById.values()) list.sort(byAge);
const childrenOf = id => childrenById.get(id);
const siblingsOf = id => [...new Set(parentsOf(id).flatMap(childrenOf))].filter(x => x !== id).sort(byAge);
const isHalf = (a, b) => ['father', 'mother'].some(role => person(a)[role] && person(b)[role] && person(a)[role] !== person(b)[role]);
const coupleOf = (a, b) => DATA.couples.find(c => c.pair.includes(a) && c.pair.includes(b));
const partnersOf = id => [...new Set([
  ...DATA.couples.filter(c => c.pair.includes(id)).map(c => c.pair.find(x => x !== id)),
  ...childrenOf(id).flatMap(parentsOf).filter(x => x !== id),
])].sort((a, b) => (yearOf(coupleOf(id, a)?.date) ?? 9999) - (yearOf(coupleOf(id, b)?.date) ?? 9999));

function lifeText(id) {
  const p = person(id), born = birthYear(id), died = deathYear(id);
  if (!born && !died) return p.death ? '†' : '';
  const about = date => (/^[~<>]/.test(date || '') ? '~' : '');
  return `${born ? about(p.birth.date) + born : '?'}–${died ? about(p.death.date) + died : p.death ? '?' : ''}`;
}

/** What is not certain of someone: their own doubts, and the ones that the link to their parents brings */
function doubtsOf(id) {
  const p = person(id), out = { ...p.doubts };
  if (parentsOf(id).length && p.parents === 'probable' && !('link' in out)) out.link = '';
  return Object.entries(out).map(([kind, reason]) => ({ kind, reason }));
}

/** Everybody above `id`, with how many generations up and whether every link on the way is certain */
const ancestorsOf = memo(id => {
  const found = new Map(), wave = [{ id, up: 0, sure: true }];
  while (wave.length) {
    const at = wave.shift(), known = found.get(at.id);
    if (known) { known.sure ||= at.sure; continue; }
    found.set(at.id, { up: at.up, sure: at.sure });
    parentsOf(at.id).forEach(p => wave.push({ id: p, up: at.up + 1, sure: at.sure && person(at.id).parents !== 'probable' }));
  }
  return found;
});
function memo(work) { const kept = new Map(); return id => { if (!kept.has(id)) kept.set(id, work(id)); return kept.get(id); }; }

/** The relation of everybody to `from`: Map of id to {up, down, half, through} by their closest common ancestor */
const relativesOf = memo(from => {
  const found = new Map();
  for (const [top, { up }] of [...ancestorsOf(from)].sort((a, b) => a[1].up - b[1].up)) {
    const wave = [[top, 0]];
    while (wave.length) {
      const [id, down] = wave.shift(), known = found.get(id);
      if (known && known.up + known.down <= up + down) continue;
      found.set(id, { up, down });
      childrenOf(id).forEach(child => wave.push([child, down + 1]));
    }
  }
  for (const id of [...found.keys()]) for (const other of partnersOf(id)) if (!found.has(other)) found.set(other, { through: id });
  return found;
});
function relationText(id, from) {
  const link = relativesOf(from).get(id), sex = person(id).sex === 'F' ? 'f' : person(id).sex === 'M' ? 'm' : 'x';
  const say = (key, values) => t(`kin.${key}.${sex}`, values);
  if (!link) return '';
  if (link.through) return link.through === from ? say('partner') : t('kin.partnerOf', { who: relationText(link.through, from), name: firstName(link.through) });
  const { up, down } = link;
  if (!up && !down) return '';
  if (!down) return up <= 4 ? say('up' + up) : t('kin.upMany', { n: up });
  if (!up) return down <= 3 ? say('down' + down) : t('kin.downMany', { n: down });
  if (up === 1 && down === 1) return say(isHalf(id, from) ? 'half' : 'sibling');
  if (down === 1) return up <= 3 ? say('uncle' + up) : say('siblingNamed', { name: firstName(siblingsOf(id).find(x => ancestorsOf(from).has(x))) });
  if (up === 1 && down <= 3) return down === 2 ? say('nephew') : say('grandnephew');
  if (up === 2 && down === 2) return say('cousin');
  const parent = parentsOf(id).find(p => { const l = relativesOf(from).get(p); return l && !l.through && l.down === down - 1; });
  return parent ? say('childNamed', { name: firstName(parent) }) : t('kin.relative');
}

/** For each generation above `id`: how many ancestors there were, how many are known and how many only probably */
function coverage(id, side) {
  const rows = [];
  let wave = [{ id, sure: true }];
  for (let up = 1; wave.length && up < 40; up++) {
    wave = wave.flatMap(at => ['father', 'mother'].filter(role => up > 1 || !side || role === side)
      .map(role => person(at.id)[role]).filter(x => PEOPLE.has(x))
      .map(x => ({ id: x, sure: at.sure && person(at.id).parents !== 'probable' })));
    if (wave.length) rows.push({ up, total: 2 ** (up - (side ? 1 : 0)), known: wave.filter(x => x.sure).length, probable: wave.filter(x => !x.sure).length });
  }
  return rows;
}

/** The couples of ancestors by generation, for the list. From the grandparents up there are two columns, the father's side on the left
   and the mother's on the right, and in each one the father's line always goes above the mother's. With one side chosen, the columns
   are those of that parent's own father and mother. An ancestor reached twice only goes up once */
function generations(focus, side) {
  const roles = ['father', 'mother'], known = id => (PEOPLE.has(id) ? id : null), split = side ? 3 : 2, rows = [], seen = new Set([focus]);
  let wave = [{ pair: roles.filter(role => !side || role === side).map(role => known(person(focus)[role])), column: 0 }];
  for (let up = 1; ; up++) {
    const next = [], here = [];
    for (const { pair, column } of wave) pair.forEach((x, i) => {
      if (!x || seen.has(x)) return;
      if (here.at(-1)?.pair !== pair) here.push({ pair, column });
      seen.add(x);
      next.push({ pair: roles.map(role => known(person(x)[role])), column: up === split - 1 ? i : column });
    });
    if (!here.length) return rows;
    rows.push({ up, columns: (up < split ? [0] : [0, 1]).map(c => here.filter(w => w.column === c).map(w => w.pair)) });
    wave = next;
  }
}

/** Which of the four grandparents of `focus` each ancestor comes through: 0 to 3; the parents take that of their father */
const linesOf = memo(focus => {
  const lines = new Map([[focus, 0]]);
  const climb = (id, line, depth) => {
    if (!PEOPLE.has(id) || lines.has(id)) return;
    lines.set(id, line);
    climb(person(id).father, line, depth + 1);
    climb(person(id).mother, depth === 1 ? line + 1 : line, depth + 1);
  };
  climb(person(focus).father, 0, 1);
  climb(person(focus).mother, 2, 1);
  return lines;
});
const LINE_COLORS = ['#2563a8', '#0f7b6c', '#b4491f', '#7b3f8c'], OTHER_COLOR = '#69736d';
/** The color of someone, seen from `focus`: that of the line where they or a brother or sister are */
function colorOf(id, focus) {
  const lines = linesOf(focus);
  const near = [id, ...siblingsOf(id), ...ancestorsOf(id).keys()].find(x => lines.has(x) && (x !== focus || id === focus));
  return near === undefined ? OTHER_COLOR : LINE_COLORS[lines.get(near)];
}

/* --- Origins: each parent counts for half; a line counts for the oldest birthplace known in it */
const regionOf = place => DATA.places[place]?.region;
function origins(id) {
  const shares = new Map();
  const add = (region, share, probable) => {
    const at = shares.get(region) ?? { region, share: 0, probable: 0 };
    at.share += share;
    if (probable && region) at.probable += share;
    shares.set(region, at);
  };
  // `last` is the closest region known below: that of a child is a hint, not a fact
  const climb = (who, share, last, probable, depth) => {
    const p = person(who), born = regionOf(p.birth?.place);
    const lived = born ?? DATA.couples.filter(c => c.pair.includes(who)).map(c => regionOf(c.place)).find(Boolean) ?? regionOf(p.death?.place);
    const here = born ? { region: born, guess: false } : lived ? { region: lived, guess: true } : last && { region: last.region, guess: true };
    for (const role of ['father', 'mother']) {
      if (PEOPLE.has(p[role]) && depth < 40) climb(p[role], share / 2, here, probable || p.parents === 'probable', depth + 1);
      else add(here?.region ?? null, share / 2, probable || here?.guess);
    }
  };
  climb(id, 1, null, false, 0);
  return [...shares.values()].sort((a, b) => (a.region === null) - (b.region === null) || b.share - a.share);
}

/* --- How long the ancestors lived */
