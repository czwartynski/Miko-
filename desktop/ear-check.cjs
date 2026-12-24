// Sprawdza, czy w gotowym programie wczytuje się moduł rozumienia mowy. Użycie po zbudowaniu: npm run mowa
const { execFileSync } = require('node:child_process'), path = require('node:path'), out = path.join(__dirname, 'out');
const [exe, res] = { darwin: ['mac-universal/Miko.app/Contents/MacOS/Miko', 'mac-universal/Miko.app/Contents/Resources'], win32: ['win-unpacked/Miko.exe', 'win-unpacked/resources'], linux: ['linux-unpacked/miko', 'linux-unpacked/resources'] }[process.platform].map(p => path.join(out, p));
const code = `const a=process.argv[1];const s=require(a+'/node_modules/sherpa-onnx-node');require(a+'/node_modules/unbzip2-stream');if(typeof s.OfflineRecognizer!=='function')throw 1;console.log('mowa: dobrze',process.arch)`;
const run = (cmd, args) => execFileSync(cmd, args, { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: 'inherit' }), args = ['-e', code, path.join(res, 'app.asar')];
run(exe, args); if (process.platform === 'darwin') for (const arch of ['x64', 'arm64']) if (!require('node:fs').existsSync(path.join(res, `app.asar.unpacked/node_modules/sherpa-onnx-darwin-${arch}/sherpa-onnx.node`))) throw new Error(`Brakuje modułu mowy dla Maców ${arch}.`);
