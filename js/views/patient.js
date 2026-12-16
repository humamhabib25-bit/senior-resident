import { LOC } from '../i18n.js';
import { state, patient, patientInvs, patientOps, patientMeds, analysisOf, attName, settings, where, SOURCES_AR, OUTCOME_AR } from '../store.js';
import { db, uploadFile, fileUrl, sb } from '../supa.js';
import { $, $$, esc, modal, field, inp, area, sel, toast, localISO, fmtDate, fmtTime, confirmBox, STATUS_AR, OP_STATUS_AR, copyText, attachPicker } from '../ui.js';
import { INVESTIGATION_TYPES } from '../kb/cts_vascular.js';
import { sourceTitle, dayNo, analyse, parseDate, daysBetween, today } from '../engine.js';
import { cat, PANELS, searchLabs, searchDrugs, labInfo, flag, brandsOf, loadCatalogs } from '../catalog.js';
import { openPatientForm, openHistoryForm } from './patients.js';
import { openOpForm } from './operations.js';
import { refresh } from '../app.js';
import { ic } from '../icons.js';
import { aiAllowed, aiCall, buildContext, labCatalogText, shrinkImage, md } from '../ai.js';
import { createReport, openReport, sendReport } from '../report.js';

export const title = 'ملف المريض';
let tab = 'overview';
const FREQ = ['OD', 'BD', 'TDS', 'QID', 'q4h', 'q6h', 'q8h', 'q12h', 'Nocte', 'PRN', 'STAT', 'Infusion', 'Weekly'];
const TABS = [['overview', 'النبذة'], ['personal', 'المعلومات الشخصية'], ['history', 'التاريخ المرضي'], ['meds', 'العلاجات'], ['labs', 'التحاليل المختبرية'], ['imaging', 'الأشعة التصويرية'], ['reports', 'تقارير أخرى'], ['opnotes', 'ملاحظات العملية'], ['opsched', 'موعد العملية'], ['discharge', 'تقرير الخروج'], ['daily', 'السجل اليومي'], ['plan', 'الخطوات والمضاعفات'], ['rem', 'التذكيرات'], ['pdf', 'ملفات PDF']];

const valSpan = (code, v) => { const l = labInfo(code); const f = flag(code, v); return `<span class="${f ? 'v-' + f : ''}"><b>${esc(l.abbr)}</b> ${esc(v)}${f === 'low' ? '↓' : f === 'high' ? '↑' : f === 'crit' ? '!' : ''}</span>`; };
const kv = (pairs) => `<dl class="kvgrid">${pairs.filter(([, v]) => v != null && v !== '').map(([k, v]) => `<div><dt>${esc(k)}</dt><dd dir="auto">${esc(v)}</dd></div>`).join('') || '<p class="muted small" style="margin:0">ماكو معلومات مسجلة.</p>'}</dl>`;
export const medDays = (m) => { const a = parseDate(m.start_date); if (!a) return null; const b = m.stop_date ? parseDate(m.stop_date) : today(); return Math.max(1, daysBetween(a, b) + (m.stop_date ? 0 : 1)); };
const byDateDesc = (list) => { const g = {}; for (const i of list) (g[i.inv_date] ||= []).push(i); return Object.entries(g).sort((a, b) => b[0].localeCompare(a[0])); };

