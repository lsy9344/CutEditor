import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  createHistory,
  pushHistory,
  undoHistory,
} from "../../src/state/history.ts";
import { isCancelledAfterPendingInput } from "../../src/photo/cutoutRender.ts";

const isSame = (a: string, b: string) => a === b;

test("만들기 직전 기록 경계가 앞선 변경과 누끼를 나눠 되돌리기 한 번에 누끼만 사라진다", () => {
  let history = createHistory("base");
  let current = "photo"; // 썸네일을 누르는 사이에 반영된 변경(아직 기록 전)

  // 붙이기 앞 flushHistory(): 앞선 변경을 한 단계로 닫는다.
  history = pushHistory(history, current, isSame);
  current = "photo+cutout";
  // 잠금 해제의 flushHistory()
  history = pushHistory(history, current, isSame);

  history = undoHistory(history);
  assert.equal(history.present, "photo"); // 누끼만 사라짐
  current = history.present;

  // 대조: 붙이기 앞 flushHistory()가 없으면 앞선 변경까지 함께 사라진다.
  let controlHistory = createHistory("base");
  controlHistory = pushHistory(controlHistory, "photo+cutout", isSame);
  controlHistory = undoHistory(controlHistory);
  assert.equal(controlHistory.present, "base");

  const source = readFileSync("src/App.tsx", "utf8");
  assert.match(
    source,
    /flushHistory\(\);\s*setStickers\(\(previous\) => \[\.\.\.previous, newSticker\]\);/,
  );
});

