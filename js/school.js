// 숭실대 학사 안내와 평점 계산기. 보이는 내용은 data/school.js에 있다.
import { S } from './store.js';
import { h, ask, btn, linkTo } from './ui.js';
import { POINTS, ddayText, diffDays, gpa, longDate, needed } from './logic.js';
import { CHECKED, CREDITS, DATES, GUIDES, LINKS, NEWS, PLACES } from '../data/school.js';

const FIRST = 8; // 먼저 보여 주는 일정 수
const RANGE = ['97~100', '94~96', '90~93', '87~89', '84~86', '80~83', '77~79', '74~76', '70~73', '67~69', '64~66', '60~63', '0~59'];
const draw = () => document.dispatchEvent(new Event('render'));
let [allDates, word] = [false, ''];

// 평점 계산기. 적은 것은 이 브라우저에만 남는다
const blank = () => ({ rows: Array.from({ length: 5 }, () => ({ name: '', credit: '', grade: '' })), credit: '', score: '', goal: '', ahead: '' });
let sheet = JSON.parse(localStorage.getItem('gpa')) ?? blank();
function calculator() {
  const say = h('output', { class: 'said' });
  function show() {
    const now = gpa(sheet.rows.map((r) => ({ credit: Number(r.credit), grade: r.grade })));
    const [credit, score, goal, ahead] = ['credit', 'score', 'goal', 'ahead'].map((k) => Number(sheet[k]) || 0);
    const [counted, points] = [credit + now.counted, credit * score + now.points];
    const lines = [];
    if (now.earned || now.counted) lines.push([`이번 학기 ${now.counted ? (now.points / now.counted).toFixed(2) : 'P'}`, `${now.earned}학점`]);
    if (credit && score) lines.push([`모두 합치면 ${(points / counted).toFixed(2)}`, `${credit + now.earned}학점`]);
    if (credit) lines.push([credit + now.earned >= CREDITS ? '졸업 학점은 채웠어요' : `졸업까지 ${CREDITS - credit - now.earned}학점 남았어요`, `${CREDITS}학점 기준`]);
    if (goal && ahead && counted) {
      const must = needed(points, counted, goal, ahead);
      lines.push([must > 4.5 ? `${ahead}학점 모두 A+를 받아도 ${goal.toFixed(2)}이 안 돼요` : must <= 0 ? '이미 넉넉해요' : `앞으로 ${ahead}학점을 평균 ${must.toFixed(2)}로 받으면 돼요`, `목표 ${goal.toFixed(2)}`]);
    }
    say.replaceChildren(...(lines.length ? lines : [['학점과 등급을 고르면 여기에 나와요', '']]).map(([big, small]) => h('p', {}, h('strong', {}, big), ' ', h('small', {}, small))));
  }
  const keep = (target, key) => (e) => { target[key] = e.target.value; localStorage.setItem('gpa', JSON.stringify(sheet)); show(); };
  const subject = (row, i) => h('div', { class: 'subject' },
    h('input', { name: 'name', 'aria-label': `${i + 1}번째 과목 이름`, placeholder: '과목', maxlength: 40, value: row.name, oninput: keep(row, 'name') }),
    h('input', { name: 'credit', type: 'number', min: 0, max: 20, step: 0.5, 'aria-label': `${i + 1}번째 과목 학점`, placeholder: '학점', value: row.credit, oninput: keep(row, 'credit') }),
    h('select', { name: 'grade', 'aria-label': `${i + 1}번째 과목 등급`, value: row.grade, oninput: keep(row, 'grade') }, h('option', { value: '' }, '등급'), [...Object.keys(POINTS), 'P'].map((g) => h('option', { value: g }, g))));
  const field = (id, key, label, props) => h('div', { class: 'field' }, h('label', { for: id }, label), h('input', { id, type: 'number', min: 0, value: sheet[key], oninput: keep(sheet, key), ...props }));
  show();
  return h('section', { class: 'card gpa' }, h('h2', {}, '평점 계산기'),
    h('div', { class: 'duo' },
      h('div', { class: 'form' }, h('h3', {}, '이번 학기'), sheet.rows.map(subject),
        h('div', { class: 'row' }, btn('과목 추가', () => { sheet.rows.push({ name: '', credit: '', grade: '' }); localStorage.setItem('gpa', JSON.stringify(sheet)); draw(); }, 'small'),
          btn('비우기', async () => { if (!(await ask('계산기에 적은 것을 모두 지울까요?', '비우기'))) return; sheet = blank(); localStorage.removeItem('gpa'); draw(); }, 'small'))),
      h('div', { class: 'form' }, h('h3', {}, '지금까지와 목표'),
        h('div', { class: 'pair' }, field('before-credit', 'credit', '지금까지 딴 학점', { max: 200, step: 0.5 }), field('before-score', 'score', '지금까지 평점평균', { max: 4.5, step: 0.01 })),
        h('div', { class: 'pair' }, field('goal', 'goal', '목표 평점', { max: 4.5, step: 0.01 }), field('ahead', 'ahead', '앞으로 들을 학점', { max: 200, step: 0.5 })), say)),
    h('p', { class: 'soft' }, '과목 이름은 비워 두어도 돼요. 적은 것은 이 브라우저에만 남고 아무도 볼 수 없어요. 학교가 셈하는 방법에 따라 0.01쯤 다를 수 있어요.'),
    h('details', {}, h('summary', {}, '등급별 평점과 점수'), h('table', { class: 'grid' },
      h('thead', {}, h('tr', {}, ['등급', '평점', '점수'].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, Object.entries(POINTS).map(([grade, point], i) => h('tr', {}, [grade, point.toFixed(1), RANGE[i]].map((cell) => h('td', {}, cell))))))));
}

function guides() {
  const plain = (text) => text.replace(/\s/g, '').toLowerCase();
  const cards = GUIDES.map(([group, list]) => {
    const items = list.map(([name, lines, link]) => ({ text: plain([group, name, ...lines].join(' ')), el: h('details', {}, h('summary', {}, name), h('ul', { class: 'dots' }, lines.map((line) => h('li', {}, line))), linkTo(link, '학교 안내 보기')) }));
    return { items, el: h('section', { class: 'card' }, h('h3', {}, group), items.map((i) => i.el)) };
  });
  const none = h('p', { class: 'empty', role: 'status' }, '맞는 안내가 없어요');
  function sift() {
    for (const card of cards) {
      for (const { el, text } of card.items) { el.hidden = !text.includes(plain(word)); el.open = Boolean(word) && !el.hidden; }
      card.el.hidden = card.items.every((i) => i.el.hidden);
    }
    none.hidden = cards.some((c) => !c.el.hidden);
  }
  sift();
  return h('section', { class: 'guides' }, h('h2', {}, '무엇이 궁금한가요'),
    h('div', { class: 'finder' }, h('input', { type: 'search', 'aria-label': '안내 찾기', placeholder: '낱말로 찾기 (휴학, 장학금, 결석…)', value: word, 'data-key': 'school-word', oninput: (e) => { word = e.target.value.trim(); sift(); } })),
    none, h('div', { class: 'shelves' }, cards.map((c) => c.el)));
}

// 이미 시작한 것은 끝나는 날, 아직인 것은 시작하는 날을 크게 보여 주고 그 차례로 늘어놓는다
const running = ([from, to]) => Boolean(to) && from <= S.today;
const shown = (d) => (running(d) ? d[1] : d[0]);
const coming = () => DATES.filter(([from, to]) => (to ?? from) >= S.today).sort((a, b) => shown(a).localeCompare(shown(b)));
function days(list) {
  return h('ul', { class: 'almanac' }, list.map((d) => {
    const [from, to, what] = d, now = running(d), day = shown(d), left = diffDays(S.today, day);
    return h('li', {}, h('span', { class: `leaf${now ? ' now' : ''}`, 'aria-hidden': 'true' }, h('small', {}, `${Number(day.slice(5, 7))}월`), h('b', {}, Number(day.slice(8)))),
      h('span', { class: 'words' }, h('strong', {}, what), h('small', {}, to ? `${longDate(from)} ~ ${longDate(to)}` : longDate(from))),
      now ? h('span', { class: 'badge posted' }, left ? `${ddayText(left)} 마감` : '오늘 마감') : h('span', { class: 'left' }, ddayText(left)));
  }));
}
// 사랑방 마당에 보이는 학사일정
export const dayList = (count) => h('section', {}, h('h2', {}, h('a', { href: '#sarang/school' }, '다가오는 학사일정')), days(coming().slice(0, count)));

export function school() {
  const left = coming();
  return {
    title: '숭실대 학사 안내', tagline: '날짜, 규칙, 물어볼 곳을 모으고 평점도 셈해 줘요',
    body: [
      h('p', { class: 'next' }, `${CHECKED}에 학교 홈페이지에서 확인했어요. 바뀔 수 있으니 신청하기 전에 `, linkTo('https://scatch.ssu.ac.kr/공지사항/', '학교 공지'), '를 한 번 더 보세요.'),
      h('nav', { class: 'chips', 'aria-label': '학교 누리집 바로 가기' }, LINKS.map(([name, link]) => linkTo(link, name))),
      h('div', { class: 'term' },
        h('section', { class: 'school' }, h('h2', {}, '다가오는 학사일정'), left.length ? days(allDates ? left : left.slice(0, FIRST)) : h('p', { class: 'soft' }, '적어 둔 일정이 모두 지났어요'),
          !allDates && left.length > FIRST && btn(`나머지 ${left.length - FIRST}개 보기`, () => { allDates = true; draw(); })),
        h('section', {}, h('h2', {}, '새로 바뀐 것'), NEWS.map(([title, about, link, big]) => h('section', { class: 'card news' }, h('p', { class: 'huge' }, big), h('h3', {}, title), h('p', {}, about), linkTo(link, '학교 공지 보기'))))),
      calculator(), guides(),
      h('section', {}, h('h2', {}, '어디에 물어보나요'), h('ul', { class: 'places' }, PLACES.map(([what, where, phone]) => h('li', {}, h('strong', {}, what), h('small', {}, where), h('a', { href: `tel:${phone.replaceAll('-', '')}` }, phone))))),
    ],
  };
}
