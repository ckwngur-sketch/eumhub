// 이음허브 담당자 앱
// 오늘(지금 할 일) · 확인 요청(무응답·긴급·도움 요청·이웃 신고) · 사례(48·7·+3, A/B) · 주민 · 소모임 · 지표 · 설정
import * as S from './store.js';
import { icon, mark, ic, dots } from './art.js';
import * as G from './gchat.js';

const app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const { HOUR, DAY } = S;
const TABS = ['today', 'alerts', 'cases', 'people', 'agencies', 'groups', 'metrics', 'org'];
let tab = (location.hash.slice(1) || 'today');
let alertFilter = 'open', caseFilter = 'open';
const q = { alerts: '', cases: '', people: '', agencies: '' };   // 검색어
// 이 기기 설정: 누가 쓰는지, 화면 잠금
const DEV = 'eum-staff-device';
let dev = {}; try { dev = JSON.parse(localStorage.getItem(DEV) || '{}') || {}; } catch (e) { }
const saveDev = () => { try { localStorage.setItem(DEV, JSON.stringify(dev)); } catch (e) { } };
let locked = !!dev.pin, simOpen = false, lastTouch = Date.now();

const TYPE = { emergency: ['긴급', 'red'], noresponse: ['안부 무응답', 'amber'], help: ['도움 요청', 'green'], report: ['이웃 신고', 'amber'], referral: ['병원 의뢰', 'amber'], arrival: ['지원 미도착', 'amber'] };
const SIGNALS = ['함께 밥상 2회 연속 결석', '동의한 센서의 무활동 이상', '이웃지기의 관찰', '앱 안부 무응답(4단계)', '앱 긴급 표현(안전 알림)', '주민 도움 요청', '병원·응급실 고립 선별 의뢰', '응급실 알코올 단기개입 의뢰', '기타'];
const STAGE_WORD = ['평소', '평소', '평소', '앱이 먼저 확인 중', '담당자 확인 요청됨'];
const resName = (id) => { const r = S.resident(id); return r ? `${r.name}${r.age ? ` (${r.age})` : ''}` : '(삭제된 주민)'; };
const whoLabel = (a) => { const w = S.alertWho(a); return `${w.name}${w.age ? ` (${w.age})` : ''}`; };
const toInput = (t) => { if (!t) return ''; const d = new Date(t); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const fromInput = (v) => v ? new Date(v).getTime() : null;
const day = (t) => S.fmtShort(t).split(' ')[0];

function toast(t) { document.querySelectorAll('.toast').forEach(x => x.remove()); const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); }
let lastFocus = null;
function closeLayers() {
  const had = document.querySelector('.sheet,.pv');
  document.querySelectorAll('.scrim,.sheet,.pv').forEach(x => x.remove()); document.body.classList.remove('printing'); app.inert = false;
  if (had && lastFocus && document.contains(lastFocus)) lastFocus.focus(); lastFocus = null;
}
function sheet(html, narrow = false) {
  closeLayers(); lastFocus = document.activeElement;
  const sc = document.createElement('div'); sc.className = 'scrim'; sc.dataset.a = 'close';
  const sh = document.createElement('div'); sh.className = 'sheet' + (narrow ? ' narrow' : ''); sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.tabIndex = -1; sh.innerHTML = html;
  const h = sh.querySelector('h3'); if (h) { h.id = 'sheet-title'; sh.setAttribute('aria-labelledby', 'sheet-title'); }
  document.body.append(sc, sh); app.inert = true;
  const f = sh.querySelector('input,select,textarea'); setTimeout(() => (f || sh).focus(), 30);
}
const btns = (label, attrs, cancel = '취소') => `<div class="btns">${label ? `<button class="b" ${attrs}>${label}</button>` : ''}<button class="b q" data-a="close">${cancel}</button></div>`;
const val = (id) => { const el = document.getElementById(id); return el ? (el.type === 'checkbox' ? el.checked : el.value) : null; };
const segf = (act, cur, opts) => `<div class="segf" role="group">${opts.map(([k, l]) => `<button class="${cur === k ? 'on' : ''}" data-a="${act}" data-v="${k}" aria-pressed="${cur === k}">${l}</button>`).join('')}</div>`;
const searchBox = (k, ph) => `<label class="search">${icon('search', 16, 2)}<input type="search" data-q="${k}" value="${esc(q[k])}" placeholder="${ph}" aria-label="${ph}" autocomplete="off"></label>`;
const hit = (k, ...fields) => { const w = q[k].trim().toLowerCase(); return !w || fields.some(f => String(f || '').toLowerCase().includes(w)); };
const noHit = (k) => `<div class="empty">${q[k].trim() ? `‘${esc(q[k].trim())}’에 맞는 결과 없음` : '해당 내용 없음'}</div>`;
const logList = (log, label = '기록') => log && log.length ? `<details class="more"><summary>${label} ${log.length}건</summary><ul>${log.slice(-8).map(l => `<li>${S.fmtShort(l.at)} · ${esc(l.text)}</li>`).join('')}</ul></details>` : '';

// ---------- 머리(넓은 화면은 왼쪽 메뉴, 좁은 화면은 위 메뉴) ----------
const NAV = [['today', '오늘', 'home'], ['alerts', '확인 요청', 'inbox'], ['cases', '사례', 'folder'], ['people', '주민', 'users'], ['agencies', '연계 기관', 'building'], ['groups', '소모임', 'cal'], ['metrics', '지표', 'chart'], ['org', '설정', 'settings']];
const me = () => { const s = S.get(); return s.staff.find(x => x.id === dev.me) || s.staff[0]; };
function header() {
  const s = S.get();
  const open = s.alerts.filter(a => a.status !== 'done');
  const hot = open.some(a => a.status === 'new');
  const cnt = { alerts: open.length, cases: s.cases.filter(c => !c.closedAt).length };
  const sim = s.clockOffset !== 0;
  const who = `<span class="me"><span class="pav">${esc(me().name.slice(-3, -2))}</span><b>${esc(me().name)}</b></span>`;
  const clock = `<span class="clock ${sim ? 'sim' : ''}">${sim ? '점검 시각 ' : ''}${S.fmtShort(S.now())}</span>`;
  const lock = dev.pin ? `<button class="b q ico" data-a="lockNow" aria-label="화면 잠그기" title="화면 잠그기">${icon('lock', 16, 2)}</button>` : '';
  return `<header class="top"><div class="bar">
    <span class="brand">${mark(26)}이음허브<em>업무</em></span>${who}${clock}${lock}
  </div>
  <nav class="tabs" aria-label="업무 메뉴">${NAV.map(([k, l, i]) => `<button class="${tab === k ? 'on' : ''}" data-a="tab" data-v="${k}" ${tab === k ? 'aria-current="page"' : ''}>${icon(i, 18, 2)}${l}${cnt[k] ? `<span class="cnt ${k === 'alerts' && hot ? 'hot' : ''}" aria-label="${cnt[k]}건">${cnt[k]}</span>` : ''}</button>`).join('')}</nav>
  <div class="tools">${who}${clock}${dev.pin ? `<button class="b q" data-a="lockNow">${icon('lock', 16, 2)}화면 잠그기</button>` : ''}</div></header>`;
}
const ph = (title, sub, acts = '') => `<div class="ph"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${acts ? `<div class="acts">${acts}</div>` : ''}</div>`;

// ---------- 사례의 다음 할 일 ----------
function caseNext(c) {
  if (c.closedAt) return null;
  const d = S.caseDeadlines(c), B = c.branch === 'B';
  if (!B && !c.followAt) return { step: 'follow', label: '이어 묻기 기록', what: '48시간 내 이어 묻기', due: d.followDue };
  if (B && !c.visitAt) return { step: 'visit', label: '공동방문 기록', what: '간호·복지 공동방문 1회', due: null };
  if (!c.agreeAt) return B ? { step: 'agree', label: '결과·제공 예정일 회신', what: '기존 담당자에게 결과 회신', due: null } : { step: 'agree', label: '지원 합의 기록', what: '7일 내 지원 합의', due: d.agreeDue };
  if (c.providerMissing) return { step: 'agree', label: '제공처 다시 찾기', what: c.prov && c.prov.status === 'declined' ? '제공처 회신: 제공 어려움' : '제공처 미확보', due: null, miss: true };
  if (!c.arrivedAt) {
    const w = c.own && c.own.status, ra = c.resAsk;
    const what = B ? (w === 'notyet' ? '기존 담당자: 아직 미도착 · 제공처 확인' : w === 'sent' ? '기존 담당자 회신 대기' : '첫 제공일 +3일 내 도착 확인')
      : ra && ra.answer === 'no' ? '주민: 아직 못 받음 · 제공처 확인' : ra && !ra.answer ? '주민 도착 응답 대기' : '첫 제공일 +3일 내 도착 확인';
    return { step: 'arrive', label: B ? '도착 확인 회신 기록' : '도착 확인 기록', what, due: d.arriveDue };
  }
  return { step: 'close', label: B ? '허브 종료' : '사례 종료', what: '도착 확인 완료 · 종료 처리', due: null };
}
const dueState = (due) => { if (!due) return null; const left = due - S.now(); return left < 0 ? 'late' : left < 48 * HOUR ? 'soon' : 'ok'; };
const span = (ms) => { const a = Math.abs(ms), d = Math.floor(a / DAY), h = Math.floor((a % DAY) / HOUR); return d ? `${d}일${h ? ` ${h}시간` : ''}` : h ? `${h}시간` : `${Math.max(1, Math.floor(a / 60e3))}분`; };
const leftWord = (ms) => ms < 0 ? `기한 초과 ${span(ms)}` : `${span(ms)} 남음`;
function duePill(n) {
  if (!n) return '';
  if (n.miss) return '<span class="s amber">제공처 필요</span>';
  const st = dueState(n.due); if (!st) return '';
  return `<span class="s ${st === 'late' ? 'red' : st === 'soon' ? 'amber' : 'plain'}">${leftWord(n.due - S.now())}</span>`;
}
// 단계: 1 이어 묻기(공동방문) · 2 지원 합의(결과 회신) · 3 도착 확인 · 4 종료
function stageOf(c) {
  if (c.closedAt) return { i: 5, label: '종료' };
  const n = caseNext(c), B = c.branch === 'B';
  if (n.step === 'follow') return { i: 1, label: '이어 묻기' };
  if (n.step === 'visit') return { i: 1, label: '공동방문' };
  if (n.step === 'agree') return { i: 2, label: n.miss ? '제공처 재확보' : B ? '결과 회신' : '지원 합의' };
  if (n.step === 'arrive') return { i: 3, label: '도착 확인' };
  return { i: 4, label: '종료 대기' };
}
const stageCell = (c) => { const st = stageOf(c), n = caseNext(c); const cls = n && n.miss ? 'miss' : n && dueState(n.due) === 'late' ? 'late' : 'now';
  return `<span class="stg" aria-hidden="true">${[1, 2, 3, 4].map(k => `<i class="${k < st.i ? 'ok' : k === st.i ? cls : ''}"></i>`).join('')}</span><span class="stgw">${st.i > 4 ? '' : `${st.i}/4 `}${st.label}</span>`; };
const stTag = (id) => { const x = S.staffById(id); return x ? x.name.split(' ').slice(-2).join(' ') : '미지정'; };
const caseStaff = (c) => c.staffId || ((S.resident(c.residentId) || {}).consents || {}).contactStaffId;

// 기록(누가 · 언제 · 무엇을) — 확인 요청, 사례, 주민 화면이 같은 모양을 쓴다
const BY = (l) => l.by || (/^제공처 회신/.test(l.text) ? '제공처' : /^기존 담당자 회신/.test(l.text) ? '기존 담당자' : /^(요청 접수|같은 사유)/.test(l.text) ? '앱 자동' : /^이웃 신고 접수/.test(l.text) ? '신고자' : /^주민이 앱/.test(l.text) ? '주민' : '담당자');
function tl(items, max = 40) {
  const xs = items.slice().sort((a, b) => b.at - a.at).slice(0, max);
  return xs.length ? `<ol class="tl">${xs.map(l => `<li><time datetime="${new Date(l.at).toISOString()}">${S.fmtShort(l.at)}</time><b>${esc(BY(l))}</b><p>${l.ref ? `<span class="ref">${esc(l.ref)}</span>` : ''}${esc(l.text)}</p></li>`).join('')}</ol>` : '<p class="none">기록 없음</p>';
}
function caseLog(c) {
  const B = c.branch === 'B'; const xs = (c.log || []).slice();
  ((c.prov && c.prov.log) || []).forEach(l => { if (!xs.some(x => x.at === l.at && x.text === l.text)) xs.push(Object.assign({ by: '제공처' }, l)); });
  const has = (re) => xs.some(l => re.test(l.text));
  // 기록이 비어 있는 옛 사례는 단계 날짜로 채운다
  if (!has(/사례 열림/)) xs.push({ at: c.signalAt, by: '담당자', text: `${B ? '요청' : '신호'} 접수 · ${c.signal}` });
  if (c.followAt && !has(/이어 묻기/)) xs.push({ at: c.followAt, by: '담당자', text: '이어 묻기' + (c.followNote ? ': ' + c.followNote : '') });
  if (c.visitAt && !has(/공동방문/)) xs.push({ at: c.visitAt, by: '담당자', text: '공동방문' });
  if (c.agreeAt && !has(/지원 합의|제공처를 확보하지/)) xs.push({ at: c.agreeAt, by: '담당자', text: `지원 합의: ${c.support || ''}${c.provider ? ' · ' + c.provider : ''}` });
  if (c.arrivedAt && !has(/도착 확인/)) xs.push({ at: c.arrivedAt, by: '담당자', text: '도착 확인' });
  if (c.closedAt && !has(/^종료/)) xs.push({ at: c.closedAt, by: '담당자', text: '종료' });
  return xs;
}

// 표 머리(정렬) · 목록 + 상세 틀
const sort = { alerts: ['pri', 1], cases: ['due', 1], people: ['name', 1], agencies: ['kind', 1], groups: ['when', 1] };
const sel = { alerts: null, cases: null, people: null, agencies: null, groups: null };
const th = (k, c, label, cls = '') => { const on = sort[k][0] === c, up = sort[k][1] > 0;
  return `<th scope="col" class="${cls}" ${on ? `aria-sort="${up ? 'ascending' : 'descending'}"` : ''}><button class="sortb ${on ? 'on' : ''}" data-a="sort" data-k="${k}" data-c="${c}">${label}<i class="${on ? (up ? 'up' : 'dn') : ''}" aria-hidden="true"></i></button></th>`; };
