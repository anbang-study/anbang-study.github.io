// 문제 풀이: 단원별로 풀기, 모의고사, 오답 노트. 하루 세 문제도 여기의 문제 카드를 쓴다.
import { S, canWrite } from './store.js';
import { h, btn, ask, failed, formDialog, toast } from './ui.js';
import { BOOKS, MEMORIZED, answerOf, dailyThree, drawExam, drawPractice, grade, isRight, isWrongNote, shuffle } from './bank.js';
import { M, bank, findQuestion, forget, record, saveResult, triesOf, writeMemo } from './marks.js';
import { diffDays, kstDate, shortDate } from './logic.js';

const ROUND = 10;
const draw = () => document.dispatchEvent(new Event('render'));
const link = (href, label, cls = '') => h('a', { class: `btn ${cls}`, href }, label);
const number = (n) => String.fromCharCode(0x2460 + n); // ①②③④
const mixed = (q) => ({ ...q, choices: shuffle(q.choices) });
const wrongNotes = (book) => [...M.marks.values()].filter((m) => m.question.startsWith(`${book}:`) && isWrongNote(m) && findQuestion(m.question));
// 한글이 섞인 보기는 본문 글꼴로, 명령과 코드는 고정폭으로
const font = (text) => (/[가-힣]/.test(text) ? 'words' : 'mono');
const where = () => (canWrite() ? '내 기록은 나만 볼 수 있어요' : '로그인하지 않아서 푼 기록은 이 브라우저에만 남아요');

// 문제 한 개 -------------------------------------------------------------------------

// 이어진 코드 줄은 한 덩어리로 묶는다
function body(q) {
  const out = [];
  for (const { code, text } of q.body) {
    if (code == null) out.push(h('p', { class: 'text' }, text));
    else if (out.at(-1)?.tagName === 'PRE') out.at(-1).append(`\n${code}`);
    else out.push(h('pre', { class: 'code', tabindex: 0 }, code));
  }
  return out;
}
const answer = (q) => h('div', { class: 'next' }, h('p', {}, h('strong', {}, '정답 '), h('span', { class: font(answerOf(q)) }, answerOf(q)),
  q.answers.length > 1 && h('small', {}, ` (${q.answers.slice(1).join(', ')}도 맞아요)`)), h('p', { class: 'text' }, q.why));

// 고른 뒤에는 맞는 보기와 내가 고른 보기를 표시한다
function choices(q, given, pick) {
  if (!q.choices.length) {
    if (given != null) return h('p', {}, '내가 쓴 답: ', h('span', { class: 'mono' }, given || '(비워 둠)'));
    const input = h('input', { name: 'given', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', class: 'mono', 'aria-label': '답', 'data-key': 'given' });
    return h('form', { class: 'line', onsubmit: (e) => { e.preventDefault(); if (input.value.trim()) pick(input.value.trim()); } }, input, h('button', { type: 'submit', class: 'btn main' }, '확인'));
  }
  return h('ol', { class: 'choices' }, q.choices.map((c, n) => {
    const look = given == null ? '' : c.right ? 'right' : c.text === given ? 'wrong' : '';
    return h('li', {}, h('button', { type: 'button', class: `choice ${look}`, disabled: given != null, onclick: () => pick(c.text) },
      h('span', {}, number(n)), h('span', { class: font(c.text) }, c.text), look && h('small', {}, look === 'right' ? '정답' : '내 답')));
  }));
}

// 이어서 풀기 --------------------------------------------------------------------------

let run = null; // { place, title, list, pool, at, given, before, right }

function start(place, title, list, pool) {
  run = { place, title, pool, list: list.map(mixed), at: 0, given: null, right: [] };
  draw();
  scrollTo(0, 0);
}
async function pick(given) {
  const q = run.list[run.at];
  if (run.given != null) return;
  Object.assign(run, { given, before: M.marks.get(q.key) });
  run.right[run.at] = isRight(q, given);
  draw();
  try { await record([[q.key, run.right[run.at]]]); } catch (error) { failed(error); }
}
// 직접 쓰는 문제는 쓰는 법이 여럿이라 내가 맞다고 할 수 있다
async function overrule() {
  const [q, before] = [run.list[run.at], run.before];
  await record([[q.key, true]], () => before);
  run.right[run.at] = true;
  draw();
}
function next() {
  Object.assign(run, { at: run.at + 1, given: null });
  draw();
  scrollTo(0, 0);
}

function running(finish) {
  const { list, at, given, right } = run;
  if (at >= list.length) return finish();
  const q = list[at];
  return h('section', { class: 'card quiz' },
    h('div', { class: 'row' }, h('p', { class: 'soft' }, `${run.title}, ${at + 1}/${list.length}`), btn('그만 풀기', () => { run = null; draw(); }, 'small')),
    h('h2', { class: 'question' }, q.title), body(q), choices(q, given, pick),
    given != null && h('div', { class: 'told', role: 'status' }, h('strong', {}, right[at] ? '맞았어요' : '틀렸어요'), !right[at] && h('small', {}, ' 오답 노트에 넣었어요')),
    given != null && answer(q),
    given != null && h('div', { class: 'actions' }, btn(at + 1 < list.length ? '다음 문제' : '결과 보기', next, 'main', { 'data-key': 'next' }),
      !right[at] && !q.choices.length && btn('내 답도 맞아요', overrule)));
}
function finished(again) {
  const { list, right, title } = run;
  const missed = list.filter((_, n) => !right[n]);
  return h('section', { class: 'card quiz' }, h('p', { class: 'soft' }, title),
    h('p', { class: 'count' }, h('b', {}, `${list.length - missed.length}/${list.length}`), '맞았어요'),
    missed.length > 0 && h('ul', { class: 'notes' }, missed.map((q) => h('li', {}, h('strong', {}, q.title), answer(q)))),
    h('div', { class: 'actions' }, again && btn('더 풀기', again, 'main'), btn('돌아가기', () => { run = null; draw(); })));
}

// 단원별 풀기 ---------------------------------------------------------------------------

function practice(book) {
  const all = bank(book);
  const begin = (title, pool) => () => start(book, title, drawPractice(pool, ROUND, triesOf), pool);
  if (run?.place === book) return running(() => finished(begin(run.title, run.pool)));
  const units = [...new Set(all.map((q) => q.unit))];
  return [
    h('div', { class: 'row' }, h('p', {}, `덜 풀어 본 문제부터 ${ROUND}개씩 나와요. ${where()}`), btn(`섞어서 ${ROUND}문제`, begin('전체', all), 'main')),
    h('ul', { class: 'lines pick' }, units.map((unit) => {
      const pool = all.filter((q) => q.unit === unit);
      const solved = pool.filter((q) => triesOf(q.key)).length;
      return h('li', {}, h('span', {}, h('strong', {}, unit), h('small', {}, ` 푼 문제 ${solved}/${pool.length}`)),
        btn('풀기', begin(unit, pool), 'small', { 'aria-label': `${unit} 풀기` }));
    })),
  ];
}

// 모의고사 ------------------------------------------------------------------------------
// 시험지와 답은 이 브라우저에 적어 두어, 새로 고치거나 나갔다 와도 시계가 그대로 간다

const PAPER = 'exam';
let paper = null; // { who, book, parts: [{ name, questions }], answers, began, ends, result }
let finishing = false;
const who = () => (canWrite() ? S.me.id : 'guest');

function keepPaper() {
  const { parts, ...rest } = paper;
  localStorage.setItem(PAPER, JSON.stringify({ ...rest, parts: parts.map((p) => ({ name: p.name, questions: p.questions.map((q) => [q.key, q.choices.map((c) => c.text)]) })) }));
}
function savedPaper(book) {
  const left = JSON.parse(localStorage.getItem(PAPER) ?? 'null');
  if (left?.book !== book || left.who !== who()) return null;
  const restore = ([key, order]) => {
    const q = findQuestion(key);
    const list = q && order.map((text) => q.choices.find((c) => c.text === text));
    return list?.every(Boolean) ? { ...q, choices: list } : null; // 그사이 고친 문제가 있으면 시험지를 이어 쓸 수 없다
  };
  const parts = left.parts.map((p) => ({ name: p.name, questions: p.questions.map(restore) }));
  return parts.every((p) => p.questions.every(Boolean)) ? { ...left, parts } : null;
}
function begin(book) {
  const { exam } = BOOKS[book];
  const parts = drawExam(bank(book), exam.parts, triesOf).map((p) => ({ ...p, questions: p.questions.map(mixed) }));
  paper = { who: who(), book, parts, answers: {}, began: Date.now(), ends: Date.now() + exam.minutes * 60000 };
  keepPaper();
  draw();
  scrollTo(0, 0);
}
const everyQuestion = () => paper.parts.flatMap((p) => p.questions);

async function hand() {
  if (finishing) return;
  finishing = true;
  try {
    const { book, parts, answers, began, ends } = paper;
    const result = grade(parts, answers, BOOKS[book].exam);
    const seconds = Math.round((Math.min(Date.now(), ends) - began) / 1000);
    await saveResult({ book, score: result.score, passed: result.passed, parts: result.parts, seconds });
    paper.result = { ...result, seconds };
    localStorage.removeItem(PAPER);
    const solved = everyQuestion().filter((q) => q.key in answers);
    if (solved.length) await record(solved.map((q) => [q.key, isRight(q, answers[q.key])]));
  } finally {
    finishing = false;
  }
  draw();
  scrollTo(0, 0);
}
async function handIn() {
  const empty = everyQuestion().filter((q) => !(q.key in paper.answers)).length;
  if (await ask(empty ? `아직 안 푼 문제가 ${empty}개 있어요. 답안지를 낼까요?` : '답안지를 낼까요?', '제출하기')) await hand();
}

const clock = (left) => `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;

function sitting() {
  const { parts, answers, ends } = paper;
  const list = everyQuestion();
  if (Date.now() >= ends) { hand().catch(failed); return h('p', { class: 'empty' }, '시간이 끝나서 채점하고 있어요'); }
  const time = h('b', { class: 'clock' });
  const count = h('span', {});
  const cells = list.map((q, n) => h('button', { type: 'button', onclick: () => document.getElementById(`q${n + 1}`).scrollIntoView({ block: 'start' }) }));
  const mark = (n) => {
    const q = list[n];
    const at = q.choices.findIndex((c) => c.text === answers[q.key]);
    cells[n].replaceChildren(h('small', {}, n + 1), at < 0 ? '' : number(at));
    cells[n].className = at < 0 ? '' : 'on';
    cells[n].setAttribute('aria-label', `${n + 1}번 ${at < 0 ? '안 풀었어요' : `${at + 1}번 골랐어요`}`);
  };
  const tell = () => { count.textContent = `${Object.keys(answers).length}/${list.length}문제 풀었어요`; };
  list.forEach((_, n) => mark(n));
  tell();
  const tick = () => {
    const left = Math.max(0, Math.ceil((ends - Date.now()) / 1000));
    time.textContent = clock(left);
    time.classList.toggle('hurry', left <= 600);
    return left;
  };
  tick();
  const timer = setInterval(() => {
    if (!time.isConnected) clearInterval(timer);
    else if (tick() === 0) { clearInterval(timer); document.querySelectorAll('dialog').forEach((d) => d.close()); hand().catch(failed); }
  }, 1000);
  let n = 0;
  const question = (q) => {
    const at = n++;
    return h('li', { id: `q${at + 1}` }, h('fieldset', {},
      h('legend', {}, h('b', {}, `${at + 1}. `), q.title), body(q),
      q.choices.map((c, i) => h('label', { class: 'pickone' },
        h('input', { type: 'radio', name: q.key, checked: answers[q.key] === c.text, onchange: () => { answers[q.key] = c.text; keepPaper(); mark(at); tell(); } }),
        h('span', {}, number(i)), h('span', { class: font(c.text) }, c.text)))));
  };
  return h('div', { class: 'exam' },
    h('aside', { class: 'omr', 'aria-label': '답안지' },
      h('div', { class: 'row' }, h('span', {}, '남은 시간 ', time), btn('제출하기', handIn, 'main small')), count,
      h('details', { open: innerWidth > 900 }, h('summary', {}, '답안지'), h('div', { class: 'cells' }, cells))),
    h('div', { class: 'paper' }, parts.map((p, i) => h('section', {}, h('h2', {}, `${i + 1}과목 ${p.name}`), h('ol', {}, p.questions.map(question))))));
}

const minutes = (seconds) => `${Math.max(1, Math.round(seconds / 60))}분`;
const partLine = (p) => h('li', {}, h('span', {}, p.name), h('span', {}, `${p.right}/${p.count}`, p.failed && h('span', { class: 'badge missed' }, '과락')));

function marked() {
  const { parts, answers, result } = paper;
  const missed = parts.flatMap((p) => p.questions).map((q, n) => [q, n + 1]).filter(([q]) => !isRight(q, answers[q.key]));
  return [
    h('section', { class: 'card' }, h('p', { class: 'count' }, h('b', {}, `${result.score}점`), h('span', { class: `badge ${result.passed ? 'done' : 'missed'}` }, result.passed ? '합격' : '불합격'), `${minutes(result.seconds)} 걸렸어요`),
      h('ul', { class: 'lines pick' }, result.parts.map(partLine)),
      h('div', { class: 'actions' }, link(`#sarang/quiz/${paper.book}/notes`, '오답 노트', 'main'), btn('시험 목록으로', () => { paper = null; draw(); scrollTo(0, 0); }))),
    missed.length > 0 && h('section', {}, h('h2', {}, `틀린 문제 ${missed.length}개`), h('small', {}, '답을 고르지 않은 문제는 오답 노트에 넣지 않았어요'),
      h('div', { class: 'cards one' }, missed.map(([q, n]) => h('article', { class: 'entry' }, h('small', {}, `${n}번, ${q.unit}`), h('h3', {}, q.title), body(q),
        h('p', {}, '내 답: ', h('span', { class: 'mono' }, answers[q.key] ?? '고르지 않음')), answer(q))))),
  ];
}

