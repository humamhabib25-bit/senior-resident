// بنك الأسئلة: تدريب، امتحان تجريبي، حالات تفاعلية، ترتيب خطوات، مراجعة الأخطاء
import { sb } from '../supa.js';
import { esc, toast } from '../ui.js';
import { ic } from '../icons.js';
import { isEn, t } from '../i18n.js';
import { TOPICS, GROUPS, MCQS, CASES, ORDERS } from '../qbank/index.js';
import { countUp, stagger } from '../motion.js';

export const title = 'بنك الأسئلة';

const S = { attempts: [], marks: new Set(), loaded: false };
const tn = (k) => (isEn() ? TOPICS[k]?.en : TOPICS[k]?.ar) || k;
const gn = (k) => (isEn() ? GROUPS[k]?.en : GROUPS[k]?.ar) || k;
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const byId = Object.fromEntries(MCQS.map(q => [q.id, q]));

async function load() {
  if (S.loaded) return;
  const [a, m] = await Promise.all([
    sb.from('q_attempts').select('qid,correct,created_at,mode').order('created_at', { ascending: true }).limit(5000),
    sb.from('q_marks').select('qid,bookmarked'),
  ]);
  S.attempts = a.data || []; S.marks = new Set((m.data || []).filter(x => x.bookmarked).map(x => x.qid)); S.loaded = true;
}
function lastByQ() { const m = {}; for (const x of S.attempts) m[x.qid] = x; return m; }
function stats() {
  const last = lastByQ();
  const mcq = MCQS.map(q => last[q.id]).filter(Boolean);
  const answered = mcq.length, right = mcq.filter(x => x.correct).length;
  const per = {};
  for (const k of Object.keys(TOPICS)) per[k] = { total: 0, done: 0, right: 0 };
  for (const q of MCQS) { const p = per[q.t]; p.total++; if (last[q.id]) { p.done++; if (last[q.id].correct) p.right++; } }
  const days = new Set(S.attempts.map(x => x.created_at.slice(0, 10)));
  let streak = 0; const d = new Date();
  for (;;) { const k = d.toISOString().slice(0, 10); if (days.has(k)) { streak++; d.setDate(d.getDate() - 1); } else if (streak === 0 && k === new Date().toISOString().slice(0, 10)) { d.setDate(d.getDate() - 1); } else break; }
  const wrong = MCQS.filter(q => last[q.id] && !last[q.id].correct);
  return { answered, right, acc: answered ? right / answered : 0, per, streak, wrong, last };
}
async function save(rows) {
  if (!rows.length) return;
  const { error } = await sb.from('q_attempts').insert(rows);
  if (error) toast(error.message, 'err'); else S.attempts.push(...rows.map(r => ({ ...r, created_at: new Date().toISOString() })));
}
async function toggleMark(qid) {
  if (S.marks.has(qid)) { S.marks.delete(qid); await sb.from('q_marks').delete().eq('qid', qid); }
  else { S.marks.add(qid); await sb.from('q_marks').upsert({ qid, bookmarked: true }); }
}

const ring = (v, size = 120, sw = 11) => {
  const r = (size - sw) / 2, c = 2 * Math.PI * r;
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-bg" stroke-width="${sw}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-fg" stroke-width="${sw}" stroke-dasharray="${c}" style="--off:${c * (1 - v)};--c:${c}"/></svg>`;
};

