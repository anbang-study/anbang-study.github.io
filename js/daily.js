// 하루에 질문 하나. 한 줄 답하면 그날의 창에 불이 켜진다.
// 페이지 이름과 질문은 공개된 코드에 두지 않고 데이터베이스의 과목 설정에서 읽는다.
import * as api from './api.js';
import { S, refresh } from './store.js';
import { h, btn, ask, failed, formDialog, toast } from './ui.js';
import { todoItems } from './home.js';
import { longDate, lookBack, monthWeeks, questionFor } from './logic.js';

const TABS = [['', '오늘'], ['records', '기록']];

function nights(month) {
  const lit = S.daily.map((d) => d.day).filter((d) => d.startsWith(month));
  const look = (day) => [lit.includes(day) && 'lit', day === S.today && 'now', day > S.today && 'later'].filter(Boolean).join(' ');
  return h('div', { class: 'nights', role: 'img', 'aria-label': `${Number(month.slice(5))}월에 불을 켠 날 ${lit.length}일` },
    monthWeeks(month).flat().map((day) => (day ? h('span', { class: look(day), 'data-day': day }, Number(day.slice(8))) : h('i'))));
}

function edit(entry) {
  formDialog({
    title: '답 고치기',
    fields: [{ name: 'answer', label: entry.question, required: true, maxlength: 200, value: entry.answer }],
    onSubmit: async (row) => { await api.update('daily', { id: entry.id }, row); await refresh('daily'); toast('저장했어요'); },
  });
}
async function erase(entry) {
  if (!(await ask('이 답을 지울까요? 그날의 불도 꺼져요', '지우기'))) return;
  await api.remove('daily', { id: entry.id });
  await refresh('daily');
}

function asking(question) {
  const day = S.today; // 자정을 넘겨도 질문을 본 날로 저장한다
  const input = h('input', { name: 'answer', required: true, maxlength: 200, autocomplete: 'off', placeholder: '한 줄이면 돼요', 'aria-label': '오늘의 답' });
  const send = h('button', { type: 'submit', class: 'btn main' }, '불 켜기');
  const form = h('form', { class: 'line', onsubmit: async (event) => {
    event.preventDefault();
    const answer = input.value.trim();
    if (!answer || send.disabled) return;
    send.disabled = true;
    try {
      await api.insert('daily', { day, question, answer });
      await refresh('daily');
    } catch (error) { failed(error); } finally { send.disabled = false; }
  } }, input, send);
  return h('section', { class: 'card' }, h('p', { class: 'soft' }, longDate(day)), h('h2', { class: 'question' }, question), form);
}

const answered = (entry) => h('section', { class: 'card' },
  h('p', { class: 'soft' }, `${longDate(entry.day)}, 불을 켰어요`), h('h2', { class: 'question' }, entry.question),
  h('p', { class: 'text' }, entry.answer), h('p', { class: 'soft' }, '내일은 다른 질문이 열려요'),
  btn('고치기', () => edit(entry), 'small'));

function after() {
  const back = lookBack(S.daily, S.today);
  const todo = todoItems();
  return h('div', { class: 'duo' },
    h('section', {}, h('h2', {}, back ? back.when : '예전에 쓴 답'), back
      ? h('div', { class: 'entry' }, h('p', { class: 'soft' }, back.entry.question), h('p', { class: 'text' }, back.entry.answer))
      : h('p', { class: 'soft' }, '내일부터 예전에 쓴 답이 하나씩 나와요')),
    h('section', {}, h('h2', {}, '이어서 오늘 할 것'), h('ul', { class: 'todo' }, todo.length ? todo : h('li', {}, '다 했어요'))));
}

function today(subject) {
  const entry = S.daily.find((d) => d.day === S.today);
  const month = S.today.slice(0, 7);
  const count = S.daily.filter((d) => d.day.startsWith(month)).length;
  return [
    h('div', { class: 'duo' }, entry ? answered(entry) : asking(questionFor(subject.config.questions, S.today)),
      h('section', {}, h('h2', {}, count ? `이번 달 ${count}일 켰어요` : '이번 달 첫 불을 켜 보세요'), nights(month))),
    entry && after(),
  ];
}

function records() {
  if (!S.daily.length) return h('p', { class: 'empty' }, '아직 기록이 없어요. 오늘 질문부터 답해 보세요');
  const list = [...S.daily].reverse();
  const row = (d) => h('article', { class: 'entry' },
    h('p', { class: 'soft' }, longDate(d.day)), h('h3', {}, d.question), h('p', { class: 'text' }, d.answer),
    h('div', { class: 'actions' }, btn('고치기', () => edit(d), 'small'), btn('지우기', () => erase(d), 'small')));
  return [...new Set(list.map((d) => d.day.slice(0, 7)))].map((month) => {
    const rows = list.filter((d) => d.day.startsWith(month));
    return h('section', {}, h('h2', {}, `${month.slice(0, 4)}년 ${Number(month.slice(5))}월`, h('small', {}, ` ${rows.length}일`)),
      h('div', { class: 'month' }, nights(month), h('div', { class: 'cards' }, rows.map(row))));
  });
}

export const daily = (subject, tab) => ({ tabs: TABS, body: tab === 'records' ? records() : today(subject) });
