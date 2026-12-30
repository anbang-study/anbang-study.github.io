// 나만 쓰는 기록. 칸 이름은 공개된 코드에 두지 않고 데이터베이스의 과목 설정에서 읽는다.
// 공개한 과목(open)은 이름, 날짜, 새로 올린 사진, 한줄평을 누구나 보고 나머지는 나만 본다.
import * as api from './api.js';
import { S, refresh, savePost, deletePost, filesOf } from './store.js';
import { h, btn, ask, fileList, formDialog, toast } from './ui.js';
import { longDate } from './logic.js';
import { redraw } from './photo.js';

const isOpen = (photo) => photo.path.startsWith('open/');

// 누구나 보는 사진은 새로 그려서 올린다. 예전에 나만 보게 올린 사진도 저장할 때 함께 옮긴다
async function toOpen({ add, remove, kept }) {
  const old = kept.filter((f) => !isOpen(f));
  const clean = [];
  for (const f of old) clean.push(await redraw(new File([await (await fetch(await api.fileUrl(f.path))).blob()], f.name)));
  for (const file of add) clean.push(await redraw(file));
  return { add: clean, remove: [...remove, ...old] };
}

function write(subject, existing) {
  const [label, open] = [subject.config, subject.open];
  const photos = { name: 'files', label: label.photo, type: 'files', accept: 'image/*', value: existing && filesOf('log_id', existing.id) };
  formDialog({
    title: existing ? '고치기' : '새 기록',
    fields: [
      { name: 'title', label: label.title, required: true, maxlength: 100, value: existing?.title },
      { name: 'made_on', label: label.made_on, type: 'date', required: true, value: existing?.made_on ?? S.today },
      ...(open ? [
        { ...photos, hint: '위 두 칸과 함께 누구나 볼 수 있어요. 사진에 남은 위치 정보는 지우고 올려요' },
        { name: 'review', label: '한줄평', maxlength: 100, value: existing?.review, hint: '누구나 볼 수 있어요. 아래 칸부터는 나만 봐요' },
      ] : []),
      { name: 'rating', label: label.rating, type: 'rating', value: existing?.rating },
      ...(open ? [] : [photos]),
      { name: 'process', label: label.process, type: 'textarea', value: existing?.process },
      { name: 'next_time', label: label.next_time, type: 'textarea', rows: 3, value: existing?.next_time },
    ],
    onSubmit: async ({ files, ...row }, progress) => {
      if (!existing) row.subject_id = subject.id;
      await savePost({ table: 'logs', fileKey: 'log_id', id: existing?.id, row, files: open ? await toOpen(files) : files, folder: open ? 'open' : 'owner', progress });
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

// 이 기록이 다른 사람에게 어떻게 보이는지. 손님에게 줄 것을 고르는 데이터베이스의 조건과 같다
function shown(item, label) {
  const photos = filesOf('log_id', item.id);
  if (photos.some((f) => !isOpen(f))) return '사진은 아직 나만 보여요. 고치기에서 저장을 누르면 누구나 볼 수 있어요';
  return photos.length || item.review ? `누구나 볼 수 있어요. ${label.rating}과 메모는 나만 봐요` : '나만 보여요. 사진이나 한줄평을 넣으면 누구나 볼 수 있어요';
}

export function log(subject) {
  const label = subject.config;
  const list = S.logs.filter((l) => l.subject_id === subject.id)
    .sort((a, b) => b.made_on.localeCompare(a.made_on) || b.created_at.localeCompare(a.created_at));
  const card = (l) => h('article', { class: 'card' },
    fileList(filesOf('log_id', l.id)),
    h('div', { class: 'row' }, h('h2', {}, l.title), l.rating && h('span', { class: 'stars', role: 'img', 'aria-label': `${label.rating} ${l.rating}점` }, '★'.repeat(l.rating) + '☆'.repeat(5 - l.rating))),
    h('p', { class: 'soft' }, longDate(l.made_on)),
    l.review && h('p', { class: 'review' }, l.review),
    l.process && h('p', { class: 'text' }, l.process),
    l.next_time && h('div', { class: 'next' }, h('strong', {}, label.next_time), h('p', { class: 'text' }, l.next_time)),
    subject.open && h('p', { class: 'soft shown' }, shown(l, label)),
    h('div', { class: 'actions' }, btn('고치기', () => write(subject, l), 'small'), btn('지우기', () => erase(l), 'small')));
  return { body: [
    btn('새 기록', () => write(subject), 'main'),
    list.length ? h('div', { class: 'cards' }, list.map(card)) : h('p', { class: 'empty' }, label.empty),
  ] };
}

// 다른 사람이 보는 모습. 데이터베이스가 공개한 것만 골라 준다
export const shelf = ({ items }) => ({ body: items.length
  ? h('div', { class: 'cards gallery' }, items.map((i) => h('article', { class: 'card' },
    fileList(i.photos.map((path) => ({ path, name: `${i.title} 사진`, mime: 'image/jpeg' }))),
    h('h2', {}, i.title), h('p', { class: 'soft' }, longDate(i.made_on)), i.review && h('p', { class: 'review' }, i.review))))
  : h('p', { class: 'empty' }, '아직 걸어 둔 것이 없어요') });
