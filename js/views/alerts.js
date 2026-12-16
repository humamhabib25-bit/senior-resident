import { allAlerts, state } from '../store.js';
import { db } from '../supa.js';
import { $, $$, esc, toast } from '../ui.js';
import { sourceTitle } from '../engine.js';
import { askPermission, runNotifications } from '../notify.js';
import { refresh } from '../app.js';
import { alertItem } from './common.js';

export const title = 'التنبيهات';
export async function render(el) {
  const list = allAlerts();
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  const groups = [['high', 'مهمة'], ['med', 'للمتابعة'], ['watch', 'مضاعفات متوقعة بعد العمليات']];
  el.innerHTML = `
  ${perm !== 'granted' ? `<div class="card" style="margin-bottom:12px"><h3>فعّل إشعارات الجهاز</h3><p class="muted">حتى توصلك التنبيهات والتذكيرات ومواعيد العمليات كإشعار. ${perm === 'denied' ? 'الإشعارات مرفوضة من إعدادات المتصفح — فعّلها من هناك.' : ''}</p>${perm === 'default' ? '<button class="btn primary" id="perm">تفعيل الإشعارات</button>' : ''}</div>` : ''}
  ${groups.map(([lv, t], gi) => { const g = list.filter(a => a.level === lv); return g.length ? `<section class="card ${gi === 0 ? 'key' : 'sec'}"><h3>${t} <span class="badge">${g.length}</span></h3>${g.map(a => alertItem(a) + (a.reminder ? `<div style="margin:-4px 18px 6px"><button class="btn sm" data-done="${a.reminder.id}">تم</button></div>` : '')).join('')}</section>` : ''; }).join('') || '<div class="card empty">ماكو تنبيهات حالياً.</div>'}`;
  $('#perm', el)?.addEventListener('click', async () => { const r = await askPermission(); toast(r === 'granted' ? 'تفعّلت الإشعارات ✓' : 'ما تفعّلت'); runNotifications(); render(el); });
  $$('[data-done]', el).forEach(b => b.onclick = async () => { await db.update('reminders', b.dataset.done, { done: true }); refresh(); });
}