function exam(book) {
  const { exam: rule } = BOOKS[book];
  if (paper?.book !== book || paper.who !== who()) paper = savedPaper(book);
  if (paper) return paper.result ? marked() : sitting();
  const total = rule.parts.reduce((n, p) => n + p.count, 0);
  const past = M.results.filter((r) => r.book === book);
  return h('div', { class: 'duo' },
    h('section', { class: 'card' }, h('h2', {}, '1차 필기 모의고사'),
      h('ul', { class: 'lines pick' }, rule.parts.map((p, n) => h('li', {}, h('span', {}, `${n + 1}과목 ${p.name}`), h('span', {}, `${p.count}문항`)))),
      h('p', {}, `${total}문항을 ${rule.minutes}분 동안 풀어요. ${rule.pass}점 이상이면 합격이고, 한 과목이라도 ${rule.floor}%를 못 맞히면 과락이에요.`),
      h('p', { class: 'soft' }, '시작하면 화면을 닫아도 시계가 계속 가요. 답은 저장되니 다시 들어와 이어서 풀 수 있고, 시간이 끝나면 저절로 제출돼요. 볼 때마다 문제가 달라요.'),
      btn('시험 시작', () => begin(book), 'main')),
    h('section', {}, h('h2', {}, '지난 성적'), past.length
      ? h('ul', { class: 'lines' }, past.map((r, n) => h('li', {}, h('span', {}, `${n + 1}회, ${shortDate(kstDate(r.created_at))}`, h('small', {}, ` ${minutes(r.seconds)}`)),
        h('span', {}, h('strong', {}, `${r.score}점 `), h('span', { class: `badge ${r.passed ? 'done' : 'missed'}` }, r.passed ? '합격' : '불합격')))).reverse())
      : h('p', { class: 'soft' }, '아직 본 시험이 없어요'), h('small', {}, where())));
}

