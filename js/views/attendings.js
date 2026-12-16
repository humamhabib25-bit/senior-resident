import { state } from '../store.js';
import { db } from '../supa.js';
import { $$, esc, modal, field, inp, area, toast, confirmBox } from '../ui.js';
import { refresh } from '../app.js';
import { ic } from '../icons.js';

export const title = 'الاختصاصيين';
export async function render(el) {
  const count = (id, st) => state.patients.filter(p => p.attending_id === id && (!st || p.status === st)).length;
  el.innerHTML = `<div class="toolbar"><p class="muted small" style="margin:0;flex:1">كل مريض يدخل على اسم اختصاصي. الاختصاصي "الحالي" هو اللي مسوي اتاجمنت وياه هسه ويصير افتراضي للمرضى الجدد.</p><button class="btn primary" id="add">${ic('plus')}اختصاصي</button></div>
  <div class="grid g3">${state.attendings.map(a => `<section class="card"><h3>${esc(a.name)} ${a.is_current ? '<span class="badge green">الحالي</span>' : ''}</h3>
    <p class="muted" style="margin:0">${count(a.id, 'admitted')} راقد · ${count(a.id)} مريض كلي · ${state.ops.filter(o => o.attending_id === a.id && o.status === 'done').length} عملية أُجريت</p>
    ${a.phone ? `<p style="margin:6px 0 0" dir="ltr">${esc(a.phone)}</p>` : ''}${a.notes ? `<p class="small" dir="auto">${esc(a.notes)}</p>` : ''}
    <div style="margin-top:8px"><button class="btn sm" data-e="${a.id}">تعديل</button> <button class="icon-btn" data-d="${a.id}" aria-label="حذف">${ic('trash', 16)}</button></div></section>`).join('') || '<div class="card empty">ضيف الاختصاصي اللي انت وياه بالاتاجمنت.</div>'}</div>`;
  el.querySelector('#add').onclick = () => form();
  $$('[data-e]', el).forEach(b => b.onclick = () => form(state.attendings.find(a => a.id === b.dataset.e)));
  $$('[data-d]', el).forEach(b => b.onclick = async () => { if (await confirmBox('حذف', 'المرضى يبقون بس يصيرون بدون اختصاصي. متأكد؟')) { await db.remove('attendings', b.dataset.d); refresh(); } });
}
async function form(a = {}) {
  const v = await modal({ title: a.id ? 'تعديل اختصاصي' : 'اختصاصي جديد', body: field('الاسم *', inp('name', a.name, 'text', 'required')) + field('الهاتف', inp('phone', a.phone, 'tel')) + field('ملاحظات (أسلوبه، أيام العمليات…)', area('notes', a.notes, 3)) + `<label class="check"><input type="checkbox" name="is_current" ${a.is_current ?? !state.attendings.length ? 'checked' : ''}> الاتاجمنت الحالي</label>` });
  if (!v) return;
  try {
    if (v.is_current) for (const x of state.attendings.filter(x => x.is_current && x.id !== a.id)) await db.update('attendings', x.id, { is_current: false });
    const row = { name: v.name, phone: v.phone || null, notes: v.notes || null, is_current: !!v.is_current };
    a.id ? await db.update('attendings', a.id, row) : await db.insert('attendings', row);
    toast('انحفظ ✓'); refresh();
  } catch (e) { toast(e.message, 'err'); }
}
