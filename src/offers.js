// Pilnowanie ofert: notatka z ofertą dostaje offer: { state: 'sent' | 'yes' | 'no', at, rem }. Przy „wysłana” Miko sam ustawia przypomnienie o zapytaniu klienta. Bez AI.
import { allNotes, setOffer, titleOf } from './notes-store.js';
import { addReminder, allReminders, removeReminder } from './reminders.js';
import { allClients } from './clients.js';
import { mentions } from './names.js';
import { addDays, plural } from './skills/util.js';
export const STATES = { '': 'robocza', sent: 'wysłana', yes: 'przyjęta', no: 'odrzucona' };
export const allOffers = () => allNotes().filter(n => n.kind === 'oferta').reverse();
export const waitingOffers = () => allOffers().filter(n => n.offer?.state === 'sent');
export const offerName = n => titleOf(n).replace(/^Oferta:?\s*/i, '') || 'bez tytułu';
export const offerNote = n => { const s = n.offer?.state; if (!s) return STATES['']; const d = Math.floor((addDays(new Date(), 0) - addDays(new Date(n.offer.at), 0)) / 864e5); return `${STATES[s]}${s === 'sent' ? d ? ` ${d} ${plural(d, 'dzień', 'dni', 'dni')} temu` : ' dziś' : ''}`; };
export async function markOffer(id, state, days = 4) {
  const n = allNotes().find(x => x.id === id); if (!n) throw new Error('Nie mam już tej oferty.');
  if (n.offer?.rem && allReminders().some(r => r.id === n.offer.rem)) await removeReminder(n.offer.rem);
  if (!state) return setOffer(id, null);
  const offer = { state, at: Date.now() }; setOffer(id, offer); // stan zapisuję najpierw, bo zgoda na powiadomienia może się nie udać
  if (state === 'sent') { const at = addDays(new Date(), days); at.setHours(9, 0, 0, 0); const client = allClients().find(c => c.id === n.client); setOffer(id, { ...offer, rem: (await addReminder({ at: at.getTime(), text: `Zapytaj o ofertę: ${offerName(n)}${client ? `, ${client.name}` : ''}`, noteId: id })).id }); }
}
export function findOffers(q, list = allOffers()) {
  if (!q) return list.slice(0, 1); const words = q.split(/\s+/).filter(w => w.length > 2);
  return list.filter(n => { const c = allClients().find(x => x.id === n.client), text = `${n.text} ${c?.name ?? ''}`; return words.length && (c && mentions(q, c.name) || words.every(w => mentions(text, w) || text.toLowerCase().includes(w.toLowerCase().slice(0, Math.max(4, w.length - 3))))); });
}
