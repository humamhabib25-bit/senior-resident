// أدوات الواجهة المشتركة
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const localISO = (d = new Date()) => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); };
const AR_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const AR_MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
export const monthName = (m) => AR_MONTHS[m];
export const dayName = (d) => AR_DAYS[d];
export function fmtDate(s, withDay = false) {
  if (!s) return '—';
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return `${withDay ? AR_DAYS[dt.getDay()] + ' ' : ''}${d} ${AR_MONTHS[m - 1]} ${y}`;
}
export const fmtTime = (t) => t ? String(t).slice(0, 5) : '';

export function toast(msg, type = 'ok') {
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.append(box); }
  const t = document.createElement('div');
  t.className = `toast ${type}`; t.textContent = msg;
  box.append(t);
  setTimeout(() => t.remove(), 3800);
}

// نافذة منبثقة ترجع Promise بالنتيجة
export function modal({ title, body, ok = 'حفظ', cancel = 'إلغاء', danger = false, wide = false, onOpen }) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
      <header><h3>${esc(title)}</h3><button class="icon-btn" data-x aria-label="إغلاق"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>
      <form class="modal-body">${body}<footer>
        ${cancel ? `<button type="button" class="btn ghost" data-x>${esc(cancel)}</button>` : ''}
        ${ok ? `<button type="submit" class="btn ${danger ? 'danger' : 'primary'}">${esc(ok)}</button>` : ''}
      </footer></form></div>`;
    document.body.append(wrap);
    const form = $('form', wrap);
    const close = (v) => { wrap.remove(); resolve(v); };
    $$('[data-x]', wrap).forEach(b => b.onclick = () => close(null));
    wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) close(null); });
    form.onsubmit = (e) => { e.preventDefault(); close(formData(form)); };
    onOpen?.(wrap, close);
    setTimeout(() => $('input:not([type=hidden]),textarea,select', form)?.focus(), 30);
  });
}
export const confirmBox = (title, text, ok = 'تأكيد') => modal({ title, body: `<p>${esc(text)}</p>`, ok, danger: true }).then(v => v !== null);

export function formData(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') { if (el.dataset.group) { (o[el.dataset.group] ||= []); if (el.checked) o[el.dataset.group].push(el.value); } else o[el.name] = el.checked; }
    else if (el.type === 'file') o[el.name] = el.files?.[0] || null;
    else o[el.name] = el.value.trim();
  }
  return o;
}

export const field = (label, input, cls = '') => `<label class="field ${cls}"><span>${esc(label)}</span>${input}</label>`;
export const inp = (name, v = '', type = 'text', extra = '') => `<input name="${name}" type="${type}" value="${esc(v)}" ${extra}>`;
export const area = (name, v = '', rows = 3, extra = '') => `<textarea name="${name}" rows="${rows}" ${extra}>${esc(v)}</textarea>`;
export const sel = (name, opts, v = '', extra = '') => `<select name="${name}" ${extra}>${opts.map(o => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(val) === String(v ?? '') ? 'selected' : ''}>${esc(lab)}</option>`; }).join('')}</select>`;

export const STATUS_AR = { admitted: 'راقد', discharged: 'خرج', outpatient: 'استشاري', referred: 'محوّل', deceased: 'متوفى' };
export const OP_STATUS_AR = { waiting: 'قائمة الانتظار', planned: 'مجدولة', ready: 'جاهز', done: 'أُجريت', postponed: 'مؤجلة', cancelled: 'ملغاة' };

export function download(name, text, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export async function copyText(t) {
  try { await navigator.clipboard.writeText(t); toast('انسخ ✓'); } catch { toast('ما گدرت أنسخ — حدد النص يدوياً', 'err'); }
}
export function busy(btn, on) { if (!btn) return; btn.disabled = on; btn.classList.toggle('loading', on); }

// قائمة بحث منسدلة تحت حقل نص (للتحاليل والأدوية)
export function attachPicker(input, { search, render, pick, minLen = 1 }) {
  const wrap = input.parentElement; wrap.classList.add('picker');
  const list = document.createElement('div'); list.className = 'picker-list'; list.hidden = true; wrap.append(list);
  let items = [], act = 0;
  const draw = () => {
    list.innerHTML = items.map((it, i) => `<button type="button" data-i="${i}" class="${i === act ? 'act' : ''}">${render(it)}</button>`).join('');
    list.hidden = !items.length;
  };
  const choose = (i) => { const it = items[i]; if (!it) return; list.hidden = true; items = []; pick(it); };
  input.setAttribute('autocomplete', 'off');
  input.addEventListener('input', () => { const q = input.value.trim(); items = q.length >= minLen ? search(q) : []; act = 0; draw(); });
  input.addEventListener('keydown', (e) => {
    if (list.hidden) return;
    if (e.key === 'ArrowDown') { act = Math.min(act + 1, items.length - 1); draw(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { act = Math.max(act - 1, 0); draw(); e.preventDefault(); }
    else if (e.key === 'Enter') { choose(act); e.preventDefault(); }
    else if (e.key === 'Escape') { list.hidden = true; }
  });
  list.addEventListener('mousedown', (e) => { const b = e.target.closest('button'); if (b) { e.preventDefault(); choose(Number(b.dataset.i)); } });
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) list.hidden = true; }, 150));
}
