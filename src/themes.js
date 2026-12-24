// Motywy: cztery kolorowe, ciemny i jasny. Kolory są w style.css pod :root[data-theme=…].
import { settings, saveSettings } from './settings.js';
import { desktop } from './native.js';
export const THEMES = [['', 'Zielono-żółty', '#12636a', '#f4b350'], ['ocean', 'Ocean', '#1f4fb0', '#ff8f6b'], ['sliwka', 'Śliwka', '#6a2f7c', '#ffb3a0'], ['malina', 'Malina', '#b32a4e', '#ffd07a'], ['ciemny', 'Ciemny', '#1b1f20', '#7fe6d6'], ['jasny', 'Jasny', '#ffffff', '#ffd98a']];
export function applyTheme() {
  const t = THEMES.find(x => x[0] === settings.theme) ?? THEMES[0];
  if (t[0]) document.documentElement.dataset.theme = t[0]; else delete document.documentElement.dataset.theme;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t[2]); desktop?.titleColor?.(t[0] === 'jasny' ? '#14292b' : '#fff6e6');
}
export function showThemes(box) {
  box.replaceChildren(...THEMES.map(([id, name, bg, dot]) => {
    const b = document.createElement('button'), i = document.createElement('i'); b.type = 'button'; b.setAttribute('aria-pressed', (settings.theme || '') === id);
    i.style.background = bg; i.style.setProperty('--dot', dot); b.append(i, name);
    b.onclick = () => { saveSettings({ theme: id }); applyTheme(); showThemes(box); box.querySelector('[aria-pressed=true]').focus(); };
    return b;
  }));
}
