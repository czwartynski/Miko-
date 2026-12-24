// Skan dokumentu: szukanie kartki na zdjęciu, prostowanie, czyszczenie tła i zapis stron do PDF. Same obliczenia, bez AI, sieci i dodatkowych bibliotek.
// Rogi zawsze w kolejności: lewy górny, prawy górny, prawy dolny, lewy dolny, jako ułamki szerokości i wysokości.
export const FULL = [[0, 0], [1, 0], [1, 1], [0, 1]];
const gray = ({ data, width: w, height: h }) => { const g = new Uint8Array(w * h); for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (data[j] * 77 + data[j + 1] * 151 + data[j + 2] * 28) >> 8; return g; };
function soften(g, w, h) { const o = new Uint8Array(g); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { let s = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) s += g[(y + a) * w + x + b]; o[y * w + x] = s / 9; } return o; }
function otsu(g) { // próg między ciemnym i jasnym
  const hist = new Uint32Array(256); let all = 0, back = 0, n = 0, best = 0, cut = 128; for (const v of g) hist[v]++; for (let i = 0; i < 256; i++) all += i * hist[i];
  for (let i = 0; i < 256; i++) { n += hist[i]; if (!n) continue; if (n === g.length) break; back += i * hist[i]; const d = back / n - (all - back) / (g.length - n), v = n * (g.length - n) * d * d; if (v > best) { best = v; cut = i; } } return cut;
}
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
export const area = q => Math.abs(q.reduce((s, p, i) => { const n = q[(i + 1) % q.length]; return s + p[0] * n[1] - n[0] * p[1]; }, 0)) / 2;
export const convex = q => { const s = q.map((p, i) => Math.sign(cross(p, q[(i + 1) % 4], q[(i + 2) % 4]))); return s.every(x => x > 0) || s.every(x => x < 0); };
function hull(points) { const p = points.sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = l => { const o = []; for (const x of l) { while (o.length > 1 && cross(o.at(-2), o.at(-1), x) <= 0) o.pop(); o.push(x); } o.pop(); return o; }; return [...half(p), ...half(p.slice().reverse())]; }
// Otoczkę upraszczam do czterech boków: usuwam bok, którego przedłużenie sąsiadów dokłada najmniej pola.
function toQuad(h) {
  let q = h.slice(); const meet = (a, b, c, d) => { const x = [b[0] - a[0], b[1] - a[1]], y = [d[0] - c[0], d[1] - c[1]], k = x[0] * y[1] - x[1] * y[0]; if (Math.abs(k) < 1e-9) return null; const t = ((c[0] - a[0]) * y[1] - (c[1] - a[1]) * y[0]) / k; return t < 1 ? null : [a[0] + x[0] * t, a[1] + x[1] * t]; };
  while (q.length > 4) {
    let best = null; const n = q.length;
    for (let i = 0; i < n; i++) { const a = q[(i + n - 1) % n], b = q[i], c = q[(i + 1) % n], d = q[(i + 2) % n], m = meet(a, b, d, c); if (!m) continue; const cost = area([b, m, c]); if (!best || cost < best.cost) best = { i, m, cost }; }
    if (!best) return null; const j = (best.i + 1) % n; q[best.i] = best.m; q.splice(j, 1);
  }
  return q.length === 4 ? q : null;
}
export function order(q) { // ustawia rogi od lewego górnego, zgodnie z ruchem wskazówek
  const c = [q.reduce((s, p) => s + p[0], 0) / 4, q.reduce((s, p) => s + p[1], 0) / 4], r = q.slice().sort((a, b) => Math.atan2(a[1] - c[1], a[0] - c[0]) - Math.atan2(b[1] - c[1], b[0] - c[0])); let at = 0; r.forEach((p, i) => { if (p[0] + p[1] < r[at][0] + r[at][1]) at = i; }); return [0, 1, 2, 3].map(i => r[(at + i) % 4]);
}
// Zwraca rogi kartki albo null, gdy nie widać jej wyraźnie (wtedy zostaje całe zdjęcie i ręczne przesuwanie rogów).
export function findSheet(img) {
  const { width: w, height: h } = img, g = soften(gray(img), w, h), cut = otsu(g), seen = new Uint8Array(w * h), stack = new Int32Array(w * h); let best = null;
  for (let s = 0; s < g.length; s++) { // największy jasny obszar
    if (seen[s] || g[s] <= cut) continue; let top = 0, n = 0; const minX = new Int32Array(h).fill(w), maxX = new Int32Array(h).fill(-1); stack[top++] = s; seen[s] = 1;
    while (top) { const i = stack[--top], x = i % w, y = (i - x) / w; n++; if (x < minX[y]) minX[y] = x; if (x > maxX[y]) maxX[y] = x; for (const j of [x && i - 1, x < w - 1 && i + 1, y && i - w, y < h - 1 && i + w]) if (j !== false && j >= 0 && !seen[j] && g[j] > cut) { seen[j] = 1; stack[top++] = j; } }
    if (!best || n > best.n) best = { n, minX, maxX };
  }
  if (!best || best.n < w * h * 0.12) return null; const pts = []; for (let y = 0; y < h; y++) if (best.maxX[y] >= 0) pts.push([best.minX[y], y], [best.maxX[y] + 1, y], [best.minX[y], y + 1], [best.maxX[y] + 1, y + 1]);
  const shape = hull(pts), size = area(shape), q = toQuad(shape); if (!q || size > w * h * 0.985 || area(q) > size * 1.12 || best.n < size * 0.6) return null; // nie czworokąt albo jasne jest całe zdjęcie
  const ord = order(q), mx = ord.reduce((s, p) => s + p[0], 0) / 4, my = ord.reduce((s, p) => s + p[1], 0) / 4, out = ord.map(([x, y]) => [mx + (x - mx) * 0.993, my + (y - my) * 0.993]).map(([x, y]) => [Math.min(1, Math.max(0, x / w)), Math.min(1, Math.max(0, y / h))]); return convex(out) ? out : null;
}
export function homography(from, to) { // przekształcenie rzutowe 4 punktów, układ 8 równań
  const m = []; from.forEach(([x, y], i) => { const [u, v] = to[i]; m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); });
  for (let c = 0; c < 8; c++) { let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r; if (Math.abs(m[p][c]) < 1e-12) throw new Error('Rogi leżą w jednej linii. Przesuń je na rogi kartki.'); [m[c], m[p]] = [m[p], m[c]]; for (let r = 0; r < 8; r++) if (r !== c) { const k = m[r][c] / m[c][c]; for (let j = c; j < 9; j++) m[r][j] -= k * m[c][j]; } }
  return [...m.map((r, i) => r[8] / r[i]), 1];
}
export function sheetSize(corners, w, h, long = 2200) { // proporcje z boków; zbliżone do A4 zaokrąglam do A4
  const p = corners.map(([x, y]) => [x * w, y * h]), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), a = (len(p[0], p[1]) + len(p[3], p[2])) / 2, b = (len(p[0], p[3]) + len(p[1], p[2])) / 2; let k = b / a; const A4 = Math.SQRT2;
  if (k > 1.22 && k < 1.62) k = A4; else if (1 / k > 1.22 && 1 / k < 1.62) k = 1 / A4; const big = Math.min(long, Math.max(400, Math.round(Math.max(a, b) * 1.15))); return k >= 1 ? [Math.round(big / k), big] : [big, Math.round(big * k)];
}
export function straighten(img, corners, [W, H]) {
  const { data: s, width: w, height: h } = img, t = homography([[0, 0], [W, 0], [W, H], [0, H]], corners.map(([x, y]) => [x * w, y * h])), out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 4) {
    const X = x + 0.5, Y = y + 0.5, z = t[6] * X + t[7] * Y + 1, u = Math.min(w - 1.001, Math.max(0, (t[0] * X + t[1] * Y + t[2]) / z - 0.5)), v = Math.min(h - 1.001, Math.max(0, (t[3] * X + t[4] * Y + t[5]) / z - 0.5)), i = u | 0, j = v | 0, a = u - i, b = v - j, p = (j * w + i) * 4, q = p + w * 4;
    for (let c = 0; c < 3; c++) out[o + c] = (s[p + c] * (1 - a) + s[p + 4 + c] * a) * (1 - b) + (s[q + c] * (1 - a) + s[q + 4 + c] * a) * b; out[o + 3] = 255;
  }
  return { data: out, width: W, height: H };
}
// Czyszczenie: szacuję jasność papieru w kratkach i dzielę przez nią, więc znikają cienie, a papier robi się biały. mode: 'color', 'gray' albo 'photo' (bez zmian).
export function clean(img, mode = 'color') {
  if (mode === 'photo') return img; const { data: d, width: w, height: h } = img, step = Math.max(8, Math.round(Math.max(w, h) / 44)), cw = Math.ceil(w / step) + 1, ch = Math.ceil(h / step) + 1, bg = [0, 1, 2].map(() => new Float32Array(cw * ch));
  for (let gy = 0; gy < ch; gy++) for (let gx = 0; gx < cw; gx++) for (let c = 0; c < 3; c++) { // 90. percentyl: papier między literami
    const hist = new Uint32Array(256); let n = 0; for (let y = Math.max(0, (gy - 1) * step); y < Math.min(h, (gy + 1) * step); y += 2) for (let x = Math.max(0, (gx - 1) * step); x < Math.min(w, (gx + 1) * step); x += 2) { hist[d[(y * w + x) * 4 + c]]++; n++; }
    let left = n * 0.1, v = 255; while (v > 0 && (left -= hist[v]) > 0) v--; bg[c][gy * cw + gx] = n ? Math.max(v, 1) : 255;
  }
  const paper = bg.map(b => b.slice().sort()[Math.floor(b.length * 0.75)]);
  for (let c = 0; c < 3; c++) { const b = bg[c], o = new Float32Array(b); for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { let s = 0, n = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (y + i >= 0 && y + i < ch && x + j >= 0 && x + j < cw) { s += Math.max(o[(y + i) * cw + x + j], paper[c] * 0.45); n++; } b[y * cw + x] = s / n; } } // ciemnych zdjęć i pieczątek nie biorę za papier
  const curve = new Uint8ClampedArray(512); for (let i = 0; i < 512; i++) { const v = i / 255; curve[i] = 255 * Math.min(1, Math.max(0, (v - 0.12) / 0.8)); }
  for (let y = 0, o = 0; y < h; y++) { const fy = y / step, j = fy | 0, b = fy - j; for (let x = 0; x < w; x++, o += 4) { const fx = x / step, i = fx | 0, a = fx - i, k = j * cw + i; for (let c = 0; c < 3; c++) { const g = bg[c], v = (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + cw] * (1 - a) + g[k + cw + 1] * a) * b; d[o + c] = curve[Math.min(511, d[o + c] / v * 255 | 0)]; } if (mode === 'gray') d[o] = d[o + 1] = d[o + 2] = (d[o] * 77 + d[o + 1] * 151 + d[o + 2] * 28) >> 8; } }
  return img;
}
// PDF ze stron JPEG: [{ bytes, width, height }]. Strona o proporcjach A4 ma rozmiar A4, inna mieści się w A4.
export function toPdf(pages, title = '') {
  const enc = new TextEncoder(), parts = [], at = []; let size = 0; const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); size += b.length; }, obj = (n, body) => { at[n] = size; put(`${n} 0 obj\n`); for (const x of [body].flat()) put(x); put('\nendobj\n'); };
  put('%PDF-1.4\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10])); const n = pages.length, hex = `\ufeff${title}`.split('').map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join(''), now = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, `<< /Type /Pages /Count ${n} /Kids [${pages.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}] >>`); obj(3, `<< /Title <${hex}> /Producer (Miko) /CreationDate (D:${now}Z) >>`);
  pages.forEach(({ bytes, width, height }, i) => {
    const land = width > height, [mw, mh] = land ? [841.89, 595.28] : [595.28, 841.89], k = Math.min(mw / width, mh / height), W = (width * k).toFixed(2), H = (height * k).toFixed(2), draw = `q ${W} 0 0 ${H} 0 0 cm /Im Do Q`, id = 4 + i * 3;
    obj(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`);
    obj(id + 1, [`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`, bytes, '\nendstream']); obj(id + 2, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
  });
  const start = size, count = 4 + n * 3; put(`xref\n0 ${count}\n0000000000 65535 f \n${Array.from({ length: count - 1 }, (_, i) => `${String(at[i + 1]).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
