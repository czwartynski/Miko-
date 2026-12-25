// Android zbudowany w całości z kodu (bez plików modeli). Twarz to ekran:
// oczy i usta rysujemy na płótnie 2D i nakładamy na wygiętą szybkę.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MOVES } from './moves.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const HEAD = { a: 0.60, b: 0.50, c: 0.50, n: 2.6 };
const GLOW = { idle: '#7ff5e1', listening: '#ffd36b', thinking: '#c9b8ff', speaking: '#7ff5e1', error: '#ff8f78' };

// Punkt na powierzchni głowy (superelipsoida) w danym kierunku.
function headPoint(x, y, z, grow = 1) {
  const { a, b, c, n } = HEAD;
  const k = (Math.abs(x / a) ** n + Math.abs(y / b) ** n + Math.abs(z / c) ** n) ** (-1 / n);
  return new THREE.Vector3(x, y, z).multiplyScalar(k * grow);
}
// Punkt szybki: u, v w zakresie -1..1 (zaokrąglony prostokąt).
function visorPoint(u, v, grow = 1) {
  const yaw = u * 0.88, pitch = v * 0.60 - 0.03;
  return headPoint(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch), grow);
}
function squircle(t, n = 3.4) {
  const c = Math.cos(t), s = Math.sin(t);
  const k = (Math.abs(c) ** n + Math.abs(s) ** n) ** (-1 / n);
  return [c * k, s * k];
}
function visorGeometry() {
  const rings = 24, seg = 72, pos = [], uv = [], idx = [];
  for (let r = 0; r <= rings; r++) for (let i = 0; i <= seg; i++) {
    const [cu, cv] = squircle((i / seg) * Math.PI * 2);
    const u = cu * r / rings, v = cv * r / rings;
    pos.push(...visorPoint(u, v, 1.012));
    uv.push(u / 2 + 0.5, v / 2 + 0.5);
  }
  for (let r = 0; r < rings; r++) for (let i = 0; i < seg; i++) {
    const p = r * (seg + 1) + i, q = p + seg + 1;
    idx.push(p, q, p + 1, q, q + 1, p + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function createAndroid(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'default' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;

  const scene = new THREE.Scene();
  const reflect = () => { const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture; pmrem.dispose(); }; reflect(); // odbicia powstają na karcie graficznej, więc po oddaniu pamięci liczę je od nowa
  scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);

  const key = new THREE.DirectionalLight('#fff1dc', 2.3);
  key.position.set(-2.2, 3.4, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -3.4, near: 1, far: 12 });
  key.shadow.radius = 5; key.shadow.normalBias = 0.02;
  const rimL = new THREE.DirectionalLight('#ff8a66', 2.6); rimL.position.set(3, 1.2, -2.2);
  const rimR = new THREE.DirectionalLight('#7fe9dc', 2.0); rimR.position.set(-3, 1.5, -2.4);
  scene.add(key, rimL, rimR);

  const shell = new THREE.MeshPhysicalMaterial({ color: '#f6efe3', roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.22 });
  const accent = new THREE.MeshPhysicalMaterial({ color: '#ee6a48', roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const joint = new THREE.MeshStandardMaterial({ color: '#2b3336', roughness: 0.5, metalness: 0.55 });
  const glow = new THREE.MeshBasicMaterial({ color: GLOW.idle, toneMapped: false });

  const add = (parent, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = mat !== glow;
    parent.add(m);
    return m;
  };
  const group = (parent, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g;
  };

  // ---- tułów
  const root = group(scene);
  const torso = group(root, 0, -1.55, 0);
  const profile = [[0, 0], [0.2, 0.0], [0.29, 0.05], [0.335, 0.16], [0.375, 0.32], [0.42, 0.5], [0.445, 0.66], [0.43, 0.8], [0.36, 0.91], [0.24, 0.975], [0.13, 1.0], [0, 1.0]];
  const curve = new THREE.SplineCurve(profile.map(([x, y]) => new THREE.Vector2(x, y)));
  const body = add(torso, new THREE.LatheGeometry(curve.getPoints(60).map(p => new THREE.Vector2(Math.max(0, p.x), p.y)), 72), shell);
  body.scale.z = 0.76;
  const hips = add(torso, new THREE.SphereGeometry(0.27, 40, 24), joint, 0, -0.02, 0); hips.scale.set(1, 0.6, 0.78);
  const pelvis = add(torso, new THREE.SphereGeometry(0.33, 40, 24), shell, 0, -0.26, 0); pelvis.scale.set(1, 0.72, 0.8);
  const belt = add(torso, new THREE.TorusGeometry(0.352, 0.016, 14, 80), accent, 0, 0.215, 0);
  belt.rotation.x = Math.PI / 2; belt.scale.y = 0.77;
  // światełko na piersi
  const heart = group(torso, 0, 0.63, 0.33); heart.rotation.x = -0.05;
  const socket = add(heart, new THREE.CylinderGeometry(0.098, 0.098, 0.04, 48), joint); socket.rotation.x = Math.PI / 2;
  add(heart, new THREE.TorusGeometry(0.066, 0.013, 16, 56), glow, 0, 0, 0.022);
  const core = add(heart, new THREE.CircleGeometry(0.028, 32), glow, 0, 0, 0.024);

  // ---- szyja i głowa
  const neck = group(torso, 0, 0.97, 0);
  add(neck, new THREE.CylinderGeometry(0.1, 0.13, 0.2, 40), joint, 0, 0.05, 0);
  for (const y of [0.02, 0.07, 0.12]) {
    const r = add(neck, new THREE.TorusGeometry(0.112, 0.014, 12, 48), joint, 0, y, 0); r.rotation.x = Math.PI / 2;
  }
  const head = group(neck, 0, 0.16, 0);
  const skull = group(head, 0, 0.44, 0.02);
  const hg = new THREE.SphereGeometry(1, 96, 72);
  const p = hg.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = headPoint(p.getX(i), p.getY(i), p.getZ(i));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  hg.computeVertexNormals();
  add(skull, hg, shell);

  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 640; faceCanvas.height = 440;
  const ctx = faceCanvas.getContext('2d');
  const faceTex = new THREE.CanvasTexture(faceCanvas);
  faceTex.colorSpace = THREE.SRGBColorSpace;
  faceTex.anisotropy = 4;
  const visor = add(skull, visorGeometry(), new THREE.MeshPhysicalMaterial({
    color: '#0c1517', roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.32,
    emissive: '#ffffff', emissiveMap: faceTex, emissiveIntensity: 1.9, envMapIntensity: 0.45,
  }));
  visor.castShadow = false;
  const outline = [];
  for (let i = 0; i < 96; i++) outline.push(visorPoint(...squircle((i / 96) * Math.PI * 2), 1.008));
  add(skull, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outline, true), 192, 0.017, 12, true), joint);

  // uszy i antenki
  const antennas = [];
  for (const s of [-1, 1]) {
    const ear = group(skull, s * 0.585, -0.02, 0);
    ear.rotation.z = -s * Math.PI / 2;
    add(ear, new THREE.CylinderGeometry(0.135, 0.155, 0.09, 48), accent);
    add(ear, new THREE.CylinderGeometry(0.095, 0.1, 0.1, 48), shell, 0, 0.012, 0);
    const ring = add(ear, new THREE.TorusGeometry(0.06, 0.009, 12, 48), glow, 0, 0.064, 0); ring.rotation.x = Math.PI / 2;
    const ant = group(skull, s * 0.6, 0.1, 0); ant.rotation.z = -s * 0.22;
    add(ant, new THREE.CapsuleGeometry(0.012, 0.24, 6, 12), joint, 0, 0.12, 0);
    add(ant, new THREE.SphereGeometry(0.036, 24, 16), accent, 0, 0.27, 0);
    antennas.push(ant);
  }

  // ---- ręce
  function makeArm(s) {
    const shoulder = group(torso, s * 0.475, 0.75, 0);
    add(shoulder, new THREE.SphereGeometry(0.135, 40, 28), accent);
    add(shoulder, new THREE.CapsuleGeometry(0.075, 0.2, 10, 28), shell, 0, -0.21, 0);
    const elbow = group(shoulder, 0, -0.39, 0);
    add(elbow, new THREE.SphereGeometry(0.074, 28, 20), joint);
    const fore = add(elbow, new THREE.CapsuleGeometry(0.088, 0.17, 12, 32), shell, 0, -0.2, 0); fore.scale.set(1, 1, 0.95);
    const cuff = add(elbow, new THREE.TorusGeometry(0.079, 0.012, 12, 40), accent, 0, -0.29, 0); cuff.rotation.x = Math.PI / 2;
    const hand = group(elbow, 0, -0.365, 0); hand.scale.setScalar(1.35);
    add(hand, new THREE.SphereGeometry(0.05, 24, 16), joint);
    add(hand, new RoundedBoxGeometry(0.075, 0.13, 0.135, 6, 0.034), shell, 0, -0.09, 0);
    const fingers = [];
    for (let i = 0; i < 4; i++) {
      const f1 = group(hand, 0, -0.15, 0.048 - i * 0.032);
      add(f1, new THREE.CapsuleGeometry(0.018, 0.035, 6, 12), joint, 0, -0.022, 0);
      const f2 = group(f1, 0, -0.048, 0);
      add(f2, new THREE.CapsuleGeometry(0.0195, 0.032, 6, 12), shell, 0, -0.02, 0);
      fingers.push([f1, f2]);
    }
    const thumb = group(hand, -s * 0.012, -0.06, 0.062); thumb.rotation.x = -0.75;
    add(thumb, new THREE.CapsuleGeometry(0.018, 0.055, 6, 12), shell, 0, -0.035, 0);
    return { s, shoulder, elbow, hand, fingers };
  }
  const arms = { L: makeArm(1), R: makeArm(-1) };

  // ---- nogi
  function makeLeg(s) {
    const hip = group(root, s * 0.17, -1.93, 0);
    add(hip, new THREE.SphereGeometry(0.115, 36, 24), accent);
    add(hip, new THREE.CapsuleGeometry(0.088, 0.17, 10, 28), shell, 0, -0.19, 0);
    const knee = group(hip, 0, -0.36, 0);
    add(knee, new THREE.SphereGeometry(0.082, 28, 20), joint);
    add(knee, new THREE.CapsuleGeometry(0.098, 0.14, 12, 32), shell, 0, -0.2, 0);
    const cuff = add(knee, new THREE.TorusGeometry(0.09, 0.012, 12, 40), accent, 0, -0.285, 0); cuff.rotation.x = Math.PI / 2;
    const foot = group(knee, 0, -0.36, 0);
    add(foot, new THREE.SphereGeometry(0.062, 24, 16), joint);
    add(foot, new RoundedBoxGeometry(0.2, 0.12, 0.34, 8, 0.055), shell, 0, -0.06, 0.055);
    add(foot, new RoundedBoxGeometry(0.21, 0.04, 0.35, 6, 0.018), joint, 0, -0.115, 0.055);
    return { s, hip, knee, foot };
  }
  const legs = { lL: makeLeg(1), lR: makeLeg(-1) };
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48), new THREE.ShadowMaterial({ opacity: 0.28 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -2.785; floor.receiveShadow = true; scene.add(floor);

  // ---- stan i animacja
  let sleepy = false, lively = performance.now(), wakeUp = () => {};
  let accentGlow = null, state = 'idle', gesture = null, gestureT = 0, queue = [], asked = false, fullView = false, farUntil = 0, near = 6, wide = 10;
  let mouthTarget = { open: 0, wide: 0.5 };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cur = {};
  const damp = (k, target, rate, dt) => (cur[k] = THREE.MathUtils.damp(cur[k] ?? target, target, rate, dt));
  const glowColor = new THREE.Color(GLOW.idle), glowTarget = new THREE.Color();
  let blinkAt = 1.5, blink = 0, lookAt = 0, look = [0, 0], pointer = [0, 0], pointerUntil = 0;

  addEventListener('pointermove', e => {
    pointer = [(e.clientX / innerWidth) * 2 - 1, -((e.clientY / innerHeight) * 2 - 1)];
    pointerUntil = performance.now() + 1800; wakeUp();
  }, { passive: true });

  // Klepsydra zamiast oczu i ust: piasek przesypuje się przez 2,6 s, potem klepsydra się obraca.
  let waiting = false, waitFrom = 0;
  function drawGlass(t, color) {
    if (!waitFrom) waitFrom = t; const p = (t - waitFrom) % 3.2, run = Math.min(1, p / 2.6), spin = p > 2.6 && !reduced ? (p - 2.6) / 0.6 : 0, H = 128, W = 84, neck = 9;
    ctx.save(); ctx.translate(320, 220); ctx.rotate(Math.PI * spin * spin * (3 - 2 * spin)); ctx.lineWidth = 15;
    const glass = () => { ctx.beginPath(); ctx.moveTo(-W, -H); ctx.bezierCurveTo(-W, -H * 0.42, -neck, -H * 0.3, -neck, 0); ctx.bezierCurveTo(-neck, H * 0.3, -W, H * 0.42, -W, H); ctx.lineTo(W, H); ctx.bezierCurveTo(W, H * 0.42, neck, H * 0.3, neck, 0); ctx.bezierCurveTo(neck, -H * 0.3, W, -H * 0.42, W, -H); ctx.closePath(); };
    ctx.save(); glass(); ctx.clip(); ctx.shadowBlur = 0; ctx.fillStyle = '#ffd36b'; const top = -H * 0.72 * (1 - run); ctx.fillRect(-W, top, 2 * W, -top); const heap = H * 0.72 * run; ctx.beginPath(); ctx.moveTo(-W * 1.5, H); ctx.quadraticCurveTo(0, H - heap * 1.9, W * 1.5, H); ctx.fill(); if (run < 1) ctx.fillRect(-4, 0, 8, H); ctx.restore();
    glass(); ctx.stroke(); ctx.lineWidth = 20; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-W - 14, s * H); ctx.lineTo(W + 14, s * H); ctx.stroke(); } ctx.restore();
  }
  function drawLens(t) { // lupa, która rozgląda się po ekranie
    const a = reduced ? 0 : t * 2.1; ctx.save(); ctx.translate(300 + Math.cos(a) * 64, 196 + Math.sin(a * 2) * 26); ctx.lineWidth = 19; ctx.beginPath(); ctx.arc(0, 0, 76, 0, 7); ctx.stroke();
    ctx.lineWidth = 30; ctx.beginPath(); ctx.moveTo(64, 64); ctx.lineTo(128, 128); ctx.stroke(); ctx.strokeStyle = '#ffd36b'; ctx.lineWidth = 12; ctx.shadowBlur = 0; ctx.beginPath(); ctx.arc(0, 0, 46, Math.PI, Math.PI * 1.5); ctx.stroke(); ctx.restore();
  }
  function drawFace(t) {
    const W = 640, H = 440, color = '#' + glowColor.getHexString();
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.shadowColor = color; ctx.shadowBlur = 22;
    ctx.lineCap = ctx.lineJoin = 'round';
    if (waiting) { if (waiting === 'lupa') drawLens(t); else drawGlass(t, color); faceTex.needsUpdate = true; return; }
    const ex = cur.eyeX * 26, ey = -cur.eyeY * 20;
    for (const s of [-1, 1]) {
      const x = W / 2 + s * 118 + ex, y = 178 + ey;
      const h = Math.max(7, 104 * cur.eyeH * (1 - blink)), w = 72 * cur.eyeW;
      if (cur.happy > 0.55 && blink < 0.5) { // uśmiechnięte oczy ^ ^
        ctx.lineWidth = 19; ctx.beginPath(); ctx.arc(x, y + 24, 38, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, Math.min(w, h) / 2); ctx.fill();
        if (h > 40) {
          ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(255,255,255,.92)';
          ctx.beginPath(); ctx.arc(x + 13, y - h * 0.22, 10, 0, 7); ctx.fill();
          ctx.fillStyle = color; ctx.shadowBlur = 22;
        }
      }
      // brwi: pokazują zaciekawienie i namysł
      ctx.globalAlpha = Math.min(1, cur.brow); ctx.lineWidth = 9;
      if (cur.brow > 0.05) {
        const by = y - 82 - cur.brow * 8 - (s > 0 ? cur.browTilt * 14 : 0);
        ctx.beginPath(); ctx.moveTo(x - 27, by + 5); ctx.quadraticCurveTo(x, by - 9, x + 27, by + 5); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    // rumieńce
    ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(255,122,92,.42)';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(W / 2 + s * 205, 262, 27, 14, 0, 0, 7); ctx.fill(); }
    // usta
    const mx = W / 2 + ex * 0.45, my = 304 + ey * 0.4;
    ctx.fillStyle = color; ctx.shadowBlur = 18;
    const open = cur.open, wide = cur.wide;
    if (open > 0.07) {
      const w = 34 + wide * 74, h = 10 + open * 66;
      const up = h * (0.28 + 0.3 * (1 - wide)), dn = h - up;
      ctx.beginPath(); ctx.moveTo(mx - w / 2, my);
      ctx.bezierCurveTo(mx - w * 0.42, my - up * 1.25, mx + w * 0.42, my - up * 1.25, mx + w / 2, my);
      ctx.bezierCurveTo(mx + w * 0.44, my + dn * 1.33, mx - w * 0.44, my + dn * 1.33, mx - w / 2, my);
      ctx.fill();
      if (open > 0.4) {
        ctx.save(); ctx.clip(); ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(255,122,92,.95)';
        ctx.beginPath(); ctx.ellipse(mx, my + dn * 1.02, w * 0.3, dn * 0.42, 0, 0, 7); ctx.fill(); ctx.restore();
      }
    } else {
      const w = 40 + cur.smile * 26 - (state === 'thinking' ? 16 : 0);
      ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(mx - w, my - cur.smile * 9);
      ctx.quadraticCurveTo(mx, my + cur.smile * 34, mx + w, my - cur.smile * 9); ctx.stroke();
    }
    faceTex.needsUpdate = true;
  }

  function frame(t, dt) {
    const m = reduced ? 0.25 : 1;
    const speak = state === 'speaking', listen = state === 'listening', think = state === 'thinking';
    const now = t;
    // ruch na życzenie i kolejka następnych
    if (gesture) {
      gestureT += dt;
      if (gestureT > MOVES[gesture].time) { if (MOVES[gesture].full) farUntil = t + 1; gesture = queue.shift() ?? null; gestureT = 0; if (!gesture) asked = false; }
    }
    const P = { y: 0, turn: 0, lean: 0, bow: 0, sway: 0, hx: 0, hy: 0, hz: null, happy: 0, lL: { hx: 0, hz: 0, k: 0 }, lR: { hx: 0, hz: 0, k: 0 } };
    for (const k of ['L', 'R']) {
      const ph = k === 'L' ? 0 : 1.9;
      const v = P[k] = { sx: 0.02 + m * Math.sin(t * 1.25 + ph) * 0.02, sz: 0.17, el: -0.28, ez: 0, tw: 0, curl: 0.32 };
      if (speak) {
        const g = m * (0.5 + 0.5 * Math.sin(t * 1.15 + ph));
        Object.assign(v, { sx: -0.15 - g * 0.28, sz: 0.2 + g * 0.1, el: -0.75 - g * 0.8 - m * Math.sin(t * 2.7 + ph) * 0.12, tw: -0.35 * g, curl: 0.16 });
      }
      if (listen) Object.assign(v, k === 'L' ? { sx: -0.35, sz: 0.12, el: -1.15, curl: 0.4 } : { sx: -0.3, sz: 0.12, el: -1.05, curl: 0.4 });
      if (think) Object.assign(v, k === 'R' ? { sx: -0.72, sz: 0.02, el: -2.05, tw: 0.55, curl: 0.95 } : { sx: -0.28, sz: 0.06, el: -1.35, tw: 0.75, curl: 0.35 });
    }
    if (gesture) MOVES[gesture].pose(P, gestureT);
    const rate = gesture ? 10 : 6;
    // mruganie i wzrok
    if (sleepy) blink = 0; else if (t > blinkAt) { blink = 1; blinkAt = t + 1.8 + Math.random() * 3.6; }
    blink = Math.max(0, blink - dt * 7.5);
    if (t > lookAt) { lookAt = t + 1 + Math.random() * 2.6; look = Math.random() < 0.6 ? [0, 0] : [(Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 0.6]; }
    const track = performance.now() < pointerUntil && !think;
    const lx = think ? 0.75 + Math.sin(t * 0.9) * 0.15 : track ? pointer[0] : listen ? 0 : look[0];
    const ly = think ? 0.85 : track ? pointer[1] : listen ? 0 : look[1];
    damp('eyeX', lx, 11, dt); damp('eyeY', ly, 11, dt);
    damp('eyeH', sleepy ? 0 : listen ? 1.13 : think ? 0.72 : 1, 9, dt); damp('eyeW', listen ? 1.1 : 1, 9, dt);
    damp('brow', listen ? 0.9 : think ? 1 : speak ? 0.35 + 0.35 * Math.sin(t * 1.3) : 0, 7, dt);
    damp('browTilt', think ? 1 : 0, 6, dt);
    damp('happy', P.happy, 10, dt);
    damp('smile', think ? 0.12 : state === 'error' ? -0.25 : listen ? 0.6 : 0.85, 7, dt);
    damp('open', speak ? mouthTarget.open : 0, 24, dt); damp('wide', speak ? mouthTarget.wide : 0.5, 20, dt);
    // głowa
    head.rotation.y = damp('hy', lx * 0.2 + m * Math.sin(t * 0.55) * 0.05 + P.hy, P.hy ? 14 : 4, dt);
    head.rotation.x = damp('hx', -ly * 0.1 + (listen ? 0.07 : 0) + (speak ? m * Math.sin(t * 3.1) * 0.035 + cur.open * 0.03 : 0) + P.hx, P.hx ? 14 : 7, dt);
    head.rotation.z = damp('hz', P.hz ?? (listen ? 0.13 : think ? -0.1 : m * Math.sin(t * 0.7) * 0.03), gesture ? 9 : 4, dt);
    antennas.forEach((a, i) => { a.rotation.x = m * Math.sin(t * 2.1 + i) * 0.05 + (listen ? Math.sin(t * 13 + i * 2) * 0.05 * m : 0); });
    // oddech i unoszenie
    torso.position.y = -1.55 + m * Math.sin(t * 1.25) * 0.012;
    root.position.y = damp('py', P.y, 18, dt); root.position.x = damp('px', P.sway, 12, dt); root.rotation.y = P.turn;
    torso.rotation.x = damp('bow', P.bow, 9, dt);
    torso.rotation.y = damp('ty', m * Math.sin(t * 0.45) * 0.05 + lx * 0.05, 3, dt);
    torso.rotation.z = m * Math.sin(t * 0.6) * 0.01 + damp('lean', P.lean, 10, dt);
    // ręce: x do przodu (ujemne), z na zewnątrz
    for (const [k, a] of Object.entries(arms)) {
      const v = P[k], q = n => k + n;
      a.shoulder.rotation.x = damp(q('sx'), v.sx, rate, dt); a.shoulder.rotation.z = a.s * damp(q('sz'), v.sz, rate, dt);
      a.shoulder.rotation.y = -a.s * damp(q('tw'), v.tw, rate + 4, dt);
      a.elbow.rotation.x = damp(q('el'), v.el, rate + 1, dt); a.elbow.rotation.z = a.s * damp(q('ez'), v.ez, rate + 3, dt);
      const c = damp(q('c'), v.curl, 7, dt);
      a.fingers.forEach(([f1, f2], i) => { f1.rotation.z = -a.s * c * (1 + i * 0.08); f2.rotation.z = -a.s * c * 1.2; });
    }
    // nogi: stopa zawsze równolegle do podłogi
    for (const [k, l] of Object.entries(legs)) {
      const hx = damp(k + 'hx', P[k].hx, 14, dt), kn = damp(k + 'k', P[k].k, 14, dt);
      l.hip.rotation.x = hx; l.knee.rotation.x = kn; l.foot.rotation.x = -(hx + kn);
      l.hip.rotation.z = l.s * damp(k + 'hz', P[k].hz, 12, dt);
    }
    // kadr: oddala się przy ruchach całym ciałem
    const far = damp('far', fullView || MOVES[gesture]?.full || queue.some(g => MOVES[g].full) || now < farUntil ? 1 : 0, 3.2, dt);
    camera.position.set(0, THREE.MathUtils.lerp(-0.44, -0.95, far), THREE.MathUtils.lerp(near, wide, far));
    camera.lookAt(0, THREE.MathUtils.lerp(-0.46, -1.05, far), 0);
    // światło
    glowTarget.set((state === 'idle' || state === 'speaking') && accentGlow || GLOW[state] || GLOW.idle);
    glowColor.lerp(glowTarget, 1 - Math.exp(-6 * dt));
    glow.color.copy(glowColor);
    core.scale.setScalar(1 + (listen ? 0.45 * Math.abs(Math.sin(t * 4)) : speak ? cur.open * 0.7 : 0.15 * Math.sin(t * 1.6)));
    drawFace(t);
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Kadr zawsze mieści głowę z antenkami, a w pionie także ręce.
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const needW = 1.86 / (2 * Math.tan(vFov / 2) * camera.aspect), needH = 2.25 / (2 * Math.tan(vFov / 2));
    near = Math.max(needW, needH) + 1.1; // trochę powietrza wokół postaci
    wide = Math.max(2.35 / (2 * Math.tan(vFov / 2) * camera.aspect), 3.95 / (2 * Math.tan(vFov / 2))) + 0.4;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(() => { resize(); wakeUp(); }).observe(canvas);
  addEventListener('pointerdown', () => wakeUp(), { passive: true }); addEventListener('keydown', () => wakeUp());
  canvas.addEventListener('webglcontextrestored', () => { freed = false; reflect(); wakeUp(); }); canvas.addEventListener('webglcontextlost', () => { freed = true; run(false); }); // także gdy pamięć zabierze sam telefon
  resize();

  // Oszczędzanie baterii: w spoczynku 24 klatki na sekundę, a po minucie bezczynności Miko zamyka oczy i rysowanie całkiem staje.
  const CALM = 1000 / 24, NAP = 60000, SHUT = 1600; let last = performance.now(), off = false, freed = false, running = true, drawn = 0;
  const busy = () => state !== 'idle' && state !== 'error' || gesture || waiting || performance.now() < pointerUntil;
  const run = on => { if (running === on) return; running = on; last = performance.now(); renderer.setAnimationLoop(on ? loop : null); };
  wakeUp = () => { lively = performance.now(); sleepy = false; if (!off && !freed) run(true); };
  const loop = now => {
    if (busy()) { lively = performance.now(); sleepy = false; } else if (now - last < CALM - 3) return;
    const calm = performance.now() - lively; if (calm > NAP) sleepy = true; if (calm > NAP + SHUT) return run(false);
    const dt = Math.min(0.06, (now - last) / 1000); last = now; drawn++;
    frame(now / 1000, dt);
    renderer.render(scene, camera);
  };
  renderer.setAnimationLoop(loop);

  return {
    setState(s) { state = s; wakeUp(); },
    setWaiting(on) { waiting = on; waitFrom = 0; wakeUp(); },
    setMouth(open, wide) { mouthTarget = { open, wide }; },
    setGlow(color) { accentGlow = color; wakeUp(); },
    // Drobne gesty samego Mika nie przerywają ruchu, o który poprosił użytkownik.
    pause(on) { off = on; if (on) run(false); else wakeUp(); },
    // Schowany Miko oddaje pamięć karty graficznej. Po powrocie three.js wczytuje wszystko z powrotem.
    free(on) { if (on === freed || !renderer.extensions.has('WEBGL_lose_context')) return; freed = on; if (on) { run(false); renderer.forceContextLoss(); } else renderer.forceContextRestore(); },
    stats: () => ({ drawn, sleepy, running, freed }), nap() { lively = performance.now() - NAP; },
    gesture(g) { if (asked) return; if (g) wakeUp(); gesture = g; gestureT = 0; },
    perform(list, view) { wakeUp();
      if (view) fullView = view === 'full';
      queue = [...list]; gesture = queue.shift() ?? null; gestureT = 0; asked = Boolean(gesture);
    },
  };
}
