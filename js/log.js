// 나만 쓰는 기록. 칸 이름은 공개된 코드에 두지 않고 데이터베이스의 과목 설정에서 읽는다.
import { S, refresh, savePost, deletePost, filesOf } from './store.js';
import { h, btn, ask, fileList, formDialog, toast } from './ui.js';
import { longDate } from './logic.js';

function write(subject, existing) {
  const label = subject.config;
  formDialog({
    title: existing ? '고치기' : '새 기록',
    fields: [
      { name: 'title', label: label.title, required: true, maxlength: 100, value: existing?.title },
      { name: 'made_on', label: label.made_on, type: 'date', required: true, value: existing?.made_on ?? S.today },
      { name: 'rating', label: label.rating, type: 'rating', value: existing?.rating },
      { name: 'files', label: label.photo, type: 'files', accept: 'image/*', value: existing && filesOf('log_id', existing.id) },
      { name: 'process', label: label.process, type: 'textarea', value: existing?.process },
      { name: 'next_time', label: label.next_time, type: 'textarea', rows: 3, value: existing?.next_time },
    ],
    onSubmit: async ({ files, ...row }, progress) => {
      if (!existing) row.subject_id = subject.id;
      await savePost({ table: 'logs', fileKey: 'log_id', id: existing?.id, row, files, folder: 'owner', progress });
      await refresh('logs', 'files');
      toast('저장했어요');
    },
  });
}

async function erase(item) {
  if (!(await ask('이 기록을 지울까요? 사진도 함께 지워져요', '지우기'))) return;
  await deletePost('logs', 'log_id', item.id);
  await refresh('logs', 'files');
}

export function log(subject) {
  const label = subject.config;
  const list = S.logs.filter((l) => l.subject_id === subject.id)
    .sort((a, b) => b.made_on.localeCompare(a.made_on) || b.created_at.localeCompare(a.created_at));
  const card = (l) => h('article', { class: 'card' },
    fileList(filesOf('log_id', l.id)),
    h('div', { class: 'row' }, h('h2', {}, l.title), l.rating && h('span', { class: 'stars', role: 'img', 'aria-label': `${label.rating} ${l.rating}점` }, '★'.repeat(l.rating) + '☆'.repeat(5 - l.rating))),
    h('p', { class: 'soft' }, longDate(l.made_on)),
    l.process && h('p', { class: 'text' }, l.process),
    l.next_time && h('div', { class: 'next' }, h('strong', {}, label.next_time), h('p', { class: 'text' }, l.next_time)),
    h('div', { class: 'actions' }, btn('고치기', () => write(subject, l), 'small'), btn('지우기', () => erase(l), 'small')));
  return { body: [
    btn('새 기록', () => write(subject), 'main'),
    list.length ? h('div', { class: 'cards' }, list.map(card)) : h('p', { class: 'empty' }, label.empty),
  ] };
}