test("잠금 중 끝나 보류된 Boothy 사진은 누끼 다음 단계로 붙고 되돌리면 사진만 사라진다", () => {
  let history = createHistory("base");
  let current = "base";

  // 누끼 붙이기 앞 flushHistory()
  history = pushHistory(history, current, isSame);
  current = "cutout";
  // 잠금 해제 첫 effect의 flushHistory()
  history = pushHistory(history, current, isSame);
  // 보류한 Boothy 사진 적용
  current = "cutout+photo";

  // 첫 되돌리기: 사진만 사라짐
  history = undoHistory(pushHistory(history, current, isSame));
  assert.equal(history.present, "cutout");
  current = history.present;

  // 두 번째 되돌리기: 누끼만 사라짐
  history = undoHistory(pushHistory(history, current, isSame));
  assert.equal(history.present, "base");

  // 대조: 첫 effect의 flushHistory()가 없으면 누끼까지 함께 사라진다.
  let controlHistory = createHistory("base");
  controlHistory = pushHistory(controlHistory, "base", isSame);
  controlHistory = undoHistory(pushHistory(controlHistory, "cutout+photo", isSame));
  assert.equal(controlHistory.present, "base");

  const source = readFileSync("src/App.tsx", "utf8");
  assert.match(source, /if \(cutoutBusyId\) return;\s*flushHistory\(\);/);
  assert.match(
    source,
    /if \(isCutoutLocked\(\)\) \{\s*heldBoothyImportRef\.current = \{ file, slotId: pendingBoothyImport\.slotId \};/,
  );
});

function getCutoutCreateBody(): string {
  const source = readFileSync("src/App.tsx", "utf8");
  const start = source.indexOf("const handleCutoutCreate = async (imageId: string, subject: CutoutSubject) => {");
  assert.ok(start >= 0, "handleCutoutCreate를 찾지 못했습니다.");

  const end = source.indexOf("const handleCutoutRegenerate =", start);
  assert.ok(end > start, "handleCutoutCreate의 끝을 찾지 못했습니다.");

  return source.slice(start, end);
}

function getCutoutRegenerateBody(): string {
  const source = readFileSync("src/App.tsx", "utf8");
  const start = source.indexOf(
    "const handleCutoutRegenerate = async (stickerId: string, changes: CutoutChanges, attempt: CutoutAttempt = \"edit\") => {",
  );
  assert.ok(start >= 0, "handleCutoutRegenerate를 찾지 못했습니다.");

  const end = source.indexOf("const handleStickerUpdate =", start);
  assert.ok(end > start, "handleCutoutRegenerate의 끝을 찾지 못했습니다.");

  return source.slice(start, end);
}

function getCutoutFirstPickBody(): string {
  const source = readFileSync("src/App.tsx", "utf8");
  const start = source.indexOf("const handleCutoutFirstPick = async (point: { x: number; y: number }) => {");
  assert.ok(start >= 0, "handleCutoutFirstPick을 찾지 못했습니다.");

  const end = source.indexOf("const handleCutoutCreate = async", start);
  assert.ok(end > start, "handleCutoutFirstPick의 끝을 찾지 못했습니다.");

  return source.slice(start, end);
}

// not-found 분기부터 그 안의 첫 return;까지
function getNotFoundSection(body: string): string {
  const start = body.indexOf('if (result.kind === "not-found") {');
  assert.ok(start >= 0, "not-found 분기를 찾지 못했습니다.");
  const end = body.indexOf("return;", start);
  assert.ok(end > start, "not-found 분기의 return을 찾지 못했습니다.");
  return body.slice(start, end);
}

test("잠금 중 끝난 Boothy 사진과 일반 스티커 두 개는 사진 다음 렌더에서 완료 순서대로 한 단계씩 붙는다", () => {
  let history = createHistory("base");
  let current = "cutout"; // 누끼 결과가 반영된 문서

  // 잠금 해제 effect의 flushHistory(): 누끼까지를 한 단계로 닫음
  history = pushHistory(history, current, isSame);

  // 같은 잠금 해제 배치에서 Boothy 사진만 먼저 반영하고, 스티커는 다음 렌더로 미룸
  current = "cutout+boothy";
  history = pushHistory(history, current, isSame);
  current = "cutout+boothy+A";
  history = pushHistory(history, current, isSame);
  current = "cutout+boothy+A+B";

  // 되돌릴 때마다 늦게 붙은 스티커부터 하나씩, 사진, 누끼, 처음 사진 순서로 사라진다.
  const undoOrder: string[] = [];
  for (let step = 0; step < 4; step += 1) {
    history = undoHistory(pushHistory(history, current, isSame));
    current = history.present;
    undoOrder.push(current);
  }
  assert.deepEqual(undoOrder, ["cutout+boothy+A", "cutout+boothy", "cutout", "base"]);

  // 대조: 스티커를 Boothy 사진과 같은 배치에 붙이면 사진과 스티커가 함께 사라진다.
  let controlHistory = createHistory("base");
  controlHistory = pushHistory(controlHistory, "cutout", isSame);
  controlHistory = undoHistory(pushHistory(controlHistory, "cutout+boothy+A+B", isSame));
  assert.equal(controlHistory.present, "cutout");

  const source = readFileSync("src/App.tsx", "utf8");
  assert.match(
    source,
    /const shouldHoldStickerInsert = useCallback\(\s*\(\) => isCutoutLocked\(\) \|\| hasActivePointers\(pointerPresenceRef\.current\),\s*\[\],\s*\);/,
  );
  assert.doesNotMatch(
    source,
    /if \(isCutoutLocked\(\)\) \{\s*heldStickerRef\.current\.push\(newSticker\);/,
  );
  assert.equal((source.match(/heldStickerRef\.current\.shift\(\)/g) ?? []).length, 1);
  assert.match(
    source,
    /if \(heldImport\) \{\s*boothyReleasePendingRef\.current = true;[\s\S]*?handleImageUpload\(heldImport\.file, heldImport\.slotId, \{ keepsSelection: selectedStickerId !== null \}\);/,
  );
  // 잠금 중 도착한 사진을 넣어도 방금 만든 스티커의 선택(카드·안내)은 풀지 않습니다.
  assert.match(source, /\.\.\.\(keepsSelection \? \{\} : \{ selection: imageId, selectedSlot: slotId \}\),/);
  assert.match(source, /if \(keepsSelection\) return;\s*setSelectedTextId\(null\);\s*setSelectedStickerId\(null\);/);
  assert.match(
    source,
    /if \(boothyReleasePendingRef\.current\) \{[\s\S]*?boothyReleasePendingRef\.current = false;[\s\S]*?return;\s*\}\s*if \(cutoutBusyId \|\| shouldHoldStickerInsert\(\)\) return;/,
  );
  assert.match(
    source,
    /\}, \[cutoutBusyId, currentDocument, flushHistory, isPointerActive, shouldHoldStickerInsert, selectInsertedSticker, stickers\]\);/,
  );
});

test("입력 양보 경계는 동기 계산 중 예약된 취소를 처리한 뒤 취소됨을 돌려준다", async () => {
  const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
  let frameRequests = 0;
  globalThis.requestAnimationFrame = ((callback: FrameRequestCallback) => {
    frameRequests += 1;
    setTimeout(() => callback(0), 0);
    return frameRequests;
  }) as typeof requestAnimationFrame;

  try {
    let cancelled = false;
    // 동기 계산 중에 이미 예약된 취소 입력 태스크
    setTimeout(() => {
      cancelled = true;
    }, 0);

    assert.equal(await isCancelledAfterPendingInput(() => cancelled), true);
    assert.equal(frameRequests, 1);

    assert.equal(await isCancelledAfterPendingInput(() => cancelled), true);
    cancelled = false;
    assert.equal(await isCancelledAfterPendingInput(() => cancelled), false);
  } finally {
    globalThis.requestAnimationFrame = originalRequestAnimationFrame;
  }
});

test("만들기와 다시 만들기는 결과·사람 없음·예외를 반영하기 전에 같은 취소 경계를 지난다", () => {
  for (const body of [getCutoutCreateBody(), getCutoutRegenerateBody(), getCutoutFirstPickBody()]) {
    assert.doesNotMatch(body, /setTimeout/);
    assert.equal((body.match(/await isCancelledAfterPendingInput\(isCancelled\)/g) ?? []).length, 3);
    assert.match(
      body,
      /if \(await isCancelledAfterPendingInput\(isCancelled\)\) return;\s*if \(result\.kind === "not-found"\) \{/,
    );
    assert.match(
      body,
      /if \(await isCancelledAfterPendingInput\(isCancelled\)\) return;\s*\/\/ 여기부터 finally까지 await가 없습니다\.[\s\S]*?flushHistory\(\);/,
    );
    assert.match(
      body,
      /\} catch \{\s*(?:\/\/[^\n]*\n\s*)*if \(await isCancelledAfterPendingInput\(isCancelled\)\) return;\s*showCutoutMessage\(/,
    );
  }
  // 만들기는 남은 방법(사진 가운데)을 먼저 해 보고, 그래도 없을 때만 직접 고르게 한다.
  assert.match(getCutoutCreateBody(), /if \(result\.kind === "not-found"\) \{\s*if \(attemptIndex < createAttempts\.length - 1\) continue;[^\n]*\n\s*enterCutoutFirstPick\(/);
  for (const body of [getCutoutRegenerateBody(), getCutoutFirstPickBody()]) {
    assert.match(body, /if \(result\.kind === "not-found"\) \{\s*showCutoutMessage\(/);
  }

  const source = readFileSync("src/App.tsx", "utf8");
  assert.match(
    source,
    /const handleCutoutCancel = \(\) => \{\s*cutoutRunRef\.current \+= 1;[\s\S]*?setCutoutError\(null\);/,
  );
});

test("누르고 있는 동안 끝난 누끼도 성공 경로 한 곳에서 캐시를 등록하고 모바일 시트를 닫는다", () => {
  const body = getCutoutCreateBody();

  // 누끼 결과는 일반 스티커 보류 목록을 거치지 않는다.
  assert.doesNotMatch(body, /heldStickerRef/);
  assert.doesNotMatch(body, /shouldHoldStickerInsert/);

  const applyIndex = body.indexOf("setStickers((previous) => [...previous, newSticker]);");
  const workingCanvasIndex = body.indexOf("setCutoutWorkingCanvas(newSticker.id, workingCanvas);");
  const confidenceIndex = body.indexOf("rememberCutoutConfidence(newSticker.id, target, confidence);");
  const loadingIndex = body.indexOf('setCutoutImagesState({ kind: "loading" });');
  const mobilePanelIndex = body.indexOf("setMobilePanel(null);", applyIndex);

  assert.ok(applyIndex >= 0, "스티커 붙이기를 찾지 못했습니다.");
  assert.ok(workingCanvasIndex > applyIndex, "작업 캔버스 등록은 붙이기와 같은 성공 경로에 있어야 합니다.");
  assert.ok(confidenceIndex > workingCanvasIndex, "confidence 등록은 작업 캔버스 등록 뒤여야 합니다.");
  assert.ok(loadingIndex > confidenceIndex, "저장 막기는 캐시 등록 뒤 같은 배치여야 합니다.");
  assert.ok(mobilePanelIndex > loadingIndex, "모바일 시트 닫기는 같은 성공 경로의 마지막 배치에 있어야 합니다.");
});

test("자동으로 가운데 것을 오렸으면 그 스티커 카드에 알리고, 대상을 바꾸면 알림이 사라진다", () => {
  const body = getCutoutCreateBody();
  assert.match(body, /for \(const \[attemptIndex, \{ subject: stickerSubject, target \}\] of createAttempts\.entries\(\)\) \{/);
  assert.match(body, /cutout: \{ sourceImageId: imageId, subject: stickerSubject, target,/);
  assert.match(body, /setCenterCutoutId\(attemptIndex > 0 \? newSticker\.id : null\);/);
  assert.match(body, /trackUsage\('cutout_done', \{ attempt: 'create', subject_kind: subject, found_by: attemptIndex > 0 \? 'center' : 'start',/);

  const source = readFileSync("src/App.tsx", "utf8");
  assert.match(source, /isCenterCutout: selectedStickerId !== null && selectedStickerId === centerCutoutId/);
  const canvasSource = readFileSync("src/canvas/CanvasStage.tsx", "utf8");
  const sizeButtons = canvasSource.indexOf('aria-label="스티커 크기"');
  const notice = canvasSource.indexOf("{isCenterNoticeShown && (");
  const pickButton = canvasSource.indexOf("cutoutEdit.onPickStart(selectedSticker.id)");
  const moveGuide = canvasSource.indexOf("{isCenterNoticeShown && stickerMoveGuide}");
  // 못 찾아 바꾼 것은 눈에 띄게, 손님이 '반려동물·물건'을 고른 것은 조용히 바꾸는 길만 알립니다.
  assert.match(canvasSource, /cutoutEdit\.isCenterCutout \? CUTOUT_COPY\.centerUsed : CUTOUT_COPY\.centerCheck/);
  assert.ok(sizeButtons >= 0 && notice > sizeButtons && pickButton > notice, "알림은 크기 버튼과 [눌러서 고르기] 사이에 있어야 합니다.");
  // 원본 사진이 없거나 다시 만들어야 하면 버튼이 꺼지므로, 그 버튼을 가리키는 안내도 숨깁니다.
  assert.match(canvasSource, /const isCutoutPickDisabled = isCutoutCacheMissing \|\| cutoutSourcePhotoMissing;/);
  assert.match(canvasSource, /const isCenterNoticeShown = isCenterTarget\(selectedSticker\?\.cutout\?\.target\) && !isCutoutPickDisabled;/);
  assert.match(canvasSource, /onPickStart\(selectedSticker\.id\)\}\s*disabled=\{isCutoutPickDisabled\}/);
  assert.ok(moveGuide > pickButton, "옮기기 안내는 바꾸는 버튼을 밀어내지 않게 그 아래에 있어야 합니다.");
});

test("모델 준비 표시는 추론이 필요한 작업에서만 켜고 취소가 끈다", () => {
  const createBody = getCutoutCreateBody();
  const createWait = createBody.indexOf("waitForSegmenter(");
  assert.ok(createWait >= 0, "만들기에 waitForSegmenter가 없습니다.");
  assert.ok(createWait < createBody.indexOf("loadImageElement("), "만들기는 원본 디코드 전에 모델을 기다려야 합니다.");

  const regenerateBody = getCutoutRegenerateBody();
  const peek = regenerateBody.indexOf("peekCutoutConfidence(");
  const regenerateWait = regenerateBody.indexOf("waitForSegmenter(");
  const paint = regenerateBody.indexOf("await waitForPaint();");
  assert.ok(peek >= 0 && regenerateWait > peek, "다시 만들기는 캐시를 먼저 본 뒤 모델을 기다려야 합니다.");
  assert.ok(paint > regenerateWait, "다시 만들기의 모델 대기는 waitForPaint 앞이어야 합니다.");

  const source = readFileSync("src/App.tsx", "utf8");
  const cancelStart = source.indexOf("const handleCutoutCancel = () => {");
  assert.ok(cancelStart >= 0, "handleCutoutCancel을 찾지 못했습니다.");
  const cancelBody = source.slice(cancelStart, source.indexOf("};", cancelStart));
  assert.ok(cancelBody.includes("setCutoutPreparing(false);"), "취소가 준비 표시를 끄지 않습니다.");
  assert.ok(source.includes("cutoutPreparing ? CUTOUT_COPY.preparing : CUTOUT_COPY.creating"));
});

test("첫 고르기 성공은 붙이기·작업 캔버스·누른 점 캐시·저장 막기·모드 끄기 순서로 한 배치에서 한다", () => {
  const body = getCutoutFirstPickBody();
  assert.ok(body.includes("segmentAtPoint(workingCanvas, point, isCancelled)"), "누른 점으로 추론하지 않습니다.");

  const applyIndex = body.indexOf("setStickers((previous) => [...previous, newSticker]);");
  const workingCanvasIndex = body.indexOf("setCutoutWorkingCanvas(newSticker.id, workingCanvas);");
  const confidenceIndex = body.indexOf("rememberCutoutConfidence(newSticker.id, target, confidence);");
  const loadingIndex = body.indexOf('setCutoutImagesState({ kind: "loading" });');
  const modeIndex = body.indexOf('setPhotoToolMode("none");');

  assert.ok(applyIndex >= 0, "스티커 붙이기를 찾지 못했습니다.");
  assert.ok(workingCanvasIndex > applyIndex, "작업 캔버스 등록은 붙이기 뒤여야 합니다.");
  assert.ok(confidenceIndex > workingCanvasIndex, "누른 점 캐시 등록은 작업 캔버스 등록 뒤여야 합니다.");
  assert.ok(loadingIndex > confidenceIndex, "저장 막기는 캐시 등록 뒤여야 합니다.");
  assert.ok(modeIndex > loadingIndex, "고르기 모드 끄기는 같은 배치의 끝이어야 합니다.");
});

test("대상을 바꿔도 종류·획·테두리는 그대로이고 못 찾으면 스티커와 기록을 건드리지 않는다", () => {
  assert.ok(getCutoutRegenerateBody().includes("const nextSource = { ...sticker.cutout, ...changes };"));
  assert.ok(readFileSync("src/App.tsx", "utf8").includes("getPickChanges("));
  assert.ok(readFileSync("src/canvas/CanvasStage.tsx", "utf8").includes("getRestartChanges("));

  for (const body of [getCutoutCreateBody(), getCutoutRegenerateBody(), getCutoutFirstPickBody()]) {
    const notFoundSection = getNotFoundSection(body);
    assert.ok(!notFoundSection.includes("setStickers("), "못 찾음에서 스티커를 바꿉니다.");
    assert.ok(!notFoundSection.includes("flushHistory("), "못 찾음에서 기록 경계를 닫습니다.");
    assert.ok(!notFoundSection.includes("rememberCutoutConfidence("), "못 찾음에서 캐시를 등록합니다.");
  }
});

test("고르기를 끝내는 길은 진행 중 작업을 버리고 새 만들기는 세션을 끝낸다", () => {
  const source = readFileSync("src/App.tsx", "utf8");
  const endStart = source.indexOf("const endCutoutPickMode = useCallback(");
  assert.ok(endStart >= 0, "endCutoutPickMode를 찾지 못했습니다.");
  const endBody = source.slice(endStart, source.indexOf("}, [", endStart));
  assert.ok(endBody.includes("cutoutRunRef.current += 1;"), "고르기를 끝낼 때 진행 중 작업을 버리지 않습니다.");

  assert.ok(source.includes("shouldKeepCutoutPickMode("));
  assert.ok(getCutoutCreateBody().includes("endCutoutPickMode("), "새 만들기가 고르기 세션을 끝내지 않습니다.");
  assert.ok(
    getCutoutRegenerateBody().includes('if (attempt === "edit") endCutoutPickMode();'),
    "다시 고르기 중 다듬기 버튼이 고르기 세션을 끝내지 않습니다.",
  );
  assert.ok(source.includes('if (photoToolMode !== "pick-point") setCutoutPick(null);'));
  assert.ok(source.includes("layoutId: selectedLayout?.id ?? null"), "고르기 세션이 고른 틀 id(프레임·달력 장)를 비교하지 않습니다.");
  assert.ok(source.includes('isCanvasVisible: canvasMode === "editor"'));
});
