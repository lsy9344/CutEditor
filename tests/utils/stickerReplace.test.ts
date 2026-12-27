import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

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

test("App의 handleStickerReplace는 저장 중·확인창·튜토리얼·레이아웃 전환·사진 업로드 경합을 모두 방어한다", () => {
  const appSource = readFileSync("src/App.tsx", "utf8");
  const replaceStart = appSource.indexOf("const handleStickerReplace = async");
  const replaceEnd = appSource.indexOf("const handleStickerUpdate =", replaceStart);
  assert.ok(replaceStart >= 0 && replaceEnd > replaceStart);
  const replaceBody = appSource.slice(replaceStart, replaceEnd);
  const awaitIdx = replaceBody.indexOf("await tryLoadStickerDimensions(nextSrc)");
  assert.ok(awaitIdx > 0);
  const beforeAwait = replaceBody.slice(0, awaitIdx);
  const afterAwait = replaceBody.slice(awaitIdx);

  for (const guard of ["exportInFlightRef.current", "isNoticeOpenRef.current", "isTutorialOpenRef.current"]) {
    assert.ok(beforeAwait.includes(guard), `await 전 ${guard} 가드가 없습니다`);
    assert.ok(afterAwait.includes(guard), `await 후 ${guard} 가드가 없습니다`);
  }

  // 취소 경로 완결 확인: setNotice 동기 래퍼, openExportOverlay, handleExport, handleTutorialOpen, isNoticeOpen, isMobileEditor, handleImageUpload
  assert.match(
    appSource,
    /const setNotice = useCallback\(\(nextNotice: AppNotice \| null\) => \{\s*isNoticeOpenRef\.current = nextNotice !== null;\s*if \(nextNotice !== null\) \{\s*cancelPendingStickerReplace\(\);\s*\}/,
  );
  assert.match(appSource, /exportOverlayOpenRef\.current = true;\s*cancelPendingStickerReplace\(\);\s*setExportOverlayOpen\(true\);/);
  assert.match(appSource, /const handleTutorialOpen = \(\) => \{\s*cancelPendingStickerReplace\(\);\s*isTutorialOpenRef\.current = true;/);
  assert.match(appSource, /if \(isNoticeOpen\) \{\s*cancelPendingStickerReplace\(\);/);
  assert.match(appSource, /if \(wasMobileEditor !== isMobileEditor\) \{\s*cancelPendingStickerReplace\(\);/);
  assert.match(
    appSource,
    /if \(keepsSelection\) return;\s*setSelectedTextId\(null\);\s*setSelectedStickerId\(null\);\s*selectedStickerIdRef\.current = null;\s*cancelPendingStickerReplace\(\);/,
  );
  const exportStart = appSource.indexOf("const handleExport = async");
  const exportTry = appSource.indexOf("try {", exportStart);
  assert.match(appSource.slice(exportTry, exportTry + 120), /cancelPendingStickerReplace\(\);/);
});