const tp = (label, cls = '') => `<th scope="col" class="${cls}">${label}</th>`;
function sorted(k, rows, keys) {
  const [c, d] = sort[k]; const f = keys[c]; if (!f) return rows;
  return rows.slice().sort((a, b) => { const x = f(a), y = f(b); return (typeof x === 'string' ? x.localeCompare(String(y), 'ko') : x - y) * d; });
}
const md = (table, detail, label) => `<div class="md ${detail ? 'open' : ''}"><div class="mdl">${table}</div>${detail ? `<button class="dscrim" data-a="unsel" aria-label="상세 닫기" tabindex="-1"></button><aside class="detail" id="detail" tabindex="-1" aria-label="${label}">${detail}</aside>` : ''}</div>`;
const dhead = (kicker, title, pills = '') => `<div class="dh"><div><span class="dk">${kicker}</span><h2>${title}</h2>${pills ? `<div class="dp">${pills}</div>` : ''}</div><button class="b q ico" data-a="unsel" aria-label="상세 닫기">${icon('x', 16, 2)}</button></div>`;
const kv = (rows) => `<dl class="dkv">${rows.filter(Boolean).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
const telLink = (phone) => { const t = (phone || '').replace(/[^0-9]/g, ''); return t ? `<a class="tel" href="tel:${t}">${icon('phone', 14, 2)}${esc(phone)}</a>` : '<span class="muted">연락처 없음</span>'; };
const rowAttr = (k, id) => `class="${sel[k] === id ? 'sel' : ''}" data-a="sel" data-k="${k}" data-id="${id}"`;

// ---------- 오늘 ----------
const alertStat = (a) => a.status === 'done' ? '<span class="s plain">완료</span>' : a.status === 'ack' ? '<span class="s amber">확인 중</span>' : '<span class="s red">신규</span>';
const alertBtn = (a, big) => a.status === 'done' ? '' : a.status === 'new' ? `<button class="b o ${big ? '' : 'sm'}" data-a="ack" data-id="${a.id}">확인 시작</button>` : `<button class="b ${big ? '' : 'sm'}" data-a="finish" data-id="${a.id}">결과 기록</button>`;
const typePill = (a) => { const [tw] = TYPE[a.type] || ['요청']; return `<span class="s ${a.type === 'emergency' ? 'red' : 'plain'}">${tw}</span>`; };
function todayView() {
  const s = S.get(); const t = S.now();
  const openA = s.alerts.filter(a => a.status !== 'done').sort((a, b) => (b.type === 'emergency') - (a.type === 'emergency') || (b.status === 'new') - (a.status === 'new') || b.at - a.at);
  const newA = openA.filter(a => a.status === 'new');
  const openC = s.cases.filter(c => !c.closedAt).map(c => ({ c, n: caseNext(c) }));
  const late = openC.filter(x => dueState(x.n.due) === 'late');
  const soon = openC.filter(x => dueState(x.n.due) === 'soon');
  const miss = openC.filter(x => x.n.miss);
  const waitP = openC.filter(x => x.c.prov && x.c.prov.status === 'sent');
  const kpi = (label, n, cls, to, note) => `<button class="kpi ${n ? cls : 'zero'}" data-a="tab" data-v="${to}"><span>${label}</span><b>${n}<small>건</small></b></button>`;
  const todoC = [...late, ...miss, ...soon];
  const aRow = (a) => { const w = S.alertWho(a); return `<tr data-a="go" data-k="alerts" data-id="${a.id}">
      <td class="hm">${typePill(a)}</td>
      <td class="c1"><button class="lnk" data-a="go" data-k="alerts" data-id="${a.id}"><span class="mo">${(TYPE[a.type] || ['요청'])[0]} · </span>${esc(whoLabel(a))}</button><small>${esc(w.dong || '')}</small></td>
      <td class="cf">${dots(esc(a.reason))}</td>
      <td class="c2">${alertStat(a)}<small>접수 ${S.fmtAgo(a.at)}</small></td>
      <td class="hm">${esc(stTag(a.staffId))}</td>
      <td class="r cf">${alertBtn(a)}</td></tr>`; };
  const cRow = ({ c, n }) => `<tr data-a="go" data-k="cases" data-id="${c.id}">
      <td class="hm"><span class="s plain">사례</span></td>
      <td class="c1"><button class="lnk" data-a="go" data-k="cases" data-id="${c.id}"><span class="mo">사례 · </span>${esc(resName(c.residentId))}</button><small class="num">${S.caseNo(c)} · ${c.branch === 'B' ? 'B 한시 보완' : 'A 허브 주관'}</small></td>
      <td class="cf">${dots(`${n.what}${c.support ? ` · ${esc(c.support)}` : ''}${c.provider ? ` (${esc(c.provider)})` : ''}`)}</td>
      <td class="c2">${duePill(n) || '<span class="s plain">기한 없음</span>'}<small>${n.due ? `${day(n.due)} 기한` : ''}</small></td>
      <td class="hm">${esc(stTag(caseStaff(c)))}</td>
      <td class="r cf"><button class="b o sm" data-a="cstep" data-s="${n.step}" data-id="${c.id}">${n.label}</button></td></tr>`;
  const careT = careTodo();
  const pRow = (x) => `<tr data-a="go" data-k="people" data-id="${x.r.id}">
      <td class="hm"><span class="s plain">주민 관리</span></td>
      <td class="c1"><button class="lnk" data-a="go" data-k="people" data-id="${x.r.id}"><span class="mo">주민 관리 · </span>${esc(resName(x.r.id))}</button><small>${esc(S.careLabel(x.r))}</small></td>
      <td class="cf">${x.what}</td>
      <td class="c2">${x.due ? duePill({ due: x.due }) : '<span class="s amber">미정</span>'}<small>${x.due ? `${day(x.due)} 기한` : ''}</small></td>
      <td class="hm">${esc(stTag(x.r.consents.contactStaffId))}</td>
      <td class="r cf"><button class="b o sm" data-a="${x.act}" data-r="${x.r.id}">${x.label}</button></td></tr>`;
  const gq = s.groups.flatMap(g => G.openQuestions(g, t).map(c => ({ g, c })));
  const qRow = ({ g, c }) => `<tr data-a="go" data-k="groups" data-id="${g.id}">
      <td class="hm"><span class="s plain">모임방</span></td>
      <td class="c1"><button class="lnk" data-a="go" data-k="groups" data-id="${g.id}"><span class="mo">모임방 · </span>${esc(c.rid ? resName(c.rid) : c.who)}</button><small>${esc(g.title)}</small></td>
      <td class="cf">${dots('질문 · ' + esc(c.text))}</td>
      <td class="c2"><span class="s amber">답 대기</span><small>${S.fmtAgo(c.at)}</small></td>
      <td class="hm">-</td>
      <td class="r cf"><button class="b o sm" data-a="gMsg" data-g="${g.id}" data-q="${c.id}">답하기</button></td></tr>`;
  const rest = openC.length - todoC.length;
  const week = s.groups.filter(g => g.open !== false).map(g => ({ g, at: S.nextSession(g, t) })).filter(x => x.at - t < 7 * DAY).sort((a, b) => a.at - b.at).slice(0, 5);
  const total = openA.length + todoC.length + careT.length + gq.length;
  const recent = [];
  s.alerts.forEach(a => (a.log || []).forEach(l => recent.push(Object.assign({}, l, { ref: `${(TYPE[a.type] || ['요청'])[0]} · ${S.alertWho(a).name}` }))));
  (s.audit || []).forEach(l => recent.push(l));
  s.cases.forEach(c => (c.log || []).forEach(l => recent.push(Object.assign({}, l, { ref: `사례 ${S.caseNo(c)} · ${(S.resident(c.residentId) || {}).name || ''}` }))));
  return `<div class="wrap wide">
    ${ph('오늘 할 일', `${S.fmtDate(t)} · ${esc(me().name)}`, `<button class="b q" data-a="print" data-v="today">${icon('file', 16, 2)}인쇄</button>`)}
    <div class="kpis">${kpi('신규 확인 요청', newA.length, 'red', 'alerts')}${kpi('기한 초과 사례', late.length, 'red', 'cases')}${kpi('48시간 내 기한', soon.length, 'amber', 'cases')}${kpi('제공처 회신 대기', waitP.length, '', 'cases')}</div>
    <div class="cols2">
    <section class="sec">
      <div class="sech"><h2>처리 대기<span class="n">${total}건</span></h2></div>
      <div class="panel tscroll">${total ? `<table class="dt"><thead><tr>${tp('구분', 'hm')}${tp('대상')}${tp('내용')}${tp('상태 · 기한')}${tp('담당', 'hm')}${tp('<span class="sr">조치</span>')}</tr></thead><tbody>${openA.map(aRow).join('')}${todoC.map(cRow).join('')}${careT.map(pRow).join('')}${gq.map(qRow).join('')}</tbody></table>` : '<div class="empty">처리 대기 없음</div>'}</div>
      ${rest > 0 ? `<p class="hint"><button class="b t" style="height:auto;padding:0" data-a="tab" data-v="cases">기한 여유 사례 ${rest}건</button></p>` : ''}
    </section>
    <div class="side">
    <section class="sec">
      <div class="sech"><h2>이번 주 모임</h2><span class="sp"></span><button class="b t" data-a="tab" data-v="groups">출석 체크</button></div>
      <div class="panel">${!week.length ? '<div class="empty">이번 주 모임 없음</div>' : `<ul class="mini">${week.map(({ g, at }) => { const n = s.residents.filter(r => r.signups.some(x => x.groupId === g.id && x.status === 'joined')).length; return `<li><div><b>${esc(g.title)}</b><small>${S.fmtShort(at)} · ${esc(g.place)}</small></div><span class="num">${g.members}/${g.max}명${n ? `<small>앱 신청 ${n}${rsvpCount(g).y ? ` · 참석 ${rsvpCount(g).y}` : ''}</small>` : ''}</span></li>`; }).join('')}</ul>`}</div>
    </section>
    <section class="sec">
      <div class="sech"><h2>최근 기록</h2></div>
      <div class="panel pad">${tl(recent, 6)}</div>
    </section>
    </div></div>
  </div>`;
}

// 허브가 맡은 주민: 월 1회 점검(3일 안), 6개월 재평가(14일 안), 관리 방식 미확인
function careTodo() {
  const t = S.now(); const out = [];
  S.get().residents.forEach(r => {
    if (!r.care || !r.care.mode) { out.push({ r, what: '허브 관리 방식 확인 · 기존 담당자 여부', due: null, act: 'careSet', label: '정하기' }); return; }
    const d = S.careDue(r); if (!d) return;
    if (d.reviewDue - t < 14 * DAY) out.push({ r, what: '6개월 재평가 · 이관 여부 결정', due: d.reviewDue, act: 'review', label: '재평가' });
    else if (d.monthDue - t < 3 * DAY) out.push({ r, what: '월 1회 점검', due: d.monthDue, act: 'mcheck', label: '점검 기록' });
  });
  return out.sort((a, b) => (a.due || 0) - (b.due || 0));
}

// ---------- 확인 요청 ----------
const ASTAT = { new: 0, ack: 1, done: 2 };
function alertsList() {
  const s = S.get();
  let as = s.alerts.slice();
  if (alertFilter === 'open') as = as.filter(a => a.status !== 'done'); else if (alertFilter === 'done') as = as.filter(a => a.status === 'done');
  else if (alertFilter === 'mine') as = as.filter(a => a.status !== 'done' && a.staffId === me().id);
  as = as.filter(a => { const w = S.alertWho(a); return hit('alerts', w.name, w.dong, w.phone, a.reason, a.memo, (TYPE[a.type] || [''])[0]); });
  as.sort((a, b) => (a.status === 'done') - (b.status === 'done') || (b.type === 'emergency') - (a.type === 'emergency') || (b.status === 'new') - (a.status === 'new') || b.at - a.at);
  as = sorted('alerts', as, { type: a => (TYPE[a.type] || ['요청'])[0], who: a => S.alertWho(a).name, at: a => a.at, staff: a => stTag(a.staffId), stat: a => ASTAT[a.status] });
  return as.length ? as.map(alertRow).join('') : `<tr><td colspan="7" class="cf">${noHit('alerts')}</td></tr>`;
}
function alertsView() {
  const nOpen = S.get().alerts.filter(a => a.status !== 'done').length;
  if (sel.alerts && !S.get().alerts.some(a => a.id === sel.alerts)) sel.alerts = null;
  const table = `<div class="panel tscroll"><table class="dt"><thead><tr>${th('alerts', 'type', '구분', 'hm')}${th('alerts', 'who', '대상')}${tp('사유')}${th('alerts', 'at', '접수', 'hd')}${th('alerts', 'staff', '지정 담당', 'hm hd hn')}${th('alerts', 'stat', '상태')}${tp('<span class="sr">조치</span>', 'hd')}</tr></thead><tbody id="list">${alertsList()}</tbody></table></div>`;
  return `<div class="wrap wide">${ph('확인 요청', `진행 중 ${nOpen}건`, searchBox('alerts', '이름·동네·사유 검색') + segf('af', alertFilter, [['open', '진행 중'], ['mine', '내 담당'], ['done', '완료'], ['all', '전체']]))}<section class="sec">${md(table, sel.alerts ? alertDetail(sel.alerts) : '', '확인 요청 상세')}</section></div>`;
}
function alertRow(a) {
  const w = S.alertWho(a); const done = a.status === 'done';
  return `<tr ${rowAttr('alerts', a.id).replace('class="', `class="${done ? 'done ' : ''}`)}>
    <td class="hm">${typePill(a)}</td>
    <td class="c1"><button class="lnk" data-a="sel" data-k="alerts" data-id="${a.id}" aria-expanded="${sel.alerts === a.id}"><span class="mo">${(TYPE[a.type] || ['요청'])[0]} · </span>${esc(whoLabel(a))}</button><small>${esc(w.dong || '')}</small></td>
    <td class="cf">${dots(esc(a.reason))}${done && a.result ? `<small>결과: ${esc(a.result)}</small>` : ''}</td>
    <td class="cf hd num">${S.fmtShort(a.at)}<small>${S.fmtAgo(a.at)}</small></td>
    <td class="hm hd hn">${esc(stTag(a.staffId))}</td>
    <td class="c2">${alertStat(a)}</td>
    <td class="r cf hd">${alertBtn(a)}</td></tr>`;
}
function alertDetail(id) {
  const s = S.get(); const a = s.alerts.find(x => x.id === id); if (!a) return '';
  const w = S.alertWho(a); const st = S.staffById(a.staffId) || {}; const [tw] = TYPE[a.type] || ['요청']; const done = a.status === 'done';
  const tel = (w.phone || '').replace(/[^0-9]/g, '');
  const oc = a.residentId && s.cases.find(c => c.residentId === a.residentId && !c.closedAt);
  return dhead(`${tw} · 접수 ${S.fmtShort(a.at)}`, esc(whoLabel(a)), alertStat(a) + (a.type === 'emergency' ? '<span class="s red">119 우선</span>' : '')) + `<div class="db">
    ${kv([['사유', esc(a.reason)], a.memo ? ['신고 메모', esc(a.memo)] : null, ['대상', `${esc(w.name)}${w.dong ? ` · ${esc(w.dong)}` : ''}`], ['연락처', telLink(w.phone)],
      a.type === 'report' ? ['신고자', `${esc((a.reporter && a.reporter.role) || '이웃')}${a.reporter && a.reporter.phone ? ' · ' + telLink(a.reporter.phone) : ''}`] : null,
      ...(a.type === 'referral' ? [['의뢰 기관', `${esc((a.reporter && a.reporter.role) || '병원')}${a.reporter && a.reporter.phone ? ' · ' + telLink(a.reporter.phone) : ''}`],
        ['선별 결과', a.q ? `혼자 사세요? ${esc(a.q.alone || '-')} · 아플 때 연락할 사람 ${esc(a.q.contact || '-')} · 술 ${esc(a.q.alcohol || '-')}` : '-'],
        a.bi || a.mhc ? ['단기개입', `${a.bi ? '응급실 단기 상담 실시' : ''}${a.bi && a.mhc ? ' · ' : ''}${a.mhc ? '정신건강복지센터에도 의뢰' : ''}`] : null,
        ['기존 담당자', a.owner ? esc(a.owner) : '<span class="muted">없음 · 모름</span>'], a.dischargeAt ? ['귀가 예정', S.fmtShort(a.dischargeAt)] : null, ['동의', '허브 의뢰·연락처 전달 동의 (의뢰 기관 확인)']] : []),
      ['지정 담당', `${esc(st.name || '미지정')} <button class="b t" data-a="assign" data-k="alerts" data-id="${a.id}">변경</button>`], ['경과', `접수 후 ${span(S.now() - a.at)}`], done ? ['결과', esc(a.result || '')] : null,
      oc ? ['진행 사례', `<button class="b t" data-a="go" data-k="cases" data-id="${oc.id}">사례 ${S.caseNo(oc)}</button>`] : null])}
    <div class="dact">${done ? '' : `${a.type === 'emergency' ? '<a class="b red" href="tel:119">119</a>' : ''}${tel ? `<a class="b q" href="tel:${tel}" aria-label="전화 ${esc(w.phone)}">${icon('phone', 16, 2)}전화</a>` : ''}${alertBtn(a, true)}`}${a.residentId ? `<button class="b q" data-a="go" data-k="people" data-id="${a.residentId}">주민 기록</button>` : ''}${a.status !== 'new' ? `<button class="b t" data-a="aundo" data-id="${a.id}">${done ? '완료 취소' : '확인 시작 취소'}</button>` : ''}</div>
    <h3>처리 기록</h3>${tl(a.log || [])}
  </div>`;
}
const RESULTS = ['통화로 안전 확인', '방문해서 확인', '119 연계함', '연락 안 됨 → 방문 요청', '주민이 앱에서 응답함', '다른 기관이 이미 대응 중'];
const RESULTS_BY = {
  report: ['방문해서 확인 · 이상 없음', '방문해서 확인 · 도움 필요', '부재 → 다시 방문', '119 연계함', '다른 기관이 이미 대응 중'],
  referral: ['통화 · 이어 묻기 완료', '방문 · 이어 묻기 완료', '연락 안 됨 → 다시 연락', '주민이 원하지 않음', '다른 기관이 이미 대응 중'],
  arrival: ['제공처에 확인 · 일정 다시 잡음', '주민과 통화 · 받은 것 확인', '제공처 변경 필요 · 사례에서 다시 의뢰'],
};
function finishSheet(id) {
  const a = S.get().alerts.find(x => x.id === id); const rep = !a.residentId;
  const oc = a.residentId && S.get().cases.find(c => c.residentId === a.residentId && !c.closedAt);
  sheet(`<h3>결과 기록 · ${esc(whoLabel(a))}</h3><p>${esc(a.reason)}</p>
    <div class="field"><label for="f-res">결과</label><select id="f-res">${(RESULTS_BY[a.type] || RESULTS).map(x => `<option>${x}</option>`).join('')}</select></div>
    <div class="field"><label for="f-memo">메모</label><textarea id="f-memo" rows="2"></textarea></div>
    ${a.type === 'arrival' ? (oc ? `<p class="muted">사례 ${S.caseNo(oc)} 기록에 함께 남음</p>` : '') : `<label class="ck"><input type="checkbox" id="f-case" ${a.type === 'referral' ? 'checked' : ''}> <span>사례 개설</span></label>`}
    ${rep ? `<div class="field"><label for="f-name">주민 호칭</label><input id="f-name" value="${esc(a.name || '')}" placeholder="예: 302호 박○○"></div>` : ''}
    ${btns('완료로 기록', `data-a="finishSave" data-id="${id}"`)}`);
}

// ---------- 사례 ----------
const PCLS = { sent: 'amber', accepted: 'green', done: 'green', declined: 'red' };
const OCLS = { sent: 'amber', arrived: 'green', notyet: 'red' };
const TRY_WORD = { sent: '회신 없이 변경', accepted: '접수 뒤 변경', done: '제공 뒤 변경', declined: '제공 어려움', changed: '제공처 변경' };
function casesList() {
  const s = S.get();
  let cs = s.cases.slice();
  if (caseFilter === 'open') cs = cs.filter(c => !c.closedAt); else if (caseFilter === 'closed') cs = cs.filter(c => c.closedAt);
  else if (caseFilter === 'mine') cs = cs.filter(c => !c.closedAt && caseStaff(c) === me().id);
  cs = cs.filter(c => { const r = S.resident(c.residentId) || {}; return hit('cases', S.caseNo(c), r.name, r.dong, c.signal, c.support, c.provider, c.owner); });
  const due = (c) => { const n = caseNext(c); return n ? (n.due || (n.miss ? 0 : 9e15)) : 9e15; };
  cs.sort((a, b) => (!!a.closedAt - !!b.closedAt) || due(a) - due(b));
  if (sort.cases[0] !== 'due' || sort.cases[1] < 0) cs = sorted('cases', cs, { no: c => S.caseNo(c), who: c => (S.resident(c.residentId) || {}).name || '', branch: c => c.branch, stage: c => stageOf(c).i, due, staff: c => stTag(caseStaff(c)) });
  return cs.length ? cs.map(caseRow).join('') : `<tr><td colspan="8" class="cf">${noHit('cases')}</td></tr>`;
}
function casesView() {
  const nOpen = S.get().cases.filter(c => !c.closedAt).length;
  if (sel.cases && !S.get().cases.some(c => c.id === sel.cases)) sel.cases = null;
  const table = `<div class="panel tscroll"><table class="dt"><thead><tr>${th('cases', 'no', '번호', 'hm')}${th('cases', 'who', '주민')}${th('cases', 'branch', '갈래', 'hm hd hn')}${th('cases', 'stage', '단계')}${tp('다음 조치', 'hd')}${th('cases', 'due', '기한')}${th('cases', 'staff', '담당', 'hm hd hn')}${tp('제공처 회신', 'hm hd hn')}</tr></thead><tbody id="list">${casesList()}</tbody></table></div>`;
  return `<div class="wrap wide">${ph('사례', `진행 중 ${nOpen}건`, searchBox('cases', '번호·이름·지원·제공처 검색') + segf('cf', caseFilter, [['open', '진행 중'], ['mine', '내 담당'], ['closed', '종료'], ['all', '전체']]) + `<button class="b" data-a="newCase">${icon('plus', 16, 2.4)}새 사례</button>`)}<section class="sec">${md(table, sel.cases ? caseDetail(sel.cases) : '', '사례 상세')}</section></div>`;
}
function caseRow(c) {
  const n = caseNext(c); const p = c.prov; const no = S.caseNo(c);
  return `<tr ${rowAttr('cases', c.id).replace('class="', `class="${c.closedAt ? 'done ' : ''}`)}>
    <td class="hm num">${no}</td>
    <td class="c1"><button class="lnk" data-a="sel" data-k="cases" data-id="${c.id}" aria-expanded="${sel.cases === c.id}"><span class="mo num">${no} · </span>${esc(resName(c.residentId))}</button><small>${esc(c.signal)}</small></td>
    <td class="hm hd hn">${c.branch === 'B' ? 'B 한시 보완' : 'A 허브 주관'}</td>
    <td class="cf nw">${stageCell(c)}</td>
    <td class="cf hd">${n ? n.what : `${day(c.closedAt)} 종료`}${c.support ? `<small>${esc(c.support)}${c.provider ? ` · ${esc(c.provider)}` : ''}</small>` : ''}</td>
    <td class="c2">${c.closedAt ? '<span class="s plain">종료</span>' : duePill(n) || '<span class="s plain">기한 없음</span>'}${n && n.due ? `<small class="num">${S.fmtShort(n.due)}</small>` : ''}</td>
    <td class="hm hd hn">${esc(stTag(caseStaff(c)))}</td>
    <td class="hm hd hn">${p ? `<span class="s ${PCLS[p.status]}">${S.PROV_WORD[p.status]}</span>` : '<span class="muted">–</span>'}</td></tr>`;
}
function stepCls(done, due, active) { if (done) return 'ok'; if (!active) return ''; return due && S.now() > due ? 'late' : 'now'; }
function caseDetail(id) {
  const c = S.get().cases.find(x => x.id === id); if (!c) return '';
  const d = S.caseDeadlines(c); const t = S.now(); const B = c.branch === 'B'; const n = caseNext(c); const r = S.resident(c.residentId) || {};
  const sp = (cls, title, sub) => `<li class="${cls}"><b>${title}</b><small>${sub || '대기'}</small></li>`;
  const left = (due) => due ? `${day(due)} 기한 · ${leftWord(due - t)}` : '';
  const arriveSub = c.arrivedAt ? `${day(c.arrivedAt)} 확인` : c.firstServiceAt ? `첫 제공일 ${day(c.firstServiceAt)} · ${left(d.arriveDue)}` : '';
  const steps = !B ? [
    sp('ok', '신호', `${day(c.signalAt)} · ${esc(c.signal)}`),
    sp(stepCls(c.followAt, d.followDue, true), '이어 묻기 · 48시간', c.followAt ? `${day(c.followAt)} 완료` : left(d.followDue)),
    sp(c.providerMissing ? 'miss' : stepCls(c.agreeAt, d.agreeDue, !!c.followAt), '지원 합의 · 7일', c.providerMissing ? '제공처 미확보' : c.agreeAt ? `${day(c.agreeAt)} 합의` : c.followAt ? left(d.agreeDue) : ''),
    sp(stepCls(c.arrivedAt, d.arriveDue, !!c.firstServiceAt), '도착 확인 · +3일', arriveSub),
  ] : [
    sp('ok', '요청', `${day(c.signalAt)} · ${esc(c.signal)}`),
    sp(stepCls(c.visitAt, null, true), '공동방문 · 1회', c.visitAt ? `${day(c.visitAt)} 방문` : '일정 미정'),
    sp(c.providerMissing ? 'miss' : stepCls(c.agreeAt, null, !!c.visitAt), '결과 회신', c.providerMissing ? '제공처 미확보' : c.agreeAt ? `${day(c.agreeAt)} 회신` : ''),
    sp(stepCls(c.arrivedAt, d.arriveDue, !!c.firstServiceAt), '도착 확인 · +3일', arriveSub),
  ];
  const p = c.prov; const canLink = c.agreeAt && c.provider && !c.closedAt;
  const pills = `<span class="s plain">${B ? 'B 한시 보완' : 'A 허브 주관'}</span>` + (c.closedAt ? `<span class="s plain">${day(c.closedAt)} 종료</span>` : duePill(n));
  return dhead(`사례 ${S.caseNo(c)}`, esc(resName(c.residentId)), pills) + `<div class="db">
    ${n ? `<div class="next"><div><small>다음 조치</small><b>${n.what}</b></div><button class="b" data-a="cstep" data-s="${n.step}" data-id="${c.id}">${n.label}</button></div>` : ''}
    <ol class="track">${steps.join('')}</ol>
    ${kv([['주민', `${esc(r.name || '')}${r.dong ? ` · ${esc(r.dong)}` : ''} <button class="b t" data-a="go" data-k="people" data-id="${c.residentId}">주민 기록</button>`], ['연락처', telLink(r.phone)],
      ['담당', `${esc(stTag(caseStaff(c)))} <button class="b t" data-a="assign" data-k="cases" data-id="${c.id}">변경</button>`], B && c.owner ? ['책임', `${esc(c.owner)} (기존 담당자)`] : null,
      c.support ? ['지원', `${esc(c.support)}${c.provider ? ` · ${c.agencyId && S.agency(c.agencyId) ? `<button class="b t" data-a="go" data-k="agencies" data-id="${c.agencyId}">${esc(c.provider)}</button>` : esc(c.provider)}` : ''}`] : null,
      c.firstServiceAt ? ['첫 제공일', S.fmtShort(c.firstServiceAt)] : null,
      (c.tries || []).length ? ['의뢰 이력', (c.tries || []).map(x => `${day(x.at)} ${esc(x.provider || '(제공처 없음)')} · ${TRY_WORD[x.status] || esc(x.status)}${x.note ? ` · ${esc(x.note)}` : ''}`).join('<br>')] : null,
      B && (c.agreeAt || c.own) ? ['책임자 회신', `${c.own ? `<span class="s ${OCLS[c.own.status]}">${S.OWN_WORD[c.own.status]}</span> <span>${day(c.own.at)}${c.own.note ? ` · ${esc(c.own.note)}` : ''}</span>` : '<span class="muted">링크 미발송</span>'}${c.agreeAt && !c.closedAt ? ` <button class="b t" data-a="olink" data-id="${c.id}">${c.own ? '회신 링크' : '회신 링크 만들기'}</button>` : ''}`] : null,
      !B && c.resAsk ? ['주민 도착 응답', c.resAsk.answer === 'yes' ? `받았어요 · ${day(c.resAsk.answeredAt)}` : c.resAsk.answer === 'no' ? `<span class="s amber">아직이요</span> ${day(c.resAsk.answeredAt)}` : `<span class="muted">${day(c.resAsk.at)} 앱으로 질문 · 응답 대기</span>`] : null,
      canLink || p ? ['제공처 회신', `${p ? `<span class="s ${PCLS[p.status]}">${S.PROV_WORD[p.status]}</span> <span>${day(p.at)}${p.note ? ` · ${esc(p.note)}` : ''}</span>` : '<span class="muted">링크 미발송</span>'}${canLink ? ` <button class="b t" data-a="plink" data-id="${c.id}">${p ? '회신 링크' : '회신 링크 만들기'}</button>` : ''}`] : null,
      c.followNote ? ['이어 묻기', esc(c.followNote)] : null])}
    <div class="dact">${n && n.miss ? `<button class="b q" data-a="cstep" data-s="close" data-id="${c.id}">미확보로 종료</button>` : ''}<button class="b q" data-a="cnote" data-id="${c.id}">메모</button><button class="b q" data-a="print" data-v="case" data-id="${c.id}">${icon('file', 16, 2)}기록지 인쇄</button>${lastStep(c) ? `<button class="b t" data-a="cundo" data-id="${c.id}">${lastStep(c)[1]} 취소</button>` : ''}</div>
    <h3>처리 기록</h3>${tl(caseLog(c))}
  </div>`;
}
// 가장 최근에 기록한 단계(잘못 기록했을 때 되돌리는 대상)
function lastStep(c) {
  const B = c.branch === 'B';
  if (c.closedAt) return ['close', '종료'];
  if (c.arrivedAt) return ['arrive', '도착 확인'];
  if (c.agreeAt) return ['agree', B ? '결과 회신' : '지원 합의'];
  if (B && c.visitAt) return ['visit', '공동방문'];
  if (!B && c.followAt) return ['follow', '이어 묻기'];
  return null;
}
function undoStep(c, why) {
  const ls = lastStep(c); if (!ls) return;
  const k = ls[0];
  if (k === 'close') c.closedAt = null;
  if (k === 'arrive') c.arrivedAt = null;
  if (k === 'agree') { c.agreeAt = null; c.providerMissing = false; c.firstServiceAt = null; c.prov = null; c.own = null; c.resAsk = null; }
  if (k === 'visit') { c.visitAt = null; c.followAt = null; }
  if (k === 'follow') { c.followAt = null; c.followNote = ''; }
  logCase(c, `기록 취소: ${ls[1]}${why ? ' · ' + why : ''}`);
}
function newCaseSheet(preset = {}) {
  const s = S.get();
  const pr = S.resident(preset.residentId) || s.residents[0]; const pc = (pr && pr.care) || {};
  if (!preset.branch && pc.mode === 'B' && !pc.endedAt) preset = Object.assign({}, preset, { branch: 'B', owner: pc.owner });
  sheet(`<h3>새 사례 열기</h3>
    <div class="formgrid">
      <div class="field"><label for="n-res">주민</label><select id="n-res">${s.residents.map(r => `<option value="${r.id}" ${preset.residentId === r.id ? 'selected' : ''}>${esc(r.name)}${r.age ? ` (${r.age})` : ''} · ${esc(r.dong)}</option>`).join('')}</select></div>
      <div class="field"><label for="n-br">갈래</label><select id="n-br"><option value="A">A 허브 주관</option><option value="B" ${preset.branch === 'B' ? 'selected' : ''}>B 한시 보완</option></select></div>
      <div class="field"><label for="n-sig">신호</label><select id="n-sig">${SIGNALS.map(x => `<option ${x === preset.signal ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      <div class="field"><label for="n-at">신호 시각</label><input id="n-at" type="datetime-local" value="${toInput(preset.at || S.now())}"></div>
      <div class="field full"><label for="n-owner">기존 담당자 (B 갈래)</label><input id="n-owner" value="${esc(preset.owner || '')}" placeholder="예: ○○동 행정복지센터 김○○"></div>
      <div class="field full"><label for="n-memo">메모</label><textarea id="n-memo" rows="2">${esc(preset.memo || '')}</textarea></div>
    </div>${btns('사례 열기', 'data-a="newCaseSave"')}`);
}
function stepSheet(id, step) {
  const c = S.get().cases.find(x => x.id === id); const B = c.branch === 'B';
  let body = '';
  if (step === 'follow') body = `<h3>이어 묻기 기록</h3>
    <div class="field"><label for="s-at">언제</label><input id="s-at" type="datetime-local" value="${toInput(S.now())}"></div>
    <div class="field"><label for="s-note">확인한 내용</label><textarea id="s-note" rows="3" placeholder="예: 전화로 “괜찮다” → “식사는요?” “이틀째 못 먹었어요”"></textarea></div>`;
  if (step === 'visit') body = `<h3>공동방문 기록</h3>
    <div class="field"><label for="s-at">방문 시각</label><input id="s-at" type="datetime-local" value="${toInput(S.now())}"></div>
    <div class="field"><label for="s-note">방문 결과</label><textarea id="s-note" rows="3" placeholder="예: 진료 연결, 식사 전달 방법 정함"></textarea></div>`;
  if (step === 'agree') {
    const ags = S.get().agencies.filter(a => a.active !== false); const retry = c.providerMissing || (c.prov && c.prov.status === 'declined');
    const tried = new Set([...(c.tries || []).map(x => x.provider), retry ? c.provider : ''].filter(Boolean));
    const curAg = retry ? '' : (c.agencyId || (S.agencyByName(c.provider) || {}).id || (c.provider ? '_' : ''));
    const opt = (a) => `<option value="${a.id}" ${a.id === curAg ? 'selected' : ''}>${esc(a.name)}${tried.has(a.name) ? ' (이전 의뢰)' : ''}</option>`;
    body = `<h3>${B ? '결과·제공 예정일 회신' : retry ? '제공처 다시 찾기' : '지원 합의 기록'}</h3>
    ${tried.size ? `<p class="muted">이전 의뢰: ${[...(c.tries || []).map(x => `${esc(x.provider)} (${TRY_WORD[x.status] || x.status})`), retry && c.provider ? `${esc(c.provider)} (${c.prov && c.prov.status === 'declined' ? '제공 어려움' : '미확보'})` : ''].filter(Boolean).join(', ')}</p>` : ''}
    <div class="formgrid">
      <div class="field"><label for="s-at">합의 시각</label><input id="s-at" type="datetime-local" value="${toInput(S.now())}"></div>
      <div class="field"><label for="s-sup">지원 내용</label><input id="s-sup" list="svc-list" value="${esc(c.support || '')}" placeholder="예: 밑반찬 배달 주 2회"><datalist id="svc-list">${[...new Set(ags.flatMap(a => a.services))].map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
      <div class="field"><label for="s-ag">제공처 (연계 기관)</label><select id="s-ag"><option value="">고르기</option>${S.KINDS.map(k => { const xs = ags.filter(a => a.kind === k); return xs.length ? `<optgroup label="${k}">${xs.map(opt).join('')}</optgroup>` : ''; }).join('')}<option value="_" ${curAg === '_' ? 'selected' : ''}>목록에 없음 · 직접 입력</option></select></div>
      <div class="field" id="s-prov-f" ${curAg === '_' ? '' : 'hidden'}><label for="s-prov">제공처 이름</label><input id="s-prov" value="${curAg === '_' ? esc(c.provider || '') : ''}" placeholder="예: ○○교회 나눔부"></div>
      <div class="field"><label for="s-first">첫 제공일</label><input id="s-first" type="datetime-local" value="${toInput(c.firstServiceAt || S.now() + 2 * DAY)}"></div>
    </div>
    <label class="ck"><input type="checkbox" id="s-link" checked> <span>제공처 회신 링크 만들기</span></label>
    ${B ? `<label class="ck"><input type="checkbox" id="s-own" checked> <span>기존 담당자 회신 링크 만들기 (${esc(c.owner || '기존 담당자')})</span></label>` : ''}
    <label class="ck"><input type="checkbox" id="s-miss"> <span>제공처 미확보</span></label>`;
  }
  if (step === 'arrive') body = `<h3>${B ? '도착 확인 회신 기록' : '도착 확인 기록'}</h3>${c.prov && c.prov.status === 'done' ? `<p>제공처 회신: ${day(c.prov.serviceAt || c.prov.at)} 제공</p>` : ''}${B ? `<p class="muted">${esc(c.owner || '기존 담당자')}가 전화·공문으로 알려 온 도착 확인을 대신 기록</p>` : ''}
    <div class="field"><label for="s-at">확인 시각</label><input id="s-at" type="datetime-local" value="${toInput(S.now())}"></div>
    <div class="field"><label for="s-note">확인 내용</label><input id="s-note" placeholder="예: 주민과 통화, 반찬 받은 것 확인"></div>`;
  if (step === 'close') body = `<h3>사례 종료</h3>
    <div class="field"><label for="s-note">종료 메모</label><input id="s-note"></div>`;
  sheet(body + btns('기록', `data-a="stepSave" data-id="${id}" data-s="${step}"`));
}
function linkURL(tok) { return S.EMBED ? `https://이음허브-주소/provider.html#${tok}` : new URL('provider.html#' + tok, location.href).href; }
function linkPart(title, who, word, x) {
  const url = linkURL(x.tok);
  return `<h4>${title}</h4><p><b>${esc(who)}</b> · ${word}</p>
    <div class="linkbox"><span>${esc(url)}</span><button class="b q" data-a="copy" data-v="${esc(url)}">복사</button><button class="b q" data-a="openProv" data-tok="${x.tok}">화면 열어 보기</button></div>
    ${x.log.length ? `<ul class="logl" style="margin-top:8px">${x.log.map(l => `<li>${S.fmtShort(l.at)} · ${esc(l.text)}</li>`).join('')}</ul>` : ''}`;
}
function plinkSheet(id, which) {
  const c = S.get().cases.find(x => x.id === id);
  if (which === 'prov' && !c.prov && c.provider && !c.providerMissing) S.update(() => { S.provSend(c); logCase(c, '제공처 회신 링크 만듦'); });
  if (which === 'own' && !c.own) S.update(() => { S.ownSend(c); logCase(c, '기존 담당자 회신 링크 만듦'); });
  sheet(`<h3>회신 링크 · 사례 ${S.caseNo(c)}</h3>
    ${c.prov ? linkPart('제공처 회신', c.provider, S.PROV_WORD[c.prov.status], c.prov) : ''}
    ${c.own ? linkPart('기존 담당자 회신', c.owner || '기존 담당자', S.OWN_WORD[c.own.status], c.own) : ''}
    ${btns('', '', '닫기')}`);
}

