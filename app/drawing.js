/* The tree by generations as a drawing: first where everybody goes (`arrange`), then a list of simple shapes (`compose`)
   that can be shown in the page as SVG or painted on a canvas to save an image or a PDF. */

/* Card sizes, in units of the drawing */
const CARD = { w: 156, h: 122, gapX: 18, row: 196, margin: 28 };

/* --- Positions. A block is a group of people already placed: {items, lines, reach}; reach[row] = [left, right] occupied.
   `reach` is how much of the family: 'up' the person and the direct ancestors, 'down' the person and the descendants with
   their partners, 'all' everybody, brothers and sisters of each generation too.
   `up` is the generation: 0 that of the person, 1 that of the parents, -1 that of the children. */
function arrange(focus, { side, reach = 'all' } = {}) {
  const siblings = reach === 'all';
  const none = () => ({ items: [], lines: [], reach: new Map() });
  const move = (block, dx, up = 0) => ({
    items: block.items.map(i => ({ ...i, x: i.x + dx, up: i.up + up })),
    lines: block.lines.map(l => ({ ...l, x: l.x + dx, up: l.up + up, to: l.to.map(x => x + dx), pair: l.pair?.map(x => x + dx) })),
    reach: new Map([...block.reach].map(([row, [a, b]]) => [row + up, [a + dx, b + dx]])),
  });
  const join = (...blocks) => {
    const out = none();
    for (const b of blocks) {
      out.items.push(...b.items);
      out.lines.push(...b.lines);
      b.reach.forEach(([a, z], row) => { const r = out.reach.get(row); out.reach.set(row, r ? [Math.min(a, r[0]), Math.max(z, r[1])] : [a, z]); });
    }
    return out;
  };
  const link = line => ({ ...none(), lines: [{ to: [], ...line }] });
  /** How far apart two blocks must be so that no row overlaps */
  const apart = (left, right) => {
    let d = -Infinity;
    left.reach.forEach(([, z], row) => { const r = right.reach.get(row); if (r) d = Math.max(d, z - r[0] + 1); });
    return d;
  };
  const direct = new Set([...ancestorsOf(focus).keys()]), drawn = new Set(), beside = new Set();

  /** Someone with their partners beside and everybody who comes from them below, at x = 0 */
  const down = (id, role) => {
    const again = role !== 'focus' && (drawn.has(id) || direct.has(id));
    // Already there beside a partner: that couple is not drawn twice, only what is new
    const met = role !== 'focus' && beside.has(id), there = x => drawn.has(x) || beside.has(x) || direct.has(x);
    drawn.add(id);
    let block = { items: [{ id, x: 0, up: 0, role, again: again || met }], lines: [], reach: new Map([[0, [0, 0]]]) };
    if (again) return block;
    // The first partner to the right, the second to the left, and the rest further to the right
    const spots = [1, -1, 2, 3, 4, 5, 6, 7, 8, 9], partners = partnersOf(id).filter(x => !met || !there(x)).slice(0, spots.length), groups = [];
    const kids = childrenOf(id).filter(k => !met || !drawn.has(k));
    partners.forEach((other, i) => {
      const x = spots[i], pair = x < 0 ? [x, 0] : [x - 1, x];
      block = join(block, { items: [{ id: other, x, up: 0, role: role === 'side' ? 'side' : 'partner', again: drawn.has(other) || beside.has(other) || direct.has(other) }], lines: [{ x: (pair[0] + pair[1]) / 2, up: 0, to: [], pair }], reach: new Map([[0, [x, x]]]) });
      beside.add(other);
      groups.push({ x: (pair[0] + pair[1]) / 2, couple: true, kids: kids.filter(k => parentsOf(k).includes(other)) });
    });
    groups.push({ x: 0, couple: false, kids: kids.filter(k => !parentsOf(k).some(p => partners.includes(p))) });
    let below = null;
    groups.filter(g => g.kids.length).sort((a, b) => a.x - b.x).forEach((group, lane) => {
      let row = null;
      const heads = [];
      for (const kid of group.kids) {
        const one = down(kid, role === 'side' ? 'side' : 'down'), at = row ? Math.max(1, apart(row, one)) : 0;
        row = row ? join(row, move(one, at)) : one;
        heads.push(at);
      }
      const wanted = group.x - (heads[0] + heads.at(-1)) / 2, dx = below ? Math.max(wanted, apart(below, move(row, 0, -1))) : wanted;
      const placed = join(move(row, dx, -1), link({ x: group.x, up: 0, to: heads.map(h => h + dx), couple: group.couple, lane }));
      below = below ? join(below, placed) : placed;
    });
    return below ? join(block, below) : block;
  };

  /** Someone with their brothers and sisters on the outer side, so that a couple stays together, and everybody above */
  const above = (id, hand, depth, mate) => {
    const again = depth > 0 && drawn.has(id);
    let own = depth || side || reach === 'up' ? { items: [{ id, x: 0, up: 0, role: depth ? 'line' : 'focus', again }], lines: [], reach: new Map([[0, [0, 0]]]) } : down(id, 'focus');
    drawn.add(id);
    // The other marriages of an ancestor, before the brothers and sisters
    if (siblings && !again && depth) partnersOf(id).filter(x => x !== mate).forEach((other, i) => {
      const step = hand === 'right' ? 1 : -1, x = (i + 1) * step;
      own = join(own, { items: [{ id: other, x, up: 0, role: 'side', again: drawn.has(other) || beside.has(other) || direct.has(other) }], lines: [{ x: x - step / 2, up: 0, to: [], pair: [Math.min(x, x - step), Math.max(x, x - step)] }], reach: new Map([[0, [x, x]]]) });
      beside.add(other);
    });
    const heads = [0];
    if (siblings && !again) for (const other of siblingsOf(id).filter(x => !drawn.has(x) && !direct.has(x))[hand === 'left' ? 'reverse' : 'slice']()) {
      const one = down(other, 'side'), dx = hand === 'right' ? Math.max(1, apart(own, one)) : -Math.max(1, apart(one, own));
      own = join(own, move(one, dx));
      heads.push(dx);
    }
    const wanted = depth || !side ? ['father', 'mother'] : [side];
    const [father, mother] = ['father', 'mother'].map(r => (wanted.includes(r) && PEOPLE.has(person(id)[r]) && !again && depth < 40 ? person(id)[r] : null));
    if (!father && !mother) return own;
    const middle = (Math.min(...heads) + Math.max(...heads)) / 2;
    if (!father || !mother) {
      // Only one is known: straight above, unless the family of their brothers and sisters needs the room below
      const one = move(above(father ?? mother, father ? 'left' : 'right', depth + 1), 0, 1);
      const x = father ? Math.min(middle, -apart(one, own)) : Math.max(middle, apart(own, one));
      return join(own, move(one, x), link({ x, up: 1, to: heads }));
    }
    const a = move(above(father, 'left', depth + 1, mother), 0, 1), b = move(above(mother, 'right', depth + 1, father), 0, 1);
    // The children in the middle: neither side may come over them, nor over the other
    const half = Math.max(0.5, apart(a, b) / 2, apart(a, own) + middle, apart(own, b) - middle);
    return join(own, move(a, middle - half), move(b, middle + half), link({ x: middle, up: 1, to: heads, pair: [middle - half, middle + half], couple: true }));
  };
  const all = reach === 'down' ? down(focus, 'focus') : above(focus, 'left', 0), xs = all.items.map(i => i.x), ups = all.items.map(i => i.up);
  return { ...all, left: Math.min(...xs), right: Math.max(...xs), top: Math.max(...ups), bottom: Math.min(...ups) };
}

