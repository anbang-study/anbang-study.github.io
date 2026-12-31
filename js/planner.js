// 나만 보는 플래너. 데이터베이스가 쓴 사람에게만 보여 주므로 방 주인도 남의 플래너를 볼 수 없다.
import * as api from './api.js';
import { S, refresh, canWrite } from './store.js';
import { h, btn, ask, failed, formDialog } from './ui.js';
import { chores, eventsOn, taskPage } from './home.js';
import { addDays, longDate, monday, shortDate } from './logic.js';

const TABS = [['', '오늘'], ['week', '이번 주']];
let week = null; // 보고 있는 주의 월요일. 없으면 이번 주
const draw = () => document.dispatchEvent(new Event('render'));
const byTime = (a, b) => (a.starts ?? '99').localeCompare(b.starts ?? '99') || a.created_at.localeCompare(b.created_at);
// 아침 계획(task)은 옮겨 적지 않고 같은 것을 보여 준다. 그래서 어느 쪽에서 체크해도 같다
const on = (day) => [...S.planner.filter((p) => !p.goal && p.day === day), ...S.tasks.filter((t) => t.day === day).map((t) => ({ ...t, task: true }))].sort(byTime);
const all = (day) => [...on(day), ...(day === S.today ? chores() : [])];
const goals = (start) => S.planner.filter((p) => p.goal && p.day === start).sort(byTime);
const left = (items) => items.filter((p) => !p.done);
// 적어 둔 일을 다 했으면 0. 나머지는 첫 화면의 오늘 할 것에 이미 있다
export const leftCount = () => (canWrite() && left(on(S.today)).length ? left(all(S.today)).length : 0);
export const planned = () => on(S.today).length > 0;
const at = (item) => item.starts && h('b', { class: 'at' }, `${item.starts.slice(0, 5)} `);

// 달력 옆에 걸어 두는 족자. 오늘 남은 일을 여덟 개까지 보여 준다
export function note() {
  const rest = left(all(S.today));
  const state = rest.length ? `오늘 ${rest.length}개 남음` : planned() ? '오늘 할 일을 다 했어요' : '오늘 할 일을 적어 보세요';
  return h('a', { class: 'note', href: '#planner' }, h('strong', {}, '플래너'), h('span', {}, state),
    h('ul', {}, rest.slice(0, 8).map((item) => h('li', {}, at(item), item.title))));
}

async function change(item, patch) {
  const table = item.task ? 'tasks' : 'planner';
  await api.update(table, { id: item.id }, patch);
  await refresh(table);
}
async function check(item, event) {
  const box = event.target;
  box.disabled = true;
  try { await change(item, { done: box.checked }); } catch (error) { box.checked = !box.checked; box.disabled = false; failed(error); }
}
function edit(item) {
  const erase = async () => {
    document.querySelector('dialog').close();
    if (!(await ask('이 계획을 지울까요?', '지우기'))) return;
    await api.remove('planner', { id: item.id });
    await refresh('planner');
  };
  formDialog({
    title: item.goal ? '목표 고치기' : '계획 고치기',
    fields: [
      { name: 'title', label: '할 일', required: true, maxlength: 200, value: item.title },
      !item.goal && { name: 'day', label: '날짜', type: 'date', required: true, value: item.day },
      !item.goal && { name: 'starts', label: '시작 시각', type: 'time', value: item.starts?.slice(0, 5) },
    ].filter(Boolean),
    onSubmit: ({ title, day, starts }) => change(item, item.goal ? { title } : { title, day, starts: starts || null }),
  });
  document.querySelector('dialog form .actions').prepend(btn('지우기', erase));
}

const auto = ({ to, title, done }) => h('li', {}, h('a', { class: `check auto ${done ? 'done' : ''}`, href: to }, h('i', { 'aria-hidden': 'true' }), h('span', {}, title), h('small', {}, done ? '끝냄' : '하러 가기')));
const rows = (items) => items.length > 0 && h('ul', { class: 'lines tasks plans' }, items.map((item) => (item.to ? auto(item) : h('li', {},
  h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: item.done, 'data-key': `${item.task ? 'task' : 'plan'}-${item.id}`, onchange: (e) => check(item, e) }),
    h('span', {}, at(item), item.title)),
  item.task ? h('a', { class: 'btn small quiet', href: `#s/${taskPage(item.day)}` }, '아침 계획')
    : btn('고치기', () => edit(item), 'small quiet', { 'aria-label': `${item.title} 고치기` })))));