// ---------------- الصفحة الرئيسية ----------------
export async function render(el) {
  el.innerHTML = '<div class="qb-load"><span></span><span></span><span></span></div>';
  await load();
  home(el);
}
function home(el) {
  const st = stats();
  const groups = Object.keys(GROUPS).map(g => [g, Object.keys(TOPICS).filter(k => TOPICS[k].g === g && st.per[k].total)]);
  el.innerHTML = `
  <section class="qb-hero">
    <div class="qb-ring">${ring(st.acc)}<div><b data-count="${Math.round(st.acc * 100)}">${Math.round(st.acc * 100)}</b><small>%</small></div></div>
    <div class="qb-hs">
      <h3>${st.answered ? 'مستواك الحالي' : 'ابدأ أول تدريب'}</h3>
      <p>${st.answered ? `جاوبت ${st.answered} من ${MCQS.length} سؤال، ${st.right} صح.` : `${MCQS.length} سؤال، ${CASES.length} حالات تفاعلية و${ORDERS.length} تمارين ترتيب، مكتوبة حسب مواضيع بورد جراحة الصدر والأوعية.`}</p>
      <div class="qb-chips"><span>${ic('spark', 14)}${st.streak} يوم متتالي</span><span>${ic('alert', 14)}${st.wrong.length} للمراجعة</span><span>${ic('pin', 14)}${S.marks.size} محفوظة</span></div>
    </div>
  </section>
  <div class="qb-modes">
    ${mode('smart', 'spark', 'تدريب ذكي', 'يركّز على اللي ما جاوبته واللي غلطت بيه')}
    ${mode('exam', 'clock', 'امتحان تجريبي', 'وقت محدد ونتيجة مفصّلة بالآخر')}
    ${mode('cases', 'users', 'حالات تفاعلية', 'قرار بعد قرار مثل الطوارئ')}
    ${mode('order', 'swap', 'رتّب الخطوات', 'إجراءات وبروتوكولات بالتسلسل')}
    ${mode('wrong', 'alert', 'أخطائي', st.wrong.length ? `${st.wrong.length} سؤال تحتاج تعيده` : 'ماكو أخطاء لحد الآن', !st.wrong.length)}
    ${mode('marks', 'pin', 'المحفوظة', S.marks.size ? `${S.marks.size} سؤال` : 'احفظ أي سؤال حتى ترجعله', !S.marks.size)}
  </div>
  ${groups.map(([g, ks]) => `<section class="rail qb-topics"><div class="rail-h"><h3>${gn(g)}<span class="rc">${ks.reduce((n, k) => n + st.per[k].total, 0)}</span></h3></div>
    <div class="qb-tgrid">${ks.map(k => { const p = st.per[k]; const acc = p.done ? p.right / p.done : 0;
      return `<button class="qb-topic" data-topic="${k}"><span class="tp-n">${esc(tn(k))}</span><span class="tp-m">${p.done}/${p.total}${p.done ? ` · ${Math.round(acc * 100)}%` : ''}</span><i style="--p:${(p.done / p.total).toFixed(3)}" class="${p.done && acc < 0.6 ? 'weak' : ''}"></i></button>`; }).join('')}</div></section>`).join('')}
  <p class="muted small qb-note">الأسئلة مكتوبة خصيصاً لهذا النظام بالاعتماد على الإرشادات والمراجع المذكورة بكل سؤال. إذا لاحظت خطأ علمي بلّغ الإدارة.</p>`;
  countUp(el); stagger(el);
  el.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => {
    const m = b.dataset.mode;
    if (m === 'smart') practice(el, smartSet(20), 'تدريب ذكي');
    if (m === 'exam') examSetup(el);
    if (m === 'cases') casesList(el);
    if (m === 'order') orderRun(el, 0);
    if (m === 'wrong') practice(el, shuffle(stats().wrong), 'أخطائي');
    if (m === 'marks') practice(el, shuffle(MCQS.filter(q => S.marks.has(q.id))), 'المحفوظة');
  });
  el.querySelectorAll('[data-topic]').forEach(b => b.onclick = () => practice(el, shuffle(MCQS.filter(q => q.t === b.dataset.topic)), tn(b.dataset.topic)));
}
const mode = (k, i, t, s, dis = false) => `<button class="qb-mode m-${k}" data-mode="${k}" ${dis ? 'disabled' : ''}><span class="qm-ic">${ic(i, 22)}</span><b>${t}</b><small>${s}</small></button>`;
function smartSet(n) {
  const last = lastByQ();
  const score = (q) => (!last[q.id] ? 2 : last[q.id].correct ? 0 : 3) + Math.random();
  return [...MCQS].sort((a, b) => score(b) - score(a)).slice(0, n);
}

