import { state } from '../store.js';
import { sb, db, adminCall } from '../supa.js';
import { $, $$, esc, modal, field, inp, area, sel, toast, confirmBox, localISO, fmtDate, attachPicker } from '../ui.js';
import { cat, loadCatalogs, searchLabs, searchDrugs } from '../catalog.js';
import { ic } from '../icons.js';

export const title = 'لوحة الإدارة';
export async function render(el) {
  adminCall({ action: 'purge_orphans' }).catch(() => { });
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const [users, stats, deps, anns, usage] = await Promise.all([
    db.list('profiles', q => q.order('created_at')), db.rpc('admin_user_stats'), db.list('departments', q => q.order('created_at')), db.list('announcements', q => q.order('created_at', { ascending: false }).limit(5)),
    db.list('ai_usage', q => q.gte('created_at', monthStart.toISOString()).select('owner_id,input_tokens,output_tokens')),
  ]);
  const aiN = (id) => usage.filter(x => x.owner_id === id).length;
  const tok = usage.reduce((a, x) => a + (x.input_tokens || 0) + (x.output_tokens || 0), 0);
  const st = Object.fromEntries(stats.map(s => [s.user_id, s]));
  const dep = (id) => deps.find(d => d.id === id)?.name || '—';
  const t = localISO();
  const subState = (u) => u.role === 'admin' ? ['مدير', 'green'] : !u.active ? ['موقوف', 'red'] : u.subscription_until && u.subscription_until < t ? ['منتهي', 'red'] : u.subscription_until ? [`لغاية ${u.subscription_until}`, 'amber'] : ['مفتوح', 'green'];
  const residents = users.filter(u => u.role !== 'admin');
  el.innerHTML = `
  <div class="strip">
    <a><b>${residents.length}</b><span>مستخدمين</span></a>
    <a><b>${residents.filter(u => subState(u)[1] !== 'red').length}</b><span>فعّالين</span></a>
    <a><b>${stats.reduce((a, s) => a + Number(s.patients_total), 0)}</b><span>مرضى بالنظام</span></a>
    <a><b>${cat.labs.length}</b><span>تحليل بالقاعدة</span></a>
    <a><b>${cat.drugs.length}</b><span>دواء بالقاعدة</span></a>
    <a><b>${usage.length}</b><span>طلب ذكاء اصطناعي هذا الشهر</span></a>
    <a><b>${Math.round(tok / 1000)}k</b><span>توكن هذا الشهر</span></a>
  </div>
  <section class="card"><h3>المستخدمين <button class="btn primary sm" id="add-u">${ic('plus', 14)}تسجيل مستخدم</button></h3>
  <p class="small muted">الخصوصية: المدير يشوف الأعداد والنشاط فقط، وما يشوف بيانات مرضى المستخدمين.</p>
  <div class="scroll"><table class="stack"><thead><tr><th>الاسم</th><th>البريد</th><th>القسم / المستشفى</th><th>الاشتراك</th><th>راقد/كلي</th><th>عمليات قادمة</th><th>الذكاء الاصطناعي</th><th>آخر نشاط</th><th></th></tr></thead><tbody>
  ${users.map(u => { const s = st[u.id] || {}; const [lab, cls] = subState(u); return `<tr><td><b>${esc(u.full_name || '—')}</b>${u.phone ? `<br><small dir="ltr">${esc(u.phone)}</small>` : ''}</td><td dir="ltr">${esc(u.email)}</td><td>${esc(dep(u.department_id))}<br><small class="muted">${esc(u.hospital || '')}</small></td>
    <td><span class="badge ${cls}">${esc(lab)}</span></td><td>${s.patients_admitted ?? 0}/${s.patients_total ?? 0}</td><td>${s.ops_upcoming ?? 0}</td><td>${u.role === 'admin' ? 'مفعّل' : u.ai_enabled ? `${aiN(u.id)}/${u.ai_monthly_limit}` : '<span class="muted">مطفأ</span>'}</td><td>${s.last_activity ? fmtDate(s.last_activity.slice(0, 10)) : '—'}</td>
    <td>${u.role !== 'admin' ? `<button class="btn sm" data-u="${u.id}">إدارة</button>` : ''}</td></tr>`; }).join('')}
  </tbody></table></div></section>
  <div class="grid g2 sec">
  <section class="card"><h3>قاعدة التحاليل</h3><p class="small muted" style="margin-top:0">الاسم الكامل والمختصر والوحدة والمدى الطبيعي. التعديل يطبق على كل المستخدمين.</p>
    <div class="toolbar"><input id="lab-s" placeholder="ابحث عن تحليل لتعديله" dir="ltr"><button class="btn sm" id="add-lab">${ic('plus', 14)}تحليل جديد</button></div></section>
  <section class="card"><h3>قاعدة الأدوية</h3><p class="small muted" style="margin-top:0">الاسم العلمي والتصنيف والوسوم اللي يعتمد عليها فحص التداخلات.</p>
    <div class="toolbar"><input id="drug-s" placeholder="ابحث عن دواء لتعديله" dir="ltr"><button class="btn sm" id="add-drug">${ic('plus', 14)}دواء جديد</button></div></section>
  <section class="card"><h3>بوت الواتساب للاختصاصيين</h3>
    <p class="small muted" style="margin-top:0">الاختصاصي يكتب اسم المريض بالواتساب ويوصله آخر تقرير PDF. يشتغل بعد ربط رقم WhatsApp Business API من Meta.</p>
    <p class="small ltr" style="margin:0">Webhook URL:<br><code>https://qytyesvrsddccfahaxoc.supabase.co/functions/v1/wa-bot</code></p>
    <p class="small ltr muted">Secrets: WA_TOKEN · WA_PHONE_ID · WA_VERIFY_TOKEN · WA_APP_SECRET</p>
    <p class="small muted" style="margin:0">رقم الاختصاصي لازم يكون مسجل بصفحة الاختصاصيين حتى البوت يتعرف عليه.</p></section>
  <section class="card"><h3>الأقسام <button class="btn sm" id="add-d">${ic('plus', 14)}قسم</button></h3>
    ${deps.map(d => `<div class="medrow"><span>${esc(d.name)} <span class="badge">${esc(d.kb_key)}</span> ${d.active ? '' : '<span class="badge red">متوقف</span>'}</span><button class="btn sm ghost" data-d="${d.id}">تعديل</button></div>`).join('')}
    <p class="small muted">قاعدة المعرفة الحالية: جراحة الصدر والأوعية (cts_vascular). الأفرع الثانية تنضاف لها قاعدة خاصة لاحقاً.</p></section>
  <section class="card"><h3>إعلان لكل المستخدمين</h3>
    <form id="ann">${field('العنوان', inp('title', '', 'text', 'required'))}${field('النص', area('body', '', 2))}<button class="btn primary">نشر</button></form>
    ${anns.map(a => `<div class="medrow"><span><b>${esc(a.title)}</b> ${esc(a.body || '')} <small class="muted">${fmtDate(a.created_at.slice(0, 10))}</small></span><button class="icon-btn" data-a="${a.id}" aria-label="حذف">${ic('trash', 16)}</button></div>`).join('')}
  </section></div>`;

  $('#add-u', el).onclick = async () => {
    const v = await modal({ title: 'تسجيل مستخدم جديد', body: `${field('الاسم الكامل *', inp('full_name', '', 'text', 'required'))}<div class="row2">${field('البريد *', inp('email', '', 'email', 'required dir="ltr"'))}${field('كلمة سر مبدئية * (8+)', inp('password', '', 'text', 'required minlength="8" dir="ltr" autocomplete="off"'))}</div>
      <div class="row2">${field('الهاتف', inp('phone', '', 'tel'))}${field('المستشفى', inp('hospital'))}</div>
      <div class="row2">${field('القسم', sel('department_id', deps.map(d => [d.id, d.name]), deps[0]?.id))}${field('الاشتراك لغاية (فارغ = مفتوح)', inp('subscription_until', '', 'date'))}</div>
      <p class="small muted">بلّغ المستخدم بالبريد وكلمة السر، ويگدر يغيرها من إعداداته.</p>`, ok: 'تسجيل' });
    if (!v) return;
    try { await adminCall({ action: 'create', ...v }); toast('انسجل المستخدم ✓'); render(el); } catch (e) { toast(e.message, 'err'); }
  };
  $$('[data-u]', el).forEach(b => b.onclick = async () => {
    const u = users.find(x => x.id === b.dataset.u);
    const v = await modal({ title: `إدارة: ${u.full_name || u.email}`, body: `${field('الاسم', inp('full_name', u.full_name))}<div class="row2">${field('الهاتف', inp('phone', u.phone, 'tel'))}${field('المستشفى', inp('hospital', u.hospital))}</div>
      <div class="row2">${field('القسم', sel('department_id', [['', '—'], ...deps.map(d => [d.id, d.name])], u.department_id || ''))}${field('الاشتراك لغاية', inp('subscription_until', u.subscription_until, 'date'))}</div>
      <div class="chips">${[30, 90, 180, 365].map(d => `<button type="button" class="chip ext" data-d="${d}">+${d} يوم</button>`).join('')}</div>
      <label class="check"><input type="checkbox" name="active" ${u.active ? 'checked' : ''}> الحساب مفعّل</label>
      <div class="row2" style="align-items:end"><label class="check"><input type="checkbox" name="ai_enabled" ${u.ai_enabled ? 'checked' : ''}> تفعيل المساعد الذكي</label>${field('حد الطلبات الشهري', inp('ai_monthly_limit', u.ai_monthly_limit ?? 150, 'number', 'min="0"'))}</div>
      ${field('كلمة سر جديدة (اختياري)', inp('password', '', 'text', 'minlength="8" dir="ltr" autocomplete="off"'))}
      <button type="button" class="btn ghost" id="del-u" style="color:var(--accent)">حذف الحساب وكل بياناته</button>`,
      onOpen: (w, close) => {
        $$('.ext', w).forEach(c => c.onclick = () => { const i = w.querySelector('[name=subscription_until]'); const base = i.value && i.value > localISO() ? new Date(i.value) : new Date(); base.setDate(base.getDate() + Number(c.dataset.d)); i.value = localISO(base); });
        $('#del-u', w).onclick = async () => { if (!await confirmBox('حذف نهائي', `راح ينحذف حساب ${u.email} وكل مرضاه وملفاته ولا يمكن التراجع.`, 'حذف نهائي')) return; try { await adminCall({ action: 'delete', user_id: u.id }); toast('انحذف'); close(null); render(el); } catch (e) { toast(e.message, 'err'); } };
      } });
    if (!v) return;
    try {
      await db.update('profiles', u.id, { full_name: v.full_name, phone: v.phone || null, hospital: v.hospital || null, department_id: v.department_id || null, subscription_until: v.subscription_until || null, active: !!v.active, ai_enabled: !!v.ai_enabled, ai_monthly_limit: Number(v.ai_monthly_limit || 0) });
      if (v.password) await adminCall({ action: 'reset_password', user_id: u.id, password: v.password });
      toast('انحفظ ✓'); render(el);
    } catch (e) { toast(e.message, 'err'); }
  });
  const depForm = async (d = {}) => {
    const v = await modal({ title: d.id ? 'تعديل قسم' : 'قسم جديد', body: field('اسم القسم', inp('name', d.name, 'text', 'required')) + field('قاعدة المعرفة', sel('kb_key', [['cts_vascular', 'جراحة الصدر والأوعية']], d.kb_key)) + `<label class="check"><input type="checkbox" name="active" ${d.active ?? true ? 'checked' : ''}> فعّال</label>` });
    if (!v) return;
    const row = { name: v.name, kb_key: v.kb_key, active: !!v.active };
    d.id ? await db.update('departments', d.id, row) : await db.insert('departments', row); render(el);
  };
  $('#add-d', el).onclick = () => depForm();
  $$('[data-d]', el).forEach(b => b.onclick = () => depForm(deps.find(d => d.id === b.dataset.d)));
  const labForm = async (l = {}) => {
    const v = await modal({ title: l.code ? `تعديل ${l.abbr}` : 'تحليل جديد', body: `<div class="row2">${field('الرمز (إنگليزي، ثابت)', inp('code', l.code, 'text', `required dir="ltr" pattern="[a-z0-9_]+" ${l.code ? 'readonly' : ''}`))}${field('المختصر', inp('abbr', l.abbr, 'text', 'required dir="ltr"'))}</div>
      ${field('الاسم الكامل', inp('name', l.name, 'text', 'required dir="ltr"'))}<div class="row2">${field('التصنيف', inp('category', l.category || 'Other', 'text', 'dir="ltr"'))}${field('الوحدة', inp('unit', l.unit, 'text', 'dir="ltr"'))}</div>
      <div class="row3">${field('الطبيعي من', inp('ref_low', l.ref_low ?? '', 'number', 'step="any"'))}${field('الطبيعي إلى', inp('ref_high', l.ref_high ?? '', 'number', 'step="any"'))}${field('حرج أقل من', inp('crit_low', l.crit_low ?? '', 'number', 'step="any"'))}${field('حرج أعلى من', inp('crit_high', l.crit_high ?? '', 'number', 'step="any"'))}</div>` });
    if (!v) return;
    const n = (x) => x === '' ? null : Number(x);
    const row = { code: v.code.toLowerCase(), abbr: v.abbr, name: v.name, category: v.category || 'Other', unit: v.unit || null, ref_low: n(v.ref_low), ref_high: n(v.ref_high), crit_low: n(v.crit_low), crit_high: n(v.crit_high) };
    try { if (l.code) { const { code, ...r } = row; await sb.from('lab_tests').update(r).eq('code', l.code).throwOnError(); } else await db.insert('lab_tests', { ...row, sort: 500 }); await loadCatalogs(); toast('انحفظ ✓'); } catch (e) { toast(e.message, 'err'); }
  };
  const drugForm = async (d = {}) => {
    const v = await modal({ title: d.id ? `تعديل ${d.generic}` : 'دواء جديد', body: `${field('الاسم العلمي', inp('generic', d.generic, 'text', 'required dir="ltr"'))}${field('التصنيف', inp('class', d.class, 'text', 'dir="ltr"'))}
      ${field('الوسوم (مفصولة بمسافة) — تحدد التداخلات', inp('tags', (d.tags || []).join(' '), 'text', 'dir="ltr" placeholder="anticoag doac renal_dose"'))}${field('طرق الإعطاء', inp('routes', (d.routes || []).join(' '), 'text', 'dir="ltr" placeholder="IV PO"'))}
      <p class="note ltr">Tags: anticoag, antiplatelet, nsaid, ace, arb, k_sparing, k_supp, hyperk, hypok, nephrotoxic, renal_dose, qt, serotonergic, opioid, benzo, sedative, bb, bb_nonsel, nondhp_ccb, digoxin, statin, cyp3a4_inh_strong, cyp3a4_ind, vka, vka_potentiator, doac, lmwh, heparin, metformin, sglt2, insulin, sulfonylurea, hypoglycemic, fq, steroid, penicillin, cephalosporin, carbapenem, sulfa…</p>` });
    if (!v) return;
    const row = { generic: v.generic, class: v.class || null, tags: v.tags.split(/\s+/).filter(Boolean), routes: v.routes.split(/\s+/).filter(Boolean) };
    try { d.id ? await db.update('drugs', d.id, row) : await db.insert('drugs', row); await loadCatalogs(); toast('انحفظ ✓'); } catch (e) { toast(e.message, 'err'); }
  };
  attachPicker($('#lab-s', el), { search: (q) => searchLabs(q), render: (l) => `<span><b>${esc(l.abbr)}</b> <small>${esc(l.name)}</small></span><small>${esc(l.unit || '')}</small>`, pick: (l) => { $('#lab-s', el).value = ''; labForm(l); } });
  attachPicker($('#drug-s', el), { search: (q) => searchDrugs(q), render: (r) => `<span><b>${esc(r.drug.generic)}</b></span><small>${esc(r.drug.class || '')}</small>`, pick: (r) => { $('#drug-s', el).value = ''; drugForm(r.drug); } });
  $('#add-lab', el).onclick = () => labForm();
  $('#add-drug', el).onclick = () => drugForm();
  $('#ann', el).onsubmit = async (e) => { e.preventDefault(); await db.insert('announcements', { title: e.target.title.value.trim(), body: e.target.body.value.trim() || null }); toast('انتشر الإعلان'); render(el); };
  $$('[data-a]', el).forEach(b => b.onclick = async () => { await db.remove('announcements', b.dataset.a); render(el); });
}
