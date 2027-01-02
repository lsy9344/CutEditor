import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("편집 패널의 스티커 삽입 버튼은 실제로 로드된 미리보기만 허용한다", () => {
  const source = readFileSync("src/ui/EditorPanel.tsx", "utf8");

  assert.match(source, /loadedStickerPreviews/);
  assert.match(source, /const isInsertable = isReady && loadedStickerPreviews\[slot\.key\] === true;/);
  assert.match(source, /onLoad=\{\(\) => handleStickerPreviewLoad\(slot\.key\)\}/);
  assert.match(source, /cursor: isInsertable \? 'pointer' : 'not-allowed'/);
});

test("모바일 편집 캔버스는 기본적으로 스크롤을 허용한다", () => {
  const source = readFileSync("src/components/components.css", "utf8");

  assert.match(source, /\.app-main--mobile-editor \.konvajs-content,/);
  assert.match(source, /\.app-main--mobile-editor \.konvajs-content canvas \{/);
  assert.match(source, /touch-action:\s*pan-x pan-y;/);
});

test("CanvasStage는 모바일 드래그를 위해 Konva 포인터 캡처를 켠다", () => {
  const source = readFileSync("src/canvas/CanvasStage.tsx", "utf8");

  assert.match(source, /KonvaCore\.hitOnDragEnabled = true;/);
  assert.match(source, /KonvaCore\.capturePointerEventsEnabled = true;/);
});

test("App은 캔버스 selection에 editorState 선택값을 그대로 전달한다", () => {
  const source = readFileSync("src/App.tsx", "utf8");

  assert.match(source, /<CanvasStage[\s\S]*selection=\{editorState\.selection\}[\s\S]*\/>/);
});

test("CanvasStage는 선택된 이미지만 모바일에서 직접 조작할 수 있게 제한한다", () => {
  const source = readFileSync("src/canvas/CanvasStage.tsx", "utf8");

  assert.match(source, /const isTouchManipulationActive = Boolean\(selection\) \|\| isPhotoEraseMode \|\| isCutoutPickMode;/);
  assert.match(source, /const isSelectedImage = selection === userImage\.id;/);
  assert.match(source, /draggable=\{!exportMode && isSelectedImage && photoEdit\.toolMode === "none"\}/);
  assert.match(source, /selectImage\(userImage\.id, userImage\.slotId\);/);
  assert.match(source, /if \(e\.evt\.touches\.length < 2\) \{\s*pinchRef\.current = null;\s*return;\s*\}/s);
  assert.match(source, /onTap=\{\(\) => \{\s*selectImage\(userImage\.id, slot\.id\);\s*\}\}/s);
});

test("CanvasStage는 선택이 없을 때 모바일 캔버스 스크롤을 다시 허용한다", () => {
  const source = readFileSync("src/canvas/CanvasStage.tsx", "utf8");
  const css = readFileSync("src/components/components.css", "utf8");

  assert.match(source, /const touchAction = isTouchManipulationActive \? 'none' : 'pan-x pan-y';/);
  assert.match(source, /stageContainer\.style\.touchAction = touchAction;/);
  assert.match(source, /canvas\.style\.touchAction = touchAction;/);
  assert.match(css, /touch-action:\s*pan-x pan-y;/);
});

test("CanvasStage는 배경을 탭하면 현재 선택을 해제한다", () => {
  const source = readFileSync("src/canvas/CanvasStage.tsx", "utf8");

  assert.match(source, /const clearCanvasSelection = useCallback\(\(\) => \{/);
  assert.match(source, /onSelect\?\.\(null\);/);
  assert.match(source, /onSlotSelect\?\.\(null\);/);
  assert.match(source, /onMouseDown=\{handleStagePointerDown\}/);
  assert.match(source, /onTouchStart=\{handleStagePointerDown\}/);
});

test("CanvasStage는 스티커 이미지를 상위 캐시에서 읽고 선택된 스티커만 드래그한다", () => {
  const source = readFileSync("src/canvas/CanvasStage.tsx", "utf8");

  assert.match(source, /draggable=\{!exportMode && isSelected && photoEdit\.toolMode === "none"\}/);
  assert.match(source, /onDragStart=\{\(\) => selectSticker\(sticker\.id\)\}/);
  assert.match(source, /id=\{`transformer-\$\{sticker\.id\}`\}[\s\S]*flipEnabled=\{false\}/);
});

test("스티커 손잡이는 모서리 4개와 돌리기만 두고 비율을 지키며 스티커 바깥에 놓인다", () => {
  const source = readFileSync("src/canvas/CanvasStage.tsx", "utf8");
  const start = source.indexOf("id={`transformer-${sticker.id}`}");
  const transformer = source.slice(start, source.indexOf("/>", start));

  assert.ok(start >= 0);
  assert.match(transformer, /enabledAnchors=\{\['top-left', 'top-right', 'bottom-left', 'bottom-right'\]\}/);
  assert.match(transformer, /keepRatio=\{true\}/);
  assert.match(transformer, /anchorSize=\{24\}/);
  assert.match(transformer, /rotateAnchorOffset=\{getRotateHandleOffset\(\{ sticker, layout: selectedLayout, displayScale: zoom \}\)\}/); // 휴대폰의 납작한 캔버스에서도 돌리기 손잡이가 잘리지 않는다
  assert.match(transformer, /padding=\{12\}/); // 손잡이 절반. 안쪽 끝이 스티커 가장자리에 닿습니다.
  assert.doesNotMatch(transformer, /rotateEnabled=\{false\}/);
});

test("스티커 카드는 [자세히]를 열지 않아도 맨 위에 44px [작게]·[크게]를, 그 아래에 안내를 보인다", () => {
  const source = readFileSync("src/canvas/CanvasStage.tsx", "utf8");
  const card = source.slice(source.indexOf("{selectedSticker && ("));
  assert.match(source, /const stickerMoveGuide = \(\s*<p [^>]*>\s*끌어서 옮기고, \[작게\]·\[크게\]로 크기를 바꿔요/);
  const guideIndex = card.indexOf("{!isCenterNoticeShown && stickerMoveGuide}");
  const smallerIndex = card.indexOf("scaleSelectedStickerBy(1 / STICKER_SCALE_FACTOR)");
  const largerIndex = card.indexOf("scaleSelectedStickerBy(STICKER_SCALE_FACTOR)");
  const cutoutToolsIndex = card.indexOf("{selectedSticker.cutout && (() => {");

  // 낮은 가로 화면에서도 고른 직후 버튼이 가려지지 않도록 버튼이 안내보다 먼저입니다(Codex 필수 3).
  assert.ok(smallerIndex > 0 && smallerIndex < largerIndex && largerIndex < guideIndex && guideIndex < cutoutToolsIndex);
  assert.match(card.slice(0, guideIndex), /style=\{\{ \.\.\.PHOTO_PANEL_BUTTON_STYLE, flex: 1/); // 높이 44px
  assert.match(source, /const STICKER_SCALE_FACTOR = 1\.2;/);
  assert.doesNotMatch(source, /작게 하기|크게 하기/); // '자세히' 안에 두 벌로 두지 않습니다.
});