// ---------- 주민 ----------
const lastTwoMiss = (r) => { const m = r.meals || []; return m.length >= 2 && !m[m.length - 1].ok && !m[m.length - 2].ok; };
const appStat = (r) => { const ck = r.check || {};
  return !r.usesApp ? { o: 5, h: '<span class="s plain">앱 없음</span>' } : !r.consents.checkin ? { o: 4, h: '<span class="s plain">안부 알림 끔</span>' }
    : { o: ck.stage >= 4 ? 0 : ck.stage >= 3 ? 1 : 3, h: `<span class="s ${ck.stage >= 4 ? 'red' : ck.stage >= 3 ? 'amber' : 'green'}">${STAGE_WORD[ck.stage || 0]}</span>` }; };
const mealDots = (r, n = 6) => { const meals = (r.meals || []).slice(-n); return meals.length ? `<span class="meals" role="img" aria-label="최근 ${meals.length}회 중 ${meals.filter(m => m.ok).length}회 참석">${meals.map(m => `<i class="${m.ok ? '' : 'x'}" title="${S.fmtShort(m.at)} ${m.ok ? '참석' : '결석'}"></i>`).join('')}</span>` : '<span class="muted">–</span>'; };
function careCell(r) {
  const d = S.careDue(r); const c = r.care || {};
  if (!c.mode) return '<span class="s amber">확인 필요</span>';
  if (c.endedAt) return `<span class="s plain">${c.end && c.end.kind === 'handover' ? '이관' : '종결'}</span><small>${day(c.endedAt)}</small>`;
  if (c.mode === 'B') return '<span class="s plain">B 기존 담당</span>';
  const t = S.now(); const rv = d.reviewDue - t < 14 * DAY, mo = d.monthDue - t < 3 * DAY;
  return `<span class="s ${d.reviewDue < t || d.monthDue < t ? 'red' : rv || mo ? 'amber' : 'plain'}">A ${Math.floor((t - c.since) / (30 * DAY)) + 1}개월차</span><small>${rv ? `재평가 ${day(d.reviewDue)}` : `점검 ${day(d.monthDue)}`}</small>`;
}
function careRow(r) {
  const c = r.care || {}; const d = S.careDue(r);
  if (!c.mode) return ['허브 관리', `<span class="s amber">확인 필요</span> <button class="b t" data-a="careSet" data-r="${r.id}">정하기</button>`];
  if (c.endedAt) return ['허브 관리', `${esc(S.careLabel(r))} · ${day(c.endedAt)}${c.end && c.end.note ? ` · ${esc(c.end.note)}` : ''} <button class="b t" data-a="careSet" data-r="${r.id}">다시 맡기</button>`];
  if (c.mode === 'B') return ['허브 관리', `B 기존 담당자 · ${esc(c.owner || '')} <button class="b t" data-a="careSet" data-r="${r.id}">변경</button>`];
  return ['허브 관리', `A 허브 주관 · ${day(c.since)}부터<br>재평가 ${day(d.reviewDue)} · ${leftWord(d.reviewDue - S.now())}<br>월 점검 ${d.lastCheck ? `최근 ${day(d.lastCheck)}` : '기록 없음'} · 다음 ${day(d.monthDue)} ${duePill({ due: d.monthDue })}
    <span class="inline"><button class="b t" data-a="mcheck" data-r="${r.id}">점검 기록</button><button class="b t" data-a="review" data-r="${r.id}">재평가·이관</button><button class="b t" data-a="careSet" data-r="${r.id}">변경</button></span>`];
}
function peopleRows() {
  const s = S.get();
  let rs = s.residents.filter(r => hit('people', r.name, r.nick, r.dong, r.phone, (r.notes || []).join(' '), r.via));
  rs = sorted('people', rs, { care: r => S.careLabel(r), name: r => r.name, dong: r => r.dong || '', via: r => r.via === 'app' ? '앱' : r.via, stat: r => appStat(r).o, last: r => r.usesApp && r.check ? r.check.lastReplyAt : 0, staff: r => stTag(r.consents.contactStaffId) });
  return rs.map(r => {
    const openCase = s.cases.find(c => c.residentId === r.id && !c.closedAt); const miss2 = lastTwoMiss(r);
    return `<tr ${rowAttr('people', r.id)}>
      <td class="c1"><button class="lnk" data-a="sel" data-k="people" data-id="${r.id}" aria-expanded="${sel.people === r.id}">${esc(r.name)}${r.age ? ` (${r.age})` : ''}</button><small class="mo">${esc(r.dong)}</small></td>
      <td class="hm">${esc(r.dong)}</td>
      <td class="hm hd hn">${r.via === 'app' ? '앱 가입' : esc(r.via) + ' 등록'}</td>
      <td class="hm hd hn">${careCell(r)}</td>
      <td class="c2">${appStat(r).h}</td>
      <td class="hm hd hn num">${r.usesApp && r.consents.checkin && r.check ? S.fmtAgo(r.check.lastReplyAt) : '<span class="muted">–</span>'}</td>
      <td class="cf nw ${(r.meals || []).length ? '' : 'hm'}">${mealDots(r)}${miss2 ? '<small class="warn">2회 연속 결석</small>' : ''}</td>
      <td class="hm hd hn"><span class="yn ${r.consents.phoneCheck ? '' : 'no'}">전화 ${r.consents.phoneCheck ? '동의' : '미동의'}</span> · <span class="yn ${r.consents.safetyAlert ? '' : 'no'}">안전 ${r.consents.safetyAlert ? '동의' : '미동의'}</span></td>
      <td class="cf ${openCase || miss2 ? '' : 'hm'}">${openCase ? `<button class="b t" data-a="go" data-k="cases" data-id="${openCase.id}">사례 ${S.caseNo(openCase)}</button>` : miss2 ? `<button class="b o sm" data-a="mealSignal" data-r="${r.id}">사례 열기</button>` : '<span class="muted">–</span>'}</td></tr>`;
  }).join('') || `<tr><td colspan="9" class="cf">${s.residents.length ? noHit('people') : '<div class="empty">등록된 주민 없음</div>'}</td></tr>`;
}
function peopleView() {
  const s = S.get();
  if (sel.people && !S.resident(sel.people)) sel.people = null;
  const table = `<div class="panel tscroll"><table class="dt"><thead><tr>${th('people', 'name', '주민')}${th('people', 'dong', '동네', 'hm')}${th('people', 'via', '등록', 'hm hd hn')}${th('people', 'care', '허브 관리', 'hm hd hn')}${th('people', 'stat', '이음이 안부')}${th('people', 'last', '마지막 응답', 'hm hd hn')}${tp('함께 밥상')}${tp('동의', 'hm hd hn')}${tp('사례')}</tr></thead><tbody id="list">${peopleRows()}</tbody></table></div>`;
  return `<div class="wrap wide">${ph('주민', `등록 ${s.residents.length}명`, searchBox('people', '이름·동네·연락처 검색') + `<button class="b q" data-a="print" data-v="people">${icon('file', 16, 2)}명단 인쇄</button><button class="b" data-a="register">${icon('plus', 16, 2.4)}주민 등록</button>`)}<section class="sec">${md(table, sel.people ? personDetail(sel.people) : '', '주민 상세')}</section>
  ${s.requests.length ? `<section class="sec"><div class="sech"><h2>주민이 원하는 새 모임 <span class="n">${s.requests.length}건</span></h2></div><div class="panel"><ul class="mini">${s.requests.map(x => `<li><div><b>${esc(x.interest)}</b><small>${esc(x.dong)} · ${S.fmtShort(x.at)}</small></div></li>`).join('')}</ul></div></section>` : ''}
  </div>`;
}
const LISTS = { alerts: alertsList, cases: casesList, people: peopleRows, agencies: () => agencyRows(), groups: groupRows };
function personLog(r) {
  const s = S.get(); const xs = [{ at: r.joinedAt, by: r.via === 'app' ? '주민' : '담당자', text: `등록 · ${r.via === 'app' ? '앱 가입' : r.via}` }];
  s.alerts.filter(a => a.residentId === r.id).forEach(a => (a.log || []).forEach(l => xs.push(Object.assign({}, l, { ref: (TYPE[a.type] || ['요청'])[0] }))));
  s.cases.filter(c => c.residentId === r.id).forEach(c => caseLog(c).forEach(l => xs.push(Object.assign({}, l, { ref: '사례 ' + S.caseNo(c) }))));
  (r.meals || []).forEach(m => xs.push({ at: m.at, by: m.by || '담당자', text: `함께 밥상 ${m.ok ? '참석' : '결석'}` }));
  (r.log || []).forEach(l => xs.push(l));
  ((r.care || {}).checks || []).forEach(x => { if (!(r.log || []).some(l => l.at === x.at && /^월 점검/.test(l.text))) xs.push({ at: x.at, by: x.by || '담당자', text: '월 점검' + (x.note ? ': ' + x.note : '') }); });
  return xs;
}
function personDetail(rid) {
  const s = S.get(); const r = S.resident(rid); if (!r) return '';
  const st = S.staffById(r.consents.contactStaffId) || {}; const ck = r.check || {};
  const oc = s.cases.find(c => c.residentId === r.id && !c.closedAt);
  const inv = r.invite && !r.invite.usedAt;
  const gs = r.signups.filter(x => x.status === 'joined').map(x => { const g = s.groups.find(y => y.id === x.groupId); return g ? `${esc(g.title)} (참석 ${x.attended.length}회)` : ''; }).filter(Boolean);
  return dhead(`${esc(r.dong)} · ${r.via === 'app' ? '앱 가입' : esc(r.via) + ' 등록'} ${day(r.joinedAt)}`, `${esc(r.name)}${r.age ? ` (${r.age})` : ''}`, appStat(r).h + (lastTwoMiss(r) ? '<span class="s red">밥상 2회 연속 결석</span>' : '')) + `<div class="db">
    ${kv([['연락처', telLink(r.phone)], ['지정 담당', esc(st.name || '미지정')], careRow(r),
      ['앱', r.usesApp ? `사용 중${r.consents.checkin ? ` · 안부 ${esc(r.consents.checkinTime || '')}` : ' · 안부 알림 끔'}` : `미사용${inv ? ` · 초대 코드 <code>${r.invite.code.slice(0, 3)} ${r.invite.code.slice(3)}</code>` : ''} <button class="b t" data-a="invite" data-r="${r.id}">초대 코드</button>`],
      r.usesApp && r.consents.checkin ? ['마지막 응답', `${S.fmtShort(ck.lastReplyAt)} · ${S.fmtAgo(ck.lastReplyAt)}`] : null,
      ['동의', `<span class="yn ${r.consents.phoneCheck ? '' : 'no'}">전화 확인 ${r.consents.phoneCheck ? '동의' : '미동의'}</span> · <span class="yn ${r.consents.safetyAlert ? '' : 'no'}">안전 알림 ${r.consents.safetyAlert ? '동의' : '미동의'}</span>`],
      ['함께 밥상', `${mealDots(r, 8)} <button class="b t" data-a="meal" data-r="${r.id}" data-ok="1">참석 기록</button><button class="b t" data-a="meal" data-r="${r.id}" data-ok="0">결석 기록</button>`],
      gs.length ? ['모임', gs.join('<br>')] : null, r.interests.length ? ['관심사', r.interests.map(esc).join(', ')] : null,
      ['진행 사례', oc ? `<button class="b t" data-a="go" data-k="cases" data-id="${oc.id}">사례 ${S.caseNo(oc)} · ${stageOf(oc).label}</button>` : '<span class="muted">없음</span>'],
      ['메모', (r.notes || []).length ? (r.notes || []).map(esc).join('<br>') : '<span class="muted">없음</span>']])}
    <div class="dact"><button class="b q" data-a="pnoteAdd" data-r="${r.id}">메모 추가</button><button class="b q" data-a="obsAdd" data-r="${r.id}">관찰 기록 · 사례 열기</button><button class="b q" data-a="sensor" data-r="${r.id}">센서 무활동 · 사례 열기</button><button class="b q" data-a="pedit" data-r="${r.id}">정보 수정</button><button class="b t danger" data-a="pdel" data-r="${r.id}">삭제</button></div>
    <h3>기록</h3>${tl(personLog(r), 20)}
  </div>`;
}
const DONGS = ['○○동', '△△동', '□□동'];
function personEditSheet(rid) {
  const s = S.get(); const r = S.resident(rid); const dongs = DONGS.includes(r.dong) || !r.dong ? DONGS : [r.dong, ...DONGS];
  sheet(`<h3>정보 수정 · ${esc(r.name)}</h3>
    <div class="formgrid">
      <div class="field"><label for="e-name">이름(호칭)</label><input id="e-name" value="${esc(r.name)}"></div>
      <div class="field"><label for="e-age">나이</label><input id="e-age" type="number" min="19" max="110" value="${r.age || ''}"></div>
      <div class="field"><label for="e-dong">동네</label><select id="e-dong">${dongs.map(d => `<option ${d === r.dong ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></div>
      <div class="field"><label for="e-phone">연락처</label><input id="e-phone" type="tel" value="${esc(r.phone || '')}" placeholder="010-0000-0000"></div>
      <div class="field full"><label for="e-staff">지정 담당</label><select id="e-staff">${s.staff.map(x => `<option value="${x.id}" ${x.id === r.consents.contactStaffId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
    </div>
    <label class="ck"><input type="checkbox" id="e-phonecheck" ${r.consents.phoneCheck ? 'checked' : ''}> <span>전화 확인 동의</span></label>
    <label class="ck"><input type="checkbox" id="e-safety" ${r.consents.safetyAlert ? 'checked' : ''}> <span>안전 알림 동의</span></label>
    ${btns('저장', `data-a="peditSave" data-r="${rid}"`)}`);
}
function assignSheet(k, id) {
  const s = S.get(); const x = (k === 'alerts' ? s.alerts : s.cases).find(y => y.id === id); const cur = k === 'alerts' ? x.staffId : caseStaff(x);
  sheet(`<h3>담당 변경</h3>
    <div class="field"><label for="as-st">담당</label><select id="as-st">${s.staff.map(y => `<option value="${y.id}" ${y.id === cur ? 'selected' : ''}>${esc(y.name)}</option>`).join('')}</select></div>
    <div class="field"><label for="as-why">사유</label><input id="as-why" placeholder="예: 휴가, 담당 구역 조정"></div>
    ${btns('변경', `data-a="assignSave" data-k="${k}" data-id="${id}"`)}`, true);
}
function inviteSheet(rid) {
  let r = S.resident(rid);
  if (!r.invite || r.invite.usedAt) S.update(s => { S.makeInvite(s, S.resident(rid)); });
  r = S.resident(rid); const c = r.invite.code;
  sheet(`<h3>초대 코드 · ${esc(r.name)}</h3>
    <div class="codebox"><span class="codebig">${c.slice(0, 3)} ${c.slice(3)}</span><small>${S.fmtShort(r.invite.at)} 발급 · 1회용</small></div>
    ${btns('', '', '닫기')}`, true);
}
function registerSheet() {
  const s = S.get();
  sheet(`<h3>주민 등록</h3>
    <div class="formgrid">
      <div class="field"><label for="g-name">이름(호칭)</label><input id="g-name"></div>
      <div class="field"><label for="g-age">나이</label><input id="g-age" type="number" min="19" max="110" value="58"></div>
      <div class="field"><label for="g-dong">동네</label><select id="g-dong"><option>○○동</option><option>△△동</option><option>□□동</option></select></div>
      <div class="field"><label for="g-phone">연락처</label><input id="g-phone" type="tel" placeholder="010-0000-0000"></div>
      <div class="field full"><label for="g-staff">지정 담당</label><select id="g-staff">${s.staff.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="g-mode">기존 담당자</label><select id="g-mode"><option value="A">없음 → A 허브 주관 (6개월)</option><option value="B">있음 → B 한시 보완</option></select></div>
      <div class="field" id="g-owner-f" hidden><label for="g-owner">기존 담당자 이름·소속</label><input id="g-owner" placeholder="예: ○○동 행정복지센터 김○○"></div>
    </div>
    <label class="ck"><input type="checkbox" id="g-app" checked> <span>앱 초대 코드 발급</span></label>
    <label class="ck"><input type="checkbox" id="g-phonecheck"> <span>전화 확인 동의</span></label>
    <label class="ck"><input type="checkbox" id="g-safety"> <span>안전 알림 동의</span></label>
    <label class="ck"><input type="checkbox" id="g-ai"> <span>타 기관 정기 안부전화 수신 중 (이음이 안부 알림 끔)</span></label>
    <div class="field"><label for="g-memo">메모</label><input id="g-memo" placeholder="예: 당뇨, 원룸 독거"></div>
    ${btns('등록', 'data-a="registerSave"')}`);
}

// 허브 관리: 월 1회 점검 · 6개월 재평가(이관·연장·종결) · 방식 정하기
function mcheckSheet(rid) {
  const r = S.resident(rid);
  sheet(`<h3>월 1회 점검 · ${esc(r.name)}</h3>
    <div class="formgrid">
      <div class="field"><label for="mc-at">점검 시각</label><input id="mc-at" type="datetime-local" value="${toInput(S.now())}"></div>
      <div class="field"><label for="mc-how">방법</label><select id="mc-how"><option>전화</option><option>방문</option><option>함께 밥상에서 만남</option><option>앱 대화 확인</option></select></div>
      <div class="field full"><label for="mc-note">확인한 내용</label><input id="mc-note" placeholder="예: 식사·약 복용 괜찮음, 반찬 배달 계속 받는 중"></div>
    </div>${btns('기록', `data-a="mcheckSave" data-r="${rid}"`)}`, true);
}
function reviewSheet(rid) {
  const s = S.get(); const r = S.resident(rid); const d = S.careDue(r) || {};
  const open = s.cases.filter(c => c.residentId === rid && !c.closedAt);
  sheet(`<h3>6개월 재평가 · ${esc(r.name)}</h3><p>${d.reviewDue ? `재평가 기한 ${day(d.reviewDue)} · ` : ''}월 점검 ${((r.care || {}).checks || []).length}회${open.length ? ` · 진행 중 사례 ${open.length}건 (도착 확인 뒤 이관 권장)` : ''}</p>
    <div class="field"><label for="rv-res">결과</label><select id="rv-res"><option value="handover">이관 · 다른 기관이 이어서 맡음</option><option value="extend">연장 · 3개월 더 허브 주관</option><option value="end">종결 · 더 필요한 지원 없음</option></select></div>
    <div class="field" id="rv-to-f"><label for="rv-to">이관 기관</label><select id="rv-to">${s.agencies.filter(a => a.active !== false).map(a => `<option ${a.id === 'ag5' ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}<option value="_">목록에 없음 · 직접 입력</option></select></div>
    <div class="field" id="rv-other-f" hidden><label for="rv-other">이관 기관 이름</label><input id="rv-other"></div>
    <div class="field"><label for="rv-note">재평가 메모</label><textarea id="rv-note" rows="2" placeholder="예: 반찬 배달·방문건강관리 정착 · 동 맞춤형복지팀 통합돌봄 계획으로 이관"></textarea></div>
    ${btns('기록', `data-a="reviewSave" data-r="${rid}"`)}`);
}
function careSetSheet(rid) {
  const r = S.resident(rid); const c = r.care || {};
  sheet(`<h3>허브 관리 방식 · ${esc(r.name)}</h3>
    <div class="field"><label for="cs-mode">기존 담당자</label><select id="cs-mode"><option value="A" ${c.mode !== 'B' ? 'selected' : ''}>없음 → A 허브 주관 (월 1회 점검 · 6개월 재평가)</option><option value="B" ${c.mode === 'B' ? 'selected' : ''}>있음 → B 한시 보완 (책임은 기존 담당자)</option></select></div>
    <div class="field" id="cs-owner-f" ${c.mode === 'B' ? '' : 'hidden'}><label for="cs-owner">기존 담당자 이름·소속</label><input id="cs-owner" value="${esc(c.owner || '')}" placeholder="예: ○○동 행정복지센터 김○○"></div>
    <div class="field"><label for="cs-since">시작일</label><input id="cs-since" type="date" value="${toInput(c.endedAt || !c.since ? S.now() : c.since).slice(0, 10)}"></div>
    ${btns('저장', `data-a="careSetSave" data-r="${rid}"`)}`, true);
}

// ---------- 연계 기관 ----------
function agStats(a) {
  const cs = S.get().cases;
  const cur = cs.filter(c => c.agencyId === a.id || (!c.agencyId && c.provider === a.name));
  const tries = cs.flatMap(c => (c.tries || []).filter(x => x.agencyId === a.id || x.provider === a.name).map(x => Object.assign({ c }, x)));
  const live = cur.filter(c => !c.providerMissing || (c.prov && c.prov.status === 'declined'));
  const declined = tries.filter(x => x.status === 'declined').length + cur.filter(c => c.prov && c.prov.status === 'declined').length;
  return { cur, tries, total: live.length + tries.length, open: cur.filter(c => !c.closedAt && !(c.prov && c.prov.status === 'declined')).length, arrived: cur.filter(c => c.arrivedAt).length, declined };
}
function agencyRows() {
  const s = S.get();
  let as = s.agencies.filter(a => hit('agencies', a.name, a.kind, a.contact, a.phone, (a.services || []).join(' '), a.note));
  as = sorted('agencies', as, { name: a => a.name, kind: a => S.KINDS.indexOf(a.kind), n: a => agStats(a).open, dec: a => agStats(a).declined });
  return as.map(a => { const st = agStats(a); return `<tr ${rowAttr('agencies', a.id).replace('class="', `class="${a.active === false ? 'done ' : ''}`)}>
      <td class="c1"><button class="lnk" data-a="sel" data-k="agencies" data-id="${a.id}" aria-expanded="${sel.agencies === a.id}">${esc(a.name)}</button><small>${esc(a.kind)}</small></td>
      <td class="cf hd hn">${dots((a.services || []).map(esc).join(' · '))}</td>
      <td class="hm hd nw">${telLink(a.phone)}</td>
      <td class="c2 num">${st.open}건<small>누적 ${st.total}건</small></td>
      <td class="hm hd hn num">${st.arrived}건</td>
      <td class="hm hd hn num">${st.declined ? `<span class="s amber">${st.declined}건</span>` : '0건'}</td>
      <td class="cf">${a.active === false ? '<span class="s plain">의뢰 중지</span>' : '<span class="s green">의뢰 가능</span>'}</td></tr>`; }).join('') || `<tr><td colspan="7" class="cf">${noHit('agencies')}</td></tr>`;
}
function agenciesView() {
  const s = S.get();
  if (sel.agencies && !s.agencies.some(a => a.id === sel.agencies)) sel.agencies = null;
  const table = `<div class="panel tscroll"><table class="dt"><thead><tr>${th('agencies', 'name', '기관')}${tp('서비스', 'hd hn')}${tp('연락처', 'hm hd')}${th('agencies', 'n', '진행 중')}${tp('도착', 'hm hd hn')}${th('agencies', 'dec', '거절', 'hm hd hn')}${tp('상태')}</tr></thead><tbody id="list">${agencyRows()}</tbody></table></div>`;
  return `<div class="wrap wide">${ph('연계 기관', `의뢰 가능 ${s.agencies.filter(a => a.active !== false).length}곳`, searchBox('agencies', '기관·서비스 검색') + `<button class="b" data-a="agNew">${icon('plus', 16, 2.4)}기관 추가</button>`)}<section class="sec">${md(table, sel.agencies ? agencyDetail(sel.agencies) : '', '기관 상세')}</section></div>`;
}
function agencyDetail(id) {
  const a = S.get().agencies.find(x => x.id === id); if (!a) return '';
  const st = agStats(a);
  const rows = [...st.cur.map(c => ({ c, at: c.agreeAt || c.signalAt, w: c.prov && c.prov.status === 'declined' ? '제공 어려움' : c.closedAt ? '종료' : c.arrivedAt ? '도착 확인' : c.prov ? S.PROV_WORD[c.prov.status] : '합의' })), ...st.tries.map(x => ({ c: x.c, at: x.at, w: TRY_WORD[x.status] || x.status, note: x.note }))].sort((x, y) => y.at - x.at);
  return dhead(esc(a.kind), esc(a.name), a.active === false ? '<span class="s plain">의뢰 중지</span>' : '<span class="s green">의뢰 가능</span>') + `<div class="db">
    ${kv([['서비스', (a.services || []).map(esc).join('<br>')], ['담당 부서', esc(a.contact || '-')], ['연락처', telLink(a.phone)], a.note ? ['메모', esc(a.note)] : null,
      ['의뢰', `진행 중 ${st.open}건 · 도착 확인 ${st.arrived}건 · 제공 어려움 ${st.declined}건`]])}
    <div class="dact"><button class="b q" data-a="agEdit" data-id="${a.id}">정보 수정</button><button class="b t" data-a="agToggle" data-id="${a.id}">${a.active === false ? '의뢰 재개' : '의뢰 중지'}</button></div>
    <h3>의뢰 사례</h3>${rows.length ? `<ul class="mini">${rows.map(x => `<li><div><button class="b t" style="height:auto;padding:0" data-a="go" data-k="cases" data-id="${x.c.id}">사례 ${S.caseNo(x.c)} · ${esc(resName(x.c.residentId))}</button><small>${day(x.at)} · ${esc(x.c.support || '')}${x.note ? ' · ' + esc(x.note) : ''}</small></div><span>${esc(x.w)}</span></li>`).join('')}</ul>` : '<p class="none">의뢰 기록 없음</p>'}
  </div>`;
}
function agencySheet(a) {
  const e = a || {};
  sheet(`<h3>${a ? '기관 정보 수정' : '연계 기관 추가'}</h3>
    <div class="formgrid">
      <div class="field full"><label for="ag-name">기관 이름</label><input id="ag-name" value="${esc(e.name || '')}"></div>
      <div class="field"><label for="ag-kind">분야</label><select id="ag-kind">${S.KINDS.map(k => `<option ${k === e.kind ? 'selected' : ''}>${k}</option>`).join('')}</select></div>
      <div class="field"><label for="ag-contact">담당 부서</label><input id="ag-contact" value="${esc(e.contact || '')}"></div>
      <div class="field"><label for="ag-phone">연락처</label><input id="ag-phone" type="tel" value="${esc(e.phone || '')}"></div>
      <div class="field full"><label for="ag-svc">서비스 (쉼표로 구분)</label><input id="ag-svc" value="${esc((e.services || []).join(', '))}" placeholder="예: 밑반찬 배달 주 2회, 도시락 배달"></div>
      <div class="field full"><label for="ag-note">메모</label><input id="ag-note" value="${esc(e.note || '')}" placeholder="예: 정원이 차면 대기"></div>
    </div>${btns(a ? '저장' : '추가', `data-a="agSave"${a ? ` data-id="${a.id}"` : ''}`)}`);
}

// ---------- 소모임 ----------
function groupLastPast(g) { const t = S.now(); const last = S.nextSession(g, t - 7 * DAY); return last <= t ? last : last - 7 * DAY; }
function rsvpCount(g) {
  const o = { y: [], n: [], u: [] };
  groupApp(g).forEach(r => { const rs = G.rsvpOf(r.signups.find(x => x.groupId === g.id && x.status === 'joined'), g); (rs ? (rs.yes ? o.y : o.n) : o.u).push(`${esc(r.name)}${rs && rs.why ? `(${esc(rs.why)})` : ''}`); });
  return { y: o.y.length, n: o.n.length, u: o.u.length, o };
}
function gchatLog(g) {
  const t = S.now(); const vis = G.shown(g, t); const open = new Set(G.openQuestions(g, t).map(c => c.id));
  if (!vis.length) return '<p class="none">아직 글 없음</p>';
  return `<ul class="glog">${vis.slice(-8).reverse().map(c => { const r = c.rid && S.resident(c.rid);
    return `<li class="${open.has(c.id) ? 'q' : ''}"><div class="gh"><b>${r ? `${esc(r.name)} <small>(${esc(c.who)})</small>` : esc(c.who)}</b>${c.auto ? '<span class="s plain">자동</span>' : ''}${c.bot && !c.auto ? '<span class="s plain">예시 이웃</span>' : ''}<small>${S.fmtAgo(c.at)}</small></div><p>${esc(c.text)}</p>${open.has(c.id) ? `<button class="b o sm" data-a="gMsg" data-g="${g.id}" data-q="${c.id}">답하기</button>` : ''}</li>`; }).join('')}</ul>`;
}
const groupApp = (g) => S.get().residents.filter(r => r.signups.some(x => x.groupId === g.id && x.status === 'joined'));
const groupStat = (g) => g.open === false ? '<span class="s plain">모집 멈춤</span>' : g.members >= g.max ? '<span class="s amber">정원 마감</span>' : '<span class="s green">모집 중</span>';
function groupRows() {
  const s = S.get(); const t = S.now();
  const gs = sorted('groups', s.groups, { title: g => g.title, when: g => S.nextSession(g, t), place: g => g.place, n: g => g.members / (g.max || 1), host: g => g.host || '', stat: g => g.open === false ? 2 : g.members >= g.max ? 1 : 0 });
  return gs.map(g => `<tr ${rowAttr('groups', g.id)}>
      <td class="c1"><button class="lnk" data-a="sel" data-k="groups" data-id="${g.id}" aria-expanded="${sel.groups === g.id}">${esc(g.title)}</button><small class="mo">${S.groupWhenLabel(g)} · ${esc(g.place)}</small></td>
      <td class="hm nw ho">${S.groupWhenLabel(g)}</td>
      <td class="hm nw num">${S.fmtShort(S.nextSession(g, t))}</td>
      <td class="hm hn ho">${esc(g.place)}</td>
      <td class="c2 num">${g.members}/${g.max}명</td>
      <td class="hm hd hn">${esc(g.cost)}</td>
      <td class="hm hd hn">${esc(g.host || '')}</td>
      <td class="cf">${groupStat(g)}</td></tr>`).join('') || '<tr><td colspan="8" class="cf"><div class="empty">등록된 모임 없음</div></td></tr>';
}
function groupDetail(id) {
  const s = S.get(); const g = s.groups.find(x => x.id === id); if (!g) return '';
  const members = groupApp(g); const lastPast = groupLastPast(g);
  return dhead(`${esc(g.interest)} · ${esc(g.host || '')}`, esc(g.title), groupStat(g)) + `<div class="db">
    ${kv([['일시', `매주 ${S.groupWhenLabel(g)}`], ['다음 모임', S.fmtShort(S.nextSession(g))], ['장소', `${esc(g.place)} · ${g.dist}km`], ['인원', `${g.members}/${g.max}명 · 앱 신청 ${members.length}명`], ['비용', esc(g.cost)], ['초보자', g.beginner ? '가능' : '불가'], g.desc ? ['안내', esc(g.desc)] : null, members.length ? ['다음 모임 응답', (() => { const c = rsvpCount(g); return `참석 ${c.y} · 쉼 ${c.n} · 미응답 ${c.u}${c.o.y.length ? `<br><small class="muted">참석 ${c.o.y.join(', ')}</small>` : ''}${c.o.n.length ? `<br><small class="muted">쉼 ${c.o.n.join(', ')}</small>` : ''}`; })()] : null])}
    <div class="dact"><button class="b q" data-a="gMsg" data-g="${g.id}">채팅방에 글쓰기</button><button class="b q" data-a="gEdit" data-g="${g.id}">정보 수정</button><button class="b t" data-a="gToggle" data-g="${g.id}">${g.open === false ? '모집 재개' : '모집 멈춤'}</button></div>
    <h3>채팅방${G.openQuestions(g).length ? ` <span class="s amber">답 대기 ${G.openQuestions(g).length}</span>` : ''}</h3>
    ${gchatLog(g)}
    <h3>${day(lastPast)} 출석</h3>
    <div class="att">${members.length ? members.map(r => { const su = r.signups.find(x => x.groupId === g.id); const on = su.attended.some(a => Math.abs(a - lastPast) < 12 * HOUR); return `<label class="ck"><input type="checkbox" data-a2="attend" data-r="${r.id}" data-g="${g.id}" data-t="${lastPast}" ${on ? 'checked' : ''}> <span>${esc(r.name)}${r.nick ? ` (${esc(r.nick)})` : ''} <small class="muted">누적 ${su.attended.length}회</small></span></label>`; }).join('') : '<p class="none">앱 신청 주민 없음</p>'}</div>
  </div>`;
}
function groupsView() {
  const s = S.get();
  if (sel.groups && !s.groups.some(g => g.id === sel.groups)) sel.groups = null;
  const table = `<div class="panel tscroll"><table class="dt"><thead><tr>${th('groups', 'title', '모임')}${th('groups', 'when', '일시', 'hm ho')}${tp('다음 모임', 'hm')}${th('groups', 'place', '장소', 'hm hn ho')}${th('groups', 'n', '인원')}${tp('비용', 'hm hd hn')}${th('groups', 'host', '운영', 'hm hd hn')}${th('groups', 'stat', '상태')}</tr></thead><tbody id="list">${groupRows()}</tbody></table></div>`;
  return `<div class="wrap wide">${ph('소모임', `운영 ${s.groups.filter(g => g.open !== false).length}개`, `<button class="b q" data-a="deskJoin">창구·전화 신청</button><button class="b" data-a="newGroup">${icon('plus', 16, 2.4)}모임 등록</button>`)}<section class="sec">${md(table, sel.groups ? groupDetail(sel.groups) : '', '모임 상세')}</section></div>`;
}
function newGroupSheet(g) {
  const e = g || {}; const v = (x, d = '') => esc(e[x] != null ? String(e[x]) : d);
  sheet(`<h3>${g ? '모임 정보 수정' : '모임 등록'}</h3>
    <div class="formgrid">
      <div class="field"><label for="m-title">모임 이름</label><input id="m-title" value="${v('title')}" placeholder="예: 동네 장기 한 판"></div>
      <div class="field"><label for="m-int">관심사</label><select id="m-int">${['당구', '걷기', '바둑·장기', '식사', '탁구', '텃밭', '노래', '낚시'].map(x => `<option ${x === e.interest ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      <div class="field"><label for="m-dow">요일</label><select id="m-dow">${['일', '월', '화', '수', '목', '금', '토'].map((x, i) => `<option value="${i}" ${i === e.dow ? 'selected' : ''}>${x}요일</option>`).join('')}</select></div>
      <div class="field"><label for="m-time">시간</label><input id="m-time" type="time" value="${v('time', '14:00')}"></div>
      <div class="field"><label for="m-place">장소</label><input id="m-place" value="${v('place')}"></div>
      <div class="field"><label for="m-dist">거리(km)</label><input id="m-dist" type="number" step="0.1" value="${v('dist', '0.5')}"></div>
      <div class="field"><label for="m-max">최대 인원</label><input id="m-max" type="number" value="${v('max', '6')}" min="2" max="10"></div>
      <div class="field"><label for="m-cost">개인 부담</label><input id="m-cost" value="${v('cost', '무료')}"></div>
      <div class="field full"><label for="m-host">운영 기관</label><input id="m-host" value="${v('host', '○○종합사회복지관')}"></div>
      <div class="field full"><label for="m-desc">안내 한 줄</label><input id="m-desc" value="${v('desc')}"></div>
    </div>
    <label class="ck"><input type="checkbox" id="m-beg" ${!g || g.beginner ? 'checked' : ''}> <span>초보자 참여 가능</span></label>
    ${btns(g ? '저장' : '등록', `data-a="newGroupSave"${g ? ` data-g="${g.id}"` : ''}`)}`);
}
const ART_FOR = { '당구': 'billiard', '걷기': 'walk', '바둑·장기': 'baduk', '식사': 'meal', '탁구': 'pingpong', '텃밭': 'garden' };

// ---------- 지표 ----------
// 최근 8주(월요일 시작) 주간 건수
function weekly(n = 8) {
  const s = S.get(); const d = new Date(S.now()); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); const w0 = d.getTime();
  const wk = Array.from({ length: n }, (_, i) => { const from = w0 - (n - 1 - i) * 7 * DAY; return { from, to: from + 7 * DAY, a: 0, c: 0, v: 0 }; });
  const put = (t, k) => { const w = wk.find(x => t >= x.from && t < x.to); if (w) w[k]++; };
  s.alerts.forEach(a => put(a.at, 'a')); s.cases.forEach(c => { put(c.signalAt, 'c'); if (c.arrivedAt) put(c.arrivedAt, 'v'); });
  return wk;
}
const wkLabel = (w) => { const d = new Date(w.from); return `${d.getMonth() + 1}/${d.getDate()}`; };
function trend(title, wk, k) {
  const max = Math.max(...wk.map(w => w[k])); const top = Math.max(2, Math.ceil(max / 2) * 2); const sum = wk.reduce((a, w) => a + w[k], 0); const last = wk.length - 1;
  return `<figure class="trend"><figcaption><b>${title}</b><span>8주 합계 ${sum}건</span></figcaption>
    <div class="plot"><div class="yg">${[top, top / 2, 0].map(v => `<i style="bottom:${v / top * 100}%"><em>${v}</em></i>`).join('')}</div>
      <div class="tbars">${wk.map((w, i) => `<div class="tbar" tabindex="0" role="img" aria-label="${wkLabel(w)} 시작 주 ${w[k]}건" data-tip="${wkLabel(w)} 시작 주${i === last ? ' (이번 주)' : ''} · ${w[k]}건">${i === last && w[k] ? `<span style="bottom:${w[k] / top * 100}%">${w[k]}</span>` : ''}<i style="height:${w[k] / top * 100}%"></i></div>`).join('')}</div></div>
    <div class="xa" aria-hidden="true">${wk.map((w, i) => `<span>${i === last ? '이번 주' : (last - i) % 2 === 0 ? wkLabel(w) : ''}</span>`).join('')}</div></figure>`;
}
function metricsView() {
  const m = S.metrics(); const s = S.get(); const wk = weekly();
  const row = (title, x, goal, desc) => {
    const p = x.pct; const bad = p != null && goal && p < goal;
    const verdict = p == null ? '<span class="s plain">자료 없음</span>' : !goal ? '<span class="s plain">관찰 지표</span>' : bad ? '<span class="s red">기준 미달</span>' : '<span class="s green">기준 충족</span>';
    return `<tr><td class="c1"><b>${title}</b></td>
      <td class="c2 num val ${bad ? 'bad' : ''}">${p == null ? '–' : p + '%'}</td>
      <td class="hm num r">${x.ok}/${x.n}건</td><td class="hm num r">${goal ? goal + '% 이상' : '–'}</td>
      <td class="cf"><div class="meter" role="img" aria-label="${p == null ? '자료 없음' : p + '%'}${goal ? `, 기준 ${goal}%` : ''}"><i class="${bad ? 'bad' : ''}" style="width:${p || 0}%"></i>${goal ? `<em style="left:${goal}%" title="기준 ${goal}%"></em>` : ''}</div></td>
      <td class="cf">${verdict}</td></tr>`;
  };
  const head = `<thead><tr>${tp('지표')}${tp('현재', 'r')}${tp('건수', 'hm r')}${tp('기준', 'hm r')}${tp('달성')}${tp('판정')}</tr></thead>`;
  return `<div class="wrap">${ph('지표', `${S.fmtDate(S.now())} 기준`, `<button class="b q" data-a="print" data-v="metrics">${icon('file', 16, 2)}인쇄</button>`)}
    <div class="kpis">
      <div class="kpi stat"><span>등록 주민</span><b>${s.residents.length}<small>명</small></b></div>
      <div class="kpi stat"><span>진행 중 사례</span><b>${s.cases.filter(c => !c.closedAt).length}<small>건</small></b><em>종료 ${s.cases.filter(c => c.closedAt).length}건</em></div>
      <div class="kpi stat"><span>진행 중 확인 요청</span><b>${s.alerts.filter(a => a.status !== 'done').length}<small>건</small></b><em>완료 ${s.alerts.filter(a => a.status === 'done').length}건</em></div>
      <div class="kpi stat"><span>A 허브 주관</span><b>${s.residents.filter(r => r.care && r.care.mode === 'A' && !r.care.endedAt).length}<small>명</small></b><em>이관 ${s.residents.filter(r => r.care && r.care.end && r.care.end.kind === 'handover').length}명</em></div>
    </div>
    <section class="sec"><div class="sech"><h2>지원 도착</h2></div>
      <div class="panel tscroll"><table class="dt mtb">${head}<tbody>
        ${row('48시간 이어 묻기', m.follow, 90, 'A 갈래 사례 중 신호 뒤 48시간 내 이어 물은 비율')}
        ${row('기한 내 제공률', m.provide, 70, '합의한 지원이 첫 제공일 +3일 내 도착 확인된 비율')}
        ${row('제공처 미확보 비율', m.missing, null, '주민이 원했으나 제공처를 확보하지 못한 비율')}
        ${row('제공처 회신률', m.reply, null, '회신 링크 발송 사례 중 제공처가 회신한 비율')}
      </tbody></table></div></section>
    <section class="sec"><div class="sech"><h2>관계 형성</h2></div>
      <div class="panel tscroll"><table class="dt mtb">${head}<tbody>
        ${row('모임 첫 참석', m.first, null, '신청 뒤 첫 모임에 나온 비율')}
        ${row('모임 재참석', m.again, null, '첫 참석 뒤 다시 나온 비율')}
        ${row('편하게 연락할 이웃이 생김', m.neighbor, null, '모임 2회 이상 참석 주민의 응답')}
      </tbody></table></div></section>
    <section class="sec"><div class="sech"><h2>주간 추이</h2><span class="sp"></span><span class="hint">최근 8주</span></div>
      <div class="panel pad"><div class="trends">${trend('확인 요청 접수', wk, 'a')}${trend('사례 개설', wk, 'c')}${trend('도착 확인', wk, 'v')}</div>
        <details class="more"><summary>표로 보기</summary><div class="tscroll"><table class="dt"><thead><tr>${tp('주 시작일')}${tp('확인 요청 접수', 'r')}${tp('사례 개설', 'r')}${tp('도착 확인', 'r')}</tr></thead><tbody>${wk.map((w, i) => `<tr><td>${wkLabel(w)}${i === wk.length - 1 ? ' (이번 주)' : ''}</td><td class="num r">${w.a}</td><td class="num r">${w.c}</td><td class="num r">${w.v}</td></tr>`).join('')}</tbody></table></div></details></div></section>
  </div>`;
}

// ---------- 설정 ----------
function orgView() {
  const s = S.get();
  const rurl = S.EMBED ? 'https://이음허브-주소/report.html' : new URL('report.html', location.href).href;
  const furl = S.EMBED ? 'https://이음허브-주소/refer.html' : new URL('refer.html', location.href).href;
  const fld = (label, attrs, value, full) => `<div class="field ${full ? 'full' : ''}"><label>${label}<input ${attrs} value="${esc(value)}"></label></div>`;
  return `<div class="wrap">${ph('설정', esc(me().name))}
    <section class="sec"><div class="sech"><h2>이 기기</h2></div>
      <div class="panel pad"><div class="setrow">
        <div class="field"><label>사용자<select data-dev="me">${s.staff.map(x => `<option value="${x.id}" ${x.id === me().id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label></div>
        <div class="field"><label>화면 잠금</label><div class="inline"><span class="s ${dev.pin ? 'green' : 'plain'}">${dev.pin ? '켜짐 · 10분 미사용 시 자동 잠금' : '꺼짐'}</span><button class="b q" data-a="pinSet">${dev.pin ? '비밀번호 바꾸기' : '비밀번호 정하기'}</button>${dev.pin ? '<button class="b t" data-a="pinOff">끄기</button>' : ''}</div></div>
      </div></div></section>
    <section class="sec"><div class="sech"><h2>외부 입구 주소</h2></div>
      <div class="panel pad">
        <div class="field" style="margin:0 0 6px"><b>이웃 신고</b> · 통장·반장, 관리인, 동네 가게</div>
        <div class="linkbox"><span>${esc(rurl)}</span><button class="b q" data-a="copy" data-v="${esc(rurl)}">복사</button><button class="b" data-a="openReport">신고 화면 열기</button></div>
        <div class="field" style="margin:14px 0 6px"><b>병원 의뢰</b> · 응급실·병동 고립 선별, 알코올 단기개입</div>
        <div class="linkbox"><span>${esc(furl)}</span><button class="b q" data-a="copy" data-v="${esc(furl)}">복사</button><button class="b" data-a="openRefer">의뢰 화면 열기</button></div></div></section>
    <section class="sec"><div class="sech"><h2>이음허브 창구</h2></div>
      <div class="panel pad"><div class="setrow">${fld('이름·위치', 'data-desk="name"', s.settings.desk.name, true)}${fld('전화', 'data-desk="phone" type="tel"', s.settings.desk.phone)}${fld('운영시간', 'data-desk="hours"', s.settings.desk.hours)}</div></div></section>
    <section class="sec"><div class="sech"><h2>협력 의료기관</h2></div>
      <div class="panel pad">${s.clinics.map(c => `<div class="setrow">${fld('이름', `data-cl="${c.id}" data-k="name"`, c.name)}${fld('전화', `data-cl="${c.id}" data-k="phone" type="tel"`, c.phone)}${fld('진료시간', `data-cl="${c.id}" data-k="hours"`, c.hours, true)}</div>`).join('')}</div></section>
    <section class="sec"><div class="sech"><h2>담당자</h2></div>
      <div class="panel pad">${s.staff.map(x => `<div class="setrow">${fld('이름·소속', `data-st="${x.id}" data-k="name"`, x.name, true)}${fld('전화', `data-st="${x.id}" data-k="phone" type="tel"`, x.phone)}${fld('운영시간', `data-st="${x.id}" data-k="hours"`, x.hours)}</div>`).join('')}</div></section>
    <section class="sec"><div class="sech"><h2>생활 체크</h2></div>
      <div class="panel pad"><div class="field" style="max-width:360px;margin:0"><label>앱 확인 후 담당자 전달까지 (시간)<input data-set="promptWaitHours" type="number" min="1" max="72" value="${s.settings.promptWaitHours}"></label></div></div></section>
    <section class="sec"><div class="sech"><h2>기록 관리</h2></div>
      <div class="panel pad">
        ${s.sample ? `<p class="notice">${icon('info', 18, 2)}<span><b>예시 기록</b> 사용 중 · 실제 업무 전 기록 삭제 필요</span></p>` : ''}
        <div class="datarow"><div><b>백업</b></div><div class="inline"><button class="b q" data-a="backup">백업 파일 저장</button><button class="b q" data-a="restore">백업 파일 불러오기</button><input type="file" id="imp" accept="application/json,.json" hidden aria-label="백업 파일 고르기"></div></div>
        <div class="datarow"><div><b>CSV 내보내기</b></div><div class="inline"><button class="b q" data-a="csv" data-v="people">주민 명단</button><button class="b q" data-a="csv" data-v="cases">사례 목록</button></div></div>
        <div class="datarow"><div><b>기록 삭제</b></div><div class="inline"><button class="b q danger" data-a="clear">기록 모두 지우기</button><button class="b t" data-a="reset">예시 기록 다시 넣기</button></div></div>
        <details class="more" ${simOpen || s.clockOffset ? 'open' : ''} id="simbox"><summary>점검용 시계</summary><div class="body">
          <b>${S.fmtDate(S.now())} ${S.fmtTime(S.now())}</b> ${s.clockOffset ? `· 실제보다 ${Math.round(s.clockOffset / HOUR)}시간 뒤` : '· 실제 시각'}
          <div class="inline" style="margin-top:8px"><button class="b q" data-a="jump" data-h="1">+1시간</button><button class="b q" data-a="jump" data-h="6">+6시간</button><button class="b q" data-a="jump" data-h="24">+1일</button><button class="b q" data-a="jump" data-h="72">+3일</button><button class="b t" data-a="jump" data-h="0">실제 시각으로</button></div></div></details>
      </div>
      <p class="hint">버전 ${S.VERSION}</p></section>
  </div>`;
}

// ---------- 인쇄 ----------
function printDoc(title, body) {
  closeLayers(); lastFocus = document.activeElement;
  const s = S.get();
  const d = document.createElement('div'); d.className = 'pv'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', title + ' 인쇄 미리보기'); d.tabIndex = -1;
  d.innerHTML = `<div class="pvbar"><b>인쇄 미리보기</b><span class="sp"></span><button class="b" data-a="printGo">${icon('file', 16, 2)}인쇄</button><button class="b q" data-a="close">닫기</button></div>
    <div class="paper"><header><div><h1>${title}</h1><p>${esc(s.settings.desk.name)}</p></div><div class="meta">출력 ${S.fmtDate(S.now())} ${S.fmtTime(S.now())}<br>출력자 ${esc(me().name)}</div></header>${body}
    <footer>개인정보 포함 문서 · 업무 목적 외 사용 및 외부 반출 금지</footer></div>`;
  document.body.appendChild(d); document.body.classList.add('printing'); app.inert = true; d.querySelector('button').focus();
}
const ptable = (head, rows) => `<table><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${head.length}">해당 없음</td></tr>`}</tbody></table>`;
const PRINT = {
  today: () => {
    const s = S.get();
    const as = s.alerts.filter(a => a.status !== 'done').sort((a, b) => (b.type === 'emergency') - (a.type === 'emergency') || b.at - a.at);
    const cs = s.cases.filter(c => !c.closedAt).map(c => ({ c, n: caseNext(c) })).sort((a, b) => (a.n.due || Infinity) - (b.n.due || Infinity));
    printDoc('오늘 할 일', `<h2>확인 요청 ${as.length}건</h2>${ptable(['구분', '대상', '사유', '접수', '지정 담당자', '결과'], as.map(a => { const w = S.alertWho(a); return [(TYPE[a.type] || ['요청'])[0], `${esc(w.name)}${w.age ? ` (${w.age})` : ''}<br>${esc(w.dong || '')} ${esc(w.phone || '')}`, esc(a.reason), S.fmtShort(a.at), esc((S.staffById(a.staffId) || {}).short || ''), '']; }))}
      <h2>진행 중 사례 ${cs.length}건</h2>${ptable(['번호', '주민', '갈래', '다음 조치', '기한', '지원 · 제공처', '확인'], cs.map(({ c, n }) => [S.caseNo(c), esc(resName(c.residentId)), c.branch, n.what, n.due ? `${day(n.due)}<br>${leftWord(n.due - S.now())}` : '-', `${esc(c.support || '-')}${c.provider ? `<br>${esc(c.provider)}` : ''}`, '']))}`);
  },
  case: (id) => {
    const c = S.get().cases.find(x => x.id === id); const r = S.resident(c.residentId) || {}; const d = S.caseDeadlines(c); const B = c.branch === 'B';
    const steps = B ? [['요청', day(c.signalAt), '-'], ['공동방문 1회', c.visitAt ? day(c.visitAt) : '', '-'], ['결과·제공 예정일 회신', c.agreeAt ? day(c.agreeAt) : '', '-'], ['도착 확인 (+3일)', c.arrivedAt ? day(c.arrivedAt) : '', d.arriveDue ? day(d.arriveDue) : '-']]
      : [['신호', day(c.signalAt), '-'], ['이어 묻기 (48시간)', c.followAt ? day(c.followAt) : '', day(d.followDue)], ['지원 합의 (7일)', c.agreeAt ? day(c.agreeAt) : '', day(d.agreeDue)], ['도착 확인 (+3일)', c.arrivedAt ? day(c.arrivedAt) : '', d.arriveDue ? day(d.arriveDue) : '-']];
    printDoc('사례 기록지', `<dl class="pkv"><dt>번호</dt><dd>${S.caseNo(c)}</dd><dt>주민</dt><dd>${esc(r.name || '')}${r.age ? ` (${r.age})` : ''} · ${esc(r.dong || '')} · ${esc(r.phone || '연락처 없음')}</dd>
      <dt>갈래</dt><dd>${B ? `B 한시 보완 · 기존 담당자 ${esc(c.owner || '')}` : 'A 허브 주관'}</dd><dt>신호</dt><dd>${esc(c.signal)} · ${S.fmtShort(c.signalAt)}</dd>
      <dt>지원</dt><dd>${esc(c.support || '아직 합의 전')}${c.provider ? ` · ${esc(c.provider)}` : ''}${c.providerMissing ? ' · 제공처 미확보' : ''}</dd>
      ${(c.tries || []).length ? `<dt>의뢰 이력</dt><dd>${c.tries.map(x => `${day(x.at)} ${esc(x.provider)} · ${TRY_WORD[x.status] || x.status}${x.note ? ' · ' + esc(x.note) : ''}`).join('<br>')}</dd>` : ''}
      ${B && c.own ? `<dt>기존 담당자 회신</dt><dd>${S.OWN_WORD[c.own.status]} · ${day(c.own.at)}</dd>` : ''}
      <dt>첫 제공일</dt><dd>${c.firstServiceAt ? S.fmtShort(c.firstServiceAt) : '-'}</dd><dt>상태</dt><dd>${c.closedAt ? `${day(c.closedAt)} 종료` : (caseNext(c) || {}).what || ''}</dd></dl>
      <h2>단계</h2>${ptable(['단계', '한 날', '기한'], steps)}
      <h2>기록</h2>${ptable(['일시', '내용'], (c.log || []).map(l => [S.fmtShort(l.at), esc(l.text)]))}
      <div class="sign"><span>담당자 확인</span><span>확인일</span></div>`);
  },
  people: () => {
    const s = S.get();
    printDoc('주민 명단', `<h2>등록 ${s.residents.length}명</h2>${ptable(['이름', '나이', '동네', '연락처', '등록', '앱', '전화 확인', '안전 알림', '지정 담당자', '진행 사례'], s.residents.map(r => [esc(r.name), r.age || '', esc(r.dong), esc(r.phone || ''), r.via === 'app' ? '앱' : esc(r.via), r.usesApp ? '사용' : '없음', r.consents.phoneCheck ? '동의' : '-', r.consents.safetyAlert ? '동의' : '-', esc((S.staffById(r.consents.contactStaffId) || {}).short || ''), s.cases.some(c => c.residentId === r.id && !c.closedAt) ? '있음' : '']))}`);
  },
  metrics: () => {
    const m = S.metrics(); const row = (name, x, goal) => [name, x.pct == null ? '-' : x.pct + '%', `${x.ok}/${x.n}`, goal ? goal + '% 이상' : '-'];
    printDoc('지표 현황', `${ptable(['지표', '값', '건수', '기준'], [row('48시간 이어 묻기', m.follow, 90), row('기한 내 제공률', m.provide, 70), row('제공처 미확보 비율', m.missing), row('제공처 회신률', m.reply), row('모임 첫 참석', m.first), row('모임 재참석', m.again), row('편하게 연락할 이웃이 생김', m.neighbor)])}
`);
  },
};
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
}
const csvText = (rows) => '\ufeff' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
const stamp = () => { const d = new Date(); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };

// ---------- 화면 잠금 ----------
async function pinHash(pin) {
  const src = 'eumhub:' + pin;
  if (self.crypto && crypto.subtle) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(src)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  let h = 5381; for (const ch of src) h = ((h << 5) + h + ch.charCodeAt(0)) >>> 0; return 'x' + h.toString(16);
}
function lockView() {
  return `<main class="lock"><div class="lockbox">${mark(48)}<h1>이음허브 업무</h1><p>화면 잠김 · 비밀번호 4자리 입력</p>
    <input id="pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" aria-label="화면 잠금 비밀번호 4자리">
    <p class="err" id="pinerr" role="alert"></p>
    <button class="b t" data-a="pinForgot">비밀번호 분실</button></div></main>`;
}
const pinSheet = () => sheet(`<h3>화면 잠금 비밀번호</h3><p>숫자 4자리</p>
  <div class="field"><label for="p1">새 비밀번호</label><input id="p1" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password"></div>
  <div class="field"><label for="p2">한 번 더</label><input id="p2" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password"></div>
  ${btns('저장', 'data-a="pinSave"')}`, true);

// ---------- 그리기 ----------
const VIEWS = { today: todayView, alerts: alertsView, cases: casesView, people: peopleView, agencies: agenciesView, groups: groupsView, metrics: metricsView, org: orgView };
function render() {
  if (locked) { if (!document.getElementById('pin')) { closeLayers(); app.className = 'locked'; app.innerHTML = lockView(); document.title = '잠김 · 이음허브 업무'; setTimeout(() => { const i = document.getElementById('pin'); if (i) i.focus(); }, 30); } return; }
  app.className = '';
  if (document.getElementById('pin')) app.innerHTML = '';   // 잠금 화면에서 돌아올 때는 전체를 다시 그린다
  if (!VIEWS[tab]) tab = 'today';
  document.title = `${NAV.find(x => x[0] === tab)[1]} · 이음허브 업무`;
  const act = document.activeElement;
  if (act && act.dataset && act.dataset.q && document.getElementById('list')) { // 검색 중엔 머리와 목록만
    const h = document.querySelector('.top'); if (h) h.outerHTML = header(); document.getElementById('list').innerHTML = LISTS[tab](); return;
  }
  if (act && /INPUT|SELECT|TEXTAREA/.test(act.tagName) && act.type !== 'checkbox' && (act.closest('.sheet') || act.closest('#app'))) { // 입력 중엔 머리만
    const h = document.querySelector('.top'); if (h) h.outerHTML = header(); return;
  }
  const y = scrollY; const dOld = document.getElementById('detail'); const dy = dOld ? dOld.scrollTop : 0;
  const keepD = dOld && act && dOld.contains(act) && !document.querySelector('.sheet,.pv');
  const off = navigator.onLine === false ? `<div class="offbar" role="status">${icon('alert', 18, 2)}<span>인터넷 연결 없음 · 이 기기의 기록은 조회·수정 가능</span></div>` : '';
  app.innerHTML = header() + `<main>${off}${VIEWS[tab]()}</main>`;
  scrollTo(0, y);
  const dNew = document.getElementById('detail'); if (dNew) { dNew.scrollTop = dy; if (keepD) dNew.focus({ preventScroll: true }); }
}

// ---------- 동작 ----------
const meTag = () => stTag(me().id);
function logCase(c, text) { (c.log = c.log || []).push({ at: S.now(), by: meTag(), text }); }
function openCase(s, o) {
  const rc = ((s.residents.find(r => r.id === o.residentId) || {}).care) || {};
  if (!o.branch && rc.mode === 'B' && !rc.endedAt) o = Object.assign({}, o, { branch: 'B', owner: o.owner || rc.owner });
  const c = { id: S.uid('cs'), no: S.nextCaseNo(s, o.at), staffId: me().id, residentId: o.residentId, branch: o.branch || 'A', signal: o.signal, signalAt: o.at || S.now(), owner: o.owner || '', followAt: null, followNote: '', visitAt: null, agreeAt: null, support: '', provider: '', providerMissing: false, firstServiceAt: null, arrivedAt: null, closedAt: null, prov: null, own: null, tries: [], agencyId: '', log: [] };
  logCase(c, '사례 열림 · ' + o.signal + (o.memo ? ' · ' + o.memo : ''));
  s.cases.unshift(c); return c;
}
function refocusRow(k, id) { const b = id && document.querySelector(`.lnk[data-k="${k}"][data-id="${id}"]`); if (b) b.focus({ preventScroll: true }); }
function show(which, extra = {}) { try { parent.postMessage(Object.assign({ eumhub: 'show', which }, extra), '*'); } catch (_) { } }

const ACT = {
  tab: (el) => { tab = el.dataset.v; if (tab in sel) sel[tab] = null; history.replaceState(null, '', '#' + tab); scrollTo(0, 0); render(); },
  sel: (el) => { const k = el.dataset.k, id = el.dataset.id; sel[k] = sel[k] === id ? null : id; render(); const d = document.getElementById('detail'); if (d) d.focus({ preventScroll: true }); else refocusRow(k, id); },
  unsel: () => { const k = tab, id = sel[k]; sel[k] = null; render(); refocusRow(k, id); },
  go: (el) => {
    const k = el.dataset.k, id = el.dataset.id, s = S.get(); closeLayers();
    if (k === 'alerts') { const a = s.alerts.find(x => x.id === id); if (a && ((alertFilter === 'open' && a.status === 'done') || alertFilter === 'done' || alertFilter === 'mine')) alertFilter = a.status === 'done' ? 'all' : 'open'; }
    if (k === 'cases') { const c = s.cases.find(x => x.id === id); if (c && ((caseFilter === 'open' && c.closedAt) || caseFilter === 'closed' || caseFilter === 'mine')) caseFilter = c.closedAt ? 'all' : 'open'; }
    q[k] = ''; tab = k; sel[k] = id; history.replaceState(null, '', '#' + tab); scrollTo(0, 0); render(); const d = document.getElementById('detail'); if (d) d.focus({ preventScroll: true });
  },
  sort: (el) => { const k = el.dataset.k, c = el.dataset.c; sort[k] = sort[k][0] === c ? [c, -sort[k][1]] : [c, 1]; render(); const b = document.querySelector(`[data-a="sort"][data-k="${k}"][data-c="${c}"]`); if (b) b.focus({ preventScroll: true }); },
  close: closeLayers,
  af: (el) => { alertFilter = el.dataset.v; render(); },
  cf: (el) => { caseFilter = el.dataset.v; render(); },
  ack: (el) => S.update(s => { const a = s.alerts.find(x => x.id === el.dataset.id); a.status = 'ack'; a.log.push({ at: S.now(), by: meTag(), text: '확인 시작' }); }),
  aundo: (el) => { let was; S.update(s => { const a = s.alerts.find(x => x.id === el.dataset.id); was = a.status; if (was === 'done') { a.status = 'ack'; delete a.result; a.log.push({ at: S.now(), by: meTag(), text: '완료 취소' }); } else if (was === 'ack') { a.status = 'new'; a.log.push({ at: S.now(), by: meTag(), text: '확인 시작 취소' }); } }); if (was === 'done' && alertFilter === 'done') alertFilter = 'open'; render(); toast(was === 'done' ? '완료 취소 · 확인 중으로 복귀' : '확인 시작 취소'); },
  assign: (el) => assignSheet(el.dataset.k, el.dataset.id),
  assignSave: (el) => {
    const k = el.dataset.k, id = el.dataset.id, to = val('as-st'), why = (val('as-why') || '').trim(); let same = false;
    S.update(s => {
      const x = (k === 'alerts' ? s.alerts : s.cases).find(y => y.id === id); const from = k === 'alerts' ? x.staffId : caseStaff(x);
      if (from === to) { same = true; return; }
      x.staffId = to; const text = `담당 변경: ${stTag(from)} → ${stTag(to)}${why ? ' · ' + why : ''}`;
      if (k === 'alerts') x.log.push({ at: S.now(), by: meTag(), text }); else logCase(x, text);
    });
    closeLayers(); toast(same ? '변경 없음' : '담당 변경 완료');
  },
  cundo: (el) => { const c = S.get().cases.find(x => x.id === el.dataset.id); const ls = lastStep(c); if (!ls) return; sheet(`<h3>${ls[1]} 기록 취소</h3><p>사례 ${S.caseNo(c)} · ${esc(resName(c.residentId))}${ls[0] === 'agree' && c.prov ? ' · 제공처 회신 링크 무효 처리' : ''}</p><div class="field"><label for="u-why">사유</label><input id="u-why" placeholder="예: 다른 사례에 잘못 기록"></div>${btns('기록 취소', `data-a="cundoYes" data-id="${c.id}"`)}`, true); },
  cundoYes: (el) => { const why = (val('u-why') || '').trim(); S.update(s => undoStep(s.cases.find(x => x.id === el.dataset.id), why)); if (caseFilter === 'closed') caseFilter = 'open'; closeLayers(); render(); toast('기록 취소 완료'); },
  pedit: (el) => personEditSheet(el.dataset.r),
  peditSave: (el) => {
    const name = (val('e-name') || '').trim(); if (!name) return toast('이름 입력 필요');
    const ch = [];
    S.update(() => {
      const r = S.resident(el.dataset.r); const c = r.consents; const t = S.now();
      const set = (o, k, v, label) => { if ((o[k] == null ? '' : o[k]) !== (v == null ? '' : v)) { o[k] = v; ch.push(label); } };
      set(r, 'name', name, '이름'); set(r, 'age', Number(val('e-age')) || null, '나이'); set(r, 'dong', val('e-dong'), '동네'); set(r, 'phone', (val('e-phone') || '').trim(), '연락처');
      set(c, 'contactStaffId', val('e-staff'), '지정 담당');
      const n0 = ch.length; set(c, 'phoneCheck', !!val('e-phonecheck'), '전화 확인 동의'); set(c, 'safetyAlert', !!val('e-safety'), '안전 알림 동의'); if (ch.length > n0) c.updatedAt = t;
      if (ch.length) (r.log = r.log || []).push({ at: t, by: meTag(), text: '정보 수정: ' + ch.join(', ') });
    });
    closeLayers(); toast(ch.length ? '저장 완료' : '변경 없음');
  },
  pdel: (el) => { const s = S.get(); const r = S.resident(el.dataset.r); const na = s.alerts.filter(a => a.residentId === r.id).length, nc = s.cases.filter(c => c.residentId === r.id).length;
    sheet(`<h3>주민 기록 삭제 · ${esc(r.name)}</h3><p>확인 요청 ${na}건, 사례 ${nc}건, 모임 신청·출석 기록 포함 삭제 · 복구 불가</p>
      <div class="field"><label for="pd-why">사유</label><select id="pd-why"><option>본인 삭제 요청</option><option>중복 등록</option><option>전출</option><option>사망</option><option>잘못 등록</option></select></div>
      ${btns('삭제', `data-a="pdelYes" data-r="${r.id}"`)}`, true); },
  pdelYes: (el) => {
    const rid = el.dataset.r, why = val('pd-why');
    S.update(s => {
      s.alerts = s.alerts.filter(a => a.residentId !== rid); s.cases = s.cases.filter(c => c.residentId !== rid); s.residents = s.residents.filter(r => r.id !== rid);
      if (s.meId === rid) s.meId = null;
      (s.audit = s.audit || []).push({ at: S.now(), by: meTag(), text: `주민 기록 1명 삭제 · ${why}` }); if (s.audit.length > 200) s.audit.shift();
    });
    sel.people = null; closeLayers(); render(); toast('삭제 완료');
  },
  finish: (el) => finishSheet(el.dataset.id),
  finishSave: (el) => {
    const res = val('f-res'), memo = val('f-memo'), mk = val('f-case'), nm = (val('f-name') || '').trim(); let nid = null;
    S.update(s => {
      const a = s.alerts.find(x => x.id === el.dataset.id); a.status = 'done'; a.result = res; a.log.push({ at: S.now(), by: meTag(), text: '완료: ' + res + (memo ? ' · ' + memo : '') });
      if (a.type === 'arrival') { const oc = s.cases.find(c => c.residentId === a.residentId && !c.closedAt); if (oc) logCase(oc, `미도착 확인: ${res}${memo ? ' · ' + memo : ''}`); return; }
      if (!mk) return;
      let rid = a.residentId;
      if (!rid) { // 이웃 신고·병원 의뢰: 미등록 주민을 먼저 등록
        const t = S.now(); const ref = a.type === 'referral';
        const r = { id: S.uid('r'), name: nm || a.name || a.subject, nick: ref ? '' : '이웃', age: a.age || null, dong: a.dong || '', phone: a.phone || '', via: ref ? '병원 의뢰' : '이웃 신고', usesApp: false, onboarded: true, joinedAt: t,
          consents: { checkin: false, checkinTime: '19:00', checkinEvery: 1, quietDays: 3, contactStaffId: a.staffId, phoneCheck: ref, safetyAlert: false, firstFeedback: false, updatedAt: t },
          care: ref ? (a.owner ? { mode: 'B', owner: a.owner, since: t } : { mode: 'A', owner: '', since: t, reviewDue: t + S.REVIEW_AFTER, checks: [] }) : null,
          interests: [], messages: [], signups: [], check: { lastReplyAt: t, lastSentAt: t, stage: 0 }, ctx: {}, neighbor: null, meals: [],
          notes: ref ? [`${(a.reporter && a.reporter.role) || '병원'} 의뢰 · 허브 의뢰·연락처 전달 동의`, a.memo].filter(Boolean) : [a.subject, '이웃 신고로 알게 됨 · 동의는 아직 받지 않음'] };
        s.residents.push(r); rid = r.id; a.residentId = rid;
      }
      const sig = a.type === 'referral' ? S.REF_ROUTE[a.route] || '병원·응급실 고립 선별 의뢰' : a.type === 'noresponse' ? '앱 안부 무응답(4단계)' : a.type === 'emergency' ? '앱 긴급 표현(안전 알림)' : a.type === 'report' ? '이웃지기의 관찰' : '주민 도움 요청';
      const c = openCase(s, { residentId: rid, signal: sig, at: a.at, memo: a.reason }); nid = c.id;
      if (c.branch === 'A' && /이어 묻기 완료/.test(res)) { c.followAt = S.now(); c.followNote = memo || res; logCase(c, '이어 묻기: ' + c.followNote); }
    });
    closeLayers(); toast(mk && nid ? '완료 처리 · 사례 개설' : '완료 처리');
  },
  newCase: () => S.get().residents.length ? newCaseSheet() : toast('주민 등록 필요'),
  newCaseSave: () => {
    const o = { residentId: val('n-res'), branch: val('n-br'), signal: val('n-sig'), at: fromInput(val('n-at')), owner: val('n-owner'), memo: val('n-memo') };
    if (o.branch === 'B' && !o.owner) return toast('B 갈래: 기존 담당자 입력 필요');
    let nid; S.update(s => { nid = openCase(s, o).id; }); closeLayers(); tab = 'cases'; caseFilter = 'open'; q.cases = ''; sel.cases = nid; history.replaceState(null, '', '#cases'); render(); toast(o.branch === 'B' ? '사례 개설 · 공동방문 일정 잡기' : '사례 개설 · 48시간 내 이어 묻기');
  },
  cstep: (el) => stepSheet(el.dataset.id, el.dataset.s),
  stepSave: (el) => {
    const step = el.dataset.s; const at = fromInput(val('s-at')) || S.now(); const id = el.dataset.id;
    if (step === 'agree' && !val('s-miss') && !(val('s-sup') || '').trim()) return toast('지원 내용 입력 필요');
    const agId = val('s-ag') || ''; const ag = agId && agId !== '_' ? S.agency(agId) : null; const provName = ag ? ag.name : (val('s-prov') || '').trim();
    if (step === 'agree' && !val('s-miss') && !provName) return toast('제공처 선택 필요');
    let link = false;
    S.update(s => {
      const c = s.cases.find(x => x.id === id);
      if (step === 'follow') { c.followAt = at; c.followNote = val('s-note'); logCase(c, '이어 묻기: ' + (c.followNote || '')); }
      if (step === 'visit') { c.visitAt = at; c.visitNote = val('s-note') || ''; c.followAt = c.followAt || at; logCase(c, '공동방문: ' + c.visitNote); }
      if (step === 'agree') {
        const prevProv = c.provider, prevSup = c.support, prevAg = c.agencyId || ''; const miss = !!val('s-miss');
        c.tries = c.tries || [];
        // 앞선 의뢰가 끝나면(거절·변경·미확보) 이력으로 남기고 옛 링크는 닫는다
        if (c.prov && (miss || prevProv !== provName || c.prov.status === 'declined')) { c.tries.push({ provider: prevProv, agencyId: prevAg, support: prevSup, at: c.prov.sentAt, endAt: S.now(), status: c.prov.status, note: c.prov.note || '' }); c.prov = null; }
        else if (!c.prov && c.agreeAt && prevProv && prevProv !== provName && !c.providerMissing) c.tries.push({ provider: prevProv, agencyId: prevAg, support: prevSup, at: c.agreeAt, endAt: S.now(), status: 'changed', note: '' });
        c.agreeAt = at; c.support = val('s-sup'); c.provider = miss ? '' : provName; c.agencyId = miss || !ag ? '' : ag.id; c.providerMissing = miss;
        c.firstServiceAt = c.providerMissing ? null : fromInput(val('s-first')); c.resAsk = null;
        logCase(c, c.providerMissing ? `지원 합의(${c.support}) · 제공처 미확보` : `${prevProv && prevProv !== c.provider ? '제공처 다시 의뢰' : '지원 합의'}: ${c.support} · ${c.provider} · 첫 제공 ${S.fmtShort(c.firstServiceAt)}`);
        if (!c.providerMissing && c.provider && val('s-link') && !c.prov) { S.provSend(c); logCase(c, '제공처 회신 링크 만듦'); link = true; }
        if (c.branch === 'B' && val('s-own')) { if (!c.own) { S.ownSend(c); logCase(c, '기존 담당자 회신 링크 만듦'); } link = true; }
      }
      if (step === 'arrive') { c.arrivedAt = at; logCase(c, '도착 확인: ' + (val('s-note') || '')); }
      if (step === 'close') { c.closedAt = S.now(); logCase(c, '종료' + (val('s-note') ? ': ' + val('s-note') : '')); }
    });
    closeLayers(); if (link) plinkSheet(id); else toast('기록 완료');
  },
  plink: (el) => plinkSheet(el.dataset.id, 'prov'),
  olink: (el) => plinkSheet(el.dataset.id, 'own'),
  openRefer: () => { if (S.EMBED) show('refer'); else window.open('refer.html', '_blank', 'noopener'); },
  mcheck: (el) => mcheckSheet(el.dataset.r),
  mcheckSave: (el) => {
    const at = fromInput(val('mc-at')) || S.now(); const note = `${val('mc-how')}${(val('mc-note') || '').trim() ? ' · ' + val('mc-note').trim() : ''}`;
    S.update(() => { const r = S.resident(el.dataset.r); (r.care.checks = r.care.checks || []).push({ at, by: meTag(), note }); (r.log = r.log || []).push({ at, by: meTag(), text: '월 점검: ' + note }); });
    closeLayers(); toast('월 점검 기록 완료');
  },
  review: (el) => reviewSheet(el.dataset.r),
  reviewSave: (el) => {
    const kind = val('rv-res'); const to = val('rv-to') === '_' ? (val('rv-other') || '').trim() : val('rv-to'); const note = (val('rv-note') || '').trim();
    if (kind === 'handover' && !to) return toast('이관 기관 입력 필요');
    S.update(() => {
      const r = S.resident(el.dataset.r); const c = r.care; const t = S.now();
      if (kind === 'extend') { c.reviewDue = Math.max(c.reviewDue || c.since + S.REVIEW_AFTER, t) + 91 * DAY; }
      else { c.endedAt = t; c.end = { kind, at: t, to: kind === 'handover' ? to : '', note }; }
      (r.log = r.log || []).push({ at: t, by: meTag(), text: `6개월 재평가: ${kind === 'handover' ? '이관 → ' + to : kind === 'extend' ? `3개월 연장 · 다음 재평가 ${day(c.reviewDue)}` : '종결'}${note ? ' · ' + note : ''}` });
    });
    closeLayers(); toast(kind === 'handover' ? `이관 기록 · ${to}` : kind === 'extend' ? '3개월 연장' : '허브 관리 종결');
  },
  careSet: (el) => careSetSheet(el.dataset.r),
  careSetSave: (el) => {
    const mode = val('cs-mode'), owner = (val('cs-owner') || '').trim(); const since = val('cs-since') ? new Date(val('cs-since') + 'T09:00').getTime() : S.now();
    if (mode === 'B' && !owner) return toast('기존 담당자 입력 필요');
    S.update(() => {
      const r = S.resident(el.dataset.r); const old = r.care || {};
      r.care = mode === 'A' ? { mode, owner: '', since, reviewDue: since + S.REVIEW_AFTER, checks: old.endedAt ? [] : (old.checks || []) } : { mode, owner, since };
      (r.log = r.log || []).push({ at: S.now(), by: meTag(), text: `허브 관리: ${mode === 'A' ? 'A 허브 주관' : 'B 기존 담당자 ' + owner}${old.endedAt ? ' (다시 맡음)' : ''}` });
    });
    closeLayers(); toast('저장 완료');
  },
  agNew: () => agencySheet(),
  agEdit: (el) => agencySheet(S.agency(el.dataset.id)),
  agSave: (el) => {
    const name = (val('ag-name') || '').trim(); if (!name) return toast('기관 이름 입력 필요');
    const f = { name, kind: val('ag-kind'), contact: (val('ag-contact') || '').trim(), phone: (val('ag-phone') || '').trim(), services: (val('ag-svc') || '').split(',').map(x => x.trim()).filter(Boolean), note: (val('ag-note') || '').trim() };
    const id = el.dataset.id; let nid = id;
    S.update(s => { if (id) { const a = s.agencies.find(x => x.id === id); const old = a.name; Object.assign(a, f); if (old !== name) s.cases.forEach(c => { if (c.agencyId === id) c.provider = name; }); } else { nid = S.uid('ag'); s.agencies.push(Object.assign({ id: nid, active: true }, f)); } });
    sel.agencies = nid; closeLayers(); render(); toast(id ? '저장 완료' : '기관 추가 완료');
  },
  agToggle: (el) => S.update(s => { const a = s.agencies.find(x => x.id === el.dataset.id); a.active = a.active === false; }),
  openProv: (el) => { closeLayers(); if (S.EMBED) show('provider', { tok: el.dataset.tok }); else window.open('provider.html#' + el.dataset.tok, '_blank', 'noopener'); },
  openReport: () => { if (S.EMBED) show('report'); else window.open('report.html', '_blank', 'noopener'); },
  copy: async (el) => { try { await navigator.clipboard.writeText(el.dataset.v); toast('주소 복사 완료'); } catch (e) { toast('복사 불가 · 주소를 길게 눌러 복사'); } },
  cnote: (el) => sheet(`<h3>사례 메모</h3><div class="field"><textarea id="c-memo" rows="3" aria-label="메모"></textarea></div>${btns('저장', `data-a="cnoteSave" data-id="${el.dataset.id}"`)}`, true),
  cnoteSave: (el) => { const v = (val('c-memo') || '').trim(); if (v) S.update(s => logCase(s.cases.find(x => x.id === el.dataset.id), '메모: ' + v)); closeLayers(); },
  register: registerSheet,
  registerSave: () => {
    const name = (val('g-name') || '').trim(); if (!name) return toast('이름 입력 필요');
    const wantCode = val('g-app'); let rid; const mode = val('g-mode'), owner = (val('g-owner') || '').trim();
    if (mode === 'B' && !owner) return toast('기존 담당자 입력 필요');
    S.update(s => {
      const t = S.now(); const ai = val('g-ai');
      s.residents.push({ id: S.uid('r'), name, nick: name[0] + '씨', age: Number(val('g-age')) || null, dong: val('g-dong'), phone: val('g-phone'), via: '창구', usesApp: false, onboarded: true,
        joinedAt: t, care: mode === 'B' ? { mode, owner, since: t } : { mode: 'A', owner: '', since: t, reviewDue: t + S.REVIEW_AFTER, checks: [] }, consents: { checkin: !ai, checkinTime: '19:00', checkinEvery: 1, quietDays: 3, contactStaffId: val('g-staff'), phoneCheck: !!val('g-phonecheck'), safetyAlert: !!val('g-safety'), firstFeedback: true, updatedAt: t },
        interests: [], messages: [], signups: [], check: { lastReplyAt: t, lastSentAt: t, stage: 0 }, ctx: {}, neighbor: null, meals: [], notes: [val('g-memo'), ai ? '지자체 AI 안부확인 이용 중 → 이음이 안부 알림 끔' : ''].filter(Boolean) });
      rid = s.residents[s.residents.length - 1].id;
    });
    closeLayers(); toast('등록 완료'); if (wantCode) inviteSheet(rid);
  },
  pnoteAdd: (el) => sheet(`<h3>메모 추가</h3><div class="field"><textarea id="p-note" rows="3" aria-label="메모"></textarea></div>${btns('저장', `data-a="pnote" data-r="${el.dataset.r}"`)}`, true),
  obsAdd: (el) => sheet(`<h3>관찰 기록</h3><div class="field"><label for="p-obs">관찰 내용</label><textarea id="p-obs" rows="3" placeholder="예: 며칠째 우편물이 그대로 있음, 창문 불이 안 켜짐"></textarea></div>${btns('사례 열기', `data-a="obs" data-r="${el.dataset.r}"`)}`, true),
  invite: (el) => inviteSheet(el.dataset.r),
  meal: (el) => { const ok = el.dataset.ok === '1'; S.update(() => { S.resident(el.dataset.r).meals.push({ at: S.now(), ok, by: meTag() }); }); toast(ok ? '참석 기록 완료' : '결석 기록 완료'); },
  mealSignal: (el) => newCaseSheet({ residentId: el.dataset.r, signal: '함께 밥상 2회 연속 결석', at: S.now() }),
  obs: (el) => { const v = (val('p-obs') || '').trim(); newCaseSheet({ residentId: el.dataset.r, signal: '이웃지기의 관찰', at: S.now(), memo: v }); },
  sensor: (el) => newCaseSheet({ residentId: el.dataset.r, signal: '동의한 센서의 무활동 이상', at: S.now(), memo: '24시간 움직임 없음' }),
  pnote: (el) => { const v = (val('p-note') || '').trim(); if (v) S.update(() => S.resident(el.dataset.r).notes.push(v)); closeLayers(); toast('저장 완료'); },
  newGroup: () => newGroupSheet(),
  gEdit: (el) => newGroupSheet(S.get().groups.find(x => x.id === el.dataset.g)),
  newGroupSave: (el) => {
    const title = (val('m-title') || '').trim(); if (!title) return toast('모임 이름 입력 필요');
    const f = { title, interest: val('m-int'), art: ART_FOR[val('m-int')] || 'walk', dow: Number(val('m-dow')), time: val('m-time') || '14:00', place: val('m-place') || '복지관', dist: Number(val('m-dist')) || 0.5, max: Number(val('m-max')) || 6, cost: val('m-cost') || '무료', beginner: !!val('m-beg'), host: val('m-host'), desc: val('m-desc') || '' };
    const gid = el.dataset.g || '';
    let nid = gid;
    S.update(s => { if (gid) Object.assign(s.groups.find(x => x.id === gid), f); else { nid = S.uid('g'); s.groups.push(Object.assign({ id: nid, members: 0, chat: [], open: true }, f)); } });
    sel.groups = nid; closeLayers(); render(); toast(gid ? '저장 완료' : '모임 등록 완료');
  },
  gToggle: (el) => S.update(s => { const g = s.groups.find(x => x.id === el.dataset.g); g.open = g.open === false; }),
  gMsg: (el) => { const g = S.group(el.dataset.g); const q = el.dataset.q && g.chat.find(c => c.id === el.dataset.q); const r = q && q.rid && S.resident(q.rid);
    sheet(`<h3>${q ? '모임방 질문에 답하기' : '채팅방에 글쓰기'}</h3>${q ? `<blockquote class="quote"><small>${esc(g.title)} · ${r ? esc(r.name) + ' ' : ''}(${esc(q.who)})</small>${esc(q.text)}</blockquote>` : ''}<div class="field"><label for="gm">${esc(G.hostWho(g))} 이름으로 올라가요</label><input id="gm" placeholder="${q ? '예: 당구장 건물 뒤에 주차할 수 있어요' : '예: 이번 주는 3번 테이블이에요'}"></div>${btns('올리기', `data-a="gMsgSave" data-g="${g.id}"`)}`, true); },
  gMsgSave: (el) => { const v = (val('gm') || '').trim(); if (v) S.update(s => { const g = s.groups.find(x => x.id === el.dataset.g); g.chat.push({ id: S.uid('gc'), who: G.hostWho(g), text: v, at: S.now(), staffId: me().id }); }); closeLayers(); if (v) toast('채팅방에 올렸어요'); },
  deskJoin: () => {
    const s = S.get(); if (!s.residents.length) return toast('주민 등록 필요');
    sheet(`<h3>창구·전화 신청</h3>
      <div class="field"><label for="d-r">주민</label><select id="d-r">${s.residents.map(r => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="d-g">모임</label><select id="d-g">${s.groups.filter(g => g.open !== false).map(g => `<option value="${g.id}">${esc(g.title)} · ${S.groupWhenLabel(g)}</option>`).join('')}</select></div>
      ${btns('신청', 'data-a="deskJoinSave"')}`, true);
  },
  deskJoinSave: () => {
    S.update(s => { const r = S.resident(val('d-r')); const g = s.groups.find(x => x.id === val('d-g')); if (r.signups.some(x => x.groupId === g.id && x.status === 'joined')) return; r.signups.push({ groupId: g.id, at: S.now(), status: 'joined', attended: [], firstAt: S.nextSession(g), askedFirst: true, via: '창구' }); g.members = Math.min(g.max, g.members + 1); });
    closeLayers(); toast('신청 완료');
  },
  jump: (el) => { const h = Number(el.dataset.h); simOpen = true; S.update(s => { s.clockOffset = h ? s.clockOffset + h * HOUR : 0; }); if (!S.EMBED || self.__eumTicker) S.tick(); render(); toast(h ? `${h >= 24 ? h / 24 + '일' : h + '시간'} 앞당김` : '실제 시각으로 복귀'); },
  reset: () => sheet(`<h3>예시 기록으로 교체</h3><p>현재 주민·요청·사례·모임 기록이 모두 예시로 교체됨 · 주민 앱도 가입 화면부터 다시 시작</p>${btns('예시로 바꾸기', 'data-a="resetYes"')}`, true),
  resetYes: () => { S.resetAll(); closeLayers(); toast('예시 기록으로 교체 완료'); },
  clear: () => sheet(`<h3>기록 전체 삭제</h3><p>주민 ${S.get().residents.length}명, 확인 요청 ${S.get().alerts.length}건, 사례 ${S.get().cases.length}건 삭제 · 복구 불가 · 창구·기관·모임 설정은 유지</p>${btns('모두 지우기', 'data-a="clearYes"')}`, true),
  clearYes: () => { S.clearRecords(); closeLayers(); toast('기록 삭제 완료'); },
  backup: () => { download(`이음허브-백업-${stamp()}.json`, S.exportData(), 'application/json'); toast('백업 파일 저장 완료'); },
  restore: () => { const i = document.getElementById('imp'); if (i) i.click(); },
  csv: (el) => {
    const s = S.get();
    if (el.dataset.v === 'people') download(`이음허브-주민명단-${stamp()}.csv`, csvText([['이름', '나이', '동네', '연락처', '등록 경로', '앱 사용', '안부 알림', '전화 확인 동의', '안전 알림 동의', '지정 담당자', '등록일', '허브 관리', '메모']].concat(s.residents.map(r => [r.name, r.age || '', r.dong, r.phone || '', r.via === 'app' ? '앱' : r.via, r.usesApp ? '사용' : '없음', r.consents.checkin ? '켬' : '끔', r.consents.phoneCheck ? '동의' : '안 함', r.consents.safetyAlert ? '동의' : '안 함', (S.staffById(r.consents.contactStaffId) || {}).name || '', day(r.joinedAt), S.careLabel(r), (r.notes || []).join(' / ')]))), 'text/csv');
    else download(`이음허브-사례목록-${stamp()}.csv`, csvText([['번호', '주민', '갈래', '신호', '신호 시각', '이어 묻기', '지원 합의', '지원 내용', '제공처', '제공처 미확보', '첫 제공일', '도착 확인', '종료', '제공처 회신', '의뢰 이력', '기존 담당자 회신']].concat(s.cases.map(c => [S.caseNo(c), (S.resident(c.residentId) || {}).name || '', c.branch, c.signal, S.fmtShort(c.signalAt), c.followAt ? S.fmtShort(c.followAt) : '', c.agreeAt ? S.fmtShort(c.agreeAt) : '', c.support || '', c.provider || '', c.providerMissing ? '예' : '', c.firstServiceAt ? S.fmtShort(c.firstServiceAt) : '', c.arrivedAt ? S.fmtShort(c.arrivedAt) : '', c.closedAt ? S.fmtShort(c.closedAt) : '', c.prov ? S.PROV_WORD[c.prov.status] : '', (c.tries || []).map(x => `${x.provider}(${TRY_WORD[x.status] || x.status})`).join(' / '), c.own ? S.OWN_WORD[c.own.status] : '']))), 'text/csv');
    toast('파일 저장 완료');
  },
  print: (el) => PRINT[el.dataset.v](el.dataset.id),
  printGo: () => { try { window.print(); } catch (e) { } if (S.EMBED) toast('인쇄 창이 열리지 않으면 앱을 별도 창으로 열어 인쇄'); },
  lockNow: () => { locked = true; render(); },
  pinSet: pinSheet,
  pinSave: async () => {
    const a = val('p1') || '', b = val('p2') || '';
    if (!/^\d{4}$/.test(a)) return toast('숫자 4자리 입력 필요');
    if (a !== b) return toast('비밀번호 불일치');
    dev.pin = await pinHash(a); saveDev(); closeLayers(); render(); toast('화면 잠금 설정 완료');
  },
  pinOff: () => { delete dev.pin; saveDev(); render(); toast('화면 잠금 해제'); },
  pinForgot: () => sheet(`<h3>비밀번호 분실</h3><p>비밀번호 복구 불가 · 잠금 해제 시 이 기기의 주민·요청·사례 기록 삭제 · 백업 파일이 있으면 삭제 후 설정에서 불러오기 가능</p>${btns('기록 지우고 잠금 풀기', 'data-a="pinWipe"')}`, true),
  pinWipe: () => { S.clearRecords(); delete dev.pin; saveDev(); locked = false; closeLayers(); render(); toast('기록 삭제 · 잠금 해제'); },
};

document.addEventListener('click', (e) => {
  lastTouch = Date.now();
  const tel = S.EMBED && e.target.closest('a[href^="tel:"]');
  if (tel) { e.preventDefault(); toast(`전화 ${tel.getAttribute('href').slice(4)} · 미리보기에서는 발신되지 않음`); return; }
  const el = e.target.closest('[data-a]'); if (!el) return; const f = ACT[el.dataset.a]; if (!f) return;
  if (el.tagName === 'A') return; e.preventDefault(); f(el);
});
document.addEventListener('input', async (e) => {
  const t = e.target; lastTouch = Date.now();
  if (t.dataset.q) { q[t.dataset.q] = t.value; const l = document.getElementById('list'); if (l && LISTS[tab]) l.innerHTML = LISTS[tab](); return; }
  if (t.id === 'pin') {
    t.value = t.value.replace(/\D/g, '').slice(0, 4);
    if (t.value.length === 4) { if (await pinHash(t.value) === dev.pin) { locked = false; lastTouch = Date.now(); render(); } else { t.value = ''; const er = document.getElementById('pinerr'); if (er) er.textContent = '비밀번호 불일치 · 다시 입력'; } }
  }
});
document.addEventListener('keydown', (e) => {
  lastTouch = Date.now();
  if (e.key === 'Escape' && document.querySelector('.sheet,.pv')) { closeLayers(); return; }
  if (e.key === 'Escape' && sel[tab] && !/INPUT|TEXTAREA|SELECT/.test((e.target.tagName || ''))) { ACT.unsel(); return; }
  if (e.key === 'Tab') { const sh = document.querySelector('.pv') || document.querySelector('.sheet'); if (!sh) return; // 창 안에서만 초점이 돈다
    const fs = [...sh.querySelectorAll('button,a[href],input:not([hidden]),select,textarea')].filter(x => !x.disabled); if (!fs.length) return;
    const first = fs[0], last = fs[fs.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === sh)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
});
function tipShow(el) { tipHide(); if (!el) return; const d = document.createElement('div'); d.className = 'tip'; d.setAttribute('role', 'tooltip'); d.textContent = el.dataset.tip; document.body.appendChild(d);
  const r = el.getBoundingClientRect(); const w = d.offsetWidth; d.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; d.style.top = Math.max(8, r.top - d.offsetHeight - 6) + 'px'; }
function tipHide() { document.querySelectorAll('.tip').forEach(x => x.remove()); }
document.addEventListener('mouseover', (e) => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) tipShow(el); else tipHide(); });
document.addEventListener('focusin', (e) => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) tipShow(el); else tipHide(); });
addEventListener('scroll', tipHide, true);
addEventListener('online', () => { render(); toast('인터넷 연결 복구'); });
addEventListener('offline', () => render());
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'imp') {
    const file = t.files && t.files[0]; if (!file) return;
    const fr = new FileReader(); fr.onload = () => { const err = S.importData(String(fr.result || '')); t.value = ''; toast(err || '백업 파일 불러오기 완료'); }; fr.readAsText(file); return;
  }
  if (t.dataset.dev) { dev[t.dataset.dev] = t.value; saveDev(); t.blur(); render(); toast('저장 완료'); return; }
  if (t.dataset.a2 === 'attend') {
    S.update(s => { const r = S.resident(t.dataset.r); const su = r.signups.find(x => x.groupId === t.dataset.g); const at = Number(t.dataset.t);
      su.attended = su.attended.filter(a => Math.abs(a - at) >= 12 * HOUR); if (t.checked) su.attended.push(at); su.attended.sort(); });
    return;
  }
  if (t.id === 'n-res') { const c = (S.resident(t.value) || {}).care || {}; const b = c.mode === 'B' && !c.endedAt; document.getElementById('n-br').value = b ? 'B' : 'A'; document.getElementById('n-owner').value = b ? c.owner : ''; return; }
  if (t.id === 's-ag') { const a = S.agency(t.value); document.getElementById('s-prov-f').hidden = t.value !== '_'; const sup = document.getElementById('s-sup'); if (a && sup && !sup.value.trim()) sup.value = (a.services || [])[0] || ''; return; }
  if (t.id === 'g-mode') { document.getElementById('g-owner-f').hidden = t.value !== 'B'; return; }
  if (t.id === 'cs-mode') { document.getElementById('cs-owner-f').hidden = t.value !== 'B'; return; }
  if (t.id === 'rv-res') { document.getElementById('rv-to-f').hidden = t.value !== 'handover'; document.getElementById('rv-other-f').hidden = t.value !== 'handover' || val('rv-to') !== '_'; return; }
  if (t.id === 'rv-to') { document.getElementById('rv-other-f').hidden = t.value !== '_'; return; }
  if (t.dataset.desk) { S.update(s => { s.settings.desk[t.dataset.desk] = t.value; }); toast('저장 완료'); }
  if (t.dataset.cl) { S.update(s => { s.clinics.find(c => c.id === t.dataset.cl)[t.dataset.k] = t.value; }); toast('저장 완료'); }
  if (t.dataset.st) { S.update(s => { const x = s.staff.find(c => c.id === t.dataset.st); x[t.dataset.k] = t.value; if (t.dataset.k === 'name') x.short = t.value.split(' ').slice(0, -1).join(' ') || t.value; }); toast('저장 완료'); }
  if (t.dataset.set) { S.update(s => { s.settings[t.dataset.set] = Number(t.value) || 24; }); toast('저장 완료'); }
});

// 새 확인 요청·제공처 회신이 오면 알림
let known = null, knownProv = null, knownOwn = null;
function watch() {
  const s = S.get();
  if (known) {
    s.alerts.filter(a => !known.has(a.id)).forEach(a => {
      if (!locked) toast(`새 확인 요청: ${whoLabel(a)} · ${(TYPE[a.type] || ['요청'])[0]}`);
      if (document.visibilityState !== 'visible' && 'Notification' in self && Notification.permission === 'granted' && navigator.serviceWorker)
        navigator.serviceWorker.ready.then(reg => reg.showNotification('이음허브 확인 요청', { body: locked ? '새 확인 요청' : `${whoLabel(a)} · ${a.reason}`, icon: 'icons/staff-192.png', tag: a.id, data: { url: './staff.html#alerts' } })).catch(() => { });
    });
    s.cases.forEach(c => { if (c.prov && knownProv.has(c.id) && knownProv.get(c.id) !== c.prov.status && c.prov.status !== 'sent') { if (!locked) toast(`제공처 회신: ${c.provider} · ${S.PROV_WORD[c.prov.status]}`); } });
    s.cases.forEach(c => { if (c.own && knownOwn.has(c.id) && knownOwn.get(c.id) !== c.own.status && c.own.status !== 'sent') { if (!locked) toast(`기존 담당자 회신: ${S.OWN_WORD[c.own.status]} · ${resName(c.residentId)}`); } });
  }
  known = new Set(s.alerts.map(a => a.id));
  knownProv = new Map(s.cases.filter(c => c.prov).map(c => [c.id, c.prov.status]));
  knownOwn = new Map(s.cases.filter(c => c.own).map(c => [c.id, c.own.status]));
}

S.load();
S.subscribe(() => { watch(); render(); });
watch(); render(); S.hello(); if (!S.EMBED || self.__eumTicker) S.tick();
setInterval(() => { if (!S.EMBED || self.__eumTicker) S.tick(); document.querySelectorAll('.top .clock').forEach(c => { c.textContent = (S.get().clockOffset ? '점검 시각 ' : '') + S.fmtShort(S.now()); });
  if (dev.pin && !locked && Date.now() - lastTouch > 10 * 60e3) { locked = true; render(); } }, 20e3);
if (!S.EMBED && 'Notification' in self && Notification.permission === 'default') document.addEventListener('click', () => Notification.requestPermission().catch(() => { }), { once: true });
if (!S.EMBED && 'serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });
