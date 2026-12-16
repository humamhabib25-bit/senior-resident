// الذكاء الاصطناعي: يبني ملخص الحالة ويرسله للسيرفر (المفتاح محفوظ بالسيرفر فقط)
import { sb } from './supa.js';
import { state, settings, patientInvs, patientOps, patientMeds, analysisOf, attName } from './store.js';
import { cat, labInfo } from './catalog.js';
import { esc } from './ui.js';

export const aiAllowed = () => state.profile?.role === 'admin' || state.profile?.ai_enabled;

export async function aiCall(action, payload = {}) {
  const { data, error } = await sb.functions.invoke('ai', { body: { action, ...payload } });
  if (error) {
    let msg = error.message;
    try { const j = await error.context.json(); msg = j.error || msg; } catch { }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

// ملخص الحالة كنص منظم. الاسم ورقم الملف والهاتف ينرسلون فقط إذا المستخدم فعّلها بإعداداته
export function buildContext(p, notes = []) {
  const s = settings();
  const a = analysisOf(p);
  const ids = !!s.ai_include_ids;
  const L = [];
  L.push(`Patient: ${ids ? p.full_name + (p.file_no ? ' (file ' + p.file_no + ')' : '') : '[name withheld]'}; ${p.age ?? '?'}y ${p.sex || ''}; ward ${p.ward || '-'} bed ${p.bed || '-'}`);
  L.push(`Status: ${p.status}; admitted ${p.admission_date || '?'}${p.discharge_date ? '; discharged ' + p.discharge_date : ''}; hospital day ${a.los ?? '?'}; phase: ${a.phase.phase}${a.phase.pod != null ? ' POD ' + a.phase.pod : ''}`);
  L.push(`Attending: ${attName(p.attending_id)}`);
  L.push(`Diagnosis: ${p.diagnosis || '-'}${a.cond ? ' (protocol: ' + a.cond.name + ')' : ''}`);
  L.push(`Comorbidities: ${(p.comorbidities || []).join(', ') || 'none recorded'}`);
  L.push(`Allergies: ${p.allergies || 'none recorded'}`);
  if (p.chief_complaint) L.push(`Chief complaint: ${p.chief_complaint}`);
  if (p.hpi) L.push(`HPI: ${p.hpi}`);
  if (p.past_medical) L.push(`PMH: ${p.past_medical}`);
  if (p.past_surgical) L.push(`PSH: ${p.past_surgical}`);
  if (p.social_history) L.push(`Social: ${p.social_history}`);
  if (p.source) L.push(`Admitted via: ${p.source}${p.source_detail ? ' (' + p.source_detail + ')' : ''}`);
  if (p.summary) L.push(`Summary: ${p.summary}`);
  if (p.plan) L.push(`Current plan: ${p.plan}`);
  if (a.egfr != null) L.push(`eGFR (CKD-EPI 2021): ${a.egfr}`);
  const meds = patientMeds(p.id);
  L.push(`\nMedications (active):\n${meds.filter(m => m.active).map(m => `- ${m.drug_name} ${[m.dose, m.route, m.freq].filter(Boolean).join(' ')} since ${m.start_date}`).join('\n') || '- none'}`);
  const stopped = meds.filter(m => !m.active);
  if (stopped.length) L.push(`Stopped meds: ${stopped.map(m => `${m.drug_name} (${m.start_date}→${m.stop_date || '?'})`).join('; ')}`);
  if (p.meds) L.push(`Free-text meds (old): ${p.meds}`);
  const invs = [...patientInvs(p.id)].sort((x, y) => x.inv_date.localeCompare(y.inv_date));
  const labs = invs.filter(i => i.kind === 'lab' && Object.keys(i.values || {}).length);
  if (labs.length) L.push(`\nLabs by date:\n${labs.map(i => `${i.inv_date}: ${Object.entries(i.values).map(([k, v]) => { const l = labInfo(k); return `${l.abbr} ${v}${l.unit ? ' ' + l.unit : ''}`; }).join(', ')}`).join('\n')}`);
  const reps = invs.filter(i => i.kind !== 'lab' || !Object.keys(i.values || {}).length);
  if (reps.length) L.push(`\nImaging / reports:\n${reps.map(i => `${i.inv_date} ${i.subtype}: ${i.result_text || '(attachment only)'}`).join('\n')}`);
  const ops = patientOps(p.id);
  if (ops.length) L.push(`\nOperations:\n${ops.map(o => `${o.op_date || 'no date'} ${o.procedure} [${o.status}]${o.op_findings ? ' — findings: ' + o.op_findings : ''}${o.op_note ? ' — note: ' + o.op_note : ''}${o.op_complications ? ' — complications: ' + o.op_complications : ''}${o.notes ? ' — ' + o.notes : ''}`).join('\n')}`);
  if (notes.length) L.push(`\nProgress notes:\n${[...notes].sort((x, y) => x.note_date.localeCompare(y.note_date)).slice(-15).map(n => `${n.note_date}: ${n.note}`).join('\n')}`);
  const al = [...a.drugAlerts, ...a.alerts];
  if (al.length) L.push(`\nSystem rule-based alerts:\n${al.map(x => `- [${x.level}] ${x.text}`).join('\n')}`);
  let t = L.join('\n');
  if (!ids && p.full_name) t = t.split(p.full_name).join('[name withheld]');
  return t;
}

export const labCatalogText = () => cat.labs.map(l => `${l.code} | ${l.abbr} | ${l.name} | ${l.unit || ''}`).join('\n');

export function fileToBase64(file) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(file); });
}

// تحويل صورة كبيرة لحجم مناسب قبل الإرسال
export async function shrinkImage(file, max = 1800) {
  if (!file.type.startsWith('image/')) return { data: await fileToBase64(file), media_type: file.type };
  const img = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const url = c.toDataURL('image/jpeg', 0.88);
  return { data: url.split(',')[1], media_type: 'image/jpeg' };
}

// تحويل بسيط للماركداون إلى HTML آمن
export function md(text) {
  const lines = esc(text || '').split('\n');
  let html = '', inList = false;
  for (let ln of lines) {
    ln = ln.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    const li = ln.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)/);
    if (li) { if (!inList) { html += '<ul>'; inList = true; } html += `<li>${li[1]}</li>`; continue; }
    if (inList) { html += '</ul>'; inList = false; }
    const h = ln.match(/^#{1,4}\s+(.*)/);
    if (h) html += `<h4>${h[1]}</h4>`; else if (ln.trim()) html += `<p>${ln}</p>`;
  }
  if (inList) html += '</ul>';
  return html;
}
