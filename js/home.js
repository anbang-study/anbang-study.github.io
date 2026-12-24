import * as api from './api.js';
import { S, refresh, isMine, canDelete, canWrite, nameOf } from './store.js';
import { h, btn, ask, formDialog, showDialog } from './ui.js';
import { asked } from './qa.js';
import { addDays, addMonths, certState, cycles, dday, ddayText, kstDate, longDate, monthWeeks, shortDate } from './logic.js';

const latest = (dates) => dates.filter(Boolean).sort().at(-1);
// 손님은 자기 기록이 없으므로 모두의 기록을 본다
const mine = (rows, key = 'author') => (canWrite() ? rows.filter((r) => r[key] === S.me.id) : rows);
const stamps = (rows, key = 'created_at') => rows.map((r) => kstDate(r[key]));
const daysOfMonth = (dates) => monthWeeks(S.today.slice(0, 7)).flat().filter(Boolean).map((d) => dates.includes(d));

// 과목마다: 한 줄 진행 상황, 창살에 켤 칸, 내가 마지막으로 기록한 날
const SUMMARY = {
  cert() {
    const now = cycles(S.cert_periods, S.today)[0];
    const lit = S.members.map((p) => now && S.certs.some((c) => c.author === p.id && c.cycle_start === now.start && c.done));
    return { text: `이번 회차 ${lit.filter(Boolean).length}/${lit.length}명`, lit, cols: 1, last: stamps(mine(S.certs), 'updated_at') };
  },
  paper() {
    const reads = mine(S.paper_reads, 'person');
    const lit = S.papers.flatMap((p) => ['r1', 'r2', 'r3'].map((round) => reads.some((r) => r.paper_id === p.id && r[round])));
    return { text: `${canWrite() ? '내' : '읽은'} 회독 ${lit.filter(Boolean).length}/${lit.length}`, lit, cols: 3, last: [...stamps(reads, 'updated_at'), ...stamps(mine(S.talks))] };
  },
  news() {
    const month = S.news.filter((n) => n.news_on.startsWith(S.today.slice(0, 7)));
    return { text: `이번 달 ${month.length}개`, lit: daysOfMonth(month.map((n) => n.news_on)), cols: 4, last: stamps(mine(S.news)) };
  },
  exam() {
    const checks = mine(S.unit_checks, 'person');
    const lit = S.units.map((u) => checks.some((c) => c.unit_id === u.id));
    return { text: `${canWrite() ? '내 진도' : '채운 단원'} ${lit.filter(Boolean).length}/${lit.length}`, lit, cols: 4, last: [...stamps(checks, 'checked_at'), ...stamps(mine(S.materials))] };
  },
  log(subject) {
    const rows = S.logs.filter((l) => l.subject_id === subject.id);
    return { text: `기록 ${rows.length}개`, lit: daysOfMonth(rows.map((l) => l.made_on)), cols: 4, last: stamps(rows) };
  },
  daily() {
    const days = S.daily.map((d) => d.day);
    const lit = daysOfMonth(days);
    return { text: `이번 달 ${lit.filter(Boolean).length}일`, lit, cols: 4, last: days };
  },
};
const summary = (subject) => SUMMARY[subject.kind](subject);
// 업데이트 직후 브라우저에 예전 코드가 남아 있으면 새로 생긴 과목 종류를 모를 수 있다. 그 칸만 빼고 연다
const rooms = () => S.subjects.filter((s) => SUMMARY[s.kind]);

export function lattice({ lit, cols }) {
  const rest = lit.length % cols;
  return h('span', { class: 'window', 'data-cols': cols, 'aria-hidden': 'true' },
    lit.map((on, n) => h('i', { class: on ? 'lit' : null, 'data-span': rest && n === lit.length - 1 ? cols - rest + 1 : null })));
}
export const subjectWindow = (subject) => lattice(summary(subject));

function panel(subject) {
  const { text, lit, cols, last } = summary(subject);
  const date = latest(last);
  return h('a', { class: 'panel', href: `#s/${subject.id}` }, lattice({ lit, cols }),
    h('span', { class: 'words' },
      h('strong', {}, subject.name), h('span', { class: 'status' }, text),
      h('span', { class: 'last' }, date ? `마지막 기록 ${shortDate(date)}` : '아직 기록 없음')));
}

const find = (kind) => S.subjects.find((s) => s.kind === kind);

function todos() {
  if (!canWrite()) return [];
  const out = [];
  const day = find('daily');
  if (day && !S.daily.some((d) => d.day === S.today)) out.push([`#s/${day.id}`, `${day.name}: 오늘 질문에 답하기`]);
  const now = cycles(S.cert_periods, S.today)[0];
  if (now) {
    const state = certState(S.certs.find((c) => c.author === S.me.id && c.cycle_start === now.start), now, S.me, S.today);
    const { id, name } = find('cert');
    if (state === 'before') out.push([`#s/${id}`, `${name} 인증 올리기 (${shortDate(now.end)}까지)`]);
    if (state === 'posted') out.push([`#s/${id}`, `${name} 인증 완료 누르기`]);
  }
  const unit = S.units.find((u) => !S.unit_checks.some((c) => c.unit_id === u.id && c.person === S.me.id));
  if (unit) out.push([`#s/${find('exam').id}`, `다음 단원: ${unit.title}`]);
  const fresh = S.inquiries.filter((i) => i.status === 'new').length;
  if (S.me.is_owner && fresh) out.push(['#inquiry', `새 문의 ${fresh}개 확인하기`]);
  return out;
}

