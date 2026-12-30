import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { POPULAR_FONT_NAMES } from "../../src/utils/fontLoader.ts";

const frameGallery = readFileSync("src/canvas/FrameGallery.tsx", "utf8");
const editorPanel = readFileSync("src/ui/EditorPanel.tsx", "utf8");
const canvasStage = readFileSync("src/canvas/CanvasStage.tsx", "utf8");
const app = readFileSync("src/App.tsx", "utf8");
const css = readFileSync("src/components/components.css", "utf8");
const html = readFileSync("index.html", "utf8");
const viteConfig = readFileSync("vite.config.ts", "utf8");
const ga = readFileSync("src/utils/googleAnalytics.ts", "utf8");

test("P0-2: 홈 퀵픽에 전체 1위 1l(사진에 글씨새기기)을 맨 앞에 복원하고 저성과 6v_1·꼴찌 08-Ribbon을 교체한다", () => {
  const quickPickStart = frameGallery.indexOf("const QUICK_PICK_FRAMES");
  const quickPickEnd = frameGallery.indexOf("];", quickPickStart);
  assert.ok(quickPickStart > -1 && quickPickEnd > quickPickStart);
  const quickPickBlock = frameGallery.slice(quickPickStart, quickPickEnd);

  assert.match(quickPickBlock, /value:\s*'1l'[\s\S]*?사진에 글씨새기기/);
  assert.ok(quickPickBlock.indexOf("'1l'") < quickPickBlock.indexOf("'2h'"), "1l이 퀵픽 최상단이어야 합니다");
  assert.ok(!quickPickBlock.includes("'6v_1'"), "저성과 6v_1은 홈 퀵픽에서 제거되어야 합니다");

  const calSampleStart = frameGallery.indexOf("const HOME_CALENDAR_SAMPLES");
  const calSampleEnd = frameGallery.indexOf("];", calSampleStart);
  assert.ok(calSampleStart > -1 && calSampleEnd > calSampleStart);
  const calSampleBlock = frameGallery.slice(calSampleStart, calSampleEnd);

  assert.ok(calSampleBlock.includes("'05-Awaiting'"), "저장 1위권 05-Awaiting이 홈 달력 샘플에 있어야 합니다");
  assert.ok(!calSampleBlock.includes("'08-Ribbon'"), "꼴찌 08-Ribbon은 홈 달력 샘플에서 교체되어야 합니다");
});

test("P0-3: 홈 초기 이미지 페이로드를 WebP로 250KB 이하 경량화하고 3× DPR 달력 JPG 낭비·렌더 차단 폰트·단일 번들을 해소한다", () => {
  const homeAssets = [
    "public/popover/4v_1.webp",
    "public/popover/1l.webp",
    "public/popover/2h.webp",
    "public/popover/4v_2.webp",
    "public/templates/calendar/2027/4x6/01-Crayon.thumb.webp",
    "public/templates/calendar/2027/4x6/02-Woodland.thumb.webp",
    "public/templates/calendar/2027/4x6/05-Awaiting.thumb.webp",
  ];
  let totalBytes = 0;
  for (const assetPath of homeAssets) {
    assert.equal(existsSync(assetPath), true, `${assetPath}가 존재해야 합니다`);
    totalBytes += statSync(assetPath).size;
  }
  assert.ok(totalBytes <= 250 * 1024, `홈 초기 이미지 합계가 250KB 이하여야 합니다 (현재 ${Math.round(totalBytes / 1024)}KB)`);

  assert.ok(frameGallery.includes("/popover/4v_1.webp"));
  assert.ok(frameGallery.includes("/popover/1l.webp"));
  assert.doesNotMatch(frameGallery, /srcSet=/, "홈 달력 썸네일에서 1200w JPG를 내려받는 srcSet을 제거해야 합니다");
  assert.match(html, /media="print"\s+onload="this\.media='all'"/);
  assert.match(html, /<noscript>/);
  assert.match(viteConfig, /node_modules\/konva\//);
  assert.match(viteConfig, /vendor-konva/);
  assert.doesNotMatch(viteConfig, /vendor-react/, "react/react-dom을 별도 청크로 분리하면 Rollup CJS 순환 참조로 프로덕션 useLayoutEffect 오류가 발생합니다");
  assert.doesNotMatch(viteConfig, /node_modules\/react-konva['"]?\s*\)/, "react-konva를 konva 청크에 섞으면 React 초기화 전 접근 오류가 발생합니다");
});

test("P0-4·P0-5: 모바일 저장 오버레이 높이·인앱 안내·새 탭/길게 누르기 계측·GA4 300ms 빠른 로드·pagehide 이탈 구분을 지킨다", () => {
  assert.match(ga, /const SCRIPT_LOAD_DELAY_MS = 300;/);
  assert.match(app, /leave_reason:\s*'hidden'/);
  assert.match(app, /leave_reason:\s*'pagehide'/);
  assert.match(app, /addEventListener\('pagehide'/);
  assert.match(app, /maxHeight:\s*isStickerExportPreview \? '34dvh' : '38dvh'/);
  assert.match(app, /maxHeight:\s*isStickerExportPreview \? '40dvh' : '48dvh'/);
  assert.match(app, /className=\{hasExportDownloadStarted \? 'linear-status--success' : undefined\}/);
  assert.match(app, /오른쪽 위 ⋮ 메뉴에서 \[다른 브라우저로 열기\]/);
  assert.match(app, /trackUsage\('save_preview_open_tab'/);
  assert.match(app, /browser_family:\s*getMobileBrowserFamily\(getCurrentUserAgent\(\)\)/);
  assert.match(app, /trigger_type:\s*triggerType/);
  assert.match(app, /noticeFocusSelectorRef/);
});

test("P1-1·P1-3·P1-4·P2-1·P2-3: 글씨 수정 끝·스티커 바로 바꾸기·1컷 사진 넣기 CTA·인기 글꼴 순위·비활성 버튼 대비를 지킨다", () => {
  assert.match(editorPanel, /data-analytics-label="글씨 수정 끝"[\s\S]{0,650}수정 끝/);
  assert.match(editorPanel, /data-analytics-label="새 글씨 하나 더"[\s\S]{0,500}\+ 새 글씨 하나 더/);
  assert.match(canvasStage, /data-analytics-label="다른 스티커로 바꾸기"[\s\S]{0,500}다른 모양으로 바꾸기/);
  assert.match(canvasStage, /data-analytics-label="빈 칸 사진 넣기"[\s\S]{0,900}사진 넣기/);
  assert.match(canvasStage, /isUnsupportedRawImageFile/);
  assert.match(editorPanel, /stickerReplaceAutoNonce/);
  assert.match(editorPanel, /onConsumeStickerReplaceAuto/);
  assert.deepEqual(POPULAR_FONT_NAMES, [
    "온글잎 위씨리스트",
    "온글잎 박다현체",
    "Aritaburi",
    "GowunBatang-Regular",
    "MemomentKkukkukk",
  ]);
  assert.match(editorPanel, /isPopularFont && \([\s\S]{0,240}인기/);
  assert.match(css, /\.linear-button:disabled:hover,\s*\.linear-button:disabled:active\s*\{[\s\S]*?background-color:\s*var\(--atelier-bg\);/);
});
