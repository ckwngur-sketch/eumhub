// 회신 화면(로그인 없음)
// - 제공처: 지원을 맡은 기관이 링크 하나로 접수·제공 완료를 회신한다.
// - 기존 담당자(B 한시 보완): 허브의 공동방문 결과를 받아 보고, 지원이 도착했는지 확인해 허브에 회신한다.
import * as S from './store.js';
import { mark, ic, autoTidy, dots } from './art.js';
autoTidy();

const app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toInput = (t) => { if (!t) return ''; const d = new Date(t); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const fromInput = (v) => v ? new Date(v).getTime() : null;
let tok = decodeURIComponent(location.hash.slice(1));
let mode = ''; // '' | 'decline' | 'edit'

function toast(t) { document.querySelectorAll('.toast').forEach(x => x.remove()); const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); }
const head = (ttl = '지원 회신') => `<header class="hdr"><span class="logo">${mark(24)}<span>이음허브</span></span><span class="ttl">${ttl}</span></header>`;

function pickView() {
  const cs = S.get().cases.filter(c => c.prov && !c.closedAt); const os = S.get().cases.filter(c => c.own && !c.closedAt);
  if (!S.EMBED) return head() + `<main><div class="pad"><h2>주소를 다시 확인해 주세요</h2><p class="lead">이 화면은 이음허브 담당자가 보낸 회신 링크로만 열려요. 받은 문자나 메신저의 주소를 다시 눌러 주세요.</p></div></main>`;
  return head() + `<main><div class="pad"><h2>회신할 의뢰를 골라 주세요</h2><p class="lead">담당자가 보낸 링크를 누르면 해당 의뢰가 바로 열려요. 지금 보낸 링크는 아래와 같아요.</p></div>
    <div class="list">${cs.length ? cs.map(c => `<button class="item" data-a="open" data-tok="${c.prov.tok}"><span class="t"><b>${esc(c.support)}</b><small>${esc(c.provider)} · ${S.PROV_WORD[c.prov.status]}</small></span><span class="chev">›</span></button>`).join('') + os.map(c => `<button class="item" data-a="open" data-tok="${c.own.tok}"><span class="t"><b>공동방문 결과 · ${esc((S.resident(c.residentId) || {}).name || '')}</b><small>${esc(c.owner || '기존 담당자')} · ${S.OWN_WORD[c.own.status]}</small></span><span class="chev">›</span></button>`).join('') : '<div class="empty">보낸 회신 링크가 아직 없어요.<br>담당자 화면의 사례에서 ‘회신 링크 만들기’를 눌러 보세요.</div>'}</div></main>`;
}

