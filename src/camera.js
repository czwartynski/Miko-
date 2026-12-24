// Podgląd z aparatu. Klatka jest pobierana dopiero w chwili zadania pytania i nigdzie nie zapisywana.
export function createCamera(video) {
  let stream = null, facing = 'environment';
  const stop = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; };
  return {
    get on() { return Boolean(stream); },
    async start() {
      stop();
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 960 } } });
      video.srcObject = stream; video.classList.toggle('mirror', facing === 'user');
      await video.play();
    },
    async flip() { facing = facing === 'user' ? 'environment' : 'user'; await this.start(); },
    stop,
    capture() { return stream && video.videoWidth ? toJpeg(video, video.videoWidth, video.videoHeight) : null; },
  };
}
// Zmniejsza obraz do 1024 px: wystarcza do opisu i tekstu, a wysyła się szybko.
function toJpeg(source, w, h, max = 1024) {
  const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d').drawImage(source, 0, 0, c.width, c.height);
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.82));
}
export async function fileToJpeg(file, max) {
  const url = URL.createObjectURL(file), img = new Image();
  try { img.src = url; await img.decode(); return await toJpeg(img, img.naturalWidth, img.naturalHeight, max); } finally { URL.revokeObjectURL(url); }
}
export const toBase64 = async blob => {
  const b = new Uint8Array(await blob.arrayBuffer()); let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
};
