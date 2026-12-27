// 하루 두 번. 아침에 계획을 쓰면 그날의 창이 열리고, 저녁에 그날의 글과 사진을 남기면 불이 켜진다.
// 페이지 이름과 질문은 공개된 코드에 두지 않고 데이터베이스의 과목 설정에서 읽는다.
import * as api from './api.js';
import { S, refresh, savePost, deletePost, filesOf } from './store.js';
import { h, btn, ask, failed, fileList, filePicker, formDialog, toast } from './ui.js';
import { eventsOn, todoItems } from './home.js';
import { addDays, longDate, lookBack, monthWeeks, questionFor } from './logic.js';

const TABS = [['morning', '아침'], ['evening', '저녁'], ['records', '기록']];
const on = (rows, day) => rows.filter((r) => r.day === day);
const daysIn = (rows, month) => [...new Set(rows.map((r) => r.day))].filter((d) => d.startsWith(month));

function nights(month) {
  const [opened, lit] = [daysIn(S.tasks, month), daysIn(S.daily, month)];
  const look = (day) => [opened.includes(day) && 'open', lit.includes(day) && 'lit', day === S.today && 'now', day > S.today && 'later'].filter(Boolean).join(' ');
  return h('div', { class: 'nights', role: 'img', 'aria-label': `${Number(month.slice(5))}월에 창을 연 아침 ${opened.length}일, 불을 켠 저녁 ${lit.length}일` },
    monthWeeks(month).flat().map((day) => (day ? h('span', { class: look(day), 'data-day': day }, Number(day.slice(8))) : h('i'))));
}
function thisMonth() {
  const month = S.today.slice(0, 7);
  const [opened, lit] = [daysIn(S.tasks, month).length, daysIn(S.daily, month).length];
  return h('section', {}, h('h2', {}, opened || lit ? `이번 달 아침 ${opened}일, 저녁 ${lit}일` : '이번 달 첫 창을 열어 보세요'), nights(month));
}

// 보내는 동안 잠가서 두 번 눌러도 한 번만 저장한다
const sending = (send, run) => async (event) => {
  event.preventDefault();
  if (send.disabled) return;
  const label = send.textContent;
  send.disabled = true;
  try { await run(); } catch (error) { failed(error); } finally { send.disabled = false; send.textContent = label; }
};
const studying = () => {
  const list = todoItems();
  return h('section', {}, h('h2', {}, '다른 방에서 할 것'), h('ul', { class: 'todo' }, list.length ? list : h('li', {}, '다 했어요')));
};

// 아침 ------------------------------------------------------------------------------

async function check(task, event) {
  const box = event.target;
  box.disabled = true;
  try {
    await api.update('tasks', { id: task.id }, { done: box.checked });
    await refresh('tasks');
  } catch (error) {
    box.checked = !box.checked;
    box.disabled = false;
    failed(error);
  }
}
async function drop(task) {
  if (task.day !== S.today && !(await ask('이 계획을 지울까요?', '지우기'))) return;
  await api.remove('tasks', { id: task.id });
  await refresh('tasks');
}
const checklist = (tasks) => h('ul', { class: 'lines tasks' }, tasks.map((t) => h('li', {},
  h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: t.done, 'data-key': `task-${t.id}`, onchange: (e) => check(t, e) }), h('span', {}, t.title)),
  btn('지우기', () => drop(t), 'small'))));

function taskForm(day) {
  const input = h('input', { name: 'task', required: true, maxlength: 200, autocomplete: 'off', placeholder: '하나씩 적어요', 'aria-label': '오늘의 계획', 'data-key': 'task' });
  const send = h('button', { type: 'submit', class: 'btn main' }, '넣기');
  return h('form', { class: 'line', onsubmit: sending(send, async () => {
    const title = input.value.trim();
    if (!title) return;
    await api.insert('tasks', { day, title });
    await refresh('tasks');
  }) }, input, send);
}

