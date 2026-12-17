import { LOC, t, translateTree, isEn, translateMed } from './i18n.js';
// تقرير PDF كامل لرحلة المريض: يُرسم بمحرك المتصفح نفسه (العربي سليم) ثم يتحول لصفحات A4
import { state, patient, patientInvs, patientOps, patientMeds, analysisOf, attName, where, SOURCES_AR, OUTCOME_AR } from './store.js';
import { db, sb, uploadFile } from './supa.js';
import { esc, fmtDate, fmtTime, toast, OP_STATUS_AR, STATUS_AR } from './ui.js';
import { labInfo, flag, cat } from './catalog.js';
import { dayNo, parseDate, daysBetween, today } from './engine.js';

const LIBS = {
  img: 'https://cdn.jsdelivr.net/npm/html-to-image@1.11.11/dist/html-to-image.js',
  pdf: 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js',
};
const loaded = {};
function loadScript(src) {
  return loaded[src] ||= new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('ما گدرت أحمّل مكتبة PDF — تأكد من الإنترنت')); document.head.append(s); });
}
const medDays = (m) => { const a = parseDate(m.start_date); if (!a) return ''; const b = m.stop_date ? parseDate(m.stop_date) : today(); return Math.max(1, daysBetween(a, b) + (m.stop_date ? 0 : 1)); };
const row = (k, v) => v == null || v === '' ? '' : `<tr class="rb"><th>${esc(k)}</th><td dir="auto">${esc(v)}</td></tr>`;
const sec = (t) => `<h2 class="rb">${esc(t)}</h2>`;

