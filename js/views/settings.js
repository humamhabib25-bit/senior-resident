import { isEn, setLang } from '../i18n.js';
import { state, settings } from '../store.js';
import { sb, db } from '../supa.js';
import { $, esc, field, inp, sel, toast, download, localISO, busy } from '../ui.js';
import { askPermission, runNotifications } from '../notify.js';
import { APP_VERSION } from '../config.js';
import { cat, loadCatalogs, searchDrugs } from '../catalog.js';
import { attachPicker, confirmBox } from '../ui.js';
import { ic } from '../icons.js';

export const title = 'إعداداتي';
export async function render(el) {
  const p = state.profile, s = settings();
  el.innerHTML = `<div class="grid g2">
  <form class="card" id="prof"><h3>معلوماتي</h3>
    ${field('الاسم', inp('full_name', p.full_name, 'text', 'required'))}${field('الهاتف', inp('phone', p.phone, 'tel'))}${field('المستشفى', inp('hospital', p.hospital))}
    <p class="small muted">البريد: ${esc(p.email)}${p.subscription_until ? ` · الاشتراك لغاية ${esc(p.subscription_until)}` : ''}<br>المساعد الذكي: ${p.role === 'admin' ? 'مفعّل (مدير)' : p.ai_enabled ? `مفعّل · <span id="ai-used">…</span> من ${p.ai_monthly_limit} طلب هذا الشهر` : 'غير مفعّل لحسابك'}</p>
    <button class="btn primary">حفظ</button></form>
  <form class="card" id="prefs"><h3>التنبيهات والعرض</h3>
    <label class="check"><input type="checkbox" name="notify" ${s.notify ? 'checked' : ''}> إشعارات على الجهاز</label>
    <label class="check"><input type="checkbox" name="notify_ops" ${s.notify_ops ? 'checked' : ''}> تذكير بعمليات اليوم وباچر</label>
    <label class="check"><input type="checkbox" name="notify_labs" ${s.notify_labs ? 'checked' : ''}> إشعار حتى للتنبيهات المتوسطة</label>
    <div class="row3">${field('حد الهيموغلوبين للتنبيه', inp('hb_threshold', s.hb_threshold, 'number', 'step="0.5" min="6" max="10"'))}${field('نبهني إذا التحاليل أقدم من (أيام)', inp('lab_gap_days', s.lab_gap_days, 'number', 'min="1" max="14"'))}${field('نبهني إذا الرقود أطول من (أيام)', inp('los_days', s.los_days, 'number', 'min="3" max="60"'))}</div>
    <label class="check"><input type="checkbox" name="ai_include_ids" ${s.ai_include_ids ? 'checked' : ''}> إرسال اسم المريض ورقم ملفه للمساعد الذكي</label>
    ${field('المظهر', sel('theme', [['auto', 'حسب الجهاز'], ['light', 'فاتح'], ['dark', 'غامق']], s.theme || 'auto'))}
    <label class="field"><span>اللغة</span><select id="lang-sel" data-noi18n><option value="ar" ${isEn() ? '' : 'selected'}>العربية</option><option value="en" ${isEn() ? 'selected' : ''}>English (medical terms)</option></select></label>
    <div class="toolbar"><button class="btn primary">حفظ</button><button type="button" class="btn" id="perm">السماح بالإشعارات</button><button type="button" class="btn ghost" id="test">إشعار تجريبي</button></div></form>
  <form class="card" id="pw"><h3>تغيير كلمة السر</h3>${field('كلمة السر الجديدة', inp('password', '', 'password', 'minlength="8" required autocomplete="new-password" dir="ltr"'))}<button class="btn">تغيير</button></form>
  <section class="card"><h3>أسمائي التجارية للأدوية <span class="badge">${cat.aliases.length}</span></h3>
    <p class="small muted" style="margin-top:0">الاسم التجاري اللي تكتبه عادةً، وبالبحث يطلعلك الدواء باسمه العلمي.</p>
    <form id="al-form" class="row2" style="align-items:end">${field('الاسم التجاري', inp('brand', '', 'text', 'required dir="ltr" placeholder="Tramal"'))}${field('الاسم العلمي', '<input id="al-drug" dir="ltr" placeholder="ابحث: tramadol" required>')}<div><button class="btn primary">حفظ</button></div></form>
    <div class="sec">${cat.aliases.map(a => `<div class="medrow"><span class="ltr"><b>${esc(a.brand)}</b> ← ${esc(cat.byDrug[a.drug_id]?.generic || '')}</span><button class="icon-btn" data-delal="${a.id}" aria-label="حذف">${ic('trash', 16)}</button></div>`).join('') || '<p class="muted small" style="margin:0">ما مضيف أسماء بعد.</p>'}</div>
  </section>
  <section class="card"><h3>بياناتي</h3><p class="muted">نزّل نسخة من كل بياناتك (مرضى، تحاليل، عمليات، ملاحظات) كملف JSON أو جدول CSV للمرضى.</p>
    <div class="toolbar"><button class="btn" id="json">نسخة احتياطية JSON</button><button class="btn" id="csv">المرضى CSV</button></div>
    <h4 style="margin-top:12px">تثبيت على الموبايل</h4><p class="small muted">من المتصفح: القائمة ← "إضافة إلى الشاشة الرئيسية". يشتغل كتطبيق ويرسل إشعارات.</p>
    <p class="small muted">الإصدار ${APP_VERSION}</p></section></div>`;
  sb.rpc('ai_usage_month').then(({ data }) => { const x = el.querySelector('#ai-used'); if (x) x.textContent = data ?? 0; });
  $('#prof', el).onsubmit = async (e) => { e.preventDefault(); const f = e.target; try { state.profile = await db.update('profiles', p.id, { full_name: f.full_name.value.trim(), phone: f.phone.value.trim() || null, hospital: f.hospital.value.trim() || null }); toast('انحفظ ✓'); } catch (er) { toast(er.message, 'err'); } };
  $('#prefs', el).onsubmit = async (e) => {
    e.preventDefault(); const f = e.target;
    const ns = { ...p.settings, notify: f.notify.checked, notify_ops: f.notify_ops.checked, notify_labs: f.notify_labs.checked, hb_threshold: Number(f.hb_threshold.value), lab_gap_days: Number(f.lab_gap_days.value), los_days: Number(f.los_days.value), theme: f.theme.value, ai_include_ids: f.ai_include_ids.checked };
    try { state.profile = await db.update('profiles', p.id, { settings: ns }); window.__applyTheme?.(); toast('انحفظ ✓'); } catch (er) { toast(er.message, 'err'); }
  };
  $('#lang-sel', el).onchange = (e) => setLang(e.target.value);
  $('#perm', el).onclick = async () => toast((await askPermission()) === 'granted' ? 'الإشعارات مفعّلة ✓' : 'ما تفعّلت — راجع إعدادات المتصفح', 'ok');
  $('#test', el).onclick = async () => {
    if ((await askPermission()) !== 'granted') return toast('الإشعارات مو مفعّلة', 'err');
    const reg = await navigator.serviceWorker?.getRegistration();
    const o = { body: 'هذا إشعار تجريبي من نظام المقيم الأقدم', icon: 'icons/icon-192.png', dir: 'rtl' };
    reg ? reg.showNotification('المقيم الأقدم', o) : new Notification('المقيم الأقدم', o);
  };
  $('#pw', el).onsubmit = async (e) => { e.preventDefault(); const b = e.target.querySelector('button'); busy(b, true); const { error } = await sb.auth.updateUser({ password: e.target.password.value }); busy(b, false); error ? toast(error.message, 'err') : (toast('تغيرت كلمة السر ✓'), e.target.reset()); };
  let alDrug = null;
  attachPicker($('#al-drug', el), { search: (q) => searchDrugs(q), render: (r) => `<span><b>${esc(r.drug.generic)}</b></span><small>${esc(r.drug.class || '')}</small>`, pick: (r) => { alDrug = r.drug; $('#al-drug', el).value = r.drug.generic; } });
  $('#al-form', el).onsubmit = async (e) => {
    e.preventDefault(); if (!alDrug) return toast('اختار الاسم العلمي من القائمة', 'err');
    try { await db.insert('drug_aliases', { drug_id: alDrug.id, brand: e.target.brand.value.trim() }); await loadCatalogs(); toast('انحفظ ✓'); render(el); } catch (er) { toast(er.message.includes('duplicate') ? 'هذا الاسم محفوظ مسبقاً' : er.message, 'err'); }
  };
  el.querySelectorAll('[data-delal]').forEach(b => b.onclick = async () => { if (await confirmBox('حذف', 'تحذف هذا الاسم التجاري؟')) { await db.remove('drug_aliases', b.dataset.delal); await loadCatalogs(); render(el); } });
  $('#json', el).onclick = async () => {
    const [notes, rem] = await Promise.all([db.list('progress_notes'), db.list('reminders')]);
    download(`senior-resident-backup-${localISO()}.json`, JSON.stringify({ exported_at: new Date().toISOString(), attendings: state.attendings, patients: state.patients, investigations: state.invs, operations: state.ops, patient_meds: state.meds.map(({ drug, ...m }) => m), drug_aliases: cat.aliases, progress_notes: notes, reminders: rem }, null, 1), 'application/json');
  };
  $('#csv', el).onclick = () => {
    const cols = ['full_name', 'file_no', 'age', 'sex', 'ward', 'bed', 'diagnosis', 'status', 'admission_date', 'discharge_date', 'summary', 'plan'];
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    download(`patients-${localISO()}.csv`, '﻿' + [cols.join(','), ...state.patients.map(p => cols.map(c => q(p[c])).join(','))].join('\n'), 'text/csv');
  };
}
