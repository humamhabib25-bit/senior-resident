import { state } from '../store.js';
import { db } from '../supa.js';
import { $, $$, esc, modal, field, inp, area, sel, toast, localISO, STATUS_AR } from '../ui.js';
import { CONDITIONS, COMORBIDITIES } from '../kb/cts_vascular.js';
import { conditionFor } from '../engine.js';
import { patientRow, empty } from './common.js';
import { refresh } from '../app.js';
import { ic } from '../icons.js';
import { analysisOf, wardNames, SOURCES_AR } from '../store.js';

export const title = 'المرضى';
let filt = { status: 'admitted', att: '', q: '', sort: 'los' };

export async function render(el, arg) {
  if (arg && arg.startsWith('q:')) { filt.q = arg.slice(2); filt.status = 'all'; }
  el.innerHTML = `
  <div class="toolbar">
    <div class="seg" id="st">${[['admitted', 'راقدين'], ['outpatient', 'استشارية'], ['discharged', 'خرجوا'], ['all', 'الكل']].map(([v, t]) => `<button class="${filt.status === v ? 'on' : ''}" data-v="${v}">${t}</button>`).join('')}</div>
    ${sel('att', [['', 'كل الاختصاصيين'], ...state.attendings.map(a => [a.id, a.name])], filt.att, 'id="att"')}
    ${sel('sort', [['los', 'ترتيب: أيام الرقود'], ['name', 'ترتيب: الاسم'], ['bed', 'ترتيب: الردهة والغرفة'], ['alerts', 'ترتيب: التنبيهات']], filt.sort, 'id="sort"')}
    <input type="search" id="q" placeholder="بحث بالاسم أو الملف أو التشخيص" value="${esc(filt.q)}">
    <button class="btn primary" id="add">${ic('plus')}مريض</button>
  </div>
  <div id="list"></div>`;
  const draw = () => {
    const q = filt.q.toLowerCase();
    const list = state.patients.filter(p =>
      (filt.status === 'all' || p.status === filt.status) &&
      (!filt.att || p.attending_id === filt.att) &&
      (!q || [p.full_name, p.file_no, p.diagnosis, p.ward, p.room, p.bed, p.phone, p.summary, ...(p.tags || [])].join(' ').toLowerCase().includes(q)));
    const key = { los: p => -(analysisOf(p).los || 0), name: p => p.full_name, bed: p => (p.ward || '~') + String(p.room || p.bed || '~').padStart(6, '0'), alerts: p => -[...analysisOf(p).alerts, ...analysisOf(p).drugAlerts].filter(x => x.level === 'high').length }[filt.sort];
    list.sort((a, b) => (b.pinned - a.pinned) || (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
    $('#list', el).innerHTML = list.length ? `<div class="plist">${list.map(patientRow).join('')}</div>` : `<div class="card">${empty('ماكو مرضى بهذا البحث')}</div>`;
  };
  $$('#st button', el).forEach(b => b.onclick = () => { filt.status = b.dataset.v; $$('#st button', el).forEach(x => x.classList.toggle('on', x === b)); draw(); });
  $('#sort', el).onchange = (e) => { filt.sort = e.target.value; draw(); };
  $('#att', el).onchange = (e) => { filt.att = e.target.value; draw(); };
  $('#q', el).oninput = (e) => { filt.q = e.target.value; draw(); };
  $('#add', el).onclick = () => openPatientForm();
  draw();
}

const NEW_WARD = '__new__';
// المعلومات الشخصية + الدخول
export async function openPatientForm(p = {}) {
  const isNew = !p.id;
  const cur = state.attendings.find(a => a.is_current);
  const wards = wardNames();
  const v = await modal({
    title: isNew ? 'مريض جديد' : 'المعلومات الشخصية', wide: true, ok: 'حفظ',
    body: `<fieldset><legend>المريض</legend>
      <div class="row2">${field('الاسم الكامل *', inp('full_name', p.full_name, 'text', 'required'))}${field('رقم الملف', inp('file_no', p.file_no))}</div>
      <div class="row3">${field('العمر', inp('age', p.age, 'number', 'min="0" max="120"'))}${field('الجنس', sel('sex', [['', '—'], ['M', 'ذكر'], ['F', 'أنثى']], p.sex))}${field('فصيلة الدم', sel('blood_group', [['', '—'], ...['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(x => [x, x])], p.blood_group))}${field('رقم الهاتف', inp('phone', p.phone, 'tel', 'dir="ltr"'))}</div>
      <div class="row2">${field('العنوان', inp('address', p.address))}${field('اسم المرافق / ولي الأمر', inp('guardian_name', p.guardian_name))}</div>
      ${field('هاتف المرافق', inp('guardian_phone', p.guardian_phone, 'tel', 'dir="ltr"'))}</fieldset>
    <fieldset><legend>الدخول</legend>
      <div class="row2">${field('منين جاي المريض؟', sel('source', [['', '—'], ...Object.entries(SOURCES_AR)], p.source))}${field('تفاصيل (اسم الطبيب أو المستشفى أو القسم)', inp('source_detail', p.source_detail))}</div>
      <div class="row3">${field('الردهة', sel('ward', [['', '—'], ...wards.map(w => [w, w]), [NEW_WARD, '+ ردهة جديدة…']], p.ward || '', 'id="ward-sel"'))}<label class="field" id="new-ward" hidden><span>اسم الردهة الجديدة</span><input name="new_ward"></label>${field('رقم الغرفة (اختياري)', inp('room', p.room, 'text', 'dir="ltr"'))}${field('تاريخ الدخول', inp('admission_date', p.admission_date || localISO(), 'date'))}</div>
      <div class="row2">${field('الاختصاصي (يدخل على اسمه)', sel('attending_id', [['', '—'], ...state.attendings.map(a => [a.id, a.name])], p.attending_id ?? cur?.id ?? ''))}${field('الحالة', sel('status', [['admitted', 'راقد'], ['outpatient', 'استشاري / مراجع']].concat(p.status && !['admitted', 'outpatient'].includes(p.status) ? [[p.status, STATUS_AR[p.status]]] : []), p.status || 'admitted'))}</div>
      ${isNew ? field('التشخيص المبدئي', inp('diagnosis', '', 'text', 'dir="auto" placeholder="مثال: Lt spontaneous pneumothorax"')) : ''}
      <label class="check"><input type="checkbox" name="pinned" ${p.pinned ? 'checked' : ''}> تثبيت بأعلى القائمة</label></fieldset>
    ${isNew ? '<p class="note">التاريخ المرضي والبروتوكول والأمراض المرافقة تنضاف من قسم "التاريخ المرضي" بملف المريض.</p>' : ''}`,
    onOpen: (w) => { const s = w.querySelector('#ward-sel'), n = w.querySelector('#new-ward'); s.onchange = () => { n.hidden = s.value !== NEW_WARD; }; },
  });
  if (!v) return null;
  let ward = v.ward === NEW_WARD ? v.new_ward : v.ward;
  const row = {
    full_name: v.full_name, file_no: v.file_no || null, age: v.age ? Number(v.age) : null, sex: v.sex || null, blood_group: v.blood_group || null,
    phone: v.phone || null, address: v.address || null, guardian_name: v.guardian_name || null, guardian_phone: v.guardian_phone || null,
    source: v.source || null, source_detail: v.source_detail || null, ward: ward || null, room: v.room || null,
    admission_date: v.admission_date || null, attending_id: v.attending_id || null, status: v.status, pinned: !!v.pinned,
  };
  if (isNew && v.diagnosis) { row.diagnosis = v.diagnosis; const c = conditionFor(row); if (c) row.dx_key = c.key; }
  try {
    if (ward && !state.wards.some(w => w.name === ward)) await db.insert('wards', { name: ward, sort: state.wards.length }).catch(() => { });
    const saved = isNew ? await db.insert('patients', row) : await db.update('patients', p.id, row);
    toast('انحفظ');
    await refresh();
    if (isNew) location.hash = `patient/${saved.id}`;
    return saved;
  } catch (e) { toast(e.message, 'err'); return null; }
}

// التاريخ المرضي + ربط البروتوكول
export async function openHistoryForm(p) {
  const comorb = new Set(p.comorbidities || []);
  const extra = (p.comorbidities || []).filter(c => !COMORBIDITIES.includes(c)).join(', ');
  const v = await modal({
    title: 'التاريخ المرضي', wide: true, ok: 'حفظ',
    body: `${field('التشخيص', inp('diagnosis', p.diagnosis, 'text', 'dir="auto"'))}
      ${field('ربط بالبروتوكول (للاقتراحات والتنبيهات)', sel('dx_key', [['', 'Auto (from diagnosis)'], ...[...CONDITIONS].sort((x, y) => x.name.localeCompare(y.name)).map(c => [c.key, c.name])], p.dx_key || ''))}
      <div class="row2">${field('الشكوى الرئيسية (C/C)', inp('chief_complaint', p.chief_complaint, 'text', 'dir="auto"'))}${field('الحساسية', inp('allergies', p.allergies, 'text', 'dir="auto" placeholder="Penicillin, contrast…"'))}</div>
      ${field('القصة المرضية الحالية (HPI)', area('hpi', p.hpi, 3, 'dir="auto"'))}
      <div class="field"><span>الأمراض المرافقة</span><div class="checks">${COMORBIDITIES.map(c => `<label class="check"><input type="checkbox" data-group="comorbidities" name="cm_${c}" value="${c}" ${comorb.has(c) ? 'checked' : ''}>${c}</label>`).join('')}</div>${inp('comorb_extra', extra, 'text', 'placeholder="أخرى (افصل بفاصلة)" dir="auto"')}</div>
      <div class="row2">${field('السوابق المرضية (PMH)', area('past_medical', p.past_medical, 2, 'dir="auto"'))}${field('السوابق الجراحية (PSH)', area('past_surgical', p.past_surgical, 2, 'dir="auto"'))}</div>
      <div class="row2">${field('التاريخ العائلي', area('family_history', p.family_history, 2, 'dir="auto"'))}${field('التاريخ الاجتماعي (تدخين، عمل…)', area('social_history', p.social_history, 2, 'dir="auto"'))}</div>
      ${field('النبذة (تذكّرك بالمريض)', area('summary', p.summary, 2, 'dir="auto"'))}
      ${field('الخطة الحالية', area('plan', p.plan, 2, 'dir="auto"'))}`,
  });
  if (!v) return;
  const row = {
    diagnosis: v.diagnosis || null, dx_key: v.dx_key || null, chief_complaint: v.chief_complaint || null, allergies: v.allergies || null, hpi: v.hpi || null,
    comorbidities: [...(v.comorbidities || []), ...v.comorb_extra.split(/[,،]/).map(x => x.trim()).filter(Boolean)],
    past_medical: v.past_medical || null, past_surgical: v.past_surgical || null, family_history: v.family_history || null, social_history: v.social_history || null,
    summary: v.summary || null, plan: v.plan || null,
  };
  if (!row.dx_key) { const c = conditionFor(row); if (c) { row.dx_key = c.key; toast(`انربط ببروتوكول: ${c.ar}`); } }
  try { await db.update('patients', p.id, row); toast('انحفظ'); await refresh(); } catch (e) { toast(e.message, 'err'); }
}
