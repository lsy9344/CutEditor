// 튜토리얼 ①프레임 ②달력 ③글씨 ④스티커 ⑤내 사진 스티커 단계와 오른쪽 편집 카드의 ⑥AI 얼굴 보정 ⑦바닥 얼룩 지우기 ⑧사진 색 ⑨프레임 색
// 단계의 시연 그림을 만듭니다(사람이 필요할 때 직접 돌리는 스크립트, 빌드에 연결하지 않음).
//
// 사용법
//   node scripts/build-tutorial-demos.mjs <가족사진> <오린 아이 PNG> <오린 가족 PNG> <전신 가족사진> [출력 폴더]
//   출력 폴더를 빼면 public/tutorial/에 단계마다 <단계>-demo.webp(반복 애니메이션)와 <단계>-demo-still.png(정지 한 장)를
//   씁니다. 단계는 frames, calendar, text, sticker, cutout, erase, color, frameColor입니다(16개 파일).
//   ⑥ 얼굴 보정 시연 두 파일(face-demo.webp, face-demo-still.png)만 만들기: node scripts/build-tutorial-demos.mjs --face <가족사진> [출력 폴더]
//   가족사진은 위쪽 ①~⑤ 시연에 쓰인 family-9x16.png를 사용합니다.
//   ffmpeg(libwebp_anim, drawtext 포함)와 ffprobe가 PATH에 있어야 합니다. 예: sudo apt install ffmpeg / brew install ffmpeg
//
// 지금 들어 있는 시연 사진(원본은 저장소에 넣지 않음)
//   가족사진(①~⑤): AI로 만든 실사풍 가족사진입니다(Codex image_gen, 2026-11-24 생성). 실존 인물이 아닙니다. 세로 9:16, 941×1672.
//   오린 아이 PNG는 이 앱의 '내 사진 스티커'에서 사람을 '눌러서 고르기'로 아이 얼굴을 눌러 만들고(흰 테두리 켬)
//   '이 스티커만 저장'으로 받은 그대로입니다. ①·②에 크게 넣는 얼굴 자리를 찾는 데만 씁니다.
//   오린 가족 PNG(⑤)는 같은 사진을 처음 그대로 '사람'으로 오려(사진 속 사람을 모두 오림) 받은 그대로입니다. 손님이 [오리기]를
//   눌렀을 때 실제로 나오는 결과와 같아야 하므로, 한 사람만 오린 PNG를 ⑤에 쓰지 않습니다.
//   전신 가족사진(⑦~⑨): AI로 만든 실사풍 전신 가족사진입니다(Codex image_gen, 2026-11-24 생성). 실존 인물이 아닙니다.
//   세로 9:16, 941×1672, 바닥이 깨끗한 사진입니다. ⑦의 얼룩은 이 스크립트가 그려 넣습니다(STAINS).
//
// 매장 사진으로 바꾸는 방법
//   1. 세로 9:16 사진을 고릅니다. 위쪽 1/3쯤은 글씨·스티커가 들어갈 단순한 여백이면 좋습니다.
//   2. 앱에 사진을 넣고 '내 사진 스티커'에서 '사람'으로 오린 뒤, 뒤집거나 지우지 않은 채 '이 스티커만 저장'으로 PNG를 받습니다
//      (오린 가족 PNG). 이어서 '눌러서 고르기'로 한 사람만 오려 같은 방법으로 PNG를 받습니다(오린 아이 PNG).
//   3. 앱에 넣은 원본 사진과 받은 PNG 둘을 이 스크립트에 넣습니다. 스크립트가 PNG가 사진의 어디에서 오렸는지 스스로 찾습니다.
//      ①의 아래 칸과 ②의 동그라미 칸에 크게 넣는 얼굴도 그 자리(오린 사람의 얼굴 둘레)에서 잘라 냅니다.
//      ③의 글씨를 바꾸려면 아래 DEMO_TEXT를 고칩니다.
//   4. 전신 사진은 발 아래 바닥이 깨끗한 세로 9:16 사진을 씁니다. 발 앞 빈 바닥에 얼룩이 오도록 STAINS와 붓길
//      ERASE_STROKE를 옮기고(붓이 얼룩을 다 덮지 못하면 스크립트가 멈추고 알려 줌), ⑨의 두 칸에 넣을 자리는
//      FRAME_FILL_CROPS로 고릅니다.
//   5. public/tutorial/의 열여섯 파일을 눈으로 확인하고 커밋합니다(각 WebP 150KB, PNG 80KB 이하. 스크립트가 넣기 전에,
//      tests/ui/tutorialSteps.test.ts가 커밋 전에 확인). 열여섯 개가 다 만들어지고 한도 안일 때만 폴더를 바꿉니다.
//
// 그림 속 글자: ③의 DEMO_TEXT와, ② 왼쪽 판의 앱 메뉴·버튼 이름(프레임, 달력, 3개월, 6개월, 12개월, 크레용, 숲속 수채화),
// ⑤ 사진 카드의 '오리기'와 앱의 작업 중 안내 '만드는 중…', ⑦~⑨ 왼쪽 판의 앱 버튼 이름(얼룩/지우기, 따뜻하게, 자세히, 밝기, 선명하게, 색감, 따뜻함, 숫자 0·5·10·15·30, 프레임 색/바꾸기)입니다.
// ②의 달력 장·디자인 썸네일은 앱의 달력 그림(public/templates/calendar) 그대로입니다.
// 글꼴은 scripts/tutorial-assets/NotoSansKR-Light.ttf입니다. 파일의 이름 표(name ID 13)에 'SIL Open Font License, Version 1.1'이 적혀 있어 상업 이용과 그림으로 넣기가 됩니다. ♥(U+2665)도 이 글꼴에 있습니다.
//
// 만드는 방법: 장면 합성은 이 스크립트가 RGBA 화소로 직접 합니다(마우스 화살표의 이동·누름 물결·끌기·'톡'을 장마다 계산해야
// 해서 FFmpeg 필터 식으로는 지나치게 복잡해짐). FFmpeg는 사진·스티커 읽기와 크기 조정, 글자 그리기, 인코딩을 맡습니다.
// ⑧의 색 바꾸기는 앱의 색 보정 계산(src/photo/photoAdjust.ts)을 그대로 불러 씁니다(Node가 .ts를 바로 읽음, Node 23.6 이상).
// 인코딩은 반드시 libwebp_anim입니다(일반 libwebp는 장면 사이 중복을 못 줄여 열 배 넘게 커짐). 손실 인코딩은 앞 장과 차이가
// 작은 8×8 칸을 그대로 두므로, 사진 전체가 여러 장에 걸쳐 조금씩 바뀌는 장면은 만들지 않습니다(네모 얼룩이 남음).
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyPhotoAdjust } from '../src/photo/photoAdjust.ts';
import { PHOTO_ADJUST_FIELDS, PHOTO_PRESETS } from '../src/photo/photoEdits.ts';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const FONT_PATH = join(REPO, 'scripts', 'tutorial-assets', 'NotoSansKR-Light.ttf');
const STICKER_DIR = join(REPO, 'public', 'stickers');
const DEMO_TEXT = '하은이 다섯 살 ♥';

const FPS = 15;
// 화면 크기 186×196을 2배로 만듭니다. src/ui/tutorialSteps.ts의 getTutorialDemoImage와 같아야 하며
// tests/ui/tutorialSteps.test.ts가 파일 크기를 확인합니다. 아래 좌표는 모두 2배 기준 px입니다.
const WIDTH = 372;
const HEIGHT = 392;
// 앱 스타일: 검정 테두리와 오프셋 그림자, 색은 src/components/components.css의 토큰 값
const BORDER = 6;
const SHADOW = 8;
const ITEM_BORDER = 4;
const ITEM_SHADOW = 4;
const COLORS = {
  tooltip: [255, 255, 255], // --linear-neutral-600(말풍선 바탕)
  ink: [0, 0, 0],
  panel: [255, 249, 245], // --linear-neutral-700
  slot: [245, 235, 230], // --linear-neutral-900
  primary: [227, 213, 202], // --linear-primary-500(글씨 넣기 버튼)
  selected: [255, 183, 3], // --linear-accent-warning(고른 칸 배치 카드)
  heart: [230, 57, 70], // --linear-accent-error(글씨의 ♥)
  thumbPhoto: [217, 217, 217], // 칸 배치의 빈 사진 칸
  white: [255, 255, 255],
};
const WORKING_MAX_SIDE = 2048; // src/photo/cutoutRender.ts CUTOUT_WORKING_MAX_SIDE: 오린 PNG는 이 크기의 작업 사진에서 잘립니다
// 파일 용량 한도(tests/ui/tutorialSteps.test.ts의 ANIMATION_MAX_BYTES·STILL_MAX_BYTES와 같음)
const ANIMATION_MAX_BYTES = 150 * 1024;
const STILL_MAX_BYTES = 80 * 1024;
const MATCH_MAX_DIFF = 16; // 사진과 PNG가 맞는지 판단하는 평균 화소 차이 한도(0~255)

// 네 시연이 함께 쓰는 무대: 왼쪽 목록 패널 + 오른쪽 세로 9:16 인화지
const PRINT = { width: 200, height: 356 };
const PRINT_CARD = { x: WIDTH - 4 - SHADOW - (PRINT.width + BORDER * 2), y: 8 };
const PRINT_INNER = { x: PRINT_CARD.x + BORDER, y: PRINT_CARD.y + BORDER };
const PANEL_CARD = { x: 8, y: 8, width: PRINT_CARD.x - 16 - 8, height: PRINT.height + BORDER * 2 };
const PANEL_INNER = { x: PANEL_CARD.x + BORDER, y: PANEL_CARD.y + BORDER, width: PANEL_CARD.width - BORDER * 2, height: PANEL_CARD.height - BORDER * 2 };
const PANEL_CENTER_X = PANEL_INNER.x + PANEL_INNER.width / 2;
// 인화지 안쪽 좌표(0,0 = 사진 왼쪽 위)를 무대 좌표로
const onPrint = (x, y) => ({ x: PRINT_INNER.x + x, y: PRINT_INNER.y + y });
const CURSOR_REST = onPrint(172, 318); // 화살표가 쉬는 자리(반복 처음과 끝, 인화지 오른쪽 아래 구석)
const LOOP_FADE_FRAMES = 6; // 끝에서 처음 장면으로 겹쳐 돌아가는 장 수
const TOC_SCALES = [1.14, 1.2, 1.1, 1.03, 0.99, 1]; // 놓은 뒤 '톡'
const RIPPLE_FRAMES = 7;

class DemoBuildError extends Error {}

const fail = (message) => {
  throw new DemoBuildError(message);
};

const run = (command, args, options = {}) => execFileSync(command, args, { maxBuffer: 256 * 1024 * 1024, ...options });

const checkFfmpeg = () => {
  for (const tool of ['ffmpeg', 'ffprobe']) {
    const probe = spawnSync(tool, ['-version'], { encoding: 'utf8' });
    if (probe.error || probe.status !== 0) {
      fail(`${tool}를 찾지 못했습니다. ffmpeg를 설치한 뒤 다시 돌려 주세요(예: sudo apt install ffmpeg, brew install ffmpeg).`);
    }
  }
  const encoders = spawnSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' }).stdout ?? '';
  if (!/\blibwebp_anim\b/.test(encoders)) fail('이 ffmpeg에는 libwebp_anim 인코더가 없습니다. libwebp를 켜고 빌드된 ffmpeg가 필요합니다.');
  const filters = spawnSync('ffmpeg', ['-hide_banner', '-filters'], { encoding: 'utf8' }).stdout ?? '';
  if (!/\bdrawtext\b/.test(filters)) fail('이 ffmpeg에는 drawtext 필터가 없습니다. libfreetype을 켜고 빌드된 ffmpeg가 필요합니다.');
};

const readSize = (path) => {
  const output = run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', path], { encoding: 'utf8' });
  const [width, height] = output.trim().split(',').map(Number);
  if (!width || !height) fail(`그림 크기를 읽지 못했습니다: ${path}`);
  return { width, height };
};

// 그림 파일을 정해진 크기의 RGBA 화소로 읽습니다. filter를 주면 크기 조정 대신 그 필터를 씁니다.
const readRgba = (path, width, height, filter = `scale=${width}:${height}:flags=lanczos`) => {
  const data = run('ffmpeg', ['-v', 'error', '-i', path, '-vf', `${filter},format=rgba`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-']);
  if (data.length !== width * height * 4) fail(`그림을 읽지 못했습니다: ${path}`);
  return { width, height, data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length) };
};

// ---- 오린 PNG가 사진의 어디에서 잘렸는지 찾기 ----

// 앱이 오릴 때 쓰는 작업 사진 크기(긴 변 2048 이하)
const getWorkingSize = ({ width, height }) => {
  const longSide = Math.max(width, height);
  if (longSide <= WORKING_MAX_SIDE) return { width, height };
  const scale = WORKING_MAX_SIDE / longSide;
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
};

// 오린 PNG의 불투명한 안쪽 화소(흰 테두리 제외)를 고릅니다. 많으면 고르게 줄입니다.
const pickStickerPoints = ({ data, width, height }, limit) => {
  const points = [];
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4;
    const isWhite = data[offset] >= 250 && data[offset + 1] >= 250 && data[offset + 2] >= 250;
    if (data[offset + 3] === 255 && !isWhite) points.push(index);
  }
  const step = Math.max(1, Math.ceil(points.length / limit));
  return points.filter((_, order) => order % step === 0).map((index) => ({
    x: index % width,
    y: Math.floor(index / width),
    color: [data[index * 4], data[index * 4 + 1], data[index * 4 + 2]],
  }));
};

const meanDifference = (photo, points, dx, dy, limit) => {
  let sum = 0;
  const budget = limit * points.length * 3;
  for (const { x, y, color } of points) {
    const offset = ((y + dy) * photo.width + (x + dx)) * 4;
    sum += Math.abs(photo.data[offset] - color[0]) + Math.abs(photo.data[offset + 1] - color[1]) + Math.abs(photo.data[offset + 2] - color[2]);
    if (sum > budget) return Infinity;
  }
  return sum / (points.length * 3);
};

const searchOffset = (photo, points, stickerSize, range) => {
  let best = { dx: 0, dy: 0, difference: Infinity };
  const xMax = Math.min(range.x1, photo.width - stickerSize.width);
  const yMax = Math.min(range.y1, photo.height - stickerSize.height);
  for (let dy = Math.max(0, range.y0); dy <= yMax; dy += 1) {
    for (let dx = Math.max(0, range.x0); dx <= xMax; dx += 1) {
      const difference = meanDifference(photo, points, dx, dy, best.difference);
      if (difference < best.difference) best = { dx, dy, difference };
    }
  }
  return best;
};

