import { state, attName, patient } from '../store.js';
import { db } from '../supa.js';
import { $, $$, esc, modal, field, inp, area, sel, toast, localISO, fmtDate, fmtTime, monthName, OP_STATUS_AR, confirmBox, copyText } from '../ui.js';
import { PREOP_CHECKLIST } from '../kb/cts_vascular.js';
import { refresh } from '../app.js';
import { ic } from '../icons.js';

export const title = 'قوائم ومواعيد العمليات';
let view = { mode: 'month', y: new Date().getFullYear(), m: new Date().getMonth(), att: '', day: localISO() };

const pname = (o) => patient(o.patient_id)?.full_name || 'بدون مريض';
const visible = () => state.ops.filter(o => !view.att || o.attending_id === view.att);

export async function render(el) {
  el.innerHTML = `
  <div class="toolbar">
    <div class="seg" id="mode">${[['month', 'الشهر'], ['day', 'قائمة يوم'], ['list', 'القادمة'], ['waiting', 'الانتظار']].map(([v, t]) => `<button class="${view.mode === v ? 'on' : ''}" data-v="${v}">${t}</button>`).join('')}</div>
    ${sel('att', [['', 'كل الاختصاصيين'], ...state.attendings.map(a => [a.id, a.name])], view.att, 'id="att"')}
    <button class="btn primary" id="add">${ic('plus')}عملية</button>
  </div><div id="ops"></div>`;
  $$('#mode button', el).forEach(b => b.onclick = () => { view.mode = b.dataset.v; render(el); });
  $('#att', el).onchange = (e) => { view.att = e.target.value; draw(); };
  $('#add', el).onclick = () => openOpForm({ op_date: view.mode === 'day' ? view.day : '', attending_id: view.att || state.attendings.find(a => a.is_current)?.id });
  const box = $('#ops', el);
  const draw = () => { ({ month: drawMonth, day: drawDay, list: drawList, waiting: drawWaiting })[view.mode](box); };
  draw();
}

function drawMonth(box) {
  const first = new Date(view.y, view.m, 1);
  const start = new Date(first); start.setDate(1 - first.getDay());
  const t = localISO();
  const ops = visible();
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const iso = localISO(d);
    const dayOps = ops.filter(o => o.op_date === iso && o.status !== 'cancelled');
    cells.push(`<div class="d ${d.getMonth() !== view.m ? 'out' : ''} ${iso === t ? 'today' : ''}" data-d="${iso}"><b>${d.getDate()}</b>${dayOps.map(o => `<span class="op ${o.status}" title="${esc(o.procedure)}">${esc(o.procedure)}</span>`).join('')}</div>`);
  }
  const monthOps = ops.filter(o => o.op_date?.startsWith(`${view.y}-${String(view.m + 1).padStart(2, '0')}`));
  box.innerHTML = `<div class="card"><h3><span><button class="icon-btn" id="prev" aria-label="الشهر السابق">${ic('right')}</button> ${monthName(view.m)} ${view.y} <button class="icon-btn" id="next" aria-label="الشهر التالي">${ic('left')}</button></span>
    <span class="small muted">${monthOps.filter(o => o.status === 'done').length} أُجريت · ${monthOps.filter(o => ['planned', 'ready'].includes(o.status)).length} مجدولة</span></h3>
    <div class="cal">${['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'].map(x => `<div class="dh">${x}</div>`).join('')}${cells.join('')}</div>
    <p class="small muted">اضغط على أي يوم تشوف قائمة عملياته.</p></div>`;
  $('#prev', box).onclick = () => { view.m--; if (view.m < 0) { view.m = 11; view.y--; } drawMonth(box); };
  $('#next', box).onclick = () => { view.m++; if (view.m > 11) { view.m = 0; view.y++; } drawMonth(box); };
  $$('.d', box).forEach(c => c.onclick = () => { view.day = c.dataset.d; view.mode = 'day'; $$('#mode button').forEach(x => x.classList.toggle('on', x.dataset.v === 'day')); drawDay(box); });
}

