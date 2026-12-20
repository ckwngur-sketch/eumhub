// 이웃 살핌 알리기: 통장·반장, 관리인, 동네 가게가 걱정되는 이웃을 30초 안에 알린다(로그인 없음).
import * as S from './store.js';
import { mark, ic, autoTidy } from './art.js';
autoTidy();

const app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const WHAT = ['우편물·전단지가 쌓여 있어요', '며칠째 보이지 않아요', '밤에도 불이 안 켜져요', '냄새나 벌레가 심해요', '끼니를 못 챙기는 것 같아요', '술을 많이 드시는 것 같아요', '몸이 많이 안 좋아 보여요'];
const SINCE = ['오늘', '2~3일 전부터', '일주일쯤', '더 오래'];
const ROLE = ['통장·반장', '이웃', '관리인·경비', '가게·배달', '기타'];
const DONGS = ['○○동', '△△동', '□□동'];
const fresh = () => ({ dong: DONGS[0], place: '', name: '', what: [], since: SINCE[1], memo: '', role: ROLE[0], phone: '' });
let f = fresh(), sent = false, mine = [];
try { mine = JSON.parse(sessionStorage.getItem('eum-reports') || '[]'); } catch (e) { }
const keep = () => { try { sessionStorage.setItem('eum-reports', JSON.stringify(mine)); } catch (e) { } };

function toast(t) { document.querySelectorAll('.toast').forEach(x => x.remove()); const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); }
const head = () => `<header class="hdr"><span class="logo">${mark(24)}<span>이음허브</span></span><span class="ttl">이웃 살핌 알리기</span></header>`;
const picks = (k, opts, multi) => `<div class="picks">${opts.map(o => `<button type="button" class="pick ${(multi ? f[k].includes(o) : f[k] === o) ? 'on' : ''}" data-a="pick" data-k="${k}" data-v="${esc(o)}" aria-pressed="${multi ? f[k].includes(o) : f[k] === o}">${esc(o)}</button>`).join('')}</div>`;
const ST = { new: '담당자에게 전달됨', ack: '담당자가 확인하고 있어요', done: '담당자가 확인을 마쳤어요' };
function myList() {
  const as = S.get().alerts.filter(a => mine.includes(a.id));
  return as.length ? `<div class="sect">내가 알린 내용</div><div class="list">${as.map(a => `<div class="item"><span class="t"><b>${esc(a.subject)}</b><small>${S.fmtShort(a.at)} · ${ST[a.status]}</small></span><span class="tag ${a.status === 'done' ? 'grey' : 'amber'}">${a.status === 'done' ? '확인 끝' : a.status === 'ack' ? '확인 중' : '전달됨'}</span></div>`).join('')}</div>
    <div class="card flat"><p class="muted" style="font-size:.88rem;margin:0">그분의 사정을 지키기 위해 확인 결과는 ‘확인했어요’까지만 알려 드려요.</p></div>` : '';
}
function view() {
  const urgent = `<div class="urgent"><span>쓰러져 있거나 대답이 없으면 여기에 적지 말고 <b>119</b>에 먼저 전화하세요.</span><a href="tel:119">119</a></div>`;
  if (sent) return head() + `<main><div class="pad"><h2>담당자에게 알렸어요</h2><p class="lead">이음허브 담당자가 확인하고 필요하면 찾아가 볼게요. 살펴 주셔서 고마워요.</p>
      <button class="btn line sm mt" data-a="again">다른 이웃 알리기</button></div>${myList()}</main>`;
  return head() + `<main><div class="pad">
    <h2>걱정되는 이웃이 있나요?</h2>
    <p class="lead" style="margin-bottom:14px">본 것만 알려 주시면 이음허브 담당자가 확인해요. 알린 분이 누구인지는 그분께 말하지 않아요.</p>
    ${urgent}
    <div class="q">어디에 사는 분인가요?</div>
    ${picks('dong', DONGS)}
    <div class="field"><label for="place">건물과 호수</label><input id="place" data-f="place" value="${esc(f.place)}" placeholder="예: ○○원룸 302호"></div>
    <div class="field"><label for="name">아는 이름이나 호칭 (선택)</label><input id="name" data-f="name" value="${esc(f.name)}" placeholder="예: 302호 박씨 아저씨"></div>
    <div class="q">무엇을 보셨나요?<small>여러 개 고를 수 있어요</small></div>
    ${picks('what', WHAT, true)}
    <div class="q">언제부터인가요?</div>
    ${picks('since', SINCE)}
    <div class="field"><label for="memo">더 알려 주실 내용 (선택)</label><textarea id="memo" data-f="memo" rows="2" placeholder="예: 택배가 문 앞에 그대로예요">${esc(f.memo)}</textarea></div>
    <div class="q">알리는 분</div>
    ${picks('role', ROLE)}
    <div class="field"><label for="phone">연락처 (선택)</label><input id="phone" data-f="phone" type="tel" value="${esc(f.phone)}" placeholder="담당자가 더 여쭐 때만 써요"></div>
    <button class="btn mt" data-a="send">담당자에게 알리기</button>
  </div>${myList()}</main>`;
}
function render(force) { const act = document.activeElement; if (!force && act && /INPUT|TEXTAREA/.test(act.tagName)) return; const y = scrollY; app.innerHTML = view(); scrollTo(0, y); }
const ACT = {
  pick: (el) => { const k = el.dataset.k, v = el.dataset.v; if (Array.isArray(f[k])) f[k] = f[k].includes(v) ? f[k].filter(x => x !== v) : [...f[k], v]; else f[k] = v; render(true); },
  send: () => {
    if (!f.place.trim()) { toast('건물과 호수를 적어 주세요'); document.getElementById('place').focus(); return; }
    if (!f.what.length && !f.memo.trim()) return toast('무엇을 보셨는지 골라 주세요');
    let id;
    S.update(s => { id = S.addReport(s, { subject: `${f.dong} ${f.place.trim()}`, name: f.name.trim(), dong: f.dong, reason: `${f.what.join(', ') || '직접 적은 내용'} · ${f.since}`, memo: f.memo.trim(), reporter: { role: f.role, phone: f.phone.trim() } }).id; });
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
S.load(); S.subscribe(() => render()); render(true); S.hello();