export async function render(el, id) {
  const p = patient(id);
  if (!p) { el.innerHTML = '<div class="card empty">المريض مو موجود. <a href="#patients">رجوع</a></div>'; return; }
  const a = analysisOf(p);
  const invs = patientInvs(id);
  const ops = patientOps(id);
  const meds = patientMeds(id);
  const active = meds.filter(m => m.active).sort((x, y) => x.start_date.localeCompare(y.start_date));
  const stopped = meds.filter(m => !m.active).sort((x, y) => (y.stop_date || '').localeCompare(x.stop_date || ''));
  const reports = state.reports.filter(r => r.patient_id === id);
  const [notes, rems] = await Promise.all([
    db.list('progress_notes', q => q.eq('patient_id', id).order('note_date', { ascending: false }).order('created_at', { ascending: false })),
    db.list('reminders', q => q.eq('patient_id', id).order('due_at', { ascending: false })),
  ]);
  const urgent = [...a.drugAlerts, ...a.alerts].filter(x => x.level === 'high');
  const other = [...a.drugAlerts, ...a.alerts].filter(x => x.level !== 'high');
  const flagged = Object.entries(a.latest).filter(([k, x]) => flag(k, x.v));
  const isLab = (i) => i.kind === 'lab';
  const labs = invs.filter(isLab), imaging = invs.filter(i => i.kind === 'imaging'), otherReps = invs.filter(i => i.kind === 'report');
  const done = ops.filter(o => o.status === 'done'), planned = ops.filter(o => ['waiting', 'planned', 'ready', 'postponed'].includes(o.status));

  el.innerHTML = `
  <div class="pt-head">
    <div>
      <h3>${esc(p.full_name)} ${p.outcome ? `<span class="outcome ${p.outcome}">${esc(OUTCOME_AR[p.outcome])}</span>` : `<span class="badge ${p.status === 'admitted' ? 'green' : ''}">${STATUS_AR[p.status]}</span>`}</h3>
      <div class="facts">
        ${p.file_no ? `<span>ملف <b>${esc(p.file_no)}</b></span>` : ''}
        ${p.age ? `<span><b>${p.age}</b> سنة ${p.sex === 'M' ? 'ذكر' : p.sex === 'F' ? 'أنثى' : ''}</span>` : ''}
        ${where(p) ? `<span><b>${esc(where(p))}</b></span>` : ''}
        <span>الاختصاصي <b>${esc(attName(p.attending_id))}</b></span>
        <span>دخل ${fmtDate(p.admission_date)}${p.discharge_date ? ' · خرج ' + fmtDate(p.discharge_date) : ''}</span>
        ${p.source ? `<span>${esc(SOURCES_AR[p.source] || p.source)}</span>` : ''}
        ${a.egfr != null ? `<span>eGFR <b class="${a.egfr < 30 ? 'v-crit' : a.egfr < 60 ? 'v-high' : ''}">${a.egfr}</b></span>` : ''}
      </div>
      <div class="facts"><span dir="auto"><b>${esc(p.diagnosis || 'بدون تشخيص')}</b></span><span>${esc(a.phase.label)}</span>${p.allergies ? `<span class="badge red">حساسية: ${esc(p.allergies)}</span>` : ''}</div>
      <div class="actions no-print">
        <button class="btn primary" id="add-day">${ic('plus')}نتائج اليوم</button>
        <button class="btn" id="add-med">${ic('pill')}علاج</button>
        <button class="btn" id="add-op">${ic('scalpel')}عملية</button>
        ${aiAllowed() ? `<button class="btn" id="ai">${ic('spark')}المساعد الذكي</button>` : ''}
        <button class="btn" id="pdf">${ic('file')}تقرير PDF</button>
        <button class="btn ghost icon" id="copy" title="نسخ ملخص" aria-label="نسخ ملخص">${ic('copy')}</button>
      </div>
    </div>
    <div class="losbox"><b>${a.los ?? '—'}</b><small>${p.status === 'admitted' ? 'يوم رقود' : 'أيام الرقود'}</small></div>
  </div>
  ${urgent.length ? `<section class="card key"><h3>يحتاج انتباه</h3>${urgent.map(x => alertRow(x)).join('')}</section>` : ''}
  <div class="tabs no-print">${TABS.map(([k, t]) => `<button data-t="${k}" class="${tab === k ? 'on' : ''}">${t}${k === 'meds' && active.length ? ` (${active.length})` : k === 'pdf' && reports.length ? ` (${reports.length})` : ''}</button>`).join('')}</div>
  <div id="tab"></div>`;

  function alertRow(x) {
    return `<div class="al ${x.level === 'high' ? 'high' : ''}"><span class="dot ${x.level === 'high' ? 'high' : ''}"></span><div><span class="txt" dir="auto">${x.drug ? ic('pill', 14) + ' ' : ''}${esc(x.text)}</span>${x.meta || x.ref ? `<small dir="auto">${esc([x.meta, x.ref && x.ref !== 'drugs' ? sourceTitle(x.ref) : ''].filter(Boolean).join(' · '))}</small>` : ''}</div></div>`;
  }
  const secHead = (t, btns = '') => `<div class="page-h" style="margin:0 0 10px"><h3>${t}</h3><div class="toolbar no-print" style="margin:0">${btns}</div></div>`;
  const fileBtn = (i) => i.file_path ? `<button class="btn sm" data-file="${esc(i.file_path)}">${ic('file', 14)}المرفق</button>` : '';
  const invTools = (i) => `<span class="no-print">${fileBtn(i)}<button class="icon-btn" data-edit-inv="${i.id}" aria-label="تعديل">${ic('edit', 16)}</button><button class="icon-btn" data-del-inv="${i.id}" aria-label="حذف">${ic('trash', 16)}</button></span>`;
  const dayLabel = (d) => { const n = dayNo(p, d); return `${fmtDate(d, true)}${n > 0 ? ` <span class="badge">اليوم ${n} من الرقود</span>` : ''}`; };

  const T = {
    overview: () => `<div class="grid g3">
      <section class="card"><h3>النبذة والخطة <button class="icon-btn no-print" id="edit-sum" aria-label="تعديل">${ic('edit', 16)}</button></h3>
        <p style="margin:0;white-space:pre-wrap" dir="auto">${esc(p.summary || 'ماكو نبذة.')}</p>
        ${p.plan ? `<p class="small" style="margin:8px 0 0" dir="auto"><b>الخطة:</b> ${esc(p.plan)}</p>` : ''}</section>
      <section class="card"><h3>العلاجات الحالية <span class="badge">${active.length}</span></h3>
        ${active.length ? active.map(m => `<div class="medrow"><div class="ltr med-active">${esc(m.drug_name)} <span style="font-weight:400">${esc([m.dose, m.route, m.freq].filter(Boolean).join(' '))}</span></div><small>اليوم ${medDays(m)}</small></div>`).join('') : '<p class="muted small" style="margin:0">ماكو علاجات.</p>'}</section>
      <section class="card"><h3>آخر النتائج غير الطبيعية</h3>
        ${flagged.length ? `<div class="vals">${flagged.map(([k, x]) => valSpan(k, x.v)).join('')}</div>` : `<p class="muted small" style="margin:0">${Object.keys(a.latest).length ? 'كل آخر القيم طبيعية.' : 'ماكو تحاليل بعد.'}</p>`}
        ${other.length ? `<details class="more"><summary>${other.length} ملاحظة للمتابعة</summary>${other.map(x => alertRow(x)).join('')}</details>` : ''}</section>
    </div>`,

    personal: () => `<section class="card">${secHead('المعلومات الشخصية', `<button class="btn sm" id="edit-personal">${ic('edit', 14)}تعديل</button>`)}
      ${kv([['الاسم الكامل', p.full_name], ['رقم الملف', p.file_no], ['العمر', p.age ? p.age + ' سنة' : ''], ['الجنس', p.sex === 'M' ? 'ذكر' : p.sex === 'F' ? 'أنثى' : ''], ['فصيلة الدم', p.blood_group], ['رقم الهاتف', p.phone], ['العنوان', p.address], ['المرافق', p.guardian_name], ['هاتف المرافق', p.guardian_phone],
        ['منين جاي', p.source ? SOURCES_AR[p.source] : ''], ['تفاصيل المصدر', p.source_detail], ['الردهة', p.ward], ['الغرفة', p.room], ['الاختصاصي', attName(p.attending_id)], ['تاريخ الدخول', fmtDate(p.admission_date)]])}
      <p class="no-print" style="margin:16px 0 0"><button class="btn sm ghost" id="del-patient" style="color:var(--danger)">${ic('trash', 14)}حذف المريض نهائياً</button></p></section>`,

    history: () => `<section class="card">${secHead('التاريخ المرضي', `<button class="btn sm" id="edit-history">${ic('edit', 14)}تعديل</button>`)}
      ${kv([['التشخيص', p.diagnosis], ['البروتوكول المرتبط', a.cond ? a.cond.name : 'غير مرتبط'], ['الشكوى الرئيسية', p.chief_complaint], ['القصة المرضية', p.hpi], ['الأمراض المرافقة', (p.comorbidities || []).join('، ')], ['الحساسية', p.allergies],
        ['السوابق المرضية', p.past_medical], ['السوابق الجراحية', p.past_surgical], ['التاريخ العائلي', p.family_history], ['التاريخ الاجتماعي', p.social_history]])}</section>`,

    meds: () => `<section class="card">${secHead('العلاجات', `<button class="btn sm primary" id="add-med2">${ic('plus', 14)}علاج</button>`)}
      ${active.length ? `<div class="scroll"><table class="stack medtbl"><thead><tr><th>العلاج الحالي</th><th>الجرعة</th><th>البدء</th><th>المدة</th><th></th></tr></thead><tbody>${active.map(m => `<tr class="med-active"><td class="ltr" data-l="العلاج">${esc(m.drug_name)}${m.brand ? ` <small class="muted">(${esc(m.brand)})</small>` : ''}</td><td class="ltr" data-l="الجرعة">${esc([m.dose, m.route, m.freq].filter(Boolean).join(' '))}</td><td data-l="البدء">${fmtDate(m.start_date)}</td><td data-l="المدة">اليوم ${medDays(m)}</td><td class="no-print"><button class="btn sm" data-stop="${m.id}">إلغاء</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">ماكو علاجات حالية.</p>'}
      ${stopped.length ? `<h4 class="muted" style="margin:18px 0 6px;font-weight:500">العلاجات الملغاة</h4><div class="scroll"><table class="stack medtbl"><tbody>${stopped.map(m => `<tr class="med-stopped"><td class="ltr" data-l="العلاج">${esc(m.drug_name)}</td><td class="ltr" data-l="الجرعة">${esc([m.dose, m.route, m.freq].filter(Boolean).join(' '))}</td><td data-l="البدء">${fmtDate(m.start_date)}</td><td data-l="الإلغاء">${fmtDate(m.stop_date)}</td><td data-l="المدة">${medDays(m)} يوم</td><td class="no-print"><button class="icon-btn" data-delmed="${m.id}" aria-label="حذف">${ic('trash', 16)}</button></td></tr>`).join('')}</tbody></table></div>` : ''}
      ${p.meds ? `<p class="note ltr">نص قديم: ${esc(p.meds)}</p>` : ''}</section>`,

    labs: () => `${secHead('التحاليل المختبرية', `<button class="btn sm" id="lab-tbl">${ic('flask', 14)}${el.__labTbl ? 'حسب التاريخ' : 'جدول المقارنة'}</button><button class="btn sm primary" id="add-lab">${ic('plus', 14)}تحاليل</button>`)}
      ${el.__labTbl ? labsTable() : (labs.length ? byDateDesc(labs).map(([d, l]) => `<div class="dateblock"><header><b>${dayLabel(d)}</b></header>
        ${l.map(i => { const vals = Object.entries(i.values || {}).filter(([, v]) => v !== '' && v != null).sort((x, y) => (cat.byCode[x[0]]?.sort ?? 999) - (cat.byCode[y[0]]?.sort ?? 999));
          return `${vals.length ? `<div class="labgrid">${vals.map(([k, v]) => { const lb = labInfo(k), f = flag(k, v); return `<div><span>${esc(lb.abbr)}</span><span class="${f ? 'v-' + f : ''}">${esc(v)}${f === 'low' ? ' ↓' : f === 'high' ? ' ↑' : f === 'crit' ? ' !' : ''} <small class="muted">${esc(lb.unit || '')}</small></span></div>`; }).join('')}</div>` : ''}
          ${i.result_text || (!vals.length && i.subtype) ? `<div class="dbody"><p dir="auto"><b>${esc(i.subtype !== 'Labs' ? i.subtype : '')}</b> ${esc(i.result_text || '')}</p></div>` : ''}
          <div class="dbody" style="padding-top:0;text-align:end">${invTools(i)}</div>`; }).join('')}</div>`).join('') : '<div class="card empty">ماكو تحاليل. اضغط "تحاليل".</div>')}`,

    imaging: () => `${secHead('الأشعة التصويرية', `<button class="btn sm primary" id="add-img">${ic('plus', 14)}أشعة</button>`)}${invBlocks(imaging, 'ماكو أشعة مسجلة.')}`,
    reports: () => `${secHead('تقارير أخرى (دوبلر، إيكو، ECG، استشارات…)', `<button class="btn sm primary" id="add-rep">${ic('plus', 14)}تقرير</button>`)}${invBlocks(otherReps, 'ماكو تقارير مسجلة.')}`,

    opnotes: () => `${secHead('ملاحظات العملية', '')}${ops.filter(o => o.status !== 'cancelled').length ? ops.filter(o => o.status !== 'cancelled').sort((x, y) => (y.op_date || '').localeCompare(x.op_date || '')).map(o => `<div class="dateblock"><header><b>${o.op_date ? fmtDate(o.op_date, true) : 'بدون موعد'} — <span dir="auto">${esc(o.procedure)}</span></b><span><span class="badge">${OP_STATUS_AR[o.status]}</span> <button class="btn sm no-print" data-opnote="${o.id}">${ic('edit', 14)}${o.op_note || o.op_findings ? 'تعديل' : 'كتابة'} الملاحظة</button></span></header>
      <div class="dbody">${kv([['الجرّاحون', o.surgeons], ['التخدير', o.anaesthesia], ['المدة', o.duration_min ? o.duration_min + ' دقيقة' : ''], ['الموجودات (Findings)', o.op_findings], ['تفاصيل العملية', o.op_note], ['النزف التقديري', o.ebl], ['المضاعفات أثناء العملية', o.op_complications], ['أوامر ما بعد العملية', o.post_op_orders]])}</div></div>`).join('') : '<div class="card empty">ماكو عمليات. حدد موعد من "موعد العملية".</div>'}`,

    opsched: () => `${secHead('موعد العملية', `<button class="btn sm primary" id="add-op2">${ic('plus', 14)}تحديد موعد عملية</button>`)}
      ${planned.length ? `<div class="oplist">${planned.map((o, i) => { const ck = o.checklist || {}; const tot = Object.keys(ck).length, ok = Object.values(ck).filter(Boolean).length;
        return `<div class="oprow"><span class="num">${i + 1}</span><div><b dir="auto">${esc(o.procedure)}</b><p>${o.op_date ? fmtDate(o.op_date, true) : 'بقائمة الانتظار'} ${fmtTime(o.op_time)} · ${esc(attName(o.attending_id))}${o.theatre ? ' · صالة ' + esc(o.theatre) : ''}</p>${tot ? `<div class="progress"><i style="width:${Math.round(ok / tot * 100)}%"></i></div><small class="muted">التحضير ${ok}/${tot}</small>` : ''}</div><div><span class="badge ${o.status === 'ready' ? 'green' : ''}">${OP_STATUS_AR[o.status]}</span> <button class="btn sm" data-op="${o.id}">فتح</button></div></div>`; }).join('')}</div>` : '<div class="card empty">ماكو عملية مجدولة.</div>'}
      ${done.length ? `<p class="note">أُجريت ${done.length} عملية سابقاً — شوف "ملاحظات العملية".</p>` : ''}`,

    discharge: () => `<section class="card ${p.outcome ? '' : 'key calm'}">${secHead('تقرير الخروج', `<button class="btn sm ${p.outcome ? '' : 'primary'}" id="discharge">${ic(p.outcome ? 'edit' : 'check', 14)}${p.outcome ? 'تعديل' : 'تخريج المريض'}</button>`)}
      ${p.outcome ? `<p style="margin:0 0 12px"><span class="outcome ${p.outcome}">${esc(OUTCOME_AR[p.outcome])}</span></p>${kv([[p.outcome === 'died' ? 'تاريخ ووقت الوفاة' : 'تاريخ الخروج', p.outcome === 'died' && p.death_at ? new Date(p.death_at).toLocaleString(LOC(), { dateStyle: 'medium', timeStyle: 'short' }) : fmtDate(p.discharge_date)], ['أيام الرقود', a.los], ['نُقل إلى', p.transfer_to], ['سبب الوفاة', p.cause_of_death], ['ملخص الحالة', p.discharge_summary], ['علاجات الخروج', p.discharge_meds], ['المتابعة والتعليمات', p.followup]])}`
        : '<p class="muted" style="margin:0">المريض بعده راقد. عند الخروج حدد مصيره: خرج متحسناً، بنفس وضعه، نُقل لمستشفى آخر، على مسؤوليته، أو متوفى.</p>'}</section>`,

    daily: dailyHTML, plan: planHTML, rem: remHTML,

    pdf: () => `${secHead('ملفات PDF', `<button class="btn sm primary" id="mk-pdf">${ic('file', 14)}إنشاء تقرير كامل الآن</button>`)}
      <p class="small muted" style="margin-top:0">التقرير يشمل كل رحلة المريض: المعلومات، التاريخ المرضي، العلاجات، التحاليل، الأشعة، التقارير، العمليات، السجل اليومي، والخروج. ينحفظ بالسيرفر، والاختصاصي يگدر يطلبه بالواتساب بكتابة اسم المريض.</p>
      ${reports.length ? `<div class="plist">${reports.map(r => `<div class="prow" style="grid-template-columns:auto minmax(0,1fr) auto"><span class="los">${ic('file', 22)}</span><div><h4>${r.kind === 'discharge' ? 'تقرير الخروج' : 'تقرير الحالة الكامل'}</h4><p>${new Date(r.created_at).toLocaleString(LOC(), { dateStyle: 'medium', timeStyle: 'short' })}</p></div><div class="meta" style="grid-auto-flow:column;align-items:center"><button class="btn sm" data-open-rep="${r.id}">فتح</button><button class="btn sm" data-send-rep="${r.id}">إرسال للاختصاصي</button><button class="icon-btn" data-del-rep="${r.id}" aria-label="حذف">${ic('trash', 16)}</button></div></div>`).join('')}</div>` : '<div class="card empty">ما مسوّى تقرير بعد.</div>'}`,
  };

  function invBlocks(list, emptyText) {
    if (!list.length) return `<div class="card empty">${emptyText}</div>`;
    return byDateDesc(list).map(([d, l]) => `<div class="dateblock"><header><b>${dayLabel(d)}</b></header>${l.map(i => `<div class="dbody" style="border-top:1px solid var(--line)"><div class="medrow" style="border:0;padding:0"><b dir="auto">${esc(i.subtype)}${i.flagged ? ' <span class="badge red">مهم</span>' : ''}</b>${invTools(i)}</div>${i.result_text ? `<p dir="auto" style="margin-top:4px">${esc(i.result_text)}</p>` : ''}</div>`).join('')}</div>`).join('');
  }
  function labsTable() {
    const codes = Object.keys(a.series).sort((x, y) => (cat.byCode[x]?.sort ?? 999) - (cat.byCode[y]?.sort ?? 999));
    if (!codes.length) return '<div class="card empty">ماكو قيم تحاليل.</div>';
    const dates = [...new Set(codes.flatMap(c => a.series[c].map(x => x.d)))].sort().reverse();
    return `<div class="card" style="padding:0"><div class="scroll"><table class="labtbl" dir="ltr"><thead><tr><th>Test</th>${dates.map(d => `<th>${d.slice(5).replace('-', '/')}<br><small>D${dayNo(p, d) ?? ''}</small></th>`).join('')}<th>Ref</th></tr></thead><tbody>
      ${codes.map(c => { const l = labInfo(c); return `<tr><td><b>${esc(l.abbr)}</b> <small class="muted">${esc(l.unit || '')}</small></td>${dates.map(d => { const x = [...a.series[c]].reverse().find(s => s.d === d); const f = x ? flag(c, x.v) : ''; return `<td class="${f ? 'v-' + f : ''}">${x ? x.v : ''}</td>`; }).join('')}<td class="muted small">${l.ref_low ?? ''}${l.ref_low != null || l.ref_high != null ? '–' : ''}${l.ref_high ?? ''}</td></tr>`; }).join('')}
    </tbody></table></div></div>`;
  }
  function dailyHTML() {
    const days = {};
    const add = (d, e) => { if (!d) return; (days[d] ||= []).push(e); };
    for (const i of invs) add(i.inv_date, { t: 'inv', o: i, k: i.created_at });
    for (const n of notes) add(n.note_date, { t: 'note', o: n, k: n.created_at });
    for (const m of meds) { add(m.start_date, { t: 'medstart', o: m, k: m.created_at }); if (m.stop_date) add(m.stop_date, { t: 'medstop', o: m, k: 'z' }); }
    for (const o of ops) if (o.op_date) add(o.op_date, { t: 'op', o, k: '0' });
    if (p.status === 'admitted') days[localISO()] ||= [];
    const dates = Object.keys(days).sort().reverse();
    if (!dates.length) return '<div class="card empty">ماكو سجلات بعد.</div>';
    return dates.map(d => `<div class="dateblock"><header><b>${dayLabel(d)}</b><button class="btn sm no-print" data-addday="${d}">${ic('plus', 14)}إضافة</button></header>
        ${days[d].sort((x, y) => String(x.k).localeCompare(String(y.k))).map(entryHTML).join('') || '<div class="entry"><span></span><p class="muted small">ماكو شي مسجل لهذا اليوم.</p><span></span></div>'}</div>`).join('');
  }
  function entryHTML(e) {
    const o = e.o;
    if (e.t === 'inv') {
      const vals = Object.entries(o.values || {}).filter(([, v]) => v !== '' && v != null).sort((x, y) => (cat.byCode[x[0]]?.sort ?? 999) - (cat.byCode[y[0]]?.sort ?? 999));
      return `<div class="entry">${ic(o.kind === 'lab' ? 'flask' : o.kind === 'imaging' ? 'scan' : 'file')}<div><b>${o.kind === 'lab' && o.subtype === 'Labs' ? 'تحاليل' : esc(o.subtype)}</b>${vals.length ? `<div class="vals" style="justify-content:flex-start;margin-top:3px">${vals.map(([k, v]) => valSpan(k, v)).join('')}</div>` : ''}${o.result_text ? `<p dir="auto">${esc(o.result_text)}</p>` : ''}</div><div class="tools no-print">${invTools(o)}</div></div>`;
    }
    if (e.t === 'note') return `<div class="entry">${ic('note')}<div><p dir="auto">${esc(o.note)}</p></div><div class="tools no-print"><button class="icon-btn" data-del-note="${o.id}" aria-label="حذف">${ic('trash', 16)}</button></div></div>`;
    if (e.t === 'medstart') return `<div class="entry">${ic('pill')}<div>بدأ <b class="ltr">${esc(o.drug_name)}</b> <span class="ltr">${esc([o.dose, o.route, o.freq].filter(Boolean).join(' '))}</span></div><span></span></div>`;
    if (e.t === 'medstop') return `<div class="entry">${ic('pill')}<div class="muted">انلغى <span class="ltr">${esc(o.drug_name)}</span> بعد ${medDays(o)} يوم</div><span></span></div>`;
    if (e.t === 'op') return `<div class="entry">${ic('scalpel')}<div><b dir="auto">${esc(o.procedure)}</b> <span class="badge">${OP_STATUS_AR[o.status]}</span></div><div class="tools no-print"><button class="icon-btn" data-op="${o.id}" aria-label="فتح">${ic('edit', 16)}</button></div></div>`;
    return '';
  }
  function planHTML() {
    return `<div class="grid g2">
      <section class="card"><h3>الخطوة الجاية · ${esc(a.phase.label)}</h3>
        ${a.steps.length ? `<ol class="steps ltr">${a.steps.map(s => `<li>${esc(s.text)}${s.ref ? `<small>${esc(sourceTitle(s.ref))}</small>` : ''}</li>`).join('')}</ol>` : `<p class="muted small">${a.cond ? 'ماكو خطوات لهذه المرحلة.' : 'اربط المريض ببروتوكول من "التاريخ المرضي".'}</p>`}</section>
      <section class="card"><h3>مضاعفات انتبه لها${a.phase.phase === 'postop' ? ' · POD ' + a.phase.pod : ''}</h3>
        ${a.watch.length ? a.watch.map(c => `<div class="al ltr"><span class="dot"></span><div><b>${esc(c.name)}</b> <small style="display:inline">POD ${c.from}–${c.to > 365 ? '∞' : c.to}</small><small>Watch: ${esc(c.watch)}</small><small>Action: ${esc(c.action)}</small></div></div>`).join('') : '<p class="muted small">ماكو مضاعفات متوقعة بهذي المرحلة.</p>'}
        ${a.cond?.redflags?.length ? `<p class="small ltr" style="color:var(--danger);margin:8px 0 0">${a.cond.redflags.map(esc).join('<br>')}</p>` : ''}</section>
      <section class="card"><h3>فحوصات ناقصة حسب البروتوكول</h3>
        ${a.missing.length ? `<div class="chips">${a.missing.map(m => `<button class="chip miss" data-m="${esc(m)}">${esc(m)}</button>`).join('')}</div>` : '<p class="muted small">كل الفحوصات الأساسية مسجلة.</p>'}</section>
    </div><p class="note">الاقتراحات تذكير مبني على الإرشادات المذكورة، وما تعوّض تقييمك السريري ولا قرار الاختصاصي.</p>`;
  }
  function remHTML() {
    return `<form id="rem-form" class="card"><div class="row2">${field('التذكير', inp('title', '', 'text', 'required placeholder="مثال: إعادة K بعد 6 ساعات"'))}${field('الوقت', inp('due_at', new Date(Date.now() + 6 * 3600e3 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16), 'datetime-local', 'required'))}</div>
      <div class="chips">${[['بعد ساعتين', 2], ['بعد 6 ساعات', 6], ['بعد 12 ساعة', 12], ['باچر الصبح', 'am'], ['بعد 3 أيام', 72]].map(([t, h]) => `<button type="button" class="chip quick" data-h="${h}">${t}</button>`).join('')}</div><div><button class="btn primary">إضافة تذكير</button></div></form>
      <div class="card sec">${rems.map(r => `<label class="check"><input type="checkbox" data-rem="${r.id}" ${r.done ? 'checked' : ''}><span style="${r.done ? 'text-decoration:line-through;color:var(--muted)' : ''}">${esc(r.title)}</span><small class="muted" style="margin-inline-start:auto">${new Date(r.due_at).toLocaleString(LOC(), { dateStyle: 'medium', timeStyle: 'short' })}</small></label>`).join('') || '<p class="muted small" style="margin:0">ماكو تذكيرات.</p>'}</div>`;
  }

  const drawTab = () => { $('#tab', el).innerHTML = T[tab](); $$('.tabs button', el).forEach(b => b.classList.toggle('on', b.dataset.t === tab)); bindTab(); };
  const on = (sel, fn) => { const x = $(sel, el); if (x) x.onclick = fn; };
  function bindTab() {
    on('#edit-sum', async () => { const v = await modal({ title: 'النبذة والخطة', body: field('النبذة', area('summary', p.summary, 4, 'dir="auto"')) + field('الخطة', area('plan', p.plan, 3, 'dir="auto"')) }); if (v) { await db.update('patients', id, { summary: v.summary || null, plan: v.plan || null }); toast('انحفظ'); refresh(); } });
    on('#edit-personal', () => openPatientForm(p));
    on('#del-patient', async () => {
      if (!await confirmBox('حذف المريض', `راح ينحذف ${p.full_name} وكل تحاليله وأشعته وعلاجاته وعملياته وتقاريره وملفاته نهائياً. ما يمكن التراجع.`, 'حذف نهائي')) return;
      try {
        const dir = `${state.user.id}/${p.id}`;
        const { data } = await sb.storage.from('reports').list(dir, { limit: 1000 });
        if (data?.length) await sb.storage.from('reports').remove(data.map(f => `${dir}/${f.name}`));
        await db.remove('patients', p.id);
        toast('انحذف المريض'); location.hash = 'dashboard'; await refresh();
      } catch (e) { toast(e.message, 'err'); }
    });
    on('#edit-history', () => openHistoryForm(p));
    on('#add-med2', () => openMedForm(p));
    on('#add-lab', () => openDayForm(p, { date: localISO() }));
    on('#lab-tbl', () => { el.__labTbl = !el.__labTbl; drawTab(); });
    on('#add-img', () => openInvForm(p, { kind: 'imaging' }));
    on('#add-rep', () => openInvForm(p, { kind: 'report' }));
    on('#add-op2', () => openOpForm({ patient_id: id, attending_id: p.attending_id }));
    on('#discharge', () => openDischargeForm(p, notes));
    on('#mk-pdf', () => makePdf(p, 'full'));
    $$('[data-opnote]', el).forEach(b => b.onclick = () => openOpNoteForm(ops.find(o => o.id === b.dataset.opnote)));
    $$('[data-open-rep]', el).forEach(b => b.onclick = () => openReport(reports.find(r => r.id === b.dataset.openRep)));
    $$('[data-send-rep]', el).forEach(b => b.onclick = () => sendReport(p, reports.find(r => r.id === b.dataset.sendRep)));
    $$('[data-del-rep]', el).forEach(b => b.onclick = async () => { const r = reports.find(x => x.id === b.dataset.delRep); if (await confirmBox('حذف', 'تحذف هذا التقرير؟')) { await sb.storage.from('reports').remove([r.file_path]); await db.remove('patient_reports', r.id); refresh(); } });
    $$('[data-addday]', el).forEach(b => b.onclick = () => openDayForm(p, { date: b.dataset.addday }));
    $$('[data-file]', el).forEach(b => b.onclick = async () => { try { window.open(await fileUrl(b.dataset.file), '_blank', 'noopener'); } catch (e) { toast(e.message, 'err'); } });
    $$('[data-edit-inv]', el).forEach(b => b.onclick = () => { const inv = invs.find(i => i.id === b.dataset.editInv); inv.kind === 'lab' && (inv.subtype === 'Labs' || Object.keys(inv.values || {}).length) ? openDayForm(p, { date: inv.inv_date, inv }) : openInvForm(p, inv); });
    $$('[data-del-inv]', el).forEach(b => b.onclick = async () => {
      if (!await confirmBox('حذف', 'تحذف هذا السجل؟')) return;
      const inv = invs.find(i => i.id === b.dataset.delInv);
      try { if (inv.file_path) await sb.storage.from('reports').remove([inv.file_path]); await db.remove('investigations', inv.id); toast('انحذف'); refresh(); } catch (e) { toast(e.message, 'err'); }
    });
    $$('[data-del-note]', el).forEach(b => b.onclick = async () => { if (await confirmBox('حذف', 'تحذف الملاحظة؟')) { await db.remove('progress_notes', b.dataset.delNote); render(el, id); } });
    $$('[data-op]', el).forEach(b => b.onclick = () => openOpForm(ops.find(o => o.id === b.dataset.op)));
    $$('[data-stop]', el).forEach(b => b.onclick = async () => { await db.update('patient_meds', b.dataset.stop, { active: false, stop_date: localISO() }); toast('انلغى العلاج'); refresh(); });
    $$('[data-delmed]', el).forEach(b => b.onclick = async () => { if (await confirmBox('حذف', 'تحذف هذا العلاج من السجل نهائياً؟')) { await db.remove('patient_meds', b.dataset.delmed); refresh(); } });
    $$('.miss', el).forEach(b => b.onclick = () => {
      const m = b.dataset.m; const codes = PANELS[m === 'Coagulation' ? 'Coag' : m] || searchLabs(m, 1).map(l => l.code);
      if (INVESTIGATION_TYPES.lab.includes(m) && codes.length) openDayForm(p, { date: localISO(), codes });
      else openInvForm(p, { kind: INVESTIGATION_TYPES.imaging.includes(m) ? 'imaging' : 'report' }, m);
    });
    const rf = $('#rem-form', el);
    if (rf) {
      $$('.quick', rf).forEach(b => b.onclick = () => { let d = new Date(); if (b.dataset.h === 'am') { d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0); } else d = new Date(Date.now() + Number(b.dataset.h) * 3600e3); rf.due_at.value = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); });
      rf.onsubmit = async (e) => { e.preventDefault(); try { await db.insert('reminders', { patient_id: id, title: rf.title.value.trim(), due_at: new Date(rf.due_at.value).toISOString() }); toast('انضاف التذكير'); await refresh(); } catch (er) { toast(er.message, 'err'); } };
    }
    $$('[data-rem]', el).forEach(c => c.onchange = async () => { await db.update('reminders', c.dataset.rem, { done: c.checked }); await refresh(); });
  }
  $$('.tabs button', el).forEach(b => b.onclick = () => { tab = b.dataset.t; drawTab(); });
  drawTab();

  $('#add-day', el).onclick = () => openDayForm(p, { date: localISO() });
  $('#add-med', el).onclick = () => openMedForm(p);
  $('#add-op', el).onclick = () => openOpForm({ patient_id: id, attending_id: p.attending_id });
  $('#ai', el)?.addEventListener('click', () => openAiPanel(p, notes));
  $('#pdf', el).onclick = () => makePdf(p, 'full');
  $('#copy', el).onclick = () => copyText(textSummary(p, a));
}