/* --- Shapes */
const FONT = '"Avenir Next", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif', SERIF = 'Georgia, "Times New Roman", serif';
const pen = document.createElement('canvas').getContext('2d');
const fontOf = s => `${s.bold ? 700 : 400} ${s.size}px ${s.serif ? SERIF : FONT}`;
function widthOf(text, style) { if (!pen) return text.length * style.size * 0.55; pen.font = fontOf(style); return pen.measureText(text).width; }
function wrap(text, style, max, most = 3) {
  const lines = [];
  // A word too long for the line is cut after its hyphens: Arrière-arrière-grands-parents
  const pieces = text.split(/\s+/).filter(Boolean).flatMap(word => (widthOf(word, style) > max ? word.split(/(?<=-)/) : [word]).map((s, i) => (i ? s : ' ' + s)));
  for (const piece of pieces) {
    const last = lines.at(-1);
    if (last !== undefined && widthOf(last + piece, style) <= max) lines[lines.length - 1] = last + piece;
    else lines.push(piece.trim());
  }
  if (lines.length > most) { lines.length = most; lines[most - 1] += '…'; }
  return lines;
}
const capital = text => text.charAt(0).toUpperCase() + text.slice(1);
const doubtLabel = d => t('doubt.' + d.kind) + (d.kind === 'record' ? '' : '?');

