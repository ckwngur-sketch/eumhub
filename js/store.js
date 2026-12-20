// 이음허브 데이터 저장소
// - 서버 없이 이 기기(브라우저)의 localStorage 에 저장한다.
// - 주민 앱과 담당자 앱을 같은 기기에서 열면 BroadcastChannel 로 바로 이어진다.
// - 점검용 시계: 담당자 앱 설정에서 시각을 앞당겨 안부 확인 단계와 사례 기한을 점검할 수 있다.

const KEY = 'eumhub-v4';
const V = 5;
export const VERSION = '1.4.0';
const HOUR = 3600e3, DAY = 24 * HOUR;
export { HOUR, DAY };

let state = null;
const listeners = new Set();
const chan = ('BroadcastChannel' in self) ? new BroadcastChannel('eumhub') : null;

export const uid = (p = 'id') => p + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

export function now() { return Date.now() + ((state && state.clockOffset) || 0); }

export function load() {
  let prev = state;
  try { state = JSON.parse(localStorage.getItem(KEY)); } catch (e) { state = prev; }
  if (state && state.v === 4) { migrate(state); persist(false); }
  if (!state || state.v !== V) { state = seed(); persist(false); }
  return state;
}
export function get() { return state || load(); }

function persist(broadcast = true) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* 저장 불가 환경: 이 창에서만 유지 */ }
  if (broadcast && chan) chan.postMessage({ t: 'changed' });
  if (broadcast) relay();
}

// ---------- 미리보기(아티팩트) 모드: 겉 화면이 두 앱의 상태를 이어 준다 ----------
export const EMBED = (() => { try { return self !== top; } catch (e) { return true; } })();
function relay() { if (EMBED) try { parent.postMessage({ eumhub: 'state', state }, '*'); } catch (e) { } }
if (EMBED) addEventListener('message', (e) => {
  const d = e.data; if (!d || e.source !== parent) return;
  if (d.eumhub === 'state' && d.state && d.state.v === 4 && Array.isArray(d.state.residents)) migrate(d.state); // 옛 판 틀이 맡아 둔 기록
  if (d.eumhub === 'state' && d.state && d.state.v === V) {
    state = d.state;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (er) { }
    listeners.forEach(l => l(state));
    if (self.__eumTicker) setTimeout(tick, 0); // 틀 안에서는 한 화면만 시계를 돌린다(묶음 화면: 주민 앱, 담당자용 화면: 담당자 앱)
  }
  if (d.eumhub === 'role' && d.ticker && !self.__eumTicker) { self.__eumTicker = true; setTimeout(tick, 0); }
});
export function hello() { if (EMBED) try { parent.postMessage({ eumhub: 'hello', state: get() }, '*'); } catch (e) { } }

// 상태를 바꾸는 유일한 길: update(fn)
export function update(fn) {
  const s = get();
  const r = fn(s);
  persist();
  listeners.forEach(l => l(s));
  return r;
}
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }

function reloadFromOutside() { load(); listeners.forEach(l => l(state)); }
if (chan) chan.onmessage = (e) => { if (e.data && e.data.t === 'changed') reloadFromOutside(); };
addEventListener('storage', (e) => { if (e.key === KEY) reloadFromOutside(); });

export function resetAll() { state = seed(); persist(); listeners.forEach(l => l(state)); }
// 백업: 이 기기의 기록 전체를 파일 하나로 내보내고 다시 불러온다(기기를 바꿀 때 쓴다)
export function exportData() { return JSON.stringify({ app: 'eumhub', v: V, at: Date.now(), state: get() }); }
export function importData(text) {
  let d; try { d = JSON.parse(text); } catch (e) { return '파일을 읽을 수 없어요'; }
  const st = d && d.app === 'eumhub' ? d.state : null;
  if (st && st.v === 4 && Array.isArray(st.residents) && Array.isArray(st.cases)) migrate(st);
  if (!st || st.v !== V || !Array.isArray(st.residents) || !Array.isArray(st.cases) || !Array.isArray(st.staff)) return '이음허브 백업 파일이 아니거나 판이 달라요';
  state = st; persist(); listeners.forEach(l => l(state)); return '';
}
// 주민·요청·사례 기록만 지운다(창구·담당자·협력 기관·모임 설정은 남긴다)
export function clearRecords() {
  update(s => { s.residents = []; s.alerts = []; s.cases = []; s.requests = []; s.meId = null; s.sample = false; s.clockOffset = 0; s.groups.forEach(g => { g.members = 0; g.chat = []; }); });
}
// 이음이가 대화에서 기억해 둔 것(이 기기에만 있고 담당자 화면에는 보이지 않는다)
export const facts = (r) => (r.facts = r.facts || {});

// ---------- 찾기 ----------
export const resident = (id) => get().residents.find(r => r.id === id);
export const me = () => { const s = get(); return s.meId ? resident(s.meId) : null; };
export const staffById = (id) => get().staff.find(x => x.id === id);
export const group = (id) => get().groups.find(g => g.id === id);
export const clinic = (id) => get().clinics.find(c => c.id === id);