export async function buildReportHTML(p, kind = 'full') {
  const a = analysisOf(p);
  const invs = [...patientInvs(p.id)].sort((x, y) => y.inv_date.localeCompare(x.inv_date));
  const ops = [...patientOps(p.id)].filter(o => o.status !== 'cancelled').sort((x, y) => (x.op_date || '').localeCompare(y.op_date || ''));
  const meds = patientMeds(p.id);
  const notes = await db.list('progress_notes', q => q.eq('patient_id', p.id).order('note_date', { ascending: true }));
  const dept = state.profile.department_id ? (await db.list('departments')).find(d => d.id === state.profile.department_id)?.name : '';
  const byDate = (list) => { const g = {}; for (const i of list) (g[i.inv_date] ||= []).push(i); return Object.entries(g).sort((x, y) => y[0].localeCompare(x[0])); };
  const dlab = (d) => `${fmtDate(d, true)}${dayNo(p, d) > 0 ? ` — اليوم ${dayNo(p, d)} من الرقود` : ''}`;
  const labs = invs.filter(i => i.kind === 'lab'), imgs = invs.filter(i => i.kind === 'imaging'), reps = invs.filter(i => i.kind === 'report');
  const act = meds.filter(m => m.active), stop = meds.filter(m => !m.active);
  const KIND = { lab: 'تحاليل', imaging: 'أشعة', report: 'تقرير' };
  const atts = [];
  for (const i of [...invs].reverse().filter(i => i.file_path)) {
    const cap = `${KIND[i.kind] || ''} — ${i.subtype === 'Labs' ? 'ورقة التحاليل' : i.subtype} — ${fmtDate(i.inv_date)}`;
    if (/\.pdf$/i.test(i.file_path)) { atts.push({ cap }); continue; }
    try {
      const { data } = await sb.storage.from('reports').createSignedUrl(i.file_path, 600);
      const blob = await (await fetch(data.signedUrl)).blob();
      const img = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
      atts.push({ cap, img });
    } catch { atts.push({ cap: cap + ' (تعذر تحميل الصورة)' }); }
  }

  return `<div class="rep" dir="${isEn() ? 'ltr' : 'rtl'}">
  <header class="rb rh"><div class="rtit"><h1>${kind === 'discharge' ? 'تقرير خروج' : 'تقرير الحالة الكامل'}</h1><p>${esc([state.profile.hospital, dept].filter(Boolean).join(' — ') || 'قسم جراحة الصدر والأوعية الدموية')}</p></div>
    <div class="rmeta"><b>${esc(p.full_name)}</b><span>${p.file_no ? 'ملف ' + esc(p.file_no) + ' · ' : ''}${p.age ? p.age + ' سنة · ' : ''}${p.sex === 'M' ? 'ذكر' : p.sex === 'F' ? 'أنثى' : ''}</span><span>أُعد بتاريخ ${fmtDate(new Date().toISOString().slice(0, 10))}</span></div></header>

  ${sec('المعلومات الشخصية والدخول')}
  <table class="kv">${row('الاسم', p.full_name)}${row('رقم الملف', p.file_no)}${row('العمر / الجنس', [p.age ? p.age + ' سنة' : '', p.sex === 'M' ? 'ذكر' : p.sex === 'F' ? 'أنثى' : ''].filter(Boolean).join(' / '))}${row('فصيلة الدم', p.blood_group)}${row('الهاتف', p.phone)}${row('العنوان', p.address)}${row('المرافق', [p.guardian_name, p.guardian_phone].filter(Boolean).join(' — '))}
    ${row('مصدر الدخول', [SOURCES_AR[p.source], p.source_detail].filter(Boolean).join(' — '))}${row('الردهة / الغرفة', where(p))}${row('الاختصاصي', attName(p.attending_id))}${row('المقيم الأقدم', state.profile.full_name)}
    ${row('تاريخ الدخول', fmtDate(p.admission_date))}${row('تاريخ الخروج', p.discharge_date ? fmtDate(p.discharge_date) : '')}${row('أيام الرقود', a.los)}${row('الحالة', p.outcome ? OUTCOME_AR[p.outcome] : STATUS_AR[p.status])}</table>

  ${sec('التاريخ المرضي')}
  <table class="kv">${row('التشخيص', p.diagnosis)}${row('البروتوكول', a.cond ? a.cond.name : '')}${row('الشكوى الرئيسية', p.chief_complaint)}${row('القصة المرضية', p.hpi)}${row('الأمراض المرافقة', (p.comorbidities || []).join('، '))}${row('الحساسية', p.allergies || 'لا توجد مسجلة')}
    ${row('السوابق المرضية', p.past_medical)}${row('السوابق الجراحية', p.past_surgical)}${row('التاريخ العائلي', p.family_history)}${row('التاريخ الاجتماعي', p.social_history)}${row('النبذة', p.summary)}${row('الخطة', p.plan)}</table>

  ${meds.length ? `${sec('العلاجات')}<table class="mtab ltr"><tr class="rb"><th>Drug</th><th>Dose / route / freq</th><th>Start</th><th>Stop</th><th>Days</th></tr>
    ${[...act, ...stop].map(m => `<tr class="rb ${m.active ? 'act' : 'off'}"><td>${esc(m.drug_name)}</td><td>${esc([m.dose, m.route, m.freq].filter(Boolean).join(' '))}</td><td>${esc(m.start_date)}</td><td>${esc(m.stop_date || (m.active ? 'ongoing' : ''))}</td><td>${medDays(m)}</td></tr>`).join('')}</table>` : ''}

  ${labs.length ? `${sec('التحاليل المختبرية')}${byDate(labs).map(([d, l]) => `<div class="rb"><h3>${dlab(d)}</h3>${l.map(i => { const v = Object.entries(i.values || {}).filter(([, x]) => x !== '' && x != null).sort((x, y) => (cat.byCode[x[0]]?.sort ?? 999) - (cat.byCode[y[0]]?.sort ?? 999));
      return `${v.length ? `<div class="labs ltr">${v.map(([k, x]) => { const lb = labInfo(k), f = flag(k, x); return `<span class="${f ? 'f-' + f : ''}"><i>${esc(lb.abbr)}</i> ${esc(x)}${f === 'low' ? '↓' : f === 'high' ? '↑' : f === 'crit' ? '!' : ''} <small>${esc(lb.unit || '')}</small></span>`; }).join('')}</div>` : ''}${i.result_text ? `<p dir="auto"><b>${esc(i.subtype !== 'Labs' ? i.subtype : '')}</b> ${esc(i.result_text)}</p>` : ''}${i.file_path ? `<p style="color:#777;font-size:12px">${/\.pdf$/i.test(i.file_path) ? 'ورقة التحاليل مرفقة كملف PDF' : 'صورة ورقة التحاليل بآخر التقرير'}</p>` : ''}`; }).join('')}</div>`).join('')}` : ''}

  ${imgs.length ? `${sec('الأشعة التصويرية')}${byDate(imgs).map(([d, l]) => `<div class="rb"><h3>${dlab(d)}</h3>${l.map(i => `<p dir="auto"><b>${esc(i.subtype)}:</b> ${esc(i.result_text || '(مرفق صورة)')}</p>`).join('')}</div>`).join('')}` : ''}
  ${reps.length ? `${sec('تقارير أخرى')}${byDate(reps).map(([d, l]) => `<div class="rb"><h3>${dlab(d)}</h3>${l.map(i => `<p dir="auto"><b>${esc(i.subtype)}:</b> ${esc(i.result_text || '(مرفق)')}</p>`).join('')}</div>`).join('')}` : ''}

  ${ops.length ? `${sec('العمليات')}${ops.map(o => `<h3 class="rb">${o.op_date ? fmtDate(o.op_date, true) : 'بدون موعد'} — <span dir="ltr">${esc(o.procedure)}</span> (${esc(OP_STATUS_AR[o.status])})</h3>
    <table class="kv">${row('الجرّاحون', o.surgeons)}${row('التخدير', o.anaesthesia)}${row('المدة', o.duration_min ? o.duration_min + ' دقيقة' : '')}${row('Findings', o.op_findings)}${row('Procedure', o.op_note)}${row('النزف التقديري', o.ebl)}${row('مضاعفات', o.op_complications)}${row('أوامر ما بعد العملية', o.post_op_orders)}${row('ملاحظات', o.notes)}</table>`).join('')}` : ''}

  ${notes.length ? `${sec('السجل اليومي')}${notes.map(n => `<p class="rb" dir="auto"><b>${fmtDate(n.note_date)}${dayNo(p, n.note_date) > 0 ? ' (اليوم ' + dayNo(p, n.note_date) + ')' : ''}:</b> ${esc(n.note)}</p>`).join('')}` : ''}

  ${p.outcome ? `${sec('تقرير الخروج')}<table class="kv">${row('المصير', OUTCOME_AR[p.outcome])}${row(p.outcome === 'died' ? 'وقت الوفاة' : 'تاريخ الخروج', p.outcome === 'died' && p.death_at ? new Date(p.death_at).toLocaleString(LOC()) : fmtDate(p.discharge_date))}${row('نُقل إلى', p.transfer_to)}${row('سبب الوفاة', p.cause_of_death)}${row('ملخص الحالة', p.discharge_summary)}${row('علاجات الخروج', p.discharge_meds)}${row('المتابعة', p.followup)}</table>` : ''}
  ${atts.length ? `${sec('المرفقات')}${atts.map(x => x.img ? `<figure class="rb att"><img src="${x.img}" alt=""><figcaption>${esc(x.cap)}</figcaption></figure>` : `<p class="rb">${esc(x.cap)} — ملف PDF مرفق (يفتح من النظام)</p>`).join('')}` : ''}
  <footer class="rb rf">أعده د. ${esc(state.profile.full_name || '')} — نظام المقيم الأقدم</footer></div>`;
}

