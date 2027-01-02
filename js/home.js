import * as api from './api.js';
import { S, refresh, isMine, canDelete, canWrite, nameOf } from './store.js';
import { h, btn, ask, formDialog, showDialog } from './ui.js';
import { asked } from './qa.js';
import { leftCount, note, planned } from './planner.js';
import { haunt } from './dokkaebi.js';
import { slip } from './slip.js';
import { comingDates, dateList } from './exam.js';
import { addDays, addMonths, certState, cycles, dday, ddayText, kstDate, longDate, monthWeeks, shortDate } from './logic.js';

const latest = (dates) => dates.filter(Boolean).sort().at(-1);
const mine = (rows, key = 'author') => rows.filter((r) => r[key] === S.me.id);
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
    return { text: `내 회독 ${lit.filter(Boolean).length}/${lit.length}`, lit, cols: 3, last: [...stamps(reads, 'updated_at'), ...stamps(mine(S.talks))] };
  },
  news() {
    const month = S.news.filter((n) => n.news_on.startsWith(S.today.slice(0, 7)));
    return { text: `이번 달 ${month.length}개`, lit: daysOfMonth(month.map((n) => n.news_on)), cols: 4, last: stamps(mine(S.news)) };
  },
  exam() {
    const checks = mine(S.unit_checks, 'person');
    const lit = S.units.map((u) => checks.some((c) => c.unit_id === u.id));
    return { text: `내 진도 ${lit.filter(Boolean).length}/${lit.length}`, lit, cols: 4, last: [...stamps(checks, 'checked_at'), ...stamps(mine(S.materials))] };
  },
  log(subject) {
    const rows = S.logs.filter((l) => l.subject_id === subject.id);
    return { text: `기록 ${rows.length}개`, lit: daysOfMonth(rows.map((l) => l.made_on)), cols: 4, last: stamps(rows) };
  },
  // 다른 사람에게 보이는 골방의 칸. 데이터베이스가 공개한 기록만 골라 준다
  shelf({ items }) {
    return { text: items.length ? `${items.length}개 걸려 있어요` : '아직 비어 있어요', lit: daysOfMonth(items.map((i) => i.made_on)), cols: 4, last: stamps(items) };
  },
  daily() {
    const [opened, lit] = [S.tasks, S.daily].map((rows) => daysOfMonth(rows.map((r) => r.day)));
    const count = (days) => days.filter(Boolean).length;
    return { text: `아침\u00a0${count(opened)}일, 저녁\u00a0${count(lit)}일`, lit: lit.map((on, n) => on || (opened[n] && 'open')), cols: 4, last: [...S.tasks, ...S.daily].map((r) => r.day) };
  },
};
const summary = (subject) => SUMMARY[subject.kind](subject);
// 업데이트 직후 브라우저에 예전 코드가 남아 있으면 새로 생긴 과목 종류를 모를 수 있다. 그 칸만 빼고 연다
const subjectsIn = (secret) => S.subjects.filter((s) => SUMMARY[s.kind] && Boolean(s.secret) === secret);

// shade: 창호지에 비치는 그림자 (안방은 rooms.svg, 사랑방은 shade.svg)
export function lattice({ lit, cols, shade }) {
  const rest = lit.length % cols;
  return h('span', { class: 'window', 'data-cols': cols, 'data-shade': shade, 'aria-hidden': 'true' },
    lit.map((on, n) => h('i', { class: on === true ? 'lit' : on || null, 'data-span': rest && n === lit.length - 1 ? cols - rest + 1 : null })));
}
const shut = () => h('span', { class: 'window shut', 'aria-hidden': 'true' });
export const subjectWindow = (subject) => lattice(summary(subject));

function panel(subject) {
  const { text, lit, cols, last } = summary(subject);
  const date = latest(last);
  return h('a', { class: 'panel', href: `#s/${subject.id}` }, lattice({ lit, cols }),
    h('span', { class: 'words' },
      h('strong', {}, subject.name), h('span', { class: 'status' }, text),
      h('span', { class: 'last' }, date ? `마지막 기록 ${shortDate(date)}` : '아직 기록 없음')));
}

