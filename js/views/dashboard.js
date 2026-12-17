import { renderHome } from './rails.js';
import { state, allAlerts, analysisOf, wardNames, where } from '../store.js';
import { db } from '../supa.js';
import { esc, localISO, fmtDate, fmtTime, OP_STATUS_AR, modal, field, inp, toast, confirmBox } from '../ui.js';
import { alertItem } from './common.js';
import { openPatientForm } from './patients.js';
import { ic } from '../icons.js';
import { refresh } from '../app.js';

export const title = 'الردهات';
export async function render(el) { renderHome(el, 'all'); }

export async function manageWards() {
  const names = wardNames();
  const v = await modal({
    title: 'إدارة الردهات', ok: 'إضافة', cancel: 'إغلاق',
    body: `<div>${names.map(n => { const w = state.wards.find(x => x.name === n); const c = state.patients.filter(p => p.ward === n && p.status === 'admitted').length;
      return `<div class="medrow"><span>${esc(n)} <small class="muted">${c} راقد</small></span><span>${w ? `<button type="button" class="icon-btn" data-ren="${w.id}" aria-label="تسمية">${ic('edit', 16)}</button><button type="button" class="icon-btn" data-del="${w.id}" aria-label="حذف">${ic('trash', 16)}</button>` : '<small class="muted">من بيانات المرضى</small>'}</span></div>`; }).join('') || '<p class="muted small">ما مضاف ردهات.</p>'}</div>
      ${field('ردهة جديدة', inp('name', '', 'text', 'placeholder="مثال: ردهة جراحة الصدر — الطابق الثاني"'))}`,
    onOpen: (w, close) => {
      w.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { const x = state.wards.find(y => y.id === b.dataset.del); if (await confirmBox('حذف الردهة', `تحذف "${x.name}"؟ المرضى يبقون ومكتوب عندهم اسمها.`)) { await db.remove('wards', x.id); close(null); await refresh(); manageWards(); } });
      w.querySelectorAll('[data-ren]').forEach(b => b.onclick = async () => {
        const x = state.wards.find(y => y.id === b.dataset.ren);
        const r = await modal({ title: 'تغيير اسم الردهة', body: field('الاسم', inp('name', x.name, 'text', 'required')) });
        if (!r?.name || r.name === x.name) return;
        await db.update('wards', x.id, { name: r.name });
        for (const p of state.patients.filter(p => p.ward === x.name)) await db.update('patients', p.id, { ward: r.name });
        close(null); await refresh(); manageWards();
      });
    },
  });
  if (v?.name) { try { await db.insert('wards', { name: v.name, sort: state.wards.length }); toast('انضافت الردهة'); await refresh(); manageWards(); } catch (e) { toast(e.message.includes('duplicate') ? 'الردهة موجودة' : e.message, 'err'); } }
}
