// Okno „Skan do PDF”: zdjęcia z aparatu lub galerii, poprawianie rogów, kolejność stron i jeden plik. Zdjęcia są tylko w pamięci, do zamknięcia Mika albo „Zacznij od nowa”.
import { FULL, clean, convex, findSheet, sheetSize, straighten, toPdf } from './scan-image.js';
import { putFile } from './files.js';
import { isNative } from './native.js';
import { signedIn } from './account.js';
import { listScans, uploadScan } from './scan-drive.js';
import { localDate, plural } from './skills/util.js';
const $ = id => document.getElementById(id), el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }, MAX = 40;
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), pause = () => new Promise(r => setTimeout(r, 20));
async function load(file) { // do 2600 px na dłuższym boku: wystarcza na ostry druk, a mieści się w pamięci telefonu
  const url = URL.createObjectURL(file), img = new Image(); try { img.src = url; await img.decode(); const k = Math.min(1, 2600 / Math.max(img.naturalWidth, img.naturalHeight)), c = canvas(Math.round(img.naturalWidth * k), Math.round(img.naturalHeight * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.92)).then(blob => ({ blob, c })); } finally { URL.revokeObjectURL(url); }
}
const pixels = c => c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
function small(c, max = 420) { const k = Math.min(1, max / Math.max(c.width, c.height)), s = canvas(Math.round(c.width * k), Math.round(c.height * k)); const x = s.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, s.width, s.height); return s; }
async function render(p, mode) { // zdjęcie + rogi + obrót -> gotowa strona
  const img = await createImageBitmap(p.blob), c = canvas(img.width, img.height); c.getContext('2d').drawImage(img, 0, 0); img.close?.(); const size = sheetSize(p.corners, c.width, c.height), flat = clean(straighten(pixels(c), p.corners, size), mode); c.width = c.height = 0;
  let out = canvas(...size); out.getContext('2d').putImageData(new ImageData(flat.data, ...size), 0, 0);
  if (p.turn) { const t = p.turn % 2 ? canvas(size[1], size[0]) : canvas(...size), x = t.getContext('2d'); x.translate(t.width / 2, t.height / 2); x.rotate(p.turn * Math.PI / 2); x.drawImage(out, -size[0] / 2, -size[1] / 2); out = t; }
  const blob = await new Promise(ok => out.toBlob(ok, 'image/jpeg', 0.8)); if (p.view) URL.revokeObjectURL(p.view); p.view = URL.createObjectURL(blob); p.page = { bytes: new Uint8Array(await blob.arrayBuffer()), width: out.width, height: out.height }; out.width = out.height = 0;
}
export function createScan() {
  let pages = [], edit = null, busy = false; const info = t => { $('sc-info').textContent = t; }, mode = () => $('sc-mode').value;
  const drop = p => { if (p.view) URL.revokeObjectURL(p.view); URL.revokeObjectURL(p.photo); };
  const lock = on => { busy = on; for (const b of $('dlg-scan').querySelectorAll('button:not(.close), select')) b.disabled = on; };
  async function add(files) {
    if (busy || !files.length) return; lock(true); let lost = 0, bad = 0;
    for (const [i, f] of [...files].entries()) {
      if (pages.length >= MAX) { info(`W jednym pliku mieści się ${MAX} stron.`); break; } info(`Prostuję zdjęcie ${i + 1} z ${files.length}.`); await pause();
      try { const { blob, c } = await load(f), found = findSheet(pixels(small(c))); c.width = c.height = 0; if (!found) lost++; const p = { id: crypto.randomUUID(), blob, photo: URL.createObjectURL(blob), corners: (found ?? FULL).map(x => [...x]), turn: 0 }; await render(p, mode()); pages.push(p); list(); } catch (e) { console.warn(e); bad++; }
    }
    lock(false); list(); if (pages.length < MAX) info([bad && 'Nie umiem otworzyć części zdjęć.', lost && `${lost === 1 ? 'Na jednym zdjęciu nie widzę' : `Na ${lost} zdjęciach nie widzę`} wyraźnie brzegów kartki. Dotknij strony i ustaw rogi.`].filter(Boolean).join(' '));
  }
  function list() {
    $('sc-out').hidden = !pages.length; $('sc-count').textContent = pages.length ? `${pages.length} ${plural(pages.length, 'strona', 'strony', 'stron')}` : '';
    $('sc-list').replaceChildren(...pages.map((p, i) => {
      const img = el('img', { src: p.view, alt: '' }), open = el('button', { type: 'button', className: 'sheet', onclick: () => corners(p) }, img); open.setAttribute('aria-label', `Strona ${i + 1}, popraw rogi`);
      const b = (t, label, off, f) => { const x = el('button', { type: 'button', textContent: t, disabled: off || busy, onclick: f }); x.setAttribute('aria-label', `${label}: strona ${i + 1}`); return x; }, move = d => () => { [pages[i], pages[i + d]] = [pages[i + d], pages[i]]; list(); };
      return el('div', { className: 'leaf' }, open, el('small', { textContent: `${i + 1}` }), el('div', { className: 'tools' }, b('←', 'Wcześniej', i === 0, move(-1)), b('⟳', 'Obróć', false, async () => { p.turn = (p.turn + 1) % 4; await redo([p]); }), b('✕', 'Usuń', false, () => { drop(p); pages.splice(i, 1); list(); }), b('→', 'Później', i === pages.length - 1, move(1))));
    }));
  }
  async function redo(some) { lock(true); info('Poprawiam.'); await pause(); let bad = ''; for (const p of some) try { await render(p, mode()); await pause(); } catch (e) { console.warn(e); bad = e.message; } lock(false); info(bad); list(); }
  // ---- ręczne ustawianie rogów
  function corners(p) { edit = { p, c: p.corners.map(x => [...x]) }; $('sc-photo').src = p.photo; $('sc-main').hidden = true; $('sc-edit').hidden = false; $('sc-edit-info').textContent = ''; draw(); $('dlg-scan').scrollTop = 0; }
  function draw() { $('sc-line').setAttribute('points', edit.c.map(([x, y]) => `${x * 100},${y * 100}`).join(' ')); [...$('sc-frame').querySelectorAll('button')].forEach((b, i) => { b.style.left = `${edit.c[i][0] * 100}%`; b.style.top = `${edit.c[i][1] * 100}%`; }); }
  [...$('sc-frame').querySelectorAll('button')].forEach((b, i) => {
    const put = (x, y) => { edit.c[i] = [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))]; draw(); };
    b.onpointerdown = e => { b.setPointerCapture(e.pointerId); e.preventDefault(); b.focus(); }; b.onpointermove = e => { if (!b.hasPointerCapture(e.pointerId)) return; const r = $('sc-photo').getBoundingClientRect(); put((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); };
    b.onkeydown = e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); put(edit.c[i][0] + d[0] / 200, edit.c[i][1] + d[1] / 200); } };
  });
  const back = () => { edit = null; $('sc-edit').hidden = true; $('sc-main').hidden = false; };
  $('sc-all').onclick = () => { edit.c = FULL.map(x => [...x]); draw(); }; $('sc-back').onclick = back;
  $('sc-ok').onclick = () => { if (!convex(edit.c)) { $('sc-edit-info').textContent = 'Rogi się krzyżują. Ustaw je na rogach kartki.'; return; } const { p, c } = edit; p.corners = c; back(); redo([p]); };
  // ---- plik
  const name = () => `${($('sc-name').value.normalize('NFC').replace(/[^\p{L}\d ._-]+/gu, ' ').replace(/\s+/g, ' ').trim().replace(/\.pdf$/i, '').slice(0, 60).trim()) || 'Skan'}.pdf`;
  async function out(action) { if (!pages.length || busy) return; lock(true); info('Składam plik.'); await pause(); try { const f = name(), pdf = toPdf(pages.map(p => p.page), f.slice(0, -4)); if (action === 'drive') { info('Wysyłam na Dysk Google.'); await uploadScan(pdf, f); info(`Zapisane na Dysku Google: ${f}`); cloud(); lock(false); return list(); } const done = action === 'share' && !isNative ? await navigator.share({ files: [new File([pdf], f, { type: 'application/pdf' })] }).then(() => true) : await putFile(pdf, f, action); info(done && action === 'save' ? `Zapisane: ${f}` : ''); } catch (e) { if (e.name === 'AbortError') info(''); else { console.warn(e); info(e instanceof TypeError ? 'Nie mogę połączyć się z internetem. Plik możesz zapisać w urządzeniu.' : e.message); } } lock(false); list(); }
  async function cloud() { // skany zapisane na Dysku, także z innych urządzeń
    $('sc-drive').hidden = !signedIn(); if (!signedIn()) return $('sc-cloud').replaceChildren(); let all; try { all = await listScans(); } catch (e) { console.warn(e); return $('sc-cloud').replaceChildren(); }
    $('sc-cloud').replaceChildren(...(all.length ? [el('h3', { textContent: 'Na Dysku Google' })] : []), ...all.filter(f => /^https:\/\/[a-z]+\.google\.com\//.test(f.webViewLink ?? '')).map(f => el('p', {}, el('a', { href: f.webViewLink, target: '_blank', rel: 'noopener', textContent: f.name }))));
  }
  $('sc-drive').onclick = () => out('drive'); $('sc-save').onclick = () => out('save'); $('sc-share').onclick = () => out('share');
  $('sc-share').hidden = !isNative && !(() => { try { return navigator.canShare?.({ files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] }); } catch { return false; } })();
  $('sc-mode').onchange = () => redo(pages); $('sc-cam').onclick = () => $('sc-shot').click(); $('sc-gal').onclick = () => $('sc-pick').click(); for (const id of ['sc-shot', 'sc-pick']) $(id).onchange = async e => { const f = [...e.target.files]; e.target.value = ''; await add(f); };
  $('sc-cam').hidden = !isNative && !matchMedia('(pointer: coarse)').matches; $('sc-new').onclick = () => { pages.forEach(drop); pages = []; info(''); list(); };
  return { open() { back(); if (!pages.length) $('sc-name').value = `Skan ${localDate(new Date())}`; info(''); list(); cloud(); if (!$('dlg-scan').open) $('dlg-scan').showModal(); $('dlg-scan').scrollTop = 0; } };
}