// 1/4 크기로 훑고 원래 크기에서 다듬습니다.
const locateSticker = (photoPath, cutoutPath, working, sticker) => {
  const coarse = 4;
  const smallPhoto = { width: Math.round(working.width / coarse), height: Math.round(working.height / coarse) };
  const smallSticker = { width: Math.round(sticker.width / coarse), height: Math.round(sticker.height / coarse) };
  const coarsePoints = pickStickerPoints(readRgba(cutoutPath, smallSticker.width, smallSticker.height, `scale=${smallSticker.width}:${smallSticker.height}:flags=area`), 3000);
  if (coarsePoints.length < 50) fail('오린 PNG에 불투명한 부분이 거의 없습니다.');
  const first = searchOffset(readRgba(photoPath, smallPhoto.width, smallPhoto.height, `scale=${smallPhoto.width}:${smallPhoto.height}:flags=area`), coarsePoints, smallSticker, { x0: 0, y0: 0, x1: Infinity, y1: Infinity });
  const finePoints = pickStickerPoints(readRgba(cutoutPath, sticker.width, sticker.height, `scale=${sticker.width}:${sticker.height}:flags=area`), 20000);
  const reach = coarse * 2;
  const fine = searchOffset(readRgba(photoPath, working.width, working.height, `scale=${working.width}:${working.height}:flags=area`), finePoints, sticker, {
    x0: first.dx * coarse - reach, x1: first.dx * coarse + reach, y0: first.dy * coarse - reach, y1: first.dy * coarse + reach,
  });
  if (fine.difference > MATCH_MAX_DIFF) {
    fail(`오린 PNG가 이 사진에서 나온 것 같지 않습니다(평균 차이 ${fine.difference.toFixed(1)}). 같은 사진을 뒤집거나 고치지 않고 오렸는지 확인해 주세요.`);
  }
  return { x: fine.dx, y: fine.dy, difference: fine.difference };
};

// ---- 화소 그리기 ----

const createImage = (width, height, color = null) => {
  const image = { width, height, data: new Uint8ClampedArray(width * height * 4) };
  if (color) fillRect(image, 0, 0, width, height, color);
  return image;
};

const copyImage = (image) => ({ width: image.width, height: image.height, data: new Uint8ClampedArray(image.data) });

// 한 화소에 색을 덮습니다(source-over). 바탕이 투명할 수 있는 스프라이트에도 맞게 알파를 합칩니다.
const blendPixel = (image, x, y, r, g, b, alpha) => {
  if (alpha <= 0 || x < 0 || y < 0 || x >= image.width || y >= image.height) return;
  const offset = (y * image.width + x) * 4;
  const data = image.data;
  const baseAlpha = data[offset + 3] / 255;
  const outAlpha = alpha + baseAlpha * (1 - alpha);
  if (outAlpha <= 0) return;
  const keep = (baseAlpha * (1 - alpha)) / outAlpha;
  const add = alpha / outAlpha;
  data[offset] = r * add + data[offset] * keep;
  data[offset + 1] = g * add + data[offset + 1] * keep;
  data[offset + 2] = b * add + data[offset + 2] * keep;
  data[offset + 3] = outAlpha * 255;
};

function fillRect(image, x, y, width, height, [r, g, b]) {
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(image.width, Math.round(x + width));
  const y1 = Math.min(image.height, Math.round(y + height));
  for (let py = y0; py < y1; py += 1) {
    for (let px = x0; px < x1; px += 1) blendPixel(image, px, py, r, g, b, 1);
  }
}

// 앱의 상자 모양: 오프셋 그림자 → 검정 테두리 → 안쪽 색. (x, y)는 테두리 바깥 왼쪽 위입니다.
const drawCard = (image, x, y, innerWidth, innerHeight, fill, { border = BORDER, shadow = SHADOW } = {}) => {
  const outerWidth = innerWidth + border * 2;
  const outerHeight = innerHeight + border * 2;
  if (shadow > 0) fillRect(image, x + shadow, y + shadow, outerWidth, outerHeight, COLORS.ink);
  fillRect(image, x, y, outerWidth, outerHeight, COLORS.ink);
  fillRect(image, x + border, y + border, innerWidth, innerHeight, fill);
};

// 스프라이트를 (x, y)에 그대로 그립니다.
const drawImage = (target, sprite, x, y) => {
  const left = Math.round(x);
  const top = Math.round(y);
  for (let sy = 0; sy < sprite.height; sy += 1) {
    for (let sx = 0; sx < sprite.width; sx += 1) {
      const offset = (sy * sprite.width + sx) * 4;
      const a = sprite.data[offset + 3] / 255;
      if (a > 0) blendPixel(target, left + sx, top + sy, sprite.data[offset], sprite.data[offset + 1], sprite.data[offset + 2], a);
    }
  }
};

// 스프라이트를 가운데 (cx, cy)에 scale배로 그립니다(쌍선형, 미리 곱한 알파로 가장자리가 어두워지지 않게).
const drawScaled = (target, sprite, cx, cy, scale) => {
  if (Math.abs(scale - 1) < 1e-6) {
    drawImage(target, sprite, cx - sprite.width / 2, cy - sprite.height / 2);
    return;
  }
  const width = sprite.width * scale;
  const height = sprite.height * scale;
  const x0 = Math.floor(cx - width / 2);
  const y0 = Math.floor(cy - height / 2);
  const x1 = Math.ceil(cx + width / 2);
  const y1 = Math.ceil(cy + height / 2);
  const sample = (sx, sy, channel) => sprite.data[(sy * sprite.width + sx) * 4 + channel];
  for (let ty = y0; ty < y1; ty += 1) {
    for (let tx = x0; tx < x1; tx += 1) {
      const fx = (tx + 0.5 - (cx - width / 2)) / scale - 0.5;
      const fy = (ty + 0.5 - (cy - height / 2)) / scale - 0.5;
      if (fx < -0.5 || fy < -0.5 || fx > sprite.width - 0.5 || fy > sprite.height - 0.5) continue;
      const ix = Math.max(0, Math.min(sprite.width - 2, Math.floor(fx)));
      const iy = Math.max(0, Math.min(sprite.height - 2, Math.floor(fy)));
      const wx = Math.max(0, Math.min(1, fx - ix));
      const wy = Math.max(0, Math.min(1, fy - iy));
      const corners = [[ix, iy, (1 - wx) * (1 - wy)], [ix + 1, iy, wx * (1 - wy)], [ix, iy + 1, (1 - wx) * wy], [ix + 1, iy + 1, wx * wy]];
      let a = 0;
      let r = 0;
      let g = 0;
      let b = 0;
      for (const [sx, sy, weight] of corners) {
        const pa = (sample(sx, sy, 3) / 255) * weight;
        a += pa;
        r += sample(sx, sy, 0) * pa;
        g += sample(sx, sy, 1) * pa;
        b += sample(sx, sy, 2) * pa;
      }
      if (a > 0) blendPixel(target, tx, ty, r / a, g / a, b / a, a);
    }
  }
};

// 가장자리를 부드럽게 칠한 원 고리(누름 물결)
const drawRing = (image, cx, cy, radius, thickness, [r, g, b], alpha) => {
  const reach = Math.ceil(radius + thickness);
  for (let py = Math.floor(cy - reach); py <= Math.ceil(cy + reach); py += 1) {
    for (let px = Math.floor(cx - reach); px <= Math.ceil(cx + reach); px += 1) {
      const distance = Math.hypot(px + 0.5 - cx, py + 0.5 - cy);
      const coverage = Math.max(0, Math.min(1, thickness / 2 + 0.5 - Math.abs(distance - radius)));
      if (coverage > 0) blendPixel(image, px, py, r, g, b, coverage * alpha);
    }
  }
};

const mixImages = (from, to, amount) => {
  const out = copyImage(from);
  for (let index = 0; index < out.data.length; index += 1) out.data[index] = from.data[index] * (1 - amount) + to.data[index] * amount;
  return out;
};

// ---- 마우스 화살표 ----

// 흔한 화살표 모양(1배 기준 점). 흰 몸통에 검정 테두리이고 끝이 (0, 0)입니다. 끄는 동안에도 모양을 바꾸지 않습니다.
const CURSOR_POINTS = [[0, 0], [0, 16.5], [4, 12.8], [6.8, 19], [9.6, 17.8], [6.9, 11.8], [11.8, 11.8]];
const CURSOR_SCALE = 2.3;
const CURSOR_LINE = 2.6;

const distanceToSegment = (px, py, [ax, ay], [bx, by]) => {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};

const isInsidePolygon = (px, py, points) => {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

const createCursorSprite = () => {
  const pad = 3;
  const points = CURSOR_POINTS.map(([x, y]) => [x * CURSOR_SCALE + pad, y * CURSOR_SCALE + pad]);
  const width = Math.ceil(Math.max(...points.map(([x]) => x)) + pad * 2);
  const height = Math.ceil(Math.max(...points.map(([, y]) => y)) + pad * 2);
  const sprite = createImage(width, height);
  const samples = 4;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let ink = 0;
      let paper = 0;
      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const px = x + (sx + 0.5) / samples;
          const py = y + (sy + 0.5) / samples;
          const edge = Math.min(...points.map((point, index) => distanceToSegment(px, py, point, points[(index + 1) % points.length])));
          if (isInsidePolygon(px, py, points)) {
            if (edge < CURSOR_LINE) ink += 1;
            else paper += 1;
          } else if (edge < 1) {
            ink += 1;
          }
        }
      }
      const total = samples * samples;
      const alpha = (ink + paper) / total;
      if (alpha === 0) continue;
      const value = (paper / (ink + paper)) * 255;
      const offset = (y * width + x) * 4;
      sprite.data.set([value, value, value, alpha * 255], offset);
    }
  }
  return { sprite, tip: { x: pad, y: pad } };
};

// ---- 시간표 ----

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const lerp = (a, b, t) => a + (b - a) * t;
const lerpPoint = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
const progress = (frame, start, length) => clamp01((frame - start) / length);

// 화살표 경로: [장 번호, 점] 목록 사이를 부드럽게 옮깁니다.
const pathAt = (keys, frame) => {
  if (frame <= keys[0][0]) return keys[0][1];
  for (let index = 1; index < keys.length; index += 1) {
    const [end, to] = keys[index];
    const [start, from] = keys[index - 1];
    if (frame <= end) return lerpPoint(from, to, ease(progress(frame, start, end - start)));
  }
  return keys[keys.length - 1][1];
};

const tocScale = (frame, dropFrame) => {
  const index = frame - dropFrame;
  return index >= 0 && index < TOC_SCALES.length ? TOC_SCALES[index] : 1;
};

// 누른 장부터 작은 동그라미 물결이 퍼지며 옅어집니다.
const drawRipple = (image, point, frame, pressFrame) => {
  const index = frame - pressFrame;
  if (index < 0 || index >= RIPPLE_FRAMES) return;
  const t = index / RIPPLE_FRAMES;
  drawRing(image, point.x, point.y, 8 + 26 * t, 5, COLORS.ink, 0.85 * (1 - t));
  if (index < 3) drawRing(image, point.x, point.y, 4, 8, COLORS.ink, 0.5 * (1 - index / 3));
};

const drawCursor = (image, assets, point) => drawImage(image, assets.cursor.sprite, point.x - assets.cursor.tip.x, point.y - assets.cursor.tip.y);

// ---- 무대 ----

const createStage = () => createImage(WIDTH, HEIGHT, COLORS.tooltip);

const drawPanel = (image) => drawCard(image, PANEL_CARD.x, PANEL_CARD.y, PANEL_INNER.width, PANEL_INNER.height, COLORS.panel);

// 인화지 카드(테두리·그림자 포함)를 따로 그려 '톡'에 맞춰 키웠다 줄일 수 있게 합니다.
const createPrintCard = (assets) => {
  const card = createImage(PRINT.width + BORDER * 2 + SHADOW, PRINT.height + BORDER * 2 + SHADOW);
  drawCard(card, 0, 0, PRINT.width, PRINT.height, COLORS.white);
  drawImage(card, assets.photo, BORDER, BORDER);
  return card;
};

const drawPrintCard = (image, card, scale = 1) => {
  // 그림자를 뺀 테두리 상자의 가운데를 기준으로 키웁니다.
  const cx = PRINT_CARD.x + (PRINT.width + BORDER * 2) / 2;
  const cy = PRINT_CARD.y + (PRINT.height + BORDER * 2) / 2;
  drawScaled(image, card, cx + SHADOW / 2, cy + SHADOW / 2, scale);
};

// ---- ① 프레임(칸 배치 고르기 + 빈 칸에 사진 넣기) ----

// 목록의 칸 배치 카드(위에서부터). 앱 ① 단계처럼 사진 몇 장으로 만들지 고르면 인화지가 그 빈 칸들로 바뀝니다.
const LAYOUTS = [{ rows: 1, cols: 1 }, { rows: 2, cols: 1 }, { rows: 2, cols: 2 }];
const PICKED_LAYOUT = 1; // 2칸
const PRINT_SLOT_PAD = 10; // 인화지 가장자리와 칸 사이
const PRINT_SLOT_GAP = 8; // 칸 사이

// 칸 배치를 width×height 안의 칸 상자 목록(왼쪽 위부터 줄 순서)으로 나눕니다.
const layoutSlots = ({ rows, cols }, width, height, pad, gap) => {
  const slotWidth = (width - pad * 2 - gap * (cols - 1)) / cols;
  const slotHeight = (height - pad * 2 - gap * (rows - 1)) / rows;
  return Array.from({ length: rows * cols }, (_, index) => ({
    x: pad + (index % cols) * (slotWidth + gap),
    y: pad + Math.floor(index / cols) * (slotHeight + gap),
    width: slotWidth,
    height: slotHeight,
  }));
};

// 고른 배치의 인화지 칸. 칸에 넣을 사진도 이 크기로 미리 잘라 둡니다(loadAssets).
const PRINT_SLOTS = layoutSlots(LAYOUTS[PICKED_LAYOUT], PRINT.width, PRINT.height, PRINT_SLOT_PAD, PRINT_SLOT_GAP);
const SLOT_FILL_SIZE = { width: Math.round(PRINT_SLOTS[0].width), height: Math.round(PRINT_SLOTS[0].height) };
// 인화지와 칸의 '톡'은 작게(최대 약 1.05배) 해서 인화지가 무대 밖으로, 칸이 인화지 테두리 밖으로 넘치지 않게 합니다.
const softTocScale = (frame, dropFrame) => 1 + (tocScale(frame, dropFrame) - 1) * 0.25;

