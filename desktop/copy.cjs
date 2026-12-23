// Kopiuje zbudowaną aplikację (../dist) do pakietu na komputer.
const fs = require('node:fs'), path = require('node:path');
const from = path.join(__dirname, '..', 'dist'), to = path.join(__dirname, 'app');
if (!fs.existsSync(path.join(from, 'index.html'))) throw new Error('Najpierw uruchom "npm run build" w głównym folderze.');
fs.rmSync(to, { recursive: true, force: true }); fs.cpSync(from, to, { recursive: true });