function opRow(o, i, withDate = false) {
  const ck = o.checklist || {}; const tot = Object.keys(ck).length, ok = Object.values(ck).filter(Boolean).length;
  const p = patient(o.patient_id);
  return `<div class="oprow" data-id="${o.id}"><span class="num">${i + 1}</span>
    <div><b dir="auto">${esc(o.procedure)}</b><p>${p ? `<a href="#patient/${p.id}">${esc(p.full_name)}</a>${p.age ? ' · ' + p.age + 'y' : ''}${p.room ? ' · غرفة ' + esc(p.room) : p.bed ? ' · سرير ' + esc(p.bed) : ''}` : 'بدون مريض'} · ${esc(attName(o.attending_id))}${withDate && o.op_date ? ' · ' + fmtDate(o.op_date, true) : ''} ${fmtTime(o.op_time)} ${o.theatre ? '· صالة ' + esc(o.theatre) : ''}</p>
    ${tot ? `<div class="progress"><i style="width:${Math.round(ok / tot * 100)}%"></i></div><small class="muted">التحضير ${ok}/${tot}</small>` : ''}</div>
    <div style="display:grid;gap:4px;justify-items:end"><span class="badge ${o.status === 'ready' ? 'green' : o.status === 'postponed' ? 'amber' : ''}">${OP_STATUS_AR[o.status]}</span>
    <span class="no-print"><button class="icon-btn" data-up="${o.id}" aria-label="لفوق">${ic('up', 16)}</button><button class="icon-btn" data-down="${o.id}" aria-label="لجوه">${ic('down', 16)}</button><button class="btn sm" data-open="${o.id}">فتح</button></span></div></div>`;
}
function bindRows(box, list, redraw) {
  $$('[data-open]', box).forEach(b => b.onclick = () => openOpForm(state.ops.find(o => o.id === b.dataset.open)));
  const move = async (id, dir) => {
    const idx = list.findIndex(o => o.id === id), j = idx + dir;
    if (j < 0 || j >= list.length) return;
    [list[idx], list[j]] = [list[j], list[idx]];
    await Promise.all(list.map((o, i) => o.list_order === i + 1 ? null : db.update('operations', o.id, { list_order: i + 1 })));
    await refresh();
  };
  $$('[data-up]', box).forEach(b => b.onclick = () => move(b.dataset.up, -1));
  $$('[data-down]', box).forEach(b => b.onclick = () => move(b.dataset.down, 1));
}
function listText(day, list) {
  return `قائمة عمليات ${fmtDate(day, true)}${view.att ? ' — ' + attName(view.att) : ''}\n` + list.map((o, i) => {
    const p = patient(o.patient_id);
    return `${i + 1}. ${p?.full_name || ''}${p?.age ? ' (' + p.age + ')' : ''}${p?.room ? ' غرفة ' + p.room : p?.bed ? ' سرير ' + p.bed : ''} — ${o.procedure}${o.op_time ? ' — ' + fmtTime(o.op_time) : ''}`;
  }).join('\n');
}
function drawDay(box) {
  const list = visible().filter(o => o.op_date === view.day && o.status !== 'cancelled').sort((a, b) => a.list_order - b.list_order || (a.op_time || '').localeCompare(b.op_time || ''));
  box.innerHTML = `<div><div class="page-h"><h3>قائمة ${fmtDate(view.day, true)}</h3>
    <span class="no-print toolbar" style="margin:0">${inp('day', view.day, 'date', 'id="day" style="width:auto"')} <button class="btn sm" id="cp">${ic('copy', 14)}نسخ للواتساب</button> <button class="btn sm" id="pr">${ic('print', 14)}طباعة</button></span></h3>
    </div><div class="oplist">${list.map((o, i) => opRow(o, i)).join('') || '<p class="empty">ماكو عمليات بهذا اليوم.</p>'}</div></div>`;
  $('#day', box).onchange = (e) => { view.day = e.target.value; drawDay(box); };
  $('#cp', box).onclick = () => copyText(listText(view.day, list));
  $('#pr', box).onclick = () => window.print();
  bindRows(box, list);
}
function drawList(box) {
  const t = localISO();
  const list = visible().filter(o => o.op_date && o.op_date >= t && ['planned', 'ready', 'postponed'].includes(o.status));
  const groups = {};
  for (const o of list) (groups[o.op_date] ||= []).push(o);
  box.innerHTML = Object.keys(groups).length ? Object.entries(groups).map(([d, l]) => `<section class="sec"><h3>${fmtDate(d, true)} <span class="badge">${l.length}</span></h3><div class="oplist">${l.map((o, i) => opRow(o, i)).join('')}</div></section>`).join('') : '<div class="card empty">ماكو عمليات قادمة.</div>';
  for (const [d, l] of Object.entries(groups)) bindRows(box, l);
}
function drawWaiting(box) {
  const list = visible().filter(o => o.status === 'waiting' || (!o.op_date && o.status === 'planned'));
  box.innerHTML = `<div><p class="small muted">مرضى ينتظرون موعد. افتح العملية وحدد التاريخ حتى تنتقل للتقويم.</p><div class="oplist">${list.map((o, i) => opRow(o, i)).join('') || '<p class="empty">قائمة الانتظار فارغة.</p>'}</div></div>`;
  bindRows(box, list);
}

