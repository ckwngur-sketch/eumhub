// 모임 채팅방 대화 (기기 안에서 도는 규칙 기반)
//  - 주민이 글을 올리면 같은 모임 이웃과 ‘모임 안내’가 짧게 답한다.
//  - 일시·장소·비용·준비물·비 오는 날 같은 물음은 모임 정보로 ‘모임 안내(자동)’가 답한다.
//  - 답을 모르는 물음은 담당자에게 ‘답 안 한 질문’으로 남긴다.
//  - “이번 주 갈게요 / 못 가요”는 다음 모임 참석 응답으로 적어 담당자가 본다.
//  - 위급한 말이나 전화번호·주소는 올리기 전에 한 번 묻는다(이웃 모두가 보는 방이므로).
// 서버가 없으므로 이웃의 답은 기기 안에서 만든 예시다. 실제로 운영하면 같은 모임 주민이 답한다.

import { now, uid, nextSession, fmtDate, hasJong } from './store.js';
import { norm, EMERGENCY, FICTION, SICK } from './engine.js';

const FOLKS = {
  '당구': ['큐대 김씨', '스리쿠션 이씨'], '걷기': ['새벽길 박씨', '느티나무'], '바둑·장기': ['장군 최씨', '한수 선생'],
  '식사': ['된장국', '숟가락 윤씨'], '탁구': ['핑퐁 강씨', '라켓 정씨'], '텃밭': ['상추 농부', '물뿌리개'],
  '노래': ['십팔번 오씨', '흥부자'], '낚시': ['찌 박씨', '붕어 한씨'], _: ['동네 이웃', '느티나무'],
};
const BRING = {
  '당구': '몸만 오시면 돼요. 큐는 당구장에 있어요.', '걷기': '편한 운동화랑 물 한 병이면 돼요.',
  '바둑·장기': '바둑판과 장기판은 쉼터에 있어요. 몸만 오세요.', '식사': '수저는 식당에 있어요. 식비만 챙겨 오세요.',
  '탁구': '라켓은 빌려 드려요. 편한 운동화를 챙겨 오세요.', '텃밭': '모자와 장갑, 물 한 병 챙겨 오세요. 호미는 텃밭에 있어요.',
  '노래': '목 풀 물 한 병이면 돼요.', '낚시': '낚싯대는 같이 써요. 모자와 물을 챙겨 오세요.',
};
const RAINY = {
  '걷기': '비 오는 날은 복지관 복도 걷기로 바꿔요. 바뀌면 여기에 먼저 알려 드려요.',
  '텃밭': '비가 많이 오면 쉬어요. 쉬는 날은 전날 여기에 알려 드려요.',
  '낚시': '비가 오면 쉬어요. 쉬는 날은 전날 여기에 알려 드려요.',
};
const EASY = {
  '당구': '저도 처음엔 공도 잘 못 맞췄어요. 같이 치면 금방 늘어요.', '걷기': '천천히 걸어요. 힘드시면 벤치에서 쉬었다 가요.',
  '바둑·장기': '규칙부터 같이 두면서 알려 드릴게요. 훈수는 살살 할게요.', '식사': '밥 먹는 데 처음이 어디 있나요. 편하게 오세요.',
  '탁구': '공 주고받기부터 해요. 다들 처음엔 그랬어요.', '텃밭': '물 주기부터 같이 해요. 금방 익숙해지세요.',
};

export const hostWho = (g) => /가족센터/.test(g.host || '') ? '모임 안내(가족센터)' : '모임 안내(복지관)';
export const isHost = (c) => /^모임 안내/.test(c.who || '');
export const folksOf = (g) => FOLKS[g.interest] || FOLKS._;
// 지금 보이는 글과 아직 ‘입력 중’인 글
export const shown = (g, t = now()) => g.chat.filter(c => c.at <= t);
export const pending = (g, t = now()) => g.chat.filter(c => c.at > t).sort((a, b) => a.at - b.at);
// 다음 모임에 대한 참석 응답(지난 회차 응답은 버린다)
export function rsvpOf(su, g, t = now()) { const nx = nextSession(g, t); return su && su.rsvp && su.rsvp.for === nx ? su.rsvp : null; }
export function setRsvp(su, g, yes, why) { if (su) su.rsvp = { for: nextSession(g), yes, at: now(), why: why || '' }; }
// 담당자가 아직 답하지 않은 질문: 질문 뒤에 담당자가 쓴 안내 글이 없으면
export function openQuestions(g, t = now()) {
  const vis = shown(g, t);
  return vis.filter((c, i) => c.q && !vis.slice(i + 1).some(x => isHost(x) && !x.auto));
}
// 지난 확인 뒤 새 글(내 글 제외)
export function unread(g, su, rid, t = now()) { const from = (su && su.readAt) || (su && su.at) || 0; return shown(g, t).filter(c => c.at > from && c.rid !== rid).length; }

