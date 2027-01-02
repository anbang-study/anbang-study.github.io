// 사랑방: 누구나 보고 쓰는 페이지들. #sarang/페이지/...
import { S } from './store.js';
import { door, lattice } from './home.js';
import { BOOKS, dailyThree } from './bank.js';
import { M, bank, triesOf } from './marks.js';
import { quiz, sangsik } from './quiz.js';
import { check } from './check.js';
import { dayList, school } from './school.js';
import { closing, contests, openCount } from './contests.js';
import { ppt } from './ppt.js';
import { haunt } from './dokkaebi.js';
import { h } from './ui.js';
import { diffDays, kstDate } from './logic.js';

export const PAGES = { quiz, sangsik, check, school, contests, ppt };

const open = (shade) => lattice({ lit: Array(24).fill(true), cols: 4, shade });
export function panels() {
  const units = BOOKS.linux.exam.parts.flatMap((p) => p.units);
  const today = dailyThree(bank('sangsik'), diffDays('2026-12-31', S.today)).map((q) => M.marks.get(q.key)).map((m) => Boolean(m) && kstDate(m.updated_at) === S.today);
  const total = Object.keys(BOOKS).reduce((n, book) => n + bank(book).length, 0);
  return [
    door('문제 풀이', 'sarang/quiz', lattice({ lit: units.map((unit) => bank('linux').some((q) => q.unit === unit && triesOf(q.key))), cols: 4 }), `문제 ${total}개와 모의고사`),
    door('하루 세 문제', 'sarang/sangsik', lattice({ lit: today, cols: 1 }), today.every(Boolean) ? '오늘 다 풀었어요' : '오늘의 시사상식'),
    door('파일 검사', 'sarang/check', open('check'), '과제 내기 전에'),
    door('학사 안내', 'sarang/school', open('school'), '숭실대 일정과 규칙'),
    door('대회 일정', 'sarang/contests', open('contests'), `접수 중 ${openCount()}개`),
    door('PPT 틀', 'sarang/ppt', open('ppt'), '받아서 쓰는 틀 16가지'),
  ];
}
// 마당: 숨은 도깨비의 힌트, 마감이 가까운 대회와 학사일정
export const yard = () => h('div', { class: 'yard' }, haunt(), closing(6), dayList(4));
