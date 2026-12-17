import { sb } from './supa.js';
import { state, loadAll, touchSeen } from './store.js';
import { $, toast, esc, busy } from './ui.js';
import { runNotifications, updateBell } from './notify.js';
import { APP_NAME } from './config.js';
import { ic } from './icons.js';
import { allAlerts, wardNames } from './store.js';
import { fmtDate, localISO } from './ui.js';
import { initI18n, isEn, setLang } from './i18n.js';
import { enhance, transition, slideIndicator } from './motion.js';
import { CONDITIONS, SOURCES } from './kb/cts_vascular.js';

const NAV = [
  { h: 'dashboard', t: 'الردهات', i: 'home', m: true },
  { h: 'patients', t: 'المرضى', i: 'users', m: true },
  { h: 'operations', t: 'العمليات', i: 'calendar', m: true },
  { h: 'qbank', t: 'بنك الأسئلة', i: 'quiz', m: true },
  { h: 'alerts', t: 'التنبيهات', i: 'bell' },
  { h: 'handover', t: 'التسليم', i: 'swap' },
  { h: 'attendings', t: 'الاختصاصيين', i: 'doctor' },
  { h: 'books', t: 'المكتبة', i: 'library' },
  { h: 'library', t: 'البروتوكولات والمصادر', i: 'book' },
  { h: 'settings', t: 'إعداداتي', i: 'gear', m: true },
];
const ADMIN_NAV = [{ h: 'admin', t: 'الإدارة', i: 'shield' }];

const VIEWS = {
  dashboard: () => import('./views/dashboard.js'),
  patients: () => import('./views/patients.js'),
  patient: () => import('./views/patient.js'),
  ward: () => import('./views/ward.js'),
  qbank: () => import('./views/qbank.js'),
  operations: () => import('./views/operations.js'),
  alerts: () => import('./views/alerts.js'),
  handover: () => import('./views/handover.js'),
  attendings: () => import('./views/attendings.js'),
  library: () => import('./views/library.js'),
  books: () => import('./views/books.js'),
  settings: () => import('./views/settings.js'),
  admin: () => import('./views/admin.js'),
};

function renderNav(active) {
  const isAdmin = state.profile?.role === 'admin';
  const items = [...NAV, ...(isAdmin ? ADMIN_NAV : [])];
  const hi = allAlerts().filter(a => a.level === 'high').length;
  const keep = (n) => n.querySelector('.ind');
  const i1 = keep($('#nav')), i2 = keep($('#bottom-nav'));
  $('#nav').innerHTML = items.map(n => `<a href="#${n.h}" class="${n.h === active ? 'on' : ''}">${ic(n.i)}${esc(n.t)}${n.h === 'alerts' && hi ? `<span class="count">${hi}</span>` : ''}</a>`).join('');
  $('#bottom-nav').innerHTML = items.filter(n => n.m).map(n => `<a href="#${n.h}" class="${n.h === active ? 'on' : ''}">${ic(n.i, 20)}<span>${esc(n.t)}</span></a>`).join('');
  if (i1) $('#nav').prepend(i1); if (i2) $('#bottom-nav').prepend(i2);
  requestAnimationFrame(() => { slideIndicator($('#nav')); slideIndicator($('#bottom-nav')); });
}

