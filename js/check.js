// 제출 전 파일 검사. 고른 파일은 이 브라우저 안에서만 읽는다.
import { chips, h, btn } from './ui.js';
import { NAMES, look, verdict } from './fileinfo.js';

const draw = () => document.dispatchEvent(new Event('render'));
const BLANK = { words: '', kind: '', min: '', max: '', size: '', mb: '', must: '', ban: '', chars: '' };
let rule = { ...BLANK };
let done = []; // [{ file, info, error }]

// 무엇을 내는지에 따라 사람이 직접 볼 것
const EYES = {
  '보고서': ['표지에 과목, 학번, 이름, 날짜가 있어요', '목차의 쪽 번호가 실제와 맞아요', '그림과 표에 번호와 제목이 있어요', '남의 글과 그림에 출처를 적었어요', 'AI를 썼다면 어디에 썼는지 밝혔어요', '소리 내어 한 번 읽어 봤어요'],
  '발표 자료': ['맨 뒷자리에서도 글자가 읽혀요', '한 장에 할 말이 하나예요', '영상과 소리가 다른 컴퓨터에서도 나와요', '시간을 재고 끝까지 말해 봤어요', 'PDF로도 저장해 두었어요', '질문에 답할 자료를 뒤에 붙였어요'],
  '지원서': ['회사나 학교 이름이 내는 곳과 맞아요', '묻는 것에 첫 문장에서 답했어요', '날짜와 학점이 증명서와 같아요', '연락처가 지금 쓰는 것이에요', '블라인드 전형이면 이름과 학교를 지웠어요', '맞춤법 검사를 돌렸어요'],
  '공모전': ['신청서와 동의서에 모두 서명했어요', '파일 이름과 형식이 요강 그대로예요', '심사 기준마다 답이 되는 쪽이 있어요', '그림, 글꼴, 음악을 써도 되는 것으로 골랐어요', '요강이 금지하면 학교와 이름을 지웠어요', '마감 시각까지 여유를 두고 올려요'],
  '코드 과제': ['새 폴더에 옮겨서 다시 실행해 봤어요', '문제에 나온 예시와 똑같이 나와요', '빈 입력이나 큰 수도 넣어 봤어요', '학번과 이름을 맨 위에 적었어요', '실행 파일과 쓰지 않는 파일을 뺐어요', '도움받은 곳을 적었어요'],
};
let what = Object.keys(EYES)[0];
const ticks = new Set();

async function inspect(files) {
  for (const file of files) {
    try { done.unshift({ file, info: await look(file) }); } catch (error) { done.unshift({ file, info: null, error: error.message }); }
  }
  draw();
}

const WORDS = { good: '괜찮아요', bad: '고쳐야 해요', look: '확인해 보세요' };
const ORDER = ['bad', 'look', 'good'];
const judge = ({ file, info, error }) => (error ? [['bad', `열지 못했어요. ${error}`]] : verdict(file, info, rule)).sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]));
function report({ file }, list) {
  const [bad, eye] = ['bad', 'look'].map((state) => list.filter(([s]) => s === state).length);
  return h('article', { class: 'entry' }, h('h3', {}, file.name),
    h('p', {}, h('span', { class: `badge ${bad ? 'missed' : 'done'}` }, bad ? `고칠 것 ${bad}개` : '고칠 것 없음'), eye > 0 && ` 확인할 것 ${eye}개`),
    h('ul', { class: 'lines' }, list.map(([state, text]) => h('li', {}, h('span', {}, text), h('span', { class: `badge ${{ good: 'none', bad: 'missed', look: 'posted' }[state]}` }, WORDS[state])))));
}

export function check() {
  const field = (name, label, props = {}) => h('div', { class: 'field' }, h('label', { for: name }, label),
    h('input', { id: name, name, value: rule[name], autocomplete: 'off', 'data-key': `rule-${name}`, onchange: (e) => { rule[name] = e.target.value.trim(); draw(); }, ...props }));
  const count = { type: 'number', min: 1 };
  const input = h('input', { type: 'file', id: 'inspect', multiple: true, onchange: () => inspect([...input.files]) });
  const zone = h('label', { class: 'drop tray', for: 'inspect', ondragover: (e) => e.preventDefault(), ondrop: (e) => { e.preventDefault(); inspect([...e.dataTransfer.files]); } },
    input, h('span', { class: 'sheets', 'aria-hidden': 'true' }), h('strong', {}, '검사할 파일 고르기'), h('span', {}, '여러 개를 골라도 되고, 여기로 끌어다 놓아도 돼요'),
    h('span', { class: 'marks' }, ['PDF', '워드', 'PPT', '엑셀', '한글(hwpx)', '압축', '사진', '코드'].map((name) => h('span', { class: 'badge' }, name))));
  const lists = done.map(judge), wrong = lists.filter((list) => list.some(([s]) => s === 'bad')).length;
  return {
    title: '제출 전 파일 검사', tagline: '파일은 이 브라우저 안에서만 읽고, 아무 데도 올리지 않아요',
    body: [
      h('div', { class: 'duo desk' },
        h('div', {}, zone,
          done.length > 0 && h('section', { 'aria-live': 'polite' }, h('div', { class: 'row' }, h('h2', {}, '검사 결과'), btn('결과 지우기', () => { done = []; draw(); }, 'small')),
            done.length > 1 && h('p', { class: 'next' }, wrong ? `파일 ${done.length}개 가운데 ${wrong}개에 고칠 것이 있어요` : `파일 ${done.length}개 모두 고칠 것이 없어요`),
            h('div', { class: 'cards one' }, done.map((one, i) => report(one, lists[i])))),
          h('section', { class: 'card' }, h('h2', {}, '대신 못 봐 주는 것'), h('p', { class: 'soft' }, '내는 것을 고르고, 직접 보면서 하나씩 표시하세요'),
            chips('내는 것', Object.keys(EYES).map((name) => [name, name]), what, (name) => { what = name; }),
            h('div', { class: 'eyes' }, EYES[what].map((line) => h('label', { class: 'check tick' }, h('input', { type: 'checkbox', checked: ticks.has(line), onchange: (e) => (e.target.checked ? ticks.add(line) : ticks.delete(line)) }), h('span', {}, line)))))),
        h('section', { class: 'card form' }, h('h2', {}, '과제 조건'), h('p', { class: 'soft' }, '아는 것만 적으면 돼요. 여러 개는 쉼표로 나눠요'),
          field('words', '파일 이름에 들어갈 말', { placeholder: '학번, 이름' }),
          h('div', { class: 'pair' }, h('div', { class: 'field' }, h('label', { for: 'kind' }, '파일 형식'), h('select', { id: 'kind', value: rule.kind, onchange: (e) => { rule.kind = e.target.value; draw(); } },
            [['', '상관없음'], ...Object.entries(NAMES)].map(([value, label]) => h('option', { value }, label)))), field('mb', '최대 크기(MB)', count)),
          h('div', { class: 'pair' }, field('min', '최소 쪽수', count), field('max', '최대 쪽수', count)),
          h('div', { class: 'pair' }, field('size', '본문 글자 크기', { ...count, step: 0.5 }), field('chars', '최대 글자 수', { ...count, placeholder: '공백 포함' })),
          field('must', '글에 꼭 들어갈 말', { placeholder: '참고 문헌, 결론' }),
          field('ban', '들어가면 안 되는 말', { placeholder: '이름, 학교 (블라인드 심사)' }),
          Object.values(rule).some(Boolean) && h('div', { class: 'row' }, btn('조건 비우기', () => { rule = { ...BLANK }; draw(); }, 'small')))),
    ],
  };
}