// ---------------- التدريب (جواب فوري) ----------------
function practice(el, list, label) {
  if (!list.length) return toast('ماكو أسئلة هنا بعد');
  let i = 0, right = 0; const rows = [];
  const back = () => { save(rows.splice(0)); home(el); };
  const draw = () => {
    if (i >= list.length) { save(rows.splice(0)); return summary(el, right, list.length, label, () => practice(el, shuffle(list), label)); }
    const q = list[i]; const order = shuffle(q.o.map((_, k) => k));
    el.innerHTML = `
    <div class="qb-top"><button class="btn ghost sm" id="q-back">${ic('close', 16)}إنهاء</button><span class="qb-lbl">${esc(label)}</span><span class="qb-cnt">${i + 1}/${list.length}</span></div>
    <div class="qb-bar"><i style="width:${(i / list.length) * 100}%"></i></div>
    <article class="qcard" dir="ltr">
      <div class="q-meta"><span class="q-topic">${esc(TOPICS[q.t]?.en || q.t)}</span><span class="q-diff d${q.d}">${['', 'Easy', 'Moderate', 'Hard'][q.d]}</span>
        <button class="icon-btn q-mark ${S.marks.has(q.id) ? 'on' : ''}" id="q-mark" aria-label="حفظ">${ic('pin', 18)}</button></div>
      <h3 class="q-stem">${esc(q.q)}</h3>
      <div class="q-opts">${order.map((k, n) => `<button class="q-opt" data-k="${k}"><span class="q-l">${'ABCDE'[n]}</span><span>${esc(q.o[k])}</span></button>`).join('')}</div>
      <div class="q-exp" hidden></div>
    </article>
    <div class="qb-next" hidden><button class="btn primary" id="q-next">${i + 1 < list.length ? 'السؤال التالي' : 'النتيجة'}${ic('left', 16)}</button></div>`;
    el.querySelector('#q-back').onclick = back;
    el.querySelector('#q-mark').onclick = async (e) => { await toggleMark(q.id); e.currentTarget.classList.toggle('on', S.marks.has(q.id)); };
    el.querySelectorAll('.q-opt').forEach(b => b.onclick = () => {
      const k = +b.dataset.k, ok = k === q.a;
      el.querySelectorAll('.q-opt').forEach(x => { x.disabled = true; if (+x.dataset.k === q.a) x.classList.add('right'); });
      if (!ok) b.classList.add('wrong'); else right++;
      el.querySelector('.qcard').classList.add(ok ? 'is-right' : 'is-wrong');
      rows.push({ qid: q.id, chosen: k, correct: ok, mode: 'practice' });
      const ex = el.querySelector('.q-exp'); ex.hidden = false;
      ex.innerHTML = `<b>${ok ? 'Correct' : 'Incorrect'}</b><p>${esc(q.x)}</p>${q.r ? `<small>${ic('book', 13)}${esc(q.r)}</small>` : ''}`;
      el.querySelector('.qb-next').hidden = false;
      el.querySelector('.qb-next').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      if (rows.length >= 5) save(rows.splice(0));
    });
    el.querySelector('#q-next').onclick = () => { i++; draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  };
  draw();
}
function summary(el, right, total, label, again) {
  const v = total ? right / total : 0;
  el.innerHTML = `<section class="qb-sum">
    <div class="qb-ring big">${ring(v, 168, 14)}<div><b data-count="${Math.round(v * 100)}">${Math.round(v * 100)}</b><small>%</small></div></div>
    <h3>${v >= 0.8 ? 'ممتاز' : v >= 0.6 ? 'جيد، تكدر أحسن' : 'يحتاج مراجعة'}</h3>
    <p class="muted">${esc(label)}: ${right} صح من ${total}</p>
    <div class="toolbar" style="justify-content:center"><button class="btn primary" id="s-again">${ic('swap', 16)}مرة ثانية</button><button class="btn" id="s-home">بنك الأسئلة</button></div></section>`;
  countUp(el);
  if (v >= 0.8) confetti(el.querySelector('.qb-sum'));
  el.querySelector('#s-again').onclick = again;
  el.querySelector('#s-home').onclick = () => home(el);
}
function confetti(host) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cols = ['#1f7d71', '#58c3ab', '#f0b429', '#e5484d', '#4a90d9'];
  for (let i = 0; i < 40; i++) {
    const s = document.createElement('i'); s.className = 'cf';
    s.style.cssText = `--x:${(Math.random() * 2 - 1) * 260}px;--y:${-120 - Math.random() * 220}px;--r:${Math.random() * 720}deg;background:${cols[i % cols.length]};animation-delay:${Math.random() * 0.15}s`;
    host.append(s); setTimeout(() => s.remove(), 1600);
  }
}