// أزرار الردهات داخل الهيدر
function renderHeader(key, arg) {
  const adm = state.patients.filter(p => p.status === 'admitted');
  const names = wardNames();
  const on = key === 'ward' ? arg : key === 'dashboard' ? 'all' : null;
  const pill = (h, label, n, act) => `<a href="#${h}" class="wpill${act ? ' on' : ''}"${act ? ' aria-current="page"' : ''}><span>${esc(label)}</span><i>${n}</i></a>`;
  const hiW = (w) => allAlerts().some(a => a.level === 'high' && a.patient?.status === 'admitted' && (a.patient.ward || '') === w);
  $('#ward-pills').innerHTML = pill('dashboard', 'كل الردهات', adm.length, on === 'all')
    + names.map(w => pill('ward/' + encodeURIComponent(w), w, adm.filter(p => p.ward === w).length, on === w).replace('<i>', hiW(w) ? '<i class="hot">' : '<i>')).join('')
    + (adm.some(p => !p.ward) ? pill('ward/-', 'بدون ردهة', adm.filter(p => !p.ward).length, on === '-') : '');
  $('#ward-pills .on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  $('#hero-date').textContent = fmtDate(localISO(), true);
  const nm = (state.profile?.full_name || state.profile?.email || '').replace(/^د\.?\s*/, '').trim();
  $('#avatar').textContent = nm.split(/\s+/).slice(0, 2).map(x => x[0]).join('');
  document.body.dataset.page = key;
}
// الهيدر يصغر تدريجياً وية النزول
{
  let raf = 0;
  const onScroll = () => { raf = 0; const y = Math.min(window.scrollY, 120); document.documentElement.style.setProperty('--sc', (y / 120).toFixed(3)); const h = document.getElementById('hero'); if (!h) return; const c = h.classList.contains('compact'); if (!c && window.scrollY > 110) h.classList.add('compact'); else if (c && window.scrollY < 20) h.classList.remove('compact'); };
  window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(onScroll); }, { passive: true });
}

