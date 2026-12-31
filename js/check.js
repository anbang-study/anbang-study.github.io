// 제출 전 파일 검사. 고른 파일은 이 브라우저 안에서만 읽는다.
import { h, btn } from './ui.js';
import { NAMES, look, verdict } from './fileinfo.js';

const draw = () => document.dispatchEvent(new Event('render'));
let rule = { words: '', kind: '', min: '', max: '', size: '', mb: '' };
let done = []; // [{ file, info, error }]

async function inspect(files) {
  for (const file of files) {
    try { done.unshift({ file, info: await look(file) }); } catch (error) { done.unshift({ file, info: null, error: error.message }); }
  }
  draw();
}

const WORDS = { good: '괜찮아요', bad: '고쳐야 해요', look: '확인해 보세요' };
function report({ file, info, error }) {
  const list = error ? [['bad', `열지 못했어요. ${error}`]] : verdict(file, info, rule);
  const bad = list.filter(([s]) => s === 'bad').length;
  return h('article', { class: 'entry' }, h('h3', {}, file.name),
    h('p', {}, h('span', { class: `badge ${bad ? 'missed' : 'done'}` }, bad ? `고칠 것 ${bad}개` : '고칠 것 없음')),
    h('ul', { class: 'lines' }, list.map(([state, text]) => h('li', {}, h('span', {}, text), h('span', { class: `badge ${{ good: 'none', bad: 'missed', look: 'posted' }[state]}` }, WORDS[state])))));
}

export function check() {
  const field = (name, label, props = {}) => h('div', { class: 'field' }, h('label', { for: name }, label),
    h('input', { id: name, name, value: rule[name], autocomplete: 'off', 'data-key': `rule-${name}`, onchange: (e) => { rule[name] = e.target.value.trim(); draw(); }, ...props }));
  const count = { type: 'number', min: 1 };
  const input = h('input', { type: 'file', id: 'inspect', multiple: true, onchange: () => inspect([...input.files]) });
  const zone = h('label', { class: 'drop', for: 'inspect', ondragover: (e) => e.preventDefault(), ondrop: (e) => { e.preventDefault(); inspect([...e.dataTransfer.files]); } },
    input, h('span', {}, '검사할 파일 고르기'), h('small', {}, 'PDF, 워드, 파워포인트, 한글(hwpx)은 속까지 봐요. 끌어다 놓아도 돼요'));
  return {
    title: '제출 전 파일 검사', tagline: '파일은 이 브라우저 안에서만 읽고, 아무 데도 올리지 않아요',
    body: [
      h('div', { class: 'duo' },
        h('section', {}, h('h2', {}, '파일'), zone, done.length > 0 && btn('결과 지우기', () => { done = []; draw(); }, 'small')),
        h('section', { class: 'card form' }, h('h2', {}, '과제 조건'), h('p', { class: 'soft' }, '아는 것만 적으면 돼요'),
          field('words', '파일 이름에 들어갈 말', { placeholder: '학번, 이름' }),
          h('div', { class: 'field' }, h('label', { for: 'kind' }, '파일 형식'), h('select', { id: 'kind', value: rule.kind, onchange: (e) => { rule.kind = e.target.value; draw(); } },
            [['', '상관없음'], ...Object.entries(NAMES)].map(([value, label]) => h('option', { value }, label)))),
          h('div', { class: 'pair' }, field('min', '최소 쪽수', count), field('max', '최대 쪽수', count)),
          h('div', { class: 'pair' }, field('size', '본문 글자 크기', { ...count, step: 0.5 }), field('mb', '최대 크기(MB)', count)))),
      done.length > 0 && h('section', { 'aria-live': 'polite' }, h('h2', {}, '검사 결과'), h('div', { class: 'cards one' }, done.map(report))),
    ],
  };
}
