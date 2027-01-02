// 오늘의 상식: 손님의 첫 화면에 거는 한 문제. 고른 답은 그날 이 브라우저에만 남고, 틀리면 사랑방의 오답 노트에도 들어간다.
import { S } from './store.js';
import { h, failed } from './ui.js';
import { dailyThree, isRight, parse, shuffle } from './bank.js';
import { ready, record } from './marks.js';
import { diffDays } from './logic.js';

// 사랑방의 하루 세 문제와 겹치지 않게, 105일 뒤의 세 문제 가운데 하나를 건다
export const questionOn = (list, dayNumber) => dailyThree(list, dayNumber + 105)[dayNumber % 3];

let list = null;
let today = null; // { day, q } 보기는 하루에 한 번만 섞는다
async function pull() {
  list ??= fetch(new URL('../data/sangsik.txt', import.meta.url)).then(async (response) => {
    if (!response.ok) throw new Error('문제를 불러오지 못했어요');
    return parse(await response.text(), 'sangsik');
  });
  const q = questionOn(await list, diffDays('2026-12-31', S.today));
  today = { day: S.today, q: { ...q, choices: shuffle(q.choices) } };
}

function picked() {
  const kept = JSON.parse(localStorage.getItem('slip'));
  return kept?.day === S.today ? kept.given : null;
}
async function pick(box, given) {
  const { day, q } = today;
  localStorage.setItem('slip', JSON.stringify({ day, given }));
  draw(box);
  box.querySelector('.told').focus({ preventScroll: true });
  // 전에 푼 기록을 먼저 읽어야 그 위에 덮어쓰지 않는다
  try { await ready(); await record([[q.key, isRight(q, given)]]); } catch (error) { failed(error); }
}

function draw(box) {
  const { q } = today;
  const given = picked();
  box.replaceChildren(
    h('div', { class: 'heading' }, h('h2', {}, '오늘의 상식'), h('small', {}, q.unit)),
    h('p', { class: 'question' }, q.title),
    h('ol', { class: 'choices' }, q.choices.map((c, n) => {
      const look = given == null ? '' : c.right ? 'right' : c.text === given ? 'wrong' : '';
      return h('li', {}, h('button', { type: 'button', class: `choice ${look}`, disabled: given != null, onclick: () => pick(box, c.text) },
        h('span', {}, String.fromCharCode(0x2460 + n)), h('span', {}, c.text), look && h('small', {}, look === 'right' ? '정답' : '내 답')));
    })),
    ...(given == null ? [h('small', {}, '하나를 고르면 바로 답을 알려 줘요')] : [
      h('p', { class: 'told', role: 'status', tabindex: -1 }, h('strong', {}, isRight(q, given) ? '맞았어요' : '아쉬워요, 틀렸어요')),
      h('p', { class: 'why' }, q.why),
      h('div', { class: 'foot' }, h('small', {}, '내일은 다른 문제가 걸려요'), h('a', { class: 'btn main', href: '#sarang/sangsik' }, '세 문제 더 풀기')),
    ]));
}

// 문제를 못 읽으면 두루마리를 걷어서 시험 일정만 보여 준다
export function slip() {
  const box = h('section', { class: 'slip' }, h('h2', {}, '오늘의 상식'), h('small', {}, '두루마리를 펴고 있어요'));
  if (today?.day === S.today) draw(box);
  else pull().then(() => draw(box)).catch(() => box.remove());
  return box;
}
