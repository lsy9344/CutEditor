import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const loadModule = async () =>
  import(`../src/canvas/keyboardShortcuts.ts?ts=${Date.now()}`);

test("선택된 이미지 id가 있으면 해당 이미지를 우선 반환한다", async () => {
  const { getSelectedImageFromState } = await loadModule();
  const images = [
    { id: "img-1", slotId: "slot-1", x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
    { id: "img-2", slotId: "slot-2", x: 10, y: 20, scaleX: 1.2, scaleY: 1.2, rotation: 5 },
  ];

  const selected = getSelectedImageFromState({
    selection: "img-2",
    selectedSlot: "slot-1",
    userImages: images,
  });

  assert.equal(selected?.id, "img-2");
});

test("선택된 이미지가 없으면 selectedSlot 기준으로 이미지를 찾는다", async () => {
  const { getSelectedImageFromState } = await loadModule();
  const images = [
    { id: "img-1", slotId: "slot-1", x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
    { id: "img-2", slotId: "slot-2", x: 10, y: 20, scaleX: 1.2, scaleY: 1.2, rotation: 5 },
  ];

  const selected = getSelectedImageFromState({
    selection: "missing",
    selectedSlot: "slot-2",
    userImages: images,
  });

  assert.equal(selected?.id, "img-2");
});

test("Tab 순환은 프레임 슬롯 순서대로 이미지가 있는 슬롯만 돈다", async () => {
  const { getNextImageSelection } = await loadModule();
  const images = [
    { id: "img-2", slotId: "slot-2", x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
    { id: "img-4", slotId: "slot-4", x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
  ];

  const next = getNextImageSelection({
    selection: "img-2",
    selectedSlot: "slot-2",
    slotOrder: ["slot-1", "slot-2", "slot-3", "slot-4"],
    userImages: images,
    direction: 1,
  });

  assert.deepEqual(next, { imageId: "img-4", slotId: "slot-4" });
});

test("Shift+Tab은 첫 번째 이미지에서 마지막 이미지로 순환한다", async () => {
  const { getNextImageSelection } = await loadModule();
  const images = [
    { id: "img-1", slotId: "slot-1", x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
    { id: "img-3", slotId: "slot-3", x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
  ];

  const next = getNextImageSelection({
    selection: "img-1",
    selectedSlot: "slot-1",
    slotOrder: ["slot-1", "slot-2", "slot-3"],
    userImages: images,
    direction: -1,
  });

  assert.deepEqual(next, { imageId: "img-3", slotId: "slot-3" });
});

test("키보드 이동은 현재 스케일을 반영해 슬롯 허용 범위 안으로 클램프된다", async () => {
  const { getClampedKeyboardMove } = await loadModule();

  const moved = getClampedKeyboardMove({
    image: { id: "img-1", slotId: "slot-1", x: 0, y: 0, scaleX: 2, scaleY: 2, rotation: 0 },
    slot: { id: "slot-1", x: 100, y: 200, width: 300, height: 300 },
    displaySize: { width: 150, height: 120 },
    delta: { x: 400, y: -500 },
  });

  assert.deepEqual(moved, { x: 225, y: -330 });
});

const roundSize = ({ width, height }) => ({
  width: Math.round(width * 100) / 100,
  height: Math.round(height * 100) / 100,
});

// 칸: 가는 칸 84×200(0.42), 넓은 칸 159×100(1.59), 정사각 칸 100×100
// 사진: 가로 3000×2000, 세로 2000×3000, 정사각 1000×1000
const COVER_CASES = [
  { slot: [84, 200], photo: [3000, 2000], expected: { width: 300, height: 200 } },
  { slot: [84, 200], photo: [2000, 3000], expected: { width: 133.33, height: 200 } },
  { slot: [84, 200], photo: [1000, 1000], expected: { width: 200, height: 200 } },
  { slot: [159, 100], photo: [3000, 2000], expected: { width: 159, height: 106 } },
  { slot: [159, 100], photo: [2000, 3000], expected: { width: 159, height: 238.5 } },
  { slot: [159, 100], photo: [1000, 1000], expected: { width: 159, height: 159 } },
  { slot: [100, 100], photo: [3000, 2000], expected: { width: 150, height: 100 } },
  { slot: [100, 100], photo: [2000, 3000], expected: { width: 100, height: 150 } },
  { slot: [100, 100], photo: [1000, 1000], expected: { width: 100, height: 100 } },
];

test("꽉 채우기 크기는 칸보다 작지 않고 사진 비율을 지킨다", async () => {
  const { getCoveredImageSize } = await loadModule();

  for (const { slot, photo, expected } of COVER_CASES) {
    const size = getCoveredImageSize(photo[0], photo[1], slot[0], slot[1]);
    assert.deepEqual(roundSize(size), expected, `칸 ${slot.join("×")}, 사진 ${photo.join("×")}`);
  }
});

test("꽉 채우기 크기는 크기가 0인 입력이면 칸 크기를 돌려준다", async () => {
  const { getCoveredImageSize } = await loadModule();

  assert.deepEqual(getCoveredImageSize(0, 2000, 84, 200), { width: 84, height: 200 });
  assert.deepEqual(getCoveredImageSize(3000, 0, 84, 200), { width: 84, height: 200 });
  assert.deepEqual(getCoveredImageSize(3000, 2000, 0, 200), { width: 0, height: 200 });
});

test("틀의 맞춤 방식에 따라 전체 보이기 또는 꽉 채우기 크기를 고른다", async () => {
  const { getFittedImageSize } = await loadModule();

  assert.deepEqual(getFittedImageSize("contain", 3000, 2000, 84, 200), { width: 84, height: 56 });
  assert.deepEqual(getFittedImageSize("cover", 3000, 2000, 84, 200), { width: 300, height: 200 });
});

test("확대/축소는 최소 스케일 0.1 아래로 내려가지 않는다", async () => {
  const { getScaledTransform } = await loadModule();

  const scaled = getScaledTransform({
    image: { id: "img-1", slotId: "slot-1", x: 0, y: 0, scaleX: 0.11, scaleY: 0.11, rotation: 0 },
    scaleFactor: 0.5,
  });

  assert.deepEqual(scaled, { scaleX: 0.1, scaleY: 0.1 });
});

test("회전은 현재 각도에 delta를 더한다", async () => {
  const { getRotatedTransform } = await loadModule();

  const rotated = getRotatedTransform({
    image: { id: "img-1", slotId: "slot-1", x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 15 },
    deltaDegrees: -5,
  });

  assert.deepEqual(rotated, { rotation: 10 });
});

test("캔버스 래퍼는 포인터다운 캡처 없이 키보드 포커스를 받는다", () => {
  const source = readFileSync("src/canvas/CanvasStage.tsx", "utf8");

  assert.match(source, /tabIndex=\{0\}/);
  assert.match(source, /onKeyDown=\{handleCanvasKeyDown\}/);
  assert.doesNotMatch(source, /onPointerDownCapture=\{focusCanvasArea\}/);
});

test("캔버스 래퍼는 활성 outline으로 레이아웃이 달라지지 않는다", () => {
  const source = readFileSync("src/canvas/CanvasStage.tsx", "utf8");

  assert.doesNotMatch(source, /outline:\s*isCanvasActive/);
  assert.doesNotMatch(source, /outlineOffset:/);
});

test("캔버스 키보드 삭제는 스티커 삭제 콜백도 지원한다", () => {
  const source = readFileSync("src/canvas/CanvasStage.tsx", "utf8");

  assert.match(source, /onStickerDelete\?: \(stickerId: string\) => void;/);
  assert.match(source, /onStickerDelete\?\.\(selectedSticker\.id\)/);
});

test("캔버스 키보드 삭제는 텍스트 삭제 콜백도 지원한다", () => {
  const source = readFileSync("src/canvas/CanvasStage.tsx", "utf8");

  assert.match(source, /onTextDelete\?: \(textId: string\) => void;/);
  assert.match(source, /onTextDelete\?\.\(selectedText\.id\)/);
});

test("App은 스티커 삭제 콜백을 CanvasStage에 전달한다", () => {
  const source = readFileSync("src/App.tsx", "utf8");

  assert.match(
    source,
    /<CanvasStage[\s\S]*onStickerDelete=\{handleStickerDelete\}[\s\S]*\/>/
  );
});

test("App은 텍스트 삭제 콜백을 CanvasStage에 전달한다", () => {
  const source = readFileSync("src/App.tsx", "utf8");

  assert.match(
    source,
    /<CanvasStage[\s\S]*onTextDelete=\{handleTextDelete\}[\s\S]*\/>/
  );
});

test("스티커 클릭은 캔버스 포커스를 유지하도록 selectSticker를 사용한다", () => {
  const source = readFileSync("src/canvas/CanvasStage.tsx", "utf8");

  assert.match(source, /const selectSticker = useCallback/);
  assert.match(source, /onClick=\{\(\) => selectSticker\(sticker.id\)\}/);
  assert.match(source, /onTap=\{\(\) => selectSticker\(sticker.id\)\}/);
  assert.match(source, /onDragStart=\{\(\) => selectSticker\(sticker.id\)\}/);
});

test("스티커 방향키 이동은 좌표에 delta를 더한다", async () => {
  const { getNudgedPosition } = await loadModule();

  const moved = getNudgedPosition({
    x: 120,
    y: 240,
    delta: { x: -20, y: 5 },
  });

  assert.deepEqual(moved, { x: 100, y: 245 });
});

test("캔버스 키보드 방향키는 선택된 스티커 이동도 지원한다", () => {
  const source = readFileSync("src/canvas/CanvasStage.tsx", "utf8");

  assert.match(source, /onStickerUpdate\?\.\(selectedSticker\.id,/);
  assert.match(source, /getNudgedPosition\(\{/);
});

test("텍스트 정렬은 캔버스가 아니라 선택 박스 폭을 기준으로 렌더링한다", () => {
  const appSource = readFileSync("src/App.tsx", "utf8");
  const stageSource = readFileSync("src/canvas/CanvasStage.tsx", "utf8");

  assert.match(appSource, /boxWidth:\s*number;/);
  assert.match(appSource, /const getMinimumTextBoxWidth = useCallback/);
  assert.match(appSource, /Object\.assign\(newText, resolveFontAwareTextBoxWidth\(\{[\s\S]*?minimumBoxWidth: getMinimumTextBoxWidth\(newText\),/);
  assert.doesNotMatch(appSource, /updatedText\.x = getAlignedTextX\(updatedText, updatedText\.textAlign\);/);

  assert.match(stageSource, /const renderedTextWidth = textItem\.isVertical \? dimensions\.width : textItem\.boxWidth;/);
  assert.match(stageSource, /width=\{renderedTextWidth\}/);
  assert.match(stageSource, /offsetX=\{renderedTextWidth \/ 2\}/);
  assert.match(stageSource, /onTransformEnd=\{\(\) => \{/);
  assert.match(stageSource, /const nextState = getNextTextTransformState\(\{/);
  assert.match(stageSource, /width: node\.width\(\),/);
  assert.match(stageSource, /onTextUpdate\?\.\(textItem\.id, nextState\);/);
  assert.match(stageSource, /node\.scaleX\(1\);/);
  assert.match(stageSource, /node\.scaleY\(1\);/);
  assert.match(stageSource, /id=\{`transformer-text-\$\{textItem\.id\}`\}[\s\S]*flipEnabled=\{false\}/);
});

test("스티커 transform은 scale을 상태에 반영한 뒤 노드 기준값을 다시 맞춘다", () => {
  const source = readFileSync("src/canvas/CanvasStage.tsx", "utf8");

  assert.match(source, /onDragMove=\{\(e\) => \{\s*onStickerUpdate\?\.\(sticker\.id,\s*\{\s*x: e\.target\.x\(\),\s*y: e\.target\.y\(\),?\s*\}\);?\s*\}\}/s);
  assert.match(source, /const appliedScaleX = Math\.abs\(rawScaleX\) \|\| 1;/);
  assert.match(source, /const appliedScaleY = Math\.abs\(rawScaleY\) \|\| 1;/);
  assert.match(source, /node\.scaleX\(sticker\.flipX \? -appliedScaleX : appliedScaleX\);/);
  assert.match(source, /node\.scaleY\(sticker\.flipY \? -appliedScaleY : appliedScaleY\);/);
});