function morning() {
  const day = S.today; // 자정을 넘겨도 페이지를 연 날로 저장한다
  const tasks = on(S.tasks, day);
  const events = eventsOn(day);
  return [
    h('div', { class: 'duo' },
      h('section', { class: 'card' }, h('p', { class: 'soft' }, `${longDate(day)}${tasks.length ? ', 창을 열었어요' : ''}`), h('h2', { class: 'question' }, '오늘 뭘 할까?'),
        checklist(tasks),
        taskForm(day),
        h('p', { class: 'soft' }, tasks.length ? '저녁에 다시 와서 하루를 적으면 불이 켜져요' : '하나만 적어도 오늘 창이 열려요')),
      thisMonth()),
    h('div', { class: 'duo' },
      h('section', {}, h('h2', {}, '오늘 일정'), events.length
        ? h('ul', { class: 'todo' }, events.map((e) => h('li', {}, e.text)))
        : h('p', { class: 'soft' }, '달력에 적힌 오늘 일정이 없어요')),
      studying()),
  ];
}

// 저녁 ------------------------------------------------------------------------------

// 휴대폰 사진은 한 장이 몇 MB라 보관함이 금방 찬다. 큰 사진은 긴 쪽을 1600픽셀로 줄이고, 못 여는 형식은 그대로 둔다
async function shrink(file) {
  const photo = file.type === 'image/gif' ? null : await createImageBitmap(file).catch(() => null);
  if (!photo) return file;
  const scale = Math.min(1, 1600 / Math.max(photo.width, photo.height));
  if (scale === 1 && file.size < 1024 * 1024) return file;
  const canvas = h('canvas', { width: Math.round(photo.width * scale), height: Math.round(photo.height * scale) });
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(photo, 0, 0, canvas.width, canvas.height);
  photo.close();
  const small = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
  return small ? new File([small], `${file.name.replace(/\.[^.]*$/, '')}.jpg`, { type: 'image/jpeg' }) : file;
}
async function save({ id, row, files, progress }) {
  const add = [];
  for (const file of files.add) add.push(await shrink(file)); // 한 장씩 해야 휴대폰 메모리가 버틴다
  await savePost({ table: 'daily', fileKey: 'daily_id', id, row, files: { ...files, add }, folder: 'owner', progress });
}

function edit(entry) {
  formDialog({
    title: '글 고치기',
    fields: [
      { name: 'answer', label: entry.question, type: 'textarea', rows: 10, required: true, value: entry.answer },
      { name: 'files', label: '사진', type: 'files', accept: 'image/*', value: filesOf('daily_id', entry.id) },
    ],
    onSubmit: async ({ files, ...row }, progress) => {
      await save({ id: entry.id, row, files, progress });
      await refresh('daily', 'files');
      toast('저장했어요');
    },
  });
}
async function erase(entry) {
  if (!(await ask('이 글을 지울까요? 사진도 지워지고 그날의 불도 꺼져요', '지우기'))) return;
  await deletePost('daily', 'daily_id', entry.id);
  await refresh('daily', 'files');
}

