import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { CUTOUT_COPY } from "../../src/photo/cutoutCopy.ts";

test("옛 '가장자리 지우기' 문구가 소스에 남아 있지 않다", () => {
  const sourcePaths = ["src/photo/cutoutCopy.ts", "src/canvas/CanvasStage.tsx", "src/ui/EditorPanel.tsx", "src/App.tsx"];
  const removedTexts = ["가장자리 지우기", "지울 가장자리를 칠하세요"];

  for (const sourcePath of sourcePaths) {
    const source = readFileSync(sourcePath, "utf8");
    for (const removedText of removedTexts) {
      assert.ok(!source.includes(removedText), `${sourcePath}에 옛 문구가 남아 있습니다: ${removedText}`);
    }
  }
});

const readCutoutTab = () => {
  const source = readFileSync("src/ui/EditorPanel.tsx", "utf8");
  const start = source.indexOf("{activeTab === 'cutout' && ");
  return source.slice(start, source.indexOf("{/* 폰트 선택 모달 */}", start));
};

test("고를 것이 있을 때만 번호를 붙이고, 팁은 고르는 단추 바로 아래에 둔다", () => {
  const tab = readCutoutTab();

  assert.match(tab, /showSubjectChoice && \([\s\S]*① \{CUTOUT_COPY\.stepSubject\}[\s\S]*CUTOUT_COPY\.subjectThing[\s\S]*CUTOUT_COPY\.tipThing : CUTOUT_COPY\.tipPerson/);
  assert.match(tab, /\{cutoutSection\.showSubjectChoice \? '② ' : ''\}\{CUTOUT_COPY\.stepPhoto\}/);
});

test("사진 카드는 이름과 측정용 속성을 지키고, 끌어도 칸 사진이 바뀌지 않는다", () => {
  const tab = readCutoutTab();

  assert.match(tab, /aria-label=\{`\$\{index \+ 1\}번째 사진으로 내 사진 스티커 만들기`\}/);
  assert.match(tab, /data-cutout-image-id=\{image\.id\}/);
  assert.match(tab, /<img[\s\S]{0,120}draggable=\{false\}/);
  assert.match(tab, /className="linear-button linear-button--primary"[\s\S]{0,260}\{CUTOUT_COPY\.cut\}/);
});

test("지울 내 사진 스티커가 있을 때만 [이 스티커 지우기]를 보인다", () => {
  const tab = readCutoutTab();

  assert.match(tab, /deletableCutoutSticker && renderStickerDeleteButton\(deletableCutoutSticker\)/);
  const source = readFileSync("src/ui/EditorPanel.tsx", "utf8");
  assert.match(source, /\{renderStickerDeleteButton\(getDeletableSticker\(\{ panelTab: 'sticker', selectedSticker \}\)\)\}/); // 스티커 탭은 그대로
});

test("[사진 넣기]는 첫 빈 칸에 넣을 사진을 고르게 한다", () => {
  const tab = readCutoutTab();
  const appSource = readFileSync("src/App.tsx", "utf8");

  assert.match(tab, /\{CUTOUT_COPY\.addPhoto\}/);
  assert.match(tab, /type="file"[\s\S]{0,60}accept="image\/\*"/);
  assert.match(appSource, /const firstEmptySlotId = selectedLayout\?\.slots\.find\(\(slot\) => !editorState\.userImages\.some\(\(image\) => image\.slotId === slot\.id\)\)\?\.id \?\? null;/);
  assert.match(appSource, /onPhotoRequest: \(\) => handleBoothyImportRequest\(firstEmptySlotId, 'photo-add'\)/);
  assert.match(appSource, /onPhotoAdd: \(file: File\) => handleImageUpload\(file, firstEmptySlotId\)/);
});

test("[사진 넣기]로 시작한 가져오기 실패는 그 버튼 바로 위에 보이고, 칸에서 시작한 실패는 위쪽 줄이 시트에 가려지는 휴대폰에서만 패널 안에 보인다", () => {
  const tab = readCutoutTab();
  const appSource = readFileSync("src/App.tsx", "utf8");
  const alertIndex = tab.indexOf("cutoutSection.photoAdd.failedLines && (");

  assert.ok(alertIndex > 0 && alertIndex < tab.indexOf("{CUTOUT_COPY.addPhoto}")); // 다시 누를 버튼 바로 위
  assert.match(tab.slice(alertIndex, alertIndex + 160), /role="alert"/);
  assert.match(appSource, /const isImportFailureInPanel = inlineStatus\?\.kind === 'import-failed'\s*&& \(isMobileEditor \|\| inlineStatus\.requestedFrom === 'photo-add'\)\s*&& \(isMobileEditor \? mobilePanel : desktopPanel\) === 'cutout'\s*&& firstEmptySlotId !== null && cutoutCandidateImages\.length === 0;/);
  assert.match(appSource, /\{inlineStatusView && !isImportFailureInPanel && \(/); // 같은 안내를 두 곳에 두지 않음
});

test("가져오기 실패는 마지막으로 요청한 곳을 기억해 알리고, 캔버스의 칸은 칸에서 시작한 요청으로 남긴다", () => {
  const appSource = readFileSync("src/App.tsx", "utf8");

  assert.match(appSource, /handleBoothyImportRequest = useCallback\(\(slotId: string, requestedFrom: ImportRequestSource = 'slot'\)/);
  assert.match(appSource, /onRequestImageImport=\{isBoothyImportBridgeAvailable \? handleBoothyImportRequest : undefined\}/);
  assert.equal(appSource.match(/setPendingBoothyImport\(\{\s*correlationId: [\w.]+,\s*slotId,\s*requestedFrom,\s*\}\)/g)?.length, 2); // 처음 요청과 기다리는 중 다시 요청
  assert.equal(appSource.match(/setInlineStatus\(\{ kind: 'import-failed', requestedFrom: pendingBoothyImport\.requestedFrom \}\)/g)?.length, 2); // 호스트 실패와 파일 변환 실패
});

test("가져오기가 실패하거나 취소되거나 캔버스의 칸에서 다시 요청하면 새 사진 카드로 옮기려던 포커스 예약을 지운다", () => {
  const source = readFileSync("src/ui/EditorPanel.tsx", "utf8");
  const focusIndex = source.indexOf("cutoutPhotoGridRef.current.querySelector('button')?.focus();");
  const clearIndex = source.indexOf("if (!isPhotoRequestPending) isCutoutPhotoFocusPendingRef.current = false;");

  assert.ok(focusIndex > 0 && clearIndex > focusIndex); // 사진이 들어온 렌더에서는 포커스를 먼저 옮깁니다
  assert.match(readFileSync("src/App.tsx", "utf8"), /isRequestPending: pendingBoothyImport\?\.requestedFrom === 'photo-add',/);
});

test("눌러서 고르는 동안에는 할 일을 사진 위에 크게 띄우고, 그 안내가 누르기를 막지 않는다", () => {
  const source = readFileSync("src/canvas/CanvasStage.tsx", "utf8");
  const overlay = source.slice(source.indexOf("</Stage>"), source.indexOf("</Stage>") + 1100);

  assert.match(overlay, /\{isCutoutPickMode && !exportMode && \(/);
  assert.match(overlay, /aria-hidden="true"/); // 화면 읽기 안내는 카드의 role="status"가 맡는다
  assert.match(overlay, /pointerEvents: 'none'/);
  assert.match(source, /const stageView = pickView\?\.view \?\? getEraseZoomView\(/); // 사진은 안내가 차지하는 자리를 비우고 놓인다
  assert.match(overlay, /className="tutorial-highlight"[\s\S]*\{cutoutEdit\.pick\?\.message\}/);
});

test("오리는 동안 차오르는 막대와 그대로 기다리면 된다는 말을 보이고, 움직임을 줄인 손님에게는 글만 보인다", () => {
  const source = readFileSync("src/App.tsx", "utf8");
  const overlay = source.slice(source.indexOf("{cutoutBusyId && ("), source.indexOf("{/* 튜토리얼 오버레이 */}"));
  assert.match(overlay, /<div className="linear-progress" aria-hidden="true" \/>/);
  assert.match(overlay, /<p id="cutout-wait-guide"[^>]*>\{CUTOUT_COPY\.waitForResult\}<\/p>/);
  assert.match(overlay, /<p id="cutout-wait-state"/);
  assert.match(overlay, /aria-describedby="cutout-wait-state cutout-wait-guide"\s*onClick=\{handleCutoutCancel\}/); // 초점이 가는 [취소]가 안내를 함께 읽는다
  assert.equal(CUTOUT_COPY.waitForResult, "다 되면 사진 위에 나와요. 그대로 기다려 주세요");

  const css = readFileSync("src/components/components.css", "utf8");
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{\s*\.linear-progress::after \{\s*animation: linear-progress-fill [^;]*forwards;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\.linear-progress \{\s*display: none;/);
});

test("자동으로 가운데 것을 오렸으면 안내 아래 [눌러서 고르기]까지 붙은 직후 보이는 자리로 굴린다", () => {
  const source = readFileSync("src/App.tsx", "utf8");
  assert.match(source, /document\.querySelector\('\[data-center-cutout-pick\]'\)\?\.scrollIntoView\(\{ block: 'nearest' \}\);/);
  assert.match(readFileSync("src/canvas/CanvasStage.tsx", "utf8"), /data-center-cutout-pick=\{isCenterNoticeShown \? '' : undefined\}/);
});
