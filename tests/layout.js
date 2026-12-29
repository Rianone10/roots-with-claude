/* Nobody may be missing from the drawing, nor cover another. Usage: node tests/layout.js out/tree.html (test_tree.py calls it) */
const fs = require('fs'), path = require('path'), vm = require('vm');
const html = fs.readFileSync(process.argv[2], 'utf8');
const text = id => new RegExp(`<script[^>]*id="${id}"[^>]*>([^]*?)</script>`).exec(html)[1];
const code = ['core.js', 'family.js', 'drawing.js', 'everyone.js'].map(f => fs.readFileSync(path.join(__dirname, '../app', f), 'utf8')).join('\n');
const page = { getElementById: id => ({ textContent: text(id) }), createElement: () => ({ getContext: () => null }) };
const { arrange, PEOPLE, relativesOf, ancestorsOf, childrenOf, partnersOf, generations, everybody, everyoneMap, relatedCouples } = vm.runInNewContext(code + '\n;({ arrange, PEOPLE, relativesOf, ancestorsOf, childrenOf, partnersOf, generations, everybody, everyoneMap, relatedCouples })', { document: page, localStorage: { getItem: () => null }, console });
const wrong = [];
for (const id of PEOPLE.keys()) {
  const cards = arrange(id).items, drawn = new Set(cards.map(c => c.id));
  for (const other of relativesOf(id).keys()) if (!drawn.has(other)) wrong.push(`${other} is missing from the tree of ${id}`);
  // Only ancestors, or only descendants: exactly those
  const { up, down } = Object.fromEntries(['up', 'down'].map(reach => [reach, new Set(arrange(id, { reach }).items.map(c => c.id))]));
  const same = (a, b) => a.size === b.size && [...a].every(x => b.has(x));
  if (!same(up, new Set(ancestorsOf(id).keys()))) wrong.push(`the direct ancestors of ${id} are not right`);
  const heirs = new Set([id]);
  for (const x of heirs) childrenOf(x).forEach(c => heirs.add(c));
  for (const x of [...heirs]) partnersOf(x).forEach(p => heirs.add(p));
  if (!same(down, heirs)) wrong.push(`the descendants of ${id} are not right`);
  // The list by generations: everybody once more, each on their side, the father's line above the mother's
  const parents = ['father', 'mother'].map(role => PEOPLE.get(id)[role]), listed = new Set([id]);
  let last = null;
  for (const { up, columns } of generations(id)) {
    columns.flat(2).filter(Boolean).forEach(x => listed.add(x));
    if (columns.length > 1) columns.forEach((pairs, c) => pairs.flat().filter(Boolean).forEach(x => {
      if (!PEOPLE.has(parents[c]) || !ancestorsOf(parents[c]).has(x)) wrong.push(`${x} is on the wrong side in the list of ${id}`);
    }));
    if (last) columns.forEach((pairs, c) => {
      const below = (last.length > 1 ? last[c] : [[last[0][0][c]]]).flat();
      const places = pairs.map(pair => below.findIndex(x => x && ['father', 'mother'].every((role, i) => !pair[i] || PEOPLE.get(x)[role] === pair[i])));
      if (places.some((p, i) => p < 0 || (i && p <= places[i - 1]))) wrong.push(`generation ${up} is out of order in the list of ${id}`);
    });
    last = columns;
  }
  if (!same(listed, up)) wrong.push(`the list by generations of ${id} lacks somebody`);
  const couples = new Map();
  for (const l of arrange(id).lines) if (l.pair && l.to.length === 0) {
    const pair = l.pair.map(x => cards.find(c => c.up === l.up && Math.abs(c.x - x) < 0.001)?.id).sort().join(' + ');
    couples.set(pair, (couples.get(pair) ?? 0) + 1);
  }
  for (const [pair, times] of couples) if (times > 1) wrong.push(`${pair} are drawn ${times} times in the tree of ${id}`);
  const rows = new Map();
  for (const c of cards) rows.set(c.up, [...(rows.get(c.up) ?? []), c.x]);
  for (const [up, xs] of rows) xs.sort((a, b) => a - b).forEach((x, i) => { if (i && x - xs[i - 1] < 0.999) wrong.push(`two cards overlap in row ${up} of the tree of ${id}`); });
}
// The drawing of the whole family: everybody once, without two dots in one place
const map = everyoneMap()(1.5), dots = [...map.at.values()];
if (map.at.size !== everybody().size || map.homes.reduce((sum, h) => sum + h.people.length, 0) !== everybody().size) wrong.push('the whole family lacks somebody, or has them twice');
dots.forEach((a, i) => { if (dots.slice(i + 1).some(b => Math.hypot(a.x - b.x, a.y - b.y) < 9)) wrong.push('two dots are in one place in the whole family'); });
// The family of each person: every relative and nobody from where the partners come from
for (const id of PEOPLE.keys()) {
  const cards = [...everybody(id).keys()].filter(k => PEOPLE.has(k)), kin = relativesOf(id);
  if (cards.length !== kin.size || cards.some(k => !kin.has(k)) || everyoneMap(id)(1.5).at.size !== everybody(id).size) wrong.push(`the family of ${id} is not right`);
}
for (const c of relatedCouples()) if (c.path[0] !== c.a || c.path.at(-1) !== c.b || c.path.length !== c.up + c.down + 1) wrong.push(`the way between ${c.a} and ${c.b} is not right`);
console.log(wrong.slice(0, 20).join('\n'));
if (process.argv[3] === 'count') console.log(`${everybody().size} people, ${relatedCouples().map(c => `${everybody().get(c.a).name} + ${everybody().get(c.b).name} ${c.up}-${c.down}`).join()}`);
process.exit(wrong.length ? 1 : 0);
