// 병원 의뢰: 응급실·병동·외래에서 고립 선별 3문항이나 알코올 단기개입 뒤, 주민이 동의하면 허브로 넘긴다(로그인 없음).
// 허브는 치료하지 않는다. 의뢰를 받으면 48시간 안에 주민에게 이어 묻고, 필요한 지원을 다른 기관에 잇는다.
import * as S from './store.js';
import { mark, autoTidy } from './art.js';
autoTidy();

const app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DEPT = ['응급실', '병동', '외래', '기타'];
const WHO = ['간호사', '의사', '의료사회복지사', '기타'];
const ROUTE = [['screen', '고립 선별 3문항'], ['alcohol', '알코올 단기개입']];
const DONGS = ['○○동', '△△동', '□□동'];
const fresh = () => ({ org: '', dept: DEPT[0], who: WHO[0], rphone: '', route: 'screen', alone: '', contact: '', alcohol: '', bi: false, mhc: false, name: '', age: '', dong: DONGS[0], phone: '', owner: '모름', ownerName: '', discharge: '', memo: '', consent: false });
let f = fresh(), sent = false, mine = [];
try { mine = JSON.parse(sessionStorage.getItem('eum-refers') || '[]'); } catch (e) { }
const keep = () => { try { sessionStorage.setItem('eum-refers', JSON.stringify(mine)); } catch (e) { } };