const THUMB = { width: 52, height: 92 };
const thumbBox = (index) => {
  const outerHeight = THUMB.height + ITEM_BORDER * 2;
  const gap = (PANEL_INNER.height - outerHeight * LAYOUTS.length) / (LAYOUTS.length + 1);
  const x = Math.round(PANEL_CENTER_X - (THUMB.width + ITEM_BORDER * 2) / 2);
  const y = Math.round(PANEL_INNER.y + gap + index * (outerHeight + gap));
  return { x, y, center: { x: x + THUMB.width / 2 + ITEM_BORDER, y: y + outerHeight / 2 } };
};

// 앱 사이드바 카드처럼 흰 카드에 회색 빈 칸을 그린 썸네일. 고르면 노란 테를 두릅니다.
const createThumb = (layout, picked) => {
  const ring = 5;
  const thumb = createImage(THUMB.width + ITEM_BORDER * 2 + ITEM_SHADOW + ring * 2, THUMB.height + ITEM_BORDER * 2 + ITEM_SHADOW + ring * 2);
  if (picked) fillRect(thumb, 0, 0, THUMB.width + ITEM_BORDER * 2 + ring * 2, THUMB.height + ITEM_BORDER * 2 + ring * 2, COLORS.selected);
  drawCard(thumb, ring, ring, THUMB.width, THUMB.height, COLORS.white, { border: ITEM_BORDER, shadow: ITEM_SHADOW });
  for (const slot of layoutSlots(layout, THUMB.width, THUMB.height, 4, 3)) {
    fillRect(thumb, ring + ITEM_BORDER + slot.x, ring + ITEM_BORDER + slot.y, slot.width, slot.height, COLORS.thumbPhoto);
  }
  return { sprite: thumb, ring };
};

// 빈 인화지(아직 안 고름) 또는 고른 배치의 빈 칸이 있는 인화지
const createLayoutCard = (slots) => {
  const card = createImage(PRINT.width + BORDER * 2 + SHADOW, PRINT.height + BORDER * 2 + SHADOW);
  drawCard(card, 0, 0, PRINT.width, PRINT.height, COLORS.white);
  for (const slot of slots) fillRect(card, BORDER + slot.x, BORDER + slot.y, slot.width, slot.height, COLORS.thumbPhoto);
  return card;
};

const buildFramesDemo = (assets) => {
  const total = 80;
  const pick = 14; // 2칸 카드를 누름
  const fills = [
    { press: 30, sprite: assets.frames.familySlot }, // 위 칸: 가족사진
    { press: 46, sprite: assets.frames.faceSlot }, // 아래 칸: 아이 얼굴 크게
  ];
  const card = thumbBox(PICKED_LAYOUT).center;
  const slotCenters = PRINT_SLOTS.map((slot) => onPrint(slot.x + slot.width / 2, slot.y + slot.height / 2));
  const keys = [
    [0, CURSOR_REST], [4, CURSOR_REST], [pick - 1, card], [pick + 2, card],
    [fills[0].press - 1, slotCenters[0]], [fills[0].press + 2, slotCenters[0]],
    [fills[1].press - 1, slotCenters[1]], [fills[1].press + 3, slotCenters[1]],
    [fills[1].press + 18, CURSOR_REST],
  ];
  const blankCard = createLayoutCard([]);
  const slotsCard = createLayoutCard(PRINT_SLOTS);
  const render = (frame, { cursor = true } = {}) => {
    const image = createStage();
    drawPanel(image);
    LAYOUTS.forEach((layout, index) => {
      const isPicked = index === PICKED_LAYOUT && frame >= pick;
      const { sprite, ring } = createThumb(layout, isPicked);
      const box = thumbBox(index);
      const scale = index === PICKED_LAYOUT ? tocScale(frame, pick) : 1;
      drawScaled(image, sprite, box.x - ring + sprite.width / 2, box.y - ring + sprite.height / 2, scale);
    });
    // 카드를 누르면 인화지가 그 배치의 빈 칸들로 바뀌며 '톡'
    const picked = frame >= pick + 1;
    drawPrintCard(image, picked ? slotsCard : blankCard, picked ? softTocScale(frame, pick + 1) : 1);
    // 빈 칸을 누르면 사진이 그 칸에 '톡' 들어갑니다.
    fills.forEach(({ press, sprite }, index) => {
      if (frame < press + 1) return;
      drawScaled(image, sprite, slotCenters[index].x, slotCenters[index].y, softTocScale(frame, press + 1));
    });
    if (cursor) {
      drawRipple(image, card, frame, pick);
      fills.forEach(({ press }, index) => drawRipple(image, slotCenters[index], frame, press));
      drawCursor(image, assets, pathAt(keys, frame));
    }
    return image;
  };
  return { total, render, cursorRestFrame: keys[keys.length - 1][0], still: render(total - LOOP_FADE_FRAMES - 1, { cursor: false }) };
};

// ---- ② 달력(달력 메뉴 → 3개월 → 크레용 → 1–3월 장 → 빈 칸에 사진 꽉 채우기) ----

// 크레용 3개월 1–3월의 실제 장(public/templates/calendar). 인화지는 4×6인치(2:3)라 ①의 9:16 인화지와 폭은 같고 높이가 낮아
// 무대 세로 가운데에 둡니다. 겉그림 PNG는 사진 칸 자리가 투명해서, 바탕색 → 칸 사진 → 겉그림 순서로 그립니다(앱과 같음).
const CALENDAR_DIR = join(REPO, 'public', 'templates', 'calendar', '2027', '4x6', '3-month');
const CALENDAR_PAGE = '01-Crayon-01-03';
const CALENDAR_DESIGNS = [{ thumb: '01-Crayon-01-03', name: '크레용' }, { thumb: '02-Woodland-01-03', name: '숲속 수채화' }]; // 첫째(크레용)를 누름
const CALENDAR_MONTHS = ['3개월', '6개월', '12개월']; // 첫째(3개월)를 누름
const CALENDAR_PRINT = { width: PRINT.width, height: 300 };
const CALENDAR_CARD = { x: PRINT_CARD.x, y: PRINT_CARD.y + (PRINT.height - CALENDAR_PRINT.height) / 2 };
const onCalendarPrint = (x, y) => ({ x: CALENDAR_CARD.x + BORDER + x, y: CALENDAR_CARD.y + BORDER + y });
const CALENDAR_FILLED_SLOTS = [0, 1]; // 네모 칸에 가족사진, 동그라미 칸에 아이 얼굴

// 왼쪽 패널 버튼과 디자인 카드(2배 기준 px). 버튼은 앱의 linear-button 모양이고 폭은 ⑦~⑨ 패널 버튼(CARD_BUTTON)과 같습니다.
// CARD_BUTTON이 아래(오른쪽 편집 카드 절)에 있어 배치는 그림을 만들 때 계산합니다.
const CALENDAR_BUTTON_HEIGHT = 44;
const calendarButtonColumn = (count) => {
  const gap = 16;
  const outer = CALENDAR_BUTTON_HEIGHT + ITEM_BORDER * 2 + ITEM_SHADOW;
  const top = Math.round(PANEL_INNER.y + (PANEL_INNER.height - (outer * count + gap * (count - 1))) / 2);
  return Array.from({ length: count }, (_, index) => ({ x: CARD_BUTTON.x, y: top + index * (outer + gap), width: CARD_BUTTON.width, height: CALENDAR_BUTTON_HEIGHT }));
};
const calendarMonthPickedBox = () => ({ x: CARD_BUTTON.x, y: PANEL_INNER.y + 10, width: CARD_BUTTON.width, height: 38 }); // 3개월을 고른 뒤 위에 남는 버튼
const DESIGN_THUMB = { width: 60, height: 90 };
const DESIGN_LABEL_SIZE = 16;
const designCardBox = (index) => {
  const monthPicked = calendarMonthPickedBox();
  const top = monthPicked.y + monthPicked.height + ITEM_BORDER * 2 + ITEM_SHADOW + 16;
  const outerHeight = DESIGN_THUMB.height + ITEM_BORDER * 2 + 30; // 카드 + 이름
  const x = Math.round(PANEL_CENTER_X - (DESIGN_THUMB.width + ITEM_BORDER * 2) / 2);
  const y = top + index * (outerHeight + 14);
  return { x, y, center: { x: x + ITEM_BORDER + DESIGN_THUMB.width / 2, y: y + ITEM_BORDER + DESIGN_THUMB.height / 2 } };
};

// 디자인 카드: 흰 카드 안에 그 디자인 첫 장의 썸네일. 고르면 ①의 칸 배치 카드처럼 노란 테를 두릅니다.
const createDesignCard = (thumb, picked) => {
  const ring = 5;
  const card = createImage(DESIGN_THUMB.width + ITEM_BORDER * 2 + ITEM_SHADOW + ring * 2, DESIGN_THUMB.height + ITEM_BORDER * 2 + ITEM_SHADOW + ring * 2);
  if (picked) fillRect(card, 0, 0, DESIGN_THUMB.width + ITEM_BORDER * 2 + ring * 2, DESIGN_THUMB.height + ITEM_BORDER * 2 + ring * 2, COLORS.selected);
  drawCard(card, ring, ring, DESIGN_THUMB.width, DESIGN_THUMB.height, COLORS.white, { border: ITEM_BORDER, shadow: ITEM_SHADOW });
  drawImage(card, thumb, ring + ITEM_BORDER, ring + ITEM_BORDER);
  return { sprite: card, ring };
};

// 달력 인화지 카드. page가 없으면 빈 흰 인화지, 있으면 바탕색 위에 칸 사진(fills: [칸 번호, 그림, 배율])과 겉그림을 겹칩니다.
const createCalendarCard = (calendar, page, fills = []) => {
  const card = createImage(CALENDAR_PRINT.width + BORDER * 2 + SHADOW, CALENDAR_PRINT.height + BORDER * 2 + SHADOW);
  drawCard(card, 0, 0, CALENDAR_PRINT.width, CALENDAR_PRINT.height, page ? calendar.background : COLORS.white);
  if (!page) return card;
  for (const [slotIndex, sprite, scale] of fills) {
    const slot = calendar.slots[slotIndex];
    drawScaled(card, sprite, BORDER + slot.x + slot.width / 2, BORDER + slot.y + slot.height / 2, scale);
  }
  drawImage(card, calendar.overlay, BORDER, BORDER);
  return card;
};

const drawCalendarCard = (image, card) => drawImage(image, card, CALENDAR_CARD.x, CALENDAR_CARD.y);

const buildCalendarDemo = (assets) => {
  const { calendar } = assets;
  const menuPress = 12; // 달력 메뉴
  const monthPress = 25; // 3개월
  const designPress = 39; // 크레용 → 1–3월 장이 열림
  const fills = [
    { press: 55, slot: CALENDAR_FILLED_SLOTS[0], sprite: calendar.fills[0] },
    { press: 70, slot: CALENDAR_FILLED_SLOTS[1], sprite: calendar.fills[1] },
  ];
  const total = fills[1].press + 34;
  const menuButtons = calendarButtonColumn(2); // 프레임, 달력
  const monthButtons = calendarButtonColumn(CALENDAR_MONTHS.length);
  const monthPicked = calendarMonthPickedBox();
  const menuButton = buttonCenter(menuButtons[1]);
  const monthButton = buttonCenter(monthButtons[0]);
  const designCard = designCardBox(0).center;
  const slotCenters = fills.map(({ slot }) => onCalendarPrint(calendar.slots[slot].x + calendar.slots[slot].width / 2, calendar.slots[slot].y + calendar.slots[slot].height / 2));
  const keys = [
    [0, CURSOR_REST], [3, CURSOR_REST], [menuPress - 1, menuButton], [menuPress + 2, menuButton],
    [monthPress - 1, monthButton], [monthPress + 2, monthButton], [designPress - 1, designCard], [designPress + 2, designCard],
    [fills[0].press - 1, slotCenters[0]], [fills[0].press + 2, slotCenters[0]],
    [fills[1].press - 1, slotCenters[1]], [fills[1].press + 3, slotCenters[1]],
    [fills[1].press + 18, CURSOR_REST],
  ];
  const isPressed = (frame, press) => frame >= press && frame < press + 3;
  const blankCard = createCalendarCard(calendar, false);
  const drawLabeledButton = (image, box, label, fill, pressed, scale = 1) => {
    const button = createImage(box.width + ITEM_BORDER * 2 + ITEM_SHADOW, box.height + ITEM_BORDER * 2 + ITEM_SHADOW);
    const center = drawButton(button, { ...box, x: 0, y: 0 }, fill, pressed);
    drawCentered(button, label, center.x, center.y);
    drawScaled(image, button, box.x + button.width / 2, box.y + button.height / 2, scale);
  };
  const render = (frame, { cursor = true } = {}) => {
    const image = createStage();
    drawPanel(image);
    if (frame < menuPress + 3) {
      // 메뉴: 프레임, 달력. 누른 달력은 앱처럼 고른 색(primary)이 됩니다.
      drawLabeledButton(image, menuButtons[0], calendar.labels.menu[0], SECONDARY_FILL, false);
      drawLabeledButton(image, menuButtons[1], calendar.labels.menu[1], frame >= menuPress ? PRIMARY_FILL : SECONDARY_FILL, isPressed(frame, menuPress));
    } else if (frame < monthPress + 3) {
      // 달력 패널: 몇 개월짜리인지 먼저 고릅니다.
      monthButtons.forEach((box, index) => {
        const picked = index === 0 && frame >= monthPress;
        drawLabeledButton(image, box, calendar.labels.months[index], picked ? PRIMARY_FILL : SECONDARY_FILL, index === 0 && isPressed(frame, monthPress), tocScale(frame, menuPress + 3));
      });
    } else {
      // 3개월을 고르면 디자인 카드가 '톡' 나타나고, 크레용을 누르면 노란 테가 둘립니다.
      drawLabeledButton(image, monthPicked, calendar.labels.months[0], PRIMARY_FILL, false);
      CALENDAR_DESIGNS.forEach((_, index) => {
        const box = designCardBox(index);
        const { sprite, ring } = createDesignCard(calendar.thumbs[index], index === 0 && frame >= designPress);
        const scale = tocScale(frame, monthPress + 3) * (index === 0 ? tocScale(frame, designPress) : 1);
        drawScaled(image, sprite, box.x - ring + sprite.width / 2, box.y - ring + sprite.height / 2, scale);
        const label = calendar.labels.designs[index];
        drawCentered(image, label, PANEL_CENTER_X, box.y + DESIGN_THUMB.height + ITEM_BORDER * 2 + ITEM_SHADOW + 4 + label.height / 2);
      });
    }
    // 디자인을 누르면 인화지가 크레용 1–3월 장으로 바뀌고, 빈 칸을 누르면 사진이 그 칸을 꽉 채우며 '톡' 들어갑니다.
    // 장 전체를 '톡' 키우면 잔글씨(날짜)가 여러 장에 걸쳐 모두 바뀌어 용량 한도를 넘으므로 장은 바로 바꿉니다.
    const opened = frame >= designPress + 1;
    if (!opened) {
      drawCalendarCard(image, blankCard);
    } else {
      const placed = fills.filter(({ press }) => frame >= press + 1).map(({ press, slot, sprite }) => [slot, sprite, softTocScale(frame, press + 1)]);
      drawCalendarCard(image, createCalendarCard(calendar, true, placed));
    }
    if (cursor) {
      drawRipple(image, menuButton, frame, menuPress);
      drawRipple(image, monthButton, frame, monthPress);
      drawRipple(image, designCard, frame, designPress);
      fills.forEach(({ press }, index) => drawRipple(image, slotCenters[index], frame, press));
      drawCursor(image, assets, pathAt(keys, frame));
    }
    return image;
  };
  // 끝에서 처음(빈 인화지)으로 겹쳐 돌아가는 장도 잔글씨가 모두 바뀌므로 ⑧처럼 2장으로 줄입니다.
  const loopFadeFrames = 2;
  return { total, loopFadeFrames, render, cursorRestFrame: keys[keys.length - 1][0], still: render(total - loopFadeFrames - 1, { cursor: false }) };
};

