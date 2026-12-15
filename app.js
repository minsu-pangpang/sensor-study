{
// ====================================================================== utilities
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sup = (h) => h.replace(/(\d|[a-zA-Z)])\^(-?\d+|n)/g, '$1<sup>$2</sup>');
const tx = (s) => sup(esc(s)); // safe text with exponents
const rnd = (n) => Math.floor(Math.random() * n);
const pick = (a) => a[rnd(a.length)];
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const k = rnd(i + 1); [a[i], a[k]] = [a[k], a[i]]; } return a; };
const sample = (a, k) => shuffle(a).slice(0, k);
const uniq = (a) => [...new Set(a)];
const fmt = (x, d = 2) => { const v = Math.round(x * 10 ** d) / 10 ** d; return (Object.is(v, -0) ? 0 : v).toString(); };
const NUMS = '①②③④', KOR = 'ㄱㄴㄷㄹ', LAB = ['(가)', '(나)', '(다)', '(라)'];
const OXQ = '다음 설명이 옳으면 O, 틀리면 X를 선택하시오.';

// 조사 선택: j('센서','은는') -> '는'
const josa = (word, pair) => {
  let w = String(word).trim();
  const m = w.match(/^(.*?)\(([^()]*)\)$/);
  if (m) {
    const outer = m[1].trim(), inner = m[2];
    if (/[가-힣]$/.test(outer)) w = outer;
    else if (/[가-힣]/.test(inner)) w = inner.replace(/[^가-힣]+$/, '');
    else w = outer || inner;
  }
  const c = w.slice(-1);
  let bat;
  if (/[가-힣]/.test(c)) bat = (c.charCodeAt(0) - 0xac00) % 28 !== 0;
  else if (/\d/.test(c)) bat = '0136781'.includes(c);
  else bat = /[lmnrΩ]/i.test(c);
  return bat ? pair[0] : pair[1];
};

