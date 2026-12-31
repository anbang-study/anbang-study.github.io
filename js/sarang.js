// 사랑방: 누구나 보고 쓰는 페이지들. #sarang/페이지/...
import { S } from './store.js';
import { door, lattice } from './home.js';
import { BOOKS, dailyThree } from './bank.js';
import { M, bank, triesOf } from './marks.js';
import { quiz, sangsik } from './quiz.js';
import { check } from './check.js';
import { school } from './school.js';
import { contests } from './contests.js';
import { ppt } from './ppt.js';
import { diffDays, kstDate } from './logic.js';

export const PAGES = { quiz, sangsik, check, school, contests, ppt };

const open = () => lattice({ lit: Array(24).fill(true), cols: 4 });
export function panels() {
  const units = BOOKS.linux.exam.parts.flatMap((p) => p.units);
  const today = dailyThree(bank('sangsik'), diffDays('2026-12-31', S.today)).map((q) => M.marks.get(q.key)).map((m) => Boolean(m) && kstDate(m.updated_at) === S.today);
  const total = Object.keys(BOOKS).reduce((n, book) => n + bank(book).length, 0);
  const coming = S.contests.filter((c) => c.ends_on >= S.today).length;
  return [
    door('문제 풀이', 'sarang/quiz', lattice({ lit: units.map((unit) => bank('linux').some((q) => q.unit === unit && triesOf(q.key))), cols: 4 }), `문제 ${total}개와 모의고사`),
    door('하루 세 문제', 'sarang/sangsik', lattice({ lit: today, cols: 1 }), today.every(Boolean) ? '오늘 다 풀었어요' : '오늘의 시사상식'),
    door('파일 검사', 'sarang/check', open(), '과제 내기 전에'),
    door('학사 안내', 'sarang/school', open(), '숭실대 일정과 규칙'),
    door('대회 일정', 'sarang/contests', open(), coming ? `접수 중 ${coming}개` : '공모전과 대회'),
    door('PPT 틀', 'sarang/ppt', open(), '받아서 쓰는 틀'),
  ];
}
