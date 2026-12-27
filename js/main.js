import * as api from './api.js';
import { S, load, canWrite, at } from './store.js';
import { h, btn, formDialog, toast } from './ui.js';
import { home, room, lattice, subjectWindow } from './home.js';
import { cert } from './cert.js';
import { paper } from './paper.js';
import { news } from './news.js';
import { exam } from './exam.js';
import { log } from './log.js';
import { daily } from './daily.js';
import { qa } from './qa.js';
import { inquiry } from './inquiry.js';
import { admin, applicants } from './admin.js';
import { isEvening, today } from './logic.js';

const app = document.getElementById('app');
const KINDS = { cert, paper, news, exam, log, daily };

// 주소: 없음 = 안방, #geonneon = 건넌방, #sarang = 사랑방, #gol = 골방, #haengrang/admin = 행랑방의 관리
// #s/과목/files = 과목의 자료 페이지, #qa/질문. 앞에 sarang/이 붙으면 손님이 보는 모습이다
const visiting = () => /^#sarang(\/|$)/.test(location.hash);
const route = () => location.hash.replace(/^#(sarang(\/|$))?/, '').split('/');
const link = (href, label, cls = '') => h('a', { class: `btn ${cls}`, href }, label);
const ROOMS = { geonneon: '건넌방', sarang: '사랑방', gol: '골방' };

function screen() {
  if (!S.me) return problem('내 정보를 찾지 못했어요. 로그아웃한 뒤 다시 가입해 주세요.');
  if (S.user && S.account.status !== 'approved') return waiting();
  const [name, id, tab] = route();
  const study = canWrite() ? 'geonneon' : 'sarang';
  const subject = name === 's' && S.subjects.find((s) => s.id === id && KINDS[s.kind]);
  if (subject) {
    const view = KINDS[subject.kind](subject, tab);
    return page({ up: subject.secret ? 'gol' : study, title: subject.name, tagline: subject.tagline, tabs: view.tabs, base: at(`s/${id}`), subject, tab: view.tab ?? tab }, view.body);
  }
  if (name === 'qa') return page({ up: study, title: 'Q&A', tagline: '막히면 묻고, 아는 사람이 답해요' }, qa());
  if (visiting()) return [room(topbar(''), '사랑방', S.user ? '손님에게 이렇게 보여요. 이름과 파일은 가려져요' : '함께 공부한 기록을 구경하는 방이에요. 이름과 파일은 가려 두었어요'), foot()];
  if (name === 'geonneon') return canWrite() ? [room(topbar(''), '건넌방', '셋이 함께 공부하는 방이에요'), foot()]
    : doorway('건넌방', h('p', {}, '멤버만 들어올 수 있어요. 공부 글과 진도는 사랑방에서 볼 수 있어요.'), h('div', { class: 'actions' }, link('#sarang', '사랑방 구경하기', 'main'), link('#haengrang', '로그인'), link('#', '안방으로')));
  if (name === 'gol') return S.me.is_owner ? [room(topbar(''), '골방', '나만 들어오는 방이에요'), foot()]
    : doorway('골방', h('p', {}, '잠겨 있어요. 방 주인만 들어갈 수 있어요.'), h('div', { class: 'actions' }, link('#', '안방으로', 'main')));
  if (name === 'haengrang') return canWrite() ? service(id) : gate();
  return [home(topbar()), foot()];
}

// 행랑방: 두 사람에게는 문의만, 나에게는 가입 신청과 관리도 보인다
function service(tab) {
  const rooms = [['', '문의', inquiry], ...(S.me.is_owner ? [['people', '가입 신청', applicants], ['admin', '관리', admin]] : [])];
  const [key, , body] = rooms.find(([name]) => name === tab) ?? rooms[0];
  return page({ up: '', title: '행랑방', tagline: !key && '안방에서 고칠 점이 보이면 남겨 주세요', tabs: rooms.length > 1 && rooms, base: '#haengrang', tab: key }, body());
}

// up: 돌아갈 방. 안방에는 없다
function topbar(up) {
  const applied = S.me.is_owner ? S.people.filter((p) => p.status === 'waiting').length : 0;
  return h('header', { class: 'top' },
    up == null ? h('div', {}, h('h1', { class: 'brand' }, '안방'), h('p', { class: 'welcome' }, '안선영의 방에 오신 것을 환영합니다'))
      : h('a', { class: 'brand', href: `#${up}` }, `← ${ROOMS[up] ?? '안방'}`),
    h('nav', {},
      applied > 0 && link('#haengrang/people', `가입 신청 ${applied}`, 'alert'),
      S.user ? btn(S.account.name, account) : link('#haengrang', '로그인')));
}
const foot = () => h('footer', {}, S.user ? ['고칠 점이 보이면 ', h('a', { href: '#haengrang' }, '문의하기')] : '구경하는 중이에요. 글은 멤버만 쓸 수 있어요');

function page({ up, title, tagline, tabs, base, subject, tab }, body) {
  return h('div', { class: 'page' },
    h('div', { class: 'band' }, topbar(up)),
    h('div', { class: 'eave' }),
    h('div', { class: 'room' },
      h('div', { class: 'wrap head' }, h('div', {}, h('h1', { class: 'board' }, title), tagline && h('p', {}, tagline)), subject && subjectWindow(subject)),
      tabs && h('nav', { class: 'wrap tabs', 'aria-label': `${title} 안의 페이지` }, tabs.map(([key, label]) =>
        h('a', { href: `${base}${key ? `/${key}` : ''}`, 'aria-current': (tab ?? '') === key ? 'page' : null }, label))),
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
  sessionStorage.removeItem('draft'); // 쓰던 글을 이 컴퓨터에 남기지 않는다
  await api.auth.signOut();
  await goHome();
}
async function goHome() {
  history.replaceState(null, '', location.pathname + location.search);
  await open();
}

// 대문: 로그인 전과 승인 전 ------------------------------------------------------------

const sideWindow = () => lattice({ cols: 4, lit: Array.from({ length: 24 }, (_, i) => i % 7 === 1 || i % 11 === 4) });
const doorway = (title, ...kids) => h('div', { class: 'gate sky' }, h('div', { class: 'house' }, h('div', { class: 'roof' }),
  h('div', { class: 'wall' }, sideWindow(), h('main', { class: 'door' }, h('h1', {}, title), kids), sideWindow()),
  h('div', { class: 'porch' })));
const problem = (text) => doorway('안방', h('p', {}, text), btn('로그아웃', signOut));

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
  return doorway('행랑방', h('p', {}, '안방에 처음 오셨으면 가입 신청을 해 주세요'),
    h('div', { class: 'seg', role: 'tablist' }, swap(false, '로그인'), swap(true, '가입 신청')), form,
    h('a', { class: 'out', href: '#sarang' }, '로그인 없이 구경하기'), h('a', { class: 'out', href: '#' }, '안방으로'));
}

function waiting() {
  const refused = S.me.status === 'rejected';
  return doorway('안방',
    h('p', { class: 'big' }, refused ? '지금은 들어올 수 없어요' : '승인을 기다리는 중'),
    h('p', {}, refused ? '승인이 거절됐거나 취소됐어요. 방 주인에게 물어봐 주세요.' : `${S.me.name}님의 신청이 들어갔어요. 방 주인이 승인하면 열려요.`),
    h('div', { class: 'actions' }, btn('다시 확인', open, 'main'), btn('로그아웃', signOut)));
}

// 그리기 ---------------------------------------------------------------------------

function render() {
  const key = document.activeElement?.dataset?.key;
  app.replaceChildren(...[screen()].flat());
  document.title = [...new Set([app.querySelector('h1').textContent, '안방'])].join(' ');
  if (key) app.querySelector(`[data-key="${key}"]`)?.focus();
}

let turn = 0;
async function open() {
  const mine = ++turn;
  try {
    await load(visiting());
    if (mine === turn) render();
  } catch (error) {
    if (mine !== turn) return;
    app.replaceChildren(doorway('안방', h('p', {}, `열지 못했어요. ${error.message}`), h('div', { class: 'actions' }, btn('다시 열기', open, 'main'))));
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
  const before = S.account?.status;
  await load(visiting()).catch(() => {});
  if (before === 'approved' && S.account?.status !== 'approved') {
    document.querySelectorAll('dialog').forEach((d) => d.close());
    render();
  }
});
// 열어 둔 채 날이 바뀌거나 저녁이 되었으면, 다시 볼 때 지금에 맞게 연다
const newDay = () => { if (S.me && (S.today !== today() || S.evening !== isEvening())) open(); };
window.addEventListener('focus', newDay);
document.addEventListener('visibilitychange', newDay);
api.auth.onSignedOut(() => { if (S.user) open(); });
open();
