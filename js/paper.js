import * as api from './api.js';
import { S, refresh, savePost, deletePost, filesOf, isMine, canDelete, canWrite, nameOf } from './store.js';
import { h, btn, ask, failed, fileList, formDialog, linkTo, toast } from './ui.js';
import { longDate } from './logic.js';

const TABS = [['', '회독'], ['files', '발표 자료']];
const ROUNDS = ['r1', 'r2', 'r3'];

const readOf = (paperId, personId) =>
  S.paper_reads.find((r) => r.paper_id === paperId && r.person === personId) ?? { r1: false, r2: false, r3: false, memo: '' };

async function save(paperId, patch) {
  const { r1, r2, r3, memo } = { ...readOf(paperId, S.me.id), ...patch };
  await api.upsert('paper_reads', { paper_id: paperId, r1, r2, r3, memo }, 'paper_id,person');
  await refresh('paper_reads');
}

function reads() {
  if (!S.papers.length) return h('p', { class: 'empty' }, '아직 논문이 없어요');
  return S.papers.map((p) => h('section', { class: 'card' },
    h('div', { class: 'row' }, h('h2', {}, p.title), linkTo(p.link, '논문 열기')),
    h('ul', { class: 'reads' }, S.members.map((person) => {
      const read = readOf(p.id, person.id);
      const me = person.id === S.me.id;
      const memo = me
        ? h('input', { value: read.memo, maxlength: 200, placeholder: '한 줄 메모', 'aria-label': `${p.title} 한 줄 메모`, 'data-key': `memo-${p.id}`,
          onchange: async (e) => { try { await save(p.id, { memo: e.target.value.trim() }); toast('메모를 저장했어요'); } catch (error) { failed(error); } } })
        : h('span', { class: 'text' }, read.memo);
      return h('li', {}, h('strong', {}, person.name),
        h('span', { class: 'rounds' }, ROUNDS.map((key, i) => !me ? h('span', { class: read[key] ? 'mark on' : 'mark' }, `${i + 1}회독${read[key] ? ' 완료' : ''}`) : h('label', { class: 'check' },
          h('input', { type: 'checkbox', checked: read[key], 'data-key': `${key}-${p.id}`,
            onchange: async (e) => { try { await save(p.id, { [key]: e.target.checked }); } catch (error) { e.target.checked = !e.target.checked; failed(error); } } }),
          h('span', {}, `${i + 1}회독`)))),
        memo);
    }))));
}

function write(existing) {
  formDialog({
    title: existing ? '발표 자료 고치기' : '발표 자료 올리기', submit: existing ? '저장' : '올리기',
    fields: [
      { name: 'paper_id', label: '논문', type: 'select', required: true, value: existing?.paper_id ?? S.papers[0].id, options: S.papers.map((p) => [p.id, p.title]) },
      { name: 'title', label: '제목', required: true, maxlength: 100, value: existing?.title },
      { name: 'talk_on', label: '발표일', type: 'date', required: true, value: existing?.talk_on ?? S.today },
      { name: 'files', label: '파일', type: 'files', value: existing && filesOf('talk_id', existing.id) },
      { name: 'note', label: '설명', type: 'textarea', value: existing?.note },
    ],
    onSubmit: async ({ files, ...row }, progress) => {
      if (!files.add.length && !files.kept.length) throw new Error('발표 파일을 하나 이상 골라 주세요');
      await savePost({ table: 'talks', fileKey: 'talk_id', id: existing?.id, row, files, progress });
      await refresh('talks', 'files');
      toast('올렸어요');
    },
  });
}

async function erase(talk) {
  if (!(await ask('이 발표 자료를 지울까요? 파일도 함께 지워져요', '지우기'))) return;
  await deletePost('talks', 'talk_id', talk.id);
  await refresh('talks', 'files');
}

function talks() {
  const card = (t) => h('article', { class: 'card' },
    h('h3', {}, t.title), h('p', { class: 'soft' }, `${nameOf(t.author)} 발표, ${longDate(t.talk_on)}`),
    t.note && h('p', { class: 'text' }, t.note), fileList(filesOf('talk_id', t.id)),
    h('div', { class: 'actions' }, isMine(t) && btn('고치기', () => write(t), 'small'), canDelete(t) && btn('지우기', () => erase(t), 'small')));
  return [
    canWrite() && S.papers.length > 0 && btn('발표 자료 올리기', () => write(), 'main'),
    S.papers.map((p) => {
      const list = S.talks.filter((t) => t.paper_id === p.id).sort((a, b) => b.talk_on.localeCompare(a.talk_on));
      return h('section', {}, h('h2', {}, p.title), list.length ? h('div', { class: 'cards' }, list.map(card)) : h('p', { class: 'empty' }, '아직 올린 자료가 없어요'));
    }),
  ];
}

export const paper = (subject, tab) => ({ tabs: TABS, body: tab === 'files' ? talks() : reads() });
