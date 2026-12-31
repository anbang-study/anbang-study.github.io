// 문제 은행: 읽기, 고르기, 채점. 문제는 data 폴더의 글 파일에 있다.
//
// @단원 이름
// #번호 문제            번호는 오답 노트가 기억하므로 바꾸거나 다시 쓰지 않는다. 새 문제는 새 번호로 붙인다
// 이어지는 설명
// | 코드 한 줄
// - 틀린 보기
// * 맞는 보기          보기는 넷, 맞는 것은 하나. 화면에서는 순서를 섞는다
// = 맞는 답            보기 대신 쓰면 직접 써넣는 문제. 여러 줄이면 그중 하나만 맞아도 된다
// > 해설

export const BOOKS = {
  linux: {
    name: '리눅스마스터 1급', about: '1차 필기, Rocky Linux 9 기준',
    // 공식 구성: 100문항 100분, 60점 이상, 과목마다 40% 이상
    exam: {
      minutes: 100, pass: 60, floor: 40,
      parts: [
        { name: '리눅스 실무의 이해', count: 20, units: ['운영체제의 개요, 리눅스 기초', '리눅스와 하드웨어, 리눅스의 구조', 'X 윈도', 'SHELL', '프로세스', '네트워크 기초 및 설정'] },
        { name: '리눅스 시스템 관리', count: 40, units: ['사용자 관리', '파일 시스템 관리', '프로세스 관리', 'S/W 설치 및 관리', '장치 설치와 주변장치 관리', '시스템 분석', '시스템 보안 및 관리', '시스템 백업'] },
        { name: '네트워크 및 서비스의 활용', count: 40, units: ['웹 관리', '인증 관리', '파일 서비스 관리', '메일 관리', 'DNS 관리', '가상화 관리 및 기타 서비스', '네트워크 침해 유형 및 특징', '침해 대비 및 대처 방안'] },
      ],
    },
  },
  linux2: { name: '리눅스마스터 1급 2차', about: '명령과 설정을 직접 써넣는 연습' },
  c: { name: 'C언어', about: '출력 맞히기와 개념' },
  sangsik: { name: '시사상식', about: '정치, 경제, 사회, 국제, 과학, 문화' },
};

export function parse(text, book) {
  const out = [];
  let unit = '';
  let q = null;
  for (const line of text.split(/\r?\n/)) {
    const [mark, rest] = [line[0], line.slice(1).replace(/^ /, '')];
    if (mark === '@') unit = rest.trim();
    else if (mark === '#') {
      const [, no, title] = rest.match(/^(\d+)\s+(.*)$/);
      out.push(q = { key: `${book}:${no}`, unit, title, body: [], choices: [], answers: [], why: '' });
    } else if (!q || !line.trim()) continue;
    else if (mark === '|') q.body.push({ code: rest });
    else if (mark === '-' || mark === '*') q.choices.push({ text: rest, right: mark === '*' });
    else if (mark === '=') q.answers.push(rest);
    else if (mark === '>') q.why += (q.why && '\n') + rest;
    else q.body.push({ text: line });
  }
  return out;
}

export function shuffle(list, random = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// 덜 풀어 본 문제부터, 같으면 섞어서
const fresh = (questions, tries, random) => shuffle(questions, random).sort((a, b) => tries(a.key) - tries(b.key));
export const drawPractice = (questions, count, tries, random) => shuffle(fresh(questions, tries, random).slice(0, count), random);

// 모의고사: 과목마다 정해진 수만큼, 단원을 돌아가며 뽑고 시험지에는 단원 순서대로 놓는다
export function drawExam(questions, parts, tries = () => 0, random = Math.random) {
  return parts.map(({ name, count, units }) => {
    const piles = units.map((unit) => fresh(questions.filter((q) => q.unit === unit), tries, random));
    const picked = units.map(() => []);
    for (let left = count; left > 0 && piles.some((p) => p.length);) {
      for (const n of shuffle(units.map((_, i) => i), random)) if (left > 0 && piles[n].length) { picked[n].push(piles[n].shift()); left--; }
    }
    return { name, questions: picked.flat() };
  });
}

// 띄어쓰기를 여러 번 했거나 대소문자가 다른 설명은 같은 답으로 본다. 명령은 대소문자를 가린다
const tidy = (text) => text.trim().replace(/\s+/g, ' ');
const isWord = (text) => /[가-힣]/.test(text);
export const isRight = (q, given) => (q.choices.length
  ? q.choices.find((c) => c.text === given)?.right === true
  : q.answers.some((a) => (isWord(a) ? tidy(a).replaceAll(' ', '') === tidy(given ?? '').replaceAll(' ', '') : tidy(a) === tidy(given ?? ''))));
export const answerOf = (q) => (q.choices.length ? q.choices.find((c) => c.right).text : q.answers[0]);

// 과목마다 맞힌 수와 합격 여부. 점수는 100점 만점
export function grade(parts, answers, { pass, floor }) {
  const rows = parts.map(({ name, questions }) => {
    const right = questions.filter((q) => isRight(q, answers[q.key])).length;
    return { name, right, count: questions.length, failed: right * 100 < questions.length * floor };
  });
  const sum = (key) => rows.reduce((n, r) => n + r[key], 0);
  const score = Math.floor((sum('right') * 100) / sum('count'));
  return { parts: rows, score, passed: score >= pass && !rows.some((r) => r.failed) };
}

// 한 문제를 풀고 난 뒤의 기록. 틀리면 처음부터, 두 번 이어서 맞히면 외운 것으로 본다
export const MEMORIZED = 2;
export const mark = (old, right) => ({
  tries: (old?.tries ?? 0) + 1, wrong: (old?.wrong ?? 0) + (right ? 0 : 1), streak: right ? (old?.streak ?? 0) + 1 : 0, memo: old?.memo ?? '',
});
export const isWrongNote = (m) => m.wrong > 0;

// 하루 세 문제: 날짜마다 정해져 있어서 모두 같은 문제를 본다. 분야가 겹치지 않게 분야를 돌아가며 늘어놓는다
export function dailyThree(list, dayNumber) {
  const seen = {};
  const questions = list.map((q) => [seen[q.unit] = (seen[q.unit] ?? 0) + 1, q]).sort((a, b) => a[0] - b[0]).map(([, q]) => q);
  const start = (((dayNumber * 3) % questions.length) + questions.length) % questions.length;
  return [0, 1, 2].map((n) => questions[(start + n) % questions.length]);
}
