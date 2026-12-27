import test from "node:test";
import assert from "node:assert/strict";

import { getReplacedStickerPlacement, getStickerBox, tryLoadStickerDimensions } from "../../src/utils/stickerSizing.ts";

const centerOf = (box: { left: number; top: number; right: number; bottom: number }) => ({
  x: (box.left + box.right) / 2,
  y: (box.top + box.bottom) / 2,
});

test("스티커를 다른 모양으로 바로 바꿔도 중심 위치와 화면상 긴 변 크기를 유지한다", () => {
  const previous = {
    x: 120,
    y: 210,
    width: 200,
    height: 100,
    scaleX: 0.6,
    scaleY: 0.6,
    rotation: 0,
  };
  const next = getReplacedStickerPlacement(previous, { width: 100, height: 300 });
  const beforeCenter = centerOf(getStickerBox(previous));
  const afterCenter = centerOf(getStickerBox({ ...next, rotation: previous.rotation }));

  assert.ok(Math.abs(afterCenter.x - beforeCenter.x) < 1e-6);
  assert.ok(Math.abs(afterCenter.y - beforeCenter.y) < 1e-6);
  assert.ok(Math.abs(Math.max(next.width * next.scaleX, next.height * next.scaleY) - 120) < 1e-6);
});

test("회전된 스티커를 바꿔도 회전 중심과 긴 변 크기가 어긋나지 않는다", () => {
  const previous = {
    x: 180,
    y: 260,
    width: 150,
    height: 90,
    scaleX: 0.8,
    scaleY: 0.8,
    rotation: 37,
  };
  const next = getReplacedStickerPlacement(previous, { width: 80, height: 240 });
  const beforeCenter = centerOf(getStickerBox(previous));
  const afterCenter = centerOf(getStickerBox({ ...next, rotation: previous.rotation }));

  assert.ok(Math.abs(afterCenter.x - beforeCenter.x) < 1e-6);
  assert.ok(Math.abs(afterCenter.y - beforeCenter.y) < 1e-6);
  assert.ok(Math.abs(Math.max(next.width * next.scaleX, next.height * next.scaleY) - 120) < 1e-6);
});

test("tryLoadStickerDimensions는 모든 후보가 실패하면 폴백 크기 대신 null을 돌려준다", async () => {
  const failed = await tryLoadStickerDimensions("/stickers/missing.svg", {
    imageLoader: async () => {
      throw new Error("network error");
    },
  });
  assert.equal(failed, null);

  const succeeded = await tryLoadStickerDimensions("/stickers/1s_7ss.svg", {
    imageLoader: async () => ({ width: 320, height: 480 }),
  });
  assert.deepEqual(succeeded, { width: 320, height: 480 });
});
