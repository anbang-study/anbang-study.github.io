// 화면과 상관없는 계산. 날짜는 모두 'YYYY-MM-DD' 글자이고 한국 시간 기준이다.

const DAY = 86400000;
const ms = (ymd) => Date.parse(`${ymd}T00:00:00Z`);
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

const kst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
export const kstDate = (at) => kst.format(new Date(at));
export const today = () => kstDate(Date.now());
export const isEvening = (at = Date.now()) => (new Date(at).getUTCHours() + 9) % 24 >= 17;
export const addDays = (ymd, n) => new Date(ms(ymd) + n * DAY).toISOString().slice(0, 10);
export const monday = (ymd) => addDays(ymd, -((new Date(ms(ymd)).getUTCDay() + 6) % 7));
export const diffDays = (from, to) => Math.round((ms(to) - ms(from)) / DAY);

export const shortDate = (ymd) => ymd.slice(5).replace('-', '.');
// 월과 일 사이에서는 줄이 바뀌지 않는다
export const longDate = (ymd) =>
  `${Number(ymd.slice(5, 7))}월\u00a0${Number(ymd.slice(8))}일 ${WEEKDAYS[new Date(ms(ymd)).getUTCDay()]}요일`;

// 인증 회차 -------------------------------------------------------------------

// 지금 회차까지 최신순. 기간이 바뀌면 바뀐 날 앞에서 이전 규칙이 끝난다.
export function cycles(periods, now) {
  const rules = [...periods].sort((a, b) => a.starts_on.localeCompare(b.starts_on));
  const out = [];
  rules.forEach((rule, i) => {
    const next = rules[i + 1]?.starts_on;
    for (let start = rule.starts_on; start <= now && (!next || start < next); start = addDays(start, rule.days)) {
      const end = addDays(start, rule.days - 1);
      out.unshift({ start, end: next && end >= next ? addDays(next, -1) : end });
    }
  });
  return out;
}

// 기간을 바꿀 때 새 규칙이 시작되는 날
export function nextCycleStart(periods, now) {
  const current = cycles(periods.filter((p) => p.starts_on <= now), now)[0];
  return addDays(current ? current.end : now, 1);
}

export const isTarget = (person, cycle) =>
  Boolean(person.approved_at) && kstDate(person.approved_at) <= cycle.end &&
  (!person.removed_at || kstDate(person.removed_at) >= cycle.start);

// done 완료 / posted 올림 / before 올리기 전 / missed 미제출 / none 대상 아님
export function certState(cert, cycle, person, now) {
  if (cert) return cert.done ? 'done' : 'posted';
  if (!isTarget(person, cycle)) return 'none';
  return now <= cycle.end ? 'before' : 'missed';
}

// 평점 ------------------------------------------------------------------------

export const POINTS = { 'A+': 4.5, A0: 4.3, 'A-': 4, 'B+': 3.5, B0: 3.3, 'B-': 3, 'C+': 2.5, C0: 2.3, 'C-': 2, 'D+': 1.5, D0: 1.3, 'D-': 1, F: 0 };
// counted 평점에 들어가는 학점, earned 딴 학점(F는 빼고 P는 넣음), points 학점과 평점을 곱한 합
export function gpa(rows) {
  const [scored, passed] = [rows.filter((r) => r.grade in POINTS), rows.filter((r) => r.grade === 'P')];
  const sum = (list, of) => list.reduce((n, r) => n + of(r), 0);
  const credit = (r) => r.credit;
  return {
    counted: sum(scored, credit),
    earned: sum(scored.filter((r) => r.grade !== 'F'), credit) + sum(passed, credit),
    points: Math.round(sum(scored, (r) => r.credit * POINTS[r.grade]) * 100) / 100,
  };
}
// 앞으로 ahead 학점을 들어 평균을 target으로 만들려면 받아야 하는 평점
export const needed = (points, counted, target, ahead) => (ahead > 0 ? Math.round(((target * (counted + ahead) - points) / ahead) * 100) / 100 : null);