// ---- ③ 글씨 ----

const TEXT_BUTTON = { width: 88, height: 60 };
const textButtonBox = () => ({
  x: Math.round(PANEL_CENTER_X - (TEXT_BUTTON.width + ITEM_BORDER * 2) / 2),
  y: PANEL_INNER.y + 110,
});
const SWATCHES = [COLORS.ink, COLORS.heart, COLORS.white];

const drawTextPanel = (image, pressed) => {
  drawPanel(image);
  const box = textButtonBox();
  // 누른 동안은 그림자 자리로 내려앉습니다(앱 버튼의 눌림).
  const shift = pressed ? ITEM_SHADOW : 0;
  drawCard(image, box.x + shift, box.y + shift, TEXT_BUTTON.width, TEXT_BUTTON.height, COLORS.primary, { border: ITEM_BORDER, shadow: pressed ? 0 : ITEM_SHADOW });
  // T 모양 그림(글씨 넣기)
  const cx = box.x + shift + ITEM_BORDER + TEXT_BUTTON.width / 2;
  const top = box.y + shift + ITEM_BORDER + 12;
  fillRect(image, cx - 18, top, 36, 8, COLORS.ink);
  fillRect(image, cx - 4, top, 8, 36, COLORS.ink);
  // 글씨 색 고르기 칸
  const size = 22;
  const gap = 8;
  const rowWidth = SWATCHES.length * (size + ITEM_BORDER) + (SWATCHES.length - 1) * gap;
  SWATCHES.forEach((color, index) => {
    drawCard(image, PANEL_CENTER_X - rowWidth / 2 + index * (size + ITEM_BORDER + gap), box.y + TEXT_BUTTON.height + 40, size - ITEM_BORDER, size - ITEM_BORDER, color, { border: ITEM_BORDER, shadow: 0 });
  });
};

const buildTextDemo = (assets) => {
  const total = 90;
  const press = 15;
  const typeStart = press + 3;
  const typeFrames = 2; // 한 글자에 걸리는 장 수
  const box = textButtonBox();
  const button = { x: box.x + ITEM_BORDER + TEXT_BUTTON.width / 2, y: box.y + ITEM_BORDER + TEXT_BUTTON.height / 2 };
  const { prefixes } = assets.text;
  const typeEnd = typeStart + prefixes.length * typeFrames;
  const textStart = onPrint(PRINT.width / 2, PRINT.height / 2); // 앱처럼 가운데에 들어갑니다
  const textEnd = onPrint(PRINT.width / 2, 46); // 위쪽 여백
  const grab = typeEnd + 6;
  const drop = grab + 16;
  const keys = [[0, CURSOR_REST], [3, CURSOR_REST], [press - 1, button], [typeEnd - 4, button], [grab - 1, textStart], [drop, textEnd], [drop + 10, textEnd], [drop + 23, CURSOR_REST]];
  const render = (frame, { cursor = true } = {}) => {
    const image = createStage();
    drawTextPanel(image, frame >= press && frame < press + 3);
    drawPrintCard(image, assets.plainCard);
    const shown = Math.min(prefixes.length, Math.floor((frame - typeStart) / typeFrames) + 1);
    if (frame >= typeStart && shown > 0) {
      const sprite = prefixes[shown - 1];
      const at = frame <= grab ? textStart : lerpPoint(textStart, textEnd, ease(progress(frame, grab, drop - grab)));
      // 타이핑 동안 글씨 왼쪽 끝을 고정해 글자가 오른쪽으로 늘어납니다.
      drawScaled(image, sprite, at.x, at.y, tocScale(frame, drop));
    }
    if (cursor) {
      drawRipple(image, button, frame, press);
      drawRipple(image, textStart, frame, grab);
      drawCursor(image, assets, pathAt(keys, frame));
    }
    return image;
  };
  return { total, render, cursorRestFrame: keys[keys.length - 1][0], still: render(total - LOOP_FADE_FRAMES - 1, { cursor: false }) };
};

// ---- ④·⑤ 사진에 붙은 스티커(누르면 바로 나타남 → 끌어 옮김 → 모서리를 끌어 키움) ----

const HANDLE = 12; // 손잡이 한 변. 앱처럼 테두리를 손잡이 절반만큼 띄워 손잡이가 그림을 덮지 않습니다.
const ROTATE_HANDLE_GAP = 20; // 테두리 윗변에서 돌리기 손잡이 가운데까지
const APPEAR_INSET = 14; // 나타나는 구석의 여백(손잡이까지 인화지 안에 들어감)

// 고른 스티커의 테두리와 손잡이: 바깥 모서리 4개와 위쪽 돌리기
const drawHandles = (image, topLeft, size) => {
  const left = Math.round(topLeft.x) - HANDLE / 2;
  const top = Math.round(topLeft.y) - HANDLE / 2;
  const right = Math.round(topLeft.x + size.width) + HANDLE / 2;
  const bottom = Math.round(topLeft.y + size.height) + HANDLE / 2;
  const middle = Math.round((left + right) / 2);
  const line = 2;
  fillRect(image, left, top, right - left, line, COLORS.ink);
  fillRect(image, left, bottom - line, right - left, line, COLORS.ink);
  fillRect(image, left, top, line, bottom - top, COLORS.ink);
  fillRect(image, right - line, top, line, bottom - top, COLORS.ink);
  fillRect(image, middle - line / 2, top - ROTATE_HANDLE_GAP, line, ROTATE_HANDLE_GAP, COLORS.ink);
  for (const [x, y] of [[left, top], [right, top], [left, bottom], [right, bottom], [middle, top - ROTATE_HANDLE_GAP]]) {
    fillRect(image, x - HANDLE / 2, y - HANDLE / 2, HANDLE, HANDLE, COLORS.ink);
    fillRect(image, x - HANDLE / 2 + 3, y - HANDLE / 2 + 3, HANDLE - 6, HANDLE - 6, COLORS.white);
  }
};

// appear 장에 고른 상태로 나타나고(④ 스티커는 오른쪽 아래 구석, ⑤ 내 사진 스티커는 앱처럼 인화지 가운데), endTopLeft로 끌려간 뒤 오른쪽 아래 모서리를 끌어 endHeight로 커집니다.
// pressPoint는 나타나기 전에 화살표가 누른 자리입니다. 화살표 경로의 뒷부분(keys)과 전체 장 수(total)도 여기서 정합니다.
const createPlacedSticker = ({ sprite, appear, pressPoint, startHeight, endHeight, endTopLeft, isCentered = false }) => {
  const sizeOf = (height) => ({ width: (sprite.width * height) / sprite.height, height });
  const startSize = sizeOf(startHeight);
  const appearTopLeft = isCentered
    ? onPrint((PRINT.width - startSize.width) / 2, (PRINT.height - startSize.height) / 2)
    : onPrint(PRINT.width - APPEAR_INSET - startSize.width, PRINT.height - APPEAR_INSET - startSize.height);
  const grab = appear + 14;
  const drop = grab + 9;
  const pull = drop + 8;
  const release = pull + 7;
  const boxAt = (frame) => ({
    topLeft: lerpPoint(appearTopLeft, endTopLeft, ease(progress(frame, grab, drop - grab))),
    size: sizeOf(lerp(startHeight, endHeight, ease(progress(frame, pull, release - pull)))),
  });
  const centerAt = (frame) => {
    const { topLeft, size } = boxAt(frame);
    return { x: topLeft.x + size.width / 2, y: topLeft.y + size.height / 2 };
  };
  const cornerHandleAt = (frame) => {
    const { topLeft, size } = boxAt(frame);
    return { x: topLeft.x + size.width + HANDLE / 2, y: topLeft.y + size.height + HANDLE / 2 };
  };
  const restFrame = release + 20;
  const keys = [
    [appear + 4, pressPoint], [grab - 1, centerAt(grab)], [grab, centerAt(grab)], [drop, centerAt(drop)], [drop + 2, centerAt(drop)],
    [pull - 1, cornerHandleAt(pull)], [pull, cornerHandleAt(pull)], [release, cornerHandleAt(release)], [release + 8, cornerHandleAt(release)],
    [restFrame, CURSOR_REST],
  ];
  const draw = (image, frame) => {
    if (frame < appear) return;
    const { topLeft, size } = boxAt(frame);
    const center = centerAt(frame);
    drawScaled(image, sprite, center.x, center.y, (size.height / sprite.height) * tocScale(frame, appear));
    drawHandles(image, topLeft, size);
  };
  const drawRipples = (image, frame) => {
    drawRipple(image, centerAt(grab), frame, grab);
    drawRipple(image, cornerHandleAt(pull), frame, pull);
  };
  return { keys, restFrame, total: restFrame + 2 + LOOP_FADE_FRAMES, draw, drawRipples };
};

// ---- ④ 스티커 ----

// 목록에 보일 스티커(public/stickers). 첫째(주황 별)를 눌러 붙입니다. 하늘색 바탕에서 잘 보이는 색입니다.
const STICKER_FILES = ['1s_11ss', '1s_1ss', '1s_18ss', '1s_22ss', '1s_7ss', '1s_41ss', '1s_14ss', '1s_5ss'];
const STICKER_CELL = 44;
const STICKER_ICON = 44;
const STICKER_START = 50; // 나타날 때 별 크기
const STICKER_END = 84; // 키운 뒤 별 크기
const stickerCellBox = (index) => {
  const columns = 2;
  const outer = STICKER_CELL + ITEM_BORDER * 2;
  const gapX = (PANEL_INNER.width - outer * columns) / (columns + 1);
  const rows = Math.ceil(STICKER_FILES.length / columns);
  const gapY = (PANEL_INNER.height - outer * rows) / (rows + 1);
  const x = Math.round(PANEL_INNER.x + gapX + (index % columns) * (outer + gapX));
  const y = Math.round(PANEL_INNER.y + gapY + Math.floor(index / columns) * (outer + gapY));
  return { x, y, center: { x: x + outer / 2, y: y + outer / 2 } };
};

const buildStickerDemo = (assets) => {
  const press = 13;
  const from = stickerCellBox(0).center;
  const placed = createPlacedSticker({
    sprite: assets.stickerLarge, appear: press + 1, pressPoint: from, startHeight: STICKER_START, endHeight: STICKER_END,
    endTopLeft: onPrint((PRINT.width - STICKER_END) / 2, 34), // 위쪽 여백
  });
  const keys = [[0, CURSOR_REST], [3, CURSOR_REST], [press - 1, from], ...placed.keys];
  const render = (frame, { cursor = true } = {}) => {
    const image = createStage();
    drawPanel(image);
    STICKER_FILES.forEach((_, index) => {
      const box = stickerCellBox(index);
      drawCard(image, box.x, box.y, STICKER_CELL, STICKER_CELL, COLORS.white, { border: ITEM_BORDER, shadow: ITEM_SHADOW });
      drawScaled(image, assets.stickers[index], box.center.x, box.center.y, 1);
    });
    drawPrintCard(image, assets.plainCard);
    placed.draw(image, frame);
    if (cursor) {
      drawRipple(image, from, frame, press);
      placed.drawRipples(image, frame);
      drawCursor(image, assets, pathAt(keys, frame));
    }
    return image;
  };
  return { total: placed.total, render, cursorRestFrame: placed.restFrame, still: render(placed.total - LOOP_FADE_FRAMES - 1, { cursor: false }) };
};

// ---- ⑤ 내 사진 스티커 ----

// 앱의 사진 카드: 위에는 칸 사진, 아래에는 '오리기'가 있는 버튼 하나(안쪽 크기)
const PHOTO_CARD = { width: 92, photoHeight: 164, labelHeight: 36 };
const PHOTO_CARD_HEIGHT = PHOTO_CARD.photoHeight + ITEM_BORDER + PHOTO_CARD.labelHeight;
const PHOTO_CARD_BOX = {
  x: Math.round(PANEL_CENTER_X - (PHOTO_CARD.width + ITEM_BORDER * 2) / 2),
  y: Math.round(PANEL_INNER.y + (PANEL_INNER.height - PHOTO_CARD_HEIGHT - ITEM_BORDER * 2) / 2),
  width: PHOTO_CARD.width,
  height: PHOTO_CARD_HEIGHT,
};
const FAMILY_START_HEIGHT = 62; // 나타날 때 오린 가족의 높이
const FAMILY_END_HEIGHT = 88; // 키운 뒤. 위쪽 여백에 들어가는 크기입니다.
// 앱이 오리는 동안 화면을 덮는 어두운 막과 흰 안내 상자(src/App.tsx의 cutoutBusyId 덮개)
const BUSY_SHADE = { color: [15, 23, 42], alpha: 0.32 };
const BUSY_CARD = { width: 168, height: 64 };