function toast(t) { document.querySelectorAll('.toast').forEach(x => x.remove()); const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); }
const head = () => `<header class="hdr"><span class="logo">${mark(24)}<span>이음허브</span></span><span class="ttl">병원 의뢰</span></header>`;
const picks = (k, opts) => `<div class="picks">${opts.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<button type="button" class="pick ${f[k] === v ? 'on' : ''}" data-a="pick" data-k="${k}" data-v="${esc(v)}" aria-pressed="${f[k] === v}">${esc(l)}</button>`; }).join('')}</div>`;
const ST = { new: '허브에 전달됨', ack: '허브 담당자가 연락하고 있어요', done: '허브 담당자가 연락을 마쳤어요' };
function myList() {
  const as = S.get().alerts.filter(a => mine.includes(a.id));
  return as.length ? `<div class="sect">보낸 의뢰</div><div class="list">${as.map(a => `<div class="item"><span class="t"><b>${esc(a.name)}${a.age ? ` (${a.age})` : ''}</b><small>${S.fmtShort(a.at)} · ${ST[a.status]}</small></span><span class="tag ${a.status === 'done' ? 'grey' : 'amber'}">${a.status === 'done' ? '연락 끝' : a.status === 'ack' ? '연락 중' : '전달됨'}</span></div>`).join('')}</div>` : '';
}
function view() {
  if (sent) return head() + `<main><div class="pad"><h2>이음허브에 의뢰했어요</h2><p class="lead"><span class="ln">허브 담당자가 48시간 안에 주민에게 연락해요.</span><span class="ln">필요한 지원은 동네 기관에 이어 드려요.</span></p>
      <button class="btn line sm mt" data-a="again">다른 주민 의뢰하기</button></div>${myList()}</main>`;
  return head() + `<main><div class="pad">
    <h2>주민을 이음허브에 의뢰해요</h2>
    <p class="lead" style="margin-bottom:14px">선별 결과와 연락처만 넘겨 주세요. 진료 기록은 보내지 않아요.</p>
    <div class="q">어떤 입구인가요?</div>
    ${picks('route', ROUTE)}
    <div class="q">혼자 사세요?</div>${picks('alone', ['예', '아니요'])}
    <div class="q">아프면 연락할 사람이 있나요?</div>${picks('contact', ['있음', '없음'])}
    <div class="q">최근 술은 어떠세요?</div>${picks('alcohol', ['문제없음', '줄이기 어려움', '답하지 않음'])}
    ${f.route === 'alcohol' ? `<label class="ck"><input type="checkbox" data-c="bi" ${f.bi ? 'checked' : ''}> <span>응급실에서 단기 상담(5~10분)을 했어요</span></label>
    <label class="ck"><input type="checkbox" data-c="mhc" ${f.mhc ? 'checked' : ''}> <span>정신건강복지센터에도 의뢰했어요</span></label>` : ''}
    <div class="q">주민</div>
    <div class="field"><label for="name">이름</label><input id="name" data-f="name" value="${esc(f.name)}" placeholder="예: 윤○○"></div>
    <div class="field"><label for="age">나이</label><input id="age" data-f="age" type="number" min="19" max="110" value="${esc(f.age)}"></div>
    ${picks('dong', DONGS)}
    <div class="field"><label for="phone">주민 연락처</label><input id="phone" data-f="phone" type="tel" value="${esc(f.phone)}" placeholder="010-0000-0000"></div>
    <div class="field"><label for="discharge">귀가·퇴원 예정 (선택)</label><input id="discharge" data-f="discharge" type="datetime-local" value="${esc(f.discharge)}"></div>
    <div class="q">이미 담당하는 사람이 있나요?<small>동 주민센터, 통합돌봄, 사례관리 담당자</small></div>
    ${picks('owner', ['있음', '없음', '모름'])}
    ${f.owner === '있음' ? `<div class="field"><label for="ownerName">담당자 이름·소속</label><input id="ownerName" data-f="ownerName" value="${esc(f.ownerName)}" placeholder="예: ○○동 행정복지센터 김○○"></div>` : ''}
    <div class="field"><label for="memo">더 알려 주실 내용 (선택)</label><textarea id="memo" data-f="memo" rows="2" placeholder="예: 저혈당으로 내원, 집에 먹을 것이 없다고 하심">${esc(f.memo)}</textarea></div>
    <div class="q">의뢰하는 분</div>
    <div class="field"><label for="org">병원 이름</label><input id="org" data-f="org" value="${esc(f.org)}" placeholder="예: ○○병원"></div>
    ${picks('dept', DEPT)}${picks('who', WHO)}
    <div class="field"><label for="rphone">회신받을 연락처 (선택)</label><input id="rphone" data-f="rphone" type="tel" value="${esc(f.rphone)}"></div>
    <label class="ck mt"><input type="checkbox" data-c="consent" ${f.consent ? 'checked' : ''}> <span><b>주민이 이음허브 의뢰와 연락처 전달에 동의했어요</b></span></label>
    <button class="btn mt" data-a="send">이음허브에 의뢰하기</button>
  </div>${myList()}</main>`;
}
function render(force) { const act = document.activeElement; if (!force && act && /INPUT|TEXTAREA/.test(act.tagName)) return; const y = scrollY; app.innerHTML = view(); scrollTo(0, y); }
const ACT = {
  pick: (el) => { f[el.dataset.k] = el.dataset.v; render(true); },
  send: () => {
    if (!f.alone || !f.contact || !f.alcohol) return toast('선별 문항 세 개를 모두 골라 주세요');
    if (!f.name.trim()) { toast('주민 이름을 적어 주세요'); document.getElementById('name').focus(); return; }
    if (f.phone.replace(/\D/g, '').length < 9) { toast('주민 연락처를 적어 주세요'); document.getElementById('phone').focus(); return; }
    if (!f.consent) return toast('주민 동의를 받은 뒤 의뢰할 수 있어요');
    let id;
    S.update(s => { id = S.addReferral(s, { route: f.route, q: { alone: f.alone, contact: f.contact, alcohol: f.alcohol }, bi: f.bi, mhc: f.mhc, name: f.name.trim(), age: Number(f.age) || null, dong: f.dong, phone: f.phone.trim(), owner: f.owner === '있음' ? f.ownerName.trim() || '있음(이름 미기재)' : '', dischargeAt: f.discharge ? new Date(f.discharge).getTime() : null, memo: f.memo.trim(), org: f.org.trim(), dept: f.dept, who: f.who, rphone: f.rphone.trim() }).id; });
    mine.unshift(id); keep(); sent = true; f = fresh(); render(true); scrollTo(0, 0);
  },
  again: () => { sent = false; render(true); scrollTo(0, 0); },
};
document.addEventListener('click', (e) => {
  const tel = S.EMBED && e.target.closest('a[href^="tel:"]');
  if (tel) { e.preventDefault(); toast('미리보기에서는 전화가 걸리지 않아요'); return; }
  const el = e.target.closest('[data-a]'); if (!el || !ACT[el.dataset.a]) return; e.preventDefault(); ACT[el.dataset.a](el);
});
document.addEventListener('input', (e) => { const k = e.target.dataset.f; if (k) f[k] = e.target.value; });
document.addEventListener('change', (e) => { const k = e.target.dataset.c; if (k) { f[k] = e.target.checked; if (k !== 'consent') render(true); } });
S.load(); S.subscribe(() => render()); render(true); S.hello();