// 손님에게는 어떤 스터디가 있는지만 보여 준다. 눌러도 들어가지 않는다
const closed = (subject) => h('div', { class: 'panel' }, shut(),
  h('span', { class: 'words' }, h('strong', {}, subject.name), h('span', { class: 'status' }, subject.tagline)));

const find = (kind) => S.subjects.find((s) => s.kind === kind);

// 오늘 할 것. 플래너에도 저절로 들어가고, 오늘 끝낸 것(done)은 플래너에만 줄이 그어진 채 남는다
export function chores() {
  if (!canWrite()) return [];
  const out = [];
  const add = (page, title, done = false) => out.push({ to: `#${page}`, title, done });
  const room = find('daily'); // 나만 쓰는 하루 페이지: 아침에는 계획, 저녁에는 그날의 글
  if (room) {
    const wrote = S.daily.some((d) => d.day === S.today);
    if (!S.evening && !S.tasks.some((t) => t.day === S.today)) add(`s/${room.id}`, `${room.name}: 오늘 계획 짜기`);
    if (S.evening || wrote) add(`s/${room.id}`, `${room.name}: 오늘 하루 적기`, wrote);
  }
  const now = cycles(S.cert_periods, S.today)[0];
  if (now) {
    const cert = S.certs.find((c) => c.author === S.me.id && c.cycle_start === now.start);
    const state = certState(cert, now, S.me, S.today);
    const { id, name } = find('cert');
    if (state === 'before') add(`s/${id}`, `${name} 인증 올리기 (${shortDate(now.end)}까지)`);
    if (state === 'posted') add(`s/${id}`, `${name} 인증 완료 누르기`);
    if (state === 'done' && kstDate(cert.updated_at) === S.today) add(`s/${id}`, `${name} 인증`, true);
  }
  // 단원은 하루에 하나. 오늘 끝낸 단원이 있으면 다음 단원은 내일 나온다
  const checks = mine(S.unit_checks, 'person');
  const done = S.units.filter((u) => checks.some((c) => c.unit_id === u.id && kstDate(c.checked_at) === S.today)).at(-1);
  const next = S.units.find((u) => !checks.some((c) => c.unit_id === u.id));
  if (done) add(`s/${find('exam').id}`, `단원: ${done.title}`, true);
  else if (next) add(`s/${find('exam').id}`, `다음 단원: ${next.title}`);
  const fresh = S.inquiries.filter((i) => i.status === 'new').length;
  if (S.me.is_owner && fresh) add('haengrang', `새 문의 ${fresh}개 확인하기`);
  return out;
}
function todos() {
  const left = leftCount();
  return [...chores().filter((c) => !c.done), ...(left ? [{ to: '#planner', title: `플래너: 남은 할 일 ${left}개` }] : [])];
}

const links = (rows) => rows.map(({ to, title }) => h('li', {}, h('a', { href: to }, title)));
export const todoItems = () => links(todos().filter((row) => row.to !== `#s/${find('daily').id}`));

function todayBar() {
  const next = dday(S.exam_dates, S.today);
  const list = links([...todos(), ...(canWrite() && !planned() ? [{ to: '#planner', title: '플래너: 오늘 할 일 적기' }] : [])]);
  const title = canWrite() ? '오늘 할 것' : '구경 중이에요';
  const empty = canWrite() ? '다 했어요' : h('a', { href: '#gol' }, '골방에 걸어 둔 것 보러 가기');
  return h('section', { class: 'today', 'aria-label': title },
    h('div', {}, h('h2', {}, title), h('ul', { class: 'todo' }, list.length ? list : h('li', {}, empty))),
    next && h(canWrite() ? 'a' : 'div', { class: 'dday', href: canWrite() && `#s/${find('exam').id}` }, h('b', {}, ddayText(next.left)), h('span', {}, next.label)));
}

// 달력 ------------------------------------------------------------------------------

let month = null;