const drawBusyCover = (image, label) => {
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) blendPixel(image, x, y, ...BUSY_SHADE.color, BUSY_SHADE.alpha);
  }
  drawCard(image, (WIDTH - BUSY_CARD.width) / 2 - BORDER, (HEIGHT - BUSY_CARD.height) / 2 - BORDER, BUSY_CARD.width, BUSY_CARD.height, COLORS.white);
  drawCentered(image, label, WIDTH / 2, HEIGHT / 2);
};

// '오리기'를 누르면 앱처럼 '만드는 중…'이 잠깐 화면을 덮었다가, 사진 속 사람을 모두 오린 스티커가 사진에 붙습니다.
const buildCutoutDemo = (assets) => {
  const { cardPhoto, familyLarge, label, busyLabel } = assets.cutout;
  const press = 13; // '오리기'를 누름
  const busyStart = press + 4;
  const appear = busyStart + 12; // 안내가 사라지면서 오린 가족이 사진에 나타남
  const labelCenter = {
    x: PHOTO_CARD_BOX.x + ITEM_BORDER + PHOTO_CARD.width / 2,
    y: PHOTO_CARD_BOX.y + ITEM_BORDER * 2 + PHOTO_CARD.photoHeight + PHOTO_CARD.labelHeight / 2,
  };
  const placed = createPlacedSticker({
    sprite: familyLarge, appear, pressPoint: labelCenter, startHeight: FAMILY_START_HEIGHT, endHeight: FAMILY_END_HEIGHT,
    endTopLeft: onPrint((PRINT.width - familyLarge.width) / 2, 34), // 위쪽 여백
    isCentered: true,
  });
  const keys = [[0, CURSOR_REST], [3, CURSOR_REST], [press - 1, labelCenter], ...placed.keys];

  const drawPhotoCard = (image, pressed) => {
    const center = drawButton(image, PHOTO_CARD_BOX, COLORS.primary, pressed);
    const photoAt = { x: center.x - PHOTO_CARD.width / 2, y: center.y - PHOTO_CARD_HEIGHT / 2 };
    drawImage(image, cardPhoto, photoAt.x, photoAt.y);
    fillRect(image, photoAt.x, photoAt.y + PHOTO_CARD.photoHeight, PHOTO_CARD.width, ITEM_BORDER, COLORS.ink);
    drawCentered(image, label, center.x, photoAt.y + PHOTO_CARD.photoHeight + ITEM_BORDER + PHOTO_CARD.labelHeight / 2);
  };

  const render = (frame, { cursor = true } = {}) => {
    const image = createStage();
    drawPanel(image);
    drawPhotoCard(image, frame >= press && frame < press + 3);
    drawPrintCard(image, assets.plainCard);
    placed.draw(image, frame);
    if (frame >= busyStart && frame < appear) drawBusyCover(image, busyLabel);
    if (cursor) {
      drawRipple(image, labelCenter, frame, press);
      placed.drawRipples(image, frame);
      drawCursor(image, assets, pathAt(keys, frame));
    }
    return image;
  };
  return { total: placed.total, render, cursorRestFrame: placed.restFrame, still: render(placed.total - LOOP_FADE_FRAMES - 1, { cursor: false }) };
};

// ---- 오른쪽 편집 카드: ⑦ 바닥 얼룩 지우기 ⑧ 사진 색 ⑨ 프레임 색 ----
// 세 시연은 전신 가족사진을 씁니다. 왼쪽 목록 자리에는 앱의 오른쪽 편집 카드를 닮은 패널과 그 안의 버튼을 그립니다.
// 그림 속 버튼 이름은 손님이 실제 화면에서 찾아야 하는 것만 넣습니다(얼룩 지우기, 따뜻하게, 자세히, 밝기·선명하게·색감·따뜻함,
// 프레임 색 바꾸기).

const LABEL_SIZE = 20; // 버튼 이름 글자 크기(2배 기준. 화면에서는 10px)
const VALUE_SIZE = 18; // ⑧ 보정 값 숫자
const CARD_BUTTON = { x: PANEL_INNER.x + 4, width: PANEL_INNER.width - 8 - ITEM_BORDER * 2 - ITEM_SHADOW }; // 패널 안 버튼(안쪽 폭)
const PRIMARY_FILL = COLORS.primary; // 앱의 linear-button--primary 바탕
const SECONDARY_FILL = COLORS.white; // 앱의 linear-button--secondary 바탕
const BRUSH_PREVIEW = { color: [255, 107, 53], alpha: 0.5 }; // src/photo/photoTool.ts ERASE_PREVIEW_COLOR

// box는 { x, y(테두리 바깥 왼쪽 위), width, height(안쪽) }입니다. 누른 동안은 그림자 자리로 내려앉습니다(앱 버튼의 눌림).
const drawButton = (image, box, fill, pressed = false) => {
  const shift = pressed ? ITEM_SHADOW : 0;
  drawCard(image, box.x + shift, box.y + shift, box.width, box.height, fill, { border: ITEM_BORDER, shadow: pressed ? 0 : ITEM_SHADOW });
  return { x: box.x + shift + ITEM_BORDER + box.width / 2, y: box.y + shift + ITEM_BORDER + box.height / 2 };
};
const buttonCenter = (box) => ({ x: box.x + ITEM_BORDER + box.width / 2, y: box.y + ITEM_BORDER + box.height / 2 });
const drawCentered = (image, sprite, cx, cy) => drawImage(image, sprite, Math.round(cx - sprite.width / 2), Math.round(cy - sprite.height / 2));

// 굵기 width의 꺾은선(가장자리 부드럽게)
const drawPolyline = (image, points, width, [r, g, b]) => {
  const reach = width / 2 + 1;
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  for (let py = Math.floor(Math.min(...ys) - reach); py <= Math.ceil(Math.max(...ys) + reach); py += 1) {
    for (let px = Math.floor(Math.min(...xs) - reach); px <= Math.ceil(Math.max(...xs) + reach); px += 1) {
      let distance = Infinity;
      for (let index = 1; index < points.length; index += 1) {
        distance = Math.min(distance, distanceToSegment(px + 0.5, py + 0.5, points[index - 1], points[index]));
      }
      const coverage = clamp01(width / 2 + 0.5 - distance);
      if (coverage > 0) blendPixel(image, px, py, r, g, b, coverage);
    }
  }
};

