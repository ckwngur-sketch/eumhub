// 이음 앱 — 주민용 '이음이'
import * as S from './store.js';
import { respond, chip as doChip, groupsFor } from './engine.js';
import { icon, mark, avatar, groupArt, autoTidy, sepd, dots } from './art.js';
import * as G from './gchat.js';
autoTidy();

const app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PREF = 'eum-device';
let saved = {}; try { saved = JSON.parse(localStorage.getItem(PREF) || '{}'); } catch (e) { }
const prefs = Object.assign({ fs: '', tts: false }, saved);
const savePrefs = () => { try { localStorage.setItem(PREF, JSON.stringify(prefs)); } catch (e) { } applyPrefs(); };
function applyPrefs() { const c = document.documentElement.classList; [...c].filter(x => x.startsWith('fs-')).forEach(x => c.remove(x)); if (prefs.fs) c.add('fs-' + prefs.fs); }   // 다른 클래스(시작 화면 등)는 건드리지 않는다
applyPrefs();

let route = 'home', param = null;
let revealed = new Set(), queue = [], revealTimer = null;
let ob = null; // 가입 진행 중 값

// ---------- 공통 조각 ----------
const DONGS = ['○○동', '△△동', '□□동'];
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const isMorning = (t) => Number(t.split(':')[0]) < 12;
function timeWord(t) { const [h, m] = t.split(':').map(Number); const ap = h < 12 ? '아침' : '저녁'; const h12 = h % 12 || 12; return `${ap} ${h12}시${m ? ' ' + m + '분' : ''}`; }
const everyWord = (n) => n === 1 ? '매일' : n === 2 ? '이틀에 한 번' : `${n}일에 한 번`;
const walkMin = (km) => Math.max(1, Math.round(km * 1000 / 67));
const tel = (p) => String(p || '').replace(/[^0-9]/g, '');
const chev = `<span class="chev">${icon('right', 20, 2)}</span>`;
const tag = (t, c = '') => `<span class="tag ${c}">${t}</span>`;
const sos = `<a class="sos" href="tel:119" data-a="logcall" data-name="119" aria-label="119에 전화">${icon('siren', 16, 2)}119</a>`;

// 위 막대: 홈은 표식, 탭 첫 화면은 제목, 안쪽 화면은 뒤로 + 제목
function bar(o = {}) {
  return `<header class="appbar">
    ${o.back ? `<button class="ibtn" data-a="back" aria-label="뒤로">${icon('back', 26, 2)}</button>` : ''}
    ${o.html || (o.title ? `<h1 class="ttl">${esc(o.title)}</h1>` : `<button class="brand" data-a="nav" data-to="home" aria-label="이음허브 홈">${mark(28)}<span>이음허브</span></button>`)}
    <span class="sp"></span>${o.menu ? `<button class="abtn" data-a="nav" data-to="menu">${icon('settings', 20, 2)}설정</button>` : ''}${sos}
  </header>${navigator.onLine === false ? `<div class="offbar" role="status">${icon('alert', 18, 2)}<span>인터넷 연결이 없어요. 대화와 기록은 이 휴대폰에서 그대로 쓸 수 있어요.</span></div>` : ''}`;
}
const TAB_OF = { home: 'home', chat: 'chat', groups: 'groups', group: 'groups', mygroups: 'groups', help: 'help', clinics: 'help', ask: 'help' };
const TITLE = { home: '홈', chat: '이음이와 대화', groups: '동네 모임', group: '모임 안내', gchat: '모임 채팅방', mygroups: '내 모임', help: '도움 요청', clinics: '협력 의료기관', ask: '담당자에게 요청', menu: '설정', settings: '설정', about: '안내', memory: '이음이가 기억하는 것', info: '앱 정보', onboard: '시작하기' };
function tabbar() {
  const cur = TAB_OF[route]; const r = S.me();
  const t = (k, ic, l, dot) => `<button class="${cur === k ? 'on' : ''}" data-a="nav" data-to="${k}" ${cur === k ? 'aria-current="page"' : ''}>${icon(ic, 26, cur === k ? 2.1 : 1.75)}${dot ? '<i class="dot"></i>' : ''}<span>${l}</span></button>`;
  return `<nav class="tabbar" aria-label="주 메뉴">${t('home', 'home', '홈')}${t('chat', 'chat', '대화', r && r.check.stage >= 3)}${t('groups', 'people', '모임')}${t('help', 'help', '도움')}</nav>`;
}
function inbar(id, ph = '이음이에게 말해 보세요') {
  return `<form class="inbar" data-form="${id}" autocomplete="off">
    <input name="t" id="in-${id}" placeholder="${ph}" aria-label="메시지" enterkeyhint="send">
    ${S.EMBED ? '' : `<button type="button" class="mic" data-a="mic" data-for="in-${id}" aria-label="말로 하기">${icon('mic', 22)}</button>`}
    <button type="submit" class="send" aria-label="보내기" ${S.EMBED ? '' : 'hidden'}>${icon('send', 20, 2.4)}</button>
  </form>`;
}
function toast(t) { document.querySelectorAll('.toast').forEach(x => x.remove()); const d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); }
let lastFocus = null;
function sheet(html) {
  closeLayers();
  lastFocus = document.activeElement;
  const sc = document.createElement('div'); sc.className = 'scrim'; sc.dataset.a = 'close';
  const sh = document.createElement('div'); sh.className = 'sheet'; sh.innerHTML = html; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.tabIndex = -1;
  const h = sh.querySelector('h3'); if (h) { h.id = 'sheet-title'; sh.setAttribute('aria-labelledby', 'sheet-title'); }
  document.body.append(sc, sh); app.inert = true;
  (sh.querySelector('textarea,input,select') || sh).focus();
}
function closeLayers() {
  const had = document.querySelector('.sheet');
  document.querySelectorAll('.scrim,.sheet').forEach(x => x.remove()); app.inert = false;
  if (had && lastFocus && document.contains(lastFocus)) lastFocus.focus(); lastFocus = null;
}
const cell = (to, ic, cls, title, sub, end = chev) => `<button class="cell" data-a="nav" data-to="${to}"><span class="tile ${cls}">${icon(ic, 22)}</span><span class="t"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span>${end}</button>`;

// ---------- 화면들 ----------
const PAGES = {};
const ST_WORD = { new: '전달됨', ack: '담당자 확인 중', done: '확인 끝' };
// 담당자가 이어 준 지원(주민에게는 어느 기관이 무엇을 언제 주는지만 보인다)
function linked(r) {
  const t = S.now();
  return S.get().cases.filter(c => c.residentId === r.id && (!c.closedAt || t - c.closedAt < 14 * S.DAY) && (c.agreeAt || !c.closedAt)).sort((a, b) => b.signalAt - a.signalAt);
}
function linkWord(c) {
  if (!c.agreeAt) return { b: '담당자가 맞는 곳을 찾고 있어요', s: '사정을 듣고 도와줄 수 있는 기관에 이어 드려요', tag: ['찾는 중', 'amber'] };
  if (c.providerMissing || !c.provider) return { b: c.support || '도움', s: '맡아 줄 곳을 다시 찾고 있어요', tag: ['다시 찾는 중', 'amber'] };
  const day = S.fmtDate(c.firstServiceAt || c.agreeAt).replace(/ .요일$/, '');
  if (c.arrivedAt) return { b: c.support, s: `${c.provider} · 잘 도착했어요`, tag: ['도착', ''] };
  if (c.firstServiceAt && S.now() < c.firstServiceAt) return { b: c.support, s: `${c.provider} · ${day}부터`, tag: ['연결됨', 'green'] };
  return { b: c.support, s: `${c.provider} · ${day}부터 · 받으셨는지 여쭤볼게요`, tag: ['확인 중', 'green'] };
}

PAGES.home = () => {
  const s = S.get(), r = S.me(), c = r.consents, t = S.now();
  const wait = r.check.stage >= 3;
  const l1 = wait ? '이음이가 안부를 여쭙고 있어요' : '오늘 하루는 어떠셨어요?';
  const l2 = wait ? '괜찮으시면 눌러서 알려 주세요.' : c.checkin ? `${everyWord(c.checkinEvery)} ${timeWord(c.checkinTime)}에 안부를 여쭤요` : '이야기하고 싶을 때 말 걸어 주세요';
  const next = r.signups.filter(x => x.status === 'joined').map(x => S.group(x.groupId)).filter(Boolean).map(g => ({ g, at: S.nextSession(g) })).sort((a, b) => a.at - b.at)[0];
  const ask = s.alerts.find(a => a.residentId === r.id && a.status !== 'done' && a.type === 'help');
  const ln = linked(r).find(c => c.agreeAt && c.provider && !c.providerMissing && !c.arrivedAt);
  const big = (to, ic, cls, title, sub) => `<button class="cell big" data-a="nav" data-to="${to}"><span class="tile ${cls}">${icon(ic, 28)}</span><span class="t"><b>${title}</b><small>${sub}</small></span>${chev}</button>`;
  return bar({ menu: true }) + `<main>
    <div class="greet"><div class="date">${S.fmtDate(t)}</div><h1>${r.name ? esc(r.name) + '님, ' : ''}안녕하세요</h1></div>
    <section class="status ${wait ? 'wait' : ''}">
      <div class="line1">${l1}</div><div class="line2">${l2}</div>
      <button class="btn xl" data-a="nav" data-to="chat">${icon('chat', 24, 2)}${wait ? '지금 답하기' : '이음이와 대화하기'}</button>
    </section>
    <nav class="cells bigs" aria-label="바로 가기">
      ${big(next ? 'mygroups' : 'groups', 'people', 'green', '동네 모임', next ? `다음 모임 · ${DOW[new Date(next.at).getDay()]}요일 ${S.fmtTime(next.at)}` : '이웃과 주 1회 만나요')}
      ${big('clinics', 'hospital', 'blue', '병원에 전화', '우리 동네 병원')}
      ${big(ask || ln ? 'ask' : 'help', 'headset', 'amber', '도움 요청', ln ? `${esc(ln.provider)} 연결됨` : ask ? `보낸 요청 · ${ST_WORD[ask.status]}` : '담당자에게 연락')}
    </nav>
    <footer class="foot">전화로도 같은 도움을 받을 수 있어요.<br><b>${esc(s.settings.desk.phone)}</b> · ${esc(s.settings.desk.hours)}</footer>
  </main>`;
};

