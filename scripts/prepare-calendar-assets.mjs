// 달력 자산 준비: 달력 패널 디자인 카드의 썸네일을 만들고, 오버레이의 투명 영역이 칸 안에만 있는지 검사합니다
// (사람이 달력 장을 추가할 때 직접 돌리는 스크립트, 빌드에 연결하지 않음).
//
// 사용법
//   node scripts/prepare-calendar-assets.mjs [public 폴더]
//   public 폴더를 빼면 저장소의 public/을 씁니다. catalog는 그 안의 src/templates/calendarCatalog.ts
//   CALENDAR_CATALOG_PATH(지금 /templates/calendar/2027/4x6/catalog.json)입니다.
//   1. catalog의 모든 장의 미리보기로 320×480 WebP 썸네일을 만들어 미리보기 옆에 씁니다(…/01-Crayon-01-03.jpg →
//      …/01-Crayon-01-03.thumb.webp, 규칙은 calendarCatalog.ts). 장당 40KB를 넘지 않게 품질을 낮춰 가며 만듭니다.
//   2. 오버레이를 편집기 캔버스 크기(480×720)로 줄여서, 절반 넘게 투명한 화소가 칸 직사각형(1px 여유) 밖에 있는지 봅니다.
//      칸 밖에 투명한 곳이 있으면 장 id·오버레이 파일·위치(px와 mm)를 알리고 실패 코드(1)로 끝납니다.
//   ffmpeg(libwebp 포함)가 PATH에 있어야 합니다. 예: sudo apt install ffmpeg / brew install ffmpeg
//   Node 24 이상(카탈로그 모듈 .ts를 바로 읽음).
//
// 새 달력 장을 추가하는 순서
//   1. 장 JSON·오버레이 PNG(2400×3600 RGBA, 사진 자리만 투명)·미리보기 JPG(1200×1800) 세 파일을 같은 폴더에 넣습니다.
//      형식은 public/templates/calendar/2027/4x6/README.md와 기존 장을 따릅니다.
//   2. catalog.json의 알맞은 개월 수·디자인의 pages에 { startMonth, endMonth, template, preview }를 넣습니다. 코드는 고치지 않습니다.
//      catalog 연도가 아닌 해에 시작하는 장(2026년 12–2월)은 startYear도 적습니다. 장은 날짜순으로 월 범위 버튼에 놓입니다.
//   3. 이 스크립트를 돌려 썸네일을 만들고 투명 영역 검사를 통과시킵니다.
//   4. npm test로 형식 검사(칸·월 범위·필드), 썸네일 용량, 오버레이 PNG 머리 정보를 확인합니다.
//   5. 새 파일과 썸네일을 함께 커밋합니다.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, renameSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CALENDAR_CATALOG_PATH, getCalendarPicker, toCalendarEditorLayout } from '../src/templates/calendarCatalog.ts';

const REPO = fileURLToPath(new URL('..', import.meta.url));

// 휴대폰 카드 폭(81~116px)의 2~3배, 태블릿 카드 폭(약 300px)과 비슷합니다(데스크톱 카드는 74px).
const THUMBNAIL_WIDTH = 320;
const THUMBNAIL_HEIGHT = 480;
const THUMBNAIL_MAX_BYTES = 40 * 1024;
const THUMBNAIL_QUALITIES = [80, 70, 60, 50];

// 편집기 논리 캔버스와 같은 크기로 줄여서 봅니다. 칸 px를 카탈로그 모듈의 틀 변환 그대로 쓸 수 있습니다.
const CHECK_WIDTH = 480;
const CHECK_HEIGHT = 720;
const CANVAS_WIDTH_MM = 101.6;
const TRANSPARENT_ALPHA_BELOW = 128;
const SLOT_MARGIN_PX = 1;

class AssetError extends Error {}

const fail = (message) => {
  throw new AssetError(message);
};

const run = (command, args, options = {}) => execFileSync(command, args, { maxBuffer: 64 * 1024 * 1024, ...options });

