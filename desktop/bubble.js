const main = document.querySelector('main'); main.append(T);
miko.onData(d => { for (const [k, v] of Object.entries(d.colors ?? {})) if (v) document.documentElement.style.setProperty(`--${k}`, v); });
new ResizeObserver(() => { if (!T.hidden) miko.size(main.offsetHeight); }).observe(main);