async function makePdf(p, kind) {
  toast('جاري إنشاء التقرير…');
  try {
    const rep = await createReport(p, kind);
    await refresh();
    const go = await modal({ title: 'التقرير جاهز', body: `<p>انحفظ تقرير ${esc(p.full_name)} بالسيرفر.</p>${p.attending_id ? `<p class="small muted">تگدر ترسله هسه للاختصاصي ${esc(attName(p.attending_id))} على الواتساب.</p>` : ''}`, ok: p.attending_id ? 'إرسال للاختصاصي' : 'فتح التقرير', cancel: 'إغلاق' });
    if (go) p.attending_id ? sendReport(p, rep) : openReport(rep);
  } catch (e) { toast('ما گدرت أسوي التقرير: ' + e.message, 'err'); }
}

// ملاحظة العملية
async function openOpNoteForm(o) {
  const v = await modal({
    title: `ملاحظة العملية — ${o.procedure}`, wide: true,
    body: `<div class="row3">${field('الجرّاحون', inp('surgeons', o.surgeons, 'text', 'dir="auto"'))}${field('التخدير', sel('anaesthesia', [['', '—'], ...['GA', 'GA + epidural', 'Spinal', 'Regional block', 'Local', 'Local + sedation'].map(x => [x, x])], o.anaesthesia))}${field('المدة (دقيقة)', inp('duration_min', o.duration_min, 'number', 'min="0"'))}${field('النزف التقديري', inp('ebl', o.ebl, 'text', 'dir="ltr" placeholder="300 ml"'))}</div>
      ${field('الموجودات (Findings)', area('op_findings', o.op_findings, 3, 'dir="auto"'))}
      ${field('تفاصيل العملية (Procedure)', area('op_note', o.op_note, 6, 'dir="auto"'))}
      ${field('مضاعفات أثناء العملية', inp('op_complications', o.op_complications, 'text', 'dir="auto" placeholder="Nil"'))}
      ${field('أوامر ما بعد العملية', area('post_op_orders', o.post_op_orders, 3, 'dir="auto"'))}
      <label class="check"><input type="checkbox" name="mark_done" ${o.status === 'done' ? 'checked disabled' : 'checked'}> العملية أُجريت</label>`,
  });
  if (!v) return;
  const row = { surgeons: v.surgeons || null, anaesthesia: v.anaesthesia || null, duration_min: v.duration_min ? Number(v.duration_min) : null, ebl: v.ebl || null, op_findings: v.op_findings || null, op_note: v.op_note || null, op_complications: v.op_complications || null, post_op_orders: v.post_op_orders || null };
  if (v.mark_done && o.status !== 'done') { row.status = 'done'; if (!o.op_date) row.op_date = localISO(); }
  try { await db.update('operations', o.id, row); toast('انحفظت ملاحظة العملية'); await refresh(); } catch (e) { toast(e.message, 'err'); }
}

