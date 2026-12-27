import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { getFreedPointerIds, KONVA_MOUSE_POINTER_ID } from "../../src/canvas/pointerCapture.ts";

test("손을 뗀 포인터는 종류별로 Konva가 쓰는 번호를 돌려준다", () => {
  assert.deepEqual(getFreedPointerIds({ type: "pointerup", pointerId: 7 }), [7]);
  assert.deepEqual(getFreedPointerIds({ type: "pointercancel", pointerId: 3 }), [3]);
  assert.deepEqual(getFreedPointerIds({ type: "mouseup" }), [KONVA_MOUSE_POINTER_ID]);
  assert.deepEqual(getFreedPointerIds({ type: "touchend", changedTouches: [{ identifier: 0 }, { identifier: 2 }] }), [0, 2]);
  assert.deepEqual(getFreedPointerIds({ type: "touchcancel", changedTouches: [{ identifier: 1 }] }), [1]);
});

test("눌린 단추 없이 움직이는 포인터는 놓인 것으로 본다", () => {
  assert.deepEqual(getFreedPointerIds({ type: "pointermove", buttons: 0, pointerId: 1 }), [1]);
  assert.deepEqual(getFreedPointerIds({ type: "mousemove", buttons: 0 }), [KONVA_MOUSE_POINTER_ID]);
});

test("누른 채 움직이는 포인터는 끌기가 이어지는 중이라 풀지 않는다", () => {
  assert.deepEqual(getFreedPointerIds({ type: "pointermove", buttons: 1, pointerId: 1 }), []);
  assert.deepEqual(getFreedPointerIds({ type: "mousemove", buttons: 1 }), []);
});

test("CanvasStage는 blur·contextmenu에서도 activePointerIdsRef와 Stage 포인터 묶임을 모두 정리한다", () => {
  const source = readFileSync("src/canvas/CanvasStage.tsx", "utf8");
  assert.match(source, /const resetEvents = \["blur", "contextmenu"\] as const;/);
  assert.match(source, /activePointerIdsRef\.current\.clear\(\);/);
});
