import { tick } from './sound';

type Rec = { id: string; a: string; r: string; s: number; c: string; f: number; x: string; y: number; g: string[]; u: string; p: string; n: string; b: number };

let all: Rec[] = [];
let selection: Rec[] = [];
let list: Rec[] = [];
let pos = 0, target = 0, vel = 0, raf = 0, last = 0;
let dragging = false, suppressClick = false;
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let dlg: HTMLDialogElement | null = null;
let stage!: HTMLElement, track!: HTMLElement, info!: HTMLAnchorElement, scope!: HTMLSelectElement, countEl!: HTMLElement;
const els = new Map<number, HTMLElement>();

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function ringHtml(r: Rec) {
  const C = 2 * Math.PI * 42, off = C * (1 - r.s / 10);
  if (r.f) return `<span class="fb foil-bg"></span><b>${r.s.toFixed(1)}</b>`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="t" cx="50" cy="50" r="42"/><circle class="a" cx="50" cy="50" r="42" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 50 50)"/></svg><b>${r.s.toFixed(1)}</b>`;
}

function build(i: number): HTMLElement {
  const r = list[i];
  const el = document.createElement('div');
  el.className = 'sleeve';
  el.dataset.i = String(i);
  el.innerHTML = `<div class="sleeve-face">${r.u ? `<img src="${esc(r.u)}" alt="" draggable="false" decoding="async">` : `<b>${esc(r.n)}</b>`}</div>`;
  if (!r.u) (el.firstElementChild as HTMLElement).style.background = r.p;
  return el;
}

function place(el: HTMLElement, i: number) {
  const d = i - pos;
  let y = 0, z = 0, rx = 0, op = 1, dim = 0;
  if (d >= 0) {
    const t = Math.min(d, 1);
    y = -d * 46; z = -d * 78; rx = t * 16;
    dim = Math.min(0.75, d * 0.13);
    op = clamp(1 - (d - 6) / 2.5, 0, 1);
  } else {
    const p = Math.min(-d, 1.6);
    // flicked past: falls forward over the front of the crate
    y = p * 70; z = p * 90; rx = -p * 62;
    op = clamp(1 - p / 1.5, 0, 1);
    dim = p * 0.3;
  }
  el.style.transform = `translate3d(0, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateX(${rx.toFixed(2)}deg)`;
  el.style.opacity = op.toFixed(3);
  el.style.zIndex = String(1000 - Math.round(d * 10 + 50 * (d < 0 ? 1 : 0)));
  el.style.pointerEvents = op < 0.2 ? 'none' : '';
  el.style.setProperty('--dim', dim.toFixed(2));
  el.style.visibility = op <= 0 ? 'hidden' : '';
}

function render() {
  const lo = Math.floor(pos) - 2, hi = Math.ceil(pos) + 9;
  for (const [i, el] of els) if (i < lo || i > hi) { el.remove(); els.delete(i); }
  for (let i = Math.max(0, lo); i <= Math.min(list.length - 1, hi); i++) {
    let el = els.get(i);
    if (!el) { el = build(i); els.set(i, el); track.appendChild(el); }
    place(el, i);
  }
}

function syncInfo() {
  if (!list.length) return;
  const i = clamp(Math.round(pos), 0, list.length - 1);
  const r = list[i];
  dlg!.style.setProperty('--ca', r.x);
  info.href = `/albums/${r.id}/`;
  document.getElementById('ci-album')!.textContent = r.a;
  document.getElementById('ci-artist')!.textContent = r.r;
  const ring = document.getElementById('ci-ring')!;
  ring.className = `ci-ring${r.f ? ' foil' : ''}`;
  ring.style.setProperty('--c', r.c);
  ring.innerHTML = ringHtml(r);
  countEl.textContent = `${i + 1} of ${list.length}`;
}

let shown = -1;
function frame(t: number) {
  const dt = Math.min(0.033, (t - last) / 1000 || 0.016);
  last = t;
  if (!dragging) {
    const k = 190, c = 17; // slightly underdamped: springy
    const a = -k * (pos - target) - c * vel;
    vel += a * dt;
    pos += vel * dt;
  }
  render();
  const i = clamp(Math.round(pos), 0, list.length - 1);
  if (i !== shown) { shown = i; syncInfo(); }
  if (dragging || Math.abs(pos - target) > 0.002 || Math.abs(vel) > 0.01) raf = requestAnimationFrame(frame);
  else { pos = target; render(); raf = 0; }
}
function kick() {
  if (reduce()) { pos = target; vel = 0; render(); shown = -1; syncInfo(); shown = Math.round(pos); return; }
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
}

function go(to: number, fromUser = true) {
  const n = list.length;
  if (!n) return;
  if (to < 0 || to > n - 1) {
    // end-of-crate bump
    vel += (to < 0 ? -1 : 1) * 3.2 * (reduce() ? 0 : 1);
    target = clamp(to, 0, n - 1);
    kick();
    return;
  }
  if (fromUser && to !== target) tick(list[to].b - 1);
  target = to;
  kick();
}

function setScope(v: string, startAt = 0) {
  if (v === 'all') list = all;
  else if (v === 'sel') list = selection;
  else if (v.startsWith('band:')) list = all.filter((r) => r.b === +v.slice(5));
  else if (v.startsWith('genre:')) { const g = v.slice(6); list = all.filter((r) => r.g.some((x) => x.toLowerCase() === g)); }
  els.forEach((e) => e.remove()); els.clear();
  target = clamp(startAt, 0, Math.max(0, list.length - 1));
  pos = reduce() ? target : target - 3.5; vel = 0; shown = -1;
  scope.value = v;
  let empty = track.parentElement!.querySelector('.crate-empty');
  empty?.remove();
  if (!list.length) {
    track.parentElement!.insertAdjacentHTML('beforeend', '<p class="crate-empty">Nothing in this crate yet.</p>');
    countEl.textContent = '0 albums';
    return;
  }
  kick();
}