// 올리기 전에 물어볼 것
const PHONE = /(01[016789]|0\d{1,2})[-. ]?\d{3,4}[-. ]?\d{4}/;
const ADDR = /(\d+\s?동\s?\d+\s?호|\d+\s?번지|\d+-\d+\s?번?지?\s*(으로|로|에)?\s*(와|오세요|있어|살아))/;
export function precheck(text) {
  const n = norm(text); const sq = text.replace(/\s+/g, '');
  const hit = !FICTION.test(n) && EMERGENCY.find(e => e.re.test(n) || e.re.test(sq));
  if (hit) return { kind: 'emergency', cat: hit.cat, suicide: !!hit.suicide };
  if (PHONE.test(text)) return { kind: 'phone' };
  if (ADDR.test(text)) return { kind: 'address' };
  return null;
}

const R = {
  greet: /(안녕|반가|처음뵙|인사드|새로왔|새로들어|신입|잘부탁|가입했|들어왔)/,
  no: /(못가|못갈|못나가|못나갈|못나와|못나올|빠질|빠져야|불참|쉴게|쉴께|쉬어야|쉬겠|쉴래|안갈|못와|못올|못뵙|못봬|못뵐|참석(이|을|은)?(못|어렵|안)|어렵겠|힘들것같|힘들겠|힘들어요$)/,
  late: /(늦을|늦게|늦겠|늦어요|늦어질|늦습)/,
  go: /(갈게|갈께|갑니다|갈거|나갈게|나갈께|나갑니다|참석할|참석합|참석해요|참석이요|참석하겠|봬요|뵈요|뵙겠|뵐게|나올게|나갈래|갈래요|가겠|꼭갈|^가요$|이번주(도|에)?가요|만나요$)/,
  when: /(언제|몇시|무슨요일|요일|시간|날짜|며칠|다음모임)/,
  where: /(어디|장소|위치|가는길|찾아가|주소|몇층|어떻게가|어디로)/,
  cost: /(얼마|비용|회비|참가비|돈(은|이|을)?(내|들|얼|있)|공짜|무료|유료)/,
  bring: /(챙겨|챙길|준비물|준비할|준비해|가져가|가져와|가져갈|들고가|들고갈|필요한거|필요한게|필요한것|뭐가필요|뭐필요|복장|옷은|뭐입|뭘입)/,
  count: /(몇명|몇분|사람(이)?많|인원|누구누구|누가와|누가오|몇사람)/,
  rain: /(비(가|와|오|온|내|올|소식)|눈(이|와|오|올)|우산|날씨|추워|추운|더워|더운|장마|태풍|미세먼지)/,
  begin: /(초보|못쳐|못치|못둬|못두|할줄몰|할줄모|서툴|잘못해|잘못하|잘몰라|배워본적|해본적(이)?없|쳐본적(이)?없|안해봤|처음(이라|인데|이에|이야|해봐|해보|쳐|입니|이고|이지만))/,
  thanks: /(고마|감사|땡큐)/,
  fun: /(재밌|재미있|즐거|좋았|최고|신났|신나|덕분)/,
  low: /(힘들어|힘드|우울|슬퍼|슬프|속상|외로|쓸쓸|적적|기분이?안좋|지쳐|지치)/,
  good: /(좋아|좋다|좋네|기분좋|행복|상쾌|맛있)/,
  ask: /(뭐|무엇|뭘|뭔|왜|어디|언제|누구|누가|어떻게|어때|어떤|얼마|몇|무슨|어느)/,
  qend: /(니|냐|까|나요|는지|은지|인지|죠|지요|인가요)$/,
  ok: /^(네|넵|예|응|ㅇㅇ|그래요|알겠어요|알겠습니다|알았어요|ㅎㅎ|ㅋㅋ|넹|네네|예예)$/,
};

