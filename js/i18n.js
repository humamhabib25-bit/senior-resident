// دعم اللغتين: العربية (الأصل) والإنگليزية بالمصطلحات الطبية
// الترجمة تصير على النصوص الظاهرة بالواجهة، وبيانات المستخدم (أسماء، ملاحظات…) تبقى مثل ما انكتبت.
import { EN, EN_PATTERNS } from './i18n_en.js';

const KEY = 'sr_lang';
export const getLang = () => { try { return localStorage.getItem(KEY) === 'en' ? 'en' : 'ar'; } catch { return 'ar'; } };
export const isEn = () => getLang() === 'en';
export const LOC = () => (isEn() ? 'en-GB' : 'ar-IQ');
export function setLang(l) { try { localStorage.setItem(KEY, l === 'en' ? 'en' : 'ar'); } catch { } location.reload(); }

const AR = /[؀-ۿ]/;
const dict = new Map();
let maxWords = 1;
function addAll(obj) {
  for (const [k, v] of Object.entries(obj)) {
    const key = k.replace(/\s+/g, ' ').trim();
    if (!key || dict.has(key)) continue;
    dict.set(key, v);
    maxWords = Math.max(maxWords, key.split(' ').length);
  }
}
addAll(EN);
export function addTerms(obj) { addAll(obj); cache.clear(); }

const cache = new Map();
// استبدالات مسبقة لعبارات فيها أرقام داخل نص أطول
const PRE = [
  [/اليوم (\d+) بعد العملية \(POD (\d+)\)/g, 'POD $2'],
  [/اليوم (\d+) من الرقود/g, 'Hospital day $1'],
  [/\(اليوم (\d+)\)/g, '(day $1)'],
  [/(\d+) سنة ذكر/g, '$1 y, male'], [/(\d+) سنة أنثى/g, '$1 y, female'], [/(\d+) سنة/g, '$1 y'],
];
const SINGULAR = /\b1 (days|patients|wards|alerts|operations|users|results|notes|hospital days|follow-up notes|important alerts)\b/g;
const fixPlural = (s) => s.replace(SINGULAR, (m, w) => '1 ' + w.replace(/s\b/, ''));

function pattern(s) {
  for (const [re, out] of EN_PATTERNS) if (re.test(s)) {
    const r = s.replace(re, out);
    return AR.test(r) ? (cover(r) ?? r) : r;
  }
  return null;
}
// يغطي النص كلمة كلمة بالعبارات المعروفة؛ إذا بقت كلمة عربية مو معروفة يرجّع null
function cover(s) {
  const toks = s.split(' ');
  const out = [];
  for (let i = 0; i < toks.length;) {
    if (!AR.test(toks[i])) { out.push(toks[i]); i++; continue; }
    let hit = null;
    for (let n = Math.min(maxWords, toks.length - i); n >= 1; n--) {
      const ph = toks.slice(i, i + n).join(' ');
      if (dict.has(ph)) { hit = [dict.get(ph), n]; break; }
      // كلمة ملتصقة بعلامة ترقيم بالنهاية
      const m = ph.match(/^(.*?)([.,:;؟?!)(]+)$/);
      if (m && dict.has(m[1])) { hit = [dict.get(m[1]) + m[2].replace('؟', '?'), n]; break; }
    }
    if (!hit) return null;
    out.push(hit[0]); i += hit[1];
  }
  return out.join(' ');
}
function one(s) {
  if (dict.has(s)) return dict.get(s);
  return pattern(s) ?? cover(s);
}
// ترجمة نص كامل. exact = بس مطابقة تامة (لبيانات ممكن تكون من المستخدم)
export function tr(raw, exact = false) {
  if (!raw || !AR.test(raw)) return raw;
  const lead = raw.match(/^\s*/)[0], trail = raw.match(/\s*$/)[0];
  let s = raw.replace(/\s+/g, ' ').trim();
  for (const [re, out] of PRE) s = s.replace(re, out);
  const ck = (exact ? '1' : '0') + s;
  if (cache.has(ck)) { const c = cache.get(ck); return c == null ? raw : lead + c + trail; }
  let res = dict.get(s) ?? pattern(s);
  if (res == null && exact && s.split(' ').length <= 5) res = cover(s);
  if (res == null && !AR.test(s)) res = s;
  if (res == null && !exact) {
    res = cover(s);
    if (res == null) {
      // تقسيم على الفواصل وترجمة كل جزء معروف
      const parts = s.split(/(\s·\s|\s—\s|\s←\s|:\s)/);
      if (parts.length > 1) {
        let changed = false;
        const out = parts.map((p, i) => {
          if (i % 2) return p.replace('←', '→');
          if (!AR.test(p)) return p;
          const t = one(p.trim());
          if (t == null) return p;
          changed = true; return t;
        });
        if (changed) res = out.join('');
      }
    }
  }
  if (res != null) res = fixPlural(res);
  cache.set(ck, res);
  return res == null ? raw : lead + res + trail;
}
// للنصوص اللي تنبني بالكود (رسائل واتساب، إشعارات)
export const t = (s) => (isEn() ? tr(s) : s);