// تقرير الخروج ومصير المريض
async function openDischargeForm(p, notes) {
  const act = patientMeds(p.id).filter(m => m.active);
  const a = analysisOf(p);
  const v = await modal({
    title: p.outcome ? 'تعديل تقرير الخروج' : 'تخريج المريض', wide: true, ok: 'حفظ',
    body: `<div class="row2">${field('مصير المريض', sel('outcome', Object.entries(OUTCOME_AR), p.outcome || 'improved', 'id="oc"'))}${field('تاريخ الخروج', inp('discharge_date', p.discharge_date || localISO(), 'date'))}</div>
      <div id="f-transfer">${field('نُقل إلى (اسم المستشفى والسبب)', inp('transfer_to', p.transfer_to))}</div>
      <div id="f-died" class="row2">${field('تاريخ ووقت الوفاة', inp('death_at', p.death_at ? new Date(new Date(p.death_at) - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '', 'datetime-local'))}${field('سبب الوفاة', inp('cause_of_death', p.cause_of_death, 'text', 'dir="auto"'))}</div>
      <div class="field"><span>ملخص الحالة ${aiAllowed() ? `<button type="button" class="btn sm" id="ai-dis">${ic('spark', 14)}اكتبه بالمساعد الذكي</button>` : ''}</span>${area('discharge_summary', p.discharge_summary, 6, 'dir="auto" id="dsum"')}</div>
      <div id="f-meds">${field('علاجات الخروج', area('discharge_meds', p.discharge_meds ?? act.map(m => `${m.drug_name} ${[m.dose, m.route, m.freq].filter(Boolean).join(' ')}`).join('\n'), 4, 'dir="ltr"'))}
      ${field('المتابعة والتعليمات', area('followup', p.followup ?? (a.cond?.phases.discharge.join('\n') || ''), 3, 'dir="auto"'))}</div>
      ${p.outcome ? '' : '<label class="check"><input type="checkbox" name="stopmeds" checked> إلغاء كل العلاجات الحالية بتاريخ الخروج</label>'}
      <label class="check"><input type="checkbox" name="mkpdf" checked> إنشاء تقرير PDF للخروج وحفظه</label>`,
    onOpen: (w) => {
      const oc = $('#oc', w); const upd = () => { $('#f-transfer', w).hidden = oc.value !== 'transferred'; $('#f-died', w).hidden = oc.value !== 'died'; $('#f-meds', w).hidden = oc.value === 'died'; }; oc.onchange = upd; upd();
      const b = $('#ai-dis', w); if (b) b.onclick = async () => { b.disabled = true; b.textContent = 'جاري الكتابة…'; try { const r = await aiCall('write_discharge', { context: buildContext(p, notes), patient_id: p.id }); $('#dsum', w).value = r.text; } catch (e) { toast(e.message, 'err'); } b.disabled = false; b.textContent = 'اكتبه بالمساعد الذكي'; };
    },
  });
  if (!v) return;
  const died = v.outcome === 'died';
  const row = { outcome: v.outcome, status: died ? 'deceased' : 'discharged', discharge_date: v.discharge_date || localISO(), transfer_to: v.outcome === 'transferred' ? v.transfer_to || null : null,
    death_at: died && v.death_at ? new Date(v.death_at).toISOString() : null, cause_of_death: died ? v.cause_of_death || null : null,
    discharge_summary: v.discharge_summary || null, discharge_meds: died ? null : v.discharge_meds || null, followup: died ? null : v.followup || null };
  try {
    await db.update('patients', p.id, row);
    if (v.stopmeds) for (const m of act) await db.update('patient_meds', m.id, { active: false, stop_date: row.discharge_date });
    toast(died ? 'انسجلت الوفاة' : 'تخرّج المريض');
    await refresh();
    if (v.mkpdf) await makePdf({ ...p, ...row }, 'discharge');
  } catch (e) { toast(e.message, 'err'); }
}

