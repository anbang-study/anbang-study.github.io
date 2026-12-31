// 문제를 푼 기록. 멤버는 데이터베이스에(본인만 읽는다), 손님은 이 브라우저에만 남긴다.
import * as api from './api.js';
import { S, canWrite } from './store.js';
import { BOOKS, parse, mark } from './bank.js';

const LOCAL = 'quiz';
let whose = null;
export const M = { marks: new Map(), results: [] };
const banks = new Map();

const local = () => JSON.parse(localStorage.getItem(LOCAL) ?? '{"marks":[],"results":[]}');
const keepLocal = () => localStorage.setItem(LOCAL, JSON.stringify({ marks: [...M.marks.values()], results: M.results }));

export const bank = (book) => banks.get(book) ?? [];
export const findQuestion = (key) => bank(key.split(':')[0]).find((q) => q.key === key);
export const triesOf = (key) => M.marks.get(key)?.tries ?? 0;

// 문제와 기록을 처음 한 번만 읽는다. 다른 사람이 로그인하면 기록은 다시 읽는다
export async function ready() {
  await Promise.all(Object.keys(BOOKS).filter((b) => !banks.has(b)).map(async (book) => {
    const response = await fetch(new URL(`../data/${book}.txt`, import.meta.url));
    if (!response.ok) throw new Error('문제를 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요');
    banks.set(book, parse(await response.text(), book));
  }));
  const me = canWrite() ? S.me.id : 'guest';
  if (whose === me) return;
  whose = null; M.marks = new Map(); M.results = []; // 앞사람의 기록은 새로 읽기 전에 비운다
  const { marks, results } = canWrite()
    ? { marks: await api.list('quiz_marks', ['question']), results: await api.list('quiz_results', ['created_at', 'id']) }
    : local();
  M.marks = new Map(marks.map((m) => [m.question, m]));
  M.results = results;
  whose = me;
}

async function save(rows) {
  if (canWrite()) await api.upsertAll('quiz_marks', rows.map(({ question, tries, wrong, streak, memo, updated_at }) => ({ question, tries, wrong, streak, memo, updated_at })), 'person,question');
  for (const row of rows) M.marks.set(row.question, row);
  if (!canWrite()) keepLocal();
}
// answered: [문제 열쇠, 맞았는지]의 목록. old는 방금 채점한 것을 고칠 때 쓰는, 풀기 전의 기록
export const record = (answered, old = (question) => M.marks.get(question)) =>
  save(answered.map(([question, right]) => ({ question, ...mark(old(question), right), updated_at: new Date().toISOString() })));
export const writeMemo = (question, memo) => save([{ ...M.marks.get(question), memo }]);
// 오답 노트에서 빼면 틀린 적 없는 문제로 돌아간다
export const forget = (question) => save([{ ...M.marks.get(question), wrong: 0, streak: 0, memo: '' }]);

export async function saveResult(row) {
  const saved = canWrite() ? await api.insert('quiz_results', row) : { ...row, id: crypto.randomUUID(), created_at: new Date().toISOString() };
  M.results.push(saved);
  if (!canWrite()) keepLocal();
}