// 오답 노트 -----------------------------------------------------------------------------

function notes(book) {
  const list = wrongNotes(book).sort((a, b) => b.wrong - a.wrong || b.updated_at.localeCompare(a.updated_at));
  const [left, known] = [list.filter((m) => m.streak < MEMORIZED), list.filter((m) => m.streak >= MEMORIZED)];
  const place = `${book}/notes`;
  const again = () => start(place, '오답 다시 풀기', shuffle(left.map((m) => findQuestion(m.question))).slice(0, 20));
  if (run?.place === place) return running(() => finished());
  if (!list.length) return h('p', { class: 'empty' }, `틀린 문제가 여기에 저절로 모여요. ${where()}`);
  const card = (m) => {
    const q = findQuestion(m.question);
    return h('article', { class: 'entry' },
      h('small', {}, `${q.unit}, ${m.wrong}번 틀렸어요`), h('h3', {}, q.title), body(q),
      h('details', {}, h('summary', {}, '정답 보기'), q.choices.length > 0 && h('ul', { class: 'dots' }, q.choices.map((c) => h('li', { class: font(c.text) }, c.text))), answer(q)),
      m.memo && h('p', { class: 'text prompt' }, m.memo),
      h('div', { class: 'actions' }, btn(m.memo ? '메모 고치기' : '메모 쓰기', () => memo(m, q), 'small'), btn('빼기', () => drop(m), 'small')));
  };
  return [
    h('div', { class: 'row' }, h('p', {}, `${MEMORIZED}번 이어서 맞히면 외운 문제로 옮겨 가요. ${where()}`), left.length > 0 && btn('오답 다시 풀기', again, 'main')),
    h('section', {}, h('h2', {}, `다시 볼 문제 ${left.length}개`), left.length ? h('div', { class: 'cards one' }, left.map(card)) : h('p', { class: 'soft' }, '모두 외웠어요')),
    known.length > 0 && h('details', {}, h('summary', {}, `외운 문제 ${known.length}개`), h('div', { class: 'cards one' }, known.map(card))),
  ];
}
function memo(m, q) {
  formDialog({
    title: '메모', fields: [{ name: 'memo', label: q.title, type: 'textarea', value: m.memo, hint: '왜 틀렸는지, 어떻게 외울지 적어 두세요. 1000자까지' }],
    onSubmit: async ({ memo: text }) => { await writeMemo(m.question, text.slice(0, 1000)); draw(); toast('저장했어요'); },
  });
}
async function drop(m) {
  if (!(await ask('오답 노트에서 뺄까요? 메모도 지워져요', '빼기'))) return;
  await forget(m.question);
  draw();
}