const clock = (t) => { const d = new Date(t); const h = d.getHours(), m = d.getMinutes(); return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시${m ? ` ${m}분` : ''}`; };
const ida = (w) => w + (hasJong(w) ? '이에요' : '예요');
const dayWord = (nx, t) => {
  const a = new Date(t), b = new Date(nx); a.setHours(0, 0, 0, 0); b.setHours(0, 0, 0, 0);
  const d = Math.round((b - a) / 864e5); const dow = fmtDate(nx).split(' ')[2];
  return d === 0 ? '오늘' : d === 1 ? '내일' : d < 7 ? `이번 ${dow}` : fmtDate(nx).replace(/ .요일$/, '');
};

// 주민이 쓴 글을 올리고 이웃·모임 안내의 답을 ‘입력 중’으로 붙인다. 돌려주는 값: 주민에게만 보일 안내
export function talk(s, g, r, text) {
  const raw = (text || '').trim(); if (!raw) return null;
  const t = now(); const n = norm(raw);
  const mine = { id: uid('gc'), rid: r.id, who: r.nick || '이웃', text: raw, at: t };
  g.chat.push(mine);
  const su = r.signups.find(x => x.groupId === g.id && x.status === 'joined');
  const nim = (r.nick || '이웃') + '님';
  const [A, B] = folksOf(g); const H = hostWho(g);
  const nx = nextSession(g, t); const when = `${dayWord(nx, t)} ${clock(nx)}`;
  const isQ = /[?？]\s*$/.test(raw) || R.qend.test(n) || (R.ask.test(n) && !R.go.test(n) && !R.no.test(n));
  const has = (k) => R[k].test(n);
  const out = []; const fx = {};
  const say = (who, text, auto) => out.push({ who, text, auto: !!auto });

  if (has('greet')) say(A, `${nim}, 반가워요!`);
  const sick = SICK.test(n);
  if (has('no') && !isQ) {
    setRsvp(su, g, false, sick ? '몸이 불편' : ''); fx.rsvp = false;
    say(A, sick ? '에고, 몸조리 잘하세요. 다음에 봬요.' : '아쉽네요. 다음에 꼭 봬요.');
    say(H, `알겠어요. ${dayWord(nx, t)} 모임은 쉬시는 걸로 적어 둘게요.`, true);
    if (sick) fx.sick = true;
  } else if (has('late') && !isQ) {
    setRsvp(su, g, true, '늦게 옴'); fx.rsvp = true;
    say(A, '천천히 오세요. 기다릴게요.');
  } else if (has('go') && !isQ) {
    setRsvp(su, g, true); fx.rsvp = true;
    say(A, `좋아요, ${when}에 봬요!`);
  }
  if (has('begin')) say(B, EASY[g.interest] || '처음이셔도 괜찮아요. 다들 그렇게 시작했어요.');

  if (isQ) {
    const facts = [];
    if (has('when')) facts.push(`다음 모임은 ${ida(when)}.`);
    if (has('where')) facts.push(`${g.place}에서 만나요. 걸어서 ${Math.max(3, Math.round(g.dist * 15))}분쯤이에요.`);
    if (has('cost')) facts.push(g.cost === '무료' ? '비용은 들지 않아요.' : `비용은 ${ida(g.cost)}.`);
    if (has('bring')) facts.push(BRING[g.interest] || '따로 챙길 건 없어요. 편하게 오세요.');
    if (has('count')) facts.push(`지금 ${g.members}명이 함께해요. ${g.max}명까지 모여요.`);
    if (has('rain')) facts.push(RAINY[g.interest] || '실내에서 해서 비가 와도 모여요. 오실 때 우산 챙기세요.');
    if (facts.length) say(H, facts.join('\n'), true);
    else if (!out.length) { mine.q = true; fx.q = true; say(H, '좋은 질문이에요.\n담당 선생님이 확인해서 여기에 남겨 드릴게요.', true); }
  } else if (has('rain') && !out.length) say(A, '날씨가 그러네요. 오실 때 조심히 오세요.');

  if (has('thanks') && !isQ) say(B, '별말씀을요. 저도 고마워요.');
  if (has('fun') && !isQ) say(B, `그러게요. ${nim} 덕분에 저도 즐거웠어요.`);
  if (sick && !fx.sick) { fx.sick = true; say(A, '에고, 몸은 좀 괜찮으세요? 무리하지 마세요.'); }
  if (has('low') && !sick && !fx.rsvp) { fx.low = true; say(A, `${nim}, 힘내세요. 모임 나오시면 기분이 좀 풀리실 거예요.`); }
  if (has('greet') && out.length === 1) say(H, `어서 오세요.\n다음 모임은 ${when}, ${g.place}에서 해요.`, true);
  if (!out.length && has('ok')) return fx;   // ‘네’ ‘알겠어요’에는 굳이 답하지 않는다
  if (!out.length) {
    const pool = has('good')
      ? ['좋네요!', `${nim} 말씀 들으니 저도 기분이 좋네요.`]
      : ['그러게요. 모임 때 더 얘기 나눠요.', `네, ${nim}. 잘 봤어요.`, '그렇군요. 만나면 더 들려주세요.'];
    const k = (g.chat.length + raw.length) % pool.length;
    say(k % 2 ? B : A, pool[k]);
  }

  // 한 사람이 잇따라 두 번 말하면 하나로 묶는다. 셋까지만.
  const merged = [];
  out.forEach(m => { const last = merged[merged.length - 1]; if (last && last.who === m.who) last.text += '\n' + m.text; else merged.push(Object.assign({}, m)); });
  let at = t;
  merged.slice(0, 3).forEach((m, i) => {
    at += (i ? 1400 : 1200) + Math.min(1600, m.text.length * 35);
    g.chat.push({ id: uid('gc'), who: m.who, text: m.text, at, auto: m.auto || undefined, bot: true });
  });
  return fx;
}

// 모임 안내 화면의 ‘갈게요 / 못 가요’ 버튼: 채팅방에도 한 줄 남긴다
export function quickRsvp(s, g, r, yes) {
  return talk(s, g, r, yes ? '이번 모임 갈게요.' : '이번 모임은 못 가요.');
}
