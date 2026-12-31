// PPT 틀 모음. 직접 만든 파일이라 자유롭게 고쳐 쓰면 된다. 미리 보기는 첫 장이 <파일>.png, 나머지가 <파일>-2.webp부터다.
import { chips, h } from './ui.js';

const KINDS = ['수업 발표', '공모전과 창업', '프로젝트', '나와 모임'];
// [파일, 이름, 쓰임, 장 수, 설명]
const FILES = [
  ['report', '과제 발표', 0, 7, '표지, 목차, 본문, 비교, 표, 마무리까지. 혼자 하는 발표에 맞아요'],
  ['team', '조별과제 보고', 0, 7, '역할, 일정, 진행 상황, 남은 일을 한 장씩 보여 줘요'],
  ['paper', '논문 발표', 0, 7, '문제, 방법, 실험, 결과, 한계 순서로 읽은 논문을 정리해요'],
  ['study', '스터디 발표', 0, 6, '코드 칸과 오늘의 문제 칸이 있어요. C언어와 리눅스에 맞아요'],
  ['lab', '실험 보고', 0, 8, '식, 장치, 잰 값 표, 그래프, 오차를 차례로 적어요'],
  ['book', '독서 발표', 0, 7, '줄거리 흐름, 마음에 남은 문장, 인물 관계, 함께 이야기할 질문'],
  ['news', '시사 발표', 0, 7, '육하원칙, 지나온 날짜, 숫자, 찬성과 반대, 알아 둘 낱말'],
  ['onepage', '한 장 보고서', 0, 1, 'A4 세로 한 장. 결론, 숫자, 할 일을 한눈에 보여 줘요'],
  ['proposal', '공모전 제안서', 1, 10, '불편, 해결, 견줌, 일정, 예산, 기대 효과까지 심사 기준에 맞춰 담았어요'],
  ['pitch', '창업 발표', 1, 9, '고객의 말, 시장 크기, 경쟁, 돈 버는 법, 자라는 그래프'],
  ['hack', '해커톤 시연', 2, 8, '어두운 바탕에 화면 틀이 있어요. 시연하면서 짧게 말하기 좋아요'],
  ['data', '데이터 분석', 2, 7, '질문, 데이터 소개, 꺾은선과 막대 그래프, 알게 된 것'],
  ['capstone', '캡스톤과 졸업작품', 2, 8, '요구 사항, 구조, 기능, 열다섯 주 일정, 시험 결과'],
  ['poster', '학술 포스터', 2, 1, 'A1 세로 한 장. 학회나 전시에 붙이는 포스터예요'],
  ['portfolio', '포트폴리오', 3, 7, '소개, 할 수 있는 것, 지나온 길, 작품 두 개, 연락처'],
  ['club', '동아리 모집', 3, 6, '하는 일, 한 해 일정, 활동 사진, 들어오는 방법'],
];
let kind = -1;

const at = (name) => new URL(`../ppt/${name}`, import.meta.url).href;
// 작은 그림을 누르면 위의 큰 그림이 그 장으로 바뀐다
function deck([file, name, , pages, about]) {
  const picture = (n) => at(n === 1 ? `${file}.png` : `${file}-${n}.webp`);
  const stage = h('img', { class: 'stage', src: picture(1), alt: `${name} 틀 1번째 장`, loading: 'lazy' });
  const leaves = Array.from({ length: pages }, (_, i) => h('button', { type: 'button', 'aria-pressed': String(i === 0), 'aria-label': `${name} ${i + 1}번째 장 보기`, onclick: () => {
    stage.src = picture(i + 1); stage.alt = `${name} 틀 ${i + 1}번째 장`;
    leaves.forEach((leaf, n) => leaf.setAttribute('aria-pressed', String(n === i)));
  } }, h('img', { src: picture(i + 1), alt: '', loading: 'lazy' })));
  return h('section', { class: 'card deck' }, stage, pages > 1 && h('div', { class: 'leaves' }, leaves),
    h('div', { class: 'row' }, h('h2', {}, `${name} `, h('small', { class: 'pages' }, `${pages}장`)),
      h('a', { class: 'btn main small', href: at(`${file}.pptx`), download: `${name} 틀.pptx` }, '내려받기')),
    h('p', {}, about));
}

export function ppt() {
  return {
    title: 'PPT 틀 모음', tagline: '받아서 글만 바꾸면 돼요',
    body: [
      chips('쓰임', [[-1, '전체', FILES.length], ...KINDS.map((label, i) => [i, label, FILES.filter((f) => f[2] === i).length])], kind, (key) => { kind = key; }),
      h('div', { class: 'cards decks' }, FILES.filter((f) => kind < 0 || f[2] === kind).map(deck)),
      h('section', { class: 'card' }, h('h2', {}, '받은 다음에'), h('ul', { class: 'dots' },
        h('li', {}, '색은 디자인, 적용, 색에서 한꺼번에 바꿀 수 있어요.'),
        h('li', {}, '그래프는 마우스 오른쪽 단추를 누르고 데이터 편집을 고르면 숫자가 바뀌어요. 적힌 숫자는 모두 보기예요.'),
        h('li', {}, '글꼴은 거의 맑은 고딕이라 학교 컴퓨터에서도 그대로 보여요.'),
        h('li', {}, '○○○처럼 채울 곳을 남겼는지는 ', h('a', { href: '#sarang/check' }, '제출 전 파일 검사'), '가 찾아 줘요.'))),
    ],
  };
}