const checkFfmpeg = () => {
  const probe = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  if (probe.error || probe.status !== 0) fail('ffmpeg를 찾지 못했습니다. ffmpeg를 설치한 뒤 다시 돌려 주세요(예: sudo apt install ffmpeg, brew install ffmpeg).');
  const encoders = spawnSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' }).stdout ?? '';
  if (!/\blibwebp\b/.test(encoders)) fail('이 ffmpeg에는 libwebp 인코더가 없습니다. libwebp를 켜고 빌드된 ffmpeg가 필요합니다.');
};

// 품질을 높은 쪽부터 낮춰 가며 한도 안에 드는 첫 결과를 씁니다. 임시 파일에 쓴 뒤 옮겨서 실패해도 기존 썸네일은 남습니다.
const makeThumbnail = (previewFile, thumbnailFile) => {
  const stagingFile = `${thumbnailFile}.tmp.webp`;
  for (const quality of THUMBNAIL_QUALITIES) {
    run('ffmpeg', [
      '-v', 'error', '-y', '-i', previewFile,
      '-vf', `scale=${THUMBNAIL_WIDTH}:${THUMBNAIL_HEIGHT}:flags=lanczos`,
      '-frames:v', '1', '-map_metadata', '-1',
      '-c:v', 'libwebp', '-quality', String(quality), '-compression_level', '6', '-preset', 'drawing',
      stagingFile,
    ]);
    const bytes = statSync(stagingFile).size;
    if (bytes <= THUMBNAIL_MAX_BYTES) {
      renameSync(stagingFile, thumbnailFile);
      return { bytes, quality };
    }
  }
  rmSync(stagingFile, { force: true });
  fail(`썸네일이 품질 ${THUMBNAIL_QUALITIES.at(-1)}에서도 ${THUMBNAIL_MAX_BYTES} B를 넘습니다: ${previewFile}`);
};

// 오버레이를 줄여 알파만 읽습니다. area는 넓이 평균이라 작은 구멍도 반투명 화소로 남습니다.
const readAlpha = (overlayFile) => {
  const rgba = run('ffmpeg', [
    '-v', 'error', '-i', overlayFile,
    '-vf', `scale=${CHECK_WIDTH}:${CHECK_HEIGHT}:flags=area,format=rgba`,
    '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-',
  ]);
  if (rgba.length !== CHECK_WIDTH * CHECK_HEIGHT * 4) fail(`오버레이를 읽지 못했습니다: ${overlayFile}`);
  const alpha = new Uint8Array(CHECK_WIDTH * CHECK_HEIGHT);
  for (let index = 0; index < alpha.length; index += 1) alpha[index] = rgba[index * 4 + 3];
  return alpha;
};

// 칸 밖의 투명 화소를 이어진 덩어리로 묶어 덩어리마다 경계 상자를 돌려줍니다.
const findTransparentRegionsOutsideSlots = (alpha, slots) => {
  const isOutsideHole = new Uint8Array(alpha.length);
  for (let y = 0; y < CHECK_HEIGHT; y += 1) {
    for (let x = 0; x < CHECK_WIDTH; x += 1) {
      if (alpha[y * CHECK_WIDTH + x] >= TRANSPARENT_ALPHA_BELOW) continue;
      const centerX = x + 0.5;
      const centerY = y + 0.5;
      const isInSlot = slots.some((slot) =>
        centerX >= slot.x - SLOT_MARGIN_PX && centerX <= slot.x + slot.width + SLOT_MARGIN_PX
        && centerY >= slot.y - SLOT_MARGIN_PX && centerY <= slot.y + slot.height + SLOT_MARGIN_PX);
      if (!isInSlot) isOutsideHole[y * CHECK_WIDTH + x] = 1;
    }
  }

  const regions = [];
  for (let start = 0; start < isOutsideHole.length; start += 1) {
    if (!isOutsideHole[start]) continue;
    const region = { left: CHECK_WIDTH, top: CHECK_HEIGHT, right: 0, bottom: 0, pixels: 0 };
    const stack = [start];
    isOutsideHole[start] = 0;
    while (stack.length > 0) {
      const index = stack.pop();
      const x = index % CHECK_WIDTH;
      const y = Math.floor(index / CHECK_WIDTH);
      region.left = Math.min(region.left, x);
      region.top = Math.min(region.top, y);
      region.right = Math.max(region.right, x + 1);
      region.bottom = Math.max(region.bottom, y + 1);
      region.pixels += 1;
      const neighbors = [x > 0 && index - 1, x < CHECK_WIDTH - 1 && index + 1, y > 0 && index - CHECK_WIDTH, y < CHECK_HEIGHT - 1 && index + CHECK_WIDTH];
      for (const neighbor of neighbors) {
        if (neighbor === false || !isOutsideHole[neighbor]) continue;
        isOutsideHole[neighbor] = 0;
        stack.push(neighbor);
      }
    }
    regions.push(region);
  }
  return regions.sort((a, b) => b.pixels - a.pixels);
};