export const todoItems = () => todos().map(([href, text]) => h('li', {}, h('a', { href }, text)));

function todayBar() {
  const next = dday(S.exam_dates, S.today);
  const list = todoItems();
  const [title, empty] = canWrite() ? ['오늘 할 것', '다 했어요'] : ['구경 중이에요', '창을 누르면 함께 공부한 기록이 보여요'];
  return h('section', { class: 'today', 'aria-label': title },
    h('div', {}, h('h2', {}, title),
      h('ul', { class: 'todo' }, list.length ? list : h('li', {}, empty))),
    next && h('a', { class: 'dday', href: `#s/${find('exam').id}` }, h('b', {}, ddayText(next.left)), h('span', {}, next.label)));
}

// 달력 ------------------------------------------------------------------------------

let month = null;

function events(m) {
  const until = addDays(`${addMonths(m, 1)}-01`, -1);
  return [
    ...S.exam_dates.map((d) => ({ day: d.day, text: d.label, to: find('exam').id })),
    ...S.materials.map((d) => ({ day: d.used_on, text: `스터디: ${d.title}`, to: `${find('exam').id}/files` })),
    ...S.talks.map((d) => ({ day: d.talk_on, text: `발표: ${d.title}`, to: `${find('paper').id}/files` })),
    ...cycles(S.cert_periods, until).map((c) => ({ day: c.end, text: `${find('cert').name} 인증 마감`, to: find('cert').id })),
    ...S.plans.map((p) => ({ day: p.day, text: p.title, plan: p })),
  ].filter((e) => e.day.startsWith(m)).sort((a, b) => a.day.localeCompare(b.day));
}

// 멤버가 직접 넣는 일정
function writePlan(day, existing) {
  formDialog({
    title: existing ? '일정 고치기' : '일정 추가',
    fields: [
      { name: 'day', label: '날짜', type: 'date', required: true, value: day },
      { name: 'title', label: '일정', required: true, maxlength: 60, value: existing?.title, hint: '세 사람에게 보이고, 로그인하지 않은 사람에게는 보이지 않아요' },
    ],
    onSubmit: async (row) => {
      if (existing) await api.update('plans', { id: existing.id }, row); else await api.insert('plans', row);
      month = row.day.slice(0, 7);
      await refresh('plans');
    },
  });
}
function showPlan(plan) {
  const erase = async () => {
    dialog.close();
    if (!(await ask('이 일정을 지울까요?', '지우기'))) return;
    await api.remove('plans', { id: plan.id });
    await refresh('plans');
  };
  const dialog = showDialog(plan.title, h('div', { class: 'detail' },
    h('p', {}, `${longDate(plan.day)}, ${nameOf(plan.author)}`),
    h('div', { class: 'actions' },
      isMine(plan) && btn('고치기', () => { dialog.close(); writePlan(plan.day, plan); }, 'small'),
      canDelete(plan) && btn('지우기', erase, 'small'))));
}

function calendar() {
  const m = month ?? S.today.slice(0, 7);
  const list = events(m);
  const chip = (e) => (e.plan
    ? h('button', { type: 'button', class: 'event', title: `${e.text}, ${nameOf(e.plan.author)}`, onclick: () => showPlan(e.plan) }, e.text)
    : h('a', { class: 'event', href: `#s/${e.to}`, title: e.text }, e.text));
  const number = (day) => (canWrite()
    ? h('button', { type: 'button', class: 'day', 'aria-label': `${longDate(day)}에 일정 추가`, onclick: () => writePlan(day) }, Number(day.slice(8)))
    : h('span', { class: 'day' }, Number(day.slice(8))));
  const move = (n, label) => btn(label, () => { month = n ? addMonths(m, n) : null; document.dispatchEvent(new Event('render')); }, 'small', { 'data-key': `cal${n}` });
  return h('section', { class: 'calendar', 'aria-label': '달력' },
    h('div', { class: 'row' }, h('h2', {}, `${m.slice(0, 4)}년 ${Number(m.slice(5))}월`),
      h('div', { class: 'actions' }, move(-1, '이전 달'), move(0, '이번 달'), move(1, '다음 달'),
        canWrite() && btn('일정 추가', () => writePlan(S.today.startsWith(m) ? S.today : `${m}-01`), 'small'))),
    h('table', {},
      h('thead', {}, h('tr', {}, [...'월화수목금토일'].map((d) => h('th', { scope: 'col' }, d)))),
      h('tbody', {}, monthWeeks(m).map((week) => h('tr', {}, week.map((day) => day
        ? h('td', { class: day === S.today ? 'now' : null }, number(day), list.filter((e) => e.day === day).map(chip))
        : h('td')))))),
    h('ul', { class: 'agenda' }, list.length
      ? list.map((e) => h('li', {}, h('span', {}, longDate(e.day)), chip(e)))
      : h('li', {}, '이번 달에는 일정이 없어요')));
}

export const home = (top) => h('main', { class: 'home' },
  h('div', { class: 'sky' }, top, todayBar(),
    h('div', { class: 'house' }, h('div', { class: 'roof' }),
      h('nav', { class: 'wall panels', 'aria-label': '과목', 'data-count': rooms().length }, rooms().map(panel)),
      h('div', { class: 'porch' }))),
  h('div', { class: 'yard' }, calendar(), asked()));