// 같은 자리면 언제나 같은 값인 0~1 잡음(얼룩 결이 장마다 바뀌지 않게)
const hashNoise = (x, y, seed) => {
  let hash = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967295;
};
const smoothNoise = (x, y, seed) => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = lerp(hashNoise(ix, iy, seed), hashNoise(ix + 1, iy, seed), sx);
  const bottom = lerp(hashNoise(ix, iy + 1, seed), hashNoise(ix + 1, iy + 1, seed), sx);
  return lerp(top, bottom, sy);
};
const smoothstep = (edge0, edge1, value) => {
  const t = clamp01((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

// ---- ⑦ 바닥 얼룩 지우기 ----

// 깨끗한 바닥에 그려 넣는 얼룩(인화지 비율 좌표). 신발에 끌린 회색 긁힘 하나와 작은 자국 하나입니다.
// 매장 사진으로 바꾸면 발 앞 빈 바닥에 오도록 이 값과 ERASE_STROKE를 옮깁니다.
const STAINS = [
  { kind: 'scuff', x: 0.53, y: 0.845, length: 0.34, thickness: 0.026, angle: -9, darkness: 0.46, seed: 3 },
  { kind: 'spot', x: 0.24, y: 0.915, rx: 0.075, ry: 0.03, darkness: 0.34, seed: 7 },
];
const STAIN_TINT = [0.85, 1, 1.22]; // 흙 묻은 회갈색(빨강보다 파랑을 더 어둡게)
// 붓질(인화지 비율 좌표): 왼쪽 자국을 문지른 뒤 긁힘을 따라 오른쪽 위로 칠합니다.
const ERASE_STROKE = [[0.1, 0.915], [0.38, 0.915], [0.34, 0.862], [0.54, 0.846], [0.73, 0.825]];
const ERASE_BRUSH_RADIUS = 14;

// 얼룩 세기(0~1) 지도. 바닥 결과 그림자가 살도록 사진에 곱해 어둡게 합니다.
const createStainMap = () => {
  const map = new Float32Array(PRINT.width * PRINT.height);
  for (let py = 0; py < PRINT.height; py += 1) {
    for (let px = 0; px < PRINT.width; px += 1) {
      let strength = 0;
      for (const stain of STAINS) {
        const cx = stain.x * PRINT.width;
        const cy = stain.y * PRINT.height;
        const dx = px + 0.5 - cx;
        const dy = py + 0.5 - cy;
        const edgeNoise = smoothNoise(px / 5, py / 5, stain.seed) - 0.5;
        if (stain.kind === 'scuff') {
          const angle = (stain.angle * Math.PI) / 180;
          const along = dx * Math.cos(angle) + dy * Math.sin(angle);
          const across = -dx * Math.sin(angle) + dy * Math.cos(angle);
          const halfLength = (stain.length * PRINT.width) / 2;
          const halfThickness = (stain.thickness * PRINT.height) / 2 * (1 + 0.5 * (smoothNoise(along / 9, 0.5, stain.seed + 1) - 0.5));
          // 한쪽 끝(끌기 시작)이 진하고 다른 끝으로 가며 옅어지는 긁힘. 결을 따라 가는 줄무늬가 있습니다.
          const lengthFade = smoothstep(-halfLength, -halfLength * 0.7, along) * (1 - smoothstep(halfLength * 0.2, halfLength, along) * 0.75)
            * (1 - smoothstep(halfLength * 0.85, halfLength * 1.1, along));
          const acrossFade = 1 - smoothstep(halfThickness * 0.6, halfThickness * (1 + 0.4 * edgeNoise), Math.abs(across));
          const streaks = 0.4 + 0.6 * smoothNoise(along / 16, across / 1.2, stain.seed + 2);
          strength = Math.max(strength, stain.darkness * lengthFade * acrossFade * streaks);
        } else {
          const radius = Math.hypot(dx / (stain.rx * PRINT.width), dy / (stain.ry * PRINT.height));
          const blotch = 1 - smoothstep(0.35, 1 + edgeNoise * 0.6, radius);
          const mottle = 0.7 + 0.3 * smoothNoise(px / 3, py / 3, stain.seed + 3);
          strength = Math.max(strength, stain.darkness * blotch * mottle);
        }
      }
      map[py * PRINT.width + px] = strength;
    }
  }
  return map;
};

const applyStains = (photo, stainMap) => {
  const stained = copyImage(photo);
  for (let index = 0; index < stainMap.length; index += 1) {
    const strength = stainMap[index];
    if (strength <= 0) continue;
    for (let channel = 0; channel < 3; channel += 1) {
      stained.data[index * 4 + channel] = photo.data[index * 4 + channel] * (1 - Math.min(0.95, strength * STAIN_TINT[channel]));
    }
  }
  return stained;
};

// 붓이 지나간 자리(0~1). from→to 사이를 2px마다 둥근 붓으로 찍습니다.
const stampBrush = (mask, from, to) => {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 2));
  for (let step = 0; step <= steps; step += 1) {
    const cx = lerp(from.x, to.x, step / steps);
    const cy = lerp(from.y, to.y, step / steps);
    for (let py = Math.floor(cy - ERASE_BRUSH_RADIUS - 1); py <= Math.ceil(cy + ERASE_BRUSH_RADIUS + 1); py += 1) {
      for (let px = Math.floor(cx - ERASE_BRUSH_RADIUS - 1); px <= Math.ceil(cx + ERASE_BRUSH_RADIUS + 1); px += 1) {
        if (px < 0 || py < 0 || px >= PRINT.width || py >= PRINT.height) continue;
        const coverage = clamp01(ERASE_BRUSH_RADIUS + 0.5 - Math.hypot(px + 0.5 - cx, py + 0.5 - cy));
        const index = py * PRINT.width + px;
        mask[index] = Math.max(mask[index], coverage);
      }
    }
  }
};

const ERASE_BUTTON = { x: CARD_BUTTON.x, y: PANEL_INNER.y + 16, width: CARD_BUTTON.width, height: 112 };

// 얼룩 지우기 버튼: 앱과 같은 지우개 그림과 이름. 칠하는 동안은 노란 바탕(앱의 '지우는 중' 표시)입니다.
const drawEraseButton = (image, assets, { pressed, active }) => {
  const center = drawButton(image, ERASE_BUTTON, active ? COLORS.selected : PRIMARY_FILL, pressed);
  const icon = { x: center.x - 18, y: center.y - 50, scale: 1.5 }; // 앱 버튼 svg(24×24)를 1.5배
  const at = ([x, y]) => [icon.x + x * icon.scale, icon.y + y * icon.scale];
  drawPolyline(image, [[14, 3], [21, 10], [12, 19], [5, 12], [14, 3]].map(at), 3.4, COLORS.ink);
  drawPolyline(image, [[9, 8], [16, 15]].map(at), 3.4, COLORS.ink);
  drawPolyline(image, [[3, 22], [21, 22]].map(at), 3.4, COLORS.ink);
  const [first, second] = assets.card.labels.erase;
  drawCentered(image, first, center.x, center.y + 8);
  drawCentered(image, second, center.x, center.y + 34);
};

const buildEraseDemo = (assets) => {
  const { stained, clean, stainMap } = assets.card.erase;
  const press = 12;
  const paintStart = press + 12; // 첫 붓 자리에 닿는 장
  const strokePoints = ERASE_STROKE.map(([x, y]) => onPrint(x * PRINT.width, y * PRINT.height));
  const strokeFrames = 4; // 붓 자리 사이에 걸리는 장 수
  const paintEnd = paintStart + (strokePoints.length - 1) * strokeFrames; // 손을 떼는 장
  const healFrames = 4; // 칠한 자리가 깨끗한 바닥으로 바뀌는 장 수
  const total = paintEnd + healFrames + 30;
  const button = buttonCenter(ERASE_BUTTON);
  const strokeKeys = strokePoints.map((point, index) => [paintStart + index * strokeFrames, point]);
  const keys = [[0, CURSOR_REST], [3, CURSOR_REST], [press - 1, button], [press + 2, button], ...strokeKeys, [paintEnd + 6, strokePoints[strokePoints.length - 1]], [paintEnd + 20, CURSOR_REST]];
  // 장마다 그때까지 칠한 자리(인화지 좌표). 붓은 화살표 끝을 따라갑니다.
  const masks = [];
  const mask = new Float32Array(PRINT.width * PRINT.height);
  for (let frame = paintStart; frame <= paintEnd; frame += 1) {
    const from = pathAt(keys, Math.max(paintStart, frame - 1));
    const to = pathAt(keys, frame);
    stampBrush(mask, { x: from.x - PRINT_INNER.x, y: from.y - PRINT_INNER.y }, { x: to.x - PRINT_INNER.x, y: to.y - PRINT_INNER.y });
    masks[frame] = Float32Array.from(mask);
  }
  // 붓이 얼룩을 다 덮어야 손을 뗀 뒤 얼룩이 남지 않습니다.
  const missed = [];
  stainMap.forEach((strength, index) => { if (strength > 0.02 && mask[index] < 0.99) missed.push([index % PRINT.width, Math.floor(index / PRINT.width)]); });
  if (missed.length > 0) {
    const xs = missed.map(([x]) => x);
    const ys = missed.map(([, y]) => y);
    fail(`⑦ 붓질이 얼룩 ${missed.length}화소(인화지 x ${Math.min(...xs)}~${Math.max(...xs)}, y ${Math.min(...ys)}~${Math.max(...ys)})를 덮지 못합니다. ERASE_STROKE나 STAINS를 고쳐 주세요.`);
  }
  const maskAt = (frame) => masks[Math.min(frame, paintEnd)] ?? null;
  const render = (frame, { cursor = true } = {}) => {
    const image = createStage();
    drawPanel(image);
    const isPainting = frame >= press + 1 && frame <= paintEnd + 1;
    drawEraseButton(image, assets, { pressed: frame >= press && frame < press + 3, active: isPainting });
    // 칠한 자리는 반투명 붓 색으로 보이고, 손을 떼면 그 자리가 깨끗한 바닥으로 돌아옵니다.
    const photo = copyImage(stained);
    const painted = frame >= paintStart ? maskAt(frame) : null;
    if (painted) {
      const heal = progress(frame, paintEnd + 1, healFrames);
      for (let index = 0; index < painted.length; index += 1) {
        const coverage = painted[index];
        if (coverage <= 0) continue;
        const offset = index * 4;
        const x = index % PRINT.width;
        const y = Math.floor(index / PRINT.width);
        if (heal > 0) {
          for (let channel = 0; channel < 3; channel += 1) {
            photo.data[offset + channel] = lerp(stained.data[offset + channel], clean.data[offset + channel], coverage * heal);
          }
        }
        blendPixel(photo, x, y, ...BRUSH_PREVIEW.color, BRUSH_PREVIEW.alpha * coverage * (1 - heal));
      }
    }
    const card = createImage(PRINT.width + BORDER * 2 + SHADOW, PRINT.height + BORDER * 2 + SHADOW);
    drawCard(card, 0, 0, PRINT.width, PRINT.height, COLORS.white);
    drawImage(card, photo, BORDER, BORDER);
    drawPrintCard(image, card);
    if (cursor) {
      drawRipple(image, button, frame, press);
      drawRipple(image, strokePoints[0], frame, paintStart);
      drawCursor(image, assets, pathAt(keys, frame));
    }
    return image;
  };
  // 정지 그림: 다른 단계처럼 결과 장면(손을 뗀 뒤 얼룩이 지워진 인화지)입니다.
  const stillFrame = paintEnd + 1 + healFrames;
  return { total, render, cursorRestFrame: keys[keys.length - 1][0], still: render(stillFrame, { cursor: false }) };
};

// ---- ⑧ 사진 색 ----

// 앱의 '따뜻하게' 묶음과 밝기 [+]는 앱과 같은 값(src/photo/photoEdits.ts)을 앱과 같은 색 보정 계산(src/photo/photoAdjust.ts)으로
// 사진에 씁니다. 화면에 보이는 숫자와 사진이 앱에서 그 숫자일 때와 같습니다.
// 밝은 사진은 밝기를 두 번 올리면(25) 바닥이 하얗게 날아가 '밝기를 올리면 사진이 망가진다'로 보여 한 번(15)만 누릅니다.
const WARM_ADJUST = PHOTO_PRESETS.find((preset) => preset.id === 'warm').adjust;
const BRIGHTNESS_STEP = PHOTO_ADJUST_FIELDS.find((field) => field.key === 'brightness').step;
const BRIGHTNESS_PRESSES = 1;
const COLOR_ROWS = PHOTO_ADJUST_FIELDS.map((field) => ({
  key: field.key,
  label: field.label,
  values: field.key === 'brightness'
    ? Array.from({ length: BRIGHTNESS_PRESSES + 1 }, (_, press) => WARM_ADJUST.brightness + press * BRIGHTNESS_STEP)
    : [WARM_ADJUST[field.key]],
}));
// 사진에 앱의 색 보정을 씁니다(adjust는 앱의 PhotoAdjust).
const adjustPhoto = (photo, adjust) => {
  const adjusted = copyImage(photo);
  applyPhotoAdjust(adjusted.data, adjust);
  return adjusted;
};
const PRESET_BUTTON = { x: CARD_BUTTON.x, y: PANEL_INNER.y + 6, width: CARD_BUTTON.width, height: 30 };
const DETAIL_BUTTON = { x: CARD_BUTTON.x, y: PRESET_BUTTON.y + 46, width: CARD_BUTTON.width, height: 30 };
const ROW_TOP = DETAIL_BUTTON.y + 50;
const ROW_HEIGHT = 60;
const STEP_BUTTON = { width: 22, height: 22 };
const rowButtons = (index) => {
  const y = ROW_TOP + index * ROW_HEIGHT + 24;
  return {
    minus: { x: CARD_BUTTON.x, y, ...STEP_BUTTON },
    plus: { x: CARD_BUTTON.x + CARD_BUTTON.width + ITEM_BORDER * 2 - STEP_BUTTON.width - ITEM_BORDER * 2, y, ...STEP_BUTTON },
  };
};

const drawStepButton = (image, box, sign, pressed) => {
  const center = drawButton(image, box, SECONDARY_FILL, pressed);
  fillRect(image, center.x - 7, center.y - 1.5, 14, 3, COLORS.ink);
  if (sign === '+') fillRect(image, center.x - 1.5, center.y - 7, 3, 14, COLORS.ink);
};

const buildColorDemo = (assets) => {
  const { photos, labels } = assets.card.color;
  const presetPress = 12;
  const detailPress = presetPress + 16;
  const plusPresses = Array.from({ length: BRIGHTNESS_PRESSES }, (_, press) => detailPress + 16 + press * 10);
  const lastPlusPress = plusPresses[plusPresses.length - 1];
  const total = lastPlusPress + 32;
  const preset = buttonCenter(PRESET_BUTTON);
  const detail = buttonCenter(DETAIL_BUTTON);
  const plus = buttonCenter(rowButtons(0).plus);
  const keys = [
    [0, CURSOR_REST], [3, CURSOR_REST], [presetPress - 1, preset], [presetPress + 3, preset],
    [detailPress - 1, detail], [detailPress + 3, detail], [plusPresses[0] - 1, plus], [lastPlusPress + 4, plus],
    [lastPlusPress + 20, CURSOR_REST],
  ];
  const isPressed = (frame, pressFrame) => frame >= pressFrame && frame < pressFrame + 3;
  // 지금 사진: 원본 → 따뜻하게 → 밝기 [+]마다 한 단계. 누른 다음 장에 한 번에 바뀝니다.
  // (사진 전체가 몇 장에 걸쳐 조금씩 바뀌면 libwebp_anim이 차이가 작은 8×8 칸을 앞 장 그대로 두어 네모 얼룩이 남습니다.)
  const photoAt = (frame) => photos[[presetPress, ...plusPresses].filter((pressFrame) => frame > pressFrame).length];
  const render = (frame, { cursor = true } = {}) => {
    const image = createStage();
    drawPanel(image);
    const isWarm = frame > presetPress;
    const presetCenter = drawButton(image, PRESET_BUTTON, isWarm ? COLORS.selected : SECONDARY_FILL, isPressed(frame, presetPress));
    drawCentered(image, labels.preset, presetCenter.x, presetCenter.y);
    const detailCenter = drawButton(image, DETAIL_BUTTON, SECONDARY_FILL, isPressed(frame, detailPress));
    drawCentered(image, labels.detail, detailCenter.x, detailCenter.y);
    // '자세히'를 누르면 네 줄이 위에서부터 차례로 펼쳐집니다.
    COLOR_ROWS.forEach((row, index) => {
      if (frame < detailPress + 1 + index) return;
      const top = ROW_TOP + index * ROW_HEIGHT;
      drawImage(image, labels.rows[index], CARD_BUTTON.x + 2, top);
      const buttons = rowButtons(index);
      const plusCount = index === 0 ? plusPresses.filter((pressFrame) => frame > pressFrame).length : 0;
      drawStepButton(image, buttons.minus, '-', false);
      drawStepButton(image, buttons.plus, '+', index === 0 && plusPresses.some((pressFrame) => isPressed(frame, pressFrame)));
      const value = labels.values[row.key][plusCount];
      const middle = (buttonCenter(buttons.minus).x + buttonCenter(buttons.plus).x) / 2;
      drawCentered(image, value, middle, buttonCenter(buttons.minus).y);
    });
    const card = createImage(PRINT.width + BORDER * 2 + SHADOW, PRINT.height + BORDER * 2 + SHADOW);
    drawCard(card, 0, 0, PRINT.width, PRINT.height, COLORS.white);
    drawImage(card, photoAt(frame), BORDER, BORDER);
    drawPrintCard(image, card);
    if (cursor) {
      drawRipple(image, preset, frame, presetPress);
      drawRipple(image, detail, frame, detailPress);
      plusPresses.forEach((pressFrame) => drawRipple(image, plus, frame, pressFrame));
      drawCursor(image, assets, pathAt(keys, frame));
    }
    return image;
  };
  // 반복 이음매도 같은 까닭으로 짧게 겹칩니다(한 장마다 차이가 커야 칸이 남지 않음).
  const loopFadeFrames = 2;
  return { total, loopFadeFrames, render, cursorRestFrame: keys[keys.length - 1][0], still: render(total - loopFadeFrames - 1, { cursor: false }) };
};

// ---- AI 얼굴 보정 ----
// 기존 AI 합성 가족사진의 세 얼굴에 검출 위치를 표시해 사용 순서를 보여 줍니다.
// 사진 화소에는 가상의 보정을 하지 않습니다. 아래 좌표는 family-9x16.png(941×1672)의 얼굴 위치입니다.
const FACE_GUIDE_BOXES = [
  [102, 625, 216, 245],
  [397, 743, 186, 212],
  [642, 591, 225, 253],
];
const FACE_OPEN = { ...CARD_BUTTON, y: PANEL_INNER.y + 10, height: 54 };
const FACE_NATURAL = { ...CARD_BUTTON, y: PANEL_INNER.y + 118, height: 38 };
const FACE_BRIGHT = { ...CARD_BUTTON, y: PANEL_INNER.y + 170, height: 38 };
const FACE_APPLY = { ...CARD_BUTTON, y: PANEL_INNER.y + 272, height: 54 };

const drawFaceGuideBox = (image, box) => {
  const [sourceX, sourceY, sourceWidth, sourceHeight] = box;
  const x = PRINT_INNER.x + sourceX * PRINT.width / 941;
  const y = PRINT_INNER.y + sourceY * PRINT.height / 1672;
  const right = x + sourceWidth * PRINT.width / 941;
  const bottom = y + sourceHeight * PRINT.height / 1672;
  const corner = 10;
  const corners = [
    [[x, y + corner], [x, y], [x + corner, y]],
    [[right - corner, y], [right, y], [right, y + corner]],
    [[right, bottom - corner], [right, bottom], [right - corner, bottom]],
    [[x + corner, bottom], [x, bottom], [x, bottom - corner]],
  ];
  for (const points of corners) {
    drawPolyline(image, points, 5, COLORS.ink);
    drawPolyline(image, points, 3, COLORS.selected);
  }
};

const loadFaceGuideAssets = (photoPath, workDir) => {
  const size = readSize(photoPath);
  if (size.width !== 941 || size.height !== 1672) fail('--face 모드는 시연 가족사진 family-9x16.png(941×1672)를 사용해 주세요.');
  const renderLabel = createLabelRenderer(workDir);
  return {
    photo: readRgba(photoPath, PRINT.width, PRINT.height),
    cursor: createCursorSprite(),
    labels: {
      open: [renderLabel('AI 얼굴', LABEL_SIZE), renderLabel('보정', LABEL_SIZE)],
      finding: renderLabel('얼굴 찾는 중', 17),
      count: renderLabel('전체 3명', LABEL_SIZE),
      natural: renderLabel('자연스럽게', 19),
      bright: renderLabel('화사하게', LABEL_SIZE),
      apply: [renderLabel('사진에', LABEL_SIZE), renderLabel('적용', LABEL_SIZE)],
      applied: renderLabel('적용 완료', LABEL_SIZE),
    },
  };
};

const buildFaceDemo = (assets) => {
  const openPress = 12;
  const detectedAt = 24;
  const naturalPress = 39;
  const applyPress = 57;
  const total = 82;
  const open = buttonCenter(FACE_OPEN);
  const natural = buttonCenter(FACE_NATURAL);
  const apply = buttonCenter(FACE_APPLY);
  const keys = [
    [0, CURSOR_REST], [3, CURSOR_REST], [openPress - 1, open], [openPress + 4, open],
    [naturalPress - 1, natural], [naturalPress + 4, natural],
    [applyPress - 1, apply], [applyPress + 4, apply], [73, CURSOR_REST],
  ];
  const isPressed = (frame, pressFrame) => frame >= pressFrame && frame < pressFrame + 3;
  const drawTwoLines = (image, sprites, center) => {
    drawCentered(image, sprites[0], center.x, center.y - 12);
    drawCentered(image, sprites[1], center.x, center.y + 12);
  };
  const card = createPrintCard(assets);
  const render = (frame, { cursor = true } = {}) => {
    const image = createStage();
    drawPanel(image);
    drawPrintCard(image, card);
    const opened = frame > openPress;
    const applied = frame > applyPress + 3;
    const openCenter = drawButton(image, FACE_OPEN, opened && !applied ? COLORS.selected : PRIMARY_FILL, isPressed(frame, openPress));
    drawTwoLines(image, assets.labels.open, openCenter);
    if (opened && frame < detectedAt + 4) {
      drawCentered(image, assets.labels.finding, PANEL_CENTER_X, PANEL_INNER.y + 94);
    }
    if (frame >= detectedAt + 4 && !applied) {
      drawCentered(image, assets.labels.count, PANEL_CENTER_X, PANEL_INNER.y + 94);
      const naturalCenter = drawButton(image, FACE_NATURAL, frame > naturalPress ? COLORS.selected : SECONDARY_FILL, isPressed(frame, naturalPress));
      drawCentered(image, assets.labels.natural, naturalCenter.x, naturalCenter.y);
      const brightCenter = drawButton(image, FACE_BRIGHT, SECONDARY_FILL);
      drawCentered(image, assets.labels.bright, brightCenter.x, brightCenter.y);
      const applyCenter = drawButton(image, FACE_APPLY, PRIMARY_FILL, isPressed(frame, applyPress));
      drawTwoLines(image, assets.labels.apply, applyCenter);
    }
    if (!applied) {
      FACE_GUIDE_BOXES.forEach((box, index) => {
        if (frame >= detectedAt + index * 2) drawFaceGuideBox(image, box);
      });
    } else {
      drawCentered(image, assets.labels.applied, PANEL_CENTER_X, PANEL_INNER.y + 94);
    }
    if (cursor) {
      drawRipple(image, open, frame, openPress);
      drawRipple(image, natural, frame, naturalPress);
      drawRipple(image, apply, frame, applyPress);
      drawCursor(image, assets, pathAt(keys, frame));
    }
    return image;
  };
  return { total, render, cursorRestFrame: 73, still: render(applyPress - 1, { cursor: false }) };
};

// ---- ⑨ 프레임 색 ----

// 앱의 기본 프레임 색 목록(public/config/frame_palette.json)과 같은 순서입니다. 흰색에서 분홍, 민트를 차례로 누릅니다.
const FRAME_SWATCHES = ['#FFFFFF', '#000000', '#DCDCDC', '#fe9fb3', '#ffe4c4', '#C8F7DC', '#C6E2FF', '#ffc1cc'];
const FRAME_PICKS = [3, 5]; // 분홍, 민트
const hexToRgb = (hex) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
const FRAME_COLOR_BUTTON = { x: CARD_BUTTON.x, y: PANEL_INNER.y + 10, width: CARD_BUTTON.width, height: 58 };
const SWATCH = 30; // 안쪽 크기
const swatchBox = (index) => {
  const outer = SWATCH + ITEM_BORDER * 2;
  const gap = 12;
  const left = Math.round(PANEL_CENTER_X - (outer * 2 + gap) / 2);
  return { x: left + (index % 2) * (outer + gap), y: FRAME_COLOR_BUTTON.y + 96 + Math.floor(index / 2) * (outer + gap), width: SWATCH, height: SWATCH };
};
// 2칸 프레임: 칸 사이와 둘레로 프레임 바탕색이 보입니다.
const FRAME_SLOT_PAD = 12;
const FRAME_SLOTS = layoutSlots({ rows: 2, cols: 1 }, PRINT.width, PRINT.height, FRAME_SLOT_PAD, 10);
const FRAME_SLOT_SIZE = { width: Math.round(FRAME_SLOTS[0].width), height: Math.round(FRAME_SLOTS[0].height) };

const createFramedCard = (fills, color) => {
  const card = createImage(PRINT.width + BORDER * 2 + SHADOW, PRINT.height + BORDER * 2 + SHADOW);
  drawCard(card, 0, 0, PRINT.width, PRINT.height, color);
  FRAME_SLOTS.forEach((slot, index) => drawImage(card, fills[index], BORDER + Math.round(slot.x), BORDER + Math.round(slot.y)));
  return card;
};

const buildFrameColorDemo = (assets) => {
  const { fills, labels } = assets.card.frameColor;
  const press = 12;
  const picks = [press + 16, press + 30];
  const total = picks[1] + 32;
  const button = buttonCenter(FRAME_COLOR_BUTTON);
  const swatchCenters = FRAME_PICKS.map((index) => buttonCenter(swatchBox(index)));
  const keys = [
    [0, CURSOR_REST], [3, CURSOR_REST], [press - 1, button], [press + 3, button],
    [picks[0] - 1, swatchCenters[0]], [picks[0] + 3, swatchCenters[0]], [picks[1] - 1, swatchCenters[1]], [picks[1] + 4, swatchCenters[1]],
    [picks[1] + 20, CURSOR_REST],
  ];
  const cards = [0, ...FRAME_PICKS].map((index) => createFramedCard(fills, hexToRgb(FRAME_SWATCHES[index])));
  const render = (frame, { cursor = true } = {}) => {
    const image = createStage();
    drawPanel(image);
    const center = drawButton(image, FRAME_COLOR_BUTTON, SECONDARY_FILL, frame >= press && frame < press + 3);
    drawCentered(image, labels[0], center.x, center.y - 13);
    drawCentered(image, labels[1], center.x, center.y + 13);
    const picked = picks.filter((pickFrame) => frame >= pickFrame).length; // 0: 흰색, 1: 분홍, 2: 민트
    const selectedIndex = [0, ...FRAME_PICKS][picked];
    // 버튼을 누르면 색 칸이 '톡' 나타납니다. 고른 칸에는 앱처럼 ✓가 있습니다.
    if (frame >= press + 1) {
      FRAME_SWATCHES.forEach((hex, index) => {
        const box = swatchBox(index);
        const color = hexToRgb(hex);
        const swatch = createImage(SWATCH + ITEM_BORDER * 2 + ITEM_SHADOW, SWATCH + ITEM_BORDER * 2 + ITEM_SHADOW);
        drawCard(swatch, 0, 0, SWATCH, SWATCH, color, { border: ITEM_BORDER, shadow: ITEM_SHADOW });
        if (index === selectedIndex) {
          const mark = color.reduce((sum, value) => sum + value, 0) < 300 ? COLORS.white : COLORS.ink;
          drawPolyline(swatch, [[11, 20], [17, 26], [27, 13]], 4, mark);
        }
        const pickOrder = FRAME_PICKS.indexOf(index);
        const scale = tocScale(frame, press + 1) * (pickOrder >= 0 ? tocScale(frame, picks[pickOrder]) : 1);
        drawScaled(image, swatch, box.x + swatch.width / 2, box.y + swatch.height / 2, scale);
      });
    }
    drawPrintCard(image, cards[picked]);
    if (cursor) {
      drawRipple(image, button, frame, press);
      picks.forEach((pickFrame, index) => drawRipple(image, swatchCenters[index], frame, pickFrame));
      drawCursor(image, assets, pathAt(keys, frame));
    }
    return image;
  };
  return { total, render, cursorRestFrame: keys[keys.length - 1][0], still: render(total - LOOP_FADE_FRAMES - 1, { cursor: false }) };
};

// ---- 재료 읽기 ----

// 글씨를 한 글자씩 늘려 가며 그린 그림들. 모두 같은 크기이고 글씨 전체가 가운데 오도록 왼쪽 끝이 같습니다.
const renderTextPrefixes = (workDir) => {
  const characters = Array.from(DEMO_TEXT);
  const size = { width: 200, height: 44 };
  const fontSize = 23;
  const fontFile = FONT_PATH.replace(/:/g, '\\:');
  const renderPrefix = (text, index) => {
    const textPath = join(workDir, `text-${index}.txt`);
    writeFileSync(textPath, text);
    const data = run('ffmpeg', [
      '-v', 'error', '-f', 'lavfi', '-i', `color=c=black@0:s=${size.width}x${size.height},format=rgba`,
      // 흰 테두리를 먼저 그리고 그 위에 검정 글씨(테두리 1px로 굵게)를 그려 사진 어디에서든 읽히게 합니다.
      '-vf', [['white', 4], ['black', 1]].map(([color, border]) => `drawtext=fontfile=${fontFile}:textfile=${textPath}:fontsize=${fontSize}`
        + `:fontcolor=${color}:borderw=${border}:bordercolor=${color}:x=6:y=(h-${fontSize})/2-2`).join(','),
      '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-',
    ]);
    return { ...size, data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length) };
  };
  // 글씨(흰 테두리 포함)가 칠해진 가장 왼쪽·오른쪽 열
  const inkColumns = (image) => {
    let left = image.width;
    let right = -1;
    for (let index = 0; index < image.width * image.height; index += 1) {
      if (image.data[index * 4 + 3] === 0) continue;
      left = Math.min(left, index % image.width);
      right = Math.max(right, index % image.width);
    }
    return { left, right };
  };
  const prefixes = characters.map((_, index) => renderPrefix(characters.slice(0, index + 1).join(''), index));
  const full = inkColumns(prefixes[prefixes.length - 1]);
  if (full.left <= 0 || full.right >= size.width - 1) fail('글씨가 그림 폭보다 깁니다. DEMO_TEXT를 줄여 주세요.');
  // ♥(마지막 글자)는 검정 부분만 빨갛게 칠합니다. ♥ 앞까지 그린 그림의 오른쪽 끝 뒤가 ♥입니다.
  const heartLeft = characters.length > 1 && characters[characters.length - 1] === '♥' ? inkColumns(prefixes[prefixes.length - 2]).right + 1 : Infinity;
  // 글씨 전체가 그림 가운데 오게 모든 그림을 같은 만큼 옮깁니다(타이핑 동안 왼쪽 끝이 고정됨).
  const shift = Math.round(size.width / 2 - (full.left + full.right + 1) / 2);
  return prefixes.map((image) => {
    const centered = createImage(size.width, size.height);
    for (let y = 0; y < size.height; y += 1) {
      for (let x = 0; x < size.width; x += 1) {
        const offset = (y * size.width + x) * 4;
        const alpha = image.data[offset + 3];
        const tx = x + shift;
        if (alpha === 0 || tx < 0 || tx >= size.width) continue;
        let rgb = [image.data[offset], image.data[offset + 1], image.data[offset + 2]];
        if (x >= heartLeft) {
          const lightness = rgb[0] / 255; // 흰 테두리와 검정 글씨 사이의 회색 값
          rgb = COLORS.heart.map((value) => value * (1 - lightness) + 255 * lightness);
        }
        centered.data.set([...rgb, alpha], (y * size.width + tx) * 4);
      }
    }
    return centered;
  });
};

