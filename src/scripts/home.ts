import { tick } from './sound';
import { openCrate, openCrateWithIds } from './crate';

function initEq() {
  const eq = document.querySelector<HTMLElement>('[data-eq]');
  if (!eq) return;
  const bands = [...eq.querySelectorAll<HTMLElement>('.band')];
  const tip = eq.querySelector<HTMLElement>('[data-tip]')!;
  let lit = -1, moved = 0, sx = 0, scrubbing = false;

  const showTip = (i: number) => {
    const b = bands[i];
    const n = +b.dataset.count!;
    tip.innerHTML = n === 0
      ? `Nothing scored ${b.dataset.range} yet`
      : `<strong>${n}</strong> ${n === 1 ? 'album' : 'albums'} scored ${b.dataset.range}`;
    tip.hidden = false;
    const er = eq.getBoundingClientRect(), br = b.getBoundingClientRect();
    const half = tip.offsetWidth / 2;
    const cx = Math.min(er.width - half, Math.max(half, br.left - er.left + br.width / 2));
    const area = b.querySelector<HTMLElement>('.stack')!.getBoundingClientRect();
    const y = Math.max(28, Math.min(area.top - er.top - 10, er.height - 60));
    tip.style.left = `${cx}px`;
    tip.style.top = `${y}px`;
  };
  const light = (i: number) => {
    if (i === lit) return;
    if (lit >= 0) bands[lit].classList.remove('lit');
    lit = i;
    if (i < 0) { tip.hidden = true; return; }
    bands[i].classList.add('lit');
    showTip(i);
    tick(i);
  };
  const bandAt = (x: number) => {
    const r = eq.getBoundingClientRect();
    return Math.max(0, Math.min(9, Math.floor(((x - r.left) / r.width) * 10)));
  };

  eq.addEventListener('pointerdown', (e) => { sx = e.clientX; moved = 0; scrubbing = true; if (e.pointerType === 'touch') light(bandAt(e.clientX)); });
  eq.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' && !scrubbing) return;
    moved = Math.max(moved, Math.abs(e.clientX - sx));
    light(bandAt(e.clientX));
  });
  const release = (e: PointerEvent) => { scrubbing = false; if (e.pointerType === 'touch') setTimeout(() => { if (!eq.contains(document.activeElement)) light(-1); }, 700); };
  eq.addEventListener('pointerup', release);
  eq.addEventListener('pointercancel', release);
  eq.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') light(-1); });
  eq.addEventListener('focusin', (e) => { const b = (e.target as Element).closest<HTMLElement>('.band'); if (b) light(bands.indexOf(b)); });
  eq.addEventListener('focusout', () => light(-1));

  eq.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('.band');
    if (!b) return;
    e.preventDefault();
    if (moved > 12) { moved = 0; return; } // that was a scrub, not a tap
    if (+b.dataset.count! === 0) { showTip(bands.indexOf(b)); return; }
    openCrate(`band:${b.dataset.band}`);
  });
}

function initAll() {
  const grid = document.getElementById('grid');
  const panel = document.getElementById('all-panel');
  const toggle = document.getElementById('toggle-all') as HTMLButtonElement | null;
  if (!grid || !panel || !toggle) return;
  const cards = [...grid.children] as HTMLElement[];
  const q = document.getElementById('q') as HTMLInputElement;
  const sort = document.getElementById('sort') as HTMLSelectElement;
  const empty = document.getElementById('empty')!;
  const chips = [...document.querySelectorAll<HTMLElement>('.chip[data-genre]')];
  const viewBtns = [...document.querySelectorAll<HTMLElement>('button[data-view]')];
  let genre = '';

  const setOpen = (open: boolean, scroll = false) => {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? 'Hide all albums' : 'Show all albums';
    if (open && scroll) document.getElementById('all')!.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  toggle.addEventListener('click', () => setOpen(panel.hidden));
  document.querySelector('[data-open-all]')?.addEventListener('click', (e) => { e.preventDefault(); setOpen(true, true); });

  const cmp: Record<string, (a: HTMLElement, b: HTMLElement) => number> = {
    'score-desc': (a, b) => +b.dataset.score! - +a.dataset.score!,
    'score-asc': (a, b) => +a.dataset.score! - +b.dataset.score!,
    reviewed: (a, b) => +b.dataset.reviewed! - +a.dataset.reviewed!,
    year: (a, b) => +b.dataset.year! - +a.dataset.year!,
    artist: (a, b) => a.dataset.artist!.localeCompare(b.dataset.artist!),
  };
  function update() {
    const term = q.value.trim().toLowerCase();
    let shown = 0;
    cards.sort(cmp[sort.value]).forEach((c) => {
      grid!.appendChild(c);
      const text = (c.dataset.artist + ' ' + c.dataset.album).toLowerCase();
      const ok = (!term || text.includes(term)) && (!genre || c.dataset.genres!.split('|').includes(genre));
      c.hidden = !ok;
      if (ok) shown++;
    });
    empty.hidden = shown > 0;
  }
  function setGenre(g: string, push: boolean) {
    genre = g;
    chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.genre === g)));
    if (push) {
      const u = new URL(location.href);
      if (g) u.searchParams.set('genre', g); else u.searchParams.delete('genre');
      history.replaceState(history.state, '', u);
    }
    update();
  }
  function setView(v: string) {
    grid!.dataset.view = v;
    viewBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
    try { localStorage.setItem('album-view', v); } catch { /* ignore */ }
  }
  q.addEventListener('input', update);
  sort.addEventListener('input', update);
  chips.forEach((c) => c.addEventListener('click', () => setGenre(c.dataset.genre!, true)));
  viewBtns.forEach((b) => b.addEventListener('click', () => setView(b.dataset.view!)));
  document.querySelector('[data-dig]')?.addEventListener('click', () => {
    const ids = cards.filter((c) => !c.hidden).map((c) => c.querySelector('a')!.getAttribute('href')!.split('/')[2]);
    openCrateWithIds(ids);
  });
  try { const sv = localStorage.getItem('album-view'); if (sv === 'list' || sv === 'grid') setView(sv); } catch { /* ignore */ }
  const p = new URLSearchParams(location.search).get('genre')?.toLowerCase();
  if (p && chips.some((c) => c.dataset.genre === p)) { setGenre(p, false); setOpen(true, true); }
  else if (location.hash === '#all') setOpen(true);
}

function init() {
  initEq();
  initAll();
  document.querySelectorAll<HTMLElement>('[data-crate]').forEach((b) => b.addEventListener('click', () => openCrate(b.dataset.crate!, b)));
}
document.addEventListener('astro:page-load', init);