// ---------------- الامتحان التجريبي ----------------
function examSetup(el) {
  el.innerHTML = `<div class="qb-top"><button class="btn ghost sm" id="q-back">${ic('right', 16)}رجوع</button><span class="qb-lbl">امتحان تجريبي</span></div>
  <section class="card qb-setup"><h3>جهّز امتحانك</h3>
    <div class="seg" id="n">${[20, 40, 60, MCQS.length].map((n, k) => `<button data-v="${n}" class="${k === 0 ? 'on' : ''}">${n === MCQS.length ? 'الكل' : n} سؤال</button>`).join('')}</div>
    <div class="seg" id="g"><button data-v="" class="on">كل المواضيع</button>${Object.keys(GROUPS).map(g => `<button data-v="${g}">${gn(g)}</button>`).join('')}</div>
    <p class="muted small">دقيقة وربع لكل سؤال، والنتيجة والشرح تطلع بالآخر مثل الامتحان الحقيقي.</p>
    <button class="btn primary block" id="go">${ic('clock', 16)}ابدأ الامتحان</button></section>`;
  el.querySelector('#q-back').onclick = () => home(el);
  el.querySelectorAll('.seg').forEach(sg => sg.querySelectorAll('button').forEach(b => b.onclick = () => { sg.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); }));
  el.querySelector('#go').onclick = () => {
    const n = +el.querySelector('#n .on').dataset.v, g = el.querySelector('#g .on').dataset.v;
    const pool = shuffle(MCQS.filter(q => !g || TOPICS[q.t].g === g)).slice(0, n);
    exam(el, pool.map(q => ({ q, order: shuffle(q.o.map((_, k) => k)), pick: null, flag: false })));
  };
}
function exam(el, items) {
  let i = 0, end = Date.now() + items.length * 75000, timer;
  const fin = () => { clearInterval(timer); examResult(el, items); };
  const tick = () => {
    const left = Math.max(0, end - Date.now()), m = Math.floor(left / 60000), s = Math.floor(left / 1000) % 60;
    const t = el.querySelector('#ex-t'); if (t) { t.textContent = `${m}:${String(s).padStart(2, '0')}`; t.classList.toggle('low', left < 120000); }
    if (!left) fin();
  };
  const draw = () => {
    const it = items[i], q = it.q;
    el.innerHTML = `
    <div class="qb-top"><button class="btn ghost sm" id="ex-end">${ic('check', 16)}سلّم</button><span class="qb-timer" id="ex-t"></span><span class="qb-cnt">${i + 1}/${items.length}</span></div>
    <div class="qb-dots">${items.map((x, k) => `<button data-go="${k}" class="${k === i ? 'cur' : ''} ${x.pick != null ? 'ans' : ''} ${x.flag ? 'flag' : ''}" aria-label="${k + 1}"></button>`).join('')}</div>
    <article class="qcard" dir="ltr">
      <div class="q-meta"><span class="q-topic">${esc(TOPICS[q.t].en)}</span><button class="icon-btn q-mark ${it.flag ? 'on' : ''}" id="ex-flag" aria-label="تعليم">${ic('pin', 18)}</button></div>
      <h3 class="q-stem">${esc(q.q)}</h3>
      <div class="q-opts">${it.order.map((k, n) => `<button class="q-opt ${it.pick === k ? 'sel' : ''}" data-k="${k}"><span class="q-l">${'ABCDE'[n]}</span><span>${esc(q.o[k])}</span></button>`).join('')}</div>
    </article>
    <div class="qb-nav"><button class="btn" id="ex-prev" ${i ? '' : 'disabled'}>${ic('right', 16)}السابق</button><button class="btn primary" id="ex-next">${i + 1 < items.length ? 'التالي' : 'مراجعة وتسليم'}${ic('left', 16)}</button></div>`;
    tick();
    el.querySelectorAll('.q-opt').forEach(b => b.onclick = () => { it.pick = +b.dataset.k; el.querySelectorAll('.q-opt').forEach(x => x.classList.toggle('sel', x === b)); el.querySelector(`[data-go="${i}"]`).classList.add('ans'); });
    el.querySelector('#ex-flag').onclick = (e) => { it.flag = !it.flag; e.currentTarget.classList.toggle('on', it.flag); el.querySelector(`[data-go="${i}"]`).classList.toggle('flag', it.flag); };
    el.querySelector('#ex-prev').onclick = () => { i--; draw(); };
    el.querySelector('#ex-next').onclick = () => { if (i + 1 < items.length) { i++; draw(); } else confirmEnd(); };
    el.querySelector('#ex-end').onclick = confirmEnd;
    el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { i = +b.dataset.go; draw(); });
  };
  const confirmEnd = () => {
    const un = items.filter(x => x.pick == null).length;
    if (un && !window.confirm(t(`باقي ${un} سؤال بدون جواب. تسلّم؟`))) return;
    fin();
  };
  timer = setInterval(tick, 1000);
  const stop = () => { clearInterval(timer); window.removeEventListener('hashchange', stop); };
  window.addEventListener('hashchange', stop);
  draw();
}
function examResult(el, items) {
  const right = items.filter(x => x.pick === x.q.a).length, v = right / items.length;
  save(items.filter(x => x.pick != null).map(x => ({ qid: x.q.id, chosen: x.pick, correct: x.pick === x.q.a, mode: 'exam' })));
  const per = {};
  for (const x of items) { const p = per[x.q.t] ||= { n: 0, r: 0 }; p.n++; if (x.pick === x.q.a) p.r++; }
  el.innerHTML = `<section class="qb-sum">
    <div class="qb-ring big">${ring(v, 168, 14)}<div><b data-count="${Math.round(v * 100)}">${Math.round(v * 100)}</b><small>%</small></div></div>
    <h3>${right} من ${items.length}</h3><p class="muted">${v >= 0.7 ? 'نتيجة ناجحة بمعيار أغلب امتحانات البورد' : 'دون حد النجاح المعتاد — راجع المواضيع الضعيفة'}</p></section>
  <section class="card"><h3>حسب الموضوع</h3>${Object.entries(per).sort((a, b) => a[1].r / a[1].n - b[1].r / b[1].n).map(([k, p]) => `<div class="qb-bk"><span>${esc(tn(k))}</span><i style="--p:${(p.r / p.n).toFixed(2)}" class="${p.r / p.n < 0.6 ? 'weak' : ''}"></i><b>${p.r}/${p.n}</b></div>`).join('')}</section>
  <section class="card"><h3>مراجعة الأسئلة</h3>${items.map((x, k) => { const ok = x.pick === x.q.a; return `<details class="qb-rev ${ok ? 'ok' : 'no'}" dir="ltr"><summary><span>${k + 1}</span>${esc(x.q.q.slice(0, 110))}${x.q.q.length > 110 ? '…' : ''}</summary>
    <p><b>Your answer:</b> ${x.pick == null ? '—' : esc(x.q.o[x.pick])}<br><b>Correct:</b> ${esc(x.q.o[x.q.a])}</p><p>${esc(x.q.x)}</p><small>${esc(x.q.r || '')}</small></details>`; }).join('')}</section>
  <div class="toolbar" style="justify-content:center"><button class="btn primary" id="s-home">بنك الأسئلة</button></div>`;
  countUp(el);
  if (v >= 0.8) confetti(el.querySelector('.qb-sum'));
  el.querySelector('#s-home').onclick = () => home(el);
}

