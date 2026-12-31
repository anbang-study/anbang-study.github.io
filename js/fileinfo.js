// 파일 속 들여다보기. 모두 이 브라우저 안에서만 읽고 아무 데도 보내지 않는다.
import { sizeText } from './logic.js';

export const NAMES = { pdf: 'PDF', docx: '워드', pptx: '파워포인트', hwpx: '한글(hwpx)', hwp: '한글(hwp)' };

const inflate = async (bytes, kind) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream(kind))).arrayBuffer());
const xml = (text) => new DOMParser().parseFromString(text, 'text/xml');
const all = (node, name) => [...node.getElementsByTagName(name)];
const add = (map, key, n) => { if (key && n) map.set(key, (map.get(key) ?? 0) + n); };
const top = (map) => [...map].sort((a, b) => b[1] - a[1]).map(([key]) => key);

// docx, pptx, hwpx는 모두 zip이다. 목차를 읽고 필요한 것만 푼다
async function unzip(buffer) {
  const [view, bytes, text] = [new DataView(buffer), new Uint8Array(buffer), new TextDecoder()];
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('파일이 깨졌거나 암호가 걸려 있어요');
  const files = new Map();
  for (let i = 0, at = view.getUint32(end + 16, true); i < view.getUint16(end + 10, true); i++) {
    const [name, extra, note] = [28, 30, 32].map((n) => view.getUint16(at + n, true));
    files.set(text.decode(bytes.subarray(at + 46, at + 46 + name)), { way: view.getUint16(at + 10, true), size: view.getUint32(at + 20, true), start: view.getUint32(at + 42, true) });
    at += 46 + name + extra + note;
  }
  return {
    names: [...files.keys()],
    async read(name) {
      const file = files.get(name);
      if (!file) return null;
      const from = file.start + 30 + view.getUint16(file.start + 26, true) + view.getUint16(file.start + 28, true);
      const packed = bytes.subarray(from, from + file.size);
      return xml(text.decode(file.way ? await inflate(packed, 'deflate-raw') : packed));
    },
  };
}
async function officeInfo(zip) {
  const [core, app] = [await zip.read('docProps/core.xml'), await zip.read('docProps/app.xml')];
  const first = (doc, name) => (doc && all(doc, name)[0]?.textContent.trim()) || '';
  return { people: [first(core, 'dc:creator'), first(core, 'cp:lastModifiedBy')], pages: Number(first(app, 'Pages')) || null };
}

async function docx(zip) {
  const [doc, styles, theme, comments] = [await zip.read('word/document.xml'), await zip.read('word/styles.xml'), await zip.read('word/theme/theme1.xml'), await zip.read('word/comments.xml')];
  if (!doc) throw new Error('워드 문서가 아니에요');
  const child = (node, name) => [...(node?.children ?? [])].find((c) => c.tagName === name);
  const themeFont = (key) => {
    const group = theme && all(theme, key.startsWith('major') ? 'a:majorFont' : 'a:minorFont')[0];
    if (!group) return '';
    return (key.endsWith('EastAsia') && (child(group, 'a:ea')?.getAttribute('typeface') || all(group, 'a:font').find((f) => f.getAttribute('script') === 'Hang')?.getAttribute('typeface'))) || child(group, 'a:latin')?.getAttribute('typeface') || '';
  };
  const look = (rPr) => {
    const fonts = child(rPr, 'w:rFonts');
    const pickFont = (name) => (fonts?.getAttribute(`w:${name}Theme`) && themeFont(fonts.getAttribute(`w:${name}Theme`))) || fonts?.getAttribute(`w:${name}`) || '';
    return { ko: pickFont('eastAsia'), en: pickFont('ascii'), size: Number(child(rPr, 'w:sz')?.getAttribute('w:val')) / 2 || 0 };
  };
  const merge = (...looks) => looks.reduce((a, b) => ({ ko: b.ko || a.ko, en: b.en || a.en, size: b.size || a.size }));
  const byId = new Map((styles ? all(styles, 'w:style') : []).map((s) => [s.getAttribute('w:styleId'), s]));
  const ofStyle = (id, depth = 0) => {
    const style = byId.get(id);
    return style && depth < 10 ? merge(ofStyle(child(style, 'w:basedOn')?.getAttribute('w:val'), depth + 1), look(child(style, 'w:rPr'))) : { ko: '', en: '', size: 0 };
  };
  const base = merge({ ko: '', en: '', size: 10 }, look(child(child(styles && all(styles, 'w:docDefaults')[0], 'w:rPrDefault'), 'w:rPr')));
  const normal = [...byId.values()].find((s) => s.getAttribute('w:type') === 'paragraph' && s.getAttribute('w:default') === '1')?.getAttribute('w:styleId');
  const paragraphOf = (node) => { while (node.tagName !== 'w:p') node = node.parentNode; return node; };
  const [fonts, sizes] = [new Map(), new Map()];
  let text = '';
  for (const p of all(doc, 'w:p')) {
    const own = merge(base, ofStyle(child(child(p, 'w:pPr'), 'w:pStyle')?.getAttribute('w:val') ?? normal));
    for (const r of all(p, 'w:r')) {
      if (paragraphOf(r) !== p) continue; // 글상자 안의 글은 글상자의 문단에서 센다
      const words = all(r, 'w:t').map((t) => t.textContent).join('');
      if (!words) continue;
      const rPr = child(r, 'w:rPr');
      const now = merge(own, ofStyle(child(rPr, 'w:rStyle')?.getAttribute('w:val')), look(rPr));
      const ko = (words.match(/[ㄱ-ㅎ가-힣]/g) ?? []).length;
      const en = words.replace(/[\sㄱ-ㅎ가-힣]/g, '').length;
      add(fonts, now.ko, ko); add(fonts, now.en, en); add(sizes, now.size, ko + en);
      text += words;
    }
    text += '\n';
  }
  return { ...(await officeInfo(zip)), fonts: top(fonts), sizes: top(sizes), text, comments: comments ? all(comments, 'w:comment').length : 0, changes: all(doc, 'w:ins').length + all(doc, 'w:del').length };
}