// 일정 ------------------------------------------------------------------------

export function dday(dates, now) {
  const next = dates.filter((d) => d.day >= now).sort((a, b) => a.day.localeCompare(b.day))[0];
  return next ? { day: next.day, label: next.label, left: diffDays(now, next.day) } : null;
}
export const ddayText = (left) => (left === 0 ? 'D-day' : `D-${left}`);

export function monthWeeks(month) {
  const first = `${month}-01`;
  const lead = (new Date(ms(first)).getUTCDay() + 6) % 7;
  const weeks = [];
  for (let day = addDays(first, -lead); day.slice(0, 7) <= month; day = addDays(day, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(day, i)).map((d) => (d.startsWith(month) ? d : null)));
  }
  return weeks;
}
export function addMonths(month, n) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

// 하루 질문 --------------------------------------------------------------------

// 날짜마다 정해진 하나. 끝까지 돌면 처음으로 돌아온다
const pick = (list, day) => list.at(diffDays('2026-12-25', day) % list.length);
export const questionFor = (questions, day) => pick(questions, day);

// 예전에 쓴 답 하나
export function lookBack(entries, day) {
  const past = entries.filter((e) => e.day < day);
  if (!past.length) return null;
  const marks = [
    ['1년 전 오늘', `${Number(day.slice(0, 4)) - 1}${day.slice(4)}`],
    ['한 달 전 오늘', `${addMonths(day.slice(0, 7), -1)}${day.slice(7)}`],
    ['일주일 전 오늘', addDays(day, -7)],
  ];
  for (const [when, on] of marks) {
    const entry = past.find((e) => e.day === on);
    if (entry) return { when, entry };
  }
  const entry = pick(past, day);
  return { when: longDate(entry.day), entry };
}

// 시사상식 묶어 보기 --------------------------------------------------------------

export function groupNews(items, view, { people, categories }) {
  const sorted = [...items].sort((a, b) => b.news_on.localeCompare(a.news_on) || b.created_at.localeCompare(a.created_at));
  if (view === 'all') return [{ title: '', items: sorted }];
  const groups = {
    date: () => [...new Set(sorted.map((i) => i.news_on))].map((d) => ({ title: longDate(d), items: sorted.filter((i) => i.news_on === d) })),
    person: () => [...people, { id: null, name: '탈퇴한 사람' }].map((p) => ({ title: p.name, items: sorted.filter((i) => i.author === p.id) })),
    category: () => [...categories, { id: null, name: '항목 없음' }].map((c) => ({ title: c.name, items: sorted.filter((i) => i.category_id === c.id) })),
  }[view]();
  return groups.filter((g) => g.items.length);
}

// 링크와 파일 -------------------------------------------------------------------

export function safeUrl(text) {
  const raw = (text ?? '').trim();
  if (!raw) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

export const MAX_FILE = 50 * 1024 * 1024;
export function fileProblem(file) {
  if (file.size > MAX_FILE) return `${file.name}: 50MB가 넘어서 올릴 수 없어요`;
  if (file.size === 0) return `${file.name}: 빈 파일이에요`;
  return null;
}
export function filePath(folder, uid, name) {
  const ext = name.toLowerCase().match(/.\.([a-z0-9]{1,8})$/)?.[1];
  // 누구나 보는 사진(open)의 주소에는 계정 번호를 넣지 않는다
  return `${folder === 'open' ? folder : `${folder}/${uid}`}/${crypto.randomUUID()}${ext ? `.${ext}` : ''}`;
}
export const isImage = (mime) => /^image\/(png|jpeg|gif|webp|avif|heic|heif)$/.test(mime);
export const opensInBrowser = (mime) => mime === 'application/pdf' || isImage(mime);
export const sizeText = (n) => (n < 1024 * 1024 ? `${Math.ceil(n / 1024)}KB` : `${(n / 1024 / 1024).toFixed(1)}MB`);
