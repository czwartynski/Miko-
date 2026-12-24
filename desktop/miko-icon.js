const b = document.getElementById('miko'); let from = null, moved = false;
b.onpointerdown = e => { if (e.button) return; from = [e.screenX, e.screenY]; moved = false; b.setPointerCapture(e.pointerId); };
b.onpointermove = e => { if (from && !moved && Math.hypot(e.screenX - from[0], e.screenY - from[1]) > 5) { moved = true; miko.drag(true); } };
b.onpointerup = b.onpointercancel = () => { if (moved) miko.drag(false); from = null; };
b.onclick = () => { if (!moved) miko.command('listen'); moved = false; };
b.oncontextmenu = e => { e.preventDefault(); miko.menu(); };
miko.onTalk(d => { b.classList.toggle('hears', d?.state === 'listening'); b.classList.toggle('waits', Boolean(d?.waits)); b.classList.toggle('lens', d?.waits === 'lupa'); });
