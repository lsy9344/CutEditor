import test from "node:test";
import assert from "node:assert/strict";

import {
  getCanvasEscapeAction,
  getCenterRotatedTransform,
  getCenterScaledTransform,
  getControlPanelEscapeAction,
  isActivationKey,
  isTabLeavingImages,
} from "../../src/canvas/keyboardShortcuts.ts";

const TOLERANCE = 1e-9;

const makeImage = (id: string, slotId: string) => ({ id, slotId, x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 });

const assertClose = (actual: number, expected: number, label: string) => {
  assert.ok(Math.abs(actual - expected) < TOLERANCE, `${label}: expected ${expected}, received ${actual}`);
};

// 왼쪽 위 기준 변형의 화면상 가운데: (x, y) + R(rotation)(scaleX·w/2, scaleY·h/2)
const getVisualCenter = (
  item: { x: number; y: number; scaleX: number; scaleY: number; rotation: number },
  size: { width: number; height: number },
) => {
  const radians = (item.rotation * Math.PI) / 180;
  const halfWidth = (item.scaleX * size.width) / 2;
  const halfHeight = (item.scaleY * size.height) / 2;
  return {
    x: item.x + halfWidth * Math.cos(radians) - halfHeight * Math.sin(radians),
    y: item.y + halfWidth * Math.sin(radians) + halfHeight * Math.cos(radians),
  };
};

const slotOrder = ["slot-1", "slot-2", "slot-3", "slot-4"];
const photos = [makeImage("a", "slot-1"), makeImage("b", "slot-2"), makeImage("c", "slot-3")];

const isLeaving = (selection: string | null, selectedSlot: string | null, direction: 1 | -1) =>
  isTabLeavingImages({ selection, selectedSlot, slotOrder, userImages: photos, direction });

test("가운데 기준 돌리기: 100×50, 90도 돌리면 x 75, y -25, rotation 90이 된다", () => {
  const result = getCenterRotatedTransform({
    image: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
    displaySize: { width: 100, height: 50 },
    deltaDegrees: 90,
  });

  assertClose(result.x, 75, "x");
  assertClose(result.y, -25, "y");
  assertClose(result.rotation, 90, "rotation");
});

test("가운데 기준 돌리기: 확대·기울어진 사진도 돌리기 전후 가운데가 같다", () => {
  const image = { x: 10, y: 20, scaleX: 2, scaleY: 2, rotation: 30 };
  const displaySize = { width: 80, height: 60 };

  const result = getCenterRotatedTransform({ image, displaySize, deltaDegrees: -90 });

  const before = getVisualCenter(image, displaySize);
  const after = getVisualCenter({ ...image, x: result.x, y: result.y, rotation: result.rotation }, displaySize);
  assertClose(after.x, before.x, "center x");
  assertClose(after.y, before.y, "center y");
  assertClose(result.rotation, -60, "rotation");
});

test("가운데 기준 돌리기: 유한하지 않은 값은 0, 0, 1, 1, 0으로 보고 계산한다", () => {
  const result = getCenterRotatedTransform({
    image: { x: Number.NaN, y: Number.POSITIVE_INFINITY, scaleX: Number.NaN, scaleY: Number.NaN, rotation: Number.NaN },
    displaySize: { width: 100, height: 50 },
    deltaDegrees: 90,
  });

  assertClose(result.x, 75, "x");
  assertClose(result.y, -25, "y");
  assertClose(result.rotation, 90, "rotation");
});

test("isActivationKey는 Enter와 Space만 true다", () => {
  assert.equal(isActivationKey("Enter"), true);
  assert.equal(isActivationKey(" "), true);
  assert.equal(isActivationKey("Tab"), false);
  assert.equal(isActivationKey("a"), false);
  assert.equal(isActivationKey("Spacebar"), false);
});

test("Tab 앞으로: 마지막 사진에서만 캔버스 밖으로 나간다", () => {
  assert.equal(isLeaving(null, null, 1), false);
  assert.equal(isLeaving("a", "slot-1", 1), false);
  assert.equal(isLeaving("b", "slot-2", 1), false);
  assert.equal(isLeaving("c", "slot-3", 1), true);
});

test("Tab 뒤로: 선택이 없거나 첫 사진이면 캔버스 밖으로 나간다", () => {
  assert.equal(isLeaving(null, null, -1), true);
  assert.equal(isLeaving("a", "slot-1", -1), true);
  assert.equal(isLeaving("b", "slot-2", -1), false);
  assert.equal(isLeaving("c", "slot-3", -1), false);
});

