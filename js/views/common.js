// أجزاء مشتركة بين الشاشات
import { esc, fmtDate, STATUS_AR } from '../ui.js';
import { attName, analysisOf, where } from '../store.js';
import { ic } from '../icons.js';

export function patientRow(p) {
  const a = analysisOf(p);
  const hi = [...a.alerts, ...a.drugAlerts].filter(x => x.level === 'high').length;
  const admitted = p.status === 'admitted';
  return `<a class="prow" href="#patient/${p.id}">
    <div class="los">${admitted && a.los ? `<b>${a.los}</b><small>يوم</small>` : `<small>${esc(STATUS_AR[p.status] || '')}</small>`}</div>
    <div><h4>${p.pinned ? ic('pin', 14) : ''}${esc(p.full_name)}${p.room ? `<span class="badge blue">غرفة ${esc(p.room)}</span>` : p.bed ? `<span class="badge">سرير ${esc(p.bed)}</span>` : ''}</h4>
    <p dir="auto">${esc(p.diagnosis || 'بدون تشخيص')}${p.summary ? ' · ' + esc(p.summary) : ''}</p></div>
    <div class="meta">${hi ? `<span class="badge red">${hi} تنبيه</span>` : ''}<span>${esc(p.ward || '')}</span><span>${esc(a.phase.phase === 'admission' ? attName(p.attending_id) : a.phase.label)}</span></div>
  </a>`;
}
export const empty = (t, btn = '') => `<div class="empty"><p>${esc(t)}</p>${btn}</div>`;
export function alertItem(a, withPatient = true) {
  return `<div class="al ${a.level === 'high' ? 'high' : ''}"><span class="dot ${a.level === 'high' ? 'high' : ''}"></span><div>
    ${withPatient && a.patient ? `<a href="#patient/${a.patient.id}"><b>${esc(a.patient.full_name)}</b>${where(a.patient) ? ` <span class="badge">${esc(where(a.patient))}</span>` : ''}</a><br>` : ''}
    <span class="txt" dir="auto">${esc(a.text)}</span>${a.meta ? `<small dir="auto">${esc(a.meta)}</small>` : ''}</div></div>`;
}
