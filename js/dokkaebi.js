// 숨은 도깨비: 날마다 집 어딘가에 숨고, 찾아서 누르면 윷점을 봐 준다. 그날 던진 윷은 이 브라우저에만 남는다.
import { S } from './store.js';
import { h, btn, linkTo, showDialog } from './ui.js';
import { diffDays } from './logic.js';
import { FORTUNES, HINTS, SOURCE } from '../data/yutjeom.js';

// 숨는 곳: 화면마다 위쪽(방은 마루 밑, 창 안은 현판 위)과 맨 아래
const HOLES = { porch: '.home .porch', head: '.head', foot: 'footer' };
export const SPOTS = Object.keys(HINTS).flatMap((page) => [[page, page.includes('/') ? 'head' : 'porch'], [page, 'foot']]);
// 7칸씩 건너뛰면 18군데를 한 번씩 다 돈 뒤에 처음으로 돌아온다
export const spotOn = (day) => SPOTS[(((diffDays('2026-12-31', day) * 7) % SPOTS.length) + SPOTS.length) % SPOTS.length];

const $ = (selector, root = document) => root.querySelector(selector);
const picture = (name) => new URL(`../${name}.svg`, import.meta.url).href;
function hide() {
  const [page, place] = spotOn(S.today);
  if (location.hash.slice(1) !== page) return;
  $(`#app ${HOLES[place]}`)?.append(h('button', { type: 'button', class: 'dokkaebi', 'data-place': place, 'aria-label': '숨은 도깨비', onclick: meet },
    h('img', { src: picture('dokkaebi-peek'), alt: '' })));
}
new MutationObserver(hide).observe(document.getElementById('app'), { childList: true }); // 화면을 새로 그릴 때마다

// 윷 ------------------------------------------------------------------------------

const NAMES = ['모', '도', '개', '걸', '윷']; // 배가 나온 가락 수대로
const flats = (sticks) => sticks.filter(Boolean).length;
const fortune = (throws) => FORTUNES[throws.map((sticks) => flats(sticks) || 4).join('')];
// 오늘 던진 윷. [[가락 넷, 배가 나왔으면 1], …]
function thrown() {
  const kept = JSON.parse(localStorage.getItem('dokkaebi'));
  return kept?.day === S.today ? kept.throws : [];
}
const toss = () => localStorage.setItem('dokkaebi', JSON.stringify({ day: S.today, throws: [...thrown(), Array.from({ length: 4 }, () => (Math.random() < 0.5 ? 1 : 0))] }));

function meet() {
  const line = h('p', { class: 'line', role: 'status' }, thrown().length === 3 ? '또 왔어? 오늘 점괘는 아까 나왔잖아.' : '들켰네! 잡힌 값으로 윷점을 봐 줄게. 윷을 세 번 던져 봐.');
  const throws = h('ol', { class: 'throws' });
  const body = h('div', { class: 'yutjeom' }, h('img', { src: picture('dokkaebi'), alt: '도깨비' }), line, throws);
  const dialog = showDialog('도깨비를 찾았어요', body);
  let told = [];
  const again = () => {
    toss();
    const list = thrown();
    line.textContent = `${NAMES[flats(list.at(-1))]}! ${['', '아직 두 번 남았어.', '마지막은 힘껏 던져 봐.', '옳거니, 이런 점괘가 나왔어.'][list.length]}`;
    show();
    $('.main', body).focus();
    if (list.length === 3) $('.haunt')?.replaceWith(haunt());
  };
  function show() {
    const list = thrown();
    throws.append(...list.slice(throws.children.length).map((sticks) => h('li', {},
      h('span', { class: 'sticks', 'aria-hidden': 'true' }, sticks.map((flat) => h('i', { class: flat ? 'flat' : null }))), h('b', {}, NAMES[flats(sticks)]))));
    told.forEach((el) => el.remove());
    told = list.length < 3 ? [h('div', { class: 'actions' }, btn('윷 던지기', again, 'main'))] : [
      h('p', { class: 'old' }, fortune(list)[0]), h('p', { class: 'now' }, fortune(list)[1]),
      h('div', { class: 'actions' }, btn('고마워', () => dialog.close(), 'main')),
      h('p', { class: 'soft' }, '옛날에 정초마다 윷을 세 번 던져 보던 점이에요. 재미로만 보세요. ', linkTo(SOURCE, '윷점 알아보기'))];
    body.append(...told);
  }
  show();
}

// 오늘의 힌트. 점을 본 날에는 그 자리에 점괘가 나온다
export function haunt() {
  const list = thrown();
  if (list.length === 3) return h('section', { class: 'haunt' }, h('h2', {}, '오늘의 윷점'), h('p', { class: 'hint' }, fortune(list)[0]), btn('다시 보기', meet, 'small'));
  const [page, place] = spotOn(S.today);
  return h('section', { class: 'haunt' }, h('h2', {}, '도깨비가 숨었어요'), h('p', { class: 'hint' }, HINTS[page][place === 'foot' ? 1 : 0]), h('p', { class: 'soft' }, '찾아서 누르면 오늘의 윷점을 봐 줘요'));
}
