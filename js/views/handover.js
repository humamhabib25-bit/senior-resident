import { state, analysisOf, attName } from '../store.js';
import { $, esc, fmtDate, localISO, copyText, sel } from '../ui.js';
import { textSummary } from './patient.js';

export const title = 'التسليم والطباعة';
let att = '';
export async function render(el) {
  const list = state.patients.filter(p => p.status === 'admitted' && (!att || p.attending_id === att))
    .sort((a, b) => (a.ward || '').localeCompare(b.ward || '') || String(a.bed || '').localeCompare(String(b.bed || ''), 'ar', { numeric: true }));
  el.innerHTML = `<div class="toolbar no-print">${sel('att', [['', 'كل الاختصاصيين'], ...state.attendings.map(a => [a.id, a.name])], att, 'id="att"')}
    <button class="btn primary" id="cp">نسخ التسليم للواتساب</button><button class="btn" id="pr">طباعة</button></div>
  <div class="page-h"><h3>تسليم الخفارة · ${fmtDate(localISO(), true)}</h3><span class="badge">${list.length} مريض</span></div>
  <section class="card" style="padding:0"><div class="scroll"><table class="stack"><thead><tr><th>الردهة / الغرفة</th><th>المريض</th><th>اليوم</th><th>التشخيص / المرحلة</th><th>النبذة والخطة</th><th>انتبه</th></tr></thead><tbody>
  ${list.map(p => { const a = analysisOf(p); return `<tr><td>${esc(p.ward || '')} ${p.room ? 'غرفة ' + esc(p.room) : esc(p.bed || '')}</td><td><b>${esc(p.full_name)}</b><br><small class="muted">${p.age ? p.age + 'y · ' : ''}${esc(attName(p.attending_id))}</small></td><td>${a.los ?? ''}</td>
    <td dir="auto">${esc(p.diagnosis || '')}<br><small class="muted">${esc(a.phase.label)}</small></td><td dir="auto">${esc(p.summary || '')}${p.plan ? `<br><b>Plan:</b> ${esc(p.plan)}` : ''}</td>
    <td dir="auto" style="color:var(--danger)">${[...a.drugAlerts, ...a.alerts].filter(x => x.level === 'high').map(x => esc(x.text)).join('<br>')}${a.watch.slice(0, 2).map(w => `<br><small>${esc(w.name)}</small>`).join('')}</td></tr>`; }).join('') || '<tr><td colspan="6" class="muted">ماكو مرضى راقدين.</td></tr>'}
  </tbody></table></div></section>`;
  $('#att', el).onchange = (e) => { att = e.target.value; render(el); };
  $('#pr', el).onclick = () => window.print();
  $('#cp', el).onclick = () => copyText(`تسليم ${fmtDate(localISO(), true)}\n\n` + list.map((p, i) => `${i + 1}) ${textSummary(p, analysisOf(p))}`).join('\n\n'));
}
