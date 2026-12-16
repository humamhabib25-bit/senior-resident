import { CONDITIONS, SOURCES, LAB_RULES, KB_VERSION } from '../kb/cts_vascular.js';
import { $, $$, esc } from '../ui.js';
import { sourceTitle } from '../engine.js';
import { PAIRS, DRUG_SOURCES } from '../kb/drug_rules.js';
import { sourceUrl, SOURCES_CHECKED } from '../kb/cts_vascular.js';

export const title = 'المصادر والبروتوكولات';
let g = 'all', q = '';
export async function render(el) {
  el.innerHTML = `<div class="toolbar"><div class="seg" id="g">${[['all', 'الكل'], ['vascular', 'الأوعية'], ['thoracic', 'الصدر'], ['drugs', 'التداخلات الدوائية'], ['sources', 'المصادر']].map(([v, t]) => `<button class="${g === v ? 'on' : ''}" data-v="${v}">${t}</button>`).join('')}</div><input type="search" id="q" placeholder="بحث…" value="${esc(q)}"></div>
  <p class="note">ملخصات سريرية مكتوبة من الإرشادات المذكورة (إصدار القاعدة ${KB_VERSION}). راجعها مع البروتوكول المعتمد بقسمك؛ هي أداة تذكير وما تعوض الحكم السريري.</p>
  <div id="lib" class="card"></div>`;
  const draw = () => {
    const box = $('#lib', el);
    if (g === 'drugs') {
      box.innerHTML = `<h3>قواعد التداخل دواء-دواء</h3><p class="small muted">${esc(DRUG_SOURCES)}</p><ul class="ltr">${PAIRS.filter(r => !q || r[3].toLowerCase().includes(q.toLowerCase())).map(r => `<li><span class="badge ${r[2] === 'high' ? 'red' : 'amber'}">${r[2] === 'high' ? 'High' : 'Moderate'}</span> ${esc(r[3])}</li>`).join('')}</ul>
      <p class="small muted">إضافة لهذه القائمة يفحص النظام تعارض الأدوية مع: الكلية (eGFR والكرياتينين)، البوتاسيوم، الصفيحات وHIT، INR، السكر، الربو، عجز القلب، أم الدم والتسليخ (Fluoroquinolones)، الحساسية، والأدوية اللي لازم تتوقف قبل العملية.</p>`;
      return;
    }
    if (g === 'sources') {
      box.innerHTML = `<h3>المراجع الأساسية للفرع</h3><div class="scroll"><table class="stack"><thead><tr><th>المرجع</th><th>النوع</th><th>ملاحظة</th><th>الحالة</th></tr></thead><tbody>${SOURCES.filter(s => !q || s.title.toLowerCase().includes(q.toLowerCase())).map(s => `<tr><td dir="ltr" style="text-align:left">${sourceUrl(s) ? `<a href="${esc(sourceUrl(s))}" target="_blank" rel="noopener">${esc(s.title)}</a>` : esc(s.title)}</td><td>${esc(s.kind)}</td><td>${esc(s.note)}</td><td>${s.v ? `<span class="badge green">تم التحقق ${SOURCES_CHECKED}</span>` : s.kind === 'كتاب' ? '<span class="badge">كتاب</span>' : '<span class="badge amber">للمراجعة</span>'}</td></tr>`).join('')}</tbody></table></div>
      <p class="note">الروابط الخضراء تفتح المصدر الرسمي مباشرة، والباقي تفتح بحث PubMed عن العنوان. الكتب ارفعها من صفحة المكتبة.</p>
      <h3 style="margin-top:18px">قواعد التحاليل العامة</h3><ul dir="ltr" style="text-align:left">${LAB_RULES.map(r => `<li>${esc(r.text)} <small class="muted">— ${esc(sourceTitle(r.ref))}</small></li>`).join('')}</ul>`;
      return;
    }
    const list = CONDITIONS.filter(c => (g === 'all' || c.group === g) && (!q || [c.name, c.ar, ...c.keywords].join(' ').toLowerCase().includes(q.toLowerCase())));
    box.innerHTML = list.map(c => `<details class="lib-cond"><summary><span>${esc(c.ar)} <small class="muted" dir="ltr">${esc(c.name)}</small></span><span class="badge">${c.group === 'vascular' ? 'أوعية' : 'صدر'}</span></summary>
      <div dir="ltr" style="text-align:left">
      <b>Work-up:</b> ${c.workup.map(esc).join(', ')}
      ${[['admission', 'On admission'], ['preop', 'Pre-op'], ['postop', 'Post-op'], ['discharge', 'Discharge']].map(([k, t]) => c.phases[k]?.length ? `<h4 style="margin-top:10px">${t}</h4><ul>${c.phases[k].map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : '').join('')}
      <h4>Complications</h4><ul>${c.complications.map(x => `<li><b>${esc(x.name)}</b> (POD ${x.from}–${x.to > 365 ? '∞' : x.to}): ${esc(x.watch)} → <i>${esc(x.action)}</i></li>`).join('')}</ul>
      ${c.redflags.length ? `<h4>Red flags</h4><ul>${c.redflags.map(r => `<li style="color:var(--accent)">${esc(r)}</li>`).join('')}</ul>` : ''}
      <p class="small muted">Sources: ${c.refs.map(r => esc(sourceTitle(r))).join(' · ')}</p></div></details>`).join('') || '<p class="muted">ماكو نتائج.</p>';
  };
  $$('#g button', el).forEach(b => b.onclick = () => { g = b.dataset.v; $$('#g button', el).forEach(x => x.classList.toggle('on', x === b)); draw(); });
  $('#q', el).oninput = (e) => { q = e.target.value; draw(); };
  draw();
}
