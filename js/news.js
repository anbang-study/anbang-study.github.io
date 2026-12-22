import { S, refresh, savePost, deletePost, filesOf, isMine, canDelete, canWrite, nameOf } from './store.js';
import { h, btn, ask, fileList, formDialog, linkTo, linkValue, toast } from './ui.js';
import { groupNews, longDate } from './logic.js';

const VIEWS = [['all', '전체'], ['date', '날짜별'], ['person', '사람별'], ['category', '항목별']];
let view = 'all';

function write(existing) {
  formDialog({
    title: existing ? '고치기' : '새로 쓰기', submit: existing ? '저장' : '올리기',
    fields: [
      { name: 'title', label: '제목', required: true, maxlength: 100, value: existing?.title },
      { name: 'body', label: '내용', type: 'textarea', rows: 7, required: true, value: existing?.body },
      { name: 'category_id', label: '항목', type: 'select', value: existing?.category_id ?? '', options: [['', '고르지 않음'], ...S.news_categories.map((c) => [c.id, c.name])] },
      { name: 'news_on', label: '날짜', type: 'date', required: true, value: existing?.news_on ?? S.today },
      { name: 'link', label: '링크', value: existing?.link, placeholder: 'https://' },
      { name: 'files', label: '파일', type: 'files', value: existing && filesOf('news_id', existing.id) },
    ],
    onSubmit: async ({ files, link, category_id, ...rest }, progress) => {
      const row = { ...rest, link: linkValue(link), category_id: category_id || null };
      await savePost({ table: 'news', fileKey: 'news_id', id: existing?.id, row, files, progress });
      await refresh('news', 'files');
      toast('올렸어요');
    },
  });
}

async function erase(item) {
  if (!(await ask('이 글을 지울까요? 파일도 함께 지워져요', '지우기'))) return;
  await deletePost('news', 'news_id', item.id);
  await refresh('news', 'files');
}

function entry(n) {
  const category = S.news_categories.find((c) => c.id === n.category_id)?.name;
  return h('article', { class: 'entry' },
    h('p', { class: 'soft' }, [longDate(n.news_on), nameOf(n.author), category].filter(Boolean).join(' · ')),
    h('h3', {}, n.title), h('p', { class: 'text' }, n.body), linkTo(n.link), fileList(filesOf('news_id', n.id)),
    h('div', { class: 'actions' }, isMine(n) && btn('고치기', () => write(n), 'small'), canDelete(n) && btn('지우기', () => erase(n), 'small')));
}

export function news() {
  const groups = groupNews(S.news, view, { people: S.people, categories: S.news_categories });
  return { body: [
    h('div', { class: 'row' },
      h('div', { class: 'seg', role: 'group', 'aria-label': '보기' }, VIEWS.map(([key, label]) =>
        h('button', { type: 'button', 'aria-pressed': String(view === key), 'data-key': `view-${key}`, onclick: () => { view = key; document.dispatchEvent(new Event('render')); } }, label))),
      canWrite() && btn('새로 쓰기', () => write(), 'main')),
    S.news.length
      ? groups.map((g) => h('section', {}, g.title && h('h2', {}, g.title, h('small', {}, ` ${g.items.length}개`)), g.items.map(entry)))
      : h('p', { class: 'empty' }, canWrite() ? '아직 글이 없어요. 오늘 본 뉴스 하나부터 적어 보세요' : '아직 글이 없어요'),
  ] };
}