function ownView(c) {
  const w = c.own; const r = S.resident(c.residentId) || {}; const st = S.get().staff[0];
  let act = '';
  if (c.closedAt) act = `<div class="note">허브 지원을 마쳤어요. 이 주민의 담당은 계속 ${esc(c.owner || '기존 담당자')}님이에요.</div>`;
  else if (mode === 'notyet') act = `<div class="q">어떤 상황인가요?</div>
      <div class="field" style="margin-top:0"><textarea id="note" rows="3" placeholder="예: 보건소 방문이 다음 주로 밀렸어요"></textarea></div>
      <button class="btn coral" data-a="notyet">아직 도착하지 않았다고 회신하기</button><button class="btn line sm mt" data-a="mode" data-v="">돌아가기</button>`;
  else if (w.status === 'arrived') act = `<div class="note"><b>${S.fmtDate(c.arrivedAt || w.at)}</b> 도착을 확인했다고 회신했어요. 허브가 지원을 마무리해요.</div>`;
  else act = `${w.status === 'notyet' ? `<div class="note">아직 도착하지 않았다고 회신했어요${w.note ? ` · ${esc(w.note)}` : ''}. 허브가 제공처에 확인해요.</div>` : ''}
      <div class="field"><label for="when">도착을 확인한 날</label><input id="when" type="datetime-local" value="${toInput(S.now())}"></div>
      <div class="field"><label for="note">전할 말 (선택)</label><input id="note" placeholder="예: 주민과 통화, 방문 간호 받으심"></div>
      <button class="btn" data-a="arrived">${ic.check} 도착을 확인했어요</button>${w.status === 'notyet' ? '' : '<button class="btn line sm mt" data-a="mode" data-v="notyet">아직 도착하지 않았어요</button>'}`;
  const step = c.closedAt ? 4 : w.status === 'arrived' ? 3 : 2;
  const pc = (i) => i < step ? 'ok' : i === step ? 'now' : '';
  return head('기존 담당자 회신') + `<main>
    <div class="pad" style="padding-bottom:6px"><h2>${esc(c.owner || '기존 담당자')}</h2><p class="lead">이음허브가 공동방문 결과를 알려 드려요. 지원이 도착했는지 확인해서 알려 주세요.</p></div>
    <div class="card"><dl class="kv">
      <dt>주민</dt><dd>${esc(r.name || '')}${r.age ? ` (${r.age}세)` : ''} · ${esc(r.dong || '')}</dd>
      <dt>공동방문</dt><dd>${c.visitAt ? S.fmtDate(c.visitAt) : '-'}${c.visitNote ? `<br>${esc(c.visitNote)}` : ''}</dd>
      <dt>지원</dt><dd>${esc(c.support || '-')}${c.provider ? `<br>${esc(c.provider)}` : ''}</dd>
      <dt>제공 예정</dt><dd>${c.firstServiceAt ? S.fmtDate(c.firstServiceAt) : '다시 정해요'}</dd>
      <dt>허브 담당</dt><dd>${esc(st.name)}<br><a href="tel:${st.phone.replace(/[^0-9]/g, '')}">${esc(st.phone)}</a></dd></dl></div>
    <div class="card"><div class="prog"><div class="${pc(1)}">공동방문</div><div class="${pc(2)}">도착 확인</div><div class="${pc(3)}">허브 종료</div></div></div>
    <div class="pad" style="padding-top:4px">${act}</div>
    ${w.log.length ? `<div class="card flat"><ul class="logl">${w.log.map(l => `<li>${dots(`${S.fmtShort(l.at)} · ${esc(l.text.replace('기존 담당자 회신: ', ''))}`)}</li>`).join('')}</ul></div>` : ''}
    <div class="card flat"><p class="muted" style="font-size:.88rem;margin:0">허브는 공동방문 한 번만 보탰어요. 이 주민의 책임 담당은 계속 기존 담당자님이에요.</p></div>
  </main>`;
}
function view() {
  const c = S.caseByTok(tok); if (!c) { const o = S.caseByOwnTok(tok); return o ? ownView(o) : pickView(); }
  const p = c.prov; const r = S.resident(c.residentId) || {}; const st = S.get().staff[0];
  const step = p.status === 'done' ? 2 : p.status === 'accepted' ? 1 : 0;
  const pc = (i) => p.status === 'declined' ? '' : i < step || (i === 1 && step === 2) ? 'ok' : i === step ? 'now' : '';
  let act = '';
  if (c.closedAt) act = `<div class="note">이 의뢰는 종료됐어요. 회신해 주셔서 고마워요.</div>`;
  else if (mode === 'decline') act = `<div class="q">어려운 이유를 알려 주세요</div>
      <div class="field" style="margin-top:0"><textarea id="note" rows="3" placeholder="예: 이번 달 배달 인원이 다 찼어요"></textarea></div>
      <button class="btn coral" data-a="decline">제공이 어렵다고 회신하기</button><button class="btn line sm mt" data-a="mode" data-v="">돌아가기</button>`;
  else if (p.status === 'sent') act = `<div class="field"><label for="when">첫 제공 예정일</label><input id="when" type="datetime-local" value="${toInput(c.firstServiceAt)}"></div>
      <button class="btn" data-a="accept">${ic.check} 접수했어요</button><button class="btn line sm mt" data-a="mode" data-v="decline">제공이 어려워요</button>`;
  else if (p.status === 'accepted' || mode === 'edit') act = `<div class="field"><label for="when">실제로 제공한 날</label><input id="when" type="datetime-local" value="${toInput(mode === 'edit' ? p.serviceAt : Math.min(S.now(), c.firstServiceAt || S.now()))}"></div>
      <div class="field"><label for="note">전할 말 (선택)</label><input id="note" placeholder="예: 문 앞에 두고 왔어요"></div>
      <button class="btn" data-a="done">${ic.check} 제공했어요</button><button class="btn line sm mt" data-a="mode" data-v="decline">제공이 어려워요</button>`;
  else if (p.status === 'done') act = `<div class="note"><b>${S.fmtDate(p.serviceAt)}</b>에 제공했다고 회신했어요. 허브 담당자가 3일 안에 주민에게 잘 받으셨는지 직접 확인해요.</div><button class="btn line sm mt" data-a="mode" data-v="edit">회신 고치기</button>`;
  else if (p.status === 'declined') act = `<div class="note">제공이 어렵다고 회신했어요. 허브 담당자가 다른 제공처를 찾아요.</div><button class="btn line sm mt" data-a="reopen">다시 맡을 수 있어요</button>`;
  return head() + `<main>
    <div class="pad" style="padding-bottom:6px"><h2>${esc(c.provider)}</h2><p class="lead">이음허브가 아래 지원을 부탁드렸어요. 진행 상황을 눌러서 알려 주세요.</p></div>
    <div class="card"><dl class="kv">
      <dt>지원</dt><dd>${esc(c.support)}</dd>
      <dt>대상</dt><dd>${esc(r.name || '')}${r.age ? ` (${r.age}세)` : ''} · ${esc(r.dong || '')}</dd>
      <dt>첫 제공</dt><dd>${c.firstServiceAt ? S.fmtDate(c.firstServiceAt) : '다시 정해요'}</dd>
      <dt>담당자</dt><dd>${esc(st.name)}<br><a href="tel:${st.phone.replace(/[^0-9]/g, '')}">${esc(st.phone)}</a></dd></dl></div>
    <div class="card"><div class="prog"><div class="${pc(0)}">접수</div><div class="${pc(1)}">제공</div><div class="${p.status === 'done' ? (c.arrivedAt ? 'ok' : 'now') : ''}">허브가 주민에게<br>도착 확인</div></div></div>
    <div class="pad" style="padding-top:4px">${act}</div>
    ${p.log.length ? `<div class="card flat"><ul class="logl">${p.log.map(l => `<li>${dots(`${S.fmtShort(l.at)} · ${esc(l.text.replace('제공처 회신: ', ''))}`)}</li>`).join('')}</ul></div>` : ''}
    <div class="card flat"><p class="muted" style="font-size:.88rem;margin:0">이 화면에는 지원에 필요한 정보만 보여요. 주소와 연락처는 담당자가 따로 알려 드려요. 급한 일은 담당자에게 전화해 주세요.</p></div>
  </main>`;
}
function render() { const act = document.activeElement; if (act && /INPUT|TEXTAREA/.test(act.tagName)) return; app.innerHTML = view(); }
const v = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
const ACT = {
  open: (el) => { tok = el.dataset.tok; mode = ''; history.replaceState(null, '', '#' + tok); app.innerHTML = view(); scrollTo(0, 0); },
  mode: (el) => { mode = el.dataset.v; app.innerHTML = view(); },
  accept: () => { const when = fromInput(v('when')); mode = ''; document.activeElement.blur(); S.update(() => S.provReply(S.caseByTok(tok), 'accepted', { serviceAt: when })); toast('접수로 회신했어요'); },
  done: () => { const when = fromInput(v('when')) || S.now(), note = v('note'); if (when > S.now() + 60e3) return toast('제공한 날은 지금보다 뒤일 수 없어요'); mode = ''; document.activeElement.blur(); S.update(() => S.provReply(S.caseByTok(tok), 'done', { serviceAt: when, note })); toast('제공 완료로 회신했어요'); },
  decline: () => { const note = v('note'); if (!note) return toast('어려운 이유를 적어 주세요'); mode = ''; document.activeElement.blur(); S.update(() => S.provReply(S.caseByTok(tok), 'declined', { note })); toast('회신했어요'); },
  arrived: () => { const when = fromInput(v('when')) || S.now(), note = v('note'); if (when > S.now() + 60e3) return toast('확인한 날은 지금보다 뒤일 수 없어요'); mode = ''; document.activeElement.blur(); S.update(() => S.ownReply(S.caseByOwnTok(tok), 'arrived', { at: when, note })); toast('도착 확인을 회신했어요'); },
  notyet: () => { const note = v('note'); if (!note) return toast('상황을 적어 주세요'); mode = ''; document.activeElement.blur(); S.update(() => S.ownReply(S.caseByOwnTok(tok), 'notyet', { note })); toast('회신했어요'); },
  reopen: () => { S.update(() => { const c = S.caseByTok(tok); c.prov.status = 'sent'; c.prov.at = S.now(); c.providerMissing = false; (c.log = c.log || []).push({ at: S.now(), text: '제공처 회신: 다시 맡을 수 있음' }); c.prov.log.push({ at: S.now(), text: '다시 맡을 수 있음' }); }); },
};
document.addEventListener('click', (e) => {
  const tel = S.EMBED && e.target.closest('a[href^="tel:"]');
  if (tel) { e.preventDefault(); toast(`전화 ${tel.textContent} · 미리보기에서는 걸리지 않아요`); return; }
  const el = e.target.closest('[data-a]'); if (!el || !ACT[el.dataset.a]) return; e.preventDefault(); ACT[el.dataset.a](el);
});
addEventListener('hashchange', () => { tok = decodeURIComponent(location.hash.slice(1)); mode = ''; app.innerHTML = view(); });
if (S.EMBED) addEventListener('message', (e) => { const d = e.data; if (d && e.source === parent && d.eumhub === 'open') { tok = d.tok || ''; mode = ''; app.innerHTML = view(); scrollTo(0, 0); } });
S.load(); S.subscribe(render); app.innerHTML = view(); S.hello();