function adder(day, goal, label) {
  const key = `add-${goal ? 'goal' : day}`;
  const input = h('input', { name: 'title', required: true, maxlength: 200, autocomplete: 'off', placeholder: label, 'aria-label': label, 'data-key': key });
  const time = !goal && h('input', { type: 'time', name: 'starts', 'aria-label': '시작 시각(선택)', class: 'when' });
  const send = h('button', { type: 'submit', class: 'btn' }, '넣기');
  return h('form', { class: 'line plan', onsubmit: async (event) => {
    event.preventDefault();
    const title = input.value.trim();
    if (!title || send.disabled) return;
    send.disabled = true;
    try { await api.insert('planner', { day, title, goal, starts: (time && time.value) || null }); await refresh('planner'); } catch (error) { send.disabled = false; failed(error); }
  } }, input, time, send);
}
const weekGoals = (start) => h('section', { class: 'card' }, h('h2', {}, '이번 주 목표'), rows(goals(start)), adder(start, true, '이번 주에 꼭 끝낼 것'));
const calendarOn = (day) => {
  const events = eventsOn(day);
  return events.length > 0 && h('p', { class: 'soft' }, `달력: ${events.map((e) => e.text).join(', ')}`);
};

function todayView() {
  const items = all(S.today);
  const late = S.planner.filter((p) => !p.goal && !p.done && p.day < S.today && p.day >= addDays(S.today, -14)).sort((a, b) => b.day.localeCompare(a.day));
  const done = items.filter((p) => p.done).length;
  return h('div', { class: 'duo' },
    h('section', { class: 'card' }, h('p', { class: 'soft' }, items.length ? `${items.length}개 중 ${done}개 했어요` : '오늘 할 일을 적어 보세요'), h('h2', { class: 'question' }, longDate(S.today)),
      calendarOn(S.today), items.length > 0 && h('progress', { max: items.length, value: done, 'aria-label': '오늘 한 일' }), rows(items),
      items.some((item) => item.to) && h('p', { class: 'soft' }, '안방의 오늘 할 것은 저절로 들어와요. 가서 끝내면 여기에도 표시돼요.'), adder(S.today, false, '할 일')),
    h('section', {}, weekGoals(monday(S.today)),
      late.length > 0 && h('section', { class: 'card' }, h('h2', {}, '못 끝낸 일'), h('ul', { class: 'lines tasks plans' }, late.map((item) => h('li', {}, h('span', {}, item.title, h('small', {}, ` ${shortDate(item.day)}`)),
        btn('오늘로', () => change(item, { day: S.today }), 'small', { 'aria-label': `${item.title} 오늘로 옮기기` })))))));
}

function weekView() {
  const start = week ?? monday(S.today);
  const move = (n, label) => btn(label, () => { week = n ? addDays(start, n) : null; draw(); }, 'small', { 'data-key': `week${n}` });
  const days = Array.from({ length: 7 }, (_, n) => addDays(start, n));
  return [
    h('div', { class: 'row' }, h('h2', {}, `${longDate(days[0])} ~ ${longDate(days[6])}`), h('div', { class: 'actions' }, move(-7, '지난주'), move(0, '이번 주'), move(7, '다음 주'))),
    weekGoals(start),
    h('div', { class: 'cards week' }, days.map((day) => h('section', { class: `card ${day === S.today ? 'now' : ''}` }, h('h3', {}, longDate(day), day === S.today && h('small', {}, ' 오늘')), calendarOn(day), rows(all(day)), adder(day, false, '할 일')))),
  ];
}

export function planner(tab) {
  const picked = tab === 'week' ? 'week' : '';
  return { title: '플래너', tagline: '여기 적은 것은 나만 볼 수 있어요', tabs: TABS, base: '#planner', tab: picked, body: picked ? weekView() : todayView() };
}