// ====================================================================== generator toolkit
const ensureNo = (n) => (typeof n === 'string' ? n : '');
const strip = (s) => s.replace(/^[①②③④]\s*/, '');
const G = {
  pick, rnd, shuffle, sample, fmt, j: josa,
  mc({ q, box, fig, figNote, ok, no, exp, sort }) {
    const pool = uniq(no.map(ensureNo).filter((x) => x && x !== ok));
    if (pool.length < 3) return null;
    let opts = [ok, ...sample(pool, 3)];
    opts = sort ? opts.sort((a, b) => parseFloat(a.replace(/[^\d.-]/g, '')) - parseFloat(b.replace(/[^\d.-]/g, ''))) : shuffle(opts);
    const k = opts.indexOf(ok);
    return { type: 'MC', q, box, fig, figNote, choices: opts.map((o, i) => `${NUMS[i]} ${o}`), ans: NUMS[k], exp };
  },
  ox({ q, stmt, ans, exp }) { return { type: 'OX', q: q || OXQ, stmt, ans: ans ? 'O' : 'X', exp }; },
  match({ q, pairs, exp }) {
    const right = shuffle(pairs.map((p, i) => ({ t: p[1], i })));
    const ans = pairs.map((p, i) => `${NUMS[i]}-${KOR[right.findIndex((r) => r.i === i)]}`).join(', ');
    return { type: 'MATCH', q, left: pairs.map((p) => p[0]), right: right.map((r, k) => `${KOR[k]}. ${r.t}`), ans, exp };
  },
  sa({ q, box, fig, ans, exp, num, keys }) { return { type: 'SA', q, box, fig, ans, exp, num, keys }; },

  // 짝(a ↔ b) 데이터
  pairs(d) {
    const rows = d.rows, out = [], base = { unit: d.unit, sec: d.sec };
    const bOf = (a) => rows.filter((r) => r[0] === a).map((r) => r[1]);
    const aOf = (b) => rows.filter((r) => r[1] === b).map((r) => r[0]);
    const allA = uniq(rows.map((r) => r[0])), allB = uniq(rows.map((r) => r[1]));
    const revQ = (b) => (typeof d.rev === 'function' ? { q: d.rev(b) } : { q: d.rev, box: b });
    if (d.fwd && !d.noMc) out.push({ ...base, type: 'MC', make() {
      const [a, b] = pick(rows);
      return G.mc({ q: d.fwd(a), ok: b, no: [...allB.filter((x) => !bOf(a).includes(x)), ...(d.extraB || [])], exp: `${a} : ${b}` });
    } });
    if (d.rev && !d.noMc) out.push({ ...base, type: 'MC', make() {
      const [a, b] = pick(rows);
      return G.mc({ ...revQ(b), ok: a, no: [...allA.filter((x) => !aOf(b).includes(x)), ...(d.extraA || [])], exp: `${a} : ${b}` });
    } });
    if (!d.noOx && (d.ox || d.rev)) out.push({ ...base, type: 'OX', make() {
      const [a, b] = pick(rows), truth = Math.random() < 0.5;
      const others = allB.filter((x) => !bOf(a).includes(x));
      if (!truth && !others.length) return null;
      const shown = truth ? b : pick(others);
      const say = d.ox ? d.ox(a, shown) : `${a}${josa(a, '은는')} ${shown}${/[.)]$/.test(shown) ? '' : '이다.'}`;
      return G.ox({ q: d.oxq, stmt: say, ans: truth, exp: truth ? `${a} : ${b}` : `${a} : ${bOf(a).join(' / ')}${aOf(shown).length ? ` (제시된 내용은 ${aOf(shown).join(', ')}에 해당)` : ''}` });
    } });
    if (d.match && allA.length >= 3) out.push({ ...base, type: 'MATCH', make() {
      const used = new Set(), sel = [];
      for (const r of shuffle(rows)) if (!sel.some((s) => s[0] === r[0] || s[1] === r[1])) { sel.push(r); if (sel.length === 3) break; }
      if (sel.length < 3) return null;
      return G.match({ q: d.match, pairs: sel, exp: sel.map((s) => `${s[0]} : ${s[1]}`).join(' / ') });
    } });
    if (d.sa) out.push({ ...base, type: 'SA', make() { const [a, b] = pick(rows); return G.sa({ ...d.sa(a, b), exp: `${a} : ${b}` }); } });
    else if (typeof d.rev === 'string' && !d.noSa) {
      const short = rows.filter((r) => r[0].replace(/\(.*\)/, '').length <= 12);
      if (short.length) out.push({ ...base, type: 'SA', make() {
        const [a, b] = pick(short);
        const q = d.rev.replace(/([가-힣A-Za-z)]+)(은|는)\?$/, (m, w) => `${w}${josa(w, '을를')} 쓰시오.`);
        return G.sa({ q: q === d.rev ? '다음 설명에 해당하는 것을 쓰시오.' : q, box: b, ans: a, exp: `${a} : ${b}` });
      } });
    }
    return out;
  },

  // 분류(그룹) 데이터
  groups(d) {
    const gs = d.groups, out = [], base = { unit: d.unit, sec: d.sec };
    const real = gs.filter((g) => g.only !== 'other');
    const qYes = d.qYes || ((n) => `다음 중 ${n}에 해당하는 것은?`), qNo = d.qNo || ((n) => `다음 중 ${n}에 해당하지 않는 것은?`);
    const others = (g) => gs.filter((x) => x !== g).flatMap((x) => x.items).filter((x) => !g.items.includes(x));
    out.push({ ...base, type: 'MC', make() {
      const g = pick(real), oth = others(g);
      if (g.items.length >= 3 && (Math.random() < 0.5 || oth.length < 3)) {
        const odd = pick(oth), ins = sample(g.items, 3);
        return G.mc({ q: qNo(g.name), ok: odd, no: ins, exp: `${g.name} : ${g.items.join(', ')}` });
      }
      if (oth.length < 3) return null;
      return G.mc({ q: qYes(g.name), ok: pick(g.items), no: oth, exp: `${g.name} : ${g.items.join(', ')}` });
    } });
    if (!d.noOx) out.push({ ...base, type: 'OX', make() {
      const g = pick(real), truth = Math.random() < 0.5, oth = others(g);
      const it = truth ? pick(g.items) : pick(oth);
      const say = d.oxS ? d.oxS(it, g.name) : `${it}${josa(it, '은는')} ${g.name}에 해당한다.`;
      const home = gs.find((x) => x.items.includes(it));
      return G.ox({ stmt: say, ans: truth, exp: truth ? `${g.name} : ${g.items.join(', ')}` : `'${it}'${josa(it, '은는')} ${home && home.only !== 'other' ? home.name + '에 해당한다' : g.name + '에 해당하지 않는다'}. ${g.name} : ${g.items.join(', ')}` });
    } });
    return out;
  },

  // 옳은 설명 / 틀린 설명
  facts(d) {
    const it = d.items, out = [], base = { unit: d.unit, sec: d.sec };
    out.push({ ...base, type: 'OX', make() {
      const x = pick(it), truth = Math.random() < 0.5;
      return G.ox({ q: `${d.topic}에 대한 설명이다. 옳으면 O, 틀리면 X를 선택하시오.`, stmt: truth ? x.t : x.f, ans: truth, exp: truth ? x.t : `바른 설명 : ${x.t}` });
    } });
    if (it.length >= 4) out.push({ ...base, type: 'MC', make() {
      const sel = sample(it, 4), [o, ...r] = sel, neg = Math.random() < 0.55;
      return neg
        ? G.mc({ q: `${d.topic}에 대한 설명으로 옳지 않은 것은?`, ok: o.f, no: r.map((x) => x.t), exp: `바른 설명 : ${o.t}` })
        : G.mc({ q: `${d.topic}에 대한 설명으로 옳은 것은?`, ok: o.t, no: r.map((x) => x.f), exp: o.t });
    } });
    return out;
  },

  // 순서
  seq(d) {
    const s = d.steps, out = [], base = { unit: d.unit, sec: d.sec };
    const line = (arr) => arr.join(' → ');
    if (!d.noBlank) out.push({ ...base, type: 'MC', make() {
      const k = rnd(s.length), shown = s.map((x, i) => (i === k ? '(     )' : x));
      return G.mc({ q: `다음은 ${d.name}${josa(d.name, ['이다', '다'])}. 빈칸에 들어갈 것으로 옳은 것은?`, box: line(shown), ok: s[k], no: [...s.filter((x, i) => i !== k), ...(d.extraA || [])], exp: line(s) });
    } });
    if (s.length >= 4) out.push({ ...base, type: 'MC', make() {
      let idx = sample(s.map((_, i) => i), 4).sort((a, b) => a - b);
      const lab = shuffle(LAB.slice()); // lab[p] is the label of the p-th step in true order
      const shownOrder = shuffle(idx.map((_, p) => p)); // order printed in the box
      const box = shownOrder.map((p) => `${lab[p]} ${s[idx[p]]}`).join('\n');
      const ok = idx.map((_, p) => lab[p]).join(' → ');
      const no = [];
      for (let t = 0; t < 30 && no.length < 6; t++) { const perm = shuffle(idx.map((_, p) => lab[p])).join(' → '); if (perm !== ok && !no.includes(perm)) no.push(perm); }
      return G.mc({ q: `${d.name}${josa(d.name, '을를')} 순서대로 옳게 나열한 것은?`, box, ok, no, exp: line(idx.map((i) => s[i])) });
    } });
    out.push({ ...base, type: 'MC', make() {
      const k = rnd(s.length - 1);
      return G.mc({ q: `${d.name}에서 '${s[k]}' 바로 다음에 오는 것은?`, ok: s[k + 1], no: [...s.filter((_, i) => i !== k + 1 && i !== k), ...(d.extraA || [])], exp: line(s) });
    } });
    return out;
  },
};

// ====================================================================== storage
const KEY = 'autostudy:v1';
let store = { wrong: {}, stats: {} };
try { store = Object.assign(store, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* storage unavailable */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* ignore */ } };
const wrongOf = (sid) => (store.wrong[sid] = store.wrong[sid] || {});
const statOf = (sid, unit) => { const s = (store.stats[sid] = store.stats[sid] || {}); return (s[unit] = s[unit] || { n: 0, c: 0 }); };