export function textSummary(p, a) {
  const L = Object.entries(a.latest).map(([k, x]) => `${labInfo(k).abbr} ${x.v}`).join(', ');
  const M = patientMeds(p.id).filter(m => m.active).map(m => `${m.drug_name} ${[m.dose, m.route, m.freq].filter(Boolean).join(' ')}`).join(', ');
  return [`${p.full_name}${p.age ? ' / ' + p.age + 'y' : ''}${p.bed ? ' / Bed ' + p.bed : ''}${p.file_no ? ' / File ' + p.file_no : ''} / Day ${a.los ?? '-'}`,
  `Dx: ${p.diagnosis || '-'} (${a.phase.label})`, p.summary ? `Summary: ${p.summary}` : '', L ? `Labs: ${L}` : '', M ? `Meds: ${M}` : '', p.plan ? `Plan: ${p.plan}` : '',
  [...a.drugAlerts, ...a.alerts].filter(x => x.level === 'high').length ? `Alerts: ${[...a.drugAlerts, ...a.alerts].filter(x => x.level === 'high').map(x => x.text).join(' | ')}` : ''].filter(Boolean).join('\n');
}

// ───── نتائج اليوم: تحاليل + أشعة/تقارير + ملاحظة بنافذة وحدة ─────
export async function openDayForm(p, { date, inv, codes = [] } = {}) {
  const rows = new Map(Object.entries(inv?.values || {}).map(([k, v]) => [k, v]));
  for (const c of codes) if (!rows.has(c)) rows.set(c, '');
  let uploadKeep = null;
  const v = await modal({
    title: inv ? 'تعديل التحاليل' : `نتائج اليوم — ${p.full_name}`, wide: true, ok: 'حفظ',
    body: `<div class="row2">${field('التاريخ', inp('inv_date', date || localISO(), 'date', 'id="d-date"'))}<div class="field"><span>يوم الرقود</span><b id="d-no" style="padding:10px 0"></b></div></div>
      <fieldset><legend>التحاليل</legend>
        <div class="chips">${Object.keys(PANELS).map(k => `<button type="button" class="chip panel" data-p="${k}">${k}</button>`).join('')}</div>
        <div class="field"><input id="lab-q" placeholder="اكتب اسم التحليل أو مختصره: K, Potassium, crea…" dir="ltr"></div>
        <div class="labrows" id="labrows"></div>
      </fieldset>
      <fieldset><legend>إدراج التحليل كصورة</legend>
        <div class="toolbar" style="margin:0"><label class="btn sm" style="cursor:pointer">${ic('camera', 14)}${inv?.file_path ? 'استبدال صورة ورقة التحاليل' : 'صورة أو PDF لورقة التحاليل'}<input type="file" id="lab-img" accept="image/*,application/pdf" hidden></label>
        ${aiAllowed() ? `<button type="button" class="btn sm" id="ai-read" hidden>${ic('spark', 14)}قراءة القيم من الصورة</button>` : ''}</div>
        <div id="lab-img-st" class="small muted">${inv?.file_path ? 'فيه صورة مرفقة بهذا التحليل.' : 'الصورة تنحفظ ويه التحاليل وتطلع بتقرير الـ PDF.'}</div><img id="lab-img-prev" alt="" hidden style="max-width:100%;max-height:220px;border-radius:8px;border:1px solid var(--line)">
      </fieldset>
      ${inv ? '' : `
      <fieldset><legend>ملاحظة المتابعة</legend>${area('note', '', 3, 'dir="auto" placeholder="ملاحظة الجولة لهذا اليوم (اختياري)"')}</fieldset>`}`,
    onOpen: (w) => {
      const box = $('#labrows', w);
      const draw = () => {
        box.innerHTML = [...rows.keys()].map(c => { const l = labInfo(c); return `<div class="labrow"><div class="nm"><b>${esc(l.abbr)}</b><small>${esc(l.name)}</small></div><input name="lab_${c}" value="${esc(rows.get(c))}" inputmode="decimal" aria-label="${esc(l.abbr)}"><span class="u">${esc(l.unit || '')}</span><button type="button" class="icon-btn" data-rm="${c}" aria-label="إزالة">${ic('close', 14)}</button></div>`; }).join('') || '<p class="muted small" style="margin:0">اختر لوحة أو ابحث عن تحليل.</p>';
        $$('[data-rm]', box).forEach(b => b.onclick = () => { keep(); rows.delete(b.dataset.rm); draw(); });
        $$('input', box).forEach(i => i.onchange = keep);
      };
      const keep = () => $$('input[name^=lab_]', box).forEach(i => rows.set(i.name.slice(4), i.value));
      const addCode = (c) => { keep(); if (!rows.has(c)) rows.set(c, ''); draw(); setTimeout(() => box.querySelector(`[name="lab_${c}"]`)?.focus(), 0); };
      $$('.panel', w).forEach(b => b.onclick = () => { keep(); for (const c of PANELS[b.dataset.p]) if (!rows.has(c)) rows.set(c, ''); draw(); });
      attachPicker($('#lab-q', w), { search: (q) => searchLabs(q), render: (l) => `<span><b>${esc(l.abbr)}</b> <small>${esc(l.name)}</small></span><small>${esc(l.unit || '')}</small>`, pick: (l) => { $('#lab-q', w).value = ''; addCode(l.code); } });
      draw();
      const dd = $('#d-date', w), dn = $('#d-no', w); const upd = () => { const n = dayNo(p, dd.value); dn.textContent = n > 0 ? `اليوم ${n}` : '—'; }; dd.onchange = upd; upd();
      const pick = $('#lab-img', w), st = $('#lab-img-st', w), prev = $('#lab-img-prev', w), rd = $('#ai-read', w);
      pick.onchange = () => {
        const f = pick.files[0]; if (!f) return;
        if (f.size > 15 * 1024 * 1024) { st.textContent = 'حجم الملف أكبر من 15MB'; return; }
        uploadKeep = f; st.textContent = `${f.name} — راح تنحفظ ويه التحاليل.`;
        if (f.type.startsWith('image/')) { prev.src = URL.createObjectURL(f); prev.hidden = false; } else prev.hidden = true;
        if (rd) rd.hidden = false;
      };
      if (rd) rd.onclick = async () => {
        const f = uploadKeep; if (!f) return;
        st.textContent = 'جاري القراءة…';
        try {
          const img = await shrinkImage(f);
          const r = await aiCall('extract_labs', { ...img, catalog: labCatalogText(), patient_id: p.id });
          const j = JSON.parse((r.text.match(/\{[\s\S]*\}/) || ['{}'])[0]);
          keep(); let n = 0;
          for (const [c, val] of Object.entries(j.values || {})) if (cat.byCode[c] && val !== null && val !== '') { rows.set(c, String(val)); n++; }
          if (j.date && /^\d{4}-\d{2}-\d{2}$/.test(j.date)) { dd.value = j.date; upd(); }
          draw();
          const un = (j.unmatched || []).map(u => `${u.name} ${u.value}${u.unit ? ' ' + u.unit : ''}`).join('، ');
          st.innerHTML = `انقرا ${n} نتيجة — راجعها قبل الحفظ.${un ? ' <br>ما انربطت: ' + esc(un) : ''}${j.notes ? '<br>' + esc(j.notes) : ''}`;
        } catch (e) { st.textContent = 'ما گدرت أقرا الورقة: ' + e.message; }
      };
    },
  });
  if (!v) return;
  const values = {};
  for (const [k, val] of Object.entries(v)) if (k.startsWith('lab_') && val !== '') { const n = Number(val); values[k.slice(4)] = isNaN(n) ? val : n; }
  try {
    const file_path = uploadKeep ? await uploadFile(uploadKeep, state.user.id, p.id) : null;
    if (inv) {
      if (Object.keys(values).length || inv.file_path || file_path) {
        await db.update('investigations', inv.id, { values, inv_date: v.inv_date, ...(file_path ? { file_path } : {}) });
        if (file_path && inv.file_path) sb.storage.from('reports').remove([inv.file_path]);
      } else await db.remove('investigations', inv.id);
    } else {
      if (Object.keys(values).length || file_path) await db.insert('investigations', { patient_id: p.id, kind: 'lab', subtype: 'Labs', inv_date: v.inv_date, values, file_path });
      if (v.note) await db.insert('progress_notes', { patient_id: p.id, note_date: v.inv_date, note: v.note });
    }
    toast('انحفظ'); await refresh();
  } catch (e) { toast(e.message, 'err'); }
}