const readSticker = (name, size) => readRgba(join(STICKER_DIR, `${name}.png`), size, size,
  `scale=${size}:${size}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2:color=black@0`);

// ①·②의 칸에 넣을 두 사진: 가족사진을 칸에 꽉 차게, 오린 사람의 얼굴 둘레를 크게. at은 작업 사진에서 오린 PNG의 자리이고
// 크기는 넣을 칸 크기입니다(기본은 ①의 칸).
const createSlotFills = (photoPath, working, sticker, at, { width, height } = SLOT_FILL_SIZE) => {
  const toWorking = `scale=${working.width}:${working.height}:flags=area`;
  const faceY = at.y + sticker.height * 0.17; // 오린 사람의 얼굴 높이
  const clampCrop = (start, size, limit) => Math.round(Math.max(0, Math.min(limit - size, start)));
  // 가족사진: 칸을 꽉 채우게 키우고, 얼굴들이 칸 가운데쯤 오게 위아래를 자릅니다.
  const scale = Math.max(width / working.width, height / working.height);
  const scaledWidth = Math.round(working.width * scale);
  const scaledHeight = Math.round(working.height * scale);
  const familyX = clampCrop((scaledWidth - width) / 2, width, scaledWidth);
  const familyY = clampCrop(faceY * scale - height * 0.55, height, scaledHeight);
  const familySlot = readRgba(photoPath, width, height, `${toWorking},scale=${scaledWidth}:${scaledHeight}:flags=lanczos,crop=${width}:${height}:${familyX}:${familyY}`);
  // 얼굴 크게: 오린 사람 폭의 0.8만큼을 칸 비율로 잘라 얼굴이 가운데보다 조금 위에 오게 합니다.
  const cropWidth = Math.round(Math.min(working.width, sticker.width * 0.8));
  const cropHeight = Math.round(Math.min(working.height, (cropWidth * height) / width));
  const faceX = clampCrop(at.x + sticker.width / 2 - cropWidth / 2, cropWidth, working.width);
  const faceTop = clampCrop(faceY - cropHeight * 0.42, cropHeight, working.height);
  const faceSlot = readRgba(photoPath, width, height, `${toWorking},crop=${cropWidth}:${cropHeight}:${faceX}:${faceTop},scale=${width}:${height}:flags=lanczos`);
  return { familySlot, faceSlot };
};

// 버튼 이름 그림: 검정 글자(테두리 1px로 굵게)를 잉크가 있는 만큼만 잘라 냅니다.
const createLabelRenderer = (workDir) => {
  let count = 0;
  const fontFile = FONT_PATH.replace(/:/g, '\\:');
  return (text, fontSize) => {
    count += 1;
    const textPath = join(workDir, `label-${count}.txt`);
    writeFileSync(textPath, text);
    const width = Math.ceil(fontSize * (Array.from(text).length + 2));
    const height = fontSize * 2;
    const data = run('ffmpeg', [
      '-v', 'error', '-f', 'lavfi', '-i', `color=c=black@0:s=${width}x${height},format=rgba`,
      '-vf', `drawtext=fontfile=${fontFile}:textfile=${textPath}:fontsize=${fontSize}:fontcolor=black:borderw=1:bordercolor=black:x=${fontSize}:y=(h-${fontSize})/2`,
      '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-',
    ]);
    const image = { width, height, data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length) };
    let left = width;
    let right = -1;
    let top = height;
    let bottom = -1;
    for (let index = 0; index < width * height; index += 1) {
      if (image.data[index * 4 + 3] === 0) continue;
      const x = index % width;
      const y = Math.floor(index / width);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    if (right < 0 || left === 0 || right === width - 1) fail(`버튼 이름을 그리지 못했습니다: ${text}`);
    const label = createImage(right - left + 1, bottom - top + 1);
    for (let y = top; y <= bottom; y += 1) {
      label.data.set(image.data.subarray((y * width + left) * 4, (y * width + right + 1) * 4), (y - top) * label.width * 4);
    }
    return label;
  };
};