// ====================================================================== subject model
const SUBJ = {};
const bigrams = (s) => { const t = s.replace(/[^가-힣A-Za-z0-9]/g, ''), b = new Set(); for (let i = 0; i < t.length - 1; i++) b.add(t.slice(i, i + 2)); return b; };
const parseTheory = (u) => {
  const secs = []; let cur = null;
  for (const ln of u.theory.split('\n')) {
    if (ln.startsWith('# ')) { cur = { title: ln.slice(2).trim(), lines: [] }; secs.push(cur); }
    else if (cur) cur.lines.push(ln);
  }
  secs.forEach((s) => { s.bg = bigrams(s.title + ' ' + s.lines.join(' ')); });
  return secs;
};
const probText = (p) => [p.q, p.stmt, p.box, ...(p.choices || []), ...(p.left || []), ...(p.right || []), p.exp, p.ans].filter(Boolean).join(' ');
const bestSec = (p, secs) => {
  const b = bigrams(probText(p)); let best = null, sc = -1;
  for (const s of secs) { let n = 0; for (const x of b) if (s.bg.has(x)) n++; const v = n / Math.sqrt(s.bg.size + 50); if (v > sc) { sc = v; best = s; } }
  return best ? best.title : '';
};
const model = (sid) => {
  if (SUBJ[sid]) return SUBJ[sid];
  const D = (window.SUBJECT_DATA || {})[sid];
  if (!D) return null;
  const m = { ...D, secs: {} };
  D.units.forEach((u) => { m.secs[u.no] = parseTheory(u); });
  const tag = (p) => { if (!p.sec && m.secs[p.unit]) p.sec = bestSec(p, m.secs[p.unit]); return p; };
  D.bank.forEach(tag); D.mocks.forEach((mk) => mk.items.forEach(tag));
  const genFn = (window.SUBJECT_GEN || {})[sid];
  m.gens = [];
  if (genFn) {
    genFn(G).forEach((g, i) => {
      const gg = { ...g, gid: i };
      // 보기가 모자라 문제를 만들 수 없는 규칙은 뺀다
      for (let t = 0; t < 6; t++) { let p = null; try { p = gg.make(); } catch (e) { /* skip */ } if (p) { m.gens.push(gg); break; } }
    });
  }
  return (SUBJ[sid] = m);
};
let serial = 0;
const runGen = (m, g) => {
  for (let t = 0; t < 8; t++) {
    let p = null;
    try { p = g.make(); } catch (e) { console.warn('generator error', g.unit, g.sec, e); }
    if (p && (p.type !== 'MC' || (p.choices.length === 4 && uniq(p.choices.map(strip)).length === 4))) {
      return { ...p, unit: g.unit, sec: g.sec, gen: true, id: `g${g.gid}-${Date.now().toString(36)}-${serial++}` };
    }
  }
  return null;
};
const sig = (p) => (p.stmt || '') + (p.q || '') + (p.box || '') + (p.ans || '');

// 한 문제 뽑기: unit/sec/type 조건, 교재 문제와 자동 출제를 섞는다
const draw = (m, { unit, sec, type, recent = new Set(), genRatio = 0.65, bankOnly = false, genOnly = false, exclude = new Set() }) => {
  const ok = (p) => (!unit || p.unit === unit) && (!sec || p.sec === sec) && (!type || p.type === type);
  const bank = bankOnly || !genOnly ? [...m.bank, ...m.mocks.flatMap((x) => x.items)].filter((p) => ok(p) && !recent.has(sig(p)) && !exclude.has(p.id)) : [];
  const gens = bankOnly ? [] : m.gens.filter((g) => (!unit || g.unit === unit) && (!sec || g.sec === sec) && (!type || !g.type || g.type === type));
  const useGen = gens.length && (genOnly || !bank.length || Math.random() < genRatio);
  if (useGen) {
    for (let t = 0; t < 25; t++) {
      const p = runGen(m, pick(gens));
      if (p && (!type || p.type === type) && !recent.has(sig(p))) return p;
    }
  }
  return bank.length ? pick(bank) : null;
};

