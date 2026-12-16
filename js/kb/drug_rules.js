// قواعد التداخلات الدوائية وتعارض الأدوية مع حالة المريض
// مبنية على تصنيف كل دواء (tags) بقاعدة الأدوية. المصادر: BNF / Stockley / Lexicomp + إرشادات KDIGO و ESC.
// هي تنبيهات تذكير، والقرار للطبيب.

export const DRUG_SOURCES = 'BNF · Stockley’s Drug Interactions · KDIGO · ESC 2022 peri-operative';

// تداخل دواء-دواء: [وسم أ، وسم ب، الشدة، النص]
export const PAIRS = [
  ['anticoag', 'anticoag', 'high', 'Two anticoagulants together (duplicate therapy) — confirm this is an intended bridge'],
  ['anticoag', 'antiplatelet', 'med', 'Anticoagulant + antiplatelet: major bleeding risk — confirm indication and add PPI'],
  ['anticoag', 'nsaid', 'high', 'Anticoagulant + NSAID: high GI/surgical bleeding risk — avoid NSAID'],
  ['antiplatelet', 'nsaid', 'med', 'Antiplatelet + NSAID: bleeding risk and reduced aspirin effect — prefer paracetamol'],
  ['anticoag', 'bleed_risk', 'med', 'Anticoagulant + SSRI: increased bleeding risk'],
  ['anticoag', 'thrombolytic', 'high', 'Thrombolytic with anticoagulant — check protocol and timing'],
  ['vka', 'vka_potentiator', 'high', 'Warfarin + interacting drug (amiodarone/metronidazole/fluconazole/co-trimoxazole): INR rises — check INR in 3–5 days'],
  ['vka', 'cyp3a4_ind', 'med', 'Warfarin + enzyme inducer: INR falls — monitor INR'],
  ['doac', 'cyp3a4_ind', 'high', 'DOAC + strong inducer (rifampicin/carbamazepine/phenytoin): DOAC level falls — avoid'],
  ['doac', 'cyp3a4_inh_strong', 'high', 'DOAC + strong CYP3A4/P-gp inhibitor: bleeding risk — avoid or adjust'],
  ['p2y12', 'cyp2c19_inh', 'med', 'Clopidogrel + omeprazole/esomeprazole: reduced antiplatelet effect — use pantoprazole'],
  ['nsaid', 'nsaid', 'high', 'Two NSAIDs together — stop one'],
  ['ace', 'arb', 'high', 'ACE inhibitor + ARB: hyperkalaemia and AKI — avoid dual RAAS blockade'],
  ['ace', 'k_sparing', 'med', 'ACEi + K-sparing diuretic: hyperkalaemia — monitor K⁺'],
  ['arb', 'k_sparing', 'med', 'ARB + K-sparing diuretic: hyperkalaemia — monitor K⁺'],
  ['k_supp', 'k_sparing', 'high', 'Potassium supplement + K-sparing diuretic: dangerous hyperkalaemia'],
  ['k_supp', 'ace', 'med', 'Potassium supplement + ACEi: monitor K⁺'],
  ['k_supp', 'arb', 'med', 'Potassium supplement + ARB: monitor K⁺'],
  ['nsaid', 'ace', 'med', 'NSAID + ACEi: AKI risk ("triple whammy" if diuretic too)'],
  ['nsaid', 'arb', 'med', 'NSAID + ARB: AKI risk'],
  ['nephrotoxic', 'nephrotoxic', 'med', 'Two nephrotoxic drugs together — monitor creatinine daily'],
  ['vanco', 'piptazo', 'med', 'Vancomycin + piperacillin/tazobactam: higher AKI rate — monitor creatinine, consider alternative'],
  ['aminoglycoside', 'loop', 'med', 'Aminoglycoside + loop diuretic: oto- and nephrotoxicity'],
  ['aminoglycoside', 'vanco', 'med', 'Aminoglycoside + vancomycin: nephrotoxicity — levels and creatinine'],
  ['bb', 'nondhp_ccb', 'high', 'Beta-blocker + verapamil/diltiazem: bradycardia, heart block, hypotension'],
  ['digoxin', 'digoxin_raiser', 'high', 'Digoxin + amiodarone: digoxin level rises — halve digoxin dose and check level'],
  ['digoxin', 'nondhp_ccb', 'med', 'Digoxin + verapamil/diltiazem: bradycardia and raised digoxin level'],
  ['qt', 'qt', 'med', 'Two QT-prolonging drugs — ECG for QTc, keep K⁺ and Mg²⁺ normal'],
  ['statin_high_risk', 'cyp3a4_inh_strong', 'high', 'Simvastatin + strong CYP3A4 inhibitor (clarithromycin/azoles): rhabdomyolysis — hold statin'],
  ['statin', 'cyp3a4_inh_strong', 'med', 'Statin + strong CYP3A4 inhibitor: myopathy risk'],
  ['statin_high_risk', 'cyp3a4_inh_mod', 'med', 'Simvastatin + amiodarone/diltiazem/verapamil: limit simvastatin dose (≤20 mg)'],
  ['serotonergic', 'linezolid', 'high', 'Linezolid (MAOI) + serotonergic drug: serotonin syndrome'],
  ['ssri', 'serotonergic', 'med', 'SSRI + tramadol/pethidine/fentanyl/ondansetron: serotonin syndrome risk'],
  ['opioid', 'benzo', 'high', 'Opioid + benzodiazepine: respiratory depression — monitor sedation and SpO₂'],
  ['opioid', 'opioid', 'med', 'Two opioids together — check total opioid load'],
  ['seizure_threshold', 'carbapenem', 'med', 'Tramadol/cefepime + carbapenem: lowered seizure threshold'],
  ['carbapenem', 'valproate', 'high', 'Carbapenem + valproate: valproate level collapses — seizure risk, avoid'],
  ['fq', 'hypoglycemic', 'med', 'Fluoroquinolone + insulin/sulfonylurea: dysglycaemia — monitor glucose'],
  ['fq', 'theophylline', 'med', 'Ciprofloxacin + theophylline: theophylline toxicity'],
  ['fq', 'steroid', 'med', 'Fluoroquinolone + corticosteroid: tendon rupture risk'],
  ['pde5', 'nitrate', 'high', 'PDE5 inhibitor + nitrate: severe hypotension — contraindicated'],
  ['methotrexate', 'nsaid', 'high', 'Methotrexate + NSAID: methotrexate toxicity'],
  ['methotrexate', 'sulfa', 'high', 'Methotrexate + co-trimoxazole: marrow suppression'],
  ['allopurinol', 'azathioprine', 'high', 'Allopurinol + azathioprine: severe myelosuppression — reduce azathioprine to 25%'],
  ['cni', 'cyp3a4_inh_strong', 'high', 'Tacrolimus/ciclosporin + strong CYP3A4 inhibitor: toxic levels'],
  ['colchicine', 'cyp3a4_inh_strong', 'high', 'Colchicine + clarithromycin/azoles: colchicine toxicity'],
  ['eps', 'antipsychotic', 'med', 'Metoclopramide + antipsychotic: extrapyramidal effects'],
  ['hypok', 'digoxin', 'med', 'K⁺-wasting drug + digoxin: hypokalaemia raises digoxin toxicity'],
  ['sedative', 'opioid', 'med', 'Sedative + opioid: additive CNS/respiratory depression'],
];

