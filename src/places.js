// Dom i praca: { id: 'home' | 'work', address, lat?, lon? }. Adresy wpisuje użytkownik; do Map Google trafiają dopiero, gdy otworzy trasę. Bez AI.
import { store } from './settings.js';
export const PLACES = { home: { name: 'dom', to: 'do domu', of: 'domu' }, work: { name: 'praca', to: 'do pracy', of: 'pracy' } };
export const placeOf = id => store.get('places', []).find(p => p.id === id) ?? null;
export function putPlace(id, p) { // null usuwa
  const rest = store.get('places', []).filter(x => x.id !== id); if (!store.set('places', p ? [...rest, { id, ...p }] : rest)) throw new Error('Pamięć urządzenia jest pełna.');
}
export const pointOf = p => Number.isFinite(p?.lat) && Number.isFinite(p?.lon);
export const routeTo = p => `https://www.google.com/maps/dir/?api=1&destination=${p.address ? encodeURIComponent(p.address) : `${p.lat.toFixed(6)},${p.lon.toFixed(6)}`}`;
export function distance(a, b) { // kilometry w linii prostej
  const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x));
}
export const far = km => km < 1 ? `${Math.max(50, Math.round(km * 20) * 50)} m` : `${new Intl.NumberFormat('pl', { maximumFractionDigits: km < 10 ? 1 : 0 }).format(km)} km`;