export function openCrate(v = 'all', returnTo?: HTMLElement) {
  if (!dlg || dlg.open) return;
  if (!all.length) return;
  setScope(v);
  dlg.showModal();
  stage.focus({ preventScroll: true });
  void returnTo;
}

/* Used by the home page for "dig this selection": ids in grid order. */
export function openCrateWithIds(ids: string[]) {
  if (!dlg || !all.length) return;
  const set = new Set(ids);
  selection = all.filter((r) => set.has(r.id));
  scope.querySelector('option[value="sel"]')?.remove();
  scope.insertAdjacentHTML('afterbegin', `<option value="sel">Current selection (${selection.length})</option>`);
  setScope('sel');
  dlg.showModal();
  stage.focus({ preventScroll: true });
}

function init() {
  dlg = document.getElementById('crate') as HTMLDialogElement | null;
  const data = document.getElementById('crate-data');
  if (!dlg || !data) return;
  all = JSON.parse(data.textContent || '[]');
  stage = document.getElementById('crate-stage')!;
  track = document.getElementById('crate-track')!;
  info = document.getElementById('crate-info') as HTMLAnchorElement;
  scope = document.getElementById('crate-scope') as HTMLSelectElement;
  countEl = document.getElementById('crate-count')!;

  // scope options
  const gc = new Map<string, number>();
  const bc = new Map<number, number>();
  all.forEach((r) => { bc.set(r.b, (bc.get(r.b) ?? 0) + 1); r.g.forEach((g) => gc.set(g, (gc.get(g) ?? 0) + 1)); });
  let html = `<option value="all">All albums (${all.length})</option><optgroup label="By score">`;
  for (let b = 10; b >= 1; b--) if (bc.get(b)) html += `<option value="band:${b}">${b === 10 ? 'Scored 10' : `Scored ${b}.0 to ${b}.9`} (${bc.get(b)})</option>`;
  html += '</optgroup><optgroup label="By genre">';
  [...gc.keys()].sort((a, b) => a.localeCompare(b)).forEach((g) => { html += `<option value="genre:${esc(g.toLowerCase())}">${esc(g)} (${gc.get(g)})</option>`; });
  scope.innerHTML = html + '</optgroup>';
  scope.addEventListener('change', () => setScope(scope.value));

  info.addEventListener('click', () => {
    const r = list[Math.round(target)];
    const img = r && els.get(Math.round(target))?.querySelector<HTMLElement>('img, .sleeve-face');
    if (img) img.style.viewTransitionName = `cover-${r.id}`;
  });
  document.getElementById('crate-close')!.addEventListener('click', () => dlg!.close());
  dlg.addEventListener('close', () => { cancelAnimationFrame(raf); raf = 0; });
  // click on the dark backdrop area (outside stage content) closes only via button/Esc; keep it simple.

  dlg.addEventListener('keydown', (e) => {
    if (e.target === scope) return;
    const k = e.key;
    if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown') { e.preventDefault(); go(target + 1); }
    else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp') { e.preventDefault(); go(target - 1); }
    else if (k === 'Home') { e.preventDefault(); go(0); }
    else if (k === 'End') { e.preventDefault(); go(list.length - 1); }
    else if (k === 'Enter' && e.target === stage) { e.preventDefault(); openFront(); }
  });

  let acc = 0, lastStep = 0;
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    acc += Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    const now = performance.now();
    if (Math.abs(acc) > 36 && now - lastStep > 120) { go(target + Math.sign(acc)); acc = 0; lastStep = now; }
    else if (now - lastStep > 400) acc = 0;
  }, { passive: false });

  let sx = 0, sy = 0, sp = 0, id = -1, lastX = 0, lastT = 0, v = 0;
  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    id = e.pointerId; sx = e.clientX; sy = e.clientY; sp = pos; dragging = false; suppressClick = false; v = 0; lastX = e.clientX; lastT = performance.now();
  });
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    const along = Math.abs(dx) >= Math.abs(dy) ? dx : dy;
    if (!dragging && Math.hypot(dx, dy) > 8) { dragging = true; suppressClick = true; stage.setPointerCapture(id); vel = 0; kick(); }
    if (dragging) {
      const raw = sp - along / 95;
      pos = clamp(raw, -0.35, list.length - 0.65);
      const now = performance.now();
      v = (-(e.clientX - lastX) / 95) / Math.max(1, now - lastT) * 1000; lastX = e.clientX; lastT = now;
    }
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = -1;
    if (dragging) {
      dragging = false;
      const to = clamp(Math.round(pos + clamp(v, -6, 6) * 0.12), 0, list.length - 1);
      if (to !== Math.round(sp)) tick(list[to].b - 1);
      target = to; vel = clamp(v, -6, 6) * 0.3; kick();
      setTimeout(() => (suppressClick = false), 0);
    }
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);

  stage.addEventListener('click', (e) => {
    if (suppressClick) return;
    const el = (e.target as Element).closest<HTMLElement>('.sleeve');
    if (!el) return;
    const i = +el.dataset.i!;
    if (i === Math.round(target)) openFront(); else go(i);
  });
}

function openFront() {
  const i = Math.round(target);
  const r = list[i];
  if (!r) return;
  info.href = `/albums/${r.id}/`;
  info.click();
}

document.addEventListener('astro:page-load', init);
