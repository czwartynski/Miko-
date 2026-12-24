// Ikona Miko z jednego rysunku: `node brand/make.cjs`. Tworzy ikony PWA, Androida, komputera, widżetu i grafiki do sklepu Play.
const sharp = require('sharp'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), RES = path.join(ROOT, 'android/app/src/main/res'), OUT = path.join(__dirname, 'sklep-play');
const BG = '#0d4f54';
const defs = `<defs>
<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#12666a"/><stop offset="1" stop-color="#0a3d43"/></linearGradient>
<linearGradient id="sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffcf73"/><stop offset="1" stop-color="#f2a33a"/></linearGradient></defs>`;
const face = c => `<rect x="185" y="226" width="36" height="58" rx="18" fill="${c}"/><rect x="291" y="226" width="36" height="58" rx="18" fill="${c}"/><path d="M222 306q34 28 68 0" fill="none" stroke="${c}" stroke-width="13" stroke-linecap="round"/>`;
const mono = `<path fill="#fff" fill-rule="evenodd" d="M249 134v-22a21 21 0 1 1 14 0v24h33a112 112 0 0 1 112 78v0a27 27 0 0 1 24 27v50a27 27 0 0 1-24 27 112 112 0 0 1-112 80h-80a112 112 0 0 1-112-80 27 27 0 0 1-24-27v-50a27 27 0 0 1 24-27 112 112 0 0 1 112-80zM214 182a76 76 0 0 0-76 76v16a76 76 0 0 0 76 76h84a76 76 0 0 0 76-76v-16a76 76 0 0 0-76-76z"/>${face('#fff')}`;
const at = (s, k = 1, cx = 256, cy = 256) => `<g transform="translate(${cx} ${cy}) scale(${k}) translate(-256 -246)">${s}</g>`;
const svg = (body, w = 512, h = w) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs}${body}</svg>`);
// Obrazek postaci (1 = szerokość 512) ze środkiem w (cx, cy); powstaje w brand/render.cjs.
const pic = name => { const f = path.join(__dirname, `${name}.png`), b = fs.readFileSync(f); return { uri: `data:image/png;base64,${b.toString('base64')}`, k: b.readUInt32BE(20) / b.readUInt32BE(16) }; };
const G = pic('glowa'), P = pic('popiersie');
const put = (i, w, cx = 256, cy = 256) => `<image href="${i.uri}" x="${cx - w / 2}" y="${cy - w * i.k / 2}" width="${w}" height="${w * i.k}"/>`;
const scene = (k = 1) => `<rect width="512" height="512" fill="url(#bg)"/><circle cx="256" cy="256" r="${212 * k}" fill="url(#sun)"/>${put(G, 430 * k)}`;
const png = async (s, w, file, flat, h) => { fs.mkdirSync(path.dirname(file), { recursive: true }); let i = sharp(s, { density: 144, unlimited: true }).resize(w, h); if (flat) i = i.flatten({ background: BG }); await i.png({ compressionLevel: 9 }).toFile(file); };
(async () => {
  const cut = (shape, k) => svg(`<clipPath id="c">${shape}</clipPath><g clip-path="url(#c)">${scene(k)}</g>`);
  const full = svg(scene()), round = cut('<circle cx="256" cy="256" r="256"/>', .92), soft = cut('<rect width="512" height="512" rx="112"/>');
  const badge = svg(`<circle cx="256" cy="256" r="222" fill="url(#sun)"/>${put(G, 500)}`); // widżet: sama głowa na słońcu
  // Ikona adaptacyjna: telefon przycina ją do środkowego koła (66 ze 108), więc głowa musi się w nim zmieścić.
  const front = svg(`<circle cx="256" cy="256" r="142" fill="url(#sun)"/>${put(G, 288)}`), one = svg(at(mono, .62));
  await png(full, 512, path.join(ROOT, 'public/icon-512.png'), true); await png(full, 192, path.join(ROOT, 'public/icon-192.png'), true);
  await png(svg(scene(.82)), 512, path.join(ROOT, 'public/icon-mask-512.png'), true); // Android przycina ikonę PWA do koła
  for (const [d, k] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
    const f = n => path.join(RES, `mipmap-${d}/${n}.png`);
    await png(soft, 48 * k, f('ic_launcher')); await png(round, 48 * k, f('ic_launcher_round')); await png(front, 108 * k, f('ic_launcher_foreground')); await png(one, 108 * k, f('ic_launcher_mono'));
  }
  await png(badge, 384, path.join(RES, 'drawable-nodpi/miko_head.png')); await png(badge, 256, path.join(ROOT, 'desktop/miko-head.png'));
  await png(full, 512, path.join(OUT, 'ikona-512.png')); await png(svg(scene()), 1024, path.join(OUT, 'ikona-duza-1024.png'));
  // Baner robi przeglądarka, bo potrzebny jest krój pisma z aplikacji.
  const font = fs.readdirSync(path.join(ROOT, 'node_modules/@fontsource-variable/figtree/files')).filter(f => /latin(-ext)?-wght-normal/.test(f)).map(f => `@font-face{font-family:F;font-weight:300 900;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(ROOT, 'node_modules/@fontsource-variable/figtree/files', f)).toString('base64')});${/ext/.test(f) ? 'unicode-range:U+100-2AF' : 'unicode-range:U+0-FF'}}`).join('');
  const b = await require('playwright').chromium.launch(), p = await b.newPage({ viewport: { width: 1024, height: 500 } });
  await p.setContent(`<style>${font}body{margin:0;font-family:F}div{position:absolute;left:506px;top:128px;color:#fff}h1{font-size:120px;line-height:1.1;margin:0;font-weight:800;letter-spacing:-3px}p{margin:8px 0 0;font-size:35px;line-height:1.3;font-weight:500;color:#d3e6e4}</style>${svg(`<rect width="1024" height="500" fill="url(#bg)"/><circle cx="262" cy="250" r="196" fill="url(#sun)"/>${put(P, 372, 246, 296)}`, 1024, 500)}<div><h1>Miko</h1><p>Asystent, z którym<br>porozmawiasz po polsku</p></div>`);
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300); fs.mkdirSync(OUT, { recursive: true }); await p.screenshot({ path: path.join(OUT, 'baner-1024x500.png') }); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