// ---------- 시간 표시 ----------
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
export function fmtTime(t) {
  const d = new Date(t); let h = d.getHours(); const m = d.getMinutes();
  const ap = h < 12 ? '오전' : '오후'; h = h % 12 || 12;
  return `${ap} ${h}:${String(m).padStart(2, '0')}`;
}
export function fmtDate(t) { const d = new Date(t); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW[d.getDay()]}요일`; }
export function fmtShort(t) { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}(${DOW[d.getDay()]}) ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }
export function fmtAgo(t) {
  const d = now() - t;
  if (d < 60e3) return '방금';
  if (d < HOUR) return Math.floor(d / 60e3) + '분 전';
  if (d < DAY) return Math.floor(d / HOUR) + '시간 전';
  return Math.floor(d / DAY) + '일 전';
}
export function fmtLeft(ms) {
  const neg = ms < 0; ms = Math.abs(ms);
  const d = Math.floor(ms / DAY), h = Math.floor((ms % DAY) / HOUR);
  const s = d ? `${d}일 ${h}시간` : (h ? `${h}시간` : `${Math.max(1, Math.floor(ms / 60e3))}분`);
  return neg ? s + ' 지남' : s + ' 남음';
}
export function groupWhenLabel(g) {
  const [hh, mm] = g.time.split(':').map(Number);
  const ap = hh < 12 ? '오전' : '오후'; const h12 = hh % 12 || 12;
  return `${DOW[g.dow]}요일 ${ap} ${h12}시${mm ? ' ' + mm + '분' : ''}`;
}
// 이 모임의 다음 만남 시각(기준 시각 t 이후)
export function nextSession(g, t = now()) {
  const d = new Date(t); const [hh, mm] = g.time.split(':').map(Number);
  d.setHours(hh, mm, 0, 0);
  let add = (g.dow - d.getDay() + 7) % 7;
  d.setDate(d.getDate() + add);
  if (d.getTime() <= t) d.setDate(d.getDate() + 7);
  return d.getTime();
}

export const josaIga = (w) => { const c = w.charCodeAt(w.length - 1); return w + ((c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28) ? '이' : '가'); };

// ---------- 메시지 ----------
export function pushMsg(r, m) {
  const msg = Object.assign({ id: uid('m'), at: now() }, m);
  r.messages.push(msg);
  if (r.messages.length > 400) r.messages.splice(0, r.messages.length - 400);
  if (msg.from === 'eumi' && typeof self.__eumNotify === 'function' && r.id === get().meId) self.__eumNotify(msg);
  return msg;
}

// ---------- 알림(담당자 확인 요청) ----------
export function raiseAlert(s, r, type, reason) {
  // 같은 주민·같은 종류의 열린 요청이 있으면 새로 만들지 않는다(중복 대응 방지)
  const open = s.alerts.find(a => a.residentId === r.id && a.type === type && a.status !== 'done');
  if (open) { open.log.push({ at: now(), by: '앱 자동', text: '같은 사유로 다시 요청됨: ' + reason }); return open; }
  const a = {
    id: uid('al'), residentId: r.id, type, reason, at: now(), status: 'new',
    staffId: r.consents.contactStaffId || s.staff[0].id, log: [{ at: now(), by: '앱 자동', text: '요청 접수' }]
  };
  s.alerts.unshift(a);
  return a;
}

// ---------- 안부 확인(생활 체크 Ⓐ) 4단계 ----------
// 1 가입 시 설명·동의 → 2 정한 기간 응답 없음 → 3 앱이 먼저 확인 메시지(괜찮아요 버튼) → 4 계속 응답 없으면(전화 확인 동의 시) 지정 담당자 1곳 확인
const CHECKIN_Q = [
  { t: '오늘은 어떻게 보내셨어요?', aw: 'listen' },
  { t: '오늘 식사는 챙겨 드셨어요?', aw: 'ate' },
  { t: '내일 해 보고 싶은 일이 있으세요?', aw: 'listen' },
  { t: '요즘 잠은 잘 주무세요?', aw: 'sleep' },
  { t: '오늘 바깥에는 나가 보셨어요?', aw: 'out' },
  { t: '오늘 누구랑 이야기 나누셨어요?', aw: 'listen' },
  { t: '오늘 하루 중에 제일 좋았던 때는 언제였어요?', aw: 'listen' },
  { t: '저녁은 드셨어요? 뭐 드셨는지 궁금해요.', aw: 'ate' },
  { t: '오늘 몸은 좀 어떠셨어요?', aw: 'body' },
  { t: '요즘 재미있게 보시는 방송이 있으세요?', aw: 'tv' },
  { t: '이번 주에 기다려지는 일이 있으세요?', aw: 'listen' },
  { t: '오늘은 집에서 보내셨어요, 밖에 다녀오셨어요?', aw: 'out' },
];
const CHECKIN_Q_MORNING = [
  { t: '좋은 아침이에요. 오늘은 뭘 하고 싶으세요?', aw: 'listen' },
  { t: '좋은 아침이에요. 밤새 잘 주무셨어요?', aw: 'sleep' },
  { t: '좋은 아침이에요. 아침은 드셨어요?', aw: 'ate' },
  { t: '좋은 아침이에요. 오늘 나가실 일이 있으세요?', aw: 'out' },
  { t: '좋은 아침이에요. 몸은 개운하세요?', aw: 'body' },
];
// 지난 대화에서 마음에 걸렸던 일은 다음 안부에서 한 번 먼저 묻는다
const FOLLOW_Q = {
  sick: { t: '지난번에 몸이 안 좋다고 하셨죠. 오늘은 좀 어떠세요?', aw: 'body' },
  sleep: { t: '지난번에 잠을 못 주무신다고 하셨죠. 어젯밤은 좀 주무셨어요?', aw: 'sleep' },
  meal: { t: '지난번에 식사를 거르셨다고 하셨죠. 오늘은 챙겨 드셨어요?', aw: 'ate' },
  low: { t: '지난번에 마음이 무겁다고 하셨죠. 오늘은 좀 어떠세요?', aw: 'mood' },
};
export function checkinQuestion(r, morning, at) {
  const f = facts(r); const fo = f.follow || {};
  const k = Object.keys(fo).filter(x => FOLLOW_Q[x] && at - fo[x] < 5 * DAY).sort((a, b) => fo[b] - fo[a])[0];
  if (k) { delete fo[k]; return FOLLOW_Q[k]; }
  const ck = r.check; ck.qi = (ck.qi || 0) + 1;
  if (f.petName && ck.qi % 6 === 3) return { t: `${f.petName}${hasJong(f.petName) ? '이' : ''}는 오늘 잘 지냈어요?`, aw: 'listen' };
  const pool = morning ? CHECKIN_Q_MORNING.concat(CHECKIN_Q) : CHECKIN_Q;
  return pool[ck.qi % pool.length];
}
export const hasJong = (w) => { const c = String(w).charCodeAt(String(w).length - 1); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 > 0; };

function slotAt(dayStart, hhmm) { const [h, m] = hhmm.split(':').map(Number); const d = new Date(dayStart); d.setHours(h, m, 0, 0); return d.getTime(); }

export function nextCheckinAfter(r, t) {
  const c = r.consents; const freq = Math.max(1, c.checkinEvery || 1);
  const base = new Date(r.joinedAt); base.setHours(0, 0, 0, 0);
  let day = new Date(t); day.setHours(0, 0, 0, 0);
  for (let i = 0; i < 400; i++) {
    const di = Math.round((day.getTime() - base.getTime()) / DAY);
    if (di >= 0 && di % freq === 0) { const st = slotAt(day.getTime(), c.checkinTime); if (st > t) return st; }
    day = new Date(day.getTime() + DAY + 2 * HOUR); day.setHours(0, 0, 0, 0);
  }
  return t + DAY;
}

export function tickResident(s, r) {
  if (!r.onboarded || !r.usesApp) return;
  const t = now(); const c = r.consents; const ck = r.check;
  // 안부 메시지 보내기
  if (c.checkin) {
    let next = nextCheckinAfter(r, ck.lastSentAt || r.joinedAt);
    let n = 0;
    while (next <= t && n < 30) {
      const morning = Number(c.checkinTime.split(':')[0]) < 12;
      const q = checkinQuestion(r, morning, next);
      pushMsg(r, { from: 'eumi', kind: 'checkin', text: q.t, at: next, answered: false });
      (r.ctx = r.ctx || {}).await = q.aw; r.ctx.fb = 0;
      ck.lastSentAt = next; n++;
      next = nextCheckinAfter(r, next);
    }
  }
  const quiet = (c.quietDays || 3) * DAY;
  const lastContact = Math.max(ck.lastReplyAt || 0, r.joinedAt);
  const unanswered = r.messages.some(m => m.kind === 'checkin' && !m.answered && m.at > lastContact);
  // 3단계: 정한 기간 응답이 없으면 앱이 먼저 묻는다
  if (c.checkin && (ck.stage || 0) < 3 && unanswered && t - lastContact >= quiet) {
    pushMsg(r, { from: 'eumi', kind: 'prompt', text: '며칠간 안부를 나누지 못했어요.\n괜찮으시면 버튼을 눌러 주세요.', card: { type: 'ok' } });
    ck.stage = 3; ck.promptAt = t;
  }
  // 4단계: 확인 메시지에도 응답이 없으면, 전화 확인에 동의한 경우에만 지정 담당자 1곳에 요청
  if (ck.stage === 3 && t - ck.promptAt >= (s.settings.promptWaitHours || 24) * HOUR) {
    ck.stage = 4; ck.escalatedAt = t;
    if (c.phoneCheck) {
      const days = Math.floor((t - lastContact) / DAY);
      raiseAlert(s, r, 'noresponse', `안부 무응답 ${days}일 · 확인 메시지에도 응답 없음`);
      const st = staffById(c.contactStaffId);
      pushMsg(r, { from: 'sys', kind: 'note', text: `미리 동의하신 담당자 한 곳(${st ? st.short : '지정 담당자'})에서 전화로 안부를 확인할 거예요.` });
    }
  }
}

// 주민이 무엇이든 응답하면 안부 확인 단계가 처음으로 돌아간다
export function markReplied(s, r) {
  const ck = r.check; const was = ck.stage || 0;
  ck.lastReplyAt = now(); ck.stage = 0; ck.promptAt = null;
  // 가장 최근 안부(또는 확인 메시지)에만 답한 것으로 둔다. 그 전에 놓친 안부는 '응답 없음'으로 남는다.
  const last = [...r.messages].reverse().find(m => m.kind === 'checkin' || m.kind === 'prompt');
  if (last) last.answered = true;
  r.messages.forEach(m => { if (m.kind === 'prompt') m.answered = true; });
  if (was >= 4) {
    s.alerts.filter(a => a.residentId === r.id && a.type === 'noresponse' && a.status !== 'done')
      .forEach(a => a.log.push({ at: now(), by: '주민', text: '주민이 앱에서 응답함' }));
  }
}

// ---------- 소모임 첫 참여 후 확인 ----------
export function tickGroups(s, r) {
  if (!r.onboarded || !r.usesApp) return;
  const t = now();
  for (const su of r.signups) {
    if (su.status !== 'joined') continue;
    const g = group(su.groupId); if (!g) continue;
    // 신청 뒤 첫 만남 시각
    if (!su.firstAt) su.firstAt = nextSession(g, su.at);
    // 모임 전날 알림(다음 만남 24시간 안, 한 번)
    const nx = nextSession(g, t);
    if (nx - t <= DAY && su.remindedFor !== nx && g.open !== false) {
      su.remindedFor = nx;
      pushMsg(r, { from: 'eumi', kind: 'remind', text: `내일 ${fmtTime(nx)}에 ${josaIga(g.title)} 있어요. 장소는 ${g.place}${/[가-힣]$/.test(g.place) && (g.place.charCodeAt(g.place.length - 1) - 0xAC00) % 28 ? '이에요' : '예요'}. 편하게 다녀오세요!`.replace('내일', new Date(nx).toDateString() === new Date(t).toDateString() ? '오늘' : '내일') });
    }
    if (!su.askedFirst && t >= su.firstAt + 3 * HOUR && r.consents.firstFeedback) {
      su.askedFirst = true;
      pushMsg(r, {
        from: 'eumi', kind: 'feedback', text: `${fmtDate(su.firstAt).replace(/ .요일$/, '')} ${g.title}, 어떠셨어요?`,
        chips: [
          { label: '좋았어요', act: 'fb', v: 'good', g: g.id },
          { label: '불편했어요', act: 'fb', v: 'bad', g: g.id },
          { label: '못 갔어요', act: 'fb', v: 'missed', g: g.id },
        ]
      });
    }
    // 두 번 이상 참석하면 '편하게 연락할 이웃' 한 번 묻기(평가 지표)
    if (su.attended.length >= 2 && !r.askedNeighbor && r.consents.firstFeedback) {
      r.askedNeighbor = true;
      pushMsg(r, {
        from: 'eumi', kind: 'neighbor', text: '모임에서 편하게 연락할 이웃이 생기셨어요?',
        chips: [{ label: '네, 생겼어요', act: 'nb', v: true }, { label: '아직이요', act: 'nb', v: false }]
      });
    }
  }
}

export function tick() {
  const s = get();
  const before = JSON.stringify([s.residents, s.alerts, s.cases]);
  s.residents.forEach(r => { tickResident(s, r); tickGroups(s, r); tickArrive(s, r); });
  if (JSON.stringify([s.residents, s.alerts, s.cases]) !== before) { persist(); listeners.forEach(l => l(s)); }
}

// ---------- 사례(48 · 7 · +3) ----------
export function caseDeadlines(c) {
  return {
    followDue: c.signalAt + 48 * HOUR,
    agreeDue: (c.followAt || c.signalAt) + 7 * DAY,
    arriveDue: c.firstServiceAt ? c.firstServiceAt + 3 * DAY : null,
  };
}
// 사례 번호: 연도 두 자리 + 일련번호. 번호가 없는 옛 기록은 신호 시각 순서로 매긴다.
export function caseNo(c) {
  if (c.no) return c.no;
  const old = get().cases.filter(x => !x.no).sort((a, b) => a.signalAt - b.signalAt || (a.id < b.id ? -1 : 1));
  return `${String(new Date(c.signalAt).getFullYear()).slice(2)}-${String(old.indexOf(c) + 1).padStart(3, '0')}`;
}
export function nextCaseNo(s, at) {
  const max = s.cases.reduce((m, c) => Math.max(m, Number(String(c.no || caseNo(c)).split('-')[1]) || 0), 0);
  return `${String(new Date(at || now()).getFullYear()).slice(2)}-${String(max + 1).padStart(3, '0')}`;
}
export function caseStage(c) {
  if (c.closedAt) return 'closed';
  if (c.arrivedAt) return 'arrived';
  if (c.agreeAt) return 'agreed';
  if (c.followAt) return 'followed';
  return 'signal';
}


// ---------- 제공처 회신 링크 ----------
// 지원을 맡은 기관이 로그인 없이 링크 하나로 '접수 → 제공 완료'를 회신한다.
// 제공 완료 회신은 '도착 확인'이 아니다. 허브가 +3일 안에 주민에게 직접 확인해야 닫힌다.
export const PROV_WORD = { sent: '회신 대기', accepted: '접수함', done: '제공했다고 회신', declined: '제공 어려움' };
export function provSend(c) {
  if (!c.prov) c.prov = { tok: uid('p').slice(2), sentAt: now(), status: 'sent', at: now(), serviceAt: null, note: '', log: [] };
  return c.prov;
}
// 초대 코드: 창구에서 등록한 주민이 자기 휴대폰을 기록에 잇는 6자리 숫자(서버 없이 이 기기 안에서만 통한다)
export function makeInvite(s, r) {
  let code; do { code = String(Math.floor(100000 + Math.random() * 900000)); } while (s.residents.some(x => x.invite && x.invite.code === code));
  r.invite = { code, at: now(), usedAt: null }; return code;
}
export const residentByCode = (code) => { const c = String(code || '').replace(/\D/g, ''); return c.length === 6 ? get().residents.find(r => r.invite && !r.invite.usedAt && r.invite.code === c) : undefined; };
export const caseByTok = (tok) => get().cases.find(c => c.prov && c.prov.tok === tok);
export function provReply(c, status, o = {}) {
  const p = c.prov; if (!p) return;
  p.status = status; p.at = now(); if (o.note) p.note = o.note;
  const log = (text) => { (c.log = c.log || []).push({ at: now(), by: '제공처', text }); p.log.push({ at: now(), by: '제공처', text }); };
  if (status === 'accepted') { if (o.serviceAt) c.firstServiceAt = o.serviceAt; log(`제공처 회신: 접수함${o.serviceAt ? ' · 제공 예정 ' + fmtShort(o.serviceAt) : ''}${o.note ? ' · ' + o.note : ''}`); }
  if (status === 'done') { p.serviceAt = o.serviceAt || now(); c.firstServiceAt = p.serviceAt; log(`제공처 회신: 제공함 · 제공일 ${fmtShort(p.serviceAt).split(' ')[0]}${o.note ? ' · ' + o.note : ''}`); }
  if (status === 'declined') { c.providerMissing = true; c.firstServiceAt = null; log(`제공처 회신: 제공이 어려움${o.note ? ' · ' + o.note : ''}`); }
}

// ---------- 이웃 신고(발굴) ----------
export function addReport(s, o) {
  const a = {
    id: uid('al'), residentId: null, type: 'report', subject: o.subject, name: o.name || '', dong: o.dong || '',
    reason: o.reason, memo: o.memo || '', reporter: o.reporter || {}, at: now(), status: 'new',
    staffId: s.staff[0].id, log: [{ at: now(), by: '신고자', text: `이웃 신고 접수 · ${(o.reporter && o.reporter.role) || '이웃'}` }]
  };
  s.alerts.unshift(a); return a;
}
// ---------- 병원 의뢰(응급실·병동 고립 선별, 응급실 알코올 단기개입) ----------
export const REF_ROUTE = { screen: '병원·응급실 고립 선별 의뢰', alcohol: '응급실 알코올 단기개입 의뢰' };
export function addReferral(s, o) {
  const q = o.q || {};
  const found = [q.alone === '예' ? '혼자 삶' : '', q.contact === '없음' ? '아플 때 연락할 사람 없음' : '', q.alcohol && q.alcohol !== '문제없음' ? '음주 걱정' : ''].filter(Boolean);
  const a = {
    id: uid('al'), residentId: null, type: 'referral', route: o.route, subject: o.dong || '', name: o.name || '', age: o.age || null, dong: o.dong || '', phone: o.phone || '',
    reason: `${REF_ROUTE[o.route]}${found.length ? ' · ' + found.join(', ') : ''}`, memo: o.memo || '', q, owner: o.owner || '', mhc: !!o.mhc, bi: !!o.bi, dischargeAt: o.dischargeAt || null,
    reporter: { role: `${o.org || '병원'}${o.dept ? ' ' + o.dept : ''} ${o.who || ''}`.trim(), phone: o.rphone || '' }, at: now(), status: 'new',
    staffId: (s.staff.find(x => x.role === '간호사') || s.staff[0]).id, log: [{ at: now(), by: '의뢰 기관', text: `병원 의뢰 접수 · ${o.org || '병원'} · 주민 동의 확인함` }]
  };
  s.alerts.unshift(a); return a;
}

// ---------- 기존 담당자 회신 링크(B 한시 보완) ----------
// 허브는 공동방문 결과를 기존 담당자에게 넘기고, 도착 확인은 기존 담당자가 해서 허브에 회신한다.
export const OWN_WORD = { sent: '회신 대기', arrived: '도착 확인함', notyet: '아직 도착 안 함' };
export function ownSend(c) {
  if (!c.own) c.own = { tok: 'o' + uid('w').slice(2), sentAt: now(), status: 'sent', at: now(), note: '', log: [] };
  return c.own;
}
export const caseByOwnTok = (tok) => get().cases.find(c => c.own && c.own.tok === tok);
export function ownReply(c, status, o = {}) {
  const w = c.own; if (!w) return;
  w.status = status; w.at = now(); if (o.note != null) w.note = o.note;
  const log = (text) => { (c.log = c.log || []).push({ at: now(), by: '기존 담당자', text }); w.log.push({ at: now(), text }); };
  if (status === 'arrived') { c.arrivedAt = o.at || now(); log(`기존 담당자 회신: 도착 확인 · ${fmtShort(c.arrivedAt).split(' ')[0]}${o.note ? ' · ' + o.note : ''}`); }
  if (status === 'notyet') { c.arrivedAt = null; log(`기존 담당자 회신: 아직 도착 안 함${o.note ? ' · ' + o.note : ''}`); }
}

// ---------- 지원 도착을 주민에게 직접 묻기(앱 사용 주민) ----------
export function arriveAsk(c) { return c && !c.closedAt && !c.arrivedAt && c.agreeAt && !c.providerMissing && c.firstServiceAt && c.provider; }
export function tickArrive(s, r) {
  if (!r.onboarded || !r.usesApp) return;
  const t = now();
  s.cases.filter(c => c.residentId === r.id && arriveAsk(c) && !c.resAsk && t >= c.firstServiceAt + 6 * HOUR && t < c.firstServiceAt + 10 * DAY).forEach(c => {
    c.resAsk = { at: t };
    pushMsg(r, { from: 'eumi', kind: 'arrive', case: c.id, text: `${c.provider}에서\n‘${c.support}’\n잘 받으셨어요?`,
      chips: [{ label: '받았어요', act: 'arr', v: true, c: c.id }, { label: '아직이요', act: 'arr', v: false, c: c.id }] });
  });
}
export function arriveAnswer(s, r, c, yes) {
  if (!c || c.closedAt) return;
  c.resAsk = Object.assign(c.resAsk || { at: now() }, { answer: yes ? 'yes' : 'no', answeredAt: now() });
  if (yes) { if (!c.arrivedAt) c.arrivedAt = now(); (c.log = c.log || []).push({ at: now(), by: '주민', text: '주민이 앱에서 받았다고 답함 (도착 확인)' }); }
  else {
    (c.log = c.log || []).push({ at: now(), by: '주민', text: '주민이 앱에서 아직 받지 못했다고 답함' });
    raiseAlert(s, r, 'arrival', `지원 미도착 · ${c.support} (${c.provider})`);
  }
}

// 알림의 대상 이름(등록 주민이 아니면 신고에 적힌 곳)
export function alertWho(a) {
  const r = a.residentId && resident(a.residentId);
  if (r) return { name: r.name, age: r.age, dong: r.dong, phone: r.phone };
  if (a.type === 'referral') return { name: a.name || '미등록 주민', age: a.age || null, dong: a.dong || '', phone: a.phone || '' };
  return { name: a.name || a.subject || '미등록 주민', age: null, dong: a.name ? a.subject : '미등록', phone: '' };
}

export function metrics(s = get()) {
  const t = now();
  const cs = s.cases.filter(c => c.branch === 'A');
  const followEval = cs.filter(c => c.followAt || t > c.signalAt + 48 * HOUR);
  const followOk = followEval.filter(c => c.followAt && c.followAt - c.signalAt <= 48 * HOUR);
  const agreed = s.cases.filter(c => c.agreeAt && !c.providerMissing && c.firstServiceAt);
  const provEval = agreed.filter(c => c.arrivedAt || t > c.firstServiceAt + 3 * DAY);
  const provOk = provEval.filter(c => c.arrivedAt && c.arrivedAt <= c.firstServiceAt + 3 * DAY);
  const wanted = s.cases.filter(c => c.agreeAt);
  const missing = wanted.filter(c => c.providerMissing);
  const sus = s.residents.flatMap(r => r.signups.map(x => Object.assign({ r }, x)));
  const firstDone = sus.filter(x => x.firstAt && t > x.firstAt + 3 * HOUR);
  const attended1 = firstDone.filter(x => x.attended.length >= 1);
  const attended2 = attended1.filter(x => x.attended.length >= 2);
  const nbAns = s.residents.filter(r => r.neighbor === true || r.neighbor === false);
  const nbYes = nbAns.filter(r => r.neighbor === true);
  const sentP = s.cases.filter(c => c.prov);
  const replied = sentP.filter(c => c.prov.status !== 'sent');
  const pct = (a, b) => b ? Math.round(a / b * 100) : null;
  return {
    follow: { ok: followOk.length, n: followEval.length, pct: pct(followOk.length, followEval.length), goal: 90 },
    provide: { ok: provOk.length, n: provEval.length, pct: pct(provOk.length, provEval.length), goal: 70 },
    missing: { ok: missing.length, n: wanted.length, pct: pct(missing.length, wanted.length) },
    first: { ok: attended1.length, n: firstDone.length, pct: pct(attended1.length, firstDone.length) },
    again: { ok: attended2.length, n: attended1.length, pct: pct(attended2.length, attended1.length) },
    neighbor: { ok: nbYes.length, n: nbAns.length, pct: pct(nbYes.length, nbAns.length) },
    reply: { ok: replied.length, n: sentP.length, pct: pct(replied.length, sentP.length) },
  };
}

// ---------- 연계 기관(허브는 직접 주지 않고 이 기관들에 잇는다) ----------
export const KINDS = ['식사·생활', '건강', '마음·음주', '생계·주거', '동행·이웃', '관계'];
function defaultAgencies() {
  return [
    { id: 'ag1', name: '○○종합사회복지관', kind: '식사·생활', services: ['밑반찬 배달 주 2회', '도시락 배달', '생활용품 지원'], contact: '사례관리팀', phone: '031-000-3001', note: '배달은 정원이 차면 대기', active: true },
    { id: 'ag2', name: '○○구 보건소', kind: '건강', services: ['방문건강관리 연계', '만성질환 관리', '건강검진 안내'], contact: '방문보건팀', phone: '031-000-0200', note: '방문은 신청 뒤 3~5일', active: true },
    { id: 'ag3', name: '○○구 정신건강복지센터', kind: '마음·음주', services: ['정신건강복지센터 상담 연계', '위기 상담'], contact: '상담팀', phone: '031-000-3003', note: '', active: true },
    { id: 'ag4', name: '○○구 중독관리통합지원센터', kind: '마음·음주', services: ['알코올 상담', '단주 모임 연결'], contact: '상담팀', phone: '031-000-3004', note: '', active: true },
    { id: 'ag5', name: '○○동 행정복지센터', kind: '생계·주거', services: ['긴급복지 지원 신청', '기초생활보장 상담', '통합돌봄 개인별 계획'], contact: '맞춤형복지팀', phone: '031-000-2001', note: '6개월 재평가 뒤 이관받는 곳', active: true },
    { id: 'ag6', name: '○○구 주거복지센터', kind: '생계·주거', services: ['집수리(보일러)', '난방비 지원', '주거 상담'], contact: '주거지원팀', phone: '031-000-3006', note: '집수리는 연간 예산 안에서', active: true },
    { id: 'ag7', name: '○○구 자원봉사센터', kind: '동행·이웃', services: ['병원 동행', '말벗 방문'], contact: '연계 담당', phone: '031-000-3007', note: '', active: true },
    { id: 'ag8', name: '○○가족센터', kind: '관계', services: ['자조 모임 연결', '가족 상담'], contact: '프로그램팀', phone: '031-000-3008', note: '', active: true },
  ];
}
export const agency = (id) => get().agencies.find(a => a.id === id);
export const agencyByName = (name) => get().agencies.find(a => a.name === name);

// ---------- 허브가 맡는 기간: A 허브 주관은 월 1회 점검, 6개월 재평가 뒤 이관 ----------
export const REVIEW_AFTER = 182 * DAY, MONTH_CHECK = 30 * DAY;
export function careDue(r) {
  const c = r.care; if (!c || c.mode !== 'A' || c.endedAt) return null;
  const last = (c.checks || []).reduce((m, x) => Math.max(m, x.at), c.since);
  return { monthDue: last + MONTH_CHECK, reviewDue: c.reviewDue || c.since + REVIEW_AFTER, lastCheck: (c.checks || []).length ? last : null };
}
export const CARE_WORD = { A: 'A 허브 주관', B: 'B 기존 담당자 있음' };
export function careLabel(r) {
  const c = r.care;
  if (!c || !c.mode) return '확인 필요';
  if (c.endedAt) return c.end && c.end.kind === 'handover' ? `이관 · ${c.end.to}` : '허브 관리 종결';
  return CARE_WORD[c.mode];
}

// 4판 기록을 5판으로: 기관 목록을 넣고, 주민마다 허브가 맡는 방식을 정한다
function migrate(st) {
  st.agencies = st.agencies || defaultAgencies();
  (st.residents || []).forEach(r => {
    if (r.care) return;
    const b = (st.cases || []).find(c => c.residentId === r.id && c.branch === 'B');
    r.care = b ? { mode: 'B', owner: b.owner || '', since: r.joinedAt } : { mode: 'A', owner: '', since: r.joinedAt, reviewDue: r.joinedAt + REVIEW_AFTER, checks: [] };
  });
  (st.cases || []).forEach(c => { c.tries = c.tries || []; });
  st.v = 5; return st;
}

// ---------- 처음 데이터 ----------
function seed() {
  const t = Date.now();
  const staff = [
    { id: 'st1', name: '이음허브 사회복지사 박○○', short: '이음허브 사회복지사', org: '이음허브', role: '사회복지사', phone: '031-000-1001', hours: '평일 09:00–18:00' },
    { id: 'st2', name: '이음허브 간호사 최○○', short: '이음허브 간호사', org: '이음허브', role: '간호사', phone: '031-000-1002', hours: '평일 09:00–18:00' },
    { id: 'st3', name: '○○동 행정복지센터 맞춤형복지팀 김○○', short: '동 행정복지센터 담당자', org: '○○동 행정복지센터', role: '동 담당자', phone: '031-000-2001', hours: '평일 09:00–18:00' },
  ];
  const clinics = [
    { id: 'c1', name: '○○내과의원', tag: '협력 의료기관', dept: '내과', hours: '평일 09:00–18:00 · 토 09:00–13:00', phone: '031-000-0000', addr: '○○동 행정복지센터 건너편 2층', dist: 0.4, keys: ['내과', '당뇨', '혈당', '감기', '기침', '열', '배', '속'] },
    { id: 'c2', name: '△△가정의학과의원', tag: '협력 의료기관', dept: '가정의학과', hours: '평일 08:30–19:00 · 토 08:30–14:00', phone: '031-000-0100', addr: '○○시장 입구', dist: 0.7, keys: ['허리', '다리', '무릎', '어깨', '머리', '두통', '어지러'] },
    { id: 'c3', name: '○○구 보건소', tag: '공공 보건기관', dept: '보건소', hours: '평일 09:00–18:00', phone: '031-000-0200', addr: '○○구청 옆', dist: 1.8, keys: ['혈압', '검사', '건강검진', '정신', '마음', '술'] },
  ];
  const groups = [
    { id: 'g1', title: '동네 당구 모임', interest: '당구', art: 'billiard', dow: 6, time: '14:00', place: '우리동네 당구장', dist: 0.5, members: 4, max: 6, cost: '1게임 3,000원(각자)', beginner: true, host: '○○종합사회복지관', desc: '처음 치셔도 괜찮아요. 한 게임 치고 자판기 커피 한 잔.', chat: [] },
    { id: 'g2', title: '아침 걷기 모임', interest: '걷기', art: 'walk', dow: 3, time: '07:00', place: '○○천 산책로 입구', dist: 0.3, members: 5, max: 6, cost: '무료', beginner: true, host: '○○종합사회복지관', desc: '천천히 40분 걷고 벤치에서 쉬어요. 비용이 들지 않아요.', chat: [] },
    { id: 'g3', title: '바둑·장기 한 판', interest: '바둑·장기', art: 'baduk', dow: 4, time: '15:00', place: '복지관 2층 쉼터', dist: 0.9, members: 3, max: 6, cost: '무료', beginner: true, host: '○○종합사회복지관', desc: '바둑이든 장기든 한 판. 훈수는 살살.', chat: [] },
    { id: 'g4', title: '함께 밥상', interest: '식사', art: 'meal', dow: 2, time: '12:00', place: '복지관 1층 식당', dist: 0.9, members: 6, max: 8, cost: '한 끼 2,000원', beginner: true, host: '이음허브 · ○○종합사회복지관', desc: '같은 동네 이웃과 점심 한 끼. 화·금 주 2회.', chat: [] },
    { id: 'g5', title: '탁구 교실', interest: '탁구', art: 'pingpong', dow: 1, time: '19:00', place: '○○동 체육센터', dist: 1.2, members: 4, max: 6, cost: '1회 2,000원', beginner: true, host: '○○가족센터', desc: '라켓은 빌려 드려요. 초보자 환영.', chat: [] },
    { id: 'g6', title: '텃밭 가꾸기', interest: '텃밭', art: 'garden', dow: 6, time: '10:00', place: '○○동 공동텃밭', dist: 1.0, members: 5, max: 6, cost: '무료', beginner: true, host: '○○종합사회복지관', desc: '상추·고추 같이 키우고 나눠 가져요.', chat: [] },
  ];
  // 당구 모임 채팅방(닉네임만 보임, 수급 여부·상담 내용은 공개하지 않음)
  groups[0].chat = [
    { id: 'gc1', who: '큐대 김씨', text: '이번 주도 토요일 2시죠?', at: t - 3 * DAY },
    { id: 'gc2', who: '모임 안내(복지관)', text: '네, 우리동네 당구장 3번 테이블 예약해 두었어요.', at: t - 3 * DAY + HOUR },
    { id: 'gc3', who: '스리쿠션 이씨', text: '다음 주에도 같이 칠까요?', at: t - 2 * DAY },
  ];
  groups[1].chat = [{ id: 'gc4', who: '모임 안내(복지관)', text: '비 오는 날은 복지관 복도 걷기로 바꿔요.', at: t - 4 * DAY }];

  const baseConsent = (staffId) => ({ checkin: true, checkinTime: '19:00', checkinEvery: 1, quietDays: 3, contactStaffId: staffId, phoneCheck: true, safetyAlert: true, firstFeedback: true });
  const mkRes = (o) => Object.assign({
    id: uid('r'), name: '', age: null, dong: '○○동', phone: '', via: 'app', usesApp: true, onboarded: true,
    joinedAt: t - 30 * DAY, consents: baseConsent('st1'), interests: [], messages: [], signups: [],
    check: { lastReplyAt: t - DAY, lastSentAt: t - DAY, stage: 0 }, ctx: {}, neighbor: null, meals: [], notes: []
  }, o);

  const careA = (since, checks) => ({ mode: 'A', owner: '', since, reviewDue: since + REVIEW_AFTER, checks: checks.map(at => ({ at, by: '사회복지사', note: '전화 점검' })) });
  const A = mkRes({ name: 'A씨', age: 58, care: { mode: 'B', owner: '○○동 행정복지센터 맞춤형복지팀 김○○', since: t - 30 * DAY }, via: '창구', usesApp: false, consents: Object.assign(baseConsent('st3'), { checkin: false }), notes: ['당뇨 · 원룸 독거 · 동 담당자 안부 확인 중'], meals: [{ at: t - 9 * DAY, ok: true }, { at: t - 6 * DAY, ok: true }, { at: t - 2 * DAY - 6 * HOUR, ok: false }, { at: t - DAY + 2 * HOUR, ok: false }] });
  const B = mkRes({ name: '김○○', age: 61, joinedAt: t - 178 * DAY, care: careA(t - 178 * DAY, [t - 148 * DAY, t - 118 * DAY, t - 88 * DAY, t - 58 * DAY, t - 29 * DAY]), interests: ['당구'], signups: [{ groupId: 'g1', at: t - 20 * DAY, status: 'joined', attended: [t - 14 * DAY, t - 7 * DAY], firstAt: t - 14 * DAY, askedFirst: true }], neighbor: true, askedNeighbor: true });
  const C = mkRes({ name: '이○○', age: 55, joinedAt: t - 34 * DAY, care: careA(t - 34 * DAY, []), interests: ['걷기'], check: { lastReplyAt: t - 4 * DAY, lastSentAt: t - 10 * HOUR, stage: 4, promptAt: t - 30 * HOUR, escalatedAt: t - 6 * HOUR }, signups: [{ groupId: 'g2', at: t - 12 * DAY, status: 'joined', attended: [t - 8 * DAY], firstAt: t - 8 * DAY, askedFirst: true }] });
  const D = mkRes({ name: '정○○', age: 63, joinedAt: t - 60 * DAY, care: careA(t - 60 * DAY, [t - 28 * DAY]), consents: Object.assign(baseConsent('st1'), { checkin: false }), notes: ['지자체 AI 안부확인 이용 중 → 이음이 안부 알림 끔'], signups: [{ groupId: 'g3', at: t - 15 * DAY, status: 'joined', attended: [], firstAt: t - 12 * DAY, askedFirst: true }], neighbor: false, askedNeighbor: true });
  const E = mkRes({ name: '최○○', age: 49, joinedAt: t - 120 * DAY, care: careA(t - 120 * DAY, [t - 95 * DAY, t - 66 * DAY, t - 37 * DAY, t - 9 * DAY]), interests: ['탁구'], signups: [{ groupId: 'g5', at: t - 18 * DAY, status: 'joined', attended: [t - 14 * DAY, t - 7 * DAY], firstAt: t - 14 * DAY, askedFirst: true }], neighbor: true, askedNeighbor: true });

  const F = mkRes({ name: '박○○', nick: '박씨', age: 59, dong: '△△동', phone: '010-0000-0006', joinedAt: t - 12 * DAY, care: careA(t - 12 * DAY, []), via: '창구', usesApp: false, invite: { code: '246810', at: t - 12 * DAY, usedAt: null }, notes: ['창구 등록 · 앱은 아직 연결하지 않음'] });
  // 모임방: 담당자 답을 기다리는 질문, 다음 모임 참석 응답
  B.nick = '당구 김씨'; E.nick = '탁구 최씨';
  groups[0].chat.push({ id: 'gc5', rid: B.id, who: B.nick, text: '당구장 근처에 차 댈 곳 있나요?', at: t - 20 * HOUR, q: true },
    { id: 'gc6', who: '모임 안내(복지관)', text: '좋은 질문이에요.\n담당 선생님이 확인해서 여기에 남겨 드릴게요.', at: t - 20 * HOUR + 4000, auto: true, bot: true });
  B.signups[0].rsvp = { for: nextSession(groups[0], t), yes: true, at: t - 20 * HOUR, why: '' };
  E.signups[0].rsvp = { for: nextSession(groups[4], t), yes: false, at: t - 5 * HOUR, why: '몸이 불편' };
  groups[4].chat.push({ id: 'gc7', rid: E.id, who: E.nick, text: '이번 주는 몸이 안 좋아서 쉴게요.', at: t - 5 * HOUR }, { id: 'gc8', who: '라켓 정씨', text: '에고, 몸조리 잘하세요. 다음에 봬요.', at: t - 5 * HOUR + 3000, bot: true });
  const pv = (tok, status, sentAt, at, serviceAt, log) => ({ tok, sentAt, status, at, serviceAt: serviceAt || null, note: '', log: log || [] });
  const alerts = [
    { id: uid('al'), residentId: null, type: 'referral', route: 'screen', subject: '□□동', name: '윤○○', age: 52, dong: '□□동', phone: '010-0000-0107', reason: '병원·응급실 고립 선별 의뢰 · 혼자 삶, 아플 때 연락할 사람 없음, 음주 걱정', memo: '저혈당으로 응급실 내원 · 오늘 귀가', q: { alone: '예', contact: '없음', alcohol: '줄이기 어려움' }, owner: '', mhc: false, bi: false, dischargeAt: t + 4 * HOUR, reporter: { role: '○○병원 응급실 간호사', phone: '031-000-4000' }, at: t - 3 * HOUR, status: 'new', staffId: 'st2', log: [{ at: t - 3 * HOUR, by: '의뢰 기관', text: '병원 의뢰 접수 · ○○병원 · 주민 동의 확인함' }] },
    { id: uid('al'), residentId: null, type: 'report', subject: '△△동 ○○원룸 302호', name: '', dong: '△△동', reason: '우편물·전단지가 쌓여 있어요 · 2~3일 전부터', memo: '문 앞에 택배도 그대로예요.', reporter: { role: '통장·반장', phone: '010-0000-0101' }, at: t - 2 * HOUR, status: 'new', staffId: 'st1', log: [{ at: t - 2 * HOUR, text: '이웃 신고 접수 · 통장·반장' }] },
    { id: uid('al'), residentId: C.id, type: 'noresponse', reason: '안부 무응답 4일 · 확인 메시지에도 응답 없음', at: t - 6 * HOUR, status: 'new', staffId: 'st1', log: [{ at: t - 6 * HOUR, text: '요청 접수' }] },
  ];
  const cases = [
    // A씨: B 갈래(한시 보완) — 기존 담당자(동 담당자) 요청으로 공동방문
    { id: uid('cs'), residentId: A.id, branch: 'B', signal: '함께 밥상 2회 연속 결석', signalAt: t - DAY + 3 * HOUR, followAt: t - DAY + 5 * HOUR, followNote: '전화 “괜찮아요” → “식사는요?” “이틀째 못 먹었어요”', owner: '○○동 행정복지센터 김○○', visitAt: null, agreeAt: null, support: '', provider: '', providerMissing: false, firstServiceAt: null, arrivedAt: null, closedAt: null, log: [{ at: t - DAY + 3 * HOUR, text: '봉사자가 연이은 결석을 알아챔' }, { at: t - DAY + 5 * HOUR, text: '동 담당자 확인: 응급 아님 · 방문건강관리 당일 불가 → 허브 공동방문 요청' }] },
    { id: uid('cs'), residentId: B.id, branch: 'A', signal: '이웃지기 관찰', signalAt: t - 40 * DAY, followAt: t - 39 * DAY, agreeAt: t - 36 * DAY, support: '밑반찬 배달 주 2회', provider: '○○종합사회복지관', providerMissing: false, firstServiceAt: t - 33 * DAY, arrivedAt: t - 31 * DAY, closedAt: t - 31 * DAY, prov: pv('k7m2q', 'done', t - 36 * DAY, t - 33 * DAY, t - 33 * DAY), log: [] },
    { id: uid('cs'), residentId: E.id, branch: 'A', signal: '동의한 센서의 무활동 이상', signalAt: t - 25 * DAY, followAt: t - 24 * DAY, agreeAt: t - 20 * DAY, support: '정신건강복지센터 상담 연계', provider: '○○구 정신건강복지센터', providerMissing: false, firstServiceAt: t - 15 * DAY, arrivedAt: t - 13 * DAY, closedAt: t - 13 * DAY, prov: pv('e4x9d', 'done', t - 20 * DAY, t - 15 * DAY, t - 15 * DAY), log: [] },
    { id: uid('cs'), residentId: D.id, branch: 'A', signal: '이웃지기 관찰', signalAt: t - 20 * DAY, followAt: t - 17 * DAY, agreeAt: t - 15 * DAY, support: '집수리(보일러)', provider: '', providerMissing: true, firstServiceAt: null, arrivedAt: null, closedAt: null, tries: [{ provider: '○○구 주거복지센터', agencyId: 'ag6', support: '집수리(보일러)', at: t - 15 * DAY, endAt: t - 13 * DAY, status: 'declined', note: '올해 집수리 예산 소진' }], log: [{ at: t - 15 * DAY, text: '지원 합의: 집수리(보일러) · ○○구 주거복지센터' }, { at: t - 13 * DAY, by: '제공처', text: '제공처 회신: 제공이 어려움 · 올해 집수리 예산 소진' }, { at: t - 13 * DAY, text: '주민이 원했으나 제공처를 확보하지 못함 · 다른 제공처 찾는 중' }] },
    { id: uid('cs'), residentId: C.id, branch: 'A', signal: '앱 안부 무응답(4단계)', signalAt: t - 10 * DAY, followAt: t - 9 * DAY, agreeAt: t - 6 * DAY, support: '방문건강관리 연계', provider: '○○구 보건소', providerMissing: false, firstServiceAt: t - 2 * DAY, arrivedAt: null, closedAt: null, prov: pv('c8h3n', 'done', t - 6 * DAY, t - 2 * DAY, t - 2 * DAY, [{ at: t - 6 * DAY + 3 * HOUR, text: '제공처 회신: 접수함' }, { at: t - 2 * DAY, text: '제공처 회신: 방문함' }]), log: [{ at: t - 6 * DAY, text: '지원 합의: 방문건강관리 연계 · ○○구 보건소' }, { at: t - 6 * DAY + 3 * HOUR, text: '제공처 회신: 접수함' }, { at: t - 2 * DAY, text: '제공처 회신: 방문함' }] },
    { id: uid('cs'), residentId: F.id, branch: 'A', signal: '주민 도움 요청', signalAt: t - 3 * DAY, followAt: t - 3 * DAY + 20 * HOUR, followNote: '혼자 끼니 챙기기가 어렵다고 하심', agreeAt: t - 20 * HOUR, support: '밑반찬 배달 주 2회', provider: '○○종합사회복지관', providerMissing: false, firstServiceAt: t + 28 * HOUR, arrivedAt: null, closedAt: null, prov: pv('b2w6t', 'sent', t - 20 * HOUR, t - 20 * HOUR), log: [{ at: t - 3 * DAY, text: '사례 열림 · 주민 도움 요청 · 식사가 어려워요' }, { at: t - 20 * HOUR, text: '지원 합의: 밑반찬 배달 주 2회 · ○○종합사회복지관 · 회신 링크 보냄' }] },
  ];

  const AG = { '○○종합사회복지관': 'ag1', '○○구 보건소': 'ag2', '○○구 정신건강복지센터': 'ag3' };
  cases.forEach(c => { c.tries = c.tries || []; if (AG[c.provider]) c.agencyId = AG[c.provider]; });
  cases.slice().sort((a, b) => a.signalAt - b.signalAt).forEach((c, i) => { c.no = `${String(new Date(c.signalAt).getFullYear()).slice(2)}-${String(i + 1).padStart(3, '0')}`; });
  return {
    v: V, clockOffset: 0, meId: null, sample: true,
    settings: { promptWaitHours: 24, desk: { name: '이음허브 창구 (○○동 행정복지센터 1층)', phone: '031-000-1000', hours: '평일 09:00–18:00' } },
    staff, clinics, agencies: defaultAgencies(), groups, residents: [A, B, C, D, E, F], alerts, cases, requests: [],
  };
}
