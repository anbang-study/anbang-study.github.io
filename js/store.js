// 화면에 필요한 기록을 한곳에 담아 둔다. 세 사람이 쓰는 양이라 모두 읽어 와도 가볍다.
import * as api from './api.js';
import { today, isEvening, filePath } from './logic.js';

const TABLES = {
  subjects: ['id'], cert_periods: ['id'], certs: ['id'], papers: ['id'], paper_reads: ['paper_id', 'person'], talks: ['id'],
  news_categories: ['id'], news: ['id'], units: ['id'], unit_checks: ['unit_id', 'person'], exam_dates: ['id'],
  materials: ['id'], material_notes: ['id'], logs: ['id'], files: ['id'],
  questions: ['id'], answers: ['id'], inquiries: ['id'], plans: ['id'], tasks: ['id'], daily: ['id'],
};
const SORT = {
  subjects: 'position', papers: 'position', units: 'position', news_categories: 'position',
  exam_dates: 'day', material_notes: 'created_at', files: 'created_at',
  questions: 'created_at', answers: 'created_at', inquiries: 'created_at', plans: 'created_at', tasks: 'created_at', daily: 'day',
};

// account는 로그인한 사람, me는 지금 화면을 보는 사람. 멤버가 사랑방에 있으면 me는 손님이다
export const S = { user: null, account: null, me: null, today: today(), evening: isEvening(), people: [], members: [] };

const compare = (key) => (a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0);

const keep = (table, rows) => { S[table] = SORT[table] ? rows.sort(compare(SORT[table])) : rows; };
const read = async (table) => keep(table, await api.list(table, TABLES[table]));

// 로그인하지 않았거나 사랑방에 들어온 손님. 데이터베이스가 이름과 파일을 가려서 골라 준 것만 본다.
const GUEST = { id: 'guest', name: '손님', status: 'guest', is_owner: false };
export const canWrite = () => S.me.status === 'approved';
// 손님이 보는 페이지의 주소는 모두 사랑방 안에 있다
export const at = (path) => `#${canWrite() ? '' : 'sarang/'}${path}`;

// 로그인 상태와 승인 상태를 먼저 확인하고, 승인된 사람일 때만 나머지를 읽는다
export async function load(visiting) {
  const user = await api.auth.user();
  const everyone = user ? await api.list('people') : [];
  const account = everyone.find((p) => p.id === user.id) ?? null;
  const guest = !user || (visiting && account?.status === 'approved') ? await api.guestView() : null;
  const people = guest ? guest.people : everyone;
  const me = guest ? GUEST : account;
  if (guest) for (const table of Object.keys(TABLES)) keep(table, guest[table] ?? []); // 손님에게 오지 않는 표는 비운다
  if (me?.status === 'approved') await Promise.all(Object.keys(TABLES).map(read));
  // 내가 맨 앞, 그다음 관리자, 그다음 승인된 순서
  people.sort((a, b) => (b === me) - (a === me) || b.is_owner - a.is_owner || (a.approved_at ?? '9').localeCompare(b.approved_at ?? '9'));
  Object.assign(S, { user, account, me, people, members: people.filter((p) => p.status === 'approved'), today: today(), evening: isEvening() });
}

export async function refresh(...tables) {
  await Promise.all(tables.map(read));
  document.dispatchEvent(new Event('render'));
}

export const nameOf = (id) => S.people.find((p) => p.id === id)?.name ?? '탈퇴한 사람';
export const isMine = (post) => post.author === S.me.id;
export const canDelete = (post) => isMine(post) || S.me.is_owner;
export const filesOf = (key, id) => S.files.filter((f) => f[key] === id);

// 글과 파일을 함께 저장한다. 중간에 실패하면 올린 것을 되돌려서 반쪽짜리 글이 남지 않는다.
export async function savePost({ table, fileKey, id, row, files, folder = 'shared', progress = () => {} }) {
  const uploaded = [];
  const fileRows = [];
  let created = null;
  try {
    for (const file of files.add) {
      progress(`파일 올리는 중 ${uploaded.length + 1}/${files.add.length}`);
      const path = filePath(folder, S.me.id, file.name);
      await api.uploadFile(path, file);
      uploaded.push({ path, name: file.name, size: file.size, mime: file.type });
    }
    progress('저장하는 중');
    if (id) await api.update(table, { id }, row);
    else created = await api.insert(table, row);
    for (const file of uploaded) fileRows.push(await api.insert('files', { [fileKey]: id ?? created.id, ...file }));
  } catch (error) {
    const undo = [api.removeFiles(uploaded.map((f) => f.path))];
    if (created) undo.push(api.remove(table, { id: created.id }));
    else for (const f of fileRows) undo.push(api.remove('files', { id: f.id }));
    await Promise.allSettled(undo);
    throw error;
  }
  for (const file of files.remove) await api.remove('files', { id: file.id });
  await api.removeFiles(files.remove.map((f) => f.path));
}

// also: 함께 지워지는 글에 붙은 파일
export async function deletePost(table, fileKey, id, also = []) {
  const paths = [...filesOf(fileKey, id), ...also].map((f) => f.path);
  await api.remove(table, { id });
  await api.removeFiles(paths);
}

export async function backup() {
  const data = { saved_at: new Date().toISOString(), people: await api.rpc('applicants') };
  for (const table of Object.keys(TABLES)) data[table] = await api.list(table, TABLES[table]);
  return data;
}