// ---------------- الحالات التفاعلية ----------------
function casesList(el) {
  const done = new Set(S.attempts.filter(x => x.mode === 'case' && x.correct).map(x => x.qid));
  el.innerHTML = `<div class="qb-top"><button class="btn ghost sm" id="q-back">${ic('right', 16)}رجوع</button><span class="qb-lbl">حالات تفاعلية</span></div>
  <div class="qb-cases">${CASES.map(c => `<button class="qb-case tilt" data-c="${c.id}"><span class="q-topic">${esc(tn(c.t))}</span><b dir="ltr">${esc(c.title)}</b><small>${c.steps.length} قرارات</small>${done.has(c.id) ? `<span class="tag calm">${ic('check', 12)} منجزة</span>` : ''}</button>`).join('')}</div>`;
  stagger(el);
  el.querySelector('#q-back').onclick = () => home(el);
  el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => caseRun(el, CASES.find(c => c.id === b.dataset.c)));
}
function caseRun(el, c) {
  let s = 0, right = 0;
  const log = [];
  const draw = () => {
    el.innerHTML = `<div class="qb-top"><button class="btn ghost sm" id="q-back">${ic('right', 16)}الحالات</button><span class="qb-lbl" dir="ltr">${esc(c.title)}</span><span class="qb-cnt">${Math.min(s + 1, c.steps.length)}/${c.steps.length}</span></div>
    <div class="case" dir="ltr">
      <div class="case-intro">${ic('users', 18)}<p>${esc(c.intro)}</p></div>
      ${log.map(l => `<div class="case-step done ${l.ok ? 'ok' : 'no'}"><p class="cs-q">${esc(l.q)}</p><p class="cs-a">${ic(l.ok ? 'check' : 'close', 14)}${esc(l.pick)}</p>${l.ok ? '' : `<p class="cs-c">${ic('check', 14)}${esc(l.ans)}</p>`}<p class="cs-x">${esc(l.x)}</p></div>`).join('')}
      ${s < c.steps.length ? (() => { const st = c.steps[s]; const ord = shuffle(st.o.map((_, k) => k));
        return `<div class="case-step live"><p class="cs-q">${esc(st.q)}</p><div class="q-opts">${ord.map((k, n) => `<button class="q-opt" data-k="${k}"><span class="q-l">${'ABCD'[n]}</span><span>${esc(st.o[k])}</span></button>`).join('')}</div></div>`; })()
      : `<div class="case-end"><b>Take-home</b><p>${esc(c.take)}</p><span>${right}/${c.steps.length} correct decisions</span></div>`}
    </div>
    ${s >= c.steps.length ? `<div class="toolbar" style="justify-content:center"><button class="btn primary" id="c-list">حالة ثانية</button></div>` : ''}`;
    el.querySelector('#q-back').onclick = () => casesList(el);
    el.querySelector('#c-list')?.addEventListener('click', () => casesList(el));
    const live = el.querySelector('.case-step.live');
    live?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.querySelectorAll('.case-step.live .q-opt').forEach(b => b.onclick = () => {
      const st = c.steps[s], k = +b.dataset.k, ok = k === st.a;
      if (ok) right++;
      el.querySelectorAll('.case-step.live .q-opt').forEach(x => { x.disabled = true; if (+x.dataset.k === st.a) x.classList.add('right'); });
      if (!ok) b.classList.add('wrong');
      log.push({ q: st.q, ans: st.o[st.a], pick: st.o[k], ok, x: st.x });
      s++;
      if (s >= c.steps.length) save([{ qid: c.id, chosen: right, correct: right === c.steps.length, mode: 'case' }]);
      setTimeout(draw, 750);
    });
  };
  draw();
}