const toMm = (px) => ((px * CANVAS_WIDTH_MM) / CHECK_WIDTH).toFixed(1);

const describeRegion = ({ left, top, right, bottom, pixels }) =>
  `x ${left}–${right}, y ${top}–${bottom}px(약 x ${toMm(left)}–${toMm(right)}, y ${toMm(top)}–${toMm(bottom)}mm, ${pixels}화소)`;

const MAX_REGIONS_SHOWN = 5;

const main = () => {
  const publicDir = resolve(process.argv[2] ?? join(REPO, 'public'));
  checkFfmpeg();
  const catalog = JSON.parse(readFileSync(join(publicDir, CALENDAR_CATALOG_PATH), 'utf8'));
  const pages = getCalendarPicker(catalog).flatMap((option) => option.designs.flatMap((design) => design.pages));

  const thumbnailBytes = [];
  const problems = [];
  for (const page of pages) {
    const { bytes, quality } = makeThumbnail(join(publicDir, page.previewPath), join(publicDir, page.thumbnailPath));
    thumbnailBytes.push(bytes);

    const layout = toCalendarEditorLayout(JSON.parse(readFileSync(join(publicDir, page.templatePath), 'utf8')), page);
    const [overlayPath] = layout.overlay.sources;
    const regions = findTransparentRegionsOutsideSlots(readAlpha(join(publicDir, overlayPath)), layout.slots);
    const verdict = regions.length === 0 ? '투명 영역 통과' : `칸 밖 투명 ${regions.length}군데`;
    console.log(`${page.id}: 썸네일 ${bytes} B(품질 ${quality}), ${verdict}`);
    if (regions.length === 0) continue;

    const shown = regions.slice(0, MAX_REGIONS_SHOWN).map((region) => `  - ${describeRegion(region)}`);
    if (regions.length > MAX_REGIONS_SHOWN) shown.push(`  - 그 밖 ${regions.length - MAX_REGIONS_SHOWN}군데`);
    problems.push([`${page.id} (${overlayPath}): 칸 밖에 투명한 곳이 ${regions.length}군데 있어요(480×720 기준).`, ...shown].join('\n'));
  }

  const maxBytes = Math.max(...thumbnailBytes);
  const averageBytes = Math.round(thumbnailBytes.reduce((sum, bytes) => sum + bytes, 0) / thumbnailBytes.length);
  console.log(`\n썸네일 ${thumbnailBytes.length}장(${THUMBNAIL_WIDTH}×${THUMBNAIL_HEIGHT}): 최대 ${maxBytes} B, 평균 ${averageBytes} B`);
  if (problems.length > 0) fail(`투명 영역 검사 실패 ${problems.length}장:\n${problems.join('\n')}`);
  console.log(`투명 영역 검사: ${pages.length}장 모두 통과`);
};

try {
  main();
} catch (error) {
  if (error instanceof AssetError) {
    console.error(error.message);
  } else {
    // ffmpeg가 실패하면 그 오류 출력이 위에 이미 찍혀 있습니다.
    console.error('달력 자산을 준비하지 못했습니다:', error.message);
  }
  process.exitCode = 1;
}
