// 공모전과 대회 일정. 찾아 둔 목록(data/contests.js)에 멤버가 넣은 대회를 더해 누구나 본다.
import * as api from './api.js';
import { S, canWrite, refresh } from './store.js';
import { h, btn, ask, chips, formDialog, linkTo, linkValue, toast } from './ui.js';
import { ddayText, diffDays } from './logic.js';
import { CHECKED, CONTESTS, YEARLY } from '../data/contests.js';

export const FIELDS = ['개발', 'AI·데이터', '보안', '아이디어', '논문·금융', '디자인', '영상·사진', '글', '기타'];
const FIRST = 10; // 묶음마다 먼저 보여 주는 개수
let field = '';
let word = '';
const opened = new Set(); // 다 펼친 묶음

const plain = (text) => text.replace(/\s/g, '').toLowerCase();
const known = new Set(CONTESTS.flatMap((c) => [c.link, plain(c.title)]));
// 찾아 둔 대회와 멤버가 넣은 대회를 마감이 가까운 차례로. 같은 대회는 한 번만
const all = () => [...CONTESTS, ...S.contests.filter((c) => !known.has(c.link) && !known.has(plain(c.title))).map((c) => ({ ...c, ends: c.ends_on, row: c }))]
  .sort((a, b) => a.ends.localeCompare(b.ends));
const waiting = (c) => c.starts > S.today; // 아직 열리지 않음
export const openCount = () => all().filter((c) => c.ends >= S.today && !waiting(c)).length;

function write(old) {
  formDialog({
    title: old ? '일정 고치기' : '대회 추가',
    fields: [
      { name: 'title', label: '이름', required: true, maxlength: 100, value: old?.title },
      { name: 'ends_on', label: '접수 마감', type: 'date', required: true, value: old?.ends_on },
      { name: 'field', label: '분야', type: 'select', required: true, value: old?.field || FIELDS[0], options: FIELDS.map((f) => [f, f]) },
      { name: 'host', label: '여는 곳', maxlength: 60, value: old?.host },
      { name: 'link', label: '안내 주소', maxlength: 500, value: old?.link, placeholder: 'https://' },
      { name: 'note', label: '한마디', maxlength: 300, value: old?.note, hint: '참가 조건이나 상금처럼 알아 두면 좋은 것. 여기 적은 것은 누구나 볼 수 있어요' },
    ],
    onSubmit: async (values) => {
      const row = { ...values, link: linkValue(values.link) };
      if (old) await api.update('contests', { id: old.id }, row); else await api.insert('contests', row);
      await refresh('contests');
      toast('저장했어요');
    },
  });
}
async function erase(contest) {
  if (!(await ask(`${contest.title} 일정을 지울까요?`, '지우기'))) return;
  await api.remove('contests', { id: contest.id });
  await refresh('contests');
}

const day = (ymd) => `${Number(ymd.slice(5, 7))}월 ${Number(ymd.slice(8))}일`;
const tools = (c) => c.row && canWrite() && h('div', { class: 'actions' }, btn('고치기', () => write(c.row), 'small'), btn('지우기', () => erase(c.row), 'small'));

const flag = (c) => { const left = diffDays(S.today, c.ends); return h('span', { class: `flag${!waiting(c) && left <= 7 ? ' hot' : ''}` }, waiting(c) ? `${day(c.starts)}부터` : ddayText(left)); };
const poster = (c) => h('img', { src: new URL(`../poster/${c.id}.webp`, import.meta.url).href, alt: `${c.title} 포스터`, loading: 'lazy' });
// 사랑방 마당에 붙이는, 마감이 가까운 대회
export const closing = (count) => h('section', {}, h('h2', {}, h('a', { href: '#sarang/contests' }, '곧 끝나는 대회')),
  h('ul', { class: 'pinned' }, all().filter((c) => c.poster && c.ends >= S.today && !waiting(c)).slice(0, count)
    .map((c) => h('li', {}, h('a', { href: '#sarang/contests' }, h('span', { class: 'poster' }, poster(c), flag(c)), h('span', {}, c.title))))));

function bill(c) {
  const last = [day(c.ends), c.time].filter(Boolean).join(' ');
  const term = c.starts === c.ends ? last : c.starts ? `${day(c.starts)} ~ ${last}` : `${last}까지`;
  const fact = (name, value) => value && h('div', {}, h('dt', {}, name), h('dd', {}, value));
  return h('article', { class: 'bill' },
    h('div', { class: 'poster' }, c.poster ? poster(c)
      : h('div', { class: 'paperbill', 'data-ink': Math.max(0, FIELDS.indexOf(c.field)), 'aria-hidden': 'true' }, h('span', {}, c.host || c.field), h('b', {}, c.title), h('span', {}, `${day(c.ends)}까지`)), flag(c)),
    h('div', { class: 'told' },
      h('p', { class: 'marks' }, h('span', { class: 'badge' }, c.field || '기타'), c.host && h('span', { class: 'soft' }, c.host)),
      h('h3', {}, c.title),
      h('dl', {}, fact(c.run ? '대회 기간' : '모집', term), fact('대상', c.who), fact('상금', c.prize)),
      c.note && h('p', {}, c.note), linkTo(c.link, '안내 보기'), tools(c)));
}