let current = null;
export async function route() {
  if (!state.user) return;
  const [name, arg] = (location.hash.slice(1) || 'dashboard').split('/');
  let key = VIEWS[name] ? name : 'dashboard';
  if (key === 'admin' && state.profile?.role !== 'admin') key = 'dashboard';
  renderNav(key === 'patient' ? 'patients' : key === 'ward' ? 'dashboard' : key);
  renderHeader(key, arg ? decodeURIComponent(arg) : undefined);
  const view = $('#view');
  try {
    const mod = await VIEWS[key]();
    current = mod;
    const same = view.dataset.route === location.hash;
    const draw = async () => {
      $('#page-title').textContent = mod.title || APP_NAME;
      await mod.render(view, arg ? decodeURIComponent(arg) : undefined);
      if (!same) window.scrollTo(0, 0);
    };
    if (same) await draw(); else await transition(draw);
    view.dataset.route = location.hash;
    view.focus({ preventScroll: true });
    if (!same) enhance(view); else enhance && view.querySelectorAll('.tilt').length && import('./motion.js').then(m => m.tilt(view));
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="card"><h3>صار خطأ</h3><p class="muted">${esc(e.message)}</p><button class="btn" onclick="location.reload()">إعادة تحميل</button></div>`;
  }
  updateBell();
}
export async function refresh() { await loadAll(); await route(); runNotifications(); }
window.addEventListener('hashchange', route);
// الضغط على رابط الصفحة الحالية يرجعها لبدايتها (مثلاً من داخل امتحان إلى بنك الأسئلة)
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (a && a.getAttribute('href') === location.hash) { e.preventDefault(); document.getElementById('view').dataset.route = ''; route(); }
});
window.addEventListener('resize', () => { slideIndicator($('#nav')); slideIndicator($('#bottom-nav')); });

async function loadProfile() {
  const { data, error } = await sb.from('profiles').select('*').eq('id', state.user.id).single();
  if (error) throw new Error(error.message);
  state.profile = data;
}

function profileBlocked(p) {
  if (p.role === 'admin') return null;
  if (!p.active) return 'حسابك موقوف حالياً. تواصل ويا إدارة النظام.';
  if (p.subscription_until && p.subscription_until < new Date().toISOString().slice(0, 10)) return 'انتهى اشتراكك. تواصل ويا إدارة النظام للتجديد.';
  return null;
}

async function enter() {
  $('#boot').hidden = false;
  try {
    await loadProfile();
    const block = profileBlocked(state.profile);
    if (block) { await sb.auth.signOut(); state.user = null; showAuth(block); return; }
    await loadAll();
    $('#me-name').textContent = state.profile.full_name || state.profile.email;
    $('#auth').hidden = true; $('#boot').hidden = true; $('#shell').hidden = false;
    applyTheme();
    renderBanner();
    await route();
    touchSeen();
    runNotifications();
    clearInterval(window.__tick);
    window.__tick = setInterval(async () => { try { await loadAll(); runNotifications(); } catch { } }, 5 * 60 * 1000);
  } catch (e) {
    $('#boot').hidden = true;
    showAuth('ما گدرنا نحمّل البيانات: ' + e.message);
  }
}

function applyTheme() {
  const th = state.profile?.settings?.theme;
  if (th && th !== 'auto') document.documentElement.dataset.theme = th; else delete document.documentElement.dataset.theme;
}
window.__applyTheme = applyTheme;

async function renderBanner() {
  const p = state.profile; const b = $('#banner'); let html = '';
  if (p.subscription_until && p.role !== 'admin') {
    const days = Math.round((new Date(p.subscription_until) - new Date()) / 86400000);
    if (days <= 7) html += `<div class="ban">اشتراكك ينتهي خلال ${days} يوم (${esc(p.subscription_until)}).</div>`;
  }
  const { data } = await sb.from('announcements').select('*').order('created_at', { ascending: false }).limit(1);
  const a = data?.[0]; let dismissed = null;
  try { dismissed = localStorage.getItem('sr_ann'); } catch { }
  if (a && dismissed !== a.id) html += `<div class="ban" id="ann"><b>${esc(a.title)}</b> ${esc(a.body || '')} <button class="link small" id="ann-x">إخفاء</button></div>`;
  b.innerHTML = html;
  const x = $('#ann-x'); if (x) x.onclick = () => { try { localStorage.setItem('sr_ann', a.id); } catch { } $('#ann').remove(); };
}

function showAuth(msg) {
  $('#shell').hidden = true; $('#boot').hidden = true; $('#auth').hidden = false;
  if (msg) toast(msg, 'err');
}

$('#login-form').onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target, btn = f.querySelector('button[type=submit]');
  busy(btn, true);
  const { data, error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
  busy(btn, false);
  if (error) return toast(error.message.includes('Invalid') ? 'البريد أو كلمة السر غلط' : error.message, 'err');
  state.user = data.user; enter();
};
$('#setup-link').onclick = () => { $('#login-form').hidden = true; $('#setup-form').hidden = false; };
$('#back-login').onclick = () => { $('#login-form').hidden = false; $('#setup-form').hidden = true; };
$('#setup-form').onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target, btn = f.querySelector('button[type=submit]');
  busy(btn, true);
  const { data, error } = await sb.auth.signUp({ email: f.email.value.trim(), password: f.password.value, options: { data: { full_name: f.full_name.value.trim(), setup_code: f.code.value.trim().toUpperCase() }, emailRedirectTo: location.protocol.startsWith('http') ? location.origin + location.pathname : undefined } });
  busy(btn, false);
  if (error) return toast(error.message, 'err');
  if (!data.session) { toast('انرسل رابط تأكيد لبريدك. أكّده وبعدين سجّل دخول.'); $('#back-login').click(); return; }
  state.user = data.user; enter();
};
$('#logout').onclick = async () => { await sb.auth.signOut(); location.hash = ''; location.reload(); };
$('#global-search').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { const q = e.target.value.trim(); location.hash = 'patients' + (q ? '/' + encodeURIComponent('q:' + q) : ''); if (location.hash === '#patients') route(); }
});

// اللغة: الإنگليزية تترجم الواجهة، وأسماء البروتوكولات تطلع بأسمائها الطبية
{
  const extra = {};
  for (const c of CONDITIONS) extra[c.ar] = c.name;
  for (const s of SOURCES) if (s.note) extra[s.note] = extra[s.note] || s.note;
  initI18n(extra);
  const lb = $('#lang-btn'), la = $('#lang-auth');
  lb.textContent = isEn() ? 'ع' : 'EN'; la.textContent = isEn() ? 'العربية' : 'English';
  lb.onclick = la.onclick = () => setLang(isEn() ? 'ar' : 'en');
}

(async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
  const { data } = await sb.auth.getSession();
  if (data.session) { state.user = data.session.user; enter(); } else showAuth();
  sb.auth.onAuthStateChange((ev, session) => { if (ev === 'SIGNED_OUT') { state.user = null; } else if (session) state.user = session.user; });
})();