function events(m) {
  const until = addDays(`${addMonths(m, 1)}-01`, -1);
  return [
    ...S.exam_dates.map((d) => ({ kind: 'exam', day: d.day, text: d.label, to: find('exam').id })),
    ...S.materials.map((d) => ({ kind: 'talk', day: d.used_on, text: `스터디: ${d.title}`, to: `${find('exam').id}/files` })),
    ...S.talks.map((d) => ({ kind: 'talk', day: d.talk_on, text: `발표: ${d.title}`, to: `${find('paper').id}/files` })),
    ...cycles(S.cert_periods, until).map((c) => ({ day: c.end, text: `${find('cert').name} 인증 마감`, to: find('cert').id })),
    ...S.plans.map((p) => ({ kind: 'plan', day: p.day, text: p.title, plan: p })),
    ...[...new Set(S.tasks.map((t) => t.day))].map(tasksOn),
  ].filter((e) => e.day.startsWith(m)).sort((a, b) => a.day.localeCompare(b.day));
}
// 아침에 쓴 계획은 하루에 한 줄로 줄인다. 나에게만 있다
export const taskPage = (day) => `${find('daily').id}${day === S.today ? '' : '/records'}`;
function tasksOn(day) {
  const tasks = S.tasks.filter((t) => t.day === day);
  return { kind: 'task', day, tasks, text: `계획 ${tasks.filter((t) => t.done).length}/${tasks.length}`, to: taskPage(day) };
}
export const eventsOn = (day) => events(day.slice(0, 7)).filter((e) => e.day === day && !e.tasks);