test("Tab: 사진이 없으면 앞뒤 모두 밖으로 나가고, 모르는 선택은 앞으로 false 뒤로 true다", () => {
  const emptyArgs = { selection: null, selectedSlot: null, slotOrder, userImages: [] };
  assert.equal(isTabLeavingImages({ ...emptyArgs, direction: 1 }), true);
  assert.equal(isTabLeavingImages({ ...emptyArgs, direction: -1 }), true);

  assert.equal(isLeaving("unknown", null, 1), false);
  assert.equal(isLeaving("unknown", null, -1), true);
});

test("Tab: 사진 순서는 slotOrder를 따른다", () => {
  const reversedOrder = ["slot-2", "slot-1"];
  const userImages = [makeImage("a", "slot-1"), makeImage("b", "slot-2")];
  const base = { slotOrder: reversedOrder, userImages, direction: 1 as const };

  assert.equal(isTabLeavingImages({ ...base, selection: "a", selectedSlot: "slot-1" }), true);
  assert.equal(isTabLeavingImages({ ...base, selection: "b", selectedSlot: "slot-2" }), false);
});

const canvasSize = { width: 480, height: 720 };

test("가운데 기준 크기 바꾸기: 100×50을 2배 하면 왼쪽 위로 50, 25 옮겨지고 scale 2가 된다", () => {
  const result = getCenterScaledTransform({
    item: { x: 150, y: 125, scaleX: 1, scaleY: 1, rotation: 0 },
    size: { width: 100, height: 50 },
    scaleFactor: 2,
    canvasSize,
  });

  assertClose(result.x, 100, "x");
  assertClose(result.y, 100, "y");
  assertClose(result.scaleX, 2, "scaleX");
  assertClose(result.scaleY, 2, "scaleY");
});

test("가운데 기준 크기 바꾸기: 기울어진 스티커도 가운데가 같고, 이미 작은 것은 더 줄지 않는다", () => {
  const item = { x: 10, y: 20, scaleX: 1.5, scaleY: 1.5, rotation: 30 };
  const size = { width: 80, height: 60 };

  const shrunk = getCenterScaledTransform({ item, size, scaleFactor: 1 / 1.1, canvasSize });

  const before = getVisualCenter(item, size);
  const after = getVisualCenter({ ...item, x: shrunk.x, y: shrunk.y, scaleX: shrunk.scaleX, scaleY: shrunk.scaleY }, size);
  assertClose(after.x, before.x, "center x");
  assertClose(after.y, before.y, "center y");

  const smallestItem = { x: 10, y: 20, scaleX: 0.1, scaleY: 0.1, rotation: 30 };
  const clamped = getCenterScaledTransform({ item: smallestItem, size, scaleFactor: 0.5, canvasSize });
  assertClose(clamped.scaleX, 0.1, "clamped scaleX");
  assertClose(clamped.scaleY, 0.1, "clamped scaleY");
  assertClose(clamped.x, 10, "clamped x");
  assertClose(clamped.y, 20, "clamped y");
});

test("가운데 기준 크기 바꾸기: 큰 원본을 작은 배율로 붙인 스티커도 [작게]에 줄고 비율을 지킨다", () => {
  // 1200×1500으로 오린 사진을 긴 변 108px로 붙인 경우. 배율만 보면 0.1보다 작다.
  const item = { x: 100, y: 100, scaleX: 0.072, scaleY: 0.072, rotation: 0 };
  const shrunk = getCenterScaledTransform({ item, size: { width: 1200, height: 1500 }, scaleFactor: 1 / 1.2, canvasSize });

  assertClose(shrunk.scaleX, 0.06, "scaleX");
  assertClose(shrunk.scaleY, 0.06, "scaleY");
});

test("가운데 기준 크기 바꾸기: 여러 번 줄여도 긴 변이 20px에서 멈추고 가로세로 비율이 같다", () => {
  const size = { width: 400, height: 1000 };
  let item = { x: 0, y: 0, scaleX: 0.1, scaleY: 0.1, rotation: 0 };
  for (let count = 0; count < 30; count += 1) {
    item = { ...item, ...getCenterScaledTransform({ item, size, scaleFactor: 1 / 1.2, canvasSize }) };
  }

  assertClose(item.scaleY * size.height, 20, "긴 변");
  assertClose(item.scaleX, item.scaleY, "비율");
});