// ====================================================================== grading
const ansIdx = (a) => NUMS.indexOf(a);
const norm = (s) => String(s).toLowerCase().replace(/\s|[.,·()\[\]'"]/g, '');
const saKeys = (p) => {
  if (p.keys) return p.keys.map((k) => [k]);
  const main = String(p.ans).split(' - ')[0].replace(/\(\d-\d\)\s*$/, '').replace(/\(중 \d가지\)/, '').trim();
  return main.split(/,\s*/).map((part) => {
    const alts = [part]; const mm = part.match(/^(.*?)\((.*?)\)(.*)$/);
    if (mm) alts.push(mm[1] + mm[3], mm[2]);
    return alts.map((x) => x.trim()).filter((x) => x.length > 0);
  });
};
const gradeSA = (p, val) => {
  if (!String(val).trim()) return false;
  if (p.num) {
    const x = parseFloat(String(val).replace(/,/g, '').replace(/[^\d.\-]/g, ''));
    if (Number.isNaN(x)) return false;
    return Math.abs(x - p.num.v) <= Math.max(Math.abs(p.num.v) * p.num.tol, 1e-9);
  }
  const v = norm(val);
  const keys = saKeys(p);
  if (keys.some((alts) => alts.some((a) => /[=÷×≒]/.test(a)))) return null; // 계산 풀이형 : 자기 채점
  return keys.every((alts) => alts.some((a) => norm(a) && v.includes(norm(a)))) ? true : null;
};
const matchAns = (p) => { const o = {}; String(p.ans).replace(/([①②③④])-([ㄱㄴㄷㄹ])/g, (_, a, b) => { o[NUMS.indexOf(a)] = b; }); return o; };

// ====================================================================== rendering : problems
const TYPE = { OX: 'OX', MATCH: '선잇기', MC: '4지택일', SA: '단답형' };
const imgHTML = (name, alt) => `<img class="zoomable" src="img/${esc(name)}.svg" alt="${esc(alt)}" title="눌러서 크게 보기" role="button" tabindex="0" loading="lazy">`;
const figHTML = (p) => (p.fig ? `<figure class="pfig">${imgHTML(p.fig, '문제 그림')}${p.figNote ? `<figcaption>※ ${tx(p.figNote)}</figcaption>` : ''}</figure>` : '');
const problemHTML = (p, n, idp) => {
  const tags = [`<span class="tag">${TYPE[p.type]}</span>`, p.unit ? `<span class="tag">학습 ${esc(p.unit)}</span>` : '',
    p.src ? `<span class="tag hot">${esc(p.src)} 기출</span>` : '', p.gen ? '<span class="tag gen">자동 출제</span>' : ''].join('');
  let body = '';
  const q = p.type === 'OX' ? (p.q || OXQ) : p.q;
  body += `<p class="q">${tx(q)}</p>`;
  if (p.type === 'OX') body += `<div class="box">${tx(p.stmt)}</div>`;
  if (p.box) body += `<div class="box">${tx(p.box)}</div>`;
  body += figHTML(p);
  if (p.type === 'MC') body += `<div class="choices">${p.choices.map((c, i) => `<button type="button" class="ch" data-i="${i}">${tx(c)}</button>`).join('')}</div>`;
  if (p.type === 'OX') body += `<div class="oxrow"><button type="button" class="ch ox" data-v="O">O</button><button type="button" class="ch ox" data-v="X">X</button></div>`;
  if (p.type === 'MATCH') {
    body += `<div class="match"><ol class="mleft">${p.left.map((l, i) => `<li><span>${NUMS[i]} ${tx(l)}</span><select id="${idp}-m${i}" data-i="${i}" aria-label="${NUMS[i]}의 짝"><option value="">선택</option>${p.right.map((_, k) => `<option value="${KOR[k]}">${KOR[k]}</option>`).join('')}</select></li>`).join('')}</ol>
      <ul class="mright">${p.right.map((r) => `<li>${tx(r)}</li>`).join('')}</ul></div>`;
  }
  if (p.type === 'SA') body += `<input class="sa" id="${idp}-sa" type="text" autocomplete="off" placeholder="${p.num ? '숫자로 답 입력' : '답 입력'}">`;
  return `<article class="prob" id="${idp}" data-type="${p.type}"><header><b>문제 ${n}</b>${tags}</header>${body}<div class="fb" hidden></div></article>`;
};
const readAnswer = (el, p) => {
  if (p.type === 'MC') { const b = $('.ch.sel', el); return b ? +b.dataset.i : null; }
  if (p.type === 'OX') { const b = $('.ch.sel', el); return b ? b.dataset.v : null; }
  if (p.type === 'MATCH') { const v = [...el.querySelectorAll('select')].map((s) => s.value); return v.every(Boolean) ? v : null; }
  return $('.sa', el).value;
};
const isAnswered = (el, p) => { const a = readAnswer(el, p); return p.type === 'SA' ? !!String(a).trim() : a !== null; };
const grade = (p, a) => {
  if (p.type === 'MC') return a === ansIdx(p.ans);
  if (p.type === 'OX') return a === p.ans;
  if (p.type === 'MATCH') { const o = matchAns(p); return a.every((v, i) => o[i] === v); }
  return gradeSA(p, a);
};
const answerText = (p) => (p.type === 'MC' ? `${p.ans} ${strip(p.choices[ansIdx(p.ans)] || '')}` : p.ans);
const showResult = (el, p, ok) => {
  el.classList.add('done'); el.classList.toggle('right', ok === true); el.classList.toggle('wrongp', ok === false);
  el.querySelectorAll('button.ch, select, input').forEach((x) => { x.disabled = true; });
  if (p.type === 'MC') { el.querySelectorAll('.ch').forEach((b) => b.classList.toggle('ans', +b.dataset.i === ansIdx(p.ans))); }
  if (p.type === 'OX') { el.querySelectorAll('.ch').forEach((b) => b.classList.toggle('ans', b.dataset.v === p.ans)); }
  if (p.type === 'MATCH') { const o = matchAns(p); el.querySelectorAll('select').forEach((s) => s.classList.toggle('bad', s.value !== o[+s.dataset.i])); }
  const fb = $('.fb', el); fb.hidden = false;
  const verdict = ok === true ? '<b class="okv">정답</b>' : ok === false ? '<b class="nov">오답</b>' : '<b class="selfv">자기 채점</b>';
  fb.innerHTML = `${verdict}<p><span class="lbl">정답</span> ${tx(answerText(p))}</p>${p.exp ? `<p><span class="lbl">해설</span> ${tx(p.exp)}</p>` : ''}
    ${ok === null ? '<div class="self"><span>모범답안과 비교해 직접 채점하세요.</span><button type="button" class="btn sm" data-self="1">맞았어요</button><button type="button" class="btn sm ghost" data-self="0">틀렸어요</button></div>' : ''}
    ${p.sec ? `<button type="button" class="link" data-theory="${esc(p.unit)}|${esc(p.sec)}">관련 이론 보기 : ${tx(p.sec)}</button>` : ''}`;
};
const wire = (el, p, onChange) => {
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button.ch');
    if (b && !b.disabled) { el.querySelectorAll('button.ch').forEach((x) => x.classList.toggle('sel', x === b)); onChange && onChange(); }
  });
  el.addEventListener('change', () => onChange && onChange());
  el.addEventListener('input', () => onChange && onChange());
};