const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE']);
const ATTRS = ['placeholder', 'title', 'aria-label'];
function skipEl(el) {
  for (let e = el; e && e !== document.body; e = e.parentElement) {
    if (SKIP.has(e.tagName) || e.isContentEditable || e.hasAttribute?.('data-noi18n')) return true;
  }
  return false;
}
const exactEl = (el) => !!el?.closest?.('[dir="auto"], .ud');
function doText(n) {
  const p = n.parentElement;
  if (!p || !AR.test(n.nodeValue) || skipEl(p)) return;
  const v = tr(n.nodeValue, exactEl(p));
  if (v !== n.nodeValue) n.nodeValue = v;
}
function doEl(el) {
  if (el.closest?.('[data-noi18n]') || el.isContentEditable) return;
  for (const a of ATTRS) { const v = el.getAttribute(a); if (v && AR.test(v)) { const n = tr(v); if (n !== v) el.setAttribute(a, n); } }
  if (el.tagName === 'INPUT' && (el.type === 'button' || el.type === 'submit') && AR.test(el.value)) { const n = tr(el.value); if (n !== el.value) el.value = n; }
  if (el.getAttribute('dir') === 'rtl' && !el.hasAttribute('data-keep-dir')) el.setAttribute('dir', 'ltr');
}
export function translateTree(root) {
  if (!isEn() || !root) return;
  if (root.nodeType === 3) return doText(root);
  if (root.nodeType !== 1) return;
  doEl(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n;
  while ((n = w.nextNode())) n.nodeType === 3 ? doText(n) : doEl(n);
}

// المصطلحات والعناوين الطبية تبقى بالإنگليزي حتى بالنسخة العربية
const MED_KEYS = ['النبذة', 'المعلومات الشخصية', 'التاريخ المرضي', 'العلاجات', 'التحاليل المختبرية', 'التحاليل', 'الأشعة التصويرية', 'تقارير أخرى',
  'ملاحظات العملية', 'موعد العملية', 'تقرير الخروج', 'السجل اليومي', 'الخطوات والمضاعفات', 'المعلومات الشخصية والدخول',
  'الشكوى الرئيسية (C/C)', 'القصة المرضية الحالية (HPI)', 'السوابق المرضية (PMH)', 'السوابق الجراحية (PSH)', 'التاريخ العائلي', 'التاريخ الاجتماعي (تدخين، عمل…)',
  'الشكوى الرئيسية', 'القصة المرضية', 'السوابق المرضية', 'السوابق الجراحية', 'الأمراض المرافقة', 'الحساسية', 'التشخيص', 'التشخيص المبدئي', 'التشخيص / المرحلة', 'فصيلة الدم',
  'البروتوكول المرتبط', 'البروتوكول', 'التخدير', 'الجرّاحون', 'الموجودات (Findings)', 'النزف التقديري', 'مضاعفات أثناء العملية', 'أوامر ما بعد العملية', 'تفاصيل العملية (Procedure)',
  'ملخص الحالة', 'ملخص الخروج', 'علاجات الخروج', 'المتابعة والتعليمات', 'المتابعة', 'سبب الوفاة', 'وقت الوفاة', 'تاريخ ووقت الوفاة', 'المصير', 'مصير المريض',
  'خرج متحسناً', 'خرج بنفس وضعه', 'نُقل إلى مستشفى آخر', 'خرج على مسؤوليته', 'متوفى',
  'تحضير العملية', 'تحاليل ما قبل العملية (CBC, RFT, Coag)', 'حجز الدم / Cross-match', 'الموافقة الجراحية (Consent)', 'تعليم الجهة (Site marking)', 'الصيام (NPO)', 'تقييم التخدير',
  'التقييم القلبي وإيقاف مضادات التخثر', 'المضاد الحيوي الوقائي', 'خطة مضادات التخثر والأسبرين',
  'الجرعة', 'الطريق', 'التكرار', 'الاسم العلمي', 'الاسم التجاري', 'التداخلات الدوائية', 'مراجعة الأدوية', 'العلاجات الحالية', 'العلاجات الملغاة',
  'فحوصات ناقصة حسب البروتوكول', 'مضاعفات انتبه لها', 'مضاعفات متوقعة بعد العمليات', 'تسليم SBAR', 'أيام الرقود', 'مدة الرقود', 'معدل الرقود (يوم)', 'ملاحظة اليوم SOAP',
  'آخر النتائج غير الطبيعية', 'جدول المقارنة', 'ورقة التحاليل', 'إدراج التحليل كصورة', 'ملاحظة المتابعة', 'الفحص', 'النتيجة / التقرير', 'دخول / تقييم', 'بعد العملية',
  'منين جاي المريض؟', 'الطوارئ', 'العيادة الاستشارية', 'استشارة من قسم آخر', 'إحالة من طبيب', 'محوّل من مستشفى آخر', 'دخول بارد (مجدول)', 'من العناية المركزة',
  'تاريخ الدخول', 'تاريخ الخروج', 'الاختصاصي', 'تقرير الحالة الكامل', 'تقرير الحالة', 'تقرير خروج', 'المرفقات'];
let MED = null;
export const med = (s) => { if (!MED) MED = new Map(MED_KEYS.filter(k => dict.has(k)).map(k => [k, dict.get(k)])); return MED.get(s) ?? s; };
function medText(n) {
  const v = n.nodeValue; if (!v || !AR.test(v)) return;
  const p = n.parentElement; if (!p || p.closest('[data-noi18n],textarea,script,style')) return;
  const s = v.replace(/\s+/g, ' ').trim();
  let r = MED.get(s);
  if (r == null) { const m = s.match(/^(.+?) \((\d+)\)$/); if (m && MED.has(m[1])) r = `${MED.get(m[1])} (${m[2]})`; }
  if (r == null) { const m = s.match(/^(.+?):$/); if (m && MED.has(m[1])) r = MED.get(m[1]) + ':'; }
  if (r != null && r !== s) n.nodeValue = v.replace(s, r);
}
function medTree(root) {
  if (root.nodeType === 3) return medText(root);
  if (root.nodeType !== 1) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) medText(n);
}
export function translateMed(root) { if (!isEn()) { med(''); medTree(root); } }

export function initI18n(extra = {}) {
  addTerms(extra);
  const html = document.documentElement;
  if (!isEn()) {
    html.lang = 'ar'; html.dir = 'rtl';
    med(''); medTree(document.body);
    new MutationObserver((list) => { for (const m of list) { if (m.type === 'characterData') medText(m.target); else m.addedNodes.forEach(medTree); } })
      .observe(document.body, { childList: true, subtree: true, characterData: true });
    return;
  }
  html.lang = 'en'; html.dir = 'ltr'; html.classList.add('lang-en');
  document.title = tr(document.title);
  translateTree(document.body);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') doText(m.target);
      else if (m.type === 'attributes') { if (m.target.nodeType === 1) doEl(m.target); }
      else m.addedNodes.forEach(translateTree);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