const CSS = `.rep{width:794px;background:#fff;color:#1a1a1a;font:13px/1.6 "IBM Plex Sans Arabic",Arial,sans-serif;padding:40px 40px 30px;box-sizing:border-box;text-align:center}
.rep h1{font-size:24px;margin:0;color:#1583c4}
.rep h2{font-size:15px;margin:22px auto 8px;padding:6px 10px;background:#1583c4;color:#fff;border-radius:6px;text-align:center}
.rep h3{font-size:13px;margin:14px 0 6px;color:#0d5f93;text-align:center}
.rep p{margin:4px auto;white-space:pre-wrap;text-align:center;max-width:680px}
.rh{display:block;width:714px;margin:0 auto;border-bottom:2px solid #1583c4;padding-bottom:14px;text-align:center}
.rh .rtit,.rh .rmeta{display:block;width:100%}.rh h1{white-space:nowrap;line-height:1.5;margin:0 0 2px}
.rh p{margin:0;color:#555;line-height:1.6;max-width:none}.rmeta{margin-top:8px}.rmeta b,.rmeta span{display:block;white-space:nowrap;line-height:1.7}.rmeta b{font-size:17px}.rmeta span{color:#555;font-size:12px}
.rep table{width:714px;max-width:714px;table-layout:fixed;border-collapse:collapse;margin:4px auto;display:table}
.rep th,.rep td{border:1px solid #d9e1e5;padding:6px 8px;text-align:center;vertical-align:middle;word-wrap:break-word;white-space:pre-wrap}
.rep .kv th{width:190px;background:#f2f6f8;font-weight:600;color:#33525d}
.rep .mtab th{background:#f2f6f8;font-weight:600;color:#33525d}
.rep tr:nth-child(even) td{background:#fbfcfd}
.act td{font-weight:700}.off td{color:#777}
.labs{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 18px;padding:8px 10px;border:1px solid #d9e1e5;border-radius:6px;margin:0 auto;max-width:714px;box-sizing:border-box}
.labs i{font-style:normal;color:#555}.labs small{color:#888}
.f-low,.f-high{color:#a15c07;font-weight:700}.f-crit{color:#b42318;font-weight:700}
.att{margin:12px auto;text-align:center}.att img{max-width:714px;max-height:900px;border:1px solid #d9e1e5;border-radius:6px}.att figcaption{color:#555;font-size:12px;margin-top:4px}
.rf{margin-top:28px;padding-top:10px;border-top:1px solid #d9e1e5;color:#777;font-size:11px;text-align:center}`;

