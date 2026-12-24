// Składa docs/Instrukcja-Miko.pdf z instrukcja.html i zrzutów. Użycie: node docs/instrukcja/make.cjs <folder ze zrzutami> [plik.pdf]
const { chromium } = require('playwright'), sharp = require('sharp'), fs = require('node:fs'), path = require('node:path');
(async () => {
  const dir = process.argv[2], out = process.argv[3] ?? path.join(__dirname, '../Instrukcja-Miko.pdf'), version = require('../../package.json').version;
  let html = fs.readFileSync(path.join(__dirname, 'instrukcja.html'), 'utf8').replaceAll('{{WERSJA}}', version);
  const font = fs.readdirSync(path.join(__dirname, '../../node_modules/@fontsource-variable/figtree/files')).filter(f => /latin(-ext)?-wght-normal\.woff2$/.test(f));
  html = html.replace('<style>', '<style>' + font.map(f => `@font-face{font-family:Figtree;font-weight:300 900;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, '../../node_modules/@fontsource-variable/figtree/files', f)).toString('base64')});unicode-range:${/ext/.test(f) ? 'U+0100-02AF,U+1E00-1EFF,U+20A0-20C0' : 'U+0000-00FF,U+2000-206F,U+20AC'}}`).join(''));
  for (const name of new Set([...html.matchAll(/src="([\w-]+\.png)"/g)].map(m => m[1]))) {
    const file = path.join(dir, name); if (!fs.existsSync(file)) throw new Error(`Brakuje zrzutu ${name}`);
    const img = sharp(file), alpha = (await img.stats()).isOpaque === false, buf = alpha ? await img.png({ palette: true }).toBuffer() : await img.jpeg({ quality: 84 }).toBuffer();
    html = html.replaceAll(`src="${name}"`, `alt="" src="data:image/${alpha ? 'png' : 'jpeg'};base64,${buf.toString('base64')}"`);
  }
  const b = await chromium.launch(), p = await b.newPage(); await p.setContent(html, { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready);
  await p.pdf({ path: out, preferCSSPageSize: true, printBackground: true, displayHeaderFooter: true, headerTemplate: '<i></i>', footerTemplate: `<div style="width:100%;font:8pt sans-serif;color:#526667;padding:0 17mm;display:flex;justify-content:space-between"><span>Miko ${version}</span><span class="pageNumber"></span></div>`, tagged: true, outline: true });
  await b.close(); console.log(out, Math.round(fs.statSync(out).size / 1024) + ' kB');
})().catch(e => { console.error(e.message); process.exit(1); });