// 멤버가 직접 넣는 일정. 나만 보기는 방 주인에게만 있다
function writePlan(day, existing) {
  const owner = S.me.is_owner;
  formDialog({
    title: existing ? '일정 고치기' : '일정 추가',
    fields: [
      { name: 'day', label: '날짜', type: 'date', required: true, value: day },
      { name: 'title', label: '일정', required: true, maxlength: 60, value: existing?.title, hint: !owner && '세 사람에게 보이고, 로그인하지 않은 사람에게는 보이지 않아요' },
      owner && { name: 'who', label: '볼 수 있는 사람', type: 'select', required: true, value: existing && !existing.secret ? 'all' : 'me',
        options: [['me', '나만 보기'], ['all', '세 사람이 함께 보기']], hint: '어느 쪽이든 로그인하지 않은 사람에게는 보이지 않아요' },
    ].filter(Boolean),
    onSubmit: async ({ who, ...row }) => {
      if (owner) row.secret = who === 'me';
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
    h('p', {}, `${longDate(plan.day)}, ${plan.secret ? '나만 보여요' : nameOf(plan.author)}`),
    h('div', { class: 'actions' },
      isMine(plan) && btn('고치기', () => { dialog.close(); writePlan(plan.day, plan); }, 'small'),
      canDelete(plan) && btn('지우기', erase, 'small'))));
}

function calendar() {
  const m = month ?? S.today.slice(0, 7);
  const list = events(m);
  const agenda = list.filter((e) => !e.tasks || e.day === S.today); // 지난 계획까지 늘어놓으면 일정이 묻힌다
  const chip = (e) => (e.plan
    ? h('button', { type: 'button', class: 'event', 'data-kind': e.kind, title: `${e.text}, ${nameOf(e.plan.author)}`, onclick: () => showPlan(e.plan) }, e.text)
    : h('a', { class: 'event', 'data-kind': e.kind, href: `#s/${e.to}`, title: e.text }, e.text));
  const number = (day) => h('button', { type: 'button', class: 'day', 'aria-label': `${longDate(day)}에 일정 추가`, onclick: () => writePlan(day) }, Number(day.slice(8)));
  const move = (n, label) => btn(label, () => { month = n ? addMonths(m, n) : null; document.dispatchEvent(new Event('render')); }, 'small', { 'data-key': `cal${n}` });
  return h('section', { class: 'calendar', 'aria-label': '달력' },
    h('div', { class: 'row' }, h('h2', {}, `${m.slice(0, 4)}년 ${Number(m.slice(5))}월`),
      h('div', { class: 'actions' }, move(-1, '이전 달'), move(0, '이번 달'), move(1, '다음 달'),
        btn('일정 추가', () => writePlan(S.today.startsWith(m) ? S.today : `${m}-01`), 'small'))),
    h('table', {},
      h('thead', {}, h('tr', {}, [...'월화수목금토일'].map((d) => h('th', { scope: 'col' }, d)))),
      h('tbody', {}, monthWeeks(m).map((week) => h('tr', {}, week.map((day) => day
        ? h('td', { class: day === S.today ? 'now' : day < S.today ? 'past' : null }, number(day), list.filter((e) => e.day === day).map(chip))
        : h('td')))))),
    h('ul', { class: 'agenda' }, agenda.length
      ? agenda.map((e) => h('li', {}, h('span', {}, longDate(e.day)), chip(e)))
      : h('li', {}, '이번 달에는 일정이 없어요')));
}

// 집과 방 ---------------------------------------------------------------------------

const house = (label, panels) => h('div', { class: 'house' }, h('div', { class: 'roof' }),
  h('nav', { class: 'wall panels', 'aria-label': label, 'data-count': panels.length }, panels),
  h('div', { class: 'porch' }));

// 내가 공부를 기록한 날
const studyDays = () => [
  [S.certs, 'author', 'updated_at'], [S.paper_reads, 'person', 'updated_at'], [S.talks, 'author', 'created_at'],
  [S.news, 'author', 'created_at'], [S.unit_checks, 'person', 'checked_at'], [S.materials, 'author', 'created_at'],
].flatMap(([rows, who, when]) => stamps(mine(rows, who), when));

export const door = (name, path, look, inside, note) => h('a', { class: 'panel', href: `#${path}` }, look,
  h('span', { class: 'words' }, h('strong', {}, name), h('span', { class: 'status' }, inside), note && h('span', { class: 'last' }, note)));
// 이번 달에 기록한 날마다 창에 불이 켜진 문
function litDoor(name, path, inside, days, whose = '') {
  const lit = daysOfMonth(days);
  return door(name, path, lattice({ lit, cols: 4, shade: path }), inside, `이번 달 ${whose}기록 ${lit.filter(Boolean).length}일`);
}
function doors() {
  const [member, owner] = [canWrite(), S.me.is_owner];
  const names = (secret) => subjectsIn(secret).map((s) => s.name.replaceAll(' ', '\u00a0')); // 이름 중간에서 줄이 바뀌지 않게
  const own = names(true);
  return [
    member ? litDoor('건넌방', 'geonneon', [...names(false), 'Q&A'].join(', '), studyDays(), '내 ') : door('건넌방', 'geonneon', shut(), '스터디 방, 멤버만 들어가요'),
    door('사랑방', 'sarang', lattice({ lit: Array(24).fill(true), cols: 4, shade: 'sarang' }), '문제 풀이, 학사 안내, 대회 일정', '누구나 쓰는 방'),
    own.length ? litDoor('골방', 'gol', own.join(', '), subjectsIn(true).flatMap((s) => summary(s).last)) : door('골방', 'gol', shut(), '잠겨 있어요'),
    door('행랑방', 'haengrang', lattice({ lit: Array(24).fill(true), cols: 4, shade: 'haengrang' }), owner ? '문의, 가입 신청, 관리' : member ? '문의' : '로그인, 가입 신청'), // 손님을 맞는 방이라 늘 불을 켜 둔다
  ];
}
function exams() {
  const list = comingDates().slice(0, 6);
  return h('section', { class: 'dates' }, h('h2', {}, '시험 일정'), list.length ? dateList(list) : h('p', { class: 'empty' }, '남은 일정이 없어요'));
}

export const home = (top) => h('main', { class: 'home first' },
  h('div', { class: 'sky' }, top, todayBar(), house('방', doors())),
  h('div', { class: 'yard' }, haunt(), canWrite() ? [note(), calendar()] : [exams(), slip()]));

// 과목이 창으로 늘어선 방. 골방에는 내 과목이, 건넌방에는 함께 하는 과목이 있다
export function room(top, name, tagline) {
  const secret = name === '골방';
  return hall(top, name, tagline, subjectsIn(secret).map(secret || canWrite() ? panel : closed), !secret && canWrite() && h('div', { class: 'yard' }, asked()));
}
export const hall = (top, name, tagline, panels, yard) => h('main', { class: 'home' },
  h('div', { class: 'sky' }, top, h('div', { class: 'sign' }, h('h1', {}, name), h('p', {}, tagline)), house(name, panels)), yard);