/** The row of the parents says who else is drawn in it (`items`): their brothers and sisters, and their cousins */
function generationName(up, focus, items = []) {
  if (up === 0) return firstName(focus);
  if (up === 1) {
    const side = items.filter(i => i.up === 1 && i.role === 'side').map(i => i.id), elders = parentsOf(focus).flatMap(parentsOf).flatMap(siblingsOf);
    if (side.some(x => parentsOf(x).some(p => elders.includes(p)))) return t('gen.up1cousins');
    if (parentsOf(focus).flatMap(siblingsOf).some(x => side.includes(x))) return t('gen.up1uncles');
  }
  return up > 0 ? (up <= 4 ? t('gen.up' + up) : t('gen.upMany', { n: up })) : up >= -3 ? t('gen.down' + -up) : t('gen.downMany', { n: -up });
}
function coverageText(row) {
  return `${t('known', { a: row.known, b: number(row.total) })} · ${percent(row.known / row.total)}` + (row.probable ? '\n' + t('probably', { n: row.probable }) : '');
}

/** The shapes of the tree of `focus`: {w, h, shapes, cards}; with `poster`, also a title, full dates and a legend */
function compose(focus, { side, reach, doubtsOnly, poster } = {}) {
  const plan = arrange(focus, { side, reach }), shapes = [], cards = [];
  const gutter = poster ? 236 : 0; // on the page, the names of the generations have their own column
  const width = gutter + (plan.right - plan.left + 1) * (CARD.w + CARD.gapX) + CARD.margin * 2;
  const rows = plan.top - plan.bottom + 1, k = poster ? Math.max(1, Math.min(2.4, width / 2600)) : 1;
  const w = Math.max(width, poster ? 1500 : 0), head = poster ? 190 * k : 0, foot = poster ? 90 * k : 0, h = head + rows * CARD.row + foot;
  const shift = (w - width) / 2;
  const X = x => gutter + CARD.margin + shift + (x - plan.left) * (CARD.w + CARD.gapX), Y = up => head + (plan.top - up) * CARD.row + 38;
  const mid = x => X(x) + CARD.w / 2;
  const box = (x, y, bw, bh, o) => shapes.push({ kind: 'box', x, y, w: bw, h: bh, ...o });
  const line = (points, o = {}) => shapes.push({ kind: 'line', points, color: '#8d8375', width: 2, ...o });
  const text = (value, x, y, o) => shapes.push({ kind: 'text', text: value, x, y, size: 13, color: '#2a2521', ...o });
  const known = new Map(coverage(focus, side).map(r => [r.up, r]));

  if (poster) box(0, 0, w, h, { fill: '#ffffff' });
  for (let up = plan.top; up >= plan.bottom; up--) {
    const y = head + (plan.top - up) * CARD.row;
    if ((plan.top - up) % 2 === 0) box(poster ? 0 : -4000, y, poster ? w : w + 8000, CARD.row, { fill: '#f3eee6' });
  }
  for (const l of plan.lines) {
    const y = Y(l.up);
    if (l.pair) for (const d of [-3, 3]) line([[X(l.pair[0]) + CARD.w, y + CARD.h / 2 + d], [X(l.pair[1]), y + CARD.h / 2 + d]]);
    if (!l.to.length) continue;
    const top = Y(l.up - 1), bar = top - 20 - Math.min(l.lane ?? 0, 4) * 8, x = mid(l.x);
    line([[x, l.couple ? y + CARD.h / 2 + 3 : y + CARD.h], [x, bar]]);
    line([[mid(Math.min(l.x, ...l.to)), bar], [mid(Math.max(l.x, ...l.to)), bar]]);
    l.to.forEach(c => line([[mid(c), bar], [mid(c), top]]));
  }
  for (const item of plan.items) {
    const p = person(item.id), x = X(item.x), y = Y(item.up), color = colorOf(item.id, focus), doubts = doubtsOf(item.id);
    const solid = item.role === 'line' || item.role === 'focus', ink = solid ? '#ffffff' : '#2a2521', faded = doubtsOnly && !doubts.length ? 0.22 : undefined;
    if (item.role === 'focus') box(x - 6, y - 6, CARD.w + 12, CARD.h + 12, { r: 15, stroke: '#2a2521', width: 3, fill: '#ffffff' });
    box(x, y, CARD.w, CARD.h, { r: 10, fill: solid ? color : '#ffffff', stroke: color, width: 2.5, opacity: faded });
    const max = CARD.w - 16, content = [];
    const put = (value, style, most) => wrap(value, style, max, most).forEach((s, i) => content.push({ s, style, step: style.size * (i ? 1.15 : 1.32) }));
    const relation = item.role === 'focus' ? '' : relationText(item.id, focus) + (item.again ? ' ↺' : '');
    const fill = scale => {
      content.length = 0;
      if (relation) put(capital(relation), { size: 11 * scale }, 2);
      put(p.name || '?', { size: 15 * scale, bold: true }, 5);
      if (p.surname) put(p.surname, { size: 14 * scale, bold: true }, 4);
      if (poster) {
        const fact = (sign, e) => { const s = [dateText(e?.date), e?.place].filter(Boolean).join(', '); if (s) put(`${sign} ${s}`, { size: 10.5 * scale }, 3); };
        fact('✶', p.birth);
        fact('†', p.death);
      } else {
        if (lifeText(item.id)) put(lifeText(item.id), { size: 11.5 * scale }, 1);
        if (p.birth?.place) put(p.birth.place, { size: 11 * scale }, 2);
      }
      return content.reduce((sum, c) => sum + c.step, 0);
    };
    const room = CARD.h - (doubts.length ? 26 : 12);
    let scale = 1;
    while (fill(scale) > room && scale > 0.5) scale -= 0.06;
    let cy = y + 6 + (room - content.reduce((sum, c) => sum + c.step, 0)) / 2;
    for (const c of content) {
      cy += c.step;
      const size = Math.min(c.style.size, c.style.size * max / widthOf(c.s, c.style));
      text(c.s, x + CARD.w / 2, cy - c.style.size * 0.25, { ...c.style, size, color: ink, anchor: 'middle', opacity: faded });
    }
    if (doubts.length) {
      const label = doubts.map(doubtLabel).join(' · '), style = { size: 10.5, bold: true };
      style.size = Math.min(10.5, 10.5 * (max - 10) / widthOf(label, style));
      const lw = widthOf(label, style) + 16;
      box(x + (CARD.w - lw) / 2, y + CARD.h - 13, lw, 20, { r: 10, fill: '#ffe9b8', stroke: '#c98a12', width: 1 });
      text(label, x + CARD.w / 2, y + CARD.h + 1, { ...style, color: '#6b4500', anchor: 'middle' });
    }
    cards.push({ id: item.id, x, y, label: [fullName(item.id), relation, lifeText(item.id)].filter(Boolean).join(', ') });
  }
  // The names of the generations; on the page they stay in sight while the drawing moves
  const labels = [];
  for (let up = plan.top; up >= plan.bottom; up--) {
    labels.push({ y: head + (plan.top - up) * CARD.row, name: capital(generationName(up, focus, plan.items)), known: known.has(up) ? coverageText(known.get(up)) : '' });
  }
  if (poster) {
    for (const l of labels) {
      const lines = wrap(l.name, { size: 18, serif: true, bold: true }, gutter - CARD.margin - 20, 3);
      lines.forEach((s, i) => text(s, CARD.margin, l.y + 62 + i * 22, { size: 18, serif: true, bold: true }));
      l.known.split('\n').forEach((s, i) => text(s, CARD.margin, l.y + 62 + lines.length * 22 + i * 17, { size: 12.5, color: '#5f574d' }));
    }
    const title = t(side ? 'poster.' + side : 'poster.title', { name: fullName(focus) }), style = { size: 58 * k, serif: true, bold: true };
    text(title, w / 2, 92 * k, { ...style, size: Math.min(style.size, style.size * (w - 80) / widthOf(title, style)), anchor: 'middle' });
    const first = Math.min(...plan.items.map(i => birthYear(i.id)).filter(Boolean));
    text(t('poster.sub', { n: new Set(plan.items.map(i => i.id)).size, g: rows }) + (Number.isFinite(first) ? ' · ' + t('poster.since', { year: first }) : ''),
      w / 2, 138 * k, { size: 24 * k, color: '#5f574d', anchor: 'middle' });
    text(t('poster.legend') + ' · ' + new Date().toLocaleDateString(language, { dateStyle: 'long' }), w / 2, h - 36 * k, { size: 17 * k, color: '#5f574d', anchor: 'middle' });
  }
  return { w, h, shapes, cards, labels };
}

