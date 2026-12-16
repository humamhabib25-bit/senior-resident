// حالة التطبيق المشتركة بين الشاشات
import { sb, db } from './supa.js';
import { analyse } from './engine.js';
import { cat, loadCatalogs } from './catalog.js';

export const state = { user: null, profile: null, attendings: [], patients: [], ops: [], invs: [], reminders: [], meds: [], wards: [], reports: [], loaded: false };

export const settings = () => ({ hb_threshold: 8, lab_gap_days: 2, los_days: 14, notify: true, notify_ops: true, notify_labs: true, ...(state.profile?.settings || {}) });

export async function loadAll() {
  if (!cat.labs.length) await loadCatalogs();
  const [att, pts, ops, invs, rem, meds, wards, reports] = await Promise.all([
    db.list('attendings', q => q.order('is_current', { ascending: false }).order('name')),
    db.list('patients', q => q.order('pinned', { ascending: false }).order('admission_date', { ascending: false, nullsFirst: false })),
    db.list('operations', q => q.order('op_date', { ascending: true, nullsFirst: false }).order('list_order')),
    db.list('investigations', q => q.order('inv_date', { ascending: false }).limit(5000)),
    db.list('reminders', q => q.eq('done', false).order('due_at')),
    db.list('patient_meds', q => q.order('start_date', { ascending: false })),
    db.list('wards', q => q.order('sort').order('name')),
    db.list('patient_reports', q => q.order('created_at', { ascending: false })),
  ]);
  for (const m of meds) m.drug = cat.byDrug[m.drug_id] || null;
  Object.assign(state, { attendings: att, patients: pts, ops, invs, reminders: rem, meds, wards, reports, loaded: true });
  return state;
}

export const attName = (id) => state.attendings.find(a => a.id === id)?.name || '—';
export const patient = (id) => state.patients.find(p => p.id === id);
export const patientInvs = (id) => state.invs.filter(i => i.patient_id === id);
export const patientOps = (id) => state.ops.filter(o => o.patient_id === id);
export const patientMeds = (id) => state.meds.filter(m => m.patient_id === id);
export const analysisOf = (p) => analyse(p, patientInvs(p.id), patientOps(p.id), settings(), patientMeds(p.id));

// كل التنبيهات لكل المرضى الراقدين + التذكيرات + العمليات القريبة
export function allAlerts() {
  const out = [];
  for (const p of state.patients.filter(p => p.status === 'admitted')) {
    const a = analysisOf(p);
    for (const al of [...a.drugAlerts, ...a.alerts]) out.push({ ...al, patient: p, id: `${p.id}:${al.text.slice(0, 60)}` });
    if (a.phase.phase === 'postop') for (const w of a.watch.slice(0, 2)) out.push({ level: 'watch', text: `${w.name} (${a.phase.label}): ${w.watch}`, patient: p, id: `${p.id}:w:${w.name}:${a.phase.pod}` });
  }
  const now = Date.now();
  for (const r of state.reminders) if (new Date(r.due_at).getTime() <= now) out.push({ level: 'high', text: `تذكير: ${r.title}${r.body ? ' — ' + r.body : ''}`, patient: patient(r.patient_id), reminder: r, id: `r:${r.id}` });
  return out;
}

export async function touchSeen() {
  if (state.user) sb.from('profiles').update({ last_seen_at: new Date().toISOString() }).eq('id', state.user.id).then(() => { });
}

// اسماء الردهات: المسجلة + أي ردهة مكتوبة عند مريض
export const wardNames = () => [...new Set([...state.wards.map(w => w.name), ...state.patients.map(p => p.ward).filter(Boolean)])];
export const where = (p) => [p.ward, p.room ? 'غرفة ' + p.room : p.bed ? 'سرير ' + p.bed : ''].filter(Boolean).join(' · ');
export const SOURCES_AR = { er: 'الطوارئ', clinic: 'العيادة الاستشارية', consult: 'استشارة من قسم آخر', referral: 'إحالة من طبيب', transfer: 'محوّل من مستشفى آخر', elective: 'دخول بارد (مجدول)', icu: 'من العناية المركزة', other: 'أخرى' };
export const OUTCOME_AR = { improved: 'خرج متحسناً', same: 'خرج بنفس وضعه', transferred: 'نُقل إلى مستشفى آخر', dama: 'خرج على مسؤوليته', died: 'متوفى' };
