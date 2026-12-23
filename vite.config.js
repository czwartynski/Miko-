import { defineConfig } from 'vite';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

// Po zbudowaniu wpisuje listę plików do service workera, żeby aplikacja działała offline.
const offline = () => ({
  name: 'offline', apply: 'build',
  closeBundle() {
    const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
    const files = walk('dist').filter(f => !f.endsWith('sw.js') && !f.endsWith('.map'));
    const hash = createHash('sha256'); files.forEach(f => hash.update(f).update(readFileSync(f)));
    const list = ['./', ...files.map(f => './' + f.slice(5).replaceAll('\\', '/'))];
    writeFileSync('dist/sw.js', readFileSync('src/sw.js', 'utf8').replace('__VERSION__', hash.digest('hex').slice(0, 10)).replace('__FILES__', JSON.stringify(list)));
  },
});
export default defineConfig({ define: { __APP__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version) }, base: './', plugins: [offline()], build: { target: 'es2022', chunkSizeWarningLimit: 900 } });
