// Most do części natywnej (APK). W przeglądarce isNative = false i nic stąd nie działa.
import { Capacitor, CapacitorHttp, registerPlugin } from '@capacitor/core';
export const isNative = Capacitor.isNativePlatform();
export const Assistant = isNative ? registerPlugin('Assistant') : null;
// Aplikacja na Windows i Maca (desktop/): okno Electrona z małym mostem w preload.cjs.
export const desktop = globalThis.mikoDesktop ?? null;
export const readsFeeds = isNative || Boolean(desktop); // tu nie ma ograniczeń CORS
export async function nativeText(url) {
  if (desktop) return desktop.fetchText(url);
  const r = await CapacitorHttp.get({ url, responseType: 'text', connectTimeout: 8000, readTimeout: 8000 });
  if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
  return typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
}