// ----- 대화 -----
const SUGG = ['오늘 좀 심심해', '몸이 안 좋아'];
PAGES.chat = () => bar({ html: `<div class="who">${avatar(36)}<div><b>이음이</b><small>이음허브 대화 도우미</small></div></div>` }) + `<main><div class="chat" id="chatlist" aria-live="polite"></div>
  <div class="chatfoot"><div class="sugg">${SUGG.map(x => `<button data-a="say" data-t="${esc(x)}">${esc(x)}</button>`).join('')}</div>${inbar('chat')}</div></main>`;

function eumiRow(inner, first = true) { return `<div class="row">${first ? avatar(36) : '<span class="avsp"></span>'}<div class="col">${first ? '<span class="who">이음이</span>' : ''}${inner}</div></div>`; }
function chatHTML() {
  const s = S.get(), r = S.me(); if (!r) return '';
  const msgs = r.messages; const t = S.now();
  let out = '', prevAt = 0, prevFrom = null;
  const lastEumi = [...msgs].reverse().find(m => m.from === 'eumi');
  const lastPrompt = [...msgs].reverse().find(m => m.kind === 'prompt');
  if (!msgs.length) out += eumiRow(`<div class="bub">반가워요! 오늘 하루는 어떠셨어요?\n편하게 말 걸어 주세요.</div>`);
  let pendingShown = false;
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i];
    if (m.from === 'eumi' && !revealed.has(m.id)) {
      if (!pendingShown) { out += eumiRow(`<div class="bub typing" aria-label="이음이가 쓰는 중"><i></i><i></i><i></i></div>`, prevFrom !== 'eumi'); pendingShown = true; }
      continue;
    }
    let broke = false;
    if (m.kind === 'checkin') {
      const c = r.consents;
      out += `<div class="pill">이음이 안부 · ${everyWord(c.checkinEvery)} ${timeWord(c.checkinTime)}</div>`; broke = true;
    } else if (!prevAt || m.at - prevAt > 50 * 60e3) {
      const sameDay = new Date(m.at).toDateString() === new Date(t).toDateString();
      out += `<div class="pill">${sameDay ? '' : S.fmtDate(m.at) + ' '}${S.fmtTime(m.at)}</div>`; broke = true;
    }
    prevAt = m.at;
    if (m.from === 'me') { out += `<div class="row me"><div class="col"><div class="bub">${esc(m.text)}</div></div></div>`; prevFrom = 'me'; continue; }
    if (m.from === 'sys') { out += `<div class="sysnote">${esc(m.text)}</div>`; prevFrom = 'sys'; continue; }
    // 이음이
    const later = msgs.slice(i + 1).some(x => x.from !== 'sys');
    const noresp = m.kind === 'checkin' && !m.answered && (later || t - m.at > 6 * S.HOUR);
    out += eumiRow(`<div class="bub ${noresp ? 'faded' : ''} ${m.small ? 'small' : ''}">${esc(m.text)}</div>
      ${noresp ? '<span class="noresp">응답 없음</span>' : ''}
      ${m.chips && !m.used && (m === lastEumi || m.kind === 'feedback' || m.kind === 'neighbor' || m.kind === 'arrive') ? `<div class="chips">${m.chips.map((c, k) => `<button class="chip" data-a="chip" data-m="${m.id}" data-k="${k}">${esc(c.label)}</button>`).join('')}</div>` : ''}`, prevFrom !== 'eumi' || broke);
    if (m.card) out += cardHTML(m, r, s, m === lastPrompt);
    prevFrom = 'eumi';
  }
  return out;
}

function cardHTML(m, r, s, isLastPrompt) {
  const c = m.card;
  if (c.type === 'ok') {
    const done = m.answered;
    let h = `<div class="okwrap">${done ? `<button class="btn sm done" disabled>${icon('check', 20, 2.4)}확인했어요</button>` : `<button class="btn" data-a="okBtn" data-m="${m.id}">괜찮아요</button>`}</div>`;
    if (!done && isLastPrompt) {
      const st = S.staffById(r.consents.contactStaffId);
      h += r.consents.phoneCheck
        ? `<div class="sysnote">계속 응답이 없으면 미리 동의하신 담당자 한 곳(${esc(st ? st.short : '지정 담당자')})에서 전화로 안부를 확인해요.</div>`
        : `<div class="sysnote">전화 확인에 동의하지 않으셔서, 응답이 없어도 담당자에게 연락하지 않아요. 설정에서 바꿀 수 있어요.</div>`;
    }
    return h;
  }
  if (c.type === 'clinic' || c.type === 'call') return `<div class="inset">${clinicCard(S.clinic(c.id))}</div>`;
  if (c.type === 'groups') return `<div class="inset">${c.ids.map(id => S.group(id)).filter(Boolean).map(g => groupCard(g, r)).join('')}</div>`;
  if (c.type === 'emergency') return emergencyCard(c);
  if (c.type === 'helpmenu') return `<div class="chips chipline"><button class="chip" data-a="nav" data-to="clinics">병원에 연락하기</button><button class="chip" data-a="nav" data-to="ask">담당자에게 연락 요청</button><a class="chip red" href="tel:119" data-a="logcall" data-name="119">119 전화</a></div>`;
  if (c.type === 'helpSent') return `<div class="chips chipline"><button class="chip" data-a="nav" data-to="ask">보낸 요청 보기</button></div>`;
  return '';
}

function emergencyCard(c) {
  return `<div class="emerg">
    <a class="btn danger" href="tel:119" data-a="logcall" data-name="119">${icon('phone', 20, 2)}119에 바로 전화하기</a>
    ${c.suicide ? `<a class="btn line" href="tel:109" data-a="logcall" data-name="109">${icon('phone', 20, 2)}109 자살예방 상담 (24시간)</a>` : ''}
    ${c.alerted ? `<div class="okline">${icon('check', 18, 2.4)}<span>안전 알림 동의에 따라 <b>지정 담당자에게 확인 요청</b>을 보냈어요.</span></div>`
      : `<div class="note">안전 알림에 동의하지 않으셔서 담당자에게는 알리지 않았어요.</div>`}
    <button class="btn line sm" data-a="nav" data-to="clinics">가까운 협력 병원 보기</button>
    <div class="note plain center">119는 담당자 회신과 관계없이 언제든 누를 수 있어요</div>
  </div>`;
}

function clinicCard(cl, pick) {
  if (!cl) return '';
  return `<div class="clinic">
    <h4>${esc(cl.name)} ${tag(esc(cl.tag), 'blue')}</h4>
    <div class="rows"><span>${icon('clock', 16, 2)}${dots(esc(cl.hours))}</span>${cl.addr ? `<span>${icon('pin', 16, 2)}${sepd(esc(cl.addr), `걸어서 ${walkMin(cl.dist)}분`)}</span>` : ''}<span>${icon('phone', 16, 2)}${esc(cl.phone)}</span></div>
    <a class="btn sm tint" href="tel:${tel(cl.phone)}" data-a="logcall" data-name="${esc(cl.name)}">${icon('phone', 18, 2)}병원에 전화하기</a>
    ${pick ? `<button class="pickc" data-a="setClinic" data-c="${cl.id}" ${pick.on ? 'disabled' : ''}>${pick.on ? '자주 가는 병원이에요' : '자주 가는 병원으로 정하기'}</button>` : ''}
  </div>`;
}

function unreadAll() { const r = S.me(); return r.signups.filter(x => x.status === 'joined').reduce((a, x) => { const g = S.group(x.groupId); return a + (g ? G.unread(g, x, r.id) : 0); }, 0); }
function mySignup(r, gid) { return r.signups.find(x => x.groupId === gid && x.status === 'joined'); }
const gTags = (g) => `${tag(`${g.members}/${g.max}명`, g.members >= g.max ? 'red' : '')}${tag(esc(g.cost))}${g.beginner ? tag('초보자 가능') : ''}`;
const gLines = (g) => `<span class="gtitle">${esc(g.title)}</span><span class="gwhen">${S.groupWhenLabel(g)}</span><span class="gsub">${sepd(esc(g.place), `걸어서 ${walkMin(g.dist)}분`)}</span>`;

// 대화 속 모임 카드: 바로 신청할 수 있다
function groupCard(g, r) {
  const su = mySignup(r, g.id);
  const full = g.members >= g.max && !su;
  return `<div class="gcard">
    <div class="gtop">${groupArt(g.art)}<div class="t">${gLines(g)}</div></div>
    <div class="gmeta">${gTags(g)}</div>
    <div class="btnrow"><button class="btn sm line" data-a="nav" data-to="group/${g.id}">자세히</button>
    ${su ? `<button class="btn sm done" data-a="nav" data-to="gchat/${g.id}">${icon('check', 18, 2.4)}신청함</button>`
      : `<button class="btn sm" data-a="join" data-g="${g.id}" ${full ? 'disabled' : ''}>${full ? '마감' : '참여하기'}</button>`}</div>
  </div>`;
}

