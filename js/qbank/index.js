// فهرس بنك الأسئلة
import { THORACIC } from './thoracic.js';
import { VASCULAR } from './vascular.js';
import { GENERAL } from './general.js';
import { CASES, ORDERS } from './cases.js';
import { EXTRA1 } from './extra1.js';
import { EXTRA2 } from './extra2.js';
import { EXTRA3 } from './extra3.js';
import { EXTRA4 } from './extra4.js';
import { EXTRA5 } from './extra5.js';
import { EXTRA6 } from './extra6.js';
import { EXTRA7 } from './extra7.js';
import { EXTRA8 } from './extra8.js';

export const TOPICS = {
  anatomy: { ar: 'التشريح', en: 'Anatomy', g: 'th' }, physiology: { ar: 'الفسلجة', en: 'Physiology', g: 'th' },
  congenital_heart: { ar: 'أمراض القلب الولادية', en: 'Congenital heart disease', g: 'th' }, congenital_lung: { ar: 'أمراض الرئة الولادية', en: 'Congenital lung disease', g: 'th' },
  pneumothorax: { ar: 'استرواح الصدر', en: 'Pneumothorax', g: 'th' }, haemothorax: { ar: 'تدمّي الصدر', en: 'Haemothorax', g: 'th' },
  chylothorax: { ar: 'انصباب كيلوسي', en: 'Chylothorax', g: 'th' }, pleural_effusion: { ar: 'الانصباب الجنبي', en: 'Pleural effusion', g: 'th' },
  empyema: { ar: 'تقيّح الجنب', en: 'Empyema', g: 'th' }, resp_failure: { ar: 'الفشل التنفسي', en: 'Respiratory failure', g: 'th' },
  lung_cancer: { ar: 'سرطان الرئة', en: 'Lung cancer', g: 'th' }, tos: { ar: 'متلازمة مخرج الصدر', en: 'Thoracic outlet syndrome', g: 'th' },
  chest_tube: { ar: 'أنبوب الصدر', en: 'Chest tube', g: 'th' }, bronchoscopy: { ar: 'تنظير القصبات', en: 'Bronchoscopy', g: 'th' },
  diaphragm: { ar: 'الحجاب والفتق الحجابي', en: 'Diaphragmatic & hiatal hernia', g: 'th' }, chest_trauma: { ar: 'رضوض الصدر', en: 'Chest trauma', g: 'th' },
  hydatid: { ar: 'الكيس العداري', en: 'Hydatid cyst', g: 'th' }, bronchiectasis: { ar: 'توسع القصبات', en: 'Bronchiectasis', g: 'th' },
  lung_abscess: { ar: 'خراج الرئة', en: 'Lung abscess', g: 'th' }, oesophagus: { ar: 'المريء', en: 'Oesophagus', g: 'th' },
  mediastinum: { ar: 'المنصف', en: 'Mediastinum', g: 'th' }, cardiac: { ar: 'جراحة القلب', en: 'Cardiac surgery', g: 'th' },
  airway: { ar: 'القصبة الهوائية', en: 'Trachea & airway', g: 'th' }, aspergilloma: { ar: 'الفطريات', en: 'Aspergilloma', g: 'th' }, tb_surgery: { ar: 'جراحة التدرن', en: 'Surgery for TB', g: 'th' },
  aaa: { ar: 'أم الدم الأبهرية البطنية', en: 'Abdominal aortic aneurysm', g: 'va' }, dissection: { ar: 'تسلّخ الأبهر', en: 'Aortic dissection', g: 'va' },
  acute_limb: { ar: 'نقص التروية الحاد للطرف', en: 'Acute limb ischaemia', g: 'va' }, pad: { ar: 'أمراض الشرايين الطرفية', en: 'Peripheral arterial disease', g: 'va' },
  carotid: { ar: 'الشريان السباتي', en: 'Carotid disease', g: 'va' }, venous: { ar: 'الأوردة والجلطات', en: 'Venous disease & VTE', g: 'va' },
  av_access: { ar: 'الناسور الشرياني الوريدي', en: 'AV access', g: 'va' }, vasc_trauma: { ar: 'إصابات الأوعية', en: 'Vascular trauma', g: 'va' },
  mesenteric: { ar: 'نقص تروية المساريقا', en: 'Mesenteric ischaemia', g: 'va' }, diabetic_foot: { ar: 'القدم السكرية', en: 'Diabetic foot', g: 'va' },
  renovascular: { ar: 'الشرايين الكلوية', en: 'Renovascular disease', g: 'va' }, upper_limb: { ar: 'الطرف العلوي والالتهابات الوعائية', en: 'Upper limb & vasculitis', g: 'va' },
  vasc_principles: { ar: 'مبادئ جراحة الأوعية', en: 'Vascular principles', g: 'va' }, lymphatic: { ar: 'اللمف', en: 'Lymphoedema', g: 'va' }, amputation: { ar: 'البتر', en: 'Amputation', g: 'va' },
  ulcers: { ar: 'تقرحات الساق', en: 'Leg ulcers', g: 'va' },
  shock: { ar: 'الصدمة', en: 'Shock', g: 'ge' }, gcs: { ar: 'مقياس غلاسكو', en: 'GCS', g: 'ge' }, atls: { ar: 'الإصابات (ATLS)', en: 'Trauma (ATLS)', g: 'ge' },
  basic_science: { ar: 'العلوم الأساسية (برايمري)', en: 'Basic science (primary)', g: 'ge' },
  critical_care: { ar: 'العناية ورعاية ما بعد العملية', en: 'Critical & postoperative care', g: 'ge' }, principles: { ar: 'مبادئ جراحية', en: 'Surgical principles', g: 'ge' },
};
export const GROUPS = { th: { ar: 'جراحة الصدر والقلب', en: 'Thoracic & cardiac' }, va: { ar: 'الأوعية الدموية', en: 'Vascular' }, ge: { ar: 'الإصابات والعناية', en: 'Trauma & critical care' } };
export const MCQS = [...THORACIC, ...VASCULAR, ...GENERAL, ...EXTRA1, ...EXTRA2, ...EXTRA3, ...EXTRA4, ...EXTRA5, ...EXTRA6, ...EXTRA7, ...EXTRA8];
export { CASES, ORDERS };
export const BANK_VERSION = '2026.12';