export function contests() {
  const list = all(), open = list.filter((c) => c.ends >= S.today), over = list.filter((c) => c.ends < S.today).reverse();
  const used = FIELDS.filter((f) => open.some((c) => c.field === f));
  if (!used.includes(field)) field = '';
  const soon = (c) => diffDays(S.today, c.ends);
  const walls = [
    ['일주일 안에 끝나요', open.filter((c) => !waiting(c) && soon(c) <= 7)],
    ['한 달 안에 끝나요', open.filter((c) => !waiting(c) && soon(c) > 7 && soon(c) <= 31)],
    ['천천히 준비해도 돼요', open.filter((c) => !waiting(c) && soon(c) > 31)],
    ['곧 열려요', open.filter(waiting).sort((a, b) => a.starts.localeCompare(b.starts))],
  ].map(([name, items]) => {
    const bills = items.filter((c) => !field || c.field === field).map((c) => ({ el: bill(c), text: plain([c.title, c.host, c.field, c.who, c.prize, c.note].join(' ')) }));
    const count = h('small', {});
    const more = btn('', () => { opened.add(name); sift(); });
    return { name, bills, count, more, el: h('section', { class: 'batch' }, h('h2', {}, `${name} `, count), h('div', { class: 'bills' }, bills.map((b) => b.el)), more) };
  });
  const total = h('p', { role: 'status' });
  const none = h('p', { class: 'empty' }, '맞는 대회가 없어요');
  // 낱말로 거르고, 고르지 않았을 때는 묶음마다 앞의 것만 보여 준다
  function sift() {
    let sum = 0;
    for (const wall of walls) {
      const fits = wall.bills.filter((b) => b.text.includes(plain(word)));
      const shown = word || field || opened.has(wall.name) ? fits : fits.slice(0, FIRST);
      for (const b of wall.bills) b.el.hidden = !shown.includes(b);
      wall.el.hidden = !fits.length;
      wall.count.textContent = `${fits.length}개`;
      wall.more.hidden = shown.length === fits.length;
      wall.more.textContent = `나머지 ${fits.length - shown.length}개 보기`;
      sum += fits.length;
    }
    total.textContent = `${word || field ? '찾은 대회' : '모두'} ${sum}개`;
    none.hidden = sum > 0;
  }
  sift();
  const month = Number(S.today.slice(5, 7));
  const months = [...new Set(YEARLY.map((y) => y.month))].sort((a, b) => ((a - month + 12) % 12) - ((b - month + 12) % 12));
  return {
    title: '공모전과 대회', tagline: '모집 기간, 대상, 상금을 간추려 붙여 두었어요',
    body: [
      h('div', { class: 'finder' },
        chips('분야', [['', '전체', open.length], ...used.map((f) => [f, f, open.filter((c) => c.field === f).length])], field, (key) => { field = key; }),
        h('input', { type: 'search', 'aria-label': '대회 찾기', placeholder: '이름이나 낱말로 찾기', value: word, 'data-key': 'contest-word', oninput: (e) => { word = e.target.value.trim(); sift(); } })),
      h('div', { class: 'row' }, h('div', { class: 'actions' }, total, canWrite() && btn('대회 추가', () => write(), 'main small')), h('p', { class: 'soft' }, `${CHECKED}에 확인했어요. 내기 전에 안내 페이지에서 날짜와 조건을 다시 보세요`)),
      none, walls.map((w) => w.el),
      h('section', {}, h('h2', {}, '해마다 열리는 대회'), h('p', { class: 'soft' }, '2026년에 열린 날짜예요. 올해는 조금 달라질 수 있어요'),
        h('div', { class: 'shelves' }, months.map((m) => h('section', { class: 'card' }, h('h3', {}, `${m}월에 시작`),
          h('ul', { class: 'yearly' }, YEARLY.filter((y) => y.month === m).map((y) => h('li', {}, h('strong', {}, y.title), h('p', {}, y.when), h('p', { class: 'soft' }, y.note), linkTo(y.link, '누리집 보기')))))))),
      over.length > 0 && h('details', {}, h('summary', {}, `마감된 대회 ${over.length}개`),
        h('ul', { class: 'lines' }, over.map((c) => h('li', {}, h('span', {}, c.title), h('span', { class: 'soft' }, `${day(c.ends)} 마감`), tools(c))))),
      h('p', { class: 'soft' }, '포스터는 대회를 여는 곳의 것이에요. 알아보기 쉽게 작게 줄여서 붙였어요.'),
    ],
  };
}
