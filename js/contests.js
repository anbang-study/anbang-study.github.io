// 공모전과 대회 일정. 누구나 보고 멤버가 함께 고친다.
import * as api from './api.js';
import { S, canWrite, refresh } from './store.js';
import { h, btn, ask, formDialog, linkTo, linkValue, toast } from './ui.js';
import { ddayText, diffDays, longDate } from './logic.js';

const FIELDS = ['개발', 'AI·데이터', '보안', '아이디어', '디자인', '글·영상', '기타'];
let field = '';

function write(old) {
  formDialog({
    title: old ? '일정 고치기' : '대회 추가',
    fields: [
      { name: 'title', label: '이름', required: true, maxlength: 100, value: old?.title },
      { name: 'ends_on', label: '접수 마감', type: 'date', required: true, value: old?.ends_on },
      { name: 'field', label: '분야', type: 'select', required: true, value: old?.field || FIELDS[0], options: FIELDS.map((f) => [f, f]) },
      { name: 'host', label: '여는 곳', maxlength: 60, value: old?.host },
      { name: 'link', label: '안내 주소', maxlength: 500, value: old?.link, placeholder: 'https://' },
      { name: 'note', label: '한마디', maxlength: 300, value: old?.note, hint: '참가 조건이나 상금처럼 알아 두면 좋은 것. 여기 적은 것은 누구나 볼 수 있어요' },
    ],
    onSubmit: async (values) => {
      const row = { ...values, link: linkValue(values.link) };
      if (old) await api.update('contests', { id: old.id }, row); else await api.insert('contests', row);
      await refresh('contests');
      toast('저장했어요');
    },
  });
}
async function erase(contest) {
  if (!(await ask(`${contest.title} 일정을 지울까요?`, '지우기'))) return;
  await api.remove('contests', { id: contest.id });
  await refresh('contests');
}

export function contests() {
  const open = S.contests.filter((c) => c.ends_on >= S.today);
  const over = S.contests.filter((c) => c.ends_on < S.today).reverse();
  const used = FIELDS.filter((f) => open.some((c) => c.field === f));
  if (!used.includes(field)) field = '';
  const card = (c) => {
    const left = diffDays(S.today, c.ends_on);
    return h('article', { class: 'entry' },
      h('div', { class: 'row' }, h('span', { class: 'badge' }, c.field || '기타'), left >= 0 && h('span', { class: `badge ${left <= 7 ? 'missed' : 'done'}` }, ddayText(left))),
      h('h3', {}, c.title), h('p', { class: 'soft' }, [c.host, `${longDate(c.ends_on)} 마감`].filter(Boolean).join(', ')), c.note && h('p', { class: 'text' }, c.note), linkTo(c.link, '안내 보기'),
      canWrite() && h('div', { class: 'actions' }, btn('고치기', () => write(c), 'small'), btn('지우기', () => erase(c), 'small')));
  };
  const chip = (key, label) => h('button', { type: 'button', 'aria-pressed': String(field === key), onclick: () => { field = key; document.dispatchEvent(new Event('render')); }, 'data-key': `field-${key}` }, label);
  const list = open.filter((c) => !field || c.field === field);
  return {
    title: '공모전과 대회', tagline: '마감이 가까운 것부터 보여요',
    body: [
      h('div', { class: 'row' }, used.length > 1 ? h('div', { class: 'seg', role: 'group', 'aria-label': '분야' }, chip('', '전체'), used.map((f) => chip(f, f))) : h('p', {}, '접수하기 전에 안내 주소에서 날짜와 조건을 꼭 확인하세요'), canWrite() && btn('대회 추가', () => write(), 'main')),
      list.length ? h('div', { class: 'cards' }, list.map(card)) : h('p', { class: 'empty' }, '지금 접수 중인 대회가 없어요'),
      over.length > 0 && h('details', {}, h('summary', {}, `마감된 대회 ${over.length}개`), h('div', { class: 'cards' }, over.map(card))),
    ],
  };
}
