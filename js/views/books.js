import { state } from '../store.js';
import { sb, db } from '../supa.js';
import { $, $$, esc, modal, field, inp, area, sel, toast, confirmBox, fmtDate } from '../ui.js';
import { ic } from '../icons.js';

export const title = 'المكتبة';
let scope = 'all', q = '', cat = '';
const CATS = ['كتب', 'إرشادات (Guidelines)', 'بروتوكولات القسم', 'مقالات', 'محاضرات', 'نماذج وأوراق', 'أخرى'];

async function openItem(it) {
  if (it.kind === 'link') return window.open(it.url, '_blank', 'noopener');
  const { data, error } = await sb.storage.from('library').createSignedUrl(it.file_path, 3600);
  if (error) return toast(error.message, 'err');
  window.open(data.signedUrl, '_blank', 'noopener');
}

export async function render(el) {
  const items = await db.list('library_items', x => x.order('created_at', { ascending: false }));
  const isAdmin = state.profile.role === 'admin';
  el.innerHTML = `
  <div class="page-h"><div><h3>المكتبة</h3><p>الكتب والإرشادات والملفات اللي ترفعها${isAdmin ? '، وتگدر تشاركها ويه كل المستخدمين' : '. المكتبة المشتركة يضيفها مدير النظام'}.</p></div>
    <button class="btn primary" id="add">${ic('plus')}إضافة ملف أو رابط</button></div>
  <div class="toolbar"><div class="seg" id="sc">${[['all', 'الكل'], ['shared', 'المشتركة'], ['personal', 'الخاصة بي']].map(([v, t]) => `<button class="${scope === v ? 'on' : ''}" data-v="${v}">${t}</button>`).join('')}</div>
    ${sel('cat', [['', 'كل الأصناف'], ...CATS.map(c => [c, c])], cat, 'id="cat"')}<input type="search" id="q" placeholder="بحث بالعنوان" value="${esc(q)}"></div>
  <div id="list"></div>`;
  const draw = () => {
    const list = items.filter(i => (scope === 'all' || i.scope === scope) && (!cat || i.category === cat) && (!q || `${i.title} ${i.notes || ''}`.toLowerCase().includes(q.toLowerCase())));
    $('#list', el).innerHTML = list.length ? `<div class="plist">${list.map(i => `<div class="prow" style="grid-template-columns:auto minmax(0,1fr) auto">
      <span class="los">${ic(i.kind === 'link' ? 'link' : 'book', 22)}</span>
      <div><h4>${esc(i.title)} ${i.scope === 'shared' ? '<span class="badge blue">مشتركة</span>' : '<span class="badge">خاصة</span>'}</h4><p>${esc([i.category, i.notes].filter(Boolean).join(' · ') || fmtDate(i.created_at.slice(0, 10)))}</p></div>
      <div class="meta" style="grid-auto-flow:column;align-items:center"><button class="btn sm" data-open="${i.id}">فتح</button>${i.owner_id === state.user.id || (i.scope === 'shared' && isAdmin) ? `<button class="icon-btn" data-del="${i.id}" aria-label="حذف">${ic('trash', 16)}</button>` : ''}</div></div>`).join('')}</div>`
      : '<div class="card empty">المكتبة فارغة. ضيف أول كتاب أو إرشاد.</div>';
    $$('[data-open]', el).forEach(b => b.onclick = () => openItem(items.find(i => i.id === b.dataset.open)));
    $$('[data-del]', el).forEach(b => b.onclick = async () => {
      const it = items.find(i => i.id === b.dataset.del);
      if (!await confirmBox('حذف', `تحذف "${it.title}" من المكتبة؟`)) return;
      try { if (it.file_path) await sb.storage.from('library').remove([it.file_path]); await db.remove('library_items', it.id); toast('انحذف'); render(el); } catch (e) { toast(e.message, 'err'); }
    });
  };
  $$('#sc button', el).forEach(b => b.onclick = () => { scope = b.dataset.v; $$('#sc button', el).forEach(x => x.classList.toggle('on', x === b)); draw(); });
  $('#cat', el).onchange = (e) => { cat = e.target.value; draw(); };
  $('#q', el).oninput = (e) => { q = e.target.value; draw(); };
  $('#add', el).onclick = async () => {
    const v = await modal({
      title: 'إضافة للمكتبة', ok: 'حفظ',
      body: `${field('العنوان', inp('title', '', 'text', 'required dir="auto" placeholder="Rutherford 10th ed. — Chapter 102"'))}
        <div class="row2">${field('الصنف', sel('category', CATS.map(c => [c, c]), 'كتب'))}${isAdmin ? field('لمن', sel('scope', [['personal', 'خاصة بي'], ['shared', 'مشتركة لكل المستخدمين']], 'shared')) : ''}</div>
        ${field('ملف (PDF أو صورة أو Word، لحد 200MB)', '<input name="file" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.epub,image/*">')}
        ${field('أو رابط', inp('url', '', 'url', 'dir="ltr" placeholder="https://…"'))}
        ${field('ملاحظة', inp('notes', '', 'text', 'dir="auto"'))}`,
    });
    if (!v) return;
    if (!v.file && !v.url) return toast('ضيف ملف أو رابط', 'err');
    const sc = isAdmin ? (v.scope || 'shared') : 'personal';
    try {
      const row = { title: v.title, category: v.category, scope: sc, notes: v.notes || null, department_id: state.profile.department_id || null };
      if (v.file) {
        if (v.file.size > 200 * 1024 * 1024) throw new Error('الملف أكبر من 200MB');
        const safe = v.file.name.replace(/[^\w.\-]+/g, '_');
        const path = `${sc === 'shared' ? 'shared' : state.user.id}/${Date.now()}_${safe}`;
        toast('جاري رفع الملف…');
        const { error } = await sb.storage.from('library').upload(path, v.file, { contentType: v.file.type || 'application/octet-stream' });
        if (error) throw new Error(error.message);
        Object.assign(row, { kind: 'file', file_path: path });
      } else Object.assign(row, { kind: 'link', url: v.url });
      await db.insert('library_items', row);
      toast('انضاف للمكتبة'); render(el);
    } catch (e) { toast(e.message, 'err'); }
  };
  draw();
}
