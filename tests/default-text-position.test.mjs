import test from "node:test";
import assert from "node:assert/strict";
import { loadTsModule } from "./helpers/loadTsModule.mjs";

// 프레임은 id 표로 찾습니다. 프레임 논리 캔버스 크기는 세로 480×720, 가로 720×480입니다.
const frameLayout = (id) => (id === "2h" ? { id, canvasWidth: 720, canvasHeight: 480 } : { id, canvasWidth: 480, canvasHeight: 720 });

test("세로 변형 컷들의 기본 텍스트 위치는 각 기준 위치와 같다", async () => {
  const { getDefaultTextPosition } = await loadTsModule("src/ui/defaultTextPosition.ts");

  const twoVertical = getDefaultTextPosition(frameLayout("2v_1"));
  const frameTypes = [
    "4v_1",
    "4v_2",
    "4v_3",
    "4v_4",
    "4v_5",
    "4v_6",
    "3v_1",
    "2v_1",
    "8v_1",
    "8v_2",
    "8v_3",
  ];

  const sixVertical = getDefaultTextPosition(frameLayout("6v_1"));
  const sixVariantTypes = ["6v_1", "6v_2"];

  const nineVertical = getDefaultTextPosition(frameLayout("9v_1"));

  assert.deepEqual(twoVertical, { x: 241.5, y: 630 });

  frameTypes.forEach((frameType) => {
    assert.deepEqual(getDefaultTextPosition(frameLayout(frameType)), twoVertical);
  });

  assert.deepEqual(sixVertical, { x: 241.5, y: 660 });
  sixVariantTypes.forEach((frameType) => {
    assert.deepEqual(getDefaultTextPosition(frameLayout(frameType)), sixVertical);
  });

  assert.deepEqual(nineVertical, { x: 241.5, y: 650 });
});

test("기존 다른 프레임 기본 위치는 유지된다", async () => {
  const { getDefaultTextPosition } = await loadTsModule("src/ui/defaultTextPosition.ts");

  assert.deepEqual(getDefaultTextPosition(frameLayout("2h")), { x: 620, y: 241.5 });
  assert.deepEqual(getDefaultTextPosition(frameLayout("1l")), { x: 241.5, y: 100 });
});

test("표에 없는 틀(달력 장)은 캔버스 가로 가운데, 아래에서 60 위에 글씨를 놓는다", async () => {
  const { getDefaultTextPosition } = await loadTsModule("src/ui/defaultTextPosition.ts");

  assert.deepEqual(
    getDefaultTextPosition({ id: "calendar-2027-4x6-01-crayon-01-03", canvasWidth: 480, canvasHeight: 720 }),
    { x: 240, y: 660 },
  );
  assert.deepEqual(
    getDefaultTextPosition({ id: "calendar-2027-4x6-wide", canvasWidth: 720, canvasHeight: 480 }),
    { x: 360, y: 420 },
  );
});

test("틀이 없으면 왼쪽 위에 놓는다", async () => {
  const { getDefaultTextPosition } = await loadTsModule("src/ui/defaultTextPosition.ts");

  assert.deepEqual(getDefaultTextPosition(null), { x: 10, y: 10 });
});
