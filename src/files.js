// Zapis pliku na każdej platformie: w telefonie okno systemowe, gdzie indziej zwykłe pobranie.
import { isNative, Assistant } from './native.js';
import { toBase64 } from './camera.js';
const STEP = 786432; // porcje podzielne przez 3, żeby base64 dało się skleić
export async function putFile(blob, name, action = 'save') { // save: wybierz miejsce, open: otwórz, share: wyślij
  if (!isNative) {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true;
  }
  for (let i = 0; i < Math.max(1, blob.size); i += STEP) await Assistant.fileWrite({ name, data: await toBase64(blob.slice(i, i + STEP)), append: i > 0 });
  return (await Assistant.fileOut({ name, mime: blob.type || 'application/octet-stream', action })).done;
}
