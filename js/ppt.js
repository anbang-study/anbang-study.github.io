// PPT 틀 모음. 직접 만든 파일이라 자유롭게 고쳐 쓰면 된다.
import { h } from './ui.js';

const FILES = [
  ['report', '과제 발표', '표지, 목차, 본문, 비교, 표, 마무리까지. 혼자 하는 발표에 맞아요'],
  ['paper', '논문 발표', '문제, 방법, 실험, 결과, 한계 순서로 읽은 논문을 정리해요'],
  ['study', '스터디 발표', '코드 칸과 오늘의 문제 칸이 있어요. C언어와 리눅스에 맞아요'],
  ['team', '조별과제 보고', '역할, 일정, 진행 상황, 남은 일을 한 장씩 보여 줘요'],
];

export const ppt = () => ({
  title: 'PPT 틀 모음', tagline: '받아서 글만 바꾸면 돼요',
  body: [
    h('p', {}, '글꼴은 맑은 고딕이라 학교 컴퓨터에서도 그대로 보여요. 색은 파워포인트의 디자인, 적용, 색에서 한꺼번에 바꿀 수 있어요.'),
    h('div', { class: 'cards wide' }, FILES.map(([file, name, about]) => h('section', { class: 'card' },
      h('img', { class: 'slide', src: new URL(`../ppt/${file}.png`, import.meta.url).href, alt: `${name} 틀 미리 보기`, loading: 'lazy' }),
      h('h2', {}, name), h('p', {}, about), h('a', { class: 'btn main', href: new URL(`../ppt/${file}.pptx`, import.meta.url).href, download: `${name} 틀.pptx` }, '내려받기')))),
  ],
});
