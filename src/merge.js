// Łączenie danych z dwóch urządzeń. Czysta logika, bez sieci i bez zapisu, żeby dało się ją dokładnie sprawdzić.
// Wpis zdalny: { t: czas zmiany, v: wartość } albo { t, g: 1 } po usunięciu. meta trzyma to, co to urządzenie widziało ostatnio: { t, h } albo { t, g: 1 }.
// p przy wpisie: z jakich wersji powstał. u w meta: wysłane, ale jeszcze niewidziane na Dysku, więc zapis mógł przepaść.
export const hash = v => {
  const s = JSON.stringify(v); let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
};
const YEAR = 365 * 864e5;
export function merge(local, meta, remote, now = Date.now()) {
  const items = {}, next = {}, apply = [], losers = []; let push = false;
  for (const k of new Set([...Object.keys(local), ...Object.keys(meta), ...Object.keys(remote)])) {
    const m = meta[k], r = remote[k], has = Object.hasOwn(local, k), h = has ? hash(local[k]) : null;
    const takeRemote = () => { items[k] = r; next[k] = r.g ? { t: r.t, g: 1 } : { t: r.t, h: hash(r.v) }; if (has || !r.g) apply.push({ key: k, value: r.g ? null : r.v }); };
    const p = [...new Set([...(r?.p ?? []), r?.t, m?.t].filter(Boolean))].slice(-40);
    const takeLocal = t => { items[k] = has ? { t, p, v: local[k] } : { t, p, g: 1 }; next[k] = { t, ...(has ? { h } : { g: 1 }), u: 1, b: r?.t }; push = true; };
    if (has && r && !r.g && hash(r.v) === h) { items[k] = r; next[k] = { t: r.t, h }; continue; }
    if (!has && r?.g) { items[k] = r; next[k] = { t: r.t, g: 1 }; continue; }
    const unseen = m && r && r.t !== m.t && !r.p?.includes(m.t) && (r.p?.length ?? 0) < 40 || Boolean(m?.u && !r); // wspólny wpis nie zna mojej wersji
    const changed = has ? !m || Boolean(m.g) || m.h !== h || unseen : Boolean(m && (!m.g || unseen));
    const later = Math.max(now, (r?.t ?? 0) + 1, (m?.t ?? 0) + 1) + Math.random(), moved = r && r.t !== m?.t && r.t !== m?.b; // zmieniło się też na innym urządzeniu
    if (!changed) {
      if (!r) { if (m) takeLocal(m.t); } else if (!m || r.t > m.t) takeRemote(); else if (r.t < m.t) takeLocal(m.t); else { items[k] = r; next[k] = m; }
    } else if (!r || r.g) takeLocal(later); // edycja wygrywa z usunięciem
    else if (!has) { if (moved) takeRemote(); else takeLocal(later); }
    else if (!m) { losers.push({ key: k, value: local[k] }); takeRemote(); } // pierwsze połączenie: ważniejsze jest to, co już wspólne
    else { if (moved) losers.push({ key: k, value: r.v }); takeLocal(later); }
  }
  for (const k of Object.keys(items)) if (items[k].g && now - items[k].t > YEAR) { delete items[k]; delete next[k]; }
  return { items, meta: next, apply, losers, push };
}
