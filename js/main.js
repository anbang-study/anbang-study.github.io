import * as api from './api.js';
import { S, load, canWrite } from './store.js';
import { h, btn, formDialog, toast } from './ui.js';
import { home, lattice, subjectWindow } from './home.js';
import { cert } from './cert.js';
import { paper } from './paper.js';
import { news } from './news.js';
import { exam } from './exam.js';
import { log } from './log.js';
import { daily } from './daily.js';
import { qa } from './qa.js';
import { inquiry } from './inquiry.js';
import { admin } from './admin.js';
import { today } from './logic.js';

const app = document.getElementById('app');
const KINDS = { cert, paper, news, exam, log, daily };

// 주소: 없음 = 첫 화면, #s/과목/files = 과목의 자료 페이지, #qa/질문, #inquiry = 문의, #admin = 관리, #login = 대문
const route = () => location.hash.slice(1).split('/');
function screen() {
  if (!S.me) return problem('내 정보를 찾지 못했어요. 로그아웃한 뒤 다시 가입해 주세요.');
  if (S.user && !canWrite()) return waiting();
  const [name, id, tab] = route();
  if (name === 'login' && !S.user) return gate();
  if (name === 'admin' && S.me.is_owner) return page({ title: '관리' }, admin());
  if (name === 'qa') return page({ title: 'Q&A', tagline: '막히면 묻고, 아는 사람이 답해요' }, qa());
  if (name === 'inquiry' && canWrite()) return page({ title: '문의', tagline: '안방에서 고칠 점이 보이면 남겨 주세요' }, inquiry());
  const subject = name === 's' && S.subjects.find((s) => s.id === id && KINDS[s.kind]);
  if (!subject) return [home(topbar()), foot()];
  const view = KINDS[subject.kind](subject, tab);
  return page({ title: subject.name, tagline: subject.tagline, tabs: view.tabs, subject, tab }, view.body);
}

function topbar(back) {
  const applied = S.me.is_owner ? S.people.filter((p) => p.status === 'waiting').length : 0;
  return h('header', { class: 'top' },
    back ? h('a', { class: 'brand', href: '#' }, '← 안방') : h('h1', { class: 'brand' }, '안방'),
    h('nav', {},
      h('a', { class: 'btn', href: '#qa' }, 'Q&A'),
      S.me.is_owner && h('a', { class: `btn ${applied ? 'alert' : ''}`, href: '#admin' }, applied ? `가입 신청 ${applied}` : '관리'),
      S.user ? btn(S.me.name, account) : h('a', { class: 'btn', href: '#login' }, '로그인')));
}
const foot = () => h('footer', {}, canWrite() ? ['고칠 점이 보이면 ', h('a', { href: '#inquiry' }, '문의하기')] : '구경하는 중이에요. 글은 멤버만 쓸 수 있어요');

function page({ title, tagline, tabs, subject, tab }, body) {
  return h('div', { class: 'page' },
    h('div', { class: 'band' }, topbar(true)),
    h('div', { class: 'eave' }),
    h('div', { class: 'room' },
      h('div', { class: 'wrap head' }, h('div', {}, h('h1', { class: 'board' }, title), tagline && h('p', {}, tagline)), subject && subjectWindow(subject)),
      tabs && h('nav', { class: 'wrap tabs', 'aria-label': `${title} 안의 페이지` }, tabs.map(([key, label]) =>
        h('a', { href: `#s/${subject.id}${key ? `/${key}` : ''}`, 'aria-current': (tab ?? '') === key ? 'page' : null }, label))),
      h('main', { class: 'wrap' }, body)),
    foot());
}

// 새 비밀번호는 가려져서 오타가 안 보이므로 두 번 받는다
const checkAgain = ({ password, again }) => { if (password !== again) throw new Error('비밀번호 두 칸이 서로 달라요'); };

function account() {
  const field = { type: 'password', required: true, minlength: 6, autocomplete: 'new-password' };
  formDialog({
    title: '내 계정', submit: '비밀번호 바꾸기',
    fields: [{ ...field, name: 'password', label: `${S.user.email}의 새 비밀번호` }, { ...field, name: 'again', label: '새 비밀번호 확인' }],
    onSubmit: async (values) => { checkAgain(values); await api.auth.changePassword(values.password); toast('비밀번호를 바꿨어요'); },
  });
  document.querySelector('dialog form .actions').prepend(btn('로그아웃', signOut));
}
async function signOut() {
  document.querySelectorAll('dialog').forEach((d) => d.close());
  await api.auth.signOut();
  await goHome();
}
async function goHome() {
  history.replaceState(null, '', location.pathname + location.search);
  await open();
}

// 대문: 로그인 전과 승인 전 ------------------------------------------------------------

const sideWindow = () => lattice({ cols: 4, lit: Array.from({ length: 24 }, (_, i) => i % 7 === 1 || i % 11 === 4) });
const doorway = (...kids) => h('div', { class: 'gate sky' }, h('div', { class: 'house' }, h('div', { class: 'roof' }),
  h('div', { class: 'wall' }, sideWindow(), h('main', { class: 'door' }, h('h1', {}, '안방'), kids), sideWindow()),
  h('div', { class: 'porch' })));
const problem = (text) => doorway(h('p', {}, text), btn('로그아웃', signOut));

let joining = false;
function gate() {
  const field = (name, label, props) => h('div', { class: 'field' }, h('label', { for: name }, label), h('input', { id: name, name, required: true, ...props }));
  const message = h('p', { class: 'problem', role: 'alert' });
  const send = h('button', { type: 'submit', class: 'btn main' }, joining ? '가입 신청' : '로그인');
  const form = h('form', { class: 'form', onsubmit: async (event) => {
    event.preventDefault();
    if (send.disabled) return;
    const values = Object.fromEntries(new FormData(form));
    send.disabled = true;
    message.textContent = '';
    try {
      if (joining) {
        checkAgain(values);
        await api.auth.signUp({ ...values, name: values.name.trim(), email: values.email.trim() });
      } else await api.auth.signIn({ ...values, email: values.email.trim() });
      joining = false;
      await goHome();
    } catch (error) {
      message.textContent = error.message;
      send.disabled = false;
    }
  } },
    joining && field('name', '이름', { maxlength: 20, autocomplete: 'name' }),
    field('email', '이메일', { type: 'email', autocomplete: 'username' }),
    field('password', '비밀번호', { type: 'password', minlength: 6, autocomplete: joining ? 'new-password' : 'current-password' }),
    joining && field('again', '비밀번호 확인', { type: 'password', minlength: 6, autocomplete: 'new-password' }),
    joining && h('small', { class: 'hint' }, '비밀번호는 6자 이상이에요. 확인 메일은 가지 않으니 주소를 한 번 더 봐 주세요. 올린 글은 로그인하지 않은 사람도 볼 수 있어요. 이름과 파일은 가려져요.'),
    message, h('div', { class: 'actions' }, send));
  const swap = (to, label) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(joining === to), onclick: () => { joining = to; render(); } }, label);
  return doorway(h('p', {}, '셋이 공부하는 곳'),
    h('div', { class: 'seg', role: 'tablist' }, swap(false, '로그인'), swap(true, '가입 신청')), form,
    h('a', { class: 'out', href: '#' }, '로그인 없이 구경하기'));
}

function waiting() {
  const refused = S.me.status === 'rejected';
  return doorway(
    h('p', { class: 'big' }, refused ? '지금은 들어올 수 없어요' : '승인을 기다리는 중'),
    h('p', {}, refused ? '승인이 거절됐거나 취소됐어요. 방 주인에게 물어봐 주세요.' : `${S.me.name}님의 신청이 들어갔어요. 방 주인이 승인하면 열려요.`),
    h('div', { class: 'actions' }, btn('다시 확인', open, 'main'), btn('로그아웃', signOut)));
}

// 그리기 ---------------------------------------------------------------------------

function render() {
  const key = document.activeElement?.dataset?.key;
  app.replaceChildren(...[screen()].flat());
  document.title = `${app.querySelector('.board')?.textContent ?? ''} 안방`.trim();
  if (key) app.querySelector(`[data-key="${key}"]`)?.focus();
}

let turn = 0;
async function open() {
  const mine = ++turn;
  try {
    await load();
    if (mine === turn) render();
  } catch (error) {
    if (mine !== turn) return;
    app.replaceChildren(doorway(h('p', {}, `열지 못했어요. ${error.message}`), h('div', { class: 'actions' }, btn('다시 열기', open, 'main'))));
  }
}

window.addEventListener('hashchange', async () => {
  await open();
  const [name, id] = route();
  const question = name === 'qa' && document.getElementById(`q-${id}`);
  if (question) question.scrollIntoView(); else scrollTo(0, 0);
});
document.addEventListener('render', render);
document.addEventListener('recheck', async () => {
  const before = S.me?.status;
  await load().catch(() => {});
  if (before === 'approved' && S.me?.status !== 'approved') {
    document.querySelectorAll('dialog').forEach((d) => d.close());
    render();
  }
});
// 열어 둔 채 날이 바뀌었으면, 다시 볼 때 새 날로 연다
const newDay = () => { if (S.me && S.today !== today()) open(); };
window.addEventListener('focus', newDay);
document.addEventListener('visibilitychange', newDay);
api.auth.onSignedOut(() => { if (S.user) open(); });
open();
