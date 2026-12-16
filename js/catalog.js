// قواعد التحاليل والأدوية المشتركة + الأسماء التجارية الخاصة بكل مستخدم
import { db } from './supa.js';

export const cat = { labs: [], drugs: [], aliases: [], byCode: {}, byDrug: {} };

export const PANELS = {
  CBC: ['hb', 'hct', 'wbc', 'neut', 'lymph', 'plt', 'mcv'],
  RFT: ['urea', 'cr', 'na', 'k', 'cl'],
  LFT: ['alt', 'ast', 'alp', 'tsb', 'dbil', 'tp', 'alb'],
  Coag: ['pt', 'inr', 'aptt'],
  ABG: ['ph', 'pco2', 'po2', 'hco3', 'be', 'sao2', 'lactate'],
  RBS: ['glu'],
  Cardiac: ['trop', 'ck', 'ckmb'],
  Inflammatory: ['crp', 'pct', 'esr'],
  Electrolytes: ['na', 'k', 'ca', 'mg', 'phos'],
  GUE: ['gue_pus', 'gue_rbc', 'gue_sg', 'gue_prot', 'gue_glu'],
  'Viral screen': ['hbsag', 'hcv', 'hiv'],
  Pleural: ['pf_ph', 'pf_prot', 'pf_ldh', 'pf_glu', 'pf_wbc'],
};

export async function loadCatalogs() {
  const [labs, drugs, aliases] = await Promise.all([
    db.list('lab_tests', q => q.eq('active', true).order('sort')),
    db.list('drugs', q => q.eq('active', true).order('generic')),
    db.list('drug_aliases', q => q.order('brand')),
  ]);
  cat.labs = labs; cat.drugs = drugs; cat.aliases = aliases;
  cat.byCode = Object.fromEntries(labs.map(l => [l.code, l]));
  cat.byDrug = Object.fromEntries(drugs.map(d => [d.id, d]));
}

const norm = (s) => String(s || '').toLowerCase().replace(/[\s\-\.\/]+/g, '');

// بحث التحاليل: يطابق المختصر والاسم الكامل والرمز، والمختصر يطلع بالأول
export function searchLabs(q, limit = 12) {
  const n = norm(q); if (!n) return [];
  const scored = [];
  for (const l of cat.labs) {
    const a = norm(l.abbr), f = norm(l.name), c = norm(l.code);
    let s = 0;
    if (a === n || c === n) s = 100; else if (a.startsWith(n)) s = 80; else if (f.startsWith(n)) s = 60; else if (a.includes(n)) s = 50; else if (f.includes(n)) s = 40; else if (norm(l.category).includes(n)) s = 10;
    if (s) scored.push([s, l]);
  }
  return scored.sort((x, y) => y[0] - x[0] || x[1].sort - y[1].sort).slice(0, limit).map(x => x[1]);
}

// بحث الأدوية: الاسم العلمي + الأسماء التجارية اللي سجلها المستخدم
export function searchDrugs(q, limit = 12) {
  const n = norm(q); if (!n) return [];
  const out = new Map();
  for (const al of cat.aliases) {
    const b = norm(al.brand);
    if (b.startsWith(n) || b.includes(n)) { const d = cat.byDrug[al.drug_id]; if (d) out.set(d.id, { drug: d, brand: al.brand, score: b.startsWith(n) ? 95 : 70 }); }
  }
  for (const d of cat.drugs) {
    const g = norm(d.generic);
    let s = g.startsWith(n) ? 90 : g.includes(n) ? 60 : norm(d.class).includes(n) ? 20 : 0;
    if (s && (!out.has(d.id) || out.get(d.id).score < s)) out.set(d.id, { drug: d, brand: out.get(d.id)?.brand, score: s });
  }
  return [...out.values()].sort((a, b) => b.score - a.score || a.drug.generic.localeCompare(b.drug.generic)).slice(0, limit);
}

export const brandsOf = (drugId) => cat.aliases.filter(a => a.drug_id === drugId).map(a => a.brand);
export const labInfo = (code) => cat.byCode[code] || { code, abbr: code, name: code, unit: '' };

// حالة القيمة: normal | low | high | crit
export function flag(code, v) {
  const l = cat.byCode[code]; const n = Number(v);
  if (!l || v === '' || v == null || isNaN(n)) return '';
  if ((l.crit_low != null && n <= l.crit_low) || (l.crit_high != null && n >= l.crit_high)) return 'crit';
  if (l.ref_low != null && n < l.ref_low) return 'low';
  if (l.ref_high != null && n > l.ref_high) return 'high';
  return '';
}
export const fmtVal = (code, v) => { const f = flag(code, v); return f === 'low' ? `${v} ↓` : f === 'high' ? `${v} ↑` : f === 'crit' ? `${v} !!` : `${v}`; };

// eGFR بمعادلة CKD-EPI 2021 (بدون العرق)
export function egfr(cr, age, sex) {
  if (!cr || !age || !sex) return null;
  const f = sex === 'F', k = f ? 0.7 : 0.9, a = f ? -0.241 : -0.302;
  const v = 142 * Math.min(cr / k, 1) ** a * Math.max(cr / k, 1) ** -1.2 * 0.9938 ** age * (f ? 1.012 : 1);
  return Math.round(v);
}
