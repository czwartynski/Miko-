// Wspólne dla poczty i menu: tekst idzie do schowka, a miko:// otwiera aplikację, która go stamtąd bierze. Nic nie trafia do sieci.
globalThis.mikoSend ??= async text => {
  const clean = String(text).replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 39000); if (!clean) return false;
  await navigator.clipboard.writeText(clean);
  const a = document.createElement('a'); a.href = 'miko://poczta'; a.target = '_blank'; a.rel = 'noopener'; // w tej samej karcie Gmail pytałby o opuszczenie strony
  document.documentElement.append(a); a.click(); a.remove(); return true;
};