const has = (m, t) => (m.drug?.tags || []).includes(t);
const anyHas = (meds, t) => meds.filter(m => has(m, t));
const names = (list) => [...new Set(list.map(m => m.drug_name))].join(' + ');

export function checkMeds(ctx) {
  const { meds, latest, egfr, comorb, allergies, phase, cond, series } = ctx;
  const out = [];
  const done = new Set();
  const push = (level, text, meta) => { if (done.has(text)) return; done.add(text); out.push({ level, text, meta, ref: 'drugs', drug: true }); };
  const L = (k) => latest[k]?.v;
  const has_c = (re) => comorb.some(c => re.test(c.toLowerCase()));

  // 1) دواء-دواء
  const seen = new Set();
  for (const [a, b, lev, txt] of PAIRS) {
    const A = anyHas(meds, a), B = anyHas(meds, b);
    if (!A.length || !B.length) continue;
    if (a === b) { if (A.length < 2) continue; }
    else if (A.length === 1 && B.length === 1 && A[0] === B[0]) continue;
    const key = a === b ? names(A) : names([...A, ...B]);
    if (seen.has(txt + key)) continue; seen.add(txt + key);
    push(lev, txt, key);
  }

  // 2) دواء-حالة المريض
  const renal = egfr != null ? egfr : null;
  const crRise = series.cr && series.cr.length > 1 && series.cr.at(-1).v - series.cr.at(-2).v >= 0.3;
  const ckd = has_c(/ckd|dialysis|renal/);
  for (const m of meds) {
    const n = m.drug_name;
    if (has(m, 'metformin') && renal != null && renal < 30) push('high', `${n}: eGFR ${renal} < 30 — contraindicated, stop`, 'KDIGO');
    else if (has(m, 'metformin') && (crRise || (renal != null && renal < 45))) push('med', `${n}: eGFR ${renal ?? '?'}${crRise ? ' with rising creatinine' : ''} — reduce dose / hold before contrast`, 'KDIGO');
    if (has(m, 'nsaid') && (ckd || crRise || (renal != null && renal < 60))) push('high', `${n} with ${crRise ? 'AKI' : 'CKD'}${renal != null ? ' (eGFR ' + renal + ')' : ''} — avoid NSAIDs`, 'KDIGO');
    if (has(m, 'nsaid') && has_c(/hf|heart failure/)) push('med', `${n} in heart failure — fluid retention, avoid`, '');
    if ((has(m, 'ace') || has(m, 'arb')) && (L('k') > 5.5 || crRise)) push('high', `${n}: ${L('k') > 5.5 ? 'K⁺ ' + L('k') : 'creatinine rising'} — hold ACEi/ARB`, 'KDIGO');
    if ((has(m, 'k_sparing') || has(m, 'k_supp')) && L('k') > 5.0) push('high', `${n} while K⁺ ${L('k')} — stop`, '');
    if (has(m, 'k_supp') && renal != null && renal < 30) push('med', `${n} with eGFR ${renal} — hyperkalaemia risk`, '');
    if (has(m, 'hyperk') && !has(m, 'k_supp') && !has(m, 'k_sparing') && !has(m, 'ace') && !has(m, 'arb') && L('k') > 5.5) push('med', `${n} can raise K⁺ (current ${L('k')})`, '');
    if (has(m, 'bb_nonsel') && has_c(/asthma/)) push('high', `${n}: non-selective beta-blocker in asthma — contraindicated`, '');
    if (has(m, 'bb') && has_c(/asthma/) && !has(m, 'bb_nonsel')) push('med', `${n} in asthma — use with caution (cardioselective only)`, '');
    if (has(m, 'nondhp_ccb') && has_c(/hf|heart failure/)) push('high', `${n} in heart failure (HFrEF) — negative inotrope, avoid`, '');
    if (has(m, 'hf_contra') && has_c(/hf|heart failure/)) push('high', `${n} contraindicated in heart failure`, '');
    if ((has(m, 'anticoag') || has(m, 'antiplatelet')) && L('plt') < 50) push('high', `${n} with platelets ${L('plt')} — bleeding risk, review`, '');
    if (has(m, 'heparin') && series.plt && series.plt.length > 1 && series.plt.at(-1).v <= series.plt.at(-2).v * 0.5) push('high', `${n}: platelets fell ≥ 50% — suspect HIT, calculate 4Ts, stop all heparin if intermediate/high`, 'ASH 2018');
    if (has(m, 'vka') && L('inr') > 3.5) push('high', `${n}: INR ${L('inr')} — hold dose, consider vitamin K per bleeding risk`, '');
    if (has(m, 'doac') && renal != null && renal < 30) push('high', `${n} with eGFR ${renal} — dose adjust or switch (dabigatran contraindicated < 30)`, '');
    if (has(m, 'lmwh') && renal != null && renal < 30) push('high', `${n} with eGFR ${renal} — reduce to renal dose (e.g. enoxaparin 1 mg/kg once daily) or use UFH`, '');
    if ((has(m, 'aminoglycoside') || has(m, 'vanco')) && ((renal != null && renal < 60) || crRise)) push('high', `${n} with ${crRise ? 'rising creatinine' : 'eGFR ' + renal} — check trough level and adjust interval`, '');
    if (has(m, 'renal_dose') && renal != null && renal < 30 && !has(m, 'lmwh') && !has(m, 'doac') && !has(m, 'aminoglycoside') && !has(m, 'vanco')) push('med', `${n}: needs renal dose adjustment (eGFR ${renal})`, '');
    if (has(m, 'digoxin') && L('k') < 3.5) push('high', `${n} with K⁺ ${L('k')} — toxicity risk, correct K⁺`, '');
    if (has(m, 'qt') && (L('k') < 3.5 || L('mg') < 1.7)) push('med', `${n} (QT-prolonging) with low ${L('k') < 3.5 ? 'K⁺' : 'Mg²⁺'} — correct and check QTc`, '');
    if (has(m, 'hypoglycemic') && L('glu') < 70) push('high', `${n}: glucose ${L('glu')} — hypoglycaemia, review dose`, '');
    if (has(m, 'sulfonylurea') && renal != null && renal < 30) push('med', `${n} with eGFR ${renal} — prolonged hypoglycaemia risk`, '');
    if (has(m, 'fq') && (['aaa_elective', 'raaa', 'tbad'].includes(cond?.key) || has_c(/aneurysm|dissection|marfan/))) push('high', `${n} in aortic aneurysm/dissection — FDA/EMA warning, avoid fluoroquinolones`, 'FDA 2018 · EMA 2018');
    else if (has(m, 'fq') && ctx.age >= 60) push('med', `${n} in patient ≥ 60: tendon rupture and aortic risk — prefer alternative`, 'EMA 2018');
    if (has(m, 'steroid') && has_c(/dm|diab/)) push('med', `${n} in diabetic — expect hyperglycaemia, intensify glucose monitoring`, '');
    if (has(m, 'statin') && L('ck') > 5000) push('high', `${n} with CK ${L('ck')} — hold statin`, '');
    if (has(m, 'tzd') && has_c(/hf|heart failure/)) push('high', `${n} in heart failure — contraindicated`, '');
    if (has(m, 'thrombolytic') && (L('plt') < 100 || L('inr') > 1.7)) push('high', `${n} with ${L('plt') < 100 ? 'PLT ' + L('plt') : 'INR ' + L('inr')} — bleeding contraindication`, '');
    if (has(m, 'hepatotoxic_dose') && (L('alt') > 3 * 56 || L('tsb') > 3)) push('med', `${n} with deranged LFT — max 2 g/day`, '');
    if (has(m, 'theophylline') && (has_c(/hf|liver/))) push('med', `${n}: reduced clearance in HF/liver disease — monitor level`, '');
  }

  // 3) الحساسية
  const al = (allergies || '').toLowerCase();
  if (al.trim()) for (const m of meds) {
    const g = m.drug_name.toLowerCase();
    if (al.includes(g.split(/[\s/(]/)[0])) push('high', `ALLERGY: ${m.drug_name} is listed in the patient's allergies`, '');
    else if (/penicil|بنسل/.test(al) && has(m, 'penicillin')) push('high', `ALLERGY: penicillin allergy + ${m.drug_name}`, '');
    else if (/penicil|بنسل/.test(al) && (has(m, 'cephalosporin') || has(m, 'carbapenem'))) push('med', `Penicillin allergy + ${m.drug_name}: low cross-reactivity — check reaction type (anaphylaxis?)`, '');
    else if (/sulf|سلف/.test(al) && has(m, 'sulfa')) push('high', `ALLERGY: sulfa allergy + ${m.drug_name}`, '');
    else if (/nsaid|aspirin|اسبرين/.test(al) && (has(m, 'nsaid') || has(m, 'nsaid_low'))) push('high', `ALLERGY: NSAID/aspirin allergy + ${m.drug_name}`, '');
    else if (/contrast|iodine|صبغ/.test(al) && has(m, 'contrast')) push('high', `ALLERGY: contrast allergy — premedication protocol`, '');
  }

  // 4) قبل العملية: أدوية لازم تتوقف
  if (phase?.phase === 'preop' && phase.daysTo != null && phase.daysTo >= 0 && phase.daysTo <= 7) {
    const when = phase.daysTo === 0 ? 'اليوم' : `بعد ${phase.daysTo} يوم`;
    for (const m of meds) {
      if (has(m, 'doac')) push('high', `Pre-op (${when}): hold ${m.drug_name} 24–72 h before surgery according to bleeding risk and renal function`, 'ESC 2022');
      else if (has(m, 'vka')) push('high', `Pre-op (${when}): stop ${m.drug_name} 5 days before; bridge if high thrombotic risk; INR on the day`, 'ESC 2022');
      else if (has(m, 'p2y12')) push('med', `Pre-op (${when}): ${m.drug_name} — discuss stopping 5–7 days before with the attending/cardiology`, 'ESC 2022');
      else if (has(m, 'sglt2')) push('med', `Pre-op (${when}): hold ${m.drug_name} 3 days before (euglycaemic DKA)`, 'ESC 2022');
      else if (has(m, 'metformin')) push('med', `Pre-op (${when}): hold ${m.drug_name} on the day of surgery / before contrast`, '');
      else if (has(m, 'lmwh') && phase.daysTo <= 1) push('med', `Pre-op: last therapeutic ${m.drug_name} dose ≥ 24 h before surgery (12 h if prophylactic) — also before neuraxial`, '');
      else if ((has(m, 'ace') || has(m, 'arb')) && phase.daysTo <= 1) push('med', `Pre-op: consider omitting ${m.drug_name} on the morning of surgery`, 'ESC 2022');
    }
  }
  const order = { high: 0, med: 1 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}
