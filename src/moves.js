// Ruchy na życzenie. Każdy: czas trwania, czy pokazać całą sylwetkę i funkcja ustawiająca pozę.
// p.L / p.R: ręce (sx przód-tył, sz na bok, el i ez łokieć, tw skręt, curl palce); p.lL / p.lR: nogi (hx udo, hz na bok, k kolano).
const { sin, cos, abs, max, min, PI } = Math;
const arm = (p, k, o) => Object.assign(p[k], { sx: 0, sz: 0.15, el: -0.1, ez: 0, tw: 0, curl: 0.1 }, o);
const both = (p, o) => { arm(p, 'L', o); arm(p, 'R', o); };
const crouch = (p, a) => { for (const k of ['lL', 'lR']) { p[k].hx = -a; p[k].k = 2 * a; } p.y -= 0.72 * (1 - cos(a)); };
const wave = k => (p, t) => { arm(p, k, { sx: -0.35, sz: 0.42, el: -0.25, ez: 2.5 + sin(t * 9) * 0.22, curl: 0.02 }); p.hz = k === 'R' ? 0.12 : -0.12; p.happy = 1; };
const raiseLeg = k => (p, t) => { const a = min(1, t * 2); p[k].hx = -1.25 * a; p[k].k = 1.25 * a; p.lean = (k === 'lL' ? 1 : -1) * 0.05 * a; both(p, { sz: 0.9, el: -0.2 }); };

export const MOVES = {
  wave: { time: 2.8, pose: wave('R') },
  waveLeft: { time: 2.8, pose: wave('L') },
  waveBoth: { time: 3, full: true, pose: (p, t) => { wave('L')(p, t); wave('R')(p, t); p.hz = 0; } },
  armsUp: { time: 2.8, full: true, pose: p => { both(p, { sz: 2.75, el: -0.05 }); p.happy = 1; } },
  leftArmUp: { time: 2.8, full: true, pose: p => arm(p, 'L', { sz: 2.75, el: -0.05 }) },
  rightArmUp: { time: 2.8, full: true, pose: p => arm(p, 'R', { sz: 2.75, el: -0.05 }) },
  armsSide: { time: 2.6, full: true, pose: p => both(p, { sz: 1.5, el: 0 }) },
  clap: { time: 3, pose: (p, t) => { both(p, { sx: -0.62, sz: 0.02, el: -1.25, tw: 0.92 + 0.3 * sin(t * 15), curl: 0.05 }); p.happy = 1; } },
  thumbsUp: { time: 2.6, pose: p => { arm(p, 'R', { sx: -0.45, sz: 0.2, el: -1.45, curl: 1.35 }); p.happy = 1; } },
  flex: { time: 3, full: true, pose: (p, t) => both(p, { sz: 1.45, ez: 1.75 + 0.18 * sin(t * 6), el: 0, curl: 1.3 }) },
  hug: { time: 3, full: true, pose: p => { both(p, { sx: -1.1, sz: 0.55, el: -0.45, tw: 0.15 }); p.happy = 1; p.hz = 0.1; } },
  nod: { time: 1.5, pose: (p, t) => { p.hx += sin(t * 9) * 0.16; } },
  shake: { time: 1.7, pose: (p, t) => { p.hy += sin(t * 8) * 0.38; } },
  happy: { time: 1.8, pose: p => { p.happy = 1; } },
  bow: { time: 2.6, full: true, pose: (p, t) => { const a = sin(min(1, t / 2.4) * PI); p.bow = a * 0.75; p.hx += a * 0.25; arm(p, 'R', { sx: -0.5 * a, el: -1.6 * a, tw: 0.9 * a }); arm(p, 'L', { sz: 0.15 + 0.5 * a, sx: 0.3 * a }); } },
  jump: { time: 2.7, full: true, pose: (p, t) => { const f = (t % 0.9) / 0.9, air = f > 0.35 && f < 0.85 ? sin((f - 0.35) / 0.5 * PI) : 0; if (!air) crouch(p, 0.5 * sin(min(f, 0.35) / 0.35 * PI)); p.y += air * 0.36; both(p, { sz: 0.5 + air * 2, el: -0.4 }); p.happy = 1; } },
  squat: { time: 3.6, full: true, pose: (p, t) => { crouch(p, 0.95 * (0.5 - 0.5 * cos(t * PI * 2 / 1.8))); both(p, { sx: -1.35, sz: 0.1, el: 0 }); } },
  march: { time: 4, full: true, pose: (p, t) => { const s = sin(t * 6); p.lL.hx = -max(0, s) * 1.1; p.lL.k = max(0, s) * 1.3; p.lR.hx = -max(0, -s) * 1.1; p.lR.k = max(0, -s) * 1.3; arm(p, 'L', { sx: s * 0.8, el: -1.2, curl: 0.9 }); arm(p, 'R', { sx: -s * 0.8, el: -1.2, curl: 0.9 }); p.y += abs(s) * 0.03; } },
  kick: { time: 1.7, full: true, pose: (p, t) => { const a = t < 0.5 ? -t : sin(min(1, (t - 0.5) / 0.9) * PI) * 1.4; p.lR.hx = -a; p.lR.k = t < 0.5 ? t * 2 : 0.1; p.bow = -a * 0.08; both(p, { sz: 0.8, el: -0.3 }); } },
  leftLegUp: { time: 2.8, full: true, pose: raiseLeg('lL') },
  rightLegUp: { time: 2.8, full: true, pose: raiseLeg('lR') },
  spin: { time: 1.8, full: true, pose: (p, t) => { const f = min(1, t / 1.6); p.turn = (0.5 - 0.5 * cos(f * PI)) * PI * 2; both(p, { sz: 0.9, el: -0.3 }); } },
  dance: {
    time: 9, full: true, pose: (p, t) => {
      const b = t * 7, s = sin(b / 2), part = Math.floor(t / 3) % 3;
      crouch(p, 0.16 + 0.16 * abs(sin(b / 2))); p.lean = s * 0.1; p.hz = -s * 0.2; p.sway = s * 0.1; p.happy = 1;
      p.lL.hz = max(0, s) * 0.3; p.lR.hz = max(0, -s) * 0.3;
      if (part === 0) { arm(p, 'L', { sz: 1.5 + s * 0.6, ez: 0.9 }); arm(p, 'R', { sz: 1.5 - s * 0.6, ez: 0.9 }); }
      else if (part === 1) { arm(p, 'L', { sx: -0.9 + s * 0.5, el: -1.3, curl: 1 }); arm(p, 'R', { sx: -0.9 - s * 0.5, el: -1.3, curl: 1 }); }
      else { both(p, { sz: 2.5 + sin(b) * 0.2, ez: 0.35 }); }
    },
  },
};