// تعديل أشعة أو تقرير منفرد
export async function openInvForm(p, inv = {}, presetSub = '') {
  const kind = inv.kind || (INVESTIGATION_TYPES.report.includes(presetSub) ? 'report' : 'imaging');
  const v = await modal({
    title: inv.id ? 'تعديل' : 'أشعة أو تقرير',
    body: `<datalist id="dl_x">${[...INVESTIGATION_TYPES.imaging, ...INVESTIGATION_TYPES.report, ...INVESTIGATION_TYPES.lab].map(s => `<option value="${esc(s)}">`).join('')}</datalist>
      <div class="row2">${field('النوع', sel('kind', [['imaging', 'أشعة'], ['report', 'تقرير'], ['lab', 'تحليل (نتيجة نصية)']], kind))}${field('الفحص', `<input name="subtype" list="dl_x" value="${esc(inv.subtype || presetSub)}" required dir="ltr">`)}</div>
      ${field('التاريخ', inp('inv_date', inv.inv_date || localISO(), 'date'))}
      ${field('النتيجة / التقرير', area('result_text', inv.result_text, 4, 'dir="auto"'))}
      ${field(inv.file_path ? 'استبدال المرفق' : 'مرفق (صورة أو PDF)', '<input name="file" type="file" accept="image/*,application/pdf">')}
      <label class="check"><input type="checkbox" name="flagged" ${inv.flagged ? 'checked' : ''}> تعليم كمهم</label>`,
  });
  if (!v) return;
  const row = { patient_id: p.id, kind: v.kind, subtype: v.subtype, inv_date: v.inv_date, result_text: v.result_text || null, flagged: !!v.flagged, values: inv.values || {} };
  try {
    if (v.file) { if (v.file.size > 15 * 1024 * 1024) throw new Error('حجم الملف أكبر من 15MB'); row.file_path = await uploadFile(v.file, state.user.id, p.id); if (inv.file_path) sb.storage.from('reports').remove([inv.file_path]); }
    inv.id ? await db.update('investigations', inv.id, row) : await db.insert('investigations', row);
    toast('انحفظ'); await refresh();
  } catch (e) { toast(e.message, 'err'); }
}

