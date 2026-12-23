// Oferta: rozpoznanie prośby i wyłuskanie gotowego tekstu z odpowiedzi AI.
import { norm } from './skills/util.js';
export const wantsOffer = text => { const t = norm(text).slice(0, 200); return /\b(zrob|napisz|przygotuj|przerob|stworz|uloz|sporzadz|zamien|wygeneruj)\w*\b.{0,60}\boferte\b/.test(t) && !/odpowiedz\w* na oferte|oferte pracy/.test(t); };
// Gotowa oferta zaczyna się linią "Oferta: tytuł". Pytanie o brakujące dane nie ma tej linii i nie trafia do notatnika.
export function extractOffer(text) { const m = text.match(/(?:^|\n)\s*(Oferta:[^\n]+\n[\s\S]+)$/); return m ? m[1].trim() : null; }
export const offerRequest = material => `Zrób ofertę z tego materiału:\n\n${material}`;
