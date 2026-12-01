(() => {
  'use strict';
  const ids = ['intro', 'architecture', 'physical-flow', 'open-questions'];
  const links = [...document.querySelectorAll('.chapters>a')];
  let scheduled = false, previous = -1;
  function update() {
    scheduled = false;
    const total = document.documentElement.scrollHeight - innerHeight;
    const progress = total > 0 ? Math.min(1, Math.max(.08, scrollY / total)) : .08;
    let active = 0;
    ids.forEach((id, i) => { if (document.getElementById(id).getBoundingClientRect().top <= innerHeight * .34) active = i; });
    if (total > 0 && scrollY >= total - 40) active = 3;
    document.body.style.setProperty('--read-progress', progress);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) document.body.style.setProperty('--ambient-shift', (-progress * 24) + 'px');
    if (active === previous) return;
    previous = active;
    links.forEach((a, i) => { if (i === active) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
    document.getElementById('chapter-number').textContent = '0' + (active + 1) + ' / 04';
    const n = String(active + 1).padStart(2, '0');
    for (const token of ['bg', 'accent', 'glow']) document.body.style.setProperty('--chapter-' + token, 'var(--chapter-' + n + '-' + token + ')');
    document.body.style.setProperty('--marker-y', (links[active].offsetTop - 8) + 'px');
  }
  function schedule() { if (!scheduled) { scheduled = true; requestAnimationFrame(update); } }
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', () => { previous = -1; schedule(); }, { passive: true });
  new ResizeObserver(schedule).observe(document.querySelector('main'));
  update();
})();
