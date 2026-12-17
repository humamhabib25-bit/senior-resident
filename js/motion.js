// الحركة والتأثيرات: عدّاد الأرقام، إمالة البطاقات، دخول متتابع، انتقال الصفحات
const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

export function countUp(root) {
  if (reduce()) return;
  root.querySelectorAll('[data-count]').forEach((el) => {
    const to = Number(el.dataset.count) || 0, dec = Number(el.dataset.dec) || 0;
    if (!to) return;
    const t0 = performance.now(), dur = 900;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4);
      el.textContent = (to * e).toFixed(dec);
      if (k < 1) requestAnimationFrame(step);
    };
    el.textContent = (0).toFixed(dec);
    requestAnimationFrame(step);
  });
}

// إمالة خفيفة ولمعة تتبع المؤشر (ماوس بس)
export function tilt(root) {
  if (reduce() || !fine()) return;
  root.querySelectorAll('.tilt').forEach((c) => {
    c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      c.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
      c.style.setProperty('--my', (y * 100).toFixed(1) + '%');
      c.style.setProperty('--rx', ((0.5 - y) * 6).toFixed(2) + 'deg');
      c.style.setProperty('--ry', ((x - 0.5) * 8).toFixed(2) + 'deg');
    });
    c.addEventListener('pointerleave', () => { c.style.removeProperty('--rx'); c.style.removeProperty('--ry'); });
  });
}

// دخول متتابع للبطاقات أول ما تنفتح الصفحة
export function stagger(root) {
  if (reduce()) return;
  const items = root.querySelectorAll('.ctile, .rail-h, .track > *, .home-actions');
  let i = 0;
  items.forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.top > innerHeight + 40 || r.left > innerWidth + 40 || r.right < -40) return;
    el.style.setProperty('--i', i++);
    el.classList.add('rise');
    el.addEventListener('animationend', () => el.classList.remove('rise'), { once: true });
  });
}

export function enhance(root) { countUp(root); tilt(root); stagger(root); }

// انتقال ناعم بين الصفحات (إذا المتصفح يدعمه)
export function transition(fn) {
  if (reduce() || !document.startViewTransition) return fn();
  let res;
  const vt = document.startViewTransition(async () => { res = await fn(); });
  vt.ready.catch(() => { }); vt.finished.catch(() => { });
  return vt.updateCallbackDone.then(() => res, () => res);
}

// مؤشر متحرك تحت الزر الفعّال بالتنقل السفلي والجانبي
export function slideIndicator(nav) {
  if (!nav) return;
  let ind = nav.querySelector('.ind');
  if (!ind) { ind = document.createElement('span'); ind.className = 'ind'; nav.prepend(ind); }
  const on = nav.querySelector('a.on');
  if (!on) { ind.style.opacity = 0; return; }
  const nr = nav.getBoundingClientRect(), r = on.getBoundingClientRect();
  ind.style.opacity = 1;
  ind.style.transform = `translate(${r.left - nr.left}px, ${r.top - nr.top + nav.scrollTop}px)`;
  ind.style.width = r.width + 'px'; ind.style.height = r.height + 'px';
}