// ───── إضافة دواء: بحث بالاسم العلمي أو التجاري + فحص التداخلات قبل الحفظ ─────
export async function openMedForm(p) {
  let chosen = null, brandUsed = '';
  const v = await modal({
    title: 'إضافة دواء', wide: true, ok: 'إضافة',
    body: `${field('الدواء (علمي أو تجاري)', '<input id="drug-q" name="drug_q" dir="ltr" placeholder="مثال: Tramal, ceftriaxone, clexane" required>')}
      <div id="drug-sel" class="small muted">اكتب واختار من القائمة. الأسماء التجارية اللي تحفظها تطلعلك هنا.</div>
      <div class="row3">${field('الجرعة', inp('dose', '', 'text', 'dir="ltr" placeholder="1 g"'))}${field('الطريق', '<select name="route" id="route"><option value="">—</option></select>')}${field('التكرار', sel('freq', [['', '—'], ...FREQ.map(f => [f, f])], ''))}${field('من تاريخ', inp('start_date', localISO(), 'date'))}</div>
      <div class="row2" style="align-items:end">${field('الاسم التجاري اللي تكتبه عادةً (اختياري)', inp('brand', '', 'text', 'dir="ltr" id="brand" placeholder="Rocephin"'))}<label class="check"><input type="checkbox" name="save_brand" id="save-brand"> احفظه حتى أبحث بيه مرة ثانية</label></div>
      <div id="drug-warn"></div>`,
    onOpen: (w) => {
      const q = $('#drug-q', w);
      attachPicker(q, {
        search: (s) => searchDrugs(s),
        render: (r) => `<span><b>${esc(r.drug.generic)}</b>${r.brand ? ` <small>← ${esc(r.brand)}</small>` : ''}</span><small>${esc(r.drug.class || '')}</small>`,
        pick: (r) => {
          chosen = r.drug; brandUsed = r.brand || '';
          q.value = r.drug.generic;
          $('#drug-sel', w).innerHTML = `<b class="ltr">${esc(r.drug.generic)}</b> · ${esc(r.drug.class || '')}${brandsOf(r.drug.id).length ? ` · أسماءك: ${brandsOf(r.drug.id).map(esc).join('، ')}` : ''}`;
          $('#route', w).innerHTML = '<option value="">—</option>' + (r.drug.routes || []).map(x => `<option>${esc(x)}</option>`).join('');
          if ((r.drug.routes || []).length === 1) $('#route', w).value = r.drug.routes[0];
          $('#brand', w).value = brandUsed;
          // معاينة التداخلات قبل الإضافة
          const cur = patientMeds(p.id);
          const fake = { active: true, drug_name: r.drug.generic, drug: r.drug, start_date: localISO() };
          const res = analyse(p, patientInvs(p.id), patientOps(p.id), settings(), [...cur, fake]);
          const rel = res.drugAlerts.filter(x => (x.text + ' ' + (x.meta || '')).includes(r.drug.generic));
          $('#drug-warn', w).innerHTML = rel.length ? `<div class="card" style="border-color:var(--danger)"><h3 style="color:var(--danger)">${ic('alert', 16)} تنبيهات هذا الدواء لهذا المريض</h3>${rel.map(x => `<div class="al ${x.level === 'high' ? 'high' : ''}"><span class="dot ${x.level === 'high' ? 'high' : ''}"></span><div><span class="txt">${esc(x.text)}</span>${x.meta ? `<small>${esc(x.meta)}</small>` : ''}</div></div>`).join('')}</div>` : '<p class="small" style="color:var(--ok);margin:0">ماكو تداخل معروف ويه أدوية وحالة المريض الحالية.</p>';
        },
      });
      q.addEventListener('input', () => { if (chosen && q.value !== chosen.generic) { chosen = null; $('#drug-warn', w).innerHTML = ''; $('#drug-sel', w).textContent = 'دواء غير محدد من القاعدة — راح ينحفظ كنص وما يدخل بفحص التداخلات.'; } });
      $('#brand', w).addEventListener('input', () => { $('#save-brand', w).checked = !!$('#brand', w).value.trim() && $('#brand', w).value.trim().toLowerCase() !== brandUsed.toLowerCase(); });
    },
  });
  if (!v) return;
  const brand = v.brand || null;
  try {
    await db.insert('patient_meds', { patient_id: p.id, drug_id: chosen?.id || null, drug_name: chosen?.generic || v.drug_q, brand, dose: v.dose || null, route: v.route || null, freq: v.freq || null, start_date: v.start_date || localISO() });
    if (v.save_brand && brand && chosen && !brandsOf(chosen.id).some(b => b.toLowerCase() === brand.toLowerCase())) {
      try { await db.insert('drug_aliases', { drug_id: chosen.id, brand }); await loadCatalogs(); toast(`انحفظ "${brand}" كاسم تجاري لـ ${chosen.generic}`); } catch (e) { toast('الاسم التجاري موجود مسبقاً', 'err'); }
    } else toast('انضاف الدواء');
    await refresh();
  } catch (e) { toast(e.message, 'err'); }
}