// 쓰던 글. 화면을 다시 그려도 같은 종이를 그대로 끼우고, 탭이 다시 열려도 남게 글은 따로 적어 둔다
let sheet = null;
function draft() {
  const left = JSON.parse(sessionStorage.getItem('draft') ?? 'null');
  return left && left.day >= addDays(S.today, -1) && !on(S.daily, left.day).length ? left : null;
}
function writing(questions) {
  const left = draft();
  const day = left?.day ?? S.today; // 자정을 넘겨도 쓰던 날로 저장한다
  if (sheet?.day !== day) sheet = { day, el: blank(day, questionFor(questions, day), left?.text) };
  return sheet.el;
}
function blank(day, question, text) {
  const area = h('textarea', { name: 'answer', required: true, value: text, 'aria-label': '오늘의 글', 'data-key': 'answer',
    placeholder: '오늘 있었던 일을 편하게 적어요. 위 질문에 답해도 좋고, 한 줄만 써도 돼요',
    oninput: () => (area.value.trim() ? sessionStorage.setItem('draft', JSON.stringify({ day, text: area.value })) : sessionStorage.removeItem('draft')) });
  const send = h('button', { type: 'submit', class: 'btn main' }, '불 켜기');
  const form = h('form', { class: 'card diary', onsubmit: sending(send, async () => {
    const answer = area.value.trim();
    if (!answer) return;
    await save({ row: { day, question, answer }, files: photos.state, progress: (now) => (send.textContent = now) });
    sessionStorage.removeItem('draft');
    sheet = null;
    await refresh('daily', 'files');
    toast('불을 켰어요');
  }) });
  const photos = filePicker({ name: 'photos', accept: 'image/*' }, form);
  form.append(h('h2', { class: 'question' }, longDate(day)), h('p', { class: 'prompt' }, question), area, photos.el, send);
  return form;
}

const story = (entry) => h('div', { class: 'story' },
  h('p', { class: 'prompt' }, entry.question), h('p', { class: 'text' }, entry.answer), fileList(filesOf('daily_id', entry.id)));
const written = (entry) => h('section', { class: 'card' },
  h('p', { class: 'soft' }, '불을 켰어요'), h('h2', { class: 'question' }, longDate(entry.day)), story(entry),
  btn('고치기', () => edit(entry), 'small'));

function after() {
  const back = lookBack(S.daily, S.today);
  return h('div', { class: 'duo' },
    h('section', {}, h('h2', {}, back ? back.when : '예전에 쓴 글'), back
      ? h('div', { class: 'entry' }, story(back.entry))
      : h('p', { class: 'soft' }, '내일부터 예전에 쓴 글이 하나씩 나와요')),
    studying());
}

function evening(subject) {
  const tasks = on(S.tasks, S.today);
  const [entry] = on(S.daily, S.today);
  return [
    h('div', { class: 'duo' },
      h('section', {},
        tasks.length > 0 && h('section', { class: 'card' }, h('h2', {}, '아침에 정한 것', h('small', {}, ` ${tasks.length}개 중 ${tasks.filter((t) => t.done).length}개 했어요`)), checklist(tasks)),
        entry ? written(entry) : writing(subject.config.questions)),
      thisMonth()),
    entry && after(),
  ];
}

// 기록 ------------------------------------------------------------------------------

function records() {
  const days = [...new Set([...S.tasks, ...S.daily].map((r) => r.day))].sort().reverse();
  if (!days.length) return h('p', { class: 'empty' }, '아직 기록이 없어요. 오늘 계획부터 하나 적어 보세요');
  const row = (day) => {
    const [entry] = on(S.daily, day);
    return h('article', { class: 'entry' }, h('h3', {}, longDate(day)), checklist(on(S.tasks, day)),
      entry && [story(entry),
        h('div', { class: 'actions' }, btn('고치기', () => edit(entry), 'small'), btn('글 지우기', () => erase(entry), 'small'))]);
  };
  return [...new Set(days.map((d) => d.slice(0, 7)))].map((month) => {
    const list = days.filter((d) => d.startsWith(month));
    return h('section', {}, h('h2', {}, `${month.slice(0, 4)}년 ${Number(month.slice(5))}월`, h('small', {}, ` ${list.length}일`)),
      h('div', { class: 'month' }, nights(month), h('div', { class: 'cards' }, list.map(row))));
  });
}

// 페이지를 고르지 않고 들어오면 지금 시각에 맞는 쪽을 연다. 쓰던 글이 있으면 그쪽이 먼저다
export function daily(subject, picked) {
  const tab = TABS.some(([key]) => key === picked) ? picked : S.evening || draft() ? 'evening' : 'morning';
  return { tabs: TABS, tab, body: { morning, evening, records }[tab](subject) };
}
