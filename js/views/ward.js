import { state, analysisOf, wardNames } from '../store.js';
import { esc } from '../ui.js';
import { patientRow, empty } from './common.js';
import { openPatientForm } from './patients.js';
import { ic } from '../icons.js';

export const title = 'الردهة';
export async function render(el, w) {
  const all = w === 'all', none = w === '-';
  const list = state.patients.filter(p => p.status === 'admitted' && (all || (none ? !p.ward : p.ward === w)));
  const name = all ? 'كل الردهات' : none ? 'بدون ردهة' : w;
  document.getElementById('page-title').textContent = name;
  const byRoom = (a, b) => String(a.room || a.bed || '~').localeCompare(String(b.room || b.bed || '~'), 'ar', { numeric: true }) || (analysisOf(b).los || 0) - (analysisOf(a).los || 0);
  const groups = all ? wardNames().concat(list.some(p => !p.ward) ? [''] : []).map(n => [n, list.filter(p => (p.ward || '') === n).sort(byRoom)]).filter(g => g[1].length) : [[name, list.sort(byRoom)]];
  el.innerHTML = `<div class="page-h"><div><a href="#dashboard" class="small">→ الردهات</a><h3>${esc(name)}</h3><p>${list.length} مريض راقد</p></div>
    <button class="btn primary" id="add">${ic('plus')}مريض بهذه الردهة</button></div>
    ${list.length ? groups.map(([n, l]) => `<div class="sec">${all ? `<h3>${esc(n || 'بدون ردهة')} <span class="badge">${l.length}</span></h3>` : ''}<div class="plist">${l.map(patientRow).join('')}</div></div>`).join('') : `<div class="card">${empty('ماكو مرضى راقدين بهذه الردهة.')}</div>`}`;
  el.querySelector('#add').onclick = () => openPatientForm({ ward: all || none ? '' : w });
}
