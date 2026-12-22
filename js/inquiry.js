import * as api from './api.js';
import { S, refresh, savePost, deletePost, filesOf, isMine, canDelete, nameOf } from './store.js';
import { h, btn, ask, fileList, formDialog, toast } from './ui.js';
import { kstDate, longDate } from './logic.js';

const STATUS = { new: '새 문의', checking: '확인 중', done: '완료' };

function write(existing) {
  formDialog({
    title: existing ? '문의 고치기' : '문의 남기기', submit: existing ? '저장' : '보내기',
    fields: [
      { name: 'body', label: '어디를 어떻게 고치면 좋을까요', type: 'textarea', required: true, value: existing?.body },
      { name: 'files', label: '화면 캡처나 파일', type: 'files', value: existing && filesOf('inquiry_id', existing.id) },
    ],
    onSubmit: async ({ files, body }, progress) => {
      await savePost({ table: 'inquiries', fileKey: 'inquiry_id', id: existing?.id, row: { body }, files, progress });
      await refresh('inquiries', 'files');
      toast('남겼어요');
    },
  });
}

function reply(item) {
  formDialog({
    title: '답하기',
    fields: [
      { name: 'status', label: '상태', type: 'select', required: true, value: item.status, options: Object.entries(STATUS) },
      { name: 'reply', label: '답', type: 'textarea', value: item.reply },
    ],
    onSubmit: async ({ status, reply: text }) => {
      await api.rpc('reply_inquiry', { target: item.id, new_status: status, new_reply: text });
      await refresh('inquiries');
    },
  });
}

async function erase(item) {
  if (!(await ask('이 문의를 지울까요? 답과 파일도 함께 지워져요', '지우기'))) return;
  await deletePost('inquiries', 'inquiry_id', item.id);
  await refresh('inquiries', 'files');
}

const card = (item) => h('article', { class: 'card' },
  h('div', { class: 'row' }, h('p', { class: 'soft' }, `${nameOf(item.author)} · ${longDate(kstDate(item.created_at))}`), h('span', { class: `badge ${item.status}` }, STATUS[item.status])),
  h('p', { class: 'text' }, item.body), fileList(filesOf('inquiry_id', item.id)),
  item.reply && h('div', { class: 'next' }, h('strong', {}, '답'), h('p', { class: 'text' }, item.reply)),
  h('div', { class: 'actions' },
    S.me.is_owner && btn('답하기', () => reply(item), 'small main'),
    isMine(item) && btn('고치기', () => write(item), 'small'), canDelete(item) && btn('지우기', () => erase(item), 'small')));

export const inquiry = () => [
  btn('문의 남기기', () => write(), 'main'),
  S.inquiries.length ? h('div', { class: 'cards' }, [...S.inquiries].reverse().map(card)) : h('p', { class: 'empty' }, '아직 문의가 없어요'),
];
