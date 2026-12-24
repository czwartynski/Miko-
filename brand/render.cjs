// Robi z postaci 3D przezroczyste obrazki głowy i popiersia: `node brand/render.cjs`. Potem uruchom `node brand/make.cjs`.
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), sharp = require('sharp');
(async () => {
  const vite = await (await import('vite')).createServer({ root: path.join(__dirname, '..'), server: { port: 4190 }, logLevel: 'error' }); await vite.listen();
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1400, height: 1400 } });
  p.on('pageerror', e => console.log(e.message));
  await p.route('**/src/android.js*', async r => { const x = await r.fetch(); let s = await x.text(); s = s.replace(/return \{\s*setState\(s\)/, 'return { _: { scene, camera, renderer, head, neck, torso, body, hips, pelvis, belt, heart, arms, legs, floor, cur, drawFace, open() { blink = 0; } }, setState(s)'); await r.fulfill({ response: x, body: s }); });
  await p.route('http://localhost:4190/brand-page', r => r.fulfill({ contentType: 'text/html', body: '<body style="margin:0;background:transparent"><canvas id=c style="width:1400px;height:1400px;display:block"></canvas>' }));
  await p.goto('http://localhost:4190/brand-page');
  for (const kind of ['glowa', 'popiersie']) {
    await p.evaluate(async kind => {
      window.a ??= (await import('/src/android.js')).createAndroid(document.getElementById('c')); const a = window.a, m = a._; await new Promise(r => setTimeout(r, 1200)); a.pause(true);
      const bust = kind === 'popiersie'; m.floor.visible = false; for (const l of Object.values(m.legs)) l.hip.visible = false;
      for (const x of [m.body, m.hips, m.pelvis, m.belt, m.heart, m.arms.L.shoulder, m.arms.R.shoulder]) x.visible = bust; for (const x of m.neck.children) if (x !== m.head) x.visible = bust; m.hips.visible = m.pelvis.visible = false;
      m.torso.position.y = -1.55; m.torso.rotation.set(0, 0, 0); m.head.rotation.set(0.03, bust ? 0.16 : -0.2, bust ? -0.06 : 0.05);
      Object.assign(m.cur, { eyeX: 0, eyeY: 0, eyeH: 1.12, eyeW: 1.12, brow: 0, happy: 0, smile: 1.15, open: 0, wide: 0.5 }); m.open(); m.drawFace(0);
      if (bust) { const R = m.arms.R; R.shoulder.rotation.set(-0.35, 0, -1.15); R.elbow.rotation.set(-0.5, 0, -1.55); R.fingers.forEach(([f, g]) => { f.rotation.z = g.rotation.z = 0.06; }); m.arms.L.shoulder.rotation.set(0, 0, 0.17); }
      m.camera.fov = 20; m.camera.aspect = 1; m.camera.position.set(0, bust ? -0.6 : -0.02, bust ? 6.6 : 4.6); m.camera.lookAt(0, bust ? -0.6 : 0.06, 0); m.camera.updateProjectionMatrix();
      m.renderer.setSize(1400, 1400, false); m.renderer.render(m.scene, m.camera); window.png = document.getElementById('c').toDataURL('image/png');
    }, kind);
    const raw = Buffer.from((await p.evaluate(() => window.png)).split(',')[1], 'base64'); await sharp(raw).trim({ threshold: 1 }).png({ compressionLevel: 9 }).toFile(path.join(__dirname, `${kind}.png`)); console.log(kind, await sharp(path.join(__dirname, `${kind}.png`)).metadata().then(m => [m.width, m.height]));
  }
  await b.close(); await vite.close();
})().catch(e => { console.error(e); process.exit(1); });
