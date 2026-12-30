// 사진을 새로 그려서 줄인다. 새로 그리면 찍은 곳과 시각 같은 숨은 정보도 함께 사라진다.
import { h } from './ui.js';

const LONG = 1600;
const read = (file) => createImageBitmap(file).catch(() => null);

async function draw(photo, name) {
  const scale = Math.min(1, LONG / Math.max(photo.width, photo.height));
  const canvas = h('canvas', { width: Math.round(photo.width * scale), height: Math.round(photo.height * scale) });
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(photo, 0, 0, canvas.width, canvas.height);
  photo.close();
  const drawn = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
  return drawn && new File([drawn], `${name.replace(/\.[^.]*$/, '')}.jpg`, { type: 'image/jpeg' });
}

// 나만 보는 사진. 휴대폰 사진은 한 장이 몇 MB라 큰 것만 줄이고, 못 여는 형식은 그대로 둔다
export async function shrink(file) {
  const photo = file.type === 'image/gif' ? null : await read(file);
  if (!photo || (Math.max(photo.width, photo.height) <= LONG && file.size < 1024 * 1024)) return file;
  return (await draw(photo, file.name)) ?? file;
}

// 누구나 보는 사진. 찍은 곳이 남지 않게 반드시 새로 그리고, 그러지 못하면 올리지 않는다
export async function redraw(file) {
  const photo = await read(file);
  const clean = photo && await draw(photo, file.name);
  if (!clean) throw new Error(`${file.name}: 이 브라우저가 열지 못하는 사진이에요. JPG나 PNG로 바꿔서 올려 주세요`);
  return clean;
}