async function pptx(zip) {
  const [fonts, sizes] = [new Map(), new Map()];
  const theme = await zip.read('ppt/theme/theme1.xml');
  const themeFont = (name) => {
    const group = theme && /^\+m[jn]-/.test(name) && all(theme, name.startsWith('+mj') ? 'a:majorFont' : 'a:minorFont')[0];
    return group ? all(group, name.endsWith('ea') ? 'a:ea' : 'a:latin')[0]?.getAttribute('typeface') || all(group, 'a:latin')[0]?.getAttribute('typeface') : name;
  };
  const slides = zip.names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
  let text = '';
  for (const name of slides) {
    for (const r of all(await zip.read(name), 'a:r')) {
      const words = all(r, 'a:t').map((t) => t.textContent).join('');
      const rPr = all(r, 'a:rPr')[0];
      const font = rPr && (all(rPr, 'a:ea')[0] ?? all(rPr, 'a:latin')[0])?.getAttribute('typeface');
      add(fonts, themeFont(font ?? '+mn-ea'), words.length);
      add(sizes, Number(rPr?.getAttribute('sz')) / 100, words.length);
      text += `${words}\n`;
    }
  }
  return { ...(await officeInfo(zip)), pages: slides.length, fonts: top(fonts), sizes: top(sizes), text, comments: zip.names.filter((n) => /^ppt\/comments\//.test(n)).length, notes: zip.names.filter((n) => /^ppt\/notesSlides\/notesSlide/.test(n)).length };
}

async function hwpx(zip) {
  const header = await zip.read('Contents/header.xml');
  if (!header) throw new Error('한글 문서가 아니에요');
  const [fonts, sizes] = [new Map(), new Map()];
  const faces = all(header, 'hh:fontface').find((f) => f.getAttribute('lang') === 'HANGUL');
  const face = new Map((faces ? all(faces, 'hh:font') : []).map((f) => [f.getAttribute('id'), f.getAttribute('face')]));
  const looks = new Map(all(header, 'hh:charPr').map((c) => [c.getAttribute('id'), { size: Number(c.getAttribute('height')) / 100, font: face.get(all(c, 'hh:fontRef')[0]?.getAttribute('hangul')) }]));
  let text = '';
  for (const name of zip.names.filter((n) => /^Contents\/section\d+\.xml$/.test(n))) {
    for (const run of all(await zip.read(name), 'hp:run')) {
      const words = [...run.children].filter((c) => c.tagName === 'hp:t').map((t) => t.textContent).join('');
      const look = looks.get(run.getAttribute('charPrIDRef'));
      add(fonts, look?.font, words.length); add(sizes, look?.size, words.length);
      text += `${words}\n`;
    }
  }
  const about = await zip.read('Contents/content.hpf');
  const people = about ? all(about, 'opf:meta').filter((m) => ['creator', 'lastsaveby'].includes(m.getAttribute('name'))).map((m) => m.textContent.trim()) : [];
  return { people, pages: null, fonts: top(fonts), sizes: top(sizes), text, comments: 0 };
}

// PDF에서는 쪽수, 글꼴, 만든 사람만 찾는다. 압축된 목차(ObjStm)를 풀어야 보이는 것이 많다
async function pdf(buffer) {
  const bytes = new Uint8Array(buffer);
  const latin = new TextDecoder('latin1');
  let raw = latin.decode(bytes);
  if (!raw.startsWith('%PDF')) throw new Error('PDF가 아니거나 깨진 파일이에요');
  if (/\/Encrypt\s+\d+\s+\d+\s+R/.test(raw)) return { locked: true, people: [], fonts: [], sizes: [], pages: null };
  const packed = [...raw.matchAll(/\/Type\s*\/ObjStm\b/g)];
  for (const { index } of packed) {
    const from = raw.indexOf('stream', index);
    const start = from + (raw[from + 6] === '\r' ? 8 : 7);
    const length = Number(raw.slice(raw.lastIndexOf('obj', index), from).match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/)?.[1]) || raw.indexOf('endstream', start) - start;
    try { raw += `\n${latin.decode(await inflate(bytes.subarray(start, start + length), 'deflate'))}`; } catch { /* 못 푸는 덩어리는 건너뛴다 */ }
  }
  const unescape = (s) => {
    let out = s.replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (_, c) => (/[0-7]/.test(c) ? String.fromCharCode(parseInt(c, 8)) : { n: '\n', r: '\r', t: '\t' }[c] ?? c));
    const codes = Uint8Array.from(out, (c) => c.charCodeAt(0));
    if (codes[0] === 0xfe && codes[1] === 0xff) out = new TextDecoder('utf-16be').decode(codes.subarray(2));
    else if (codes[0] === 0xef && codes[1] === 0xbb) out = new TextDecoder().decode(codes.subarray(3));
    return out.trim();
  };
  const info = (key) => {
    const [, plain, hex] = raw.match(new RegExp(`/${key}\\s*(?:\\(((?:\\\\[\\s\\S]|[^\\\\)])*)\\)|<([0-9A-Fa-f\\s]+)>)`)) ?? [];
    return plain != null ? unescape(plain) : hex ? unescape(String.fromCharCode(...hex.replace(/\s/g, '').match(/../g).map((x) => parseInt(x, 16)))) : '';
  };
  const counts = [...raw.matchAll(/\/Type\s*\/Pages\b/g)].map(({ index }) => {
    const around = raw.slice(raw.lastIndexOf('<<', index), index + 4000).split('endobj')[0];
    return Number(around.match(/\/Count\s+(\d+)/)?.[1]) || 0;
  });
  const pages = [...raw.matchAll(/\/Type\s*\/Page(?![a-zA-Z])/g)].length || Math.max(0, ...counts) || null;
  const names = [...raw.matchAll(/\/BaseFont\s*\/([^\s/<>[\]()]+)/g)].map(([, n]) => n.replace(/#([0-9A-Fa-f]{2})/g, (_, x) => String.fromCharCode(parseInt(x, 16))).replace(/^[A-Z]{6}\+/, ''));
  const readable = (name) => { try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(name, (c) => c.charCodeAt(0))); } catch { return new TextDecoder('euc-kr').decode(Uint8Array.from(name, (c) => c.charCodeAt(0))); } };
  return { people: [info('Author')], pages, fonts: [...new Set(names.map(readable))], sizes: [], scanned: !names.length };
}

