// Zajętość: czysta logika na liście wydarzeń { title, start, end, allDay, free }.
const ms = x => new Date(x).getTime();
export const busyAt = (events, from, to) => events.filter(e => !e.allDay && !e.free && ms(e.start) < to && ms(e.end) > from);
export function gaps(events, from, to, min = 30) {
  const out = []; let at = from;
  for (const e of busyAt(events, from, to).sort((a, b) => ms(a.start) - ms(b.start))) { if (ms(e.start) - at >= min * 6e4) out.push([at, ms(e.start)]); at = Math.max(at, ms(e.end)); }
  if (to - at >= min * 6e4) out.push([at, to]);
  return out;
}
// Propozycje terminów: dni robocze (albo jeden wskazany dzień), bez dni zajętych w całości. Zwraca początki w ms.
export function slots(events, { first, days, minutes, hours: [open, close], now, limit = 3 }) {
  const out = [], len = minutes * 6e4, half = 18e5;
  for (let i = 0; i < days && out.length < limit; i++) {
    const d = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i), at = h => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h).getTime(), key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (days > 1 && (d.getDay() === 0 || d.getDay() === 6)) continue;
    if (events.some(e => e.allDay && !e.free && e.start <= key && (e.end > key || e.start === key))) continue;
    const from = Math.max(at(open), now.getTime()); if (from >= at(close)) continue;
    const starts = gaps(events, from, at(close), minutes).map(([a, b]) => [Math.ceil(a / half) * half, b]).filter(([a, b]) => b - a >= len).map(([a]) => a);
    out.push(...starts.slice(0, days > 1 ? 1 : limit));
  }
  return out.slice(0, limit);
}
