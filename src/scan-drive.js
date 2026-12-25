// Skany na Dysku Google użytkownika, w folderze „Miko - skany”. Wysyłam tylko po naciśnięciu przycisku. Zakres drive.file: widzę wyłącznie pliki utworzone przez Mika.
import { drive } from './sync.js';
const Q = v => `appProperties has { key='miko' and value='${v}' } and trashed = false`;
const find = async (v, fields, n) => (await (await drive(`drive/v3/files?${new URLSearchParams({ q: Q(v), orderBy: 'createdTime desc', fields: `files(${fields})`, pageSize: String(n) })}`)).json()).files ?? [];
const JSONS = { 'Content-Type': 'application/json' };
async function folder() {
  return (await find('skany', 'id', 1))[0]?.id ?? (await (await drive('drive/v3/files?fields=id', { method: 'POST', headers: JSONS, body: JSON.stringify({ name: 'Miko - skany', mimeType: 'application/vnd.google-apps.folder', appProperties: { miko: 'skany' } }) })).json()).id;
}
export async function uploadScan(blob, name, kind = 'skan') {
  const mark = `miko${crypto.randomUUID()}`, meta = { name, mimeType: blob.type, parents: [await folder()], appProperties: { miko: kind } };
  const body = new Blob([`--${mark}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${mark}\r\nContent-Type: ${blob.type}\r\n\r\n`, blob, `\r\n--${mark}--`]);
  return (await drive('upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink', { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${mark}` }, body })).json();
}
export const listScans = () => find('skan', 'id,name,createdTime,webViewLink', 30);