export const kindOf = (name) => name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '';
export async function look(file) {
  const kind = kindOf(file.name);
  if (!['pdf', 'docx', 'pptx', 'hwpx'].includes(kind)) return null;
  const buffer = await file.arrayBuffer();
  if (kind === 'pdf') return pdf(buffer);
  const info = await { docx, pptx, hwpx }[kind](await unzip(buffer));
  return { ...info, people: [...new Set(info.people.filter(Boolean))] };
}

// 파일 하나를 조건에 맞춰 본 결과. [상태, 글]의 목록이고 상태는 good, bad, look(직접 볼 것)
export function verdict(file, info, want) {
  const out = [];
  const say = (state, text) => out.push([state, text]);
  const kind = kindOf(file.name);
  const words = want.words.split(',').map((w) => w.trim()).filter(Boolean);
  const plain = file.name.normalize('NFC');
  const missing = words.filter((w) => !plain.includes(w.normalize('NFC')));
  if (words.length) say(missing.length ? 'bad' : 'good', missing.length ? `파일 이름에 빠진 말: ${missing.join(', ')}` : '파일 이름에 필요한 말이 다 있어요');
  if (/\(\d+\)|복사본|copy|최종|진짜|수정본/i.test(plain)) say('look', '파일 이름에 (1), 최종, 복사본 같은 말이 남아 있어요');
  if (/[\\/:*?"<>|]/.test(plain)) say('bad', '파일 이름에 쓸 수 없는 글자가 있어요');
  if (want.kind) say(kind === want.kind ? 'good' : 'bad', kind === want.kind ? `${NAMES[kind]} 파일이에요` : `${NAMES[want.kind]} 파일이 아니에요`);
  if (want.mb) say(file.size <= Number(want.mb) * 1024 * 1024 ? 'good' : 'bad', `크기가 ${sizeText(file.size)}예요. ${want.mb}MB까지 낼 수 있어요`);
  else say('good', `크기는 ${sizeText(file.size)}예요`);
  if (file.size === 0) say('bad', '빈 파일이에요');
  if (!info) { say('look', kind === 'hwp' ? 'hwp는 이름과 크기만 볼 수 있어요. PDF로 저장해서 넣으면 쪽수와 글꼴도 봐요' : '이 형식은 이름과 크기만 볼 수 있어요'); return out; }
  if (info.locked) { say('bad', '암호가 걸린 PDF예요. 받는 사람이 열지 못할 수 있어요'); return out; }
  const unit = kind === 'pptx' ? '장' : '쪽';
  if (info.pages) {
    const [low, high] = [want.min && info.pages < Number(want.min), want.max && info.pages > Number(want.max)];
    say(low || high ? 'bad' : 'good', `${info.pages}${unit}이에요${low ? `. ${want.min}${unit}보다 적어요` : high ? `. ${want.max}${unit}보다 많아요` : ''}${kind === 'docx' ? ' (워드가 마지막으로 저장할 때 센 수)' : ''}`);
  } else say('look', '쪽수를 읽지 못했어요. 파일을 열어 직접 확인해 주세요');
  if (info.fonts.length) say(info.fonts.length > 4 ? 'look' : 'good', `글꼴: ${info.fonts.slice(0, 6).join(', ')}${info.fonts.length > 4 ? `. ${info.fonts.length}가지가 섞여 있어요` : ''}`);
  if (info.scanned) say('look', '글자가 없는 PDF예요. 스캔한 사진이면 검색이나 복사가 안 돼요');
  if (info.sizes.length) {
    const [most] = info.sizes;
    say(want.size && most !== Number(want.size) ? 'bad' : 'good', `가장 많이 쓴 글자 크기는 ${most}포인트예요${want.size && most !== Number(want.size) ? `. ${want.size}포인트로 내야 해요` : ''}`);
  } else if (want.size && kind === 'pdf') say('look', 'PDF에서는 글자 크기를 볼 수 없어요. 원본 파일을 넣어 보세요');
  if (info.people.filter(Boolean).length) say('look', `파일 속에 만든 사람 이름이 남아 있어요: ${info.people.filter(Boolean).join(', ')}`);
  if (info.comments) say('bad', `메모가 ${info.comments}개 남아 있어요`);
  if (info.changes) say('bad', '변경 내용 추적이 남아 있어요. 검토 탭에서 모두 적용해 주세요');
  if (info.notes) say('look', `발표자 노트가 ${info.notes}장에 있어요. 보여도 되는지 확인해 주세요`);
  const left = info.text?.match(/내용을 입력|텍스트를 입력|제목을 입력|여기에 입력|Lorem ipsum|TODO|[○◯]{2,}|(?<![A-Za-z])X{3,}(?![A-Za-z])/i)?.[0];
  if (left) say('bad', `채우지 않은 곳이 있는 것 같아요: "${left}"`);
  return out;
}
