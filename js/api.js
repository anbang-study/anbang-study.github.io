// Supabase와 통신하는 유일한 곳. 실패하면 한국어 Error를 던진다.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { explain } from './errors.js';

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const PAGE = 1000;

function ok({ data, error }) {
  if (error) throw explain(error);
  return data;
}

export const auth = {
  async user() {
    const { session } = ok(await sb.auth.getSession());
    return session ? { id: session.user.id, email: session.user.email } : null;
  },
  signUp: async ({ name, email, password }) => ok(await sb.auth.signUp({ email, password, options: { data: { name } } })),
  signIn: async ({ email, password }) => ok(await sb.auth.signInWithPassword({ email, password })),
  signOut: () => sb.auth.signOut({ scope: 'local' }),
  changePassword: async (password) => ok(await sb.auth.updateUser({ password })),
  onSignedOut: (run) => sb.auth.onAuthStateChange((event) => event === 'SIGNED_OUT' && run()),
};

// 한 번에 1000개까지만 오므로 끝까지 이어 읽는다
export async function list(table, keys = ['id']) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    let query = sb.from(table).select('*');
    for (const key of keys) query = query.order(key);
    const page = ok(await query.range(from, from + PAGE - 1));
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

// 막힌 고치기와 지우기는 오류 없이 0줄이 되므로 직접 확인한다
function some(rows) {
  if (!rows.length) throw new Error('권한이 없거나 이미 지워진 글이에요');
  return rows[0];
}
export const insert = async (table, row) => ok(await sb.from(table).insert(row).select().single());
export const update = async (table, match, patch) => some(ok(await sb.from(table).update(patch).match(match).select()));
export const upsert = async (table, row, onConflict) => ok(await sb.from(table).upsert(row, { onConflict }).select().single());
export const upsertAll = async (table, rows, onConflict) => ok(await sb.from(table).upsert(rows, { onConflict }));
export const remove = async (table, match) => some(ok(await sb.from(table).delete().match(match).select()));
export const rpc = async (name, args) => ok(await sb.rpc(name, args));

// 누구나 보는 것만 가져온다. 로그인한 사람도 손님 자격으로 물어서 똑같이 골라 준 것을 받는다
export async function guestView() {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/guest_view`, {
    method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' }, body: '{}',
  }).catch((error) => { throw explain(error); });
  const data = await response.json();
  if (!response.ok) throw explain(data);
  return data;
}

const bucket = sb.storage.from('files');
export const uploadFile = async (path, file) => ok(await bucket.upload(path, file, { contentType: file.type || 'application/octet-stream' }));
export const removeFiles = async (paths) => (paths.length ? ok(await bucket.remove(paths)) : []);
// downloadName이 있으면 그 이름으로 내려받는 주소, 없으면 바로 여는 주소. 한 시간 뒤 닫힌다.
export const fileUrl = async (path, downloadName) =>
  ok(await bucket.createSignedUrl(path, 3600, downloadName ? { download: downloadName } : undefined)).signedUrl;
