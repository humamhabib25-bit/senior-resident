// الإشعارات: إشعار المتصفح/الموبايل للتنبيهات الجديدة والتذكيرات والعمليات القريبة
import { state, allAlerts, settings } from './store.js';
import { localISO } from './ui.js';

const KEY = 'sr_notified_v1';
const seen = () => { try { return new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { return new Set(); } };
const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify([...s].slice(-800))); } catch { } };

export async function askPermission() {
  if (!('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'default') return Notification.requestPermission();
  return Notification.permission;
}

async function show(title, body, tag, url = '#alerts') {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const opts = { body, tag, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', dir: 'rtl', lang: 'ar', data: { url } };
    if (reg) await reg.showNotification(title, opts); else new Notification(title, opts);
  } catch { }
}

export function updateBell() {
  const n = allAlerts().filter(a => a.level === 'high').length;
  const b = document.getElementById('bell-count');
  if (b) { b.hidden = !n; b.textContent = n; }
  return n;
}

export async function runNotifications() {
  updateBell();
  const st = settings();
  if (!st.notify) return;
  const s = seen();
  const fresh = [];
  for (const a of allAlerts()) {
    if (a.level === 'watch') continue;
    if (a.level === 'med' && !st.notify_labs) continue;
    const id = `${localISO()}|${a.id}`;
    if (!s.has(id)) { s.add(id); fresh.push(a); }
  }
  // العمليات باچر واليوم
  if (st.notify_ops) {
    const t = localISO(), tm = localISO(new Date(Date.now() + 86400000));
    for (const o of state.ops.filter(o => ['planned', 'ready'].includes(o.status) && (o.op_date === t || o.op_date === tm))) {
      const id = `${t}|op:${o.id}`;
      if (!s.has(id)) { s.add(id); fresh.push({ level: 'op', text: `${o.op_date === t ? 'اليوم' : 'باچر'}: ${o.procedure}`, patient: state.patients.find(p => p.id === o.patient_id) }); }
    }
  }
  save(s);
  if (!fresh.length) return;
  if (fresh.length <= 3) for (const a of fresh) await show(a.patient ? a.patient.full_name : 'المقيم الأقدم', a.text, a.id || a.text, a.patient ? `#patient/${a.patient.id}` : '#alerts');
  else await show('المقيم الأقدم', `عندك ${fresh.length} تنبيه جديد — ${fresh.filter(a => a.level === 'high').length} منها مهمة`, 'digest');
}