// ====================================================================== rendering : theory
const figNo = {};
const theorySecHTML = (sid, u, s, si, gensAt) => {
  const out = [];
  const lines = s.lines;
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (!ln.trim()) continue;
    if (ln.startsWith('@fig ')) {
      const [name, cap] = ln.slice(5).split('|');
      const key = `${sid}:${name}`;
      out.push(`<figure>${imgHTML(name, cap)}<figcaption>[그림 ${esc(figNo[key] || '')}] ${tx(cap)}</figcaption></figure>`);
    } else if (ln.startsWith('@tbl')) {
      const rows = [];
      while (i + 1 < lines.length && lines[i + 1].startsWith('|')) rows.push(lines[++i].slice(1).split('|'));
      const [h, ...b] = rows;
      out.push(`<div class="scroll"><table class="stack"><thead><tr>${h.map((c) => `<th>${tx(c)}</th>`).join('')}</tr></thead><tbody>${b.map((r) => `<tr>${r.map((c) => `<td>${tx(c.trim())}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
    } else if (/^\d+\. /.test(ln)) out.push(`<h4>${tx(ln)}</h4>`);
    else if (/^\d+\) /.test(ln)) { const m = ln.match(/^(\d+\))\s(.*)$/); out.push(`<p class="n1"><b>${m[1]}</b> ${tx(m[2])}</p>`); }
    else if (ln.startsWith('- ')) out.push(`<p class="li">${tx(ln.slice(2))}</p>`);
    else if (ln.startsWith('※')) out.push(`<p class="note">${tx(ln)}</p>`);
    else out.push(`<p>${tx(ln)}</p>`);
  }
  const btn = gensAt ? `<button type="button" class="btn sm" data-secq="${esc(u.no)}|${esc(s.title)}">이 내용 문제 풀기</button>` : '';
  return `<section class="tsec" id="t${si}"><h3>${tx(s.title)}</h3>${out.join('')}${btn}</section>`;
};
const numberFigs = (sid, m) => {
  const ctr = {};
  m.units.forEach((u) => {
    const hak = u.no.split('-')[0];
    for (const mm of u.theory.matchAll(/@fig ([^|]+)\|/g)) { ctr[hak] = (ctr[hak] || 0) + 1; figNo[`${sid}:${mm[1]}`] = `${hak}-${ctr[hak]}`; }
  });
};

// ====================================================================== views
const app = $('#app');
let quiz = null; // 현재 풀이 상태
const setHash = (h) => { if (location.hash.slice(1) !== h) { history.pushState(null, '', h ? '#' + h : location.pathname); } };
const unitTitle = (u) => `학습 ${u.no}. ${u.sub}`;

const viewHome = () => {
  quiz = null;
  document.title = '자동화설비 산업기사 학습';
  const cards = window.SUBJECTS.map((s, i) => {
    const D = (window.SUBJECT_DATA || {})[s.id];
    if (!D) return `<li class="subj off"><span class="no">${i + 1}</span><span class="nm">${esc(s.name)}</span><span class="st">준비 중</span></li>`;
    const m = model(s.id), nq = m.bank.length + m.mocks.reduce((a, x) => a + x.items.length, 0);
    return `<li class="subj"><a href="#${esc(s.id)}"><span class="no">${i + 1}</span><span class="nm">${esc(s.name)}</span><span class="st">이론 ${m.units.length}개 학습 · 문제 ${nq}개 + 자동 출제</span></a></li>`;
  }).join('');
  app.innerHTML = `<section class="band hero"><div class="wrap"><h1>자동화설비 산업기사<br>이론과 문제 풀이</h1>
    <p class="lead">과목을 고르면 교재 이론을 읽고, 교재 문제와 매번 새로 만들어지는 문제를 풀 수 있습니다.</p></div></section>
    <section class="band"><div class="wrap"><h2>과목</h2><ol class="subjects">${cards}</ol></div></section>`;
};

const viewSubject = (sid) => {
  quiz = null;
  const m = model(sid); if (!m) return viewHome();
  document.title = m.name;
  const w = Object.keys(wrongOf(sid)).length;
  const src = [...m.bank, ...m.mocks.flatMap((x) => x.items)].filter((p) => p.src).length;
  const units = m.units.map((u) => {
    const st = statOf(sid, u.no), rate = st.n ? Math.round((st.c / st.n) * 100) : 0;
    const nb = m.bank.filter((p) => p.unit === u.no).length;
    return `<li class="unit"><div class="uh"><h3><a href="#${esc(sid)}-${esc(u.no)}">${tx(unitTitle(u))}</a></h3>
      <div class="bar" role="img" aria-label="정답률 ${rate}%"><i style="width:${rate}%"></i></div>
      <span class="meta">${st.n ? `${st.n}문항 풀이 · 정답률 ${rate}%` : '아직 풀지 않음'}</span></div>
      <div class="acts"><a class="btn ghost" href="#${esc(sid)}-${esc(u.no)}">이론 보기</a>
      <button type="button" class="btn ghost" data-go="bank|${esc(u.no)}">예상문제 ${nb}</button>
      <button type="button" class="btn" data-go="unit|${esc(u.no)}">자동 출제 연습</button></div></li>`;
  }).join('');
  app.innerHTML = `<section class="band top"><div class="wrap"><a class="crumb" href="#">← 과목 목록</a><h1>${esc(m.name)}</h1>
    <div class="quick">
      <button type="button" class="qk main" data-go="random"><b>전체 랜덤 풀기</b><span>모든 단원 · 교재 문제와 자동 출제를 섞어 끝없이</span></button>
      <button type="button" class="qk" data-go="exam"><b>실전 모의고사</b><span>매번 새로 구성 · 40문항 100점</span></button>
      ${m.mocks.map((mk, i) => `<button type="button" class="qk" data-go="mock|${i}"><b>${esc(mk.title.replace(m.name, '').trim() || mk.title)}</b><span>교재 수록 · 40문항</span></button>`).join('')}
      <button type="button" class="qk" data-go="past"><b>기출 문제</b><span>실제 평가 출제 ${src}문항</span></button>
      <button type="button" class="qk" data-go="wrong" ${w ? '' : 'disabled'}><b>오답노트</b><span>${w ? `틀린 문제 ${w}개 다시 풀기` : '틀린 문제가 여기에 모입니다'}</span></button>
    </div></div></section>
    <section class="band"><div class="wrap"><h2>단원별 학습</h2><ol class="units">${units}</ol></div></section>`;
};

const viewTheory = (sid, no, secTitle) => {
  quiz = null;
  const m = model(sid); const u = m && m.units.find((x) => x.no === no); if (!u) return viewSubject(sid);
  document.title = `${unitTitle(u)} - ${m.name}`;
  const secs = m.secs[no];
  const k = m.units.indexOf(u), prev = m.units[k - 1], next = m.units[k + 1];
  app.innerHTML = `<section class="band top"><div class="wrap"><a class="crumb" href="#${esc(sid)}">← ${esc(m.name)}</a><h1>${tx(unitTitle(u))}</h1>
    <ul class="goals">${u.goals.map((g) => `<li>${tx(g.replace(/^\d+\.\s*/, ''))}</li>`).join('')}</ul>
    <nav class="scroll secnav">${secs.map((s, i) => `<a href="#${esc(sid)}-${esc(no)}" data-to="t${i}">${tx(s.title)}</a>`).join('')}</nav></div></section>
    <section class="band theory"><div class="wrap narrow">${secs.map((s, i) => theorySecHTML(sid, u, s, i, m.gens.some((g) => g.unit === no && g.sec === s.title))).join('')}
    <div class="endacts"><button type="button" class="btn ghost" data-go="bank|${esc(no)}">예상문제 풀기</button><button type="button" class="btn" data-go="unit|${esc(no)}">자동 출제 연습</button></div>
    <div class="pn">${prev ? `<a href="#${esc(sid)}-${esc(prev.no)}">← ${tx(unitTitle(prev))}</a>` : '<span></span>'}${next ? `<a href="#${esc(sid)}-${esc(next.no)}">${tx(unitTitle(next))} →</a>` : ''}</div></div></section>`;
  if (secTitle) { const i = secs.findIndex((s) => s.title === secTitle); if (i >= 0) $('#t' + i).scrollIntoView(); }
  else window.scrollTo(0, 0);
};

// ---------------------------------------------------------------- practice (한 문제씩)
const startPractice = (sid, title, opts) => {
  const m = model(sid);
  quiz = { sid, m, title, mode: 'practice', list: opts.list || null, gen: opts.gen || null, i: 0, n: 0, c: 0, log: [], recent: new Set(), wrongMode: !!opts.wrongMode };
  setHash(`${sid}-quiz`);
  nextQuestion();
};
const nextQuestion = () => {
  const Q = quiz;
  let p;
  if (Q.list) { if (Q.i >= Q.list.length) return practiceSummary(); p = Q.list[Q.i]; }
  else {
    p = Q.gen(Q.recent);
    if (!p) { Q.recent.clear(); p = Q.gen(Q.recent); } // 문제 수가 적은 범위는 반복 허용
    if (!p) return practiceSummary(); Q.recent.add(sig(p)); if (Q.recent.size > 40) Q.recent.delete(Q.recent.values().next().value); }
  Q.i++; Q.cur = p;
  const total = Q.list ? ` / ${Q.list.length}` : '';
  app.innerHTML = `<section class="band top slim"><div class="wrap narrow"><div class="qbar"><button type="button" class="crumb" data-act="quit">← 그만하기</button>
    <span class="qt">${esc(Q.title)}</span><span class="qs">${Q.i}${total} · 정답 ${Q.c}/${Q.n}</span></div>
    ${Q.list ? `<div class="bar"><i style="width:${Math.round(((Q.i - 1) / Q.list.length) * 100)}%"></i></div>` : ''}</div></section>
    <section class="band"><div class="wrap narrow">${problemHTML(p, Q.i, 'pq')}
    <div class="qact"><button type="button" class="btn" id="checkBtn" disabled>채점하기</button><button type="button" class="btn" id="nextBtn" hidden>다음 문제</button></div></div></section>`;
  const el = $('#pq');
  wire(el, p, () => { $('#checkBtn').disabled = !isAnswered(el, p); });
  $('#checkBtn').addEventListener('click', () => {
    const ok = grade(p, readAnswer(el, p));
    showResult(el, p, ok);
    $('#checkBtn').hidden = true;
    if (ok === null) { $('#nextBtn').hidden = true; } else { record(p, ok); $('#nextBtn').hidden = false; $('#nextBtn').focus(); }
  });
  $('#nextBtn').addEventListener('click', nextQuestion);
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('.sa') && !$('#checkBtn').disabled && !$('#checkBtn').hidden) $('#checkBtn').click(); });
  window.scrollTo(0, 0);
};
const record = (p, ok) => {
  const Q = quiz; Q.n++; if (ok) Q.c++;
  Q.log.push({ p, ok });
  const st = statOf(Q.sid, p.unit || '기타'); st.n++; if (ok) st.c++;
  const W = wrongOf(Q.sid);
  if (!ok) W[p.id] = p; else if (Q.wrongMode || W[p.id]) delete W[p.id];
  save();
};
const practiceSummary = () => {
  const Q = quiz; const bad = Q.log.filter((x) => !x.ok);
  const rate = Q.n ? Math.round((Q.c / Q.n) * 100) : 0;
  app.innerHTML = `<section class="band top"><div class="wrap narrow"><h1>${esc(Q.title)} 결과</h1>
    <p class="big"><b>${Q.c}</b> / ${Q.n} 정답 <span>(${rate}%)</span></p>
    <div class="qact"><button type="button" class="btn" data-act="again">다시 풀기</button>${bad.length ? '<button type="button" class="btn ghost" data-act="retry">틀린 문제만 다시</button>' : ''}<a class="btn ghost" href="#${esc(Q.sid)}">과목 화면으로</a></div></div></section>
    ${bad.length ? `<section class="band"><div class="wrap narrow"><h2>틀린 문제</h2>${bad.map((x, i) => reviewHTML(x.p, i + 1)).join('')}</div></section>` : ''}`;
  window.scrollTo(0, 0);
};
const reviewHTML = (p, n) => `<article class="prob done wrongp"><header><b>문제 ${n}</b><span class="tag">${TYPE[p.type]}</span>${p.unit ? `<span class="tag">학습 ${esc(p.unit)}</span>` : ''}</header>
  <p class="q">${tx(p.type === 'OX' ? (p.q || OXQ) : p.q)}</p>${p.type === 'OX' ? `<div class="box">${tx(p.stmt)}</div>` : ''}${p.box ? `<div class="box">${tx(p.box)}</div>` : ''}${figHTML(p)}
  ${p.type === 'MC' ? `<div class="choices">${p.choices.map((c, i) => `<div class="ch ${i === ansIdx(p.ans) ? 'ans' : ''}">${tx(c)}</div>`).join('')}</div>` : ''}
  ${p.type === 'MATCH' ? `<div class="match"><ol class="mleft">${p.left.map((l, i) => `<li>${NUMS[i]} ${tx(l)}</li>`).join('')}</ol><ul class="mright">${p.right.map((r) => `<li>${tx(r)}</li>`).join('')}</ul></div>` : ''}
  <div class="fb"><p><span class="lbl">정답</span> ${tx(answerText(p))}</p>${p.exp ? `<p><span class="lbl">해설</span> ${tx(p.exp)}</p>` : ''}${p.sec ? `<button type="button" class="link" data-theory="${esc(p.unit)}|${esc(p.sec)}">관련 이론 보기 : ${tx(p.sec)}</button>` : ''}</div></article>`;

// ---------------------------------------------------------------- exam (시험 모드)
const POINT = (p) => (p.type === 'SA' ? 4 : 2);
const startExam = (sid, title, items) => {
  const m = model(sid);
  quiz = { sid, m, title, mode: 'exam', items, submitted: false, self: {} };
  setHash(`${sid}-quiz`);
  app.innerHTML = `<section class="band top slim"><div class="wrap narrow"><div class="qbar"><button type="button" class="crumb" data-act="quit">← 그만하기</button><span class="qt">${esc(title)}</span><span class="qs" id="examCount">0 / ${items.length} 답함</span></div>
    <p class="note">${items.length}문항 · OX·선잇기·4지택일 각 2점, 단답형 각 4점. 다 풀고 맨 아래 제출하기를 누르세요.</p></div></section>
    <section class="band"><div class="wrap narrow" id="examList">${items.map((p, i) => problemHTML(p, i + 1, 'ex' + i)).join('')}
    <div class="qact"><button type="button" class="btn" id="submitBtn">제출하기</button></div><div id="examResult"></div></div></section>`;
  const count = () => { $('#examCount').textContent = `${items.filter((p, i) => isAnswered($('#ex' + i), p)).length} / ${items.length} 답함`; };
  items.forEach((p, i) => wire($('#ex' + i), p, count));
  $('#submitBtn').addEventListener('click', submitExam);
  window.scrollTo(0, 0);
};
const submitExam = () => {
  const Q = quiz; if (Q.submitted) return; Q.submitted = true;
  Q.res = Q.items.map((p, i) => { const el = $('#ex' + i); const ok = grade(p, readAnswer(el, p)); showResult(el, p, ok); return ok; });
  Q.items.forEach((p, i) => { if (Q.res[i] !== null) { const st = statOf(Q.sid, p.unit || '기타'); st.n++; if (Q.res[i]) st.c++; const W = wrongOf(Q.sid); if (!Q.res[i]) W[p.id] = p; else delete W[p.id]; } });
  save();
  $('#submitBtn').hidden = true;
  examScore();
};
const examScore = () => {
  const Q = quiz;
  const pending = Q.res.filter((r, i) => r === null && !(i in Q.self)).length;
  let got = 0, max = 0; const byUnit = {};
  Q.items.forEach((p, i) => {
    const ok = Q.res[i] === null ? Q.self[i] : Q.res[i];
    max += POINT(p); if (ok) got += POINT(p);
    const u = (byUnit[p.unit || '기타'] = byUnit[p.unit || '기타'] || { n: 0, c: 0 }); u.n++; if (ok) u.c++;
  });
  $('#examResult').innerHTML = `<div class="score"><h2>${esc(Q.title)} 결과</h2><p class="big"><b>${got}</b> / ${max}점</p>
    ${pending ? `<p class="note">단답형 ${pending}문항은 자기 채점이 남았습니다. 각 문항의 "맞았어요 / 틀렸어요"를 누르면 점수에 반영됩니다.</p>` : ''}
    <div class="units-res">${Object.entries(byUnit).sort().map(([u, s]) => `<div class="ur"><span>학습 ${esc(u)}</span><div class="bar"><i style="width:${Math.round((s.c / s.n) * 100)}%"></i></div><span>${s.c}/${s.n}</span></div>`).join('')}</div>
    <div class="qact"><a class="btn ghost" href="#${esc(Q.sid)}">과목 화면으로</a></div></div>`;
};

// ---------------------------------------------------------------- 실전 모의고사 구성
const buildExam = (m) => {
  const units = m.units.map((u) => u.no), plan = [['OX', 2], ['MATCH', 3], ['MC', 25], ['SA', 10]];
  const items = [], recent = new Set(), exclude = new Set();
  for (const [type, n] of plan) {
    const us = shuffle(units);
    for (let k = 0; k < n; k++) {
      const unit = us[k % us.length];
      let p = draw(m, { unit, type, recent, exclude, genRatio: 0.6 }) || draw(m, { type, recent, exclude });
      if (!p) continue;
      recent.add(sig(p)); exclude.add(p.id); items.push(p);
    }
  }
  return items;
};

// ---------------------------------------------------------------- theory drawer (풀이 중 관련 이론)
const openDrawer = (sid, unit, sec) => {
  const m = model(sid); const u = m.units.find((x) => x.no === unit); if (!u) return;
  const secs = m.secs[unit]; const i = secs.findIndex((s) => s.title === sec); if (i < 0) return;
  const d = $('#drawer');
  $('#drawerBody').innerHTML = `<p class="crumb2">${tx(unitTitle(u))}</p>${theorySecHTML(sid, u, secs[i], 'd', false)}`;
  d.hidden = false; $('#drawerClose').focus();
  document.body.classList.add('noscroll');
};
const closeDrawer = () => { $('#drawer').hidden = true; document.body.classList.remove('noscroll'); };

// ====================================================================== routing & events
const route = () => {
  closeDrawer();
  const h = decodeURIComponent(location.hash.slice(1));
  if (!h) return viewHome();
  const m = h.match(/^([a-z]+)(?:-(.+))?$/);
  if (!m || !model(m[1])) return viewHome();
  const [, sid, rest] = m;
  if (!rest) return viewSubject(sid);
  if (rest === 'quiz') { if (!quiz) { history.replaceState(null, '', '#' + sid); return viewSubject(sid); } return; }
  return viewTheory(sid, rest);
};
const go = (sid, what) => {
  const m = model(sid); const [k, arg] = what.split('|');
  const u = arg && m.units.find((x) => x.no === arg);
  if (k === 'random') return startPractice(sid, '전체 랜덤 풀기', { gen: (recent) => draw(m, { recent }) });
  if (k === 'unit') return startPractice(sid, `${unitTitle(u)} 자동 출제`, { gen: (recent) => draw(m, { unit: arg, recent, genRatio: 0.8 }) });
  if (k === 'bank') return startPractice(sid, `${unitTitle(u)} 예상문제`, { list: m.bank.filter((p) => p.unit === arg) });
  if (k === 'past') return startPractice(sid, '기출 문제', { list: shuffle([...m.bank, ...m.mocks.flatMap((x) => x.items)].filter((p) => p.src)) });
  if (k === 'wrong') return startPractice(sid, '오답노트', { list: shuffle(Object.values(wrongOf(sid))), wrongMode: true });
  if (k === 'mock') { const mk = m.mocks[+arg]; return startExam(sid, mk.title.replace(m.name, '').trim(), mk.items); }
  if (k === 'exam') return startExam(sid, '실전 모의고사', buildExam(m));
};
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-go],[data-act],[data-theory],[data-secq],[data-self],[data-to]');
  if (!t) return;
  const sid = (location.hash.slice(1).match(/^[a-z]+/) || [quiz && quiz.sid])[0] || (quiz && quiz.sid);
  if (t.dataset.go) return go(sid, t.dataset.go);
  if (t.dataset.to) { e.preventDefault(); const el = $('#' + t.dataset.to); el && el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
  if (t.dataset.theory) { const [u, s] = t.dataset.theory.split('|'); return openDrawer(quiz ? quiz.sid : sid, u, s); }
  if (t.dataset.secq) {
    const [u, s] = t.dataset.secq.split('|'); const m = model(sid);
    return startPractice(sid, `${s} 문제`, { gen: (recent) => draw(m, { unit: u, sec: s, recent, genOnly: true }) });
  }
  if (t.dataset.self !== undefined) {
    const ok = t.dataset.self === '1', art = t.closest('.prob');
    art.classList.toggle('right', ok); art.classList.toggle('wrongp', !ok);
    const box = t.closest('.self'); box.innerHTML = `<span>${ok ? '맞음으로 처리했습니다.' : '틀림으로 처리했습니다.'}</span>`;
    if (quiz && quiz.mode === 'practice') { record(quiz.cur, ok); $('#nextBtn').hidden = false; $('#nextBtn').focus(); }
    else if (quiz && quiz.mode === 'exam') { const i = +art.id.slice(2); quiz.self[i] = ok; const p = quiz.items[i]; const st = statOf(quiz.sid, p.unit || '기타'); st.n++; if (ok) st.c++; const W = wrongOf(quiz.sid); if (!ok) W[p.id] = p; else delete W[p.id]; save(); examScore(); }
    return;
  }
  const a = t.dataset.act;
  if (a === 'quit') { const s = quiz.sid; if (quiz.mode === 'practice' && quiz.n) return practiceSummary(); quiz = null; location.hash = s; return; }
  if (a === 'again') { const Q = quiz; if (Q.list) Q.list = Q.wrongMode ? shuffle(Object.values(wrongOf(Q.sid))) : Q.list; return startPractice(Q.sid, Q.title, { list: Q.list, gen: Q.gen, wrongMode: Q.wrongMode }); }
  if (a === 'retry') { const Q = quiz; return startPractice(Q.sid, `${Q.title} - 틀린 문제`, { list: Q.log.filter((x) => !x.ok).map((x) => x.p) }); }
});
$('#drawerClose').addEventListener('click', closeDrawer);
$('#drawer').addEventListener('click', (e) => { if (e.target.id === 'drawer') closeDrawer(); });
// 그림 크게 보기 : 화면에 맞추되 글자가 읽히도록 최소 너비를 두고, 넘치면 밀어서 봄
const zoom = $('#zoom');
const openZoom = (img) => {
  const r = img.naturalWidth / img.naturalHeight || 1.5, vw = innerWidth - 24, vh = innerHeight - 84;
  const w = Math.max(Math.min(vw, vh * r), Math.min(900, img.naturalWidth));
  const big = $('#zoomImg');
  big.src = img.src; big.alt = img.alt; big.style.width = `${Math.round(w)}px`;
  $('#zoomHint').hidden = w <= vw;
  zoom.showModal(); zoom.scrollTo(0, 0);
};
document.addEventListener('click', (e) => { if (e.target.matches('img.zoomable')) openZoom(e.target); });
zoom.addEventListener('click', () => zoom.close());
document.addEventListener('keydown', (e) => {
  if (e.target.matches?.('img.zoomable') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openZoom(e.target); }
  else if (e.key === 'Escape' && !zoom.open && !$('#drawer').hidden) closeDrawer();
});
window.addEventListener('hashchange', route);
window.addEventListener('popstate', route);
(window.SUBJECTS || []).forEach((s) => { if ((window.SUBJECT_DATA || {})[s.id]) numberFigs(s.id, model(s.id)); });
window.__study = { model, draw, runGen, grade, gradeSA, buildExam, josa }; // 점검용
route();
}