// ----- 모임 -----
PAGES.groups = () => {
  const s = S.get(), r = S.me();
  const mine = groupsFor(s, r, r.interests);
  const gs = s.groups.filter(g => g.open !== false).sort((a, b) => (mine.includes(b.id) - mine.includes(a.id)) || a.dist - b.dist);
  const joined = r.signups.filter(x => x.status === 'joined').length;
  return bar({ title: '동네 모임' }) + `<main>
    <div class="pagehead"><h1>이웃과 주 1회 만나요</h1><p>4~6명 작은 모임이에요. 닉네임만 보여요.</p></div>
    ${joined ? `<div class="cells">${cell('mygroups', 'cal', 'green', `신청한 모임 ${joined}개`, unreadAll() ? `채팅방 새 글 ${unreadAll()}개` : '다음 일정과 채팅방')}</div><div class="sect">모임 전체</div>` : ''}
    <div class="cells">${gs.length ? gs.map(g => `<button class="cell gcell" data-a="nav" data-to="group/${g.id}">${groupArt(g.art)}<span class="t">${gLines(g)}<span class="gsub">${esc(g.cost)} · ${g.members >= g.max ? '자리가 찼어요' : `${g.members}/${g.max}명`}</span></span><span class="end">${mySignup(r, g.id) ? tag('신청함', 'green') : chev}</span></button>`).join('') : '<div class="empty">지금 모집 중인 모임이 없어요.</div>'}</div>
    <footer class="foot">전화로도 신청할 수 있어요. <b>${esc(s.settings.desk.phone)}</b></footer>
  </main>`;
};

PAGES.group = (gid) => {
  const s = S.get(), r = S.me(), g = S.group(gid);
  if (!g) return PAGES.groups();
  const su = mySignup(r, gid); const nx = S.nextSession(g); const full = g.members >= g.max && !su;
  const info = (ic, k, v) => `<div class="cell">${icon(ic, 22)}<span class="t"><small>${k}</small><b>${v}</b></span></div>`;
  return bar({ back: true, title: '모임 안내' }) + `<main>
    <div class="ghero">${groupArt(g.art, 'lg')}<div><h1>${esc(g.title)}</h1><div class="gmeta">${su ? tag('신청함', 'green') : ''}${gTags(g)}</div></div></div>
    <div class="cells infos">
      ${info('cal', '다음 모임', `${S.fmtDate(nx)} ${S.fmtTime(nx)}`)}
      ${info('pin', '장소', sepd(esc(g.place), `걸어서 ${walkMin(g.dist)}분`))}
      ${info('won', '예상 비용', esc(g.cost))}
      ${info('building', '운영', esc(g.host))}
    </div>
    ${g.desc ? `<div class="card"><h3>모임 소개</h3><p>${esc(g.desc)}</p></div>` : ''}
    ${su ? rsvpCard(g, su) : ''}
    ${su ? `<div class="card"><h3>신청했어요</h3><p>모임 전날 이음이가 한 번 더 알려 드려요. 첫 모임이 끝나면 어떠셨는지 한 번만 여쭤볼게요${r.consents.firstFeedback ? '' : ' (지금은 꺼 두셨어요)'}.</p></div>` : ''}
    <footer class="foot">모임에서는 닉네임(${esc(r.nick)})만 보여요. 수급 여부나 상담 내용은 공개되지 않아요.</footer>
    <div class="cta">${su ? `<button class="btn" data-a="nav" data-to="gchat/${g.id}">${icon('chat', 20, 2)}모임 채팅방 가기${newBadge(G.unread(g, su, r.id))}</button><button class="btn sm line" data-a="leave" data-g="${g.id}">신청 취소</button>`
      : `<button class="btn" data-a="join" data-g="${g.id}" ${full ? 'disabled' : ''}>${full ? '자리가 다 찼어요' : '참여 신청하기'}</button>`}</div>
  </main>`;
};

const newBadge = (n) => n ? `<span class="nb" aria-label="새 글 ${n}개">${n > 9 ? '9+' : n}</span>` : '';
function rsvpCard(g, su) {
  const nx = S.nextSession(g); const rs = G.rsvpOf(su, g);
  const state = !rs ? '' : rs.yes ? `${icon('check', 18, 2.4)}간다고 알렸어요` : '쉰다고 알렸어요';
  return `<div class="card rsvp"><h3>다음 모임 · ${S.fmtDate(nx).replace(/^\d+월 /, '')} ${S.fmtTime(nx)}</h3>
    ${state ? `<p class="st">${state}</p>` : '<p>오실지 미리 알려 주시면 이웃들이 기다려요.</p>'}
    <div class="btnrow"><button class="btn sm ${rs && rs.yes ? 'done' : 'line'}" data-a="rsvp" data-g="${g.id}" data-v="1" aria-pressed="${!!(rs && rs.yes)}">갈게요</button><button class="btn sm ${rs && !rs.yes ? 'done' : 'line'}" data-a="rsvp" data-g="${g.id}" data-v="0" aria-pressed="${!!(rs && !rs.yes)}">이번엔 쉬어요</button></div></div>`;
}
PAGES.gchat = (gid) => {
  const g = S.group(gid); if (!g) return PAGES.groups();
  return bar({ back: true, html: `<div class="who">${groupArt(g.art, 'sm')}<div><b>${esc(g.title)}</b><small id="gsub">${gSub(g)}</small></div></div>` })
    + `<main><div class="chat" id="gchatlist" aria-live="polite"></div><div class="chatfoot"><div class="quick" id="gquick">${gQuick(g)}</div>${inbar('gchat', '이웃에게 한마디 남겨 보세요')}</div></main>`;
};
function gSub(g) {
  const r = S.me(); const rs = G.rsvpOf(mySignup(r, g.id), g); const nx = S.nextSession(g);
  return `${g.members}명 · ${S.fmtDate(nx).split(' ')[2][0]} ${S.fmtTime(nx)}${rs ? (rs.yes ? ' · 참석' : ' · 쉼') : ''}`;
}
function gQuick(g) {
  const rs = G.rsvpOf(mySignup(S.me(), g.id), g);
  const q = [['안녕하세요', '안녕하세요. 잘 부탁드려요.']];
  if (!rs || !rs.yes) q.push(['이번 주 갈게요', '이번 모임 갈게요.']);
  if (!rs || rs.yes) q.push(['이번엔 못 가요', '이번 모임은 못 가요.']);
  q.push(['뭘 챙겨 가요?', '뭘 챙겨 가면 돼요?'], ['어디서 만나요?', '어디서 만나요?']);
  return q.map(([l, t]) => `<button class="chip" data-a="gq" data-t="${esc(t)}">${esc(l)}</button>`).join('');
}
let gnote = null, gdraft = '', gTimer = null; const gSpoken = new Set();
function gchatHTML() {
  const g = S.group(param), r = S.me(); if (!g) return '';
  const t = S.now(); const vis = G.shown(g, t); const pend = G.pending(g, t);
  let out = `<div class="sysnote">같은 모임 이웃끼리 나누는 방이에요. 닉네임만 보여요.</div>`;
  let prev = null;
  vis.forEach(c => {
    if (c.rid === r.id) { out += `<div class="row me"><div class="col"><div class="bub">${esc(c.text)}</div></div></div>`; prev = '\u0000me'; return; }
    const host = G.isHost(c); const first = prev !== c.who; prev = c.who;
    out += `<div class="row${first ? '' : ' cont'}">${first ? `<span class="gav${host ? ' host' : ''}" aria-hidden="true">${host ? icon('building', 18, 2) : esc(c.who[0])}</span>` : '<span class="avsp"></span>'}<div class="col">${first ? `<span class="who">${esc(c.who)}${c.auto ? '<em class="auto">자동 안내</em>' : ''}</span>` : ''}<div class="bub">${esc(c.text)}</div></div></div>`;
  });
  if (!vis.length) out += '<div class="empty">아직 대화가 없어요. 먼저 인사해 보세요.</div>';
  if (pend.length) { const w = pend[0].who; out += `<div class="row"><span class="gav${G.isHost(pend[0]) ? ' host' : ''}" aria-hidden="true">${G.isHost(pend[0]) ? icon('building', 18, 2) : esc(w[0])}</span><div class="col"><span class="who">${esc(w)}</span><div class="bub typing" aria-label="${esc(w)} 님이 쓰는 중"><i></i><i></i><i></i></div></div></div>`; }
  if (gnote === 'sick') out += `<div class="pnote"><b>${icon('lock', 16, 2)}나에게만 보여요</b><p>몸이 불편하시면 이음이에게 말씀해 주세요.<br>가까운 병원을 알려 드려요.</p><div class="chips"><button class="chip" data-a="nav" data-to="chat">이음이와 대화</button><button class="chip" data-a="nav" data-to="clinics">병원 보기</button></div></div>`;
  if (gnote === 'low') out += `<div class="pnote"><b>${icon('lock', 16, 2)}나에게만 보여요</b><p>마음이 무거운 날엔 이음이에게 이야기해 주세요.<br>담당자에게 연락을 부탁할 수도 있어요.</p><div class="chips"><button class="chip" data-a="nav" data-to="chat">이음이와 대화</button><button class="chip" data-a="nav" data-to="ask">담당자에게 요청</button></div></div>`;
  return out;
}
// 채팅방에 올리기: 위급한 말·전화번호·주소는 한 번 묻는다
function gsend(v, force) {
  v = (v || '').trim(); if (!v) return;
  if (!force) {
    const pc = G.precheck(v);
    if (pc) { gdraft = v; return gconfirm(pc); }
  }
  let fx = null;
  S.update(s => { const g = s.groups.find(x => x.id === param); const r = S.me(); fx = G.talk(s, g, r, v); const su = r.signups.find(x => x.groupId === g.id && x.status === 'joined'); if (su) su.readAt = Math.max(...g.chat.map(c => c.at)); });
  if (fx && (fx.sick || fx.low)) gnote = fx.sick ? 'sick' : 'low';
  closeLayers(); update();
}
function gconfirm(pc) {
  if (pc.kind === 'emergency') return sheet(`<h3>${icon('alert', 22, 2)}지금 위급하신가요?</h3><p>이웃들이 함께 보는 방이라<br>바로 도와드리기 어려워요.<br>${pc.suicide ? '마음이 많이 힘드시면 109에,<br>위급하면 119에 전화하세요.' : '위급하면 지금 119에 전화하세요.'}</p>
    <div class="btns"><a class="btn danger" href="tel:119" data-a="logcall" data-name="119">119 전화</a>${pc.suicide ? '<a class="btn line" href="tel:109" data-a="logcall" data-name="109">109 상담전화</a>' : ''}<button class="btn line" data-a="gToEumi">이음이에게 말하기</button><button class="btn line sm" data-a="gAnyway">그래도 채팅방에 올리기</button></div>`);
  return sheet(`<h3>${pc.kind === 'phone' ? '전화번호가 들어 있어요' : '집 주소가 들어 있어요'}</h3><p>이 방의 이웃 모두에게 보여요.<br>그래도 올릴까요?</p><div class="btns"><button class="btn" data-a="gAnyway">올리기</button><button class="btn line sm" data-a="gFix">고쳐 쓰기</button></div>`);
}

