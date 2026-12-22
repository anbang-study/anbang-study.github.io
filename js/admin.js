import * as api from './api.js';
import { S, refresh, backup } from './store.js';
import { h, btn, ask, formDialog, linkTo, linkValue, toast } from './ui.js';
import { cycles, kstDate, longDate, nextCycleStart, shortDate } from './logic.js';

// 승인 -----------------------------------------------------------------------------

const STATUS = { waiting: '신청함', approved: '승인됨', rejected: '막힘' };

function applicants() {
  const list = () => h('ul', { class: 'lines' }, h('li', { class: 'soft' }, '불러오는 중…'));
  const waiting = list();
  const others = list();
  const set = async (p, status) => {
    if (status === 'rejected' && p.status === 'approved' && !(await ask(`${p.name}님의 승인을 취소할까요? 바로 못 보게 되고 올린 글은 남아요`, '승인 취소'))) return;
    await api.rpc('set_status', { target: p.id, new_status: status });
    toast(status === 'approved' ? `${p.name}님을 승인했어요` : '처리했어요');
    window.dispatchEvent(new Event('hashchange'));
  };
  const row = (p) => h('li', {},
    h('div', {}, h('strong', {}, p.name), h('span', { class: 'soft' }, ` ${p.email}, ${shortDate(kstDate(p.created_at))} 가입`)),
    h('span', { class: 'actions' }, p.is_owner ? h('span', { class: 'soft' }, '나') : [
      h('span', { class: 'soft' }, STATUS[p.status]),
      p.status !== 'approved' && btn('승인', () => set(p, 'approved'), 'small main'),
      p.status !== 'rejected' && btn(p.status === 'approved' ? '승인 취소' : '거절', () => set(p, 'rejected'), 'small')]));
  api.rpc('applicants').then((people) => {
    const applied = people.filter((p) => p.status === 'waiting');
    waiting.replaceChildren(...(applied.length ? applied.map(row) : [h('li', { class: 'soft' }, '지금은 기다리는 신청이 없어요')]));
    others.replaceChildren(...people.filter((p) => p.status !== 'waiting').map(row));
  }, (error) => [waiting, others].forEach((ul) => ul.replaceChildren(h('li', {}, error.message))));
  return [
    h('section', {}, h('h2', {}, '가입 신청'), h('p', { class: 'soft' }, '이메일이 본인 것인지 자동으로 확인되지 않아요. 승인하기 전에 신청했는지 직접 물어보세요.'), waiting),
    h('section', {}, h('h2', {}, '멤버'), others),
  ];
}

// 목록 고치기 -------------------------------------------------------------------------

function editable({ title, table, fields, show, warn, tidy = (v) => v }) {
  const nextPosition = Math.max(0, ...S[table].map((r) => r.position ?? 0)) + 1;
  const open = (row) => formDialog({
    title: row ? '고치기' : '추가',
    fields: fields().map((f) => ({ ...f, value: row ? row[f.name] : f.name === 'position' ? nextPosition : f.value })),
    onSubmit: async (values) => {
      const data = tidy(values);
      if (row) await api.update(table, { id: row.id }, data); else await api.insert(table, data);
      await refresh(table);
    },
  });
  const erase = async (row) => {
    if (!(await ask(warn, '지우기'))) return;
    await api.remove(table, { id: row.id });
    await refresh(table);
  };
  return h('section', {}, h('div', { class: 'row' }, h('h2', {}, title), btn('추가', () => open(), 'small')),
    h('ul', { class: 'lines' }, S[table].map((row) => h('li', {}, h('div', {}, show(row)),
      h('span', { class: 'actions' }, btn('고치기', () => open(row), 'small'), btn('지우기', () => erase(row), 'small'))))));
}
const position = { name: 'position', label: '순서', type: 'number', min: 0, required: true };

// 인증 기간 ---------------------------------------------------------------------------

function period() {
  const now = cycles(S.cert_periods, S.today)[0];
  const rules = [...S.cert_periods].sort((a, b) => a.starts_on.localeCompare(b.starts_on));
  const current = rules.filter((r) => r.starts_on <= S.today).at(-1);
  const future = rules.find((r) => r.starts_on > S.today);
  const change = () => formDialog({
    title: '인증 기간 바꾸기',
    fields: [{ name: 'days', label: '한 회차를 며칠로 할까요', type: 'number', min: 1, max: 60, required: true, value: (future ?? current).days,
      hint: `${longDate(nextCycleStart(S.cert_periods, S.today))}에 시작하는 회차부터 바뀌어요` }],
    onSubmit: async ({ days }) => {
      if (future) await api.update('cert_periods', { id: future.id }, { days });
      else await api.insert('cert_periods', { starts_on: nextCycleStart(S.cert_periods, S.today), days });
      await refresh('cert_periods');
    },
  });
  return h('section', {}, h('div', { class: 'row' }, h('h2', {}, '인증 기간'), btn('바꾸기', change, 'small')),
    h('p', {}, `지금은 ${current.days}일마다 한 회차예요. 이번 회차는 ${longDate(now.end)}까지예요.`),
    future && h('p', {}, `${longDate(future.starts_on)}부터 ${future.days}일로 바뀌어요.`));
}

async function download() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(await backup(), null, 2)], { type: 'application/json' }));
  h('a', { href: url, download: `anbang-${S.today}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export const admin = () => [
  applicants(),
  editable({
    title: '논문', table: 'papers', warn: '이 논문을 지울까요? 회독 기록도 함께 지워져요. 발표 자료가 있으면 지울 수 없어요',
    fields: () => [{ name: 'title', label: '제목', required: true }, { name: 'link', label: '링크', placeholder: 'https://' }, position],
    show: (p) => [p.title, ' ', linkTo(p.link)], tidy: (v) => ({ ...v, link: linkValue(v.link) }),
  }),
  period(),
  editable({
    title: '일정과 시험 날짜', table: 'exam_dates', warn: '이 일정을 지울까요?',
    fields: () => [{ name: 'day', label: '날짜', type: 'date', required: true, value: S.today }, { name: 'label', label: '이름', required: true }],
    show: (d) => [h('span', { class: 'soft' }, d.day.replaceAll('-', '.')), ` ${d.label}`],
  }),
  editable({
    title: '시사상식 항목', table: 'news_categories', warn: '이 항목을 지울까요? 글은 남고 항목 없음이 돼요',
    fields: () => [{ name: 'name', label: '이름', required: true }, position], show: (c) => c.name,
  }),
  editable({
    title: '시험 단원', table: 'units', warn: '이 단원을 지울까요? 세 사람의 체크도 함께 지워져요',
    fields: () => [{ name: 'stage', label: '차수', type: 'select', required: true, value: '1', options: [['1', '1차'], ['2', '2차']] },
      { name: 'section', label: '과목' }, { name: 'title', label: '단원', required: true }, position],
    show: (u) => [h('span', { class: 'soft' }, `${u.stage}차 `), u.title], tidy: (v) => ({ ...v, stage: Number(v.stage) }),
  }),
  h('section', {}, h('div', { class: 'row' }, h('h2', {}, '전체 기록 내려받기'), btn('내려받기', download, 'small')),
    h('p', { class: 'soft' }, '자동 백업이 없으니 가끔 받아 두세요. 글과 체크가 모두 들어가고, 올린 파일은 이름만 들어가요.')),
];