// ───── المساعد الذكي ─────
const AI_ACTIONS = [
  ['ask', 'تقييم الحالة / سؤال'], ['med_review', 'مراجعة الأدوية'], ['write_progress', 'ملاحظة اليوم SOAP'],
  ['write_handover', 'تسليم SBAR'], ['write_discharge', 'ملخص الخروج'], ['write_referral', 'رسالة إحالة'],
];
export async function openAiPanel(p, notes = []) {
  let act = 'ask', last = '';
  await modal({
    title: `المساعد الذكي — ${p.full_name}`, wide: true, ok: '', cancel: 'إغلاق',
    body: `<div class="seg" id="ai-act">${AI_ACTIONS.map(([k, t]) => `<button type="button" data-k="${k}" class="${k === act ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="field" id="ai-q-f"><span id="ai-q-l">سؤالك (اختياري — بدونه يعطيك تقييم شامل)</span><textarea id="ai-q" rows="2" dir="auto" placeholder="مثال: هل يحتاج fasciotomy؟ شنو أسوي ويه K 5.8؟"></textarea></div>
      <div><button type="button" class="btn primary" id="ai-run">${ic('spark', 16)}إرسال</button> <span class="small muted" id="ai-st"></span></div>
      <div id="ai-out" class="card" hidden style="max-height:52vh;overflow:auto"></div>
      <div class="toolbar" id="ai-tools" hidden style="margin:0"><button type="button" class="btn sm" id="ai-copy">${ic('copy', 14)}نسخ</button><button type="button" class="btn sm" id="ai-note">${ic('note', 14)}حفظ كملاحظة اليوم</button></div>
      <p class="note">الجواب اقتراح من الذكاء الاصطناعي وممكن يغلط — القرار للفريق المعالج. ${settings().ai_include_ids ? 'الاسم ورقم الملف ينرسلون (حسب إعداداتك).' : 'الاسم ورقم الملف ما ينرسلون.'}</p>`,
    onOpen: (w) => {
      const lab = $('#ai-q-l', w), q = $('#ai-q', w);
      $$('#ai-act button', w).forEach(b => b.onclick = () => {
        act = b.dataset.k; $$('#ai-act button', w).forEach(x => x.classList.toggle('on', x === b));
        lab.textContent = act === 'write_referral' ? 'لأي اختصاص والسؤال؟' : act === 'ask' ? 'سؤالك (اختياري — بدونه يعطيك تقييم شامل)' : 'ملاحظات إضافية (اختياري)';
      });
      $('#ai-run', w).onclick = async () => {
        const btn = $('#ai-run', w), st = $('#ai-st', w), out = $('#ai-out', w);
        btn.disabled = true; st.textContent = 'جاري التحليل…';
        try {
          const r = await aiCall(act, { context: buildContext(p, notes), question: q.value.trim(), patient_id: p.id });
          last = r.text; out.hidden = false; out.innerHTML = md(r.text); $('#ai-tools', w).hidden = false;
          st.textContent = r.limit ? `استخدمت ${r.used} من ${r.limit} هذا الشهر` : '';
        } catch (e) { st.textContent = e.message; }
        btn.disabled = false;
      };
      $('#ai-copy', w).onclick = () => copyText(last);
      $('#ai-note', w).onclick = async () => { try { await db.insert('progress_notes', { patient_id: p.id, note_date: localISO(), note: last }); toast('انحفظت بسجل اليوم'); } catch (e) { toast(e.message, 'err'); } };
    },
  });
  refresh();
}