// ⑨ 두 칸에 넣을 전신 사진 부분(사진 비율 좌표: 가운데 x·y와 폭). 위 칸은 세 사람의 얼굴과 윗몸, 아래 칸은 아이입니다.
// 매장 사진으로 바꾸면 이 값을 그 사진의 사람 자리에 맞춥니다.
const FRAME_FILL_CROPS = [{ x: 0.5, y: 0.28, width: 0.75 }, { x: 0.49, y: 0.37, width: 0.36 }];

// ⑦~⑨ 재료: 인화지에 꽉 찬 전신 사진(⑦ 얼룩을 그려 넣은 것과 깨끗한 것, ⑧ 색을 바꾼 것들), ⑨ 칸 사진, 버튼 이름
const loadCardAssets = (fullbodyPath, renderLabel) => {
  const natural = readSize(fullbodyPath);
  const scale = Math.max(PRINT.width / natural.width, PRINT.height / natural.height);
  const scaledWidth = Math.round(natural.width * scale);
  const scaledHeight = Math.round(natural.height * scale);
  const cover = `scale=${scaledWidth}:${scaledHeight}:flags=lanczos,crop=${PRINT.width}:${PRINT.height}:${Math.round((scaledWidth - PRINT.width) / 2)}:${Math.round((scaledHeight - PRINT.height) / 2)}`;
  const readPrint = (filter = '') => readRgba(fullbodyPath, PRINT.width, PRINT.height, `${cover}${filter}`);
  const clean = readPrint();
  const stainMap = createStainMap();
  const brightnessValues = COLOR_ROWS.find((row) => row.key === 'brightness').values;
  const photos = [clean, ...brightnessValues.map((brightness) => adjustPhoto(clean, { ...WARM_ADJUST, brightness }))];
  const fills = FRAME_FILL_CROPS.map((crop) => {
    const cropWidth = Math.round(natural.width * crop.width);
    const cropHeight = Math.round((cropWidth * FRAME_SLOT_SIZE.height) / FRAME_SLOT_SIZE.width);
    const x = Math.round(Math.max(0, Math.min(natural.width - cropWidth, natural.width * crop.x - cropWidth / 2)));
    const y = Math.round(Math.max(0, Math.min(natural.height - cropHeight, natural.height * crop.y - cropHeight / 2)));
    return readRgba(fullbodyPath, FRAME_SLOT_SIZE.width, FRAME_SLOT_SIZE.height, `crop=${cropWidth}:${cropHeight}:${x}:${y},scale=${FRAME_SLOT_SIZE.width}:${FRAME_SLOT_SIZE.height}:flags=lanczos`);
  });
  const values = Object.fromEntries(COLOR_ROWS.map((row) => [row.key, row.values.map((value) => renderLabel(String(value), VALUE_SIZE))]));
  return {
    erase: { clean, stainMap, stained: applyStains(clean, stainMap) },
    color: {
      photos,
      labels: { preset: renderLabel('따뜻하게', LABEL_SIZE), detail: renderLabel('자세히', LABEL_SIZE), rows: COLOR_ROWS.map((row) => renderLabel(row.label, LABEL_SIZE)), values },
    },
    frameColor: { fills, labels: [renderLabel('프레임 색', LABEL_SIZE), renderLabel('바꾸기', LABEL_SIZE)] },
    labels: { erase: [renderLabel('얼룩', LABEL_SIZE), renderLabel('지우기', LABEL_SIZE)] },
  };
};

// ② 재료: 크레용 1–3월 장의 칸(mm → 인화지 px), 바탕색, 겉그림, 디자인 썸네일, 칸에 넣을 두 사진, 버튼 이름
const loadCalendarAssets = ({ photoPath, working, sticker, at, renderLabel }) => {
  const page = JSON.parse(readFileSync(join(CALENDAR_DIR, `${CALENDAR_PAGE}.json`), 'utf8'));
  const pxPerMm = CALENDAR_PRINT.width / page.canvas.width_mm;
  if (Math.abs(page.canvas.height_mm * pxPerMm - CALENDAR_PRINT.height) > 1) fail(`${CALENDAR_PAGE}가 4×6인치(2:3) 장이 아닙니다.`);
  const slots = page.slots.map((slot) => ({ x: slot.x_mm * pxPerMm, y: slot.y_mm * pxPerMm, width: slot.w_mm * pxPerMm, height: slot.h_mm * pxPerMm }));
  const slotFills = CALENDAR_FILLED_SLOTS.map((index) => createSlotFills(photoPath, working, sticker, at, { width: Math.ceil(slots[index].width), height: Math.ceil(slots[index].height) }));
  return {
    slots,
    background: hexToRgb(page.canvas.background),
    overlay: readRgba(join(CALENDAR_DIR, `${CALENDAR_PAGE}.png`), CALENDAR_PRINT.width, CALENDAR_PRINT.height, `scale=${CALENDAR_PRINT.width}:${CALENDAR_PRINT.height}:flags=area`),
    thumbs: CALENDAR_DESIGNS.map(({ thumb }) => readRgba(join(CALENDAR_DIR, `${thumb}.thumb.webp`), DESIGN_THUMB.width, DESIGN_THUMB.height, `scale=${DESIGN_THUMB.width}:${DESIGN_THUMB.height}:flags=area`)),
    fills: [slotFills[0].familySlot, slotFills[1].faceSlot],
    labels: {
      menu: [renderLabel('프레임', LABEL_SIZE), renderLabel('달력', LABEL_SIZE)],
      months: CALENDAR_MONTHS.map((label) => renderLabel(label, LABEL_SIZE)),
      designs: CALENDAR_DESIGNS.map(({ name }) => renderLabel(name, DESIGN_LABEL_SIZE)),
    },
  };
};

const loadAssets = ({ photoPath, kidPath, familyPath, fullbodyPath, workDir }) => {
  const natural = readSize(photoPath);
  const working = getWorkingSize(natural);
  // 두 PNG가 이 사진에서 오린 것인지도 여기서 확인됩니다.
  const locateCutout = (name, cutoutPath) => {
    const size = readSize(cutoutPath);
    if (size.width > working.width || size.height > working.height) fail(`${name} PNG가 사진보다 큽니다. 같은 사진에서 오린 PNG인지 확인해 주세요.`);
    const at = locateSticker(photoPath, cutoutPath, working, size);
    console.log(`${name} PNG 위치: 작업 사진(${working.width}×${working.height})의 (${at.x}, ${at.y}), 평균 차이 ${at.difference.toFixed(1)}`);
    return { size, at };
  };
  const { size: sticker, at } = locateCutout('오린 아이', kidPath);
  const { size: family } = locateCutout('오린 가족', familyPath);

  // 사진을 상자에 꽉 차게 맞추고 가운데를 자릅니다(①~⑤ 인화지와 ⑤ 사진 카드).
  const readCover = (width, height) => {
    const scale = Math.max(width / working.width, height / working.height);
    const scaledWidth = Math.round(working.width * scale);
    const scaledHeight = Math.round(working.height * scale);
    const cropX = Math.round((scaledWidth - width) / 2);
    const cropY = Math.round((scaledHeight - height) / 2);
    return readRgba(photoPath, width, height, `scale=${scaledWidth}:${scaledHeight}:flags=lanczos,crop=${width}:${height}:${cropX}:${cropY}`);
  };
  const frames = createSlotFills(photoPath, working, sticker, at);
  const renderLabel = createLabelRenderer(workDir);

  const assets = {
    photo: readCover(PRINT.width, PRINT.height),
    cursor: createCursorSprite(),
    text: { prefixes: renderTextPrefixes(workDir) },
    stickers: STICKER_FILES.map((name) => readSticker(name, STICKER_ICON)),
    stickerLarge: readSticker(STICKER_FILES[0], STICKER_END),
    cutout: {
      cardPhoto: readCover(PHOTO_CARD.width, PHOTO_CARD.photoHeight),
      familyLarge: readRgba(familyPath, Math.round((family.width * FAMILY_END_HEIGHT) / family.height), FAMILY_END_HEIGHT),
      label: renderLabel('오리기', LABEL_SIZE),
      busyLabel: renderLabel('만드는 중…', LABEL_SIZE),
    },
    frames,
    calendar: loadCalendarAssets({ photoPath, working, sticker, at, renderLabel }),
    card: loadCardAssets(fullbodyPath, renderLabel),
  };
  assets.plainCard = createPrintCard(assets);
  return assets;
};

// ---- 인코딩 ----

const encodeDemo = (name, demo, outDir) => {
  const loopFadeFrames = demo.loopFadeFrames ?? LOOP_FADE_FRAMES;
  const loopStart = demo.total - loopFadeFrames;
  // 겹쳐 돌아가는 동안 화살표가 아직 움직이면 두 자리에 겹쳐 보이므로, 그 전에 쉬는 자리에 와 있어야 합니다.
  if (demo.cursorRestFrame > loopStart - 1) fail(`${name}: 화살표가 ${demo.cursorRestFrame}장에야 쉬는 자리에 옵니다(${loopStart - 1}장까지 와야 함).`);
  const first = demo.render(0);
  const last = demo.render(loopStart - 1);
  const frames = [];
  for (let frame = 0; frame < demo.total; frame += 1) {
    // 끝에서는 결과 장면이 처음 장면으로 겹쳐 돌아가 반복 이음매가 튀지 않습니다.
    const image = frame < loopStart ? demo.render(frame) : mixImages(last, first, (frame - loopStart + 1) / (loopFadeFrames + 1));
    frames.push(Buffer.from(image.data.buffer, image.data.byteOffset, image.data.byteLength));
  }
  const animPath = join(outDir, `${name}-demo.webp`);
  const stillPath = join(outDir, `${name}-demo-still.png`);
  run('ffmpeg', [
    '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${WIDTH}x${HEIGHT}`, '-r', String(FPS), '-i', '-',
    '-an', '-pix_fmt', 'yuv420p', '-c:v', 'libwebp_anim', '-lossless', '0', '-quality', '65', '-preset', 'picture',
    '-compression_level', '6', '-loop', '0', '-map_metadata', '-1', animPath,
  ], { input: Buffer.concat(frames), stdio: ['pipe', 'inherit', 'inherit'] });
  // 정지 PNG: 꾸민 뒤의 결과 장면 한 장을 256색으로 줄여 저장
  run('ffmpeg', [
    '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${WIDTH}x${HEIGHT}`, '-i', '-',
    '-vf', 'format=rgb24,split=2[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=sierra2_4a',
    '-frames:v', '1', '-update', '1', '-map_metadata', '-1', stillPath,
  ], { input: Buffer.from(demo.still.data.buffer, demo.still.data.byteOffset, demo.still.data.byteLength), stdio: ['pipe', 'inherit', 'inherit'] });
  console.log(`${name}-demo.webp ${statSync(animPath).size} B (${demo.total}장, ${(demo.total / FPS).toFixed(2)}초)`);
  console.log(`${name}-demo-still.png ${statSync(stillPath).size} B`);
  return [{ path: animPath, maxBytes: ANIMATION_MAX_BYTES }, { path: stillPath, maxBytes: STILL_MAX_BYTES }];
};

// 열여섯 파일이 모두 만들어지고 용량 한도 안일 때만 출력 폴더에 한꺼번에 넣습니다. 하나라도 실패하면 기존 파일을 그대로 둡니다.
const publishDemos = (files, outDir) => {
  const oversized = files.filter(({ path, maxBytes }) => statSync(path).size > maxBytes);
  if (oversized.length > 0) {
    fail(`용량 한도를 넘어 ${outDir}를 바꾸지 않았습니다: ${oversized.map(({ path, maxBytes }) => `${basename(path)} ${statSync(path).size} B(한도 ${maxBytes} B)`).join(', ')}`);
  }
  mkdirSync(outDir, { recursive: true });
  for (const { path } of files) copyFileSync(path, join(outDir, basename(path)));
  console.log(`${outDir}에 ${files.length}개 파일을 넣었습니다.`);
};

const main = () => {
  if (process.argv[2] === '--face') {
    const [photoArg, outArg] = process.argv.slice(3);
    if (!photoArg) fail('사용법: node scripts/build-tutorial-demos.mjs --face <가족사진> [출력 폴더]');
    const outDir = resolve(outArg ?? join(REPO, 'public', 'tutorial'));
    checkFfmpeg();
    const workDir = mkdtempSync(join(tmpdir(), 'tutorial-face-demo-'));
    try {
      const assets = loadFaceGuideAssets(resolve(photoArg), workDir);
      publishDemos(encodeDemo('face', buildFaceDemo(assets), workDir), outDir);
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
    return;
  }
  const [photoArg, kidArg, familyArg, fullbodyArg, outArg] = process.argv.slice(2);
  if (!photoArg || !kidArg || !familyArg || !fullbodyArg) fail('사용법: node scripts/build-tutorial-demos.mjs <가족사진> <오린 아이 PNG> <오린 가족 PNG> <전신 가족사진> [출력 폴더]');
  const outDir = resolve(outArg ?? join(REPO, 'public', 'tutorial'));
  checkFfmpeg();
  const workDir = mkdtempSync(join(tmpdir(), 'tutorial-demos-'));
  try {
    const assets = loadAssets({
      photoPath: resolve(photoArg), kidPath: resolve(kidArg), familyPath: resolve(familyArg), fullbodyPath: resolve(fullbodyArg), workDir,
    });
    // 먼저 임시 폴더에 열여섯 개를 모두 만들고, 다 되면 출력 폴더에 넣습니다.
    const stagingDir = join(workDir, 'demos');
    mkdirSync(stagingDir);
    const files = [
      ...encodeDemo('frames', buildFramesDemo(assets), stagingDir),
      ...encodeDemo('calendar', buildCalendarDemo(assets), stagingDir),
      ...encodeDemo('text', buildTextDemo(assets), stagingDir),
      ...encodeDemo('sticker', buildStickerDemo(assets), stagingDir),
      ...encodeDemo('cutout', buildCutoutDemo(assets), stagingDir),
      ...encodeDemo('erase', buildEraseDemo(assets), stagingDir),
      ...encodeDemo('color', buildColorDemo(assets), stagingDir),
      ...encodeDemo('frameColor', buildFrameColorDemo(assets), stagingDir),
    ];
    publishDemos(files, outDir);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
};

try {
  main();
} catch (error) {
  if (error instanceof DemoBuildError) {
    console.error(error.message);
  } else {
    // ffmpeg·ffprobe가 실패하면 그 오류 출력이 위에 이미 찍혀 있습니다.
    console.error('시연 그림을 만들지 못했습니다:', error.message);
  }
  process.exitCode = 1;
}
