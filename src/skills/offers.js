// „Wysłałem ofertę Kowalskiemu”, „Kowalski przyjął ofertę”, „Które oferty czekają?”.
import { norm } from './util.js';
import { allOffers, findOffers, markOffer, offerName, offerNote, waitingOffers } from '../offers.js';
export default {
  name: 'oferty', local: true, direct: true, description: 'Stan ofert zapisanych w notatniku: list podaje oferty czekające na odpowiedź, mark zmienia stan (state sent, yes, no; who to klient lub temat).',
  inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['list', 'mark'] }, state: { type: 'string', enum: ['sent', 'yes', 'no'] }, who: { type: 'string' } }, required: ['action'], additionalProperties: false },
  match(raw) {
    const text = raw.normalize('NFC').replace(/[.!?]+$/, '').trim(), t = norm(text);
    if (/^(ktore |jakie |pokaz |moje )*oferty (czekaja|bez odpowiedzi|wyslane|w toku)( na odpowiedz)?$|^(jaki jest )?stan ofert$/.test(t)) return { action: 'list' };
    let m = text.match(/^(?:wysłał[ae]m|poszła) ofertę?(?:\s+(?:do|dla|na))?(?:\s+(.+))?$/iu) ?? text.match(/^(?:oznacz )?ofert[aęy](?:\s+(?:do|dla|na))?(?:\s+(.+?))?\s+(?:jako\s+)?(?:została\s+|jest\s+)?wysłan[aą]$/iu); if (m) return { action: 'mark', state: 'sent', who: m[1] ?? '' };
    m = text.match(/^(.+?)\s+(przyjął|przyjęła|zaakceptował|zaakceptowała|odrzucił|odrzuciła)\s+(?:moją\s+)?ofertę$/iu) ?? text.match(/^(?:oznacz )?ofert[aęy](?:\s+(?:do|dla|na))?(?:\s+(.+?))?\s+(?:jako\s+)?(?:została\s+|jest\s+)?(przyjęt[aą]|zaakceptowan[aą]|odrzucon[aą])$/iu);
    return m ? { action: 'mark', state: /^odrzuc/i.test(m[2]) ? 'no' : 'yes', who: m[1] ?? '' } : null;
  },
  async run({ action, state, who = '' }, ctx) {
    if (action === 'list') { const w = waitingOffers(); return { say: w.length ? `Na odpowiedź ${w.length === 1 ? 'czeka oferta' : 'czekają oferty'}: ${w.slice(0, 4).map(n => `${offerName(n)} (${offerNote(n)})`).join(', ')}.` : 'Żadna wysłana oferta nie czeka na odpowiedź.', data: allOffers().slice(0, 20).map(n => ({ oferta: offerName(n), stan: offerNote(n) })) }; }
    const hit = findOffers(who, state === 'sent' || !waitingOffers().length ? allOffers() : waitingOffers()); if (!hit.length) return { say: who ? `Nie mam w notatniku oferty: ${who}.` : 'Nie mam jeszcze żadnej oferty w notatniku.' };
    const set = async n => { let more = ''; try { await markOffer(n.id, state); if (state === 'sent') more = ' Za cztery dni przypomnę, żeby zapytać o decyzję.'; } catch (e) { console.warn(e); more = ` ${e.message}`; } return { say: `${offerName(n)}: ${{ sent: 'oznaczyłem jako wysłaną', yes: 'świetnie, oferta przyjęta', no: 'oznaczyłem jako odrzuconą' }[state]}.${more}`, ...(state === 'yes' ? { gesture: 'cheer' } : {}) }; };
    return hit.length === 1 ? set(hit[0]) : { say: 'Pasuje kilka ofert. O którą chodzi?', picks: hit.slice(0, 5).map(n => ({ label: offerName(n), run: () => set(n).then(r => ctx.reply(r)) })) };
  },
};
