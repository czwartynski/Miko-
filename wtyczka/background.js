// Zaznaczony tekst z dowolnej strony: prawy przycisk myszy albo okienko wtyczki. Dostęp do strony tylko w chwili kliknięcia.
chrome.runtime.onInstalled.addListener(() => chrome.contextMenus.create({ id: 'miko', title: 'Pomóż z tekstem w Miko', contexts: ['selection'] }));
async function pass(tab, text) {
  if (!tab?.id) return;
  const target = { tabId: tab.id }; await chrome.scripting.executeScript({ target, files: ['send.js'] });
  await chrome.scripting.executeScript({ target, args: [text ?? null], func: t => mikoSend(t ?? String(getSelection())) });
}
chrome.contextMenus.onClicked.addListener((i, tab) => { pass(tab, i.selectionText?.includes('\n') ? i.selectionText : null).catch(console.warn); });
// Okienko wtyczki musi się najpierw zamknąć, bo schowek działa tylko na stronie, która jest na wierzchu.
chrome.runtime.onMessage.addListener((m, from) => { if (from.id === chrome.runtime.id && m?.pass) setTimeout(() => pass({ id: m.pass }).catch(console.warn), 300); });
