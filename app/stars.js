/* The family of the chosen person as a constellation: each person is a star, joined to parents and partner. The chosen one is in the middle.
   First everybody gets a place around that person, each branch in its own slice; then some rounds of pushing and pulling. */

const starPlaces = memo(from => {
  const family = relativesOf(from), near = id => [...parentsOf(id), ...partnersOf(id), ...childrenOf(id)].filter(x => family.has(x));
  const steps = new Map([[from, 0]]), under = new Map(), order = [from];
  for (const id of order) for (const other of near(id)) if (!steps.has(other)) { steps.set(other, steps.get(id) + 1); under.set(id, [...(under.get(id) ?? []), other]); order.push(other); }
  const weight = new Map();
  for (const id of [...order].reverse()) weight.set(id, Math.max(1, (under.get(id) ?? []).reduce((sum, x) => sum + weight.get(x), 0)));
  const spots = new Map();
  const place = (id, start, end) => {
    const angle = (start + end) / 2, far = steps.get(id) * 70;
    spots.set(id, { x: Math.cos(angle) * far, y: Math.sin(angle) * far });
    let at = start;
    for (const next of under.get(id) ?? []) { const slice = (end - start) * weight.get(next) / weight.get(id); place(next, at, at + slice); at += slice; }
  };
  place(from, 0, 2 * Math.PI);
  const ids = [...spots.keys()], points = ids.map(id => spots.get(id)), index = new Map(ids.map((id, i) => [id, i])), ties = [];
  for (const id of ids) {
    for (const p of parentsOf(id)) if (index.has(p)) ties.push([index.get(p), index.get(id), 58]);
    for (const p of partnersOf(id)) if (id < p && index.has(p)) ties.push([index.get(id), index.get(p), 40]);
  }
  const rounds = Math.max(20, Math.min(260, Math.round(3e7 / ids.length ** 2)));
  for (let round = 0; round < rounds; round++) {
    const heat = 14 * (1 - round / rounds) + 0.5, push = points.map(() => [0, 0]);
    for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) {
      const dx = points[i].x - points[j].x || 0.01, dy = points[i].y - points[j].y || 0.01, d2 = dx * dx + dy * dy;
      if (d2 > 90000) continue;
      const force = 1500 / d2;
      push[i][0] += dx * force; push[i][1] += dy * force; push[j][0] -= dx * force; push[j][1] -= dy * force;
    }
    for (const [a, b, length] of ties) {
      const dx = points[b].x - points[a].x, dy = points[b].y - points[a].y, d = Math.hypot(dx, dy) || 1, pull = (d - length) / d * 0.35;
      push[a][0] += dx * pull; push[a][1] += dy * pull; push[b][0] -= dx * pull; push[b][1] -= dy * pull;
    }
    points.forEach((p, i) => { if (!i) return; const [x, y] = push[i], size = Math.hypot(x, y) || 1, step = Math.min(size, heat); p.x += x / size * step; p.y += y / size * step; });
  }
  return { spots, ties: ties.map(([a, b, length]) => ({ a: ids[a], b: ids[b], couple: length === 40 })) };
});

