// يخزن واجهة التطبيق للفتح السريع، والبيانات دائماً من السيرفر
const CACHE = 'sr-v1.9.0';
const SHELL = ['./', 'index.html', 'css/style.css', 'manifest.json', 'icons/icon-192.png', 'js/app.js', 'js/config.js', 'js/supa.js', 'js/ui.js', 'js/store.js', 'js/engine.js', 'js/notify.js', 'js/catalog.js', 'js/icons.js', 'js/ai.js', 'js/report.js', 'js/kb/cts_vascular.js', 'js/kb/drug_rules.js', 'js/i18n.js', 'js/i18n_en.js', 'js/views/rails.js', 'js/motion.js', 'js/views/qbank.js', 'js/qbank/index.js', 'js/qbank/thoracic.js', 'js/qbank/vascular.js', 'js/qbank/general.js', 'js/qbank/cases.js', 'js/qbank/extra1.js', 'js/qbank/extra2.js', 'js/qbank/extra3.js', 'js/qbank/extra4.js', 'js/qbank/extra5.js', 'js/qbank/extra6.js', 'js/qbank/extra7.js', 'js/qbank/extra8.js',
  ...['common', 'dashboard', 'ward', 'patients', 'patient', 'operations', 'alerts', 'handover', 'attendings', 'library', 'books', 'settings', 'admin'].map(v => `js/views/${v}.js`)];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // الشبكة أولاً حتى توصل التحديثات، والكاش إذا ماكو نت
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '#alerts', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(ws => { for (const w of ws) { w.navigate(url); return w.focus(); } return self.clients.openWindow(url); }));
});
