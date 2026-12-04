import { isOn, toggle, setCrackle } from './sound';

function syncToggle() {
  const b = document.querySelector<HTMLButtonElement>('[data-sound-toggle]');
  if (!b) return;
  b.setAttribute('aria-pressed', String(isOn()));
  b.title = isOn() ? 'Sound on' : 'Sound off';
}

document.addEventListener('click', (e) => {
  const t = e.target as Element | null;
  if (t?.closest('[data-sound-toggle]')) { toggle(); syncToggle(); return; }
  // Name the clicked cover so it morphs into the album page (names must be unique, so only set on click).
  const a = t?.closest<HTMLAnchorElement>('a[href^="/albums/"]');
  if (a && !a.closest('dialog')) {
    const m = a.getAttribute('href')!.match(/^\/albums\/([^/]+)/);
    const cover = a.querySelector<HTMLElement>('[data-cover]');
    if (m && cover) cover.style.viewTransitionName = `cover-${m[1]}`;
  }
}, true);

document.addEventListener('sound:change', syncToggle);
document.addEventListener('astro:page-load', () => {
  syncToggle();
  setCrackle(!!document.querySelector('[data-vinyl]'));
});
document.addEventListener('astro:before-swap', () => setCrackle(false));