PAGES.mygroups = () => {
  const r = S.me();
  const sus = r.signups.filter(x => x.status === 'joined');
  return bar({ back: true, title: '내 모임' }) + `<main><div class="sect">신청한 모임 ${sus.length}개</div>
    <div class="cells">${sus.length ? sus.map(x => { const g = S.group(x.groupId); if (!g) return ''; const nx = S.nextSession(g); return `<button class="cell" data-a="nav" data-to="group/${g.id}">${groupArt(g.art, 'sm')}<span class="t"><b>${esc(g.title)}</b><small>다음 ${S.fmtDate(nx)} ${S.fmtTime(nx)} · 참석 ${x.attended.length}회</small></span>${newBadge(G.unread(g, x, r.id))}${chev}</button>`; }).join('')
      : `<div class="empty">아직 신청한 모임이 없어요.</div>`}</div>
    <div class="pad"><button class="btn line" data-a="nav" data-to="groups">동네 모임 둘러보기</button></div></main>`;
};

// ----- 도움 -----
PAGES.help = () => {
  const s = S.get();
  return bar({ title: '도움 요청' }) + `<main>
    <section class="sosbox"><h2>지금 위급한가요?</h2><p>숨이 차거나 가슴이 아프면 119를 먼저 누르세요.</p>
      <a class="btn danger xl" href="tel:119" data-a="logcall" data-name="119">${icon('phone', 24, 2)}119에 전화하기</a></section>
    <div class="sect">어떤 도움이 필요하세요?</div>
    <div class="cells bigs">
      <button class="cell big" data-a="nav" data-to="clinics"><span class="tile blue">${icon('hospital', 28)}</span><span class="t"><b>병원에 전화</b><small>우리 동네 병원</small></span>${chev}</button>
      <button class="cell big" data-a="nav" data-to="ask"><span class="tile amber">${icon('headset', 28)}</span><span class="t"><b>담당자에게 요청</b><small>식사·생활·몸 걱정</small></span>${chev}</button>
      <a class="cell big" href="tel:109" data-a="logcall" data-name="109"><span class="tile">${icon('heart', 28)}</span><span class="t"><b>마음이 힘들 때</b><small>109 상담전화 · 24시간</small></span>${chev}</a>
    </div>
    <footer class="foot">${esc(s.settings.desk.name)}<br><a href="tel:${tel(s.settings.desk.phone)}"><b>${esc(s.settings.desk.phone)}</b></a> · ${esc(s.settings.desk.hours)}</footer>
  </main>`;
};

PAGES.clinics = () => {
  const s = S.get(), r = S.me();
  const cls = s.clinics.slice().sort((a, b) => (b.id === r.clinicId) - (a.id === r.clinicId) || a.dist - b.dist);
  return bar({ back: true, title: '협력 의료기관' }) + `<main>
    <div class="pagehead"><h1>우리 동네 병원</h1><p>진료 가능 여부는 병원에 직접 물어보세요.</p></div>
    <div class="cliniclist">${cls.map(c => clinicCard(c, { on: r.clinicId === c.id })).join('')}</div><div class="pad"></div>
  </main>`;
};

const REASONS = ['식사가 어려워요', '몸이 불편해요', '집에 문제가 있어요 (난방·수리 등)', '이야기 나눌 사람이 필요해요', '생활비가 걱정돼요', '병원에 같이 갈 사람이 필요해요'];
PAGES.ask = () => {
  const s = S.get(), r = S.me(); const st = S.staffById(r.consents.contactStaffId);
  const mine = s.alerts.filter(a => a.residentId === r.id).slice(0, 5); const lk = linked(r);
  return bar({ back: true, title: '담당자에게 요청' }) + `<main>
    ${lk.length ? `<div class="pagehead"><h1>이어 드린 도움</h1></div><div class="cells">${lk.map(c => { const w = linkWord(c); return `<div class="cell"><span class="t"><b>${esc(w.b)}</b><small>${esc(w.s)}</small></span>${tag(w.tag[0], w.tag[1])}</div>`; }).join('')}</div>` : ''}
    <div class="pagehead"><h1>${lk.length ? '다른 도움이 필요하세요?' : '어떤 일인가요?'}</h1><p><span class="ln">${esc(st ? st.name : '지정 담당자')} 한 곳에만 가요.</span><span class="ln">담당자가 사정을 듣고 맞는 기관에 이어 드려요.</span><span class="ln">고른 사유만 전해지고 대화 내용은 전해지지 않아요.</span></p></div>
    <div class="cells">${REASONS.map(x => `<button class="cell" data-a="askPick" data-v="${esc(x)}"><span class="t"><b>${esc(x)}</b></span>${chev}</button>`).join('')}
      <button class="cell" data-a="askOther"><span class="t"><b>직접 쓰기</b><small>짧게 적어 주세요</small></span>${chev}</button></div>
    ${mine.length ? `<div class="sect">보낸 요청</div><div class="cells">${mine.map(a => `<div class="cell"><span class="t"><b>${esc(a.reason.replace(/^긴급 표현 감지/, '긴급 표현'))}</b><small>${S.fmtShort(a.at)}${a.result ? ' · ' + esc(a.result) : ''}</small></span>${tag(ST_WORD[a.status], a.status === 'done' ? '' : a.status === 'ack' ? 'green' : 'amber')}</div>`).join('')}</div>` : ''}
    <footer class="foot">운영시간(${esc(st ? st.hours : '')}) 중에 연락드려요. 급하면 기다리지 말고 <a href="tel:119" class="red"><b>119</b></a>에 바로 전화하세요.</footer>
  </main>`;
};

// ----- 설정 첫 화면 -----
PAGES.menu = () => {
  const r = S.me(); const c = r.consents;
  const joined = r.signups.filter(x => x.status === 'joined').length;
  const fsWord = { '': '보통', l: '크게', xl: '아주 크게' }[prefs.fs];
  return bar({ back: true, title: '설정' }) + `<main>
    <button class="profile" data-a="nav" data-to="settings/me"><span class="pav">${esc((r.name || '이')[0])}</span><span class="t"><b>${esc(r.name || '이웃')}님</b><small>${esc(r.dong)} · 닉네임 ${esc(r.nick)}</small></span>${chev}</button>
    <div class="sect">안부와 동의</div>
    <div class="cells">${cell('settings/checkin', 'bell', '', '안부 메시지', c.checkin ? `${everyWord(c.checkinEvery)} ${timeWord(c.checkinTime)}` : '꺼짐')}${cell('settings/noresp', 'clock', '', '응답이 없을 때', `${c.quietDays}일 뒤에 앱이 먼저 물어요`)}${cell('settings/safety', 'shield', '', '긴급 알림과 모임', c.safetyAlert ? '동의함' : '동의 안 함')}</div>
    <div class="sect">화면</div>
    <div class="cells">${cell('settings/screen', 'type', '', '글자 크기와 소리', '', `<span class="val">${fsWord}</span>${chev}`)}</div>
    <div class="sect">내 기록</div>
    <div class="cells">${cell('mygroups', 'cal', '', '내 모임', '', `<span class="val">${joined}개</span>${chev}`)}${cell('ask', 'inbox', '', '보낸 요청')}${cell('memory', 'note', '', '이음이가 기억하는 것')}</div>
    <div class="sect">안내</div>
    <div class="cells">${cell('about', 'info', '', '이음이가 하는 일')}${cell('info', 'info', '', '앱 정보', '', `<span class="val">${S.VERSION}</span>${chev}`)}</div>
    <div class="pad"></div>
  </main>`;
};

