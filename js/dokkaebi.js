// 숨은 도깨비: 날마다 한 화면을 골라 그 안을 돌아다니고, 잡으면 윷점을 봐 준다. 그날 던진 윷은 이 브라우저에만 남는다.
import { S } from './store.js';
import { h, btn, linkTo, showDialog } from './ui.js';
import { diffDays } from './logic.js';
import { FORTUNES, HINTS, SOURCE } from '../data/yutjeom.js';

// 그날의 화면과 힌트 번호. 7칸씩 건너뛰면 18가지를 한 번씩 다 돈 뒤에 처음으로 돌아온다
export const SPOTS = Object.keys(HINTS).flatMap((page) => [[page, 0], [page, 1]]);
export const spotOn = (day) => SPOTS[(((diffDays('2026-12-31', day) * 7) % SPOTS.length) + SPOTS.length) % SPOTS.length];

const $ = (selector, root = document) => root.querySelector(selector);
const picture = (name) => new URL(`../${name}.svg`, import.meta.url).href;
const between = (a, b) => a + Math.random() * (b - a);

// 돌아다니기 ------------------------------------------------------------------------

const app = document.getElementById('app');
const imp = h('button', { type: 'button', class: 'dokkaebi', 'aria-label': '숨은 도깨비', onclick: meet }, h('span', {}, h('img', { src: picture('dokkaebi-peek'), alt: '' })));
// 고개를 내미는 모서리. 창문과 땅에 맞닿은 집은 아랫변, 나머지는 윗변이다
const LEDGES = '.roof, .window, .sky:last-child .house, .yard, .haunt, .note, .slip, .eave, .board, .card, .bill, .drop, .next, .places, .page footer';
let last = [0, 0], timer;
const wait = (seconds, run) => { clearTimeout(timer); timer = setTimeout(run, seconds * 1000); };

// 지금 보이는 부분에서 글과 그림과 단추를 가리지 않는 자리를 하나 고른다. 되도록 방금 있던 데서 먼 곳으로
function hole() {
  const wide = imp.offsetWidth, tall = imp.offsetHeight;
  const busy = [...app.querySelectorAll('img, .btn, button, input, select')].map((el) => el.getBoundingClientRect());
  const texts = document.createTreeWalker(app, NodeFilter.SHOW_ALL, (node) => // 접힌 글은 건너뛴다. 재는 데 오래 걸린다
    (node.nodeType === Node.TEXT_NODE ? NodeFilter.FILTER_ACCEPT : node.matches?.('details:not([open]) > :not(summary)') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP));
  for (const range = document.createRange(); texts.nextNode();) { range.selectNodeContents(texts.currentNode); busy.push(...range.getClientRects()); }
  const clear = (x, y) => !busy.some((r) => r.left < x + wide && r.right > x && r.top < y + tall && r.bottom > y);
  const holes = [...app.querySelectorAll(LEDGES)].flatMap((el) => {
    const r = el.getBoundingClientRect(), roof = el.matches('.roof'), edge = r.width * (roof ? 0.2 : 0.04);
    if (el.matches('.shut') && r.height < tall * 3) return []; // 잠긴 창문이 낮으면 한가운데 자물쇠를 가린다
    const foot = el.matches('.window, .house') ? r.bottom : r.top - (el.matches('.note, .slip') ? tall * 0.1 : 0); // 두루마리는 막대가 올라와 있다
    const stand = (x) => {
      if (!roof) return [x, foot - tall, 0];
      const t = ((x + wide / 2 - r.left) / r.width * 1208 - 204) / 800; // 용마루의 왼쪽 끝이 0, 오른쪽 끝이 1. roof.svg의 M200 8Q600 44 1000 8을 따라 선다
      return [x, r.top + (8 + 72 * t * (1 - t)) / 172 * r.height - tall * 0.98, Math.atan(0.09 * (1 - 2 * t))];
    };
    const spot = Array.from({ length: 6 }, () => stand(between(r.left + edge, r.right - edge - wide))).find(([x, y]) => y >= 0 && y + tall <= innerHeight && clear(x, y));
    return spot ? [[spot[0] + scrollX, spot[1] + scrollY, spot[2]]] : [];
  });
  const far = holes.filter(([x, y]) => Math.hypot(x - last[0], y - last[1]) > 150), from = far.length ? far : holes;
  return from[Math.floor(Math.random() * from.length)];
}
function pop() {
  const spot = !$('dialog[open], #opening') && hole(); // 점을 보거나 대문이 열리는 동안에는 기다린다
  if (!spot) { imp.style.top = 0; return wait(0.5, pop); } // 숨은 채 아래에 남아 있으면 짧아진 화면 밑에 빈 데가 생긴다
  last = spot;
  [imp.style.left, imp.style.top, imp.style.rotate] = [`${spot[0]}px`, `${spot[1]}px`, `${spot[2]}rad`];
  imp.classList.add('out');
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) wait(between(2, 4.5), slip);
}
// 잡으려고 마우스를 올리거나 키보드로 고른 동안에는 달아나지 않는다
const slip = () => (imp.matches(':hover') || document.activeElement === imp ? wait(0.5, slip) : duck());
function duck() {
  imp.classList.remove('out');
  wait(between(0.6, 1.4), pop);
}
// 화면을 새로 그릴 때마다: 오늘의 화면이면 들어오고, 아니면 나간다
new MutationObserver(() => {
  clearTimeout(timer);
  imp.remove();
  if (location.hash.slice(1) !== spotOn(S.today)[0]) return;
  document.body.append(imp);
  duck();
}).observe(app, { childList: true });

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
  if (imp.isConnected) duck(); // 잡히면 창 안으로 들어온다
  const line = h('p', { class: 'line', role: 'status' }, thrown().length === 3 ? '또 왔어? 오늘 점괘는 아까 나왔잖아.' : '들켰네! 잡힌 값으로 윷점을 봐 줄게. 윷을 세 번 던져 봐.');
  const throws = h('ol', { class: 'throws' });
  const told = h('div', { class: 'told' });
  const body = h('div', { class: 'yutjeom' }, h('img', { src: picture('dokkaebi'), alt: '도깨비' }), line, throws, told);
  const dialog = showDialog('도깨비를 찾았어요', body);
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
    told.replaceChildren(...(list.length < 3 ? [h('div', { class: 'actions' }, btn('윷 던지기', again, 'main'))] : [
      h('p', { class: 'old' }, fortune(list)[0]), h('p', { class: 'now' }, fortune(list)[1]),
      h('div', { class: 'actions' }, btn('고마워', () => dialog.close(), 'main')),
      h('p', { class: 'soft' }, '옛날에 정초마다 윷을 세 번 던져 보던 점이에요. 재미로만 보세요. ', linkTo(SOURCE, '윷점 알아보기'))]));
  }
  show();
}

// 오늘의 힌트. 점을 본 날에는 그 자리에 점괘가 나온다
export function haunt() {
  const list = thrown();
  if (list.length === 3) return h('section', { class: 'haunt' }, h('h2', {}, '오늘의 윷점'), h('p', { class: 'hint' }, fortune(list)[0]), btn('다시 보기', meet, 'small'));
  const [page, hint] = spotOn(S.today);
  return h('section', { class: 'haunt' }, h('h2', {}, '도깨비가 숨었어요'), h('p', { class: 'hint' }, HINTS[page][hint]), h('p', { class: 'soft' }, '이리저리 숨는 도깨비를 잡으면 오늘의 윷점을 봐 줘요'));
}
