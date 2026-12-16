// محرك الاقتراحات: ياخذ المريض وتحاليله وعملياته ويطلع الخطوة الجاية والتنبيهات
import { CONDITIONS, LAB_RULES, SOURCES, ANTICOAG_WORDS } from './kb/cts_vascular.js';
import { checkMeds, DRUG_SOURCES } from './kb/drug_rules.js';
import { egfr as calcEgfr } from './catalog.js';

const DAY = 86400000;
export const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
export const parseDate = (s) => { if (!s) return null; const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
export const daysBetween = (a, b) => Math.round((b - a) / DAY);

export function conditionFor(p) {
  if (p.dx_key) { const c = CONDITIONS.find(c => c.key === p.dx_key); if (c) return c; }
  const t = `${p.diagnosis || ''} ${(p.tags || []).join(' ')}`.toLowerCase();
  if (!t.trim()) return null;
  let best = null, score = 0;
  for (const c of CONDITIONS) {
    for (const k of c.keywords) if (t.includes(k.toLowerCase()) && k.length > score) { best = c; score = k.length; }
  }
  return best;
}

export const sourceTitle = (id) => id === 'drugs' ? DRUG_SOURCES : (SOURCES.find(s => s.id === id)?.title || id);

// أيام الرقود: يوم الدخول = اليوم 1
export function losDay(p, at = today()) {
  const a = parseDate(p.admission_date); if (!a) return null;
  const end = p.discharge_date ? parseDate(p.discharge_date) : at;
  return Math.max(1, daysBetween(a, end) + (p.discharge_date ? 0 : 1));
}
export function dayNo(p, dateStr) { const a = parseDate(p.admission_date); return a && dateStr ? daysBetween(a, parseDate(dateStr)) + 1 : null; }

// المرحلة الحالية للمريض
export function phaseOf(p, ops) {
  const t = today();
  if (p.status === 'discharged') return { phase: 'discharge', label: 'بعد الخروج' };
  const done = ops.filter(o => o.status === 'done' && o.op_date).sort((a, b) => b.op_date.localeCompare(a.op_date))[0];
  const upcoming = ops.filter(o => ['planned', 'ready', 'waiting'].includes(o.status)).sort((a, b) => (a.op_date || '9').localeCompare(b.op_date || '9'))[0];
  if (done) {
    const pod = daysBetween(parseDate(done.op_date), t);
    if (!upcoming || pod <= 30) return { phase: 'postop', pod, op: done, label: `اليوم ${pod} بعد العملية (POD ${pod})` };
  }
  if (upcoming) {
    const d = upcoming.op_date ? daysBetween(t, parseDate(upcoming.op_date)) : null;
    return { phase: 'preop', op: upcoming, daysTo: d, label: d == null ? 'بانتظار العملية' : d === 0 ? 'العملية اليوم' : d === 1 ? 'العملية باچر' : d > 0 ? `العملية بعد ${d} يوم` : 'موعد العملية فات' };
  }
  return { phase: 'admission', label: 'دخول / تقييم' };
}

const cmp = (x, op, v) => (op === '<' ? x < v : x > v);

// آخر قيمة لكل حقل مع القيمة السابقة لمتابعة الاتجاه
export function labSeries(invs) {
  const labs = invs.filter(i => i.kind === 'lab' && i.values && Object.keys(i.values).length)
    .sort((a, b) => (a.inv_date + a.created_at).localeCompare(b.inv_date + b.created_at));
  const s = {};
  for (const l of labs) for (const [k, v] of Object.entries(l.values)) {
    const n = Number(v); if (v === '' || v == null || isNaN(n)) continue;
    (s[k] ||= []).push({ v: n, d: l.inv_date });
  }
  return s;
}

export function analyse(p, invs = [], ops = [], settings = {}, pmeds = []) {
  const cond = conditionFor(p);
  const ph = phaseOf(p, ops);
  const alerts = [];
  const steps = [];
  const watch = [];
  const missing = [];
  const series = labSeries(invs);
  const latest = Object.fromEntries(Object.entries(series).map(([k, a]) => [k, a[a.length - 1]]));
  const t = today();
  const comorb = (p.comorbidities || []).map(x => x.toLowerCase());
  const activeMeds = pmeds.filter(m => m.active);
  const tags = new Set(activeMeds.flatMap(m => m.drug?.tags || []));
  const meds = `${p.meds || ''} ${activeMeds.map(m => m.drug_name).join(' ')}`.toLowerCase();
  const onAnticoag = tags.has('anticoag') || ANTICOAG_WORDS.some(w => meds.includes(w));
  const hbLimit = Number(settings.hb_threshold || 8);

  // 1) قواعد التحاليل (أقوى قاعدة لكل حقل فقط)
  const hit = new Set();
  for (const r of LAB_RULES) {
    if (hit.has(r.f)) continue;
    const L = latest[r.f]; if (!L) continue;
    let v = r.v; if (r.f === 'hb' && r.level === 'med') v = hbLimit;
    if (cmp(L.v, r.op, v)) { alerts.push({ level: r.level, text: r.text, meta: `القيمة ${L.v} — ${L.d}`, ref: r.ref }); hit.add(r.f); }
  }
  // اتجاهات
  const tr = (k) => { const a = series[k]; return a && a.length > 1 ? [a[a.length - 2], a[a.length - 1]] : null; };
  const cr = tr('cr');
  if (cr && cr[1].v - cr[0].v >= 0.3) alerts.push({ level: 'high', text: `ارتفاع الكرياتينين ${cr[0].v} ← ${cr[1].v}: معيار AKI (KDIGO ≥ 0.3 mg/dl) — راجع السوائل والأدوية والصبغة`, ref: 'kdigo' });
  const plt = tr('plt');
  const onHeparin = tags.has('heparin') || /heparin|enoxaparin|clexane|ufh|lmwh/.test(meds);
  if (plt && onHeparin && !tags.has('heparin') && plt[1].v <= plt[0].v * 0.5) alerts.push({ level: 'high', text: `هبوط الصفيحات ≥ 50% (${plt[0].v} ← ${plt[1].v}) والمريض على هيبارين — احسب 4Ts واشك بـ HIT، أوقف الهيبارين إذا الاحتمال متوسط/عالي`, ref: 'accp_hit' });
  const hb = tr('hb');
  if (hb && hb[0].v - hb[1].v >= 2) alerts.push({ level: 'high', text: `هبوط الهيموغلوبين ${hb[0].v} ← ${hb[1].v} — ابحث عن نزف (جرح، درين، هيماتوما، خلف البريتون)`, ref: 'sabiston' });
  const crp = tr('crp');
  if (crp && ph.phase === 'postop' && ph.pod >= 3 && crp[1].v > crp[0].v && crp[1].v > 100) alerts.push({ level: 'med', text: `CRP يصعد بعد اليوم الثالث (${crp[1].v}) — ابحث عن التهاب الجرح أو الصدر أو تسريب`, ref: 'sabiston' });

  // 2) الأمراض المرافقة والأدوية
  const hasDM = comorb.some(c => c.includes('dm') || c.includes('diab'));
  const hasCKD = comorb.some(c => c.includes('ckd') || c.includes('dialysis'));
  const needsContrast = invs.length === 0 || cond?.workup?.some(w => /CT angio|Angiography|CT pulmonary/.test(w));
  if (ph.phase === 'preop' || ph.phase === 'admission') {
    if (onAnticoag && !activeMeds.length) steps.push({ text: 'المريض على مضاد تخثر/صفيحات — ثبّت خطة الإيقاف والتجسير ويا الاختصاصي (ESC 2022)', ref: 'esc_periop' });
    if (hasCKD && needsContrast) steps.push({ text: 'CKD: ترطيب قبل الصبغة، أقل كمية صبغة، كرياتينين بعد 48 ساعة', ref: 'kdigo' });
    if (p.age >= 65 || comorb.some(c => /ihd|hf|stroke/.test(c))) steps.push({ text: 'خطورة قلبية: RCRI والقدرة الوظيفية، ECG ± Echo قبل العملية', ref: 'esc_periop' });
  }
  if (comorb.some(c => c === 'af') && !onAnticoag) alerts.push({ level: 'med', text: 'AF بدون مضاد تخثر مسجّل — تأكد من CHA₂DS₂-VASc وخطة منع التخثر', ref: 'esc_periop' });

  // 3) خطوات المرض حسب المرحلة
  if (cond) {
    for (const s of cond.phases[ph.phase] || []) steps.push({ text: s, ref: cond.refs[0] });
    if (ph.phase === 'postop') {
      for (const c of cond.complications) if (ph.pod >= c.from && ph.pod <= c.to) watch.push({ ...c, ref: cond.refs[0] });
    } else if (ph.phase !== 'discharge') {
      for (const c of cond.complications.filter(c => c.from === 0).slice(0, 3)) watch.push({ ...c, ref: cond.refs[0], early: true });
    }
    // الفحوصات الناقصة
    const have = new Set(invs.map(i => (i.subtype || '').toLowerCase()));
    // القيم المسجلة تكفي كدليل إن التحليل انسوى حتى لو اسمه غير
    const PANEL = { hb: 'cbc', hct: 'cbc', wbc: 'cbc', plt: 'cbc', cr: 'rft', urea: 'rft', na: 'electrolytes', k: 'electrolytes', pt: 'coagulation', inr: 'coagulation', aptt: 'coagulation', ck: 'ck', lactate: 'lactate', glu: 'blood glucose', fbs: 'blood glucose', hba1c: 'hba1c', crp: 'crp', esr: 'esr', trop: 'troponin', tropi: 'troponin', alb: 'albumin', ldh: 'ldh', ph: 'abg', pco2: 'abg', po2: 'abg', alt: 'lft', ast: 'lft', ddimer: 'd-dimer', chol: 'lipid profile', ldl: 'lipid profile', pf_ph: 'pleural fluid analysis', pf_prot: 'pleural fluid analysis', pf_ldh: 'pleural fluid analysis', bgroup: 'group & screen' };
    for (const k of Object.keys(series)) if (PANEL[k]) have.add(PANEL[k]);
    for (const w of cond.workup) if (!have.has(w.toLowerCase())) missing.push(w);
  }

  // 4) تنبيهات عامة
  if (p.status === 'admitted') {
    const lastLab = invs.filter(i => i.kind === 'lab').map(i => parseDate(i.inv_date)).sort((a, b) => b - a)[0];
    const labDays = Number(settings.lab_gap_days || 2);
    if (!lastLab) alerts.push({ level: 'med', text: 'ما مسجّل أي تحليل لهذا المريض بعد', ref: null });
    else if (daysBetween(lastLab, t) > labDays) alerts.push({ level: 'med', text: `آخر تحاليل قبل ${daysBetween(lastLab, t)} أيام — تحتاج تحديث؟`, ref: null });
    const adm = parseDate(p.admission_date);
    if (adm) {
      const los = daysBetween(adm, t);
      if (los >= Number(settings.los_days || 14)) alerts.push({ level: 'med', text: `مدة الرقود ${los} يوم — راجع خطة الخروج أو سبب التأخير`, ref: null });
      if (los >= 3 && !onAnticoag && cond?.key !== 'dvt') steps.push({ text: 'تأكد من الوقاية من الجلطات (VTE prophylaxis) — ما مسجلة بالأدوية', ref: 'esvs_vte' });
    }
  }
  if (ph.phase === 'preop' && ph.op) {
    const ck = ph.op.checklist || {};
    const pending = Object.entries(ck).filter(([, v]) => !v).length;
    if (ph.daysTo != null && ph.daysTo <= 1 && ph.daysTo >= 0 && pending > 0) alerts.push({ level: 'high', text: `${ph.label} وباقي ${pending} بند بتحضير العملية ما مكتمل`, ref: null });
  }

  // 5) الأدوية: تداخلات وتعارض مع حالة المريض
  const gfr = latest.cr ? calcEgfr(latest.cr.v, p.age, p.sex) : null;
  const drugAlerts = checkMeds({ meds: activeMeds, latest, series, egfr: gfr, comorb, allergies: p.allergies, phase: ph, cond, age: p.age });

  const order = { high: 0, med: 1 };
  alerts.sort((a, b) => order[a.level] - order[b.level]);
  return { cond, phase: ph, alerts, drugAlerts, steps, watch, missing, latest, series, egfr: gfr, los: losDay(p) };
}