// ----- 설정·동의 -----
const tg = (k, on, label, sub) => `<label class="sw"><span class="t"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="tg"><input type="checkbox" data-c="${k}" ${on ? 'checked' : ''}><i></i></span></label>`;
const seg = (k, val, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${String(val) === String(v) ? 'on' : ''}" data-a="cset" data-k="${k}" data-v="${v}" aria-pressed="${String(val) === String(v)}">${l}</button>`).join('')}</div>`;
const TIMES_AM = ['06:00', '07:00', '08:00', '09:00', '10:00'], TIMES_PM = ['17:00', '18:00', '19:00', '20:00', '21:00'];

function consentBlocks(c, staff) {
  const am = isMorning(c.checkinTime);
  const st = staff.find(x => x.id === c.contactStaffId);
  return {
    checkin: `<div class="consent">
      ${tg('checkin', c.checkin, '안부 메시지 받기', '이미 정기 안부전화(지자체 AI 안부확인 등)를 받으시면 꺼 두셔도 돼요.')}
      ${c.checkin ? `<div class="inner">
        ${seg('ampm', am ? 'am' : 'pm', [['am', '아침'], ['pm', '저녁']])}
        <div class="field"><select data-c="checkinTime" aria-label="시간">${(am ? TIMES_AM : TIMES_PM).map(t => `<option value="${t}" ${t === c.checkinTime ? 'selected' : ''}>${timeWord(t)}</option>`).join('')}</select></div>
        ${seg('checkinEvery', c.checkinEvery, [[1, '매일'], [2, '이틀에 한 번'], [3, '사흘에 한 번']])}
      </div>` : ''}
    </div>`,
    noresp: `<div class="consent">
      <div class="sw"><span class="t"><b>응답이 없을 때 앱이 먼저 묻기까지</b><small>이 기간 동안 답이 없으면 ‘괜찮으시면 버튼을 눌러 주세요’라고 여쭤요.</small></span></div>
      <div class="inner">${seg('quietDays', c.quietDays, [[2, '2일'], [3, '3일'], [5, '5일']])}</div>
      ${tg('phoneCheck', c.phoneCheck, '전화 확인에 동의', '확인 메시지에도 계속 답이 없으면, 담당자 한 곳이 전화로 안부를 확인해요.')}
      ${c.phoneCheck ? `<div class="inner"><div class="field"><label>연락받을 담당자 (한 곳)</label><select data-c="contactStaffId">${staff.map(x => `<option value="${x.id}" ${x.id === c.contactStaffId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
      <p class="hint">운영시간 ${esc(st ? st.hours : '')} · 같은 상황에 여러 기관이 겹쳐 연락하지 않아요.</p></div>` : ''}
    </div>`,
    safety: `<div class="consent">
      ${tg('safetyAlert', c.safetyAlert, '안전 알림에 동의', '‘숨이 너무 차’ 같은 긴급한 표현이 나오면 119 버튼을 먼저 보여 드려요. 담당자에게는 확인 요청과 사유만 가요.')}
      ${tg('firstFeedback', c.firstFeedback, '모임 첫 참여 후 한 번 여쭙기', '어떠셨는지 한 번만 물어봐요. 불편했다면 다른 활동을 고르거나 그만둘 수 있어요.')}
    </div>`,
  };
}

const SET_TITLE = { checkin: '안부 메시지', noresp: '응답이 없을 때', safety: '긴급 알림과 모임', screen: '글자 크기와 소리', me: '내 정보' };
PAGES.settings = (sub) => {
  if (!SET_TITLE[sub]) return PAGES.menu();
  const s = S.get(), r = S.me(); const c = r.consents; const b = consentBlocks(c, s.staff);
  const perm = ('Notification' in self) ? Notification.permission : 'unsupported';
  const body = {
    checkin: () => b.checkin,
    noresp: () => b.noresp,
    safety: () => b.safety,
    screen: () => `<div class="consent">
      <div class="sw"><span class="t"><b>글자 크기</b></span></div>
      <div class="inner"><div class="seg">${[['', '보통'], ['l', '크게'], ['xl', '아주 크게']].map(([v, l]) => `<button class="${prefs.fs === v ? 'on' : ''}" data-a="fs" data-v="${v}" aria-pressed="${prefs.fs === v}">${l}</button>`).join('')}</div></div>
      <label class="sw"><span class="t"><b>소리로 읽어 주기</b><small>이음이의 말을 소리 내어 읽어요</small></span><span class="tg"><input type="checkbox" data-p="tts" ${prefs.tts ? 'checked' : ''}><i></i></span></label>
      <div class="sw"><span class="t"><b>휴대폰 알림</b><small>${perm === 'granted' ? '켜져 있어요' : perm === 'denied' ? '휴대폰 설정에서 막혀 있어요' : perm === 'unsupported' ? '이 브라우저는 알림을 지원하지 않아요' : '안부 메시지가 오면 알려 드려요'}</small></span>${perm === 'default' ? '<button class="chip" data-a="notif">알림 켜기</button>' : ''}</div>
    </div>`,
    me: () => `<div class="consent" style="padding-bottom:16px">
      <div class="field"><label for="set-name">부를 이름</label><input id="set-name" data-r="name" value="${esc(r.name)}"></div>
      <div class="field"><label for="set-nick">모임에서 보일 닉네임</label><input id="set-nick" data-r="nick" value="${esc(r.nick)}"></div>
      <div class="field"><label for="set-dong">사는 동네</label><select id="set-dong" data-r="dong">${DONGS.map(d => `<option ${d === r.dong ? 'selected' : ''}>${d}</option>`).join('')}</select></div>
    </div>`,
  }[sub]();
  const consentPage = sub === 'checkin' || sub === 'noresp' || sub === 'safety';
  return bar({ back: true, title: SET_TITLE[sub] }) + `<main><div class="settop"></div>${body}
    ${consentPage ? `<p class="foot" style="padding-top:4px">동의는 언제든 바꿀 수 있어요.<br>마지막으로 바꾼 날 ${c.updatedAt ? S.fmtShort(c.updatedAt) : S.fmtShort(r.joinedAt)}</p>` : ''}
    <div class="pad"></div>
  </main>`;
};

PAGES.about = () => {
  const s = S.get();
  return bar({ back: true, title: '안내' }) + `<main>
    <div class="ghero">${avatar(64)}<div><h1>이음이</h1><p class="gsub">이음허브 앱의 대화 도우미예요. 사람이 아니고, 정해진 범위에서만 답해요.</p></div></div>
    <div class="card" style="margin-top:0"><h3>이음이가 하는 일</h3><ul><li>원하는 시간에 가볍게 안부를 여쭤요.</li><li>누군가와 시간을 보내고 싶다고 하시면 그때 동네 모임을 알려 드려요.</li><li>몸이 아프다고 하시면 동네 협력 의료기관을 이어 드려요.</li><li>생활이 어려우시면 담당자가 맞는 기관에 이어 드리고, 도움이 잘 도착했는지 여쭤봐요.</li><li>긴급한 표현이 나오면 병원 안내보다 119가 먼저예요.</li><li>모임 채팅방에서는 닉네임만 보여요. 전화번호나 위급한 말은 올리기 전에 한 번 더 여쭤봐요.</li></ul></div>
    <div class="card"><h3>이음이가 하지 않는 일</h3><ul><li>카메라와 녹음을 쓰지 않아요.</li><li>대화 내용을 담당자에게 보내지 않아요. 확인 요청과 사유만 가요.</li><li>모임 이웃에게 수급 여부나 상담 내용을 알리지 않아요.</li><li>이음이의 판단에는 한계가 있어요. 급할 때는 119를 직접 누르세요.</li></ul></div>
    <div class="card"><h3>앱이 어려우면</h3><p>${esc(s.settings.desk.name)}<br>${esc(s.settings.desk.hours)} · ${esc(s.settings.desk.phone)}<br>창구와 전화로도 같은 모임을 신청할 수 있어요.</p></div>
    <div class="pad"></div></main>`;
};

// ----- 이음이가 기억하는 것 -----
PAGES.memory = () => {
  const r = S.me(); const f = S.facts(r);
  const rows = [['부르는 이름', r.name], ['좋아하는 활동', r.interests.join(', ')], ['함께 지내는 친구', f.petName], ['자신 있는 음식', f.dish], ['지난번에 드신 것', f.lastMeal], ['요즘 보시는 것', f.tv], ['자주 가는 병원', (S.clinic(r.clinicId) || {}).name]].filter(x => x[1]);
  const fo = Object.keys(f.follow || {}); const FO = { sick: '몸 상태', sleep: '잠', meal: '식사', low: '마음' };
  return bar({ back: true, title: '이음이가 기억하는 것' }) + `<main>
    <div class="pagehead"><h1>대화하면서<br>기억해 둔 것이에요</h1><p>이 휴대폰에만 저장되고 담당자에게 전해지지 않아요.</p></div>
    <div class="cells">${rows.length ? rows.map(([k, v]) => `<div class="cell"><span class="t"><small>${k}</small><b>${esc(v)}</b></span></div>`).join('') : '<div class="empty">아직 기억해 둔 것이 없어요.<br>이야기를 나누면서 하나씩 기억할게요.</div>'}</div>
    ${fo.length ? `<div class="sect">다음 안부에서 먼저 여쭐 일</div><div class="cells">${fo.map(k => `<div class="cell"><span class="t"><b>${FO[k] || k}</b><small>지난 대화에서 마음에 걸린다고 하셨어요</small></span></div>`).join('')}</div>` : ''}
    <div class="pad"><button class="btn line sm" data-a="forget" ${rows.length || fo.length ? '' : 'disabled'}>기억한 것 지우기</button><p class="fine">이름과 좋아하는 활동, 자주 가는 병원은 설정과 모임 신청에 쓰여서 남아요. 대화 기록은 지워지지 않아요.</p></div>
  </main>`;
};

// ----- 앱 정보 -----
PAGES.info = () => {
  const s = S.get(), r = S.me();
  const row = (k, v) => `<div class="cell"><span class="t"><small>${k}</small><b>${v}</b></span></div>`;
  return bar({ back: true, title: '앱 정보' }) + `<main>
    <div class="ghero">${mark(56)}<div><h1>이음허브</h1><p class="gsub">버전 ${S.VERSION}</p></div></div>
    <div class="cells">${row('가입한 날', S.fmtDate(r.joinedAt))}${row('동의를 마지막으로 바꾼 날', S.fmtShort(r.consents.updatedAt || r.joinedAt))}${row('문의', `${esc(s.settings.desk.name)}<br>${esc(s.settings.desk.phone)}`)}</div>
    <div class="card"><h3>개인정보는 이렇게 다뤄요</h3><ul><li>대화와 설정은 이 휴대폰 안에 저장돼요.</li><li>담당자에게는 도움 요청, 긴급 표현, 안부 무응답 때 ‘확인 요청’과 ‘사유’만 가요. 대화 내용은 가지 않아요.</li><li>카메라, 위치, 연락처, 녹음 파일을 쓰지 않아요. 말로 하기는 누른 동안만 글자로 바꿔요.</li><li>동의는 설정에서 언제든 바꾸거나 철회할 수 있어요.</li></ul></div>
    <div class="card"><h3>오픈소스</h3><p>글꼴 Pretendard <span class="nb">(SIL Open Font License 1.1)</span><br>아이콘 Lucide <span class="nb">(ISC License)</span></p></div>
    <div class="sect">내 기록</div>
    <div class="cells"><button class="cell" data-a="missed"><span class="t"><b>이음이가 못 알아들은 말</b><small>이 휴대폰에만 남아요. 어디에도 보내지 않아요</small></span><span class="val">${(r.missed || []).length}개</span>${chev}</button><button class="cell" data-a="wipe"><span class="t"><b>앱 초기화</b><small>이 휴대폰의 대화와 설정을 지우고 처음부터 시작해요</small></span>${chev}</button></div>
    <div class="pad"></div></main>`;
};

// ----- 가입(설명·동의) -----
function obDefaults() {
  const s = S.get();
  return { step: 0, name: '', nick: '', dong: DONGS[0], via: 'app', code: '', invite: null, c: { checkin: true, checkinTime: '19:00', checkinEvery: 1, quietDays: 3, contactStaffId: s.staff[0].id, phoneCheck: false, safetyAlert: false, firstFeedback: true } };
}
PAGES.onboard = () => {
  if (!ob) ob = obDefaults();
  const s = S.get(); const st = ob.step;
  const b = consentBlocks(ob.c, s.staff);
  const top = (n) => `<div class="obtop"><button class="ibtn" data-a="obPrev" aria-label="이전">${icon('back', 26, 2)}</button>${n ? `<span class="step">${n} / 5</span>` : ''}</div>${n ? `<div class="progress" role="progressbar" aria-valuemin="1" aria-valuemax="5" aria-valuenow="${n}"><i style="width:${n * 20}%"></i></div>` : ''}`;
  const foot = (next = '다음') => `<div class="obfoot"><button class="btn" data-a="obNext">${next}</button></div>`;
  let body = '';
  if (st === 0) body = `<div class="welcome">${mark(56)}<h1>당신의 안부를<br>이어볼까요?</h1><p><span class="ln">이음허브는 동네 이웃과 병원,</span><span class="ln">담당자를 이어 드려요.</span></p>
      <ul class="feats">
        <li><span class="tile green">${icon('chat', 22)}</span><span><b>원하는 시간에 안부 나누기</b><small>답하기 싫은 날은 안 하셔도 괜찮아요</small></span></li>
        <li><span class="tile green">${icon('people', 22)}</span><span><b>같은 동네 소모임</b><small>취미를 미리 고르지 않아도 돼요</small></span></li>
        <li><span class="tile green">${icon('hospital', 22)}</span><span><b>아플 때 병원·담당자 연결</b><small>급할 때는 119가 먼저예요</small></span></li>
      </ul></div>
    <div class="obfoot"><button class="btn" data-a="obNext">시작하기</button><button class="btn line" data-a="obCode">${icon('key', 20, 2)}초대 코드로 시작하기</button></div>`;
  if (st === 'code') body = `${top()}<h2>초대 코드를<br>입력해 주세요</h2><p class="lead">창구에서 등록할 때 받은 숫자 6자리예요.</p>
    <div class="field code"><input data-ob="code" id="ob-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" value="${esc(ob.code)}" placeholder="000000" aria-label="초대 코드 6자리"></div>
    <p class="fine">코드가 없으면 뒤로 가서 ‘시작하기’를 누르세요. 창구(${esc(s.settings.desk.phone)})에서 다시 받을 수도 있어요.</p>${foot('확인')}`;
  if (st === 1 && ob.invite) body = `${top(1)}<h2>${esc(ob.name)}님,<br>맞으신가요?</h2><p class="lead">창구에서 등록한 정보를 이 휴대폰과 이어요.</p>
    <div class="found"><span class="tile green">${icon('user', 22)}</span><span><b>${esc(ob.name)}</b><small>${esc(ob.dong)} · 창구 등록</small></span></div>
    <div class="field"><label for="ob-nick">모임에서 보일 닉네임</label><input id="ob-nick" data-ob="nick" value="${esc(ob.nick)}" placeholder="예: 당구 김씨"></div>
    <p class="fine">본인이 아니면 뒤로 가서 코드를 다시 확인해 주세요.</p>${foot('네, 맞아요')}`;
  else if (st === 1) body = `${top(1)}<h2>어떻게 불러 드릴까요?</h2><p class="lead">이름 대신 편한 호칭도 괜찮아요.</p>
    <div class="field"><label for="ob-name">부를 이름</label><input id="ob-name" data-ob="name" value="${esc(ob.name)}" placeholder="예: 김철수, 철수 아저씨" autocomplete="off"></div>
    <div class="field"><label for="ob-nick">모임에서 보일 닉네임</label><input id="ob-nick" data-ob="nick" value="${esc(ob.nick)}" placeholder="예: 당구 김씨" autocomplete="off"></div>
    <div class="field"><label for="ob-dong">사는 동네</label><select id="ob-dong" data-ob="dong">${DONGS.map(d => `<option ${d === ob.dong ? 'selected' : ''}>${d}</option>`).join('')}</select></div>${foot()}`;
  if (st === 2) body = `${top(2)}<h2>안부 메시지를<br>언제 보내 드릴까요?</h2><p class="lead">“오늘은 어떻게 보내셨어요?” 같은 가벼운 질문을 보내 드려요.</p>${b.checkin}${foot()}`;
  if (st === 3) body = `${top(3)}<h2>답이 없을 때는<br>이렇게 해요</h2>
    <ul class="steps"><li><i>1</i><span>정한 기간 동안 안부에 답이 없으면</span></li><li><i>2</i><span>앱이 먼저 <b>‘괜찮으시면 버튼을 눌러 주세요’</b>라고 여쭤요</span></li><li><i>3</i><span>그래도 답이 없고 <b>전화 확인에 동의한 경우에만</b> 담당자 한 곳이 전화로 확인해요</span></li></ul>
    <p class="fine" style="margin-top:0">외출했거나 휴대폰을 안 본 것일 수도 있어서, 바로 담당자에게 알리지 않아요.</p>${b.noresp}${foot()}`;
  if (st === 4) body = `${top(4)}<h2>긴급할 때와<br>모임 뒤 확인</h2><p class="lead">긴급한 표현이 나오면 동의와 관계없이 119 버튼을 먼저 크게 보여 드려요.</p>${b.safety}${foot()}`;
  if (st === 5) {
    const perm = ('Notification' in self) ? Notification.permission : 'unsupported';
    const c = ob.c; const stf = s.staff.find(x => x.id === c.contactStaffId);
    body = `${top(5)}<h2>이렇게 시작할게요</h2>
      <div class="card"><dl class="kv">
        <dt>안부</dt><dd>${c.checkin ? `${everyWord(c.checkinEvery)} ${timeWord(c.checkinTime)}` : '받지 않음'}</dd>
        <dt>먼저 묻기</dt><dd>${c.checkin ? `답이 없고 ${c.quietDays}일 지나면` : '하지 않음'}</dd>
        <dt>전화 확인</dt><dd>${c.phoneCheck ? esc(stf ? stf.short : '') : '동의 안 함'}</dd>
        <dt>안전 알림</dt><dd>${c.safetyAlert ? '동의' : '동의 안 함'}</dd>
        <dt>모임 뒤 확인</dt><dd>${c.firstFeedback ? '동의' : '동의 안 함'}</dd></dl></div>
      <p class="fine">모든 동의는 홈 위쪽의 ‘설정’에서 언제든 바꾸거나 철회할 수 있어요.</p>
      <div class="obfoot">${perm === 'default' ? '<button class="btn line sm" data-a="notif">휴대폰 알림 켜기</button>' : ''}<button class="btn" data-a="obNext">이음허브 시작하기</button></div>`;
  }
  return `<main class="ob">${body}</main>`;
};

function finishOnboard() {
  const o = ob; ob = null;
  S.update(s => {
    const t = S.now();
    let r = o.invite && s.residents.find(x => x.id === o.invite);
    if (r) { // 창구에서 등록한 기록에 이 휴대폰을 잇는다
      r.nick = o.nick.trim() || r.nick || (r.name ? r.name[0] + '씨' : '이웃'); r.usesApp = true; r.consents = Object.assign({}, r.consents, o.c, { updatedAt: t });
      r.check = { lastReplyAt: t, lastSentAt: t, stage: 0 }; r.invite.usedAt = t; (r.notes = r.notes || []).push('초대 코드로 앱 연결');
    } else {
      r = {
        id: S.uid('r'), name: o.name.trim(), nick: (o.nick.trim() || (o.name.trim() ? o.name.trim()[0] + '씨' : '이웃')), age: null, dong: o.dong, phone: '', via: o.via, usesApp: true, onboarded: true,
        joinedAt: t, consents: Object.assign({}, o.c, { updatedAt: t }), interests: [], messages: [], signups: [],
        check: { lastReplyAt: t, lastSentAt: t, stage: 0 }, ctx: {}, neighbor: null, meals: [], notes: [], clinicId: null,
      };
      s.residents.push(r);
    }
    s.meId = r.id;
    S.pushMsg(r, { from: 'eumi', text: `반가워요${r.name ? ', ' + r.name + '님' : ''}! ${r.consents.checkin ? everyWord(r.consents.checkinEvery) + ' ' + timeWord(r.consents.checkinTime) + '에 안부 여쭐게요. ' : ''}이야기하고 싶을 땐 언제든 말 걸어 주세요.` });
  });
  revealed = new Set(S.me().messages.map(m => m.id));
  go('home');
}

// ---------- 길 찾기 ----------
function parseHash() {
  const h = decodeURIComponent(location.hash.slice(1)) || 'home';
  const [a, b] = h.split('/'); return [a, b];
}
function go(to) { if (location.hash.slice(1) === to) render(); else location.hash = to; }
addEventListener('hashchange', () => render());

function paint() {
  const tabbed = route !== 'onboard' && route !== 'gchat';
  app.className = (tabbed ? 'tabbed' : '') + (route === 'chat' || route === 'gchat' ? ' chatting' : '');
  app.innerHTML = PAGES[route](param) + (tabbed ? tabbar() : '');
}
function render() {
  closeLayers();
  if (!S.me()) { route = 'onboard'; }
  else { [route, param] = parseHash(); if (!PAGES[route] || route === 'onboard') route = 'home'; }
  if (route === 'chat') { const r = S.me(); r.messages.forEach(m => revealed.add(m.id)); }
  if (route === 'gchat' && S.me() && !mySignup(S.me(), param)) { route = 'group'; history.replaceState(null, '', '#group/' + param); }   // 신청한 사람만 채팅방에 들어간다
  if (route !== 'gchat') gnote = null;
  if (route === 'gchat') { const g = S.group(param); if (g) { G.shown(g).forEach(c => gSpoken.add(c.id)); S.update(() => { const su = mySignup(S.me(), g.id); if (su) su.readAt = S.now(); }); } }
  paint();
  document.title = (TITLE[route] ? TITLE[route] + ' · ' : '') + '이음허브';
  window.scrollTo(0, 0);
  update(true);
}

// 저장소가 바뀌었을 때: 입력 중인 칸을 지키며 바뀐 부분만
function update(first) {
  if (!S.me() && route !== 'onboard') return render();
  if (route === 'chat') {
    const box = document.getElementById('chatlist'); if (!box) return;
    const r = S.me();
    r.messages.forEach(m => { if (m.from === 'eumi' && !revealed.has(m.id) && !queue.includes(m.id)) queue.push(m.id); });
    box.innerHTML = chatHTML();
    pumpReveal();
    requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight));
  } else if (route === 'gchat') {
    const box = document.getElementById('gchatlist'); if (!box) return;
    const g = S.group(param); if (!g) return;
    box.innerHTML = gchatHTML(); requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight));
    const qk = document.getElementById('gquick'); if (qk) qk.innerHTML = gQuick(g);
    const sub = document.getElementById('gsub'); if (sub) sub.innerHTML = gSub(g);
    G.shown(g).forEach(c => { if (gSpoken.has(c.id)) return; gSpoken.add(c.id); if (c.rid !== S.me().id) speak(`${c.who}. ${c.text}`); });
    clearTimeout(gTimer); const p = G.pending(g); if (p.length) gTimer = setTimeout(() => update(), Math.max(60, p[0].at - S.now() + 40));
  } else if (!first && route !== 'onboard') {
    // 다른 화면은 입력칸이 없으면 다시 그린다
    const act = document.activeElement;
    if (act && /INPUT|SELECT|TEXTAREA/.test(act.tagName)) return;
    const y = scrollY; paint(); scrollTo(0, y);
  }
}

// 이음이 메시지를 하나씩(타자 치듯) 보여 주기. 긴급은 바로.
function pumpReveal() {
  if (revealTimer || !queue.length) return;
  const r = S.me(); const id = queue[0]; const m = r.messages.find(x => x.id === id);
  const backlog = queue.length > 2 || (m && m.at < S.now() - 90e3);
  const delay = !m || backlog ? 0 : (m.kind === 'emergency' ? 0 : Math.min(1400, 450 + m.text.length * 12));
  revealTimer = setTimeout(() => {
    revealTimer = null; queue.shift(); revealed.add(id);
    if (m) onReveal(m);
    update();
  }, delay);
}
function speak(text) { if (prefs.tts && 'speechSynthesis' in self && text) { const u = new SpeechSynthesisUtterance(text.replace(/\n/g, ' ')); u.lang = 'ko-KR'; u.rate = .95; speechSynthesis.speak(u); } }
function onReveal(m) {
  speak(m.text);
  if (m.card && m.card.type === 'call' && m.card.auto && !m.dialed) {
    const cl = S.clinic(m.card.id); m.dialed = true;
    if (cl) setTimeout(() => { location.href = 'tel:' + tel(cl.phone); }, 400);
  }
}

// ---------- 보내기 ----------
function send(text) {
  text = (text || '').trim(); if (!text) return;
  S.update(s => respond(s, S.me(), text));
  if (route !== 'chat') go('chat'); else update();
}

// ---------- 음성 입력 ----------
let rec = null;
function voice(btn) {
  const SR = self.SpeechRecognition || self.webkitSpeechRecognition;
  if (!SR) { toast('이 브라우저에서는 말로 입력할 수 없어요. 글로 입력해 주세요.'); return; }
  if (rec) { rec.stop(); return; }
  const input = document.getElementById(btn.dataset.for);
  rec = new SR(); rec.lang = 'ko-KR'; rec.interimResults = true; rec.maxAlternatives = 1;
  btn.classList.add('on'); toast('말씀하세요. 듣고 있어요.');
  let final = '';
  rec.onresult = (e) => { let t = ''; for (const r of e.results) t += r[0].transcript; if (input) input.value = t; final = t; syncSendBtn(input); };
  rec.onerror = (e) => { if (e.error === 'not-allowed') toast('마이크 사용을 허용해 주세요.'); };
  rec.onend = () => {
    btn.classList.remove('on'); rec = null;
    if (final.trim()) {
      if (btn.dataset.for === 'in-gchat') { /* 채팅방은 확인 후 보내기 */ }
      else { if (input) input.value = ''; send(final); }
    }
  };
  rec.start();
}
function syncSendBtn(input) {
  const f = input && input.form; if (!f) return;
  const has = !!input.value.trim();
  const mic = f.querySelector('.mic'); if (!mic) return;
  f.querySelector('.send').hidden = !has; mic.hidden = has;
}

// ---------- 동작 ----------
function setConsent(k, v) {
  if (route === 'onboard') {
    if (k === 'ampm') { ob.c.checkinTime = v === 'am' ? '08:00' : '19:00'; }
    else ob.c[k] = (k === 'checkinEvery' || k === 'quietDays') ? Number(v) : v;
    paint(); return;
  }
  S.update(s => {
    const r = S.me(); const c = r.consents;
    if (k === 'ampm') c.checkinTime = v === 'am' ? '08:00' : '19:00';
    else c[k] = (k === 'checkinEvery' || k === 'quietDays') ? Number(v) : v;
    if (k === 'checkinTime' || k === 'checkinEvery' || k === 'ampm') r.check.lastSentAt = S.now();
    c.updatedAt = S.now();
  });
  toast('바꿨어요');
}

const ACT = {
  nav: (el) => go(el.dataset.to),
  back: () => { if (history.length > 1) history.back(); else go('home'); },
  close: closeLayers,
  mic: (el) => voice(el),
  say: (el) => send(el.dataset.t),
  chip: (el) => {
    const r = S.me(); const m = r.messages.find(x => x.id === el.dataset.m); if (!m || m.used) return;
    const c = m.chips[Number(el.dataset.k)];
    if (c.act === 'nav') return go(c.to); // 화면 이동 칩은 여러 번 눌러도 된다
    S.update(s => { const mm = S.me().messages.find(x => x.id === m.id); mm.used = true; doChip(s, S.me(), c); });
  },
  okBtn: () => {
    S.update(s => { const r = S.me(); S.pushMsg(r, { from: 'me', text: '괜찮아요' }); S.markReplied(s, r); S.pushMsg(r, { from: 'eumi', text: '알려 주셔서 고마워요. 다행이에요!\n오늘 하루는 어떻게 보내셨어요?' }); });
  },
  join: (el) => {
    const gid = el.dataset.g; const g = S.group(gid);
    S.update(s => {
      const r = S.me(); const g2 = s.groups.find(x => x.id === gid);
      let su = r.signups.find(x => x.groupId === gid);
      if (su) { su.status = 'joined'; su.at = S.now(); su.firstAt = S.nextSession(g2); su.askedFirst = false; }
      else r.signups.push({ groupId: gid, at: S.now(), status: 'joined', attended: [], firstAt: S.nextSession(g2), askedFirst: false });
      g2.members = Math.min(g2.max, g2.members + 1);
      if (!r.interests.includes(g2.interest)) r.interests.push(g2.interest);
      const nx = S.nextSession(g2);
      S.pushMsg(r, { from: 'eumi', text: `${g2.title} 신청이 끝났어요. 첫 모임은 ${S.fmtDate(nx)} ${S.fmtTime(nx)}이에요. 원하시면 모임 채팅방에서 미리 인사해 보세요.` });
    });
    toast(`${g.title} 신청했어요`);
  },
  leave: (el) => {
    const gid = el.dataset.g;
    S.update(s => { const r = S.me(); const su = r.signups.find(x => x.groupId === gid); if (su) su.status = 'left'; const g = s.groups.find(x => x.id === gid); g.members = Math.max(0, g.members - 1); });
    toast('신청을 취소했어요'); render();
  },
  gq: (el) => gsend(el.dataset.t),
  gAnyway: () => gsend(gdraft, true),
  gFix: () => { closeLayers(); const i = document.getElementById('in-gchat'); if (i) { i.value = gdraft; syncSendBtn(i); i.focus(); } },
  gToEumi: () => { closeLayers(); send(gdraft); },
  rsvp: (el) => {
    const gid = el.dataset.g, yes = el.dataset.v === '1';
    const rs = G.rsvpOf(mySignup(S.me(), gid), S.group(gid)); if (rs && rs.yes === yes) return;
    S.update(s => { const g = s.groups.find(x => x.id === gid); G.quickRsvp(s, g, S.me(), yes); });
    toast(yes ? '간다고 모임방에 알렸어요' : '쉰다고 모임방에 알렸어요'); const y = scrollY; paint(); scrollTo(0, y);
  },
  setClinic: (el) => { S.update(() => { S.me().clinicId = el.dataset.c; }); toast('자주 가는 병원으로 정했어요'); },
  logcall: (el) => { if (!S.me()) return; S.update(() => S.pushMsg(S.me(), { from: 'sys', kind: 'call', text: `${el.dataset.name}에 전화를 걸었어요.` })); },
  askPick: (el) => askConfirm(el.dataset.v),
  askOther: () => sheet(`<h3>직접 쓰기</h3><p>짧게 적어 주세요. 이 글이 사유로 담당자에게 전해져요.</p><div class="field"><textarea id="askfree" rows="3" maxlength="80" placeholder="예: 보일러가 고장 났어요" aria-label="요청 내용"></textarea></div><div class="btns"><button class="btn" data-a="askFree">요청 보내기</button><button class="btn line sm" data-a="close">닫기</button></div>`),
  askFree: () => { const v = (document.getElementById('askfree').value || '').trim(); if (!v) return toast('내용을 적어 주세요'); sendAsk(v); },
  askSend: (el) => sendAsk(el.dataset.v),
  cset: (el) => setConsent(el.dataset.k, el.dataset.v),
  fs: (el) => { prefs.fs = el.dataset.v; savePrefs(); render(); },
  notif: async () => { if (!('Notification' in self)) return; await Notification.requestPermission(); if (route === 'onboard') paint(); else render(); },
  forget: () => sheet(`<h3>기억한 것을 지울까요?</h3><p>함께 지내는 친구 이름, 음식, 보시는 방송처럼 대화에서 기억해 둔 것이 지워져요.</p><div class="btns"><button class="btn danger" data-a="forgetYes">지우기</button><button class="btn line sm" data-a="close">취소</button></div>`),
  forgetYes: () => { S.update(() => { S.me().facts = {}; }); closeLayers(); toast('지웠어요'); render(); },
  missed: () => { const l = S.me().missed || []; sheet(`<h3>이음이가 못 알아들은 말</h3>${l.length ? `<ul class="missed">${l.map(x => `<li>${esc(x.t)}<small>${S.fmtShort(x.at)}</small></li>`).join('')}</ul>` : '<p>아직 없어요.</p>'}<div class="btns">${l.length ? '<button class="btn line" data-a="missedClear">모두 지우기</button>' : ''}<button class="btn" data-a="close">닫기</button></div>`); },
  missedClear: () => { S.update(s => { const r = s.residents.find(x => x.id === s.meId); if (r) r.missed = []; }); closeLayers(); toast('지웠어요'); },
  wipe: () => sheet(`<h3>처음부터 다시 할까요?</h3><p>이 휴대폰에 저장된 이음이 대화와 설정이 지워져요.</p><div class="btns"><button class="btn danger" data-a="wipeYes">지우고 다시 하기</button><button class="btn line sm" data-a="close">취소</button></div>`),
  wipeYes: () => {
    S.update(s => {
      const r = S.me();
      if (r && r.invite) { r.usesApp = false; r.invite.usedAt = null; r.messages = []; } // 창구 등록 기록은 남기고 휴대폰 연결만 푼다
      else { s.residents = s.residents.filter(x => x.id !== s.meId); s.alerts = s.alerts.filter(a => a.residentId !== s.meId); }
      s.meId = null;
    });
    closeLayers(); location.hash = ''; render();
  },
  obCode: () => { ob.step = 'code'; paint(); const i = document.getElementById('ob-code'); if (i) i.focus(); },
  obNext: () => {
    if (ob.step === 'code') {
      const r = S.residentByCode(ob.code);
      if (!r) { toast('코드를 다시 확인해 주세요'); const i = document.getElementById('ob-code'); if (i) i.focus(); return; }
      ob.invite = r.id; ob.name = r.name; ob.nick = r.nick || ''; ob.dong = r.dong; ob.via = '창구';
      ob.c = Object.assign({}, ob.c, r.consents); ob.step = 1; paint(); scrollTo(0, 0); return;
    }
    if (ob.step === 1 && !ob.name.trim()) { toast('부를 이름을 적어 주세요'); document.querySelector('[data-ob="name"]').focus(); return; }
    if (ob.step >= 5) return finishOnboard();
    ob.step++; paint(); scrollTo(0, 0);
  },
  obPrev: () => {
    if (ob.step === 'code') ob.step = 0;
    else if (ob.step === 1) { ob.step = ob.invite ? 'code' : 0; if (ob.invite) { ob.invite = null; ob.name = ''; ob.nick = ''; } }
    else ob.step = Math.max(0, ob.step - 1);
    paint();
  },
};
function askConfirm(reason) {
  const r = S.me(); const st = S.staffById(r.consents.contactStaffId);
  sheet(`<h3>담당자에게 요청할까요?</h3><p><b>${esc(st ? st.name : '지정 담당자')}</b>에게 ‘${esc(reason)}’라는 <b>사유만</b> 전해져요. 운영시간(${esc(st ? st.hours : '')}) 중에 연락드려요.</p>
    <div class="btns"><button class="btn" data-a="askSend" data-v="${esc(reason)}">요청 보내기</button><button class="btn line sm" data-a="close">취소</button></div>`);
}
function sendAsk(reason) {
  S.update(s => { const r = S.me(); S.raiseAlert(s, r, 'help', reason); S.markReplied(s, r); S.pushMsg(r, { from: 'eumi', text: `담당자에게 ‘${reason}’ 요청을 보냈어요.\n연락드려서 사정을 듣고, 도와줄 수 있는 곳에 이어 드릴게요.` }); });
  closeLayers(); toast('요청을 보냈어요'); render();
}

// 미리보기에서는 전화가 걸리지 않으므로 번호를 보여 준다
function telNotice(href) {
  const n = href.replace('tel:', '');
  sheet(`<h3>${icon('phone', 22, 2)}${esc(n)}</h3><p>휴대폰에 설치한 앱에서는 여기서 바로 전화가 걸려요. 이 미리보기에서는 전화가 걸리지 않아요.</p><div class="btns"><button class="btn line sm" data-a="close">닫기</button></div>`);
}
document.addEventListener('click', (e) => {
  const t = S.EMBED && e.target.closest('a[href^="tel:"]');
  if (t) { e.preventDefault(); if (t.dataset.a === 'logcall') ACT.logcall(t); telNotice(t.getAttribute('href')); return; }
  const el = e.target.closest('[data-a]'); if (!el) return;
  const f = ACT[el.dataset.a]; if (!f) return;
  if (el.tagName === 'A' && el.dataset.a === 'logcall') { f(el); return; } // tel: 링크는 그대로 열림
  e.preventDefault(); f(el);
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault();
  const input = f.querySelector('input'); const v = input.value; input.value = ''; syncSendBtn(input);
  if (f.dataset.form === 'gchat') { gsend(v); return; }
  send(v);
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.closest && t.closest('form[data-form]')) syncSendBtn(t);
  if (t.dataset.ob === 'code') t.value = t.value.replace(/\D/g, '').slice(0, 6);
  if (t.dataset.ob) ob[t.dataset.ob] = t.value;
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.ob && route === 'onboard') { e.preventDefault(); ACT.obNext(); } });
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.c) setConsent(t.dataset.c, t.type === 'checkbox' ? t.checked : t.value);
  if (t.dataset.p) { prefs[t.dataset.p] = t.checked; savePrefs(); toast(t.checked ? '소리로 읽어 드릴게요' : '읽어 주기를 껐어요'); }
  if (t.dataset.r) { S.update(() => { S.me()[t.dataset.r] = t.value; }); toast('저장했어요'); }
  if (t.dataset.ob) ob[t.dataset.ob] = t.value;
});

// ---------- 알림 ----------
self.__eumNotify = (msg) => {
  if (document.visibilityState === 'visible') return;
  if (!('Notification' in self) || Notification.permission !== 'granted' || !navigator.serviceWorker) return;
  navigator.serviceWorker.ready.then(reg => reg.showNotification('이음이', { body: msg.text, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'eum-' + msg.kind, data: { url: './#chat' } })).catch(() => { });
};

addEventListener('online', () => { if (route !== 'onboard') paint(), update(true); toast('인터넷에 다시 연결됐어요'); });
addEventListener('offline', () => { if (route !== 'onboard') paint(), update(true); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.querySelector('.sheet')) { closeLayers(); return; }
  if (e.key === 'Tab') { const sh = document.querySelector('.sheet'); if (!sh) return; // 창 안에서만 초점이 돈다
    const fs = [...sh.querySelectorAll('button,a[href],input,select,textarea')].filter(x => !x.disabled); if (!fs.length) return;
    const first = fs[0], last = fs[fs.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === sh)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
});

// ---------- 시작 ----------
S.load();
if (S.me()) revealed = new Set(S.me().messages.map(m => m.id));
self.__eumTicker = true;
S.subscribe(() => update());
render();
S.hello();
S.tick();
setInterval(() => S.tick(), 20e3);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') S.tick(); });
if (!S.EMBED && 'serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });
