// 화면 조각. 사람이 쓴 글은 늘 글자(text node)로만 넣는다.
import * as api from './api.js';
import { fileProblem, isImage, opensInBrowser, safeUrl, sizeText } from './logic.js';

export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false || key === 'value') continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'checked' || key === 'disabled') el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...kids.flat(Infinity).filter((kid) => kid != null && kid !== false));
  if (props.value != null) el.value = props.value;
  return el;
}

let toastTimer;
export function toast(message, bad = false) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.className = bad ? 'show bad' : 'show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = ''), bad ? 5000 : 2500);
}

// 누르는 동안 잠가서 두 번 눌러도 한 번만 실행한다
export function btn(label, run, cls = '', props = {}) {
  const el = h('button', { type: 'button', class: `btn ${cls}`, ...props, onclick: async () => {
    el.disabled = true;
    try { await run(); } catch (error) { failed(error); } finally { el.disabled = false; }
  } }, label);
  return el;
}
// 실패하면 알리고, 그사이 승인이 취소됐는지 다시 확인하게 한다
export function failed(error) {
  toast(error.message, true);
  document.dispatchEvent(new Event('recheck'));
}

export function linkTo(text, label) {
  const url = safeUrl(text);
  return url && h('a', { class: 'out', href: url, target: '_blank', rel: 'noopener noreferrer' }, label ?? new URL(url).hostname.replace(/^www\./, ''));
}

// 하나를 고르는 꼬리표 줄. 좁은 화면에서는 옆으로 밀린다. list: [값, 이름, 개수]
export function chips(label, list, now, pick) {
  const tags = list.map(([key, name, n]) => h('button', { type: 'button', 'aria-pressed': String(key === now), 'data-key': `${label}-${key}`, 'data-n': n, onclick: () => { pick(key); document.dispatchEvent(new Event('render')); } }, name));
  const row = h('div', { class: 'chips', role: 'group', 'aria-label': label }, tags);
  requestAnimationFrame(() => { const on = tags.find((t) => t.getAttribute('aria-pressed') === 'true'); if (on) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2; });
  return row;
}

// 파일 --------------------------------------------------------------------------

const thumbs = new Map();
function thumbUrl(path) {
  if (!thumbs.has(path)) {
    thumbs.set(path, api.fileUrl(path));
    setTimeout(() => thumbs.delete(path), 50 * 60 * 1000);
  }
  return thumbs.get(path);
}

async function openFile(file) {
  if (!opensInBrowser(file.mime)) {
    h('a', { href: await api.fileUrl(file.path, file.name), download: file.name }).click();
    return;
  }
  const tab = window.open('', '_blank'); // 주소를 기다린 뒤에 열면 브라우저가 막는다
  try {
    const url = await api.fileUrl(file.path);
    if (tab) { tab.opener = null; tab.location.replace(url); } else location.href = url;
  } catch (error) {
    tab?.close();
    throw error;
  }
}

// 사진 미리 보기. 브라우저가 못 여는 형식이면 사라지고 이름만 남는다
function preview(address) {
  const img = h('img', { alt: '', loading: 'lazy', onerror: () => img.remove() });
  Promise.resolve(address).then((url) => (img.src = url), () => img.remove());
  return img;
}

export function fileList(files) {
  if (!files.length) return null;
  return h('ul', { class: 'files' }, files.map((file) => {
    const open = btn([h('span', { class: 'fname' }, file.name), file.size && h('span', { class: 'fsize' }, sizeText(file.size))],
      () => openFile(file), 'file', { title: opensInBrowser(file.mime) ? '새 탭에서 열기' : '내려받기' });
    if (isImage(file.mime)) {
      open.prepend(preview(thumbUrl(file.path)));
      open.classList.add('photo');
    }
    return h('li', {}, open);
  }));
}

// 대화상자 ------------------------------------------------------------------------

function openDialog(title, body) {
  const dialog = h('dialog', { 'aria-label': title },
    h('header', {}, h('h2', {}, title), h('button', { type: 'button', class: 'close', 'aria-label': '닫기', onclick: () => dialog.close() }, '×')), body);
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
  return dialog;
}
export const showDialog = openDialog;

export function ask(question, yes) {
  return new Promise((resolve) => {
    let answer = false;
    const dialog = openDialog(question, h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn', onclick: () => dialog.close() }, '그대로 두기'),
      h('button', { type: 'button', class: 'btn danger', onclick: () => { answer = true; dialog.close(); } }, yes)));
    dialog.addEventListener('close', () => resolve(answer));
  });
}

const inputs = {
  textarea: (f) => h('textarea', { name: f.name, id: f.name, rows: f.rows ?? 5, required: f.required, value: f.value ?? '' }),
  select: (f) => h('select', { name: f.name, id: f.name, required: f.required, value: f.value ?? '' },
    f.options.map(([value, label]) => h('option', { value }, label))),
  rating: (f) => h('span', { class: 'rating-input' }, [1, 2, 3, 4, 5].map((n) =>
    h('label', {}, h('input', { type: 'radio', name: f.name, value: n, checked: f.value === n }), h('span', {}, `${n}점`)))),
};
const plainInput = (f) => h('input', {
  name: f.name, id: f.name, type: f.type ?? 'text', required: f.required, value: f.value ?? '',
  min: f.min, max: f.max, minlength: f.minlength, maxlength: f.maxlength, autocomplete: f.autocomplete ?? 'off', placeholder: f.placeholder,
});

// 파일 고르기: 고르기, 끌어다 놓기, 캡처 붙여넣기
export function filePicker(field, dialogBody) {
  const photos = field.accept === 'image/*';
  const state = { add: [], remove: [], kept: [...(field.value ?? [])] };
  const listEl = h('ul', { class: 'picked' });
  const draw = () => listEl.replaceChildren(
    ...state.kept.map((f) => row(f.name, photos && thumbUrl(f.path), () => { state.kept.splice(state.kept.indexOf(f), 1); state.remove.push(f); })),
    ...state.add.map((f) => row(`${f.name} (${sizeText(f.size)})`, photos && URL.createObjectURL(f), () => state.add.splice(state.add.indexOf(f), 1))));
  const row = (label, photo, drop) => h('li', {}, photo && preview(photo), h('span', {}, label),
    h('button', { type: 'button', class: 'btn small', 'aria-label': `${label} 빼기`, onclick: () => { drop(); draw(); } }, '빼기'));
  const take = (files) => {
    for (const file of files) {
      const problem = fileProblem(file);
      if (problem) toast(problem, true); else state.add.push(file);
    }
    draw();
  };
  const input = h('input', { type: 'file', id: field.name, multiple: true, accept: field.accept, onchange: () => { take(input.files); input.value = ''; } });
  const zone = h('label', { class: 'drop', for: field.name }, input, h('span', {}, photos ? '사진 고르기' : '파일 고르기'), h('small', {}, '끌어다 놓거나 캡처를 붙여넣어도 돼요. 하나에 50MB까지'));
  dialogBody.addEventListener('dragover', (e) => e.preventDefault());
  dialogBody.addEventListener('drop', (e) => { e.preventDefault(); take(e.dataTransfer.files); });
  dialogBody.addEventListener('paste', (e) => { if (e.clipboardData.files.length) { e.preventDefault(); take(e.clipboardData.files); } });
  draw();
  return { el: h('div', {}, zone, listEl), state };
}

// 글쓰기 창. onSubmit(값, 진행 표시 함수)이 끝나면 닫히고, 실패하면 쓴 내용을 그대로 둔 채 이유를 보여 준다.
export function formDialog({ title, fields, submit = '저장', onSubmit }) {
  const problem = h('p', { class: 'problem', role: 'alert' });
  const send = h('button', { type: 'submit', class: 'btn main' }, submit);
  const form = h('form', { class: 'form' });
  const pickers = {};
  for (const field of fields) {
    let control;
    if (field.type === 'files') { pickers[field.name] = filePicker(field, form); control = pickers[field.name].el; }
    else control = (inputs[field.type] ?? plainInput)(field);
    const group = field.type === 'rating';
    form.append(h(group ? 'fieldset' : 'div', { class: 'field' },
      h(group ? 'legend' : 'label', group ? {} : { for: field.name }, field.label, !field.required && field.type !== 'files' ? h('small', {}, ' 선택') : null),
      control, field.hint && h('small', { class: 'hint' }, field.hint)));
  }
  form.append(problem, h('div', { class: 'actions' }, send));
  const dialog = openDialog(title, form);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (send.disabled) return;
    const data = new FormData(form);
    const values = {};
    for (const { name, type } of fields) {
      const raw = String(data.get(name) ?? '').trim();
      if (type === 'files') values[name] = pickers[name].state;
      else if (type === 'rating' || type === 'number') values[name] = raw ? Number(raw) : null;
      else values[name] = type === 'password' ? String(data.get(name)) : raw;
    }
    const missing = fields.find((f) => f.required && f.type !== 'files' && values[f.name] === '');
    problem.textContent = missing ? `${missing.label}을(를) 써 주세요` : '';
    if (missing) return;
    send.disabled = true;
    try {
      await onSubmit(values, (text) => (send.textContent = text));
      dialog.close();
    } catch (error) {
      problem.textContent = error.message;
      document.dispatchEvent(new Event('recheck'));
    } finally {
      send.disabled = false;
      send.textContent = submit;
    }
  });
}

// 링크 칸 검사: 비어 있으면 null, 이상하면 오류
export function linkValue(text) {
  if (!text) return null;
  const url = safeUrl(text);
  if (!url) throw new Error('링크는 http나 https 주소만 넣을 수 있어요');
  return url;
}
