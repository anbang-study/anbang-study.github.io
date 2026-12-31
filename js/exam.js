import * as api from './api.js';
import { S, refresh, savePost, deletePost, filesOf, isMine, canDelete, nameOf } from './store.js';
import { h, btn, ask, failed, fileList, formDialog, toast } from './ui.js';
import { dday, ddayText, diffDays, longDate } from './logic.js';

const TABS = [['', '진도'], ['files', '스터디 자료']];
const checked = (unit, person) => S.unit_checks.some((c) => c.unit_id === unit.id && c.person === person.id);

// 안방에서도 쓴다
export const comingDates = () => S.exam_dates.filter((d) => d.day >= S.today);
export const dateList = (list) => h('ul', {}, list.map((d) => h('li', {}, h('span', {}, longDate(d.day)), h('span', {}, d.label), h('span', { class: 'soft' }, ddayText(diffDays(S.today, d.day))))));

async function toggle(unit, event) {
  const box = event.target;
  box.disabled = true;
  try {
    if (box.checked) await api.insert('unit_checks', { unit_id: unit.id });
    else await api.remove('unit_checks', { unit_id: unit.id, person: S.me.id });
    await refresh('unit_checks');
  } catch (error) {
    box.checked = !box.checked;
    box.disabled = false;
    failed(error);
  }
}

function progress() {
  const next = dday(S.exam_dates, S.today);
  const coming = comingDates().slice(0, 4);
  const others = S.members.filter((p) => p.id !== S.me.id);
  const bars = h('section', {}, h('h2', {}, '함께 보는 진도'),
    h('ul', { class: 'bars' }, S.members.map((p) => {
      const n = S.units.filter((u) => checked(u, p)).length;
      return h('li', {}, h('strong', {}, p.name), h('progress', { max: S.units.length || 1, value: n, 'aria-label': `${p.name} 진도` }), h('span', {}, `${n}/${S.units.length}`));
    })), h('div', { class: 'actions' }, h('a', { class: 'btn', href: '#sarang/quiz/linux/exam' }, '모의고사 보기'), h('a', { class: 'btn', href: '#sarang/quiz/linux' }, '문제 풀기')));
  const dates = h('section', {}, h('h2', {}, '다가오는 일정'), next
    ? h('div', { class: 'dates' }, h('p', { class: 'count' }, h('b', {}, ddayText(next.left)), h('span', {}, next.label)),
      dateList(coming))
    : h('p', { class: 'empty' }, '남은 일정이 없어요'));
  const stages = [1, 2].map((stage) => {
    const units = S.units.filter((u) => u.stage === stage);
    const sections = [...new Set(units.map((u) => u.section))];
    return units.length > 0 && h('section', {}, h('h2', {}, `${stage}차`), sections.map((name) => [
      name && h('h3', { class: 'sub' }, name),
      h('ul', { class: 'units' }, units.filter((u) => u.section === name).map((u) => h('li', {},
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: checked(u, S.me), 'data-key': `unit-${u.id}`, onchange: (e) => toggle(u, e) }), h('span', {}, u.title)),
        h('span', { class: 'soft' }, others.filter((p) => checked(u, p)).map((p) => p.name).join(', ')))))]));
  });
  return [h('div', { class: 'duo' }, dates, bars), stages];
}

// 스터디 자료 ------------------------------------------------------------------------

function write(existing) {
  formDialog({
    title: existing ? '자료 고치기' : '스터디 자료 올리기', submit: existing ? '저장' : '올리기',
    fields: [
      { name: 'title', label: '제목', required: true, maxlength: 100, value: existing?.title },
      { name: 'used_on', label: '스터디 날짜', type: 'date', required: true, value: existing?.used_on ?? S.today },
      { name: 'files', label: 'PPT나 파일', type: 'files', value: existing && filesOf('material_id', existing.id) },
    ],
    onSubmit: async ({ files, ...row }, progressText) => {
      if (!files.add.length && !files.kept.length) throw new Error('파일을 하나 이상 골라 주세요');
      await savePost({ table: 'materials', fileKey: 'material_id', id: existing?.id, row, files, progress: progressText });
      await refresh('materials', 'files');
      toast('올렸어요');
    },
  });
}
function note(material, existing) {
  formDialog({
    title: existing ? '메모 고치기' : '메모 추가',
    fields: [{ name: 'body', label: '메모', type: 'textarea', required: true, value: existing?.body }],
    onSubmit: async ({ body }) => {
      if (existing) await api.update('material_notes', { id: existing.id }, { body });
      else await api.insert('material_notes', { material_id: material.id, body });
      await refresh('material_notes');
    },
  });
}
async function eraseNote(n) {
  if (!(await ask('이 메모를 지울까요?', '지우기'))) return;
  await api.remove('material_notes', { id: n.id });
  await refresh('material_notes');
}
async function erase(m) {
  if (!(await ask('이 자료를 지울까요? 파일과 메모도 함께 지워져요', '지우기'))) return;
  await deletePost('materials', 'material_id', m.id);
  await refresh('materials', 'material_notes', 'files');
}

function materials() {
  const list = [...S.materials].sort((a, b) => b.used_on.localeCompare(a.used_on) || b.created_at.localeCompare(a.created_at));
  return [
    btn('스터디 자료 올리기', () => write(), 'main'),
    list.length ? list.map((m) => h('section', { class: 'card' },
      h('div', { class: 'row' }, h('div', {}, h('h2', {}, m.title), h('p', { class: 'soft' }, `${longDate(m.used_on)}, ${nameOf(m.author)}`)),
        h('div', { class: 'actions' }, isMine(m) && btn('고치기', () => write(m), 'small'), canDelete(m) && btn('지우기', () => erase(m), 'small'))),
      fileList(filesOf('material_id', m.id)),
      h('ul', { class: 'notes' }, S.material_notes.filter((n) => n.material_id === m.id).map((n) => h('li', {},
        h('strong', {}, nameOf(n.author)), h('p', { class: 'text' }, n.body),
        h('div', { class: 'actions' }, isMine(n) && btn('고치기', () => note(m, n), 'small'), canDelete(n) && btn('지우기', () => eraseNote(n), 'small'))))),
      btn('메모 추가', () => note(m), 'small'))) : h('p', { class: 'empty' }, '아직 올린 자료가 없어요'),
  ];
}

export const exam = (subject, tab) => ({ tabs: TABS, body: tab === 'files' ? materials() : progress() });
