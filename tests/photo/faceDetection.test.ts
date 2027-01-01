import assert from "node:assert/strict";
import test from "node:test";

import { scanFaces } from "../../src/photo/faceDetection.ts";
import type { FaceRegion } from "../../src/photo/faceDetection.ts";

test("큰 얼굴이 먼저 잡혀도 작은 얼굴을 찾고 겹친 영역의 동일 인물과 잘못 잡힌 후보를 제외한다", async () => {
  // 전신 검출은 원본 픽셀, 정밀 검출은 잘라낸 영역 안에서의 상대 좌표를 돌려준다.
  const targets = [
    { x: 730, y: 470, size: 330 },
    { x: 810, y: 594, size: 95 }, // 큰 얼굴 아래에 바짝 붙은 작은 얼굴
    { x: 325, y: 320, size: 76 },
    { x: 230, y: 700, size: 90, falsePositive: true },
  ];
  const inside = (region: FaceRegion) => targets.filter(({ x, y, size }) =>
    x - size / 2 >= region.x && x + size / 2 <= region.x + region.width
    && y - size / 2 >= region.y && y + size / 2 <= region.y + region.height);
  const result = await scanFaces(1200, 1000, {
    locate: (region) => inside(region).filter(({ size }) => size > region.width * 0.08)
      .map(({ x, y, size }) => ({ x, y, size, score: 0.8 })),
    landmarks: (region) => inside(region).filter((t) => !t.falsePositive)
      .map(({ x, y, size }) => Array.from({ length: 478 }, (_, i) => ({
        x: (x + (i === 234 ? -size / 2 : i === 454 ? size / 2 : 0) - region.x) / region.width,
        y: (y + (i === 10 ? -size / 2 : i === 152 ? size / 2 : 0) - region.y) / region.height,
      }))),
  }, new AbortController().signal);
  assert.deepEqual(result.map((points) => [Math.round(points[1].x * 1200), Math.round(points[1].y * 1000)]),
    [[325, 320], [730, 470], [810, 594]]);
});
