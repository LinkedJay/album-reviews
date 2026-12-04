import { thump } from './sound';

let ac: AbortController | null = null;
const SNAP = [0.14, 0.8, 1];

function init() {
  ac?.abort();
  const v = document.querySelector<HTMLElement>('[data-vinyl]');
  if (!v) return;
  ac = new AbortController();
  const signal = ac.signal;
  const rec = v.querySelector<HTMLButtonElement>('.record')!;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let slide = SNAP[0];
  const set = (s: number) => { slide = s; v.style.setProperty('--slide', String(s)); rec.setAttribute('aria-pressed', String(s > 0.8)); };

  if (reduce) {
    v.classList.add('is-drag'); set(SNAP[1]);
    requestAnimationFrame(() => v.classList.remove('is-drag'));
  } else {
    set(SNAP[0]);
    setTimeout(() => { if (slide === SNAP[0]) { set(SNAP[1]); thump(); } }, 650);
  }

  let down = false, wasDrag = false, sx = 0, s0 = 0;
  rec.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; down = true; wasDrag = false; sx = e.clientX; s0 = slide; rec.setPointerCapture(e.pointerId); }, { signal });
  rec.addEventListener('pointermove', (e) => {
    if (!down) return;
    const dx = e.clientX - sx;
    if (!wasDrag && Math.abs(dx) > 5) { wasDrag = true; v.classList.add('is-drag'); }
    if (wasDrag) set(Math.min(1, Math.max(SNAP[0], s0 + dx / (rec.offsetWidth * 0.95))));
  }, { signal });
  const up = () => {
    if (!down) return;
    down = false;
    if (wasDrag) {
      v.classList.remove('is-drag');
      const next = SNAP.reduce((a, b) => (Math.abs(b - slide) < Math.abs(a - slide) ? b : a));
      if (next > s0) thump();
      set(next);
    }
  };
  rec.addEventListener('pointerup', up, { signal });
  rec.addEventListener('pointercancel', up, { signal });
  rec.addEventListener('click', () => {
    if (wasDrag) { wasDrag = false; return; }
    const next = slide > 0.8 ? SNAP[1] : SNAP[2];
    if (next > slide) thump();
    set(next);
  }, { signal });

  document.addEventListener('vinyl:play', () => v.classList.add('playing'), { signal });
}

document.addEventListener('astro:page-load', init);
document.addEventListener('astro:before-swap', () => ac?.abort());
