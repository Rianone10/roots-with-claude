/* Nobody may be missing from the drawing, nor cover another. Usage: node tests/layout.js out/tree.html (test_tree.py calls it) */
const fs = require('fs'), path = require('path'), vm = require('vm');
const html = fs.readFileSync(process.argv[2], 'utf8');
const text = id => new RegExp(`<script[^>]*id="${id}"[^>]*>([^]*?)</script>`).exec(html)[1];
const code = ['core.js', 'family.js', 'drawing.js'].map(f => fs.readFileSync(path.join(__dirname, '../app', f), 'utf8')).join('\n');
const page = { getElementById: id => ({ textContent: text(id) }), createElement: () => ({ getContext: () => null }) };
const { arrange, PEOPLE, relativesOf, ancestorsOf, childrenOf, partnersOf } = vm.runInNewContext(code + '\n;({ arrange, PEOPLE, relativesOf, ancestorsOf, childrenOf, partnersOf })', { document: page, localStorage: { getItem: () => null }, console });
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
console.log(wrong.slice(0, 20).join('\n'));
process.exit(wrong.length ? 1 : 0);