// 페이지 -------------------------------------------------------------------------------

function shelf() {
  return [h('p', {}, `직접 만든 문제예요. ${where()}`), h('div', { class: 'cards wide' }, Object.entries(BOOKS).map(([book, { name, about, exam: rule }]) => {
    const all = bank(book);
    const base = `#sarang/quiz/${book}`;
    return h('section', { class: 'card' }, h('h2', {}, name), h('p', { class: 'soft' }, about),
      h('p', {}, `문제 ${all.length}개 중 ${all.filter((q) => triesOf(q.key)).length}개 풀었어요`),
      h('div', { class: 'actions' }, link(base, '문제 풀기', 'main'), rule && link(`${base}/exam`, '모의고사'), link(`${base}/notes`, `오답 노트 ${wrongNotes(book).length}`)));
  }))];
}

export function quiz(book, picked) {
  if (!BOOKS[book]) return { title: '문제 풀이', tagline: '틀린 문제는 오답 노트에 저절로 모여요', body: shelf() };
  const rooms = [['', '문제 풀기', practice], BOOKS[book].exam && ['exam', '모의고사', exam], ['notes', '오답 노트', notes]].filter(Boolean);
  const [tab, , show] = rooms.find(([key]) => key === picked) ?? rooms[0];
  return { up: 'sarang/quiz', title: BOOKS[book].name, tagline: BOOKS[book].about, tabs: rooms, base: `#sarang/quiz/${book}`, tab, body: show(book) };
}

// 하루 세 문제 ---------------------------------------------------------------------------

export function sangsik() {
  const list = dailyThree(bank('sangsik'), diffDays('2026-12-31', S.today));
  const place = `daily/${S.today}`;
  const page = (body) => ({ title: '하루 세 문제', tagline: '날마다 시사상식 세 문제. 모두 같은 문제를 풀어요', body });
  if (run?.place === place && run.at < run.list.length) return page(running());
  const solved = list.map((q) => M.marks.get(q.key)).map((m) => (m && kstDate(m.updated_at) === S.today ? m : null));
  if (!solved.every(Boolean)) return page(h('section', { class: 'card' }, h('h2', { class: 'question' }, '오늘의 세 문제'), h('p', {}, where()), btn('풀어 보기', () => start(place, '오늘의 세 문제', list), 'main')));
  return page([
    h('section', { class: 'card' }, h('p', { class: 'count' }, h('b', {}, `${solved.filter((m) => m.streak).length}/3`), '맞았어요. 내일 새로운 세 문제가 나와요'),
      h('div', { class: 'actions' }, link('#sarang/quiz/sangsik', '더 풀기', 'main'), link('#sarang/quiz/sangsik/notes', '오답 노트'))),
    h('div', { class: 'cards one' }, list.map((q, n) => h('article', { class: 'entry' }, h('small', {}, `${q.unit}, ${solved[n].streak ? '맞았어요' : '틀렸어요'}`), h('h3', {}, q.title), body(q), answer(q)))),
  ]);
}