// يحول التقرير لـ PDF مع فواصل صفحات ما تقطع السطور
export async function renderPdf(html, title) {
  await Promise.all([loadScript(LIBS.img), loadScript(LIBS.pdf)]);
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;z-index:-1';
  host.innerHTML = `<style>${CSS}</style>${html}`;
  document.body.append(host);
  translateTree(host); translateMed(host);
  try {
    await document.fonts?.ready;
    const node = host.querySelector('.rep');
    const W = node.offsetWidth, H = node.offsetHeight;
    const pageH = Math.floor(W * 297 / 210);
    const R = node.getBoundingClientRect();
    const tops = [...node.querySelectorAll('.rb')].map(e => { const r = e.getBoundingClientRect(); return { t: r.top - R.top, b: r.bottom - R.top }; });
    const cuts = [0]; let start = 0;
    while (start + pageH < H) {
      let cut = start + pageH - 30;
      const crossing = tops.find(x => x.t < cut && x.b > cut && x.t > start + 60);
      if (crossing) cut = crossing.t - 4;
      cuts.push(cut); start = cut;
    }
    const ratio = H > 9000 ? 1.4 : 2;
    const url = await window.htmlToImage.toJpeg(node, { quality: 0.92, pixelRatio: ratio, backgroundColor: '#ffffff' });
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
    const pw = pdf.internal.pageSize.getWidth(), ph = pdf.internal.pageSize.getHeight();
    const c = document.createElement('canvas'); const ctx = c.getContext('2d');
    cuts.forEach((y0, i) => {
      const y1 = i + 1 < cuts.length ? cuts[i + 1] : H;
      c.width = W * ratio; c.height = pageH * ratio;
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, y0 * ratio, W * ratio, (y1 - y0) * ratio, 0, 0, W * ratio, (y1 - y0) * ratio);
      if (i) pdf.addPage();
      pdf.addImage(c.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, pw, ph);
      pdf.setFontSize(8); pdf.setTextColor(140); pdf.text(`${i + 1} / ${cuts.length}`, pw / 2, ph - 12, { align: 'center' });
    });
    pdf.setProperties({ title });
    return pdf.output('blob');
  } finally { host.remove(); }
}

export async function createReport(pin, kind = 'full') {
  const p = patient(pin.id) || pin;
  const html = await buildReportHTML(p, kind);
  const blob = await renderPdf(html, `${p.full_name} — ${kind === 'discharge' ? 'Discharge report' : 'Case report'}`);
  const file = new File([blob], `report_${kind}_${new Date().toISOString().slice(0, 10)}.pdf`, { type: 'application/pdf' });
  const path = await uploadFile(file, state.user.id, p.id);
  return db.insert('patient_reports', { patient_id: p.id, attending_id: p.attending_id || null, kind, file_path: path });
}

export async function reportUrl(rep, days = 30) {
  const { data, error } = await sb.storage.from('reports').createSignedUrl(rep.file_path, days * 86400);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}
export async function openReport(rep) { try { window.open(await reportUrl(rep, 1), '_blank', 'noopener'); } catch (e) { toast(e.message, 'err'); } }

// رقم عراقي 07xx → 9647xx
export const intlPhone = (ph) => { let d = String(ph || '').replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); if (d.startsWith('0')) d = '964' + d.slice(1); return d; };

export async function sendReport(p, rep) {
  const att = state.attendings.find(a => a.id === p.attending_id);
  try {
    const url = await reportUrl(rep, 30);
    const msg = `${att ? t('د.') + ' ' + att.name.replace(/^د\.?\s*/, '') + (t('،') === '،' ? '،' : ',') + '\n' : ''}${t('تقرير المريض:')} ${p.full_name}\n${p.diagnosis || ''}\n${t(rep.kind === 'discharge' ? 'تقرير الخروج' : 'تقرير الحالة')} — ${new Date(rep.created_at).toLocaleDateString(LOC())}\n\n${url}\n\n${t('(الرابط صالح 30 يوم)')}`;
    const ph = att?.phone ? intlPhone(att.phone) : '';
    window.open(`https://wa.me/${ph}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  } catch (e) { toast(e.message, 'err'); }
}
