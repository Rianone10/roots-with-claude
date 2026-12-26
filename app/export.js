/* Saving the tree: an image (PNG) or a page to print (PDF), with a preview that can be moved and enlarged. */

const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const blobOf = (canvas, type, quality) => new Promise((done, fail) => canvas.toBlob(b => (b ? done(b) : fail(new Error('no image'))), type, quality));
const bytesOf = async blob => new Uint8Array(await blob.arrayBuffer());

/** Phones give up with very large images, so theirs are smaller; the PDF has more detail, as it is made of pieces */
async function makePng(scene) {
  const most = matchMedia('(pointer: coarse)').matches ? 16e6 : 90e6;
  const scale = Math.min(3, Math.sqrt(most / (scene.w * scene.h)), 16000 / Math.max(scene.w, scene.h));
  const canvas = canvasOf(scene.w * scale, scene.h * scale);
  paint(canvas.getContext('2d'), scene, 0, 0, scale);
  return blobOf(canvas, 'image/png');
}

/** One page as large as the drawing (100 units are 4 cm, up to 5 m), made of JPEG tiles */
async function makePdf(scene, progress) {
  const TILE = 2400, scale = Math.min(3, Math.sqrt(260e6 / (scene.w * scene.h)));
  const point = Math.min(72 / 2.54 * 4 / 100, 14000 / Math.max(scene.w, scene.h)), W = scene.w * point, H = scene.h * point;
  const across = Math.ceil(scene.w * scale / TILE), down = Math.ceil(scene.h * scale / TILE);
  const encoder = new TextEncoder(), parts = [], starts = [];
  let length = 0;
  const write = piece => { const bytes = typeof piece === 'string' ? encoder.encode(piece) : piece; parts.push(bytes); length += bytes.length; };
  const object = (n, dictionary, stream) => {
    starts[n] = length;
    write(`${n} 0 obj\n<<${dictionary}${stream ? `/Length ${stream.length}` : ''}>>\n`);
    if (stream) { write('stream\n'); write(stream); write('\nendstream\n'); }
    write('endobj\n');
  };
  write('%PDF-1.5\n');
  const tiles = [], canvas = canvasOf(TILE, TILE), ctx = canvas.getContext('2d');
  for (let row = 0; row < down; row++) {
    for (let column = 0; column < across; column++) {
      canvas.width = Math.min(TILE, Math.ceil(scene.w * scale - column * TILE));
      canvas.height = Math.min(TILE, Math.ceil(scene.h * scale - row * TILE));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      paint(ctx, scene, column * TILE / scale, row * TILE / scale, scale);
      const jpeg = await bytesOf(await blobOf(canvas, 'image/jpeg', 0.92)), n = 5 + tiles.length;
      object(n, `/Type/XObject/Subtype/Image/Width ${canvas.width}/Height ${canvas.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode`, jpeg);
      const unit = point / scale;
      tiles.push({ n, w: canvas.width * unit, h: canvas.height * unit, x: column * TILE * unit, y: H - row * TILE * unit - canvas.height * unit });
      progress((tiles.length / (across * down)));
    }
  }
  const f = v => v.toFixed(3);
  object(4, '', encoder.encode(tiles.map(i => `q ${f(i.w)} 0 0 ${f(i.h)} ${f(i.x)} ${f(i.y)} cm /T${i.n} Do Q`).join('\n')));
  object(3, `/Type/Page/Parent 2 0 R/MediaBox[0 0 ${f(W)} ${f(H)}]/Contents 4 0 R/Resources<</XObject<<${tiles.map(i => `/T${i.n} ${i.n} 0 R`).join('')}>>>>`);
  object(2, '/Type/Pages/Kids[3 0 R]/Count 1');
  object(1, '/Type/Catalog/Pages 2 0 R');
  const table = length, count = 5 + tiles.length;
  write(`xref\n0 ${count}\n0000000000 65535 f \n${Array.from({ length: count - 1 }, (_, i) => `${String(starts[i + 1]).padStart(10, '0')} 00000 n \n`).join('')}`);
  write(`trailer\n<</Size ${count}/Root 1 0 R>>\nstartxref\n${table}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

/** Saves a file: with claude.ai's own way when the page lives there, or as a normal download. False if it cannot */
async function saveFile(name, blob) {
  if (window.claude?.use) {
    try {
      const downloads = await window.claude.use('downloads');
      if (!downloads) return false;
      await downloads.save({ filename: name, data: blob });
      return true;
    } catch (error) { if (error?.code === 'declined') return true; return false; }
  }
  const url = URL.createObjectURL(blob);
  el('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}

function openPoster(start = {}) {
  const choice = { side: start.side, siblings: start.siblings ?? true, poster: true }, focus = state.focus;
  let scene, busy = false;
  const status = el('p', { role: 'status' }), stage = el('div.stage'), chips = el('div.chips');
  const mover = movable(stage);
  const redraw = () => {
    scene = compose(focus, choice);
    stage.replaceChildren(el('div.sheet', { style: { width: scene.w + 'px', height: scene.h + 'px' }, html: `<svg width="${scene.w}" height="${scene.h}" viewBox="0 0 ${scene.w} ${scene.h}" role="img">${toSvg(scene)}</svg>` }));
    mover.content(scene.w, scene.h);
    mover.fit();
    const chip = (label, on, act) => el('button.chip', { type: 'button', 'aria-pressed': String(on), onclick: () => { act(); redraw(); } }, label);
    chips.replaceChildren(
      chip(t('all'), !choice.side, () => { choice.side = undefined; }),
      ...['father', 'mother'].filter(r => PEOPLE.has(person(focus)[r])).map(r => chip(t('side.' + r), choice.side === r, () => { choice.side = r; })),
      chip(t('siblings'), choice.siblings, () => { choice.siblings = !choice.siblings; }));
  };
  const save = async kind => {
    if (busy) return;
    busy = true;
    status.textContent = t('preparing');
    await new Promise(done => setTimeout(done, 30));
    try {
      const blob = kind === 'png' ? await makePng(scene) : await makePdf(scene, share => { status.textContent = t('preparing') + ' ' + percent(share); });
      const name = simple(fullName(focus)).replace(/[^a-z0-9]+/g, '-') + '.' + kind;
      if (await saveFile(name, blob)) status.textContent = t('saved');
      else if (kind === 'png') {
        status.textContent = '';
        const url = URL.createObjectURL(blob);
        const shown = el('div.shown', {}, el('p', {}, t('holdImage')), el('img', { src: url, alt: t('poster.title', { name: fullName(focus) }) }),
          el('button.round.close', { type: 'button', 'aria-label': t('close'), onclick: () => { shown.remove(); URL.revokeObjectURL(url); } }, '×'));
        frame.append(shown);
      } else status.textContent = t('cannotSave');
    } catch { status.textContent = t('cannotSave'); }
    busy = false;
  };
  const frame = el('div.poster', { role: 'dialog', 'aria-modal': 'true', 'aria-label': t('image') },
    el('div.poster-head', {}, chips, el('button.round.close', { type: 'button', 'aria-label': t('close'), onclick: closeOver }, '×')),
    stage,
    el('div.poster-foot', {}, status, el('button.button', { type: 'button', onclick: () => save('png') }, t('savePng')), el('button.button.main', { type: 'button', onclick: () => save('pdf') }, t('savePdf'))));
  showOver(frame);
  redraw();
}
