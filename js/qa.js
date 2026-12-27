import * as api from './api.js';
import { S, refresh, savePost, deletePost, filesOf, isMine, canDelete, canWrite, nameOf, at } from './store.js';
import { h, btn, ask, fileList, formDialog, toast } from './ui.js';
import { kstDate, longDate } from './logic.js';

const answersOf = (q) => S.answers.filter((a) => a.question_id === q.id);
const subjectOf = (q) => S.subjects.find((s) => s.id === q.subject_id)?.name;

export function writeQuestion(existing) {
  formDialog({
    title: existing ? '질문 고치기' : '질문하기', submit: existing ? '저장' : '올리기',
    fields: [
      { name: 'subject_id', label: '과목', type: 'select', value: existing?.subject_id ?? '', options: [['', '고르지 않음'], ...S.subjects.filter((s) => !s.secret).map((s) => [s.id, s.name])] },
      { name: 'title', label: '질문', required: true, maxlength: 100, value: existing?.title },
      { name: 'body', label: '자세한 내용', type: 'textarea', value: existing?.body },
      { name: 'files', label: '사진이나 파일', type: 'files', value: existing && filesOf('question_id', existing.id) },
    ],
    onSubmit: async ({ files, subject_id, ...rest }, progress) => {
      const row = { ...rest, subject_id: subject_id || null };
      await savePost({ table: 'questions', fileKey: 'question_id', id: existing?.id, row, files, progress });
      await refresh('questions', 'files');
      toast('올렸어요');
    },
  });
}

function writeAnswer(question, existing) {
  formDialog({
    title: existing ? '답변 고치기' : '답변 쓰기', submit: existing ? '저장' : '올리기',
    fields: [
      { name: 'body', label: '답변', type: 'textarea', required: true, value: existing?.body },
      { name: 'files', label: '사진이나 파일', type: 'files', value: existing && filesOf('answer_id', existing.id) },
    ],
    onSubmit: async ({ files, body }, progress) => {
      const row = existing ? { body } : { question_id: question.id, body };
      await savePost({ table: 'answers', fileKey: 'answer_id', id: existing?.id, row, files, progress });
      await refresh('answers', 'files');
      toast('올렸어요');
    },
  });
}

async function eraseQuestion(q) {
  if (!(await ask('이 질문을 지울까요? 답변과 파일도 함께 지워져요', '지우기'))) return;
  await deletePost('questions', 'question_id', q.id, answersOf(q).flatMap((a) => filesOf('answer_id', a.id)));
  await refresh('questions', 'answers', 'files');
}
async function eraseAnswer(a) {
  if (!(await ask('이 답변을 지울까요?', '지우기'))) return;
  await deletePost('answers', 'answer_id', a.id);
  await refresh('answers', 'files');
}
async function solve(q, solved) {
  await api.update('questions', { id: q.id }, { solved });
  await refresh('questions');
}

function card(q) {
  return h('article', { class: 'card', id: `q-${q.id}` },
    h('p', { class: 'soft' }, [subjectOf(q), nameOf(q.author), longDate(kstDate(q.created_at))].filter(Boolean).join(' · ')),
    h('h3', {}, q.title), q.body && h('p', { class: 'text' }, q.body), fileList(filesOf('question_id', q.id)),
    h('div', { class: 'actions' },
      isMine(q) && [btn(q.solved ? '다시 묻기' : '해결됨으로 바꾸기', () => solve(q, !q.solved), 'small'), btn('고치기', () => writeQuestion(q), 'small')],
      canDelete(q) && btn('지우기', () => eraseQuestion(q), 'small')),
    h('ul', { class: 'notes' }, answersOf(q).map((a) => h('li', {},
      h('strong', {}, nameOf(a.author)), h('p', { class: 'text' }, a.body), fileList(filesOf('answer_id', a.id)),
      h('div', { class: 'actions' }, isMine(a) && btn('고치기', () => writeAnswer(q, a), 'small'), canDelete(a) && btn('지우기', () => eraseAnswer(a), 'small'))))),
    canWrite() && btn('답변 쓰기', () => writeAnswer(q), 'small main'));
}

const newest = (solved) => S.questions.filter((q) => q.solved === solved).reverse();

export function qa() {
  const [open, solved] = [newest(false), newest(true)];
  return [
    canWrite() && btn('질문하기', () => writeQuestion(), 'main'),
    h('section', {}, h('h2', {}, '아직 안 풀린 질문'), open.length ? open.map(card) : h('p', { class: 'empty' }, '기다리는 질문이 없어요')),
    solved.length > 0 && h('section', {}, h('h2', {}, '해결된 질문'), solved.map(card)),
  ];
}

// 건넌방과 사랑방에 보여 줄 안 풀린 질문
export function asked() {
  const list = newest(false).slice(0, 4);
  return h('section', { 'aria-label': 'Q&A' }, h('h2', {}, h('a', { href: at('qa') }, 'Q&A')),
    list.length
      ? h('ul', { class: 'asked' }, list.map((q) => {
        const n = answersOf(q).length;
        return h('li', {}, h('a', { href: at(`qa/${q.id}`) }, q.title),
          h('small', {}, [subjectOf(q), n ? `답변 ${n}개` : '답변 기다리는 중'].filter(Boolean).join(', ')));
      }))
      : h('p', { class: 'empty' }, '기다리는 질문이 없어요'),
    canWrite() && btn('질문하기', () => writeQuestion(), 'light'));
}
