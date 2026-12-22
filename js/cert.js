import * as api from './api.js';
import { S, refresh, savePost, deletePost, filesOf, isMine, canDelete } from './store.js';
import { h, btn, ask, fileList, formDialog, linkTo, linkValue, showDialog, toast } from './ui.js';
import { certState, cycles, diffDays, shortDate } from './logic.js';

const LABEL = { done: '완료', posted: '올림', before: '올리기 전', missed: '미제출', none: '대상 아님' };
const span = (c) => `${shortDate(c.start)} ~ ${shortDate(c.end)}`;
const badge = (state) => h('span', { class: `badge ${state}` }, LABEL[state]);

function write(existing) {
  formDialog({
    title: existing ? '다시 인증' : '인증 올리기', submit: '인증하기',
    fields: [
      { name: 'summary', label: '무엇을 했나요', required: true, maxlength: 200, value: existing?.summary, placeholder: '예: 포인터 예제 5개' },
      { name: 'files', label: '사진이나 파일', type: 'files', value: existing && filesOf('cert_id', existing.id) },
      { name: 'link', label: '링크', value: existing?.link, placeholder: 'https://' },
    ],
    onSubmit: async ({ summary, files, link }, progress) => {
      const row = { summary, link: linkValue(link), done: true };
      if (!files.add.length && !files.kept.length && !row.link) throw new Error('사진, 파일, 링크 가운데 하나는 넣어 주세요');
      await savePost({ table: 'certs', fileKey: 'cert_id', id: existing?.id, row, files, progress });
      await refresh('certs', 'files');
      toast('인증했어요');
    },
  });
}

async function mark(cert, done) {
  await api.update('certs', { id: cert.id }, { done });
  await refresh('certs');
}
async function erase(cert, after = () => {}) {
  if (!(await ask('이 인증을 지울까요? 파일도 함께 지워져요', '지우기'))) return;
  await deletePost('certs', 'cert_id', cert.id);
  after();
  await refresh('certs', 'files');
}

const evidence = (cert) => [h('p', { class: 'text' }, cert.summary), linkTo(cert.link), fileList(filesOf('cert_id', cert.id))];

function buttons(cert, after) {
  return h('div', { class: 'actions' },
    isMine(cert) && [
      btn('다시 인증', () => { after?.(); write(cert); }, 'small'),
      cert.done ? btn('완료 취소', async () => { await mark(cert, false); after?.(); }, 'small') : btn('완료', async () => { await mark(cert, true); after?.(); }, 'small main'),
    ],
    canDelete(cert) && btn('지우기', () => erase(cert, after), 'small'));
}

export function cert() {
  const all = cycles(S.cert_periods, S.today);
  const [now, ...past] = all;
  const of = (person, cycle) => S.certs.find((c) => c.author === person.id && c.cycle_start === cycle.start);
  const people = S.people.filter((p) => p.approved_at);
  if (!now) return { body: h('p', { class: 'empty' }, '아직 시작한 회차가 없어요') };

  const left = diffDays(S.today, now.end);
  const cards = h('div', { class: 'trio' }, S.members.map((p) => {
    const c = of(p, now);
    return h('article', { class: 'card' },
      h('div', { class: 'row' }, h('h3', {}, p.name), badge(certState(c, now, p, S.today))),
      c ? [evidence(c), buttons(c)] : p.id === S.me.id && btn('인증 올리기', () => write(), 'main', { 'data-key': 'write' }));
  }));

  const detail = (p, cycle, c) => {
    const dialog = showDialog(`${p.name}, ${span(cycle)}`, h('div', { class: 'detail' }, badge(certState(c, cycle, p, S.today)), evidence(c), buttons(c, () => dialog.close())));
  };
  const table = past.length > 0 && h('div', { class: 'scroll' }, h('table', { class: 'grid' },
    h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, '회차'), people.map((p) => h('th', { scope: 'col' }, p.name)))),
    h('tbody', {}, past.map((cycle) => h('tr', {}, h('th', { scope: 'row' }, span(cycle)), people.map((p) => {
      const c = of(p, cycle);
      const state = certState(c, cycle, p, S.today);
      return h('td', {}, c ? h('button', { type: 'button', class: 'cell', 'aria-label': `${p.name} ${span(cycle)} ${LABEL[state]}, 자세히`, onclick: () => detail(p, cycle, c) }, badge(state)) : badge(state));
    }))))));

  return { body: [
    h('section', {}, h('div', { class: 'row' }, h('h2', {}, `이번 회차 ${span(now)}`), h('span', { class: 'soft' }, left ? `${left}일 남음` : '오늘까지')), cards),
    h('section', {}, h('h2', {}, '지난 회차'), table || h('p', { class: 'empty' }, '회차가 끝나면 여기에 쌓여요')),
  ] };
}
