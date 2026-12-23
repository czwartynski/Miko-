import { norm } from './util.js';
import { addTopic, removeTopic, topics } from '../topics.js';
export default {
  name: 'moje_tematy', direct: true, local: true, online: true,
  description: 'Tematy wiadomości śledzone przez użytkownika.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  match(text) {
    const t = norm(text).replace(/[.]$/, '');
    if (/^(prosze )?(wyszukaj|szukaj|((pokaz|otworz)( mi)? )?(moje )?tematy|co nowego w (moich )?tematach|wyszukaj (moje )?tematy)$/.test(t)) return { action: 'open' };
    const add = text.match(/^(?:proszę\s+)?(?:śledź|dodaj)\s+temat\s*:?\s+(.+?)[.!]?$/iu); if (add) return { action: 'add', topic: add[1] };
    const del = text.match(/^(?:proszę\s+)?(?:usuń|skasuj)\s+temat\s*:?\s+(.+?)[.!]?$/iu); if (del) return { action: 'remove', topic: del[1] };
    const q = text.match(/^(?:proszę\s+)?(?:wyszukaj|szukaj|poszukaj)(?:\s+mi)?\s+(?:najciekawsz\S+\s+|najnowsz\S+\s+)?(?:wiadomości|informacji|informacje|newsów|newsy)\s+(?:o|na temat|z|ze|dla|dotycząc\S+)\s+(.+?)[.!?]?$/iu);
    return q ? { action: 'open', topic: q[1] } : null;
  },
  run({ action, topic }, ctx) {
    if (action === 'add') return { say: addTopic(topic) ? `Śledzę temat: ${topic}. Powiedz „wyszukaj”, a pokażę najnowsze wiadomości.` : 'Ten temat już śledzę.', gesture: 'nod' };
    if (action === 'remove') { const t = topics().find(x => norm(x) === norm(topic)); if (!t) return { say: 'Nie mam takiego tematu.' }; removeTopic(t); return { say: `Usunąłem temat: ${t}.` }; }
    ctx.openTopics?.(topic); return { say: topic ? `Szukam: ${topic}.` : topics().length ? 'Oto Twoje tematy.' : 'Dodaj pierwszy temat, a będę miał czego szukać.' };
  },
};
