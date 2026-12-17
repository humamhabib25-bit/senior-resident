// الصفحة الرئيسية للردهة: أقسام بشكل بطاقات بسكرول جانبي
import { state, allAlerts, analysisOf, wardNames } from '../store.js';
import { esc, localISO, fmtTime, fmtDate, OP_STATUS_AR } from '../ui.js';
import { ic } from '../icons.js';
import { openPatientForm } from './patients.js';
import { manageWards } from './dashboard.js';

const byRoom = (a, b) => String(a.room || a.bed || '~').localeCompare(String(b.room || b.bed || '~'), 'ar', { numeric: true }) || (analysisOf(b).los || 0) - (analysisOf(a).los || 0);

function pcard(p) {
  const a = analysisOf(p);
  const hi = [...a.alerts, ...a.drugAlerts].filter(x => x.level === 'high').length;
  const mid = [...a.alerts, ...a.drugAlerts].filter(x => x.level === 'med').length;
  const room = p.room || p.bed;
  return `<a class="pcard${hi ? ' is-hot' : ''}" href="#patient/${p.id}">
    <div class="pc-top">
      <span class="pc-room">${room ? `<small>غرفة</small><b>${esc(room)}</b>` : `<small>بدون غرفة</small><b>—</b>`}</span>
      <span class="pc-day">اليوم ${a.los || 1}</span>
    </div>
    <h4>${p.pinned ? ic('pin', 13) : ''}${esc(p.full_name)}</h4>
    <p dir="auto">${esc(p.diagnosis || 'بدون تشخيص')}</p>
    <div class="pc-foot"><span>${esc(a.phase.phase === 'admission' ? (p.age ? p.age + ' سنة' : '') : a.phase.label)}</span>
      ${hi ? `<span class="tag red">${hi} تنبيه مهم</span>` : mid ? `<span class="tag amber">${mid} تنبيه</span>` : '<span class="tag calm">مستقر</span>'}</div>
  </a>`;
}
function acard(a) {
  const p = a.patient;
  return `<a class="acard lv-${a.level}" href="#patient/${p?.id || ''}">
    <span class="ac-lv">${a.level === 'high' ? 'مهمة' : 'انتبه'}</span>
    <p dir="auto">${esc(a.text)}</p>
    <small>${esc(p?.full_name || '')}${p?.room ? ` — غرفة ${esc(p.room)}` : ''}</small>
  </a>`;
}
function ocard(o) {
  const p = state.patients.find(x => x.id === o.patient_id);
  const t = localISO();
  return `<a class="ocard st-${o.status}" href="#patient/${o.patient_id}">
    <div class="oc-when"><b>${o.op_time ? fmtTime(o.op_time) : '—'}</b><small>${o.op_date === t ? 'اليوم' : fmtDate(o.op_date)}</small></div>
    <h4 dir="auto">${esc(o.procedure)}</h4>
    <small>${esc(p?.full_name || '')}</small>
    <span class="oc-st">${esc(OP_STATUS_AR[o.status] || '')}</span>
  </a>`;
}
const rail = (id, title, count, cards, more = '') => `
  <section class="rail" id="r-${id}">
    <div class="rail-h"><h3>${title}${count != null ? `<span class="rc">${count}</span>` : ''}</h3>
      <div class="rail-nav">${more}<button type="button" class="rn" data-dir="-1" aria-label="السابق">${ic('right', 18)}</button><button type="button" class="rn" data-dir="1" aria-label="التالي">${ic('left', 18)}</button></div></div>
    <div class="track">${cards}</div>
  </section>`;

export function renderHome(el, w) {
  const all = !w || w === 'all', none = w === '-';
  const inWard = (p) => all || (none ? !p.ward : p.ward === w);
  const adm = state.patients.filter(p => p.status === 'admitted' && inWard(p)).sort(byRoom);
  const ids = new Set(adm.map(p => p.id));
  const t = localISO();
  const alerts = allAlerts().filter(a => a.patient && ids.has(a.patient.id) && ['high', 'med'].includes(a.level)).sort((a, b) => (a.level === 'high' ? 0 : 1) - (b.level === 'high' ? 0 : 1));
  const ops = state.ops.filter(o => ids.has(o.patient_id) && o.op_date && o.op_date >= t && ['planned', 'ready'].includes(o.status)).sort((a, b) => (a.op_date + (a.op_time || '')).localeCompare(b.op_date + (b.op_time || ''))).slice(0, 20);
  const recent = state.patients.filter(p => p.status !== 'admitted' && inWard(p) && p.discharge_date).sort((a, b) => b.discharge_date.localeCompare(a.discharge_date)).slice(0, 10);
  const name = all ? 'كل الردهات' : none ? 'بدون ردهة' : w;
  document.getElementById('page-title').textContent = name;

  const groups = all && wardNames().length > 1
    ? wardNames().concat(adm.some(p => !p.ward) ? [''] : []).map(n => [n, adm.filter(p => (p.ward || '') === n)]).filter(g => g[1].length)
    : [[null, adm]];

  el.innerHTML = `
  <div class="home-actions">
    <button class="btn primary" id="add-pt">${ic('plus')}مريض جديد</button>
    <button class="btn" id="wards">${ic('edit', 16)}إدارة الردهات</button>
  </div>
  ${alerts.length ? rail('alerts', 'يحتاج انتباهك', alerts.length, alerts.slice(0, 15).map(acard).join(''), '<a class="small" href="#alerts">الكل</a>') : ''}
  ${groups.map(([n, l], i) => rail('p' + i, n == null ? 'المرضى الراقدين' : esc(n || 'بدون ردهة'), l.length,
    l.length ? l.map(pcard).join('') : `<div class="rail-empty"><p>ماكو مرضى راقدين هنا.</p><button class="btn sm" data-add>${ic('plus', 14)}مريض جديد</button></div>`,
    n ? `<a class="small" href="#ward/${encodeURIComponent(n || '-')}">فتح</a>` : '')).join('')}
  ${rail('ops', 'العمليات القادمة', ops.length, ops.length ? ops.map(ocard).join('') : '<div class="rail-empty"><p>ماكو عمليات قادمة.</p></div>', '<a class="small" href="#operations">التقويم</a>')}
  ${recent.length ? rail('out', 'خرجوا مؤخراً', null, recent.map(pcard).join('')) : ''}`;

  el.querySelector('#add-pt').onclick = () => openPatientForm({ ward: all || none ? '' : w });
  el.querySelectorAll('[data-add]').forEach(b => b.onclick = () => openPatientForm({ ward: all || none ? '' : w }));
  el.querySelector('#wards').onclick = () => manageWards();
  el.querySelectorAll('.rail').forEach(r => {
    const tr = r.querySelector('.track');
    const upd = () => {
      const max = tr.scrollWidth - tr.clientWidth, x = Math.abs(tr.scrollLeft);
      r.classList.toggle('can-scroll', max > 4);
      r.querySelector('[data-dir="-1"]').disabled = x < 4;
      r.querySelector('[data-dir="1"]').disabled = x > max - 4;
    };
    const rtl = getComputedStyle(tr).direction === 'rtl';
    r.querySelectorAll('.rn').forEach(b => b.onclick = () => tr.scrollBy({ left: (rtl ? -1 : 1) * +b.dataset.dir * tr.clientWidth * 0.85, behavior: 'smooth' }));
    tr.addEventListener('scroll', upd, { passive: true }); upd();
  });
}