export async function openOpForm(o = {}) {
  const isNew = !o.id;
  const ck = { ...Object.fromEntries(PREOP_CHECKLIST.map(c => [c.key, false])), ...(o.checklist || {}) };
  const pts = state.patients.filter(p => p.status !== 'discharged' || p.id === o.patient_id);
  const v = await modal({
    title: isNew ? 'عملية جديدة' : 'تفاصيل العملية', wide: true, ok: 'حفظ', cancel: 'إغلاق',
    body: `${field('المريض', sel('patient_id', [['', '—'], ...pts.map(p => [p.id, `${p.full_name}${p.file_no ? ' — ' + p.file_no : ''}`])], o.patient_id || ''))}
    ${field('العملية *', inp('procedure', o.procedure, 'text', 'required dir="auto" placeholder="مثال: Fem-pop bypass (above knee) with GSV"'))}
    <div class="row3">${field('التاريخ', inp('op_date', o.op_date, 'date'))}${field('الوقت', inp('op_time', fmtTime(o.op_time), 'time'))}${field('الصالة', inp('theatre', o.theatre))}${field('الترتيب بالقائمة', inp('list_order', o.list_order || '', 'number', 'min="0"'))}</div>
    <div class="row2">${field('الاختصاصي', sel('attending_id', [['', '—'], ...state.attendings.map(a => [a.id, a.name])], o.attending_id || ''))}${field('الحالة', sel('status', Object.entries(OP_STATUS_AR), o.status || (o.op_date ? 'planned' : 'waiting')))}</div>
    <div class="field"><span>تحضير العملية</span><div class="checks">${PREOP_CHECKLIST.map(c => `<label class="check"><input type="checkbox" name="ck_${c.key}" ${ck[c.key] ? 'checked' : ''}>${esc(c.label)}</label>`).join('')}</div></div>
    ${field('ملاحظات', area('notes', o.notes, 3, 'dir="auto"'))}
    ${!isNew ? '<button type="button" class="btn ghost" id="del-op" style="color:var(--accent)">حذف العملية</button>' : ''}`,
    onOpen: (w, close) => {
      const d = $('#del-op', w);
      if (d) d.onclick = async () => { if (await confirmBox('حذف', 'تحذف هذي العملية؟')) { await db.remove('operations', o.id); close(null); toast('انحذفت'); refresh(); } };
    },
  });
  if (!v) return;
  const checklist = Object.fromEntries(PREOP_CHECKLIST.map(c => [c.key, !!v['ck_' + c.key]]));
  let status = v.status;
  if (status === 'waiting' && v.op_date) status = 'planned';
  if (status === 'planned' && Object.values(checklist).every(Boolean)) status = 'ready';
  const row = { patient_id: v.patient_id || null, procedure: v.procedure, op_date: v.op_date || null, op_time: v.op_time || null, theatre: v.theatre || null, list_order: v.list_order ? Number(v.list_order) : 0, attending_id: v.attending_id || null, status, checklist, notes: v.notes || null };
  try {
    if (isNew) await db.insert('operations', row); else await db.update('operations', o.id, row);
    toast(status === 'ready' && o.status !== 'ready' ? 'انحفظت — التحضير مكتمل والمريض جاهز ✓' : 'انحفظت ✓');
    await refresh();
  } catch (e) { toast(e.message, 'err'); }
}