// 감싸는 사각형: 돌린 네 모서리로 따로 계산한다.
const getCornerBox = (item: { x: number; y: number; scaleX: number; scaleY: number; rotation: number }, size: { width: number; height: number }) => {
  const radians = (item.rotation * Math.PI) / 180;
  const corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([column, row]) => {
    const dx = column * size.width * item.scaleX;
    const dy = row * size.height * item.scaleY;
    return { x: item.x + dx * Math.cos(radians) - dy * Math.sin(radians), y: item.y + dx * Math.sin(radians) + dy * Math.cos(radians) };
  });
  return {
    left: Math.min(...corners.map(({ x }) => x)), right: Math.max(...corners.map(({ x }) => x)),
    top: Math.min(...corners.map(({ y }) => y)), bottom: Math.max(...corners.map(({ y }) => y)),
  };
};

test("크게: 1컷 아래쪽에 붙은 스티커를 처음 키워도 아래가 잘리지 않게 위로 옮긴다", () => {
  // 1컷 '사진에 글씨새기기'에 긴 변 120px로 붙은 스티커. 가운데를 지키면 아래가 723.6px가 된다.
  const item = { x: 345, y: 591.6, scaleX: 0.12, scaleY: 0.12, rotation: 0 };
  const size = { width: 1000, height: 1000 };
  const grown = { ...item, ...getCenterScaledTransform({ item, size, scaleFactor: 1.2, canvasSize }) };
  const box = getCornerBox(grown, size);

  assertClose(grown.scaleX, 0.144, "scaleX");
  assertClose(box.bottom, 720, "아래");
  assertClose((box.left + box.right) / 2, 405, "가로 가운데는 그대로");
});

for (const rotation of [0, 30, 90]) {
  test(`크게: ${rotation}도로 놓인 스티커를 계속 키우면 캔버스에 꽉 차는 크기에서 멈추고 밖으로 나가지 않는다`, () => {
    const size = { width: 900, height: 600 };
    let item = { x: 240, y: 300, scaleX: 0.1, scaleY: 0.1, rotation };
    for (let count = 0; count < 30; count += 1) {
      item = { ...item, ...getCenterScaledTransform({ item, size, scaleFactor: 1.2, canvasSize }) };
      const box = getCornerBox(item, size);
      assert.ok(box.left >= -0.001 && box.top >= -0.001 && box.right <= 480.001 && box.bottom <= 720.001, `${count}번째 ${JSON.stringify(box)}`);
    }
    const box = getCornerBox(item, size);
    assert.ok(box.right - box.left > 479.9 || box.bottom - box.top > 719.9, "한 변이 캔버스에 닿을 때까지 커진다");

    // 더 키울 수 없으면 값이 그대로라 되돌리기 단계도 늘지 않는다.
    const { x, y, scaleX, scaleY } = item;
    assert.deepEqual(getCenterScaledTransform({ item, size, scaleFactor: 1.2, canvasSize }), { x, y, scaleX, scaleY });
  });
}

test("크게·작게: 일부러 캔버스 밖으로 걸쳐 놓은 쪽은 안으로 끌어오지 않고, 더 나가지도 않게 한다", () => {
  const item = { x: -40, y: 300, scaleX: 1, scaleY: 1, rotation: 0 };
  const size = { width: 100, height: 100 };

  const grown = getCornerBox({ ...item, ...getCenterScaledTransform({ item, size, scaleFactor: 1.2, canvasSize }) }, size);
  assertClose(grown.left, -40, "왼쪽은 걸친 만큼만");
  assertClose(grown.right, 80, "커진 만큼 안쪽으로");

  const shrunk = getCornerBox({ ...item, ...getCenterScaledTransform({ item, size, scaleFactor: 0.5, canvasSize }) }, size);
  assertClose(shrunk.left, -15, "줄일 때는 가운데 기준");
  assertClose(shrunk.right, 35, "줄일 때는 가운데 기준");
});

test("캔버스 Esc: 지우기 모드면 모드만 끝낸다", () => {
  assert.equal(getCanvasEscapeAction("erase-photo"), "end-erase-mode");
});

test("캔버스 Esc: 지우기 모드가 아니면 지금처럼 선택을 푼다", () => {
  assert.equal(getCanvasEscapeAction("none"), "clear-selection");
  assert.equal(getCanvasEscapeAction("erase-cutout"), "clear-selection");
});

test("캔버스 Esc: 고르기 모드에서는 고르기를 끝낸다", () => {
  assert.equal(getCanvasEscapeAction("pick-point"), "end-pick-mode");
});

test("제어판 Esc: 사진 지우기와 고르기에서만 끝내기로 쓴다", () => {
  assert.equal(getControlPanelEscapeAction("erase-photo"), "end-erase-mode");
  assert.equal(getControlPanelEscapeAction("pick-point"), "end-pick-mode");
  assert.equal(getControlPanelEscapeAction("none"), "none");
  assert.equal(getControlPanelEscapeAction("erase-cutout"), "none");
});