/* --- The same shapes, as SVG or on a canvas */
function toSvg(scene) {
  const n = v => +v.toFixed(1);
  return scene.shapes.map(s => {
    const fade = s.opacity === undefined ? '' : ` opacity="${s.opacity}"`;
    if (s.kind === 'box') return `<rect x="${n(s.x)}" y="${n(s.y)}" width="${n(s.w)}" height="${n(s.h)}" rx="${s.r ?? 0}" fill="${s.fill ?? 'none'}"` + (s.stroke ? ` stroke="${s.stroke}" stroke-width="${s.width}"` : '') + fade + '/>';
    if (s.kind === 'line') return `<path d="M${s.points.map(p => p.map(n).join(' ')).join('L')}" fill="none" stroke="${s.color}" stroke-width="${s.width}"/>`;
    return `<text x="${n(s.x)}" y="${n(s.y)}" font-size="${n(s.size)}" fill="${s.color}"${s.bold ? ' font-weight="700"' : ''}${s.anchor ? ` text-anchor="${s.anchor}"` : ''}${fade}>${escapeXml(s.text)}</text>`;
  }).join('');
}
/** Paints the part of the scene that starts at (x, y), with `scale` pixels per unit */
function paint(ctx, scene, x, y, scale) {
  const view = [x, y, x + ctx.canvas.width / scale, y + ctx.canvas.height / scale];
  const outside = (a, b, c, d) => c < view[0] || a > view[2] || d < view[1] || b > view[3];
  ctx.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
  for (const s of scene.shapes) {
    ctx.globalAlpha = s.opacity ?? 1;
    if (s.kind === 'box') {
      if (outside(s.x - 5, s.y - 5, s.x + s.w + 5, s.y + s.h + 5)) continue;
      ctx.beginPath();
      if (s.r) ctx.roundRect(s.x, s.y, s.w, s.h, s.r); else ctx.rect(s.x, s.y, s.w, s.h);
      if (s.fill) { ctx.fillStyle = s.fill; ctx.fill(); }
      if (s.stroke) { ctx.strokeStyle = s.stroke; ctx.lineWidth = s.width; ctx.stroke(); }
    } else if (s.kind === 'line') {
      ctx.beginPath();
      s.points.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      ctx.strokeStyle = s.color; ctx.lineWidth = s.width; ctx.stroke();
    } else {
      ctx.font = fontOf(s); ctx.fillStyle = s.color; ctx.textAlign = s.anchor === 'middle' ? 'center' : 'left';
      ctx.fillText(s.text, s.x, s.y);
    }
  }
}
