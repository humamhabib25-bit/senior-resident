import { state, allAlerts, analysisOf, wardNames, where } from '../store.js';
import { db } from '../supa.js';
import { esc, localISO, fmtDate, fmtTime, OP_STATUS_AR, modal, field, inp, toast, confirmBox } from '../ui.js';
import { alertItem } from './common.js';
import { openPatientForm } from './patients.js';
import { ic } from '../icons.js';
import { refresh } from '../app.js';

export const title = 'الردهات';
export async function render(el) {
  const adm = state.patients.filter(p => p.status === 'admitted');
  const names = wardNames();
  const t = localISO();
  const todayOps = state.ops.filter(o => o.op_date === t && o.status !== 'cancelled');
  const hi = allAlerts().filter(a => a.level === 'high');
  const count = (w) => adm.filter(p => p.ward === w).length;
  const noWard = adm.filter(p => !p.ward).length;
  const hiIn = (w) => hi.filter(a => a.patient && a.patient.ward === w).length;
  const avgLos = adm.length ? Math.round(adm.reduce((s, p) => s + (analysisOf(p).los || 0), 0) / adm.length) : 0;
  el.innerHTML = `
  <div class="page-h"><div><h3>${fmtDate(t, true)}</h3><p>د. ${esc(state.profile.full_name || '')}</p></div>
    <div class="toolbar" style="margin:0"><button class="btn" id="wards">${ic('edit', 16)}إدارة الردهات</button><button class="btn primary" id="add-pt">${ic('plus')}مريض جديد</button></div></div>
  <div class="wardgrid">
    <a class="ward big" href="#ward/all">
      <span class="wl">كل الردهات</span><b>${adm.length}</b><span class="ws">مريض راقد</span>
      <div class="wfacts"><span>${names.length} ردهة</span><span>${todayOps.length} عملية اليوم</span><span>معدل الرقود ${avgLos} يوم</span>${hi.length ? `<span class="v-crit">${hi.length} تنبيه مهم</span>` : ''}</div>
    </a>
    ${names.map(w => `<a class="ward" href="#ward/${encodeURIComponent(w)}"><span class="wl">${esc(w)}</span><b>${count(w)}</b><span class="ws">راقد${hiIn(w) ? ` · <span class="v-crit">${hiIn(w)} تنبيه</span>` : ''}</span></a>`).join('')}
    ${noWard ? `<a class="ward" href="#ward/-"><span class="wl">بدون ردهة</span><b>${noWard}</b><span class="ws">راقد</span></a>` : ''}
    ${!names.length ? `<button class="ward add" id="add-ward">${ic('plus', 22)}<span class="wl">أضف أول ردهة</span></button>` : ''}
  </div>
  <div class="grid g2 sec">
    <section class="card"><h3>يحتاج انتباهك <a href="#alerts" class="small">الكل</a></h3>${hi.length ? hi.slice(0, 5).map(a => alertItem(a)).join('') : '<p class="muted small" style="margin:0">ماكو تنبيهات مهمة.</p>'}</section>
    <section class="card"><h3>عمليات اليوم <a href="#operations" class="small">التقويم</a></h3>${todayOps.length ? todayOps.map(o => { const p = state.patients.find(x => x.id === o.patient_id); return `<div class="al"><span class="dot ${o.status === 'ready' ? 'ok' : ''}"></span><div><b dir="auto">${esc(o.procedure)}</b><small>${fmtTime(o.op_time)} · ${esc(p?.full_name || '')} · ${OP_STATUS_AR[o.status]}</small></div></div>`; }).join('') : '<p class="muted small" style="margin:0">ماكو عمليات اليوم.</p>'}</section>
  </div>`;
  el.querySelector('#add-pt').onclick = () => openPatientForm();
  el.querySelector('#wards').onclick = () => manageWards();
  el.querySelector('#add-ward')?.addEventListener('click', () => manageWards());
}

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