/** The drawing, `w` × `h`, as SVG text */
function starSky(from, w, h) {
  const { spots, ties } = starPlaces(from), all = [...spots.values()], xs = all.map(p => p.x), ys = all.map(p => p.y), edge = Math.min(70, w * 0.13);
  const fit = (list, size) => { const low = Math.min(...list), high = Math.max(...list), k = Math.min((size - 2 * edge) / (high - low || 1), 4); return v => size / 2 + (v - (low + high) / 2) * k; };
  const X = fit(xs, w), Y = fit(ys, h), direct = ancestorsOf(from), at = id => { const p = spots.get(id); return [X(p.x), Y(p.y)]; };
  const bright = id => direct.has(id), color = id => `color-mix(in srgb, ${colorOf(id, from)} 48%, white)`;
  const out = [];
  // Far stars, always in the same place
  let seed = 7;
  const chance = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < w * h / 5200; i++) out.push(`<circle cx="${(chance() * w).toFixed(1)}" cy="${(chance() * h).toFixed(1)}" r="${(0.4 + chance() * 0.7).toFixed(1)}" fill="#fff" opacity="${(0.12 + chance() * 0.3).toFixed(2)}"/>`);
  for (const { a, b, couple } of ties) {
    const [x1, y1] = at(a), [x2, y2] = at(b), strong = bright(a) && bright(b);
    out.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" style="stroke:${couple ? '#ffe3a3' : color(b)}" stroke-width="${strong ? 1.5 : 1}" opacity="${strong ? 0.65 : 0.35}"${couple ? ' stroke-dasharray="2 4"' : ''}/>`);
  }
  const order = [...spots.keys()].sort((a, b) => (b === from) - (a === from) || bright(b) - bright(a) || (direct.get(a)?.up ?? 99) - (direct.get(b)?.up ?? 99));
  const size = id => (id === from ? 9 : bright(id) ? Math.max(3.6, 7 - direct.get(id).up * 0.6) : 3.2), taken = order.map(id => { const [x, y] = at(id), r = size(id) + 1; return [x - r, y - r, x + r, y + r]; });
  for (const id of order) {
    const [x, y] = at(id), r = size(id), name = w < 500 ? firstName(id) : fullName(id), font = { size: id === from ? 15 : 11.5, bold: id === from }, long = widthOf(name, font) * 1.04;
    // The name goes below, above or to a side; with no room, it stays for whoever opens the star
    const places = [[x, y + r + font.size + 1, 'middle', x - long / 2], [x, y - r - 5, 'middle', x - long / 2], [x + r + 5, y + 4, 'start', x + r + 5], [x - r - 5, y + 4, 'end', x - r - 5 - long]];
    const free = places.find(([, ty, , left]) => left > 4 && left + long < w - 4 && ty < h - 4 && ty > font.size && !taken.some(t => t[0] < left + long + 3 && t[2] > left - 3 && t[1] < ty + 3 && t[3] > ty - font.size));
    if (free) taken.push([free[3], free[1] - font.size, free[3] + long, free[1] + 3]);
    out.push(`<a href="${escapeXml(address({ card: id }))}" aria-label="${escapeXml(fullName(id))}"><title>${escapeXml([fullName(id), lifeText(id)].filter(Boolean).join(' · '))}</title>`
      + `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${Math.max(12, r * 2.6).toFixed(1)}" style="fill:${color(id)}" opacity="${bright(id) ? 0.17 : 0.05}"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" style="fill:${id === from ? '#fff' : color(id)}" opacity="${bright(id) ? 1 : 0.75}"/>`
      + (free ? `<text x="${free[0].toFixed(1)}" y="${free[1].toFixed(1)}" text-anchor="${free[2]}" font-size="${font.size}"${font.bold ? ' font-weight="700"' : ''} fill="#fff" opacity="${bright(id) ? 0.95 : 0.65}">${escapeXml(name)}</text>` : '') + '</a>');
  }
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="group" aria-label="${escapeXml(t('stars'))}">${out.join('')}</svg>`;
}

function starsBox(id) {
  const w = Math.min(innerWidth, 1180) - (isPhone() ? 26 : 46), h = isPhone() ? Math.round(w * 1.15) : 600;
  return el('section.stars', {}, el('div.starhead', {}, el('h2', {}, t('stars')), el('button.chip', { type: 'button', onclick: () => openStars(id) }, t('enlarge'))),
    el('div', { html: starSky(id, w, h) }), el('p', {}, t('starsNote')));
}
function openStars(id) {
  const k = Math.max(1, Math.sqrt(starPlaces(id).spots.size / 60)), f = isPhone() ? 2 : 1, w = Math.round(innerWidth * f * k), h = Math.round(innerHeight * f * k);
  const stage = el('div.stage', {}, el('div.sheet', { style: { width: w + 'px', height: h + 'px' }, html: starSky(id, w, h) })), mover = movable(stage, { most: 4 });
  mover.content(w, h);
  showOver(el('div.viewer.night', { role: 'dialog', 'aria-modal': 'true', 'aria-label': t('stars') }, stage, zoomButtons(mover), el('button.round.close', { type: 'button', 'aria-label': t('close'), onclick: closeOver }, '×')));
  if (isPhone()) mover.show(w / 2, h / 2, 1); else mover.fit();
}