// ---------------- ترتيب الخطوات ----------------
function orderRun(el, idx) {
  const o = ORDERS[idx % ORDERS.length];
  let cur = shuffle(o.steps.map((_, k) => k));
  while (cur.every((v, k) => v === k) && cur.length > 1) cur = shuffle(cur);
  const draw = (checked = false) => {
    el.innerHTML = `<div class="qb-top"><button class="btn ghost sm" id="q-back">${ic('right', 16)}رجوع</button><span class="qb-lbl">رتّب الخطوات</span><span class="qb-cnt">${(idx % ORDERS.length) + 1}/${ORDERS.length}</span></div>
    <section class="card ord" dir="ltr"><h3>${esc(o.title)}</h3><p class="muted small" dir="rtl">اسحب الخطوات أو استخدم الأسهم حتى ترتبها بالتسلسل الصحيح.</p>
      <ol class="ord-list">${cur.map((k, n) => `<li class="ord-it ${checked ? (k === n ? 'ok' : 'no') : ''}" data-k="${k}" draggable="${!checked}"><span class="ord-n">${n + 1}</span><span class="ord-t">${esc(o.steps[k])}</span>
        ${checked ? '' : `<span class="ord-btns"><button type="button" data-up="${n}" aria-label="لفوق">${ic('up', 16)}</button><button type="button" data-dn="${n}" aria-label="لجوه">${ic('down', 16)}</button></span>`}</li>`).join('')}</ol>
      ${checked ? `<div class="q-exp"><b>${cur.every((v, k) => v === k) ? 'Perfect order' : 'Correct order'}</b><ol>${o.steps.map(t => `<li>${esc(t)}</li>`).join('')}</ol><p>${esc(o.x)}</p></div>` : ''}
    </section>
    <div class="qb-nav">${checked ? `<button class="btn" id="o-again">${ic('swap', 16)}أعد</button><button class="btn primary" id="o-next">التمرين التالي${ic('left', 16)}</button>` : `<button class="btn primary block" id="o-check">${ic('check', 16)}تحقق</button>`}</div>`;
    el.querySelector('#q-back').onclick = () => home(el);
    if (checked) {
      el.querySelector('#o-again').onclick = () => orderRun(el, idx);
      el.querySelector('#o-next').onclick = () => orderRun(el, idx + 1);
      return;
    }
    el.querySelectorAll('[data-up]').forEach(b => b.onclick = () => { const n = +b.dataset.up; if (n) { [cur[n - 1], cur[n]] = [cur[n], cur[n - 1]]; draw(); } });
    el.querySelectorAll('[data-dn]').forEach(b => b.onclick = () => { const n = +b.dataset.dn; if (n < cur.length - 1) { [cur[n + 1], cur[n]] = [cur[n], cur[n + 1]]; draw(); } });
    // سحب وإفلات (ماوس ولمس)
    const list = el.querySelector('.ord-list');
    let drag = null;
    list.querySelectorAll('.ord-it').forEach(li => {
      li.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; drag = li; li.classList.add('drag'); li.setPointerCapture(e.pointerId); });
      li.addEventListener('pointermove', (e) => {
        if (drag !== li) return;
        const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('.ord-it');
        if (over && over !== li) { const r = over.getBoundingClientRect(); list.insertBefore(li, e.clientY > r.top + r.height / 2 ? over.nextSibling : over); }
      });
      li.addEventListener('pointerup', () => { if (drag !== li) return; li.classList.remove('drag'); drag = null; cur = [...list.children].map(x => +x.dataset.k); draw(); });
    });
    el.querySelector('#o-check').onclick = () => { save([{ qid: o.id, chosen: null, correct: cur.every((v, k) => v === k), mode: 'order' }]); draw(true); };
  };
  draw();
}
