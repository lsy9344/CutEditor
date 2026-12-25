import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const readCanvasStage = () => readFileSync("src/canvas/CanvasStage.tsx", "utf8");

test("P2-1 전후 비교 버튼은 캔버스 제어판의 되돌리기·다시 살리기 옆에 있고 사진 선택과 무관하게 보인다", () => {
  const source = readCanvasStage();
  const historyRowStart = source.indexOf("<div style={{ display: 'flex', gap: '6px', marginBottom: '8px', ");
  const frameColorStart = source.indexOf("{!selectedLayout.isFrameColorLocked && (", historyRowStart);
  const compareTextIndex = source.indexOf("누르는 동안 원래 사진", historyRowStart);

  assert.notEqual(historyRowStart, -1);
  assert.notEqual(frameColorStart, -1);
  assert.notEqual(compareTextIndex, -1);
  assert.ok(compareTextIndex < frameColorStart, "비교 버튼은 프레임 색상 줄보다 앞(되돌리기·다시 살리기 줄)에 있어야 합니다");

  const compareButtonStart = source.lastIndexOf("<button", compareTextIndex);
  const beforeCompareButton = source.slice(historyRowStart, compareButtonStart);
  assert.match(beforeCompareButton, /\{photoEditSections\.showBox && \(/);
  assert.doesNotMatch(beforeCompareButton, /selectedImage && photoEditSections\.showBox/);
  assert.match(source, /visibility: hasEditedPhotos \? undefined : 'hidden'/);
});

test("P2-1b 휴대폰 되돌리기 줄이 60px 안에 들도록 비교 버튼 글자는 짧고, 이름은 그 글자이며 사용 기록 이름은 그대로다 (UX6-4)", () => {
  const source = readCanvasStage();
  const historyRowStart = source.indexOf("<div style={{ display: 'flex', gap: '6px', marginBottom: '8px', ");
  const compareLabelIndex = source.indexOf('data-analytics-label="누르는 동안 원래 사진"', historyRowStart);
  assert.notEqual(compareLabelIndex, -1, "사용 기록에 남는 이름이 전과 같아야 합니다");

  const compareButtonStart = source.lastIndexOf("<button", compareLabelIndex);
  const compareButtonEnd = source.indexOf("</button>", compareLabelIndex);
  const compareButton = source.slice(compareButtonStart, compareButtonEnd);
  // 휴대폰 세로는 짧은 '전후 비교'(좁은 줄에서 4줄로 접히지 않게), 넓은 화면은 누르고 있어야 한다는 것을 알리는 '꾹 눌러 비교'
  assert.match(compareButton, /\{isMobilePortraitLayout \? '전후 비교' : '꾹 눌러 비교'\}\s*$/);
  assert.doesNotMatch(compareButton, /aria-label=/, "보이는 글자와 다른 이름을 주지 않습니다");
  assert.doesNotMatch(compareButton, />\s*누르는 동안 원래 사진\s*$/);
});

test("P2-2 기본값으로 돌아간 사진의 캐시도 정리 대상에 넣는다", () => {
  const source = readCanvasStage();

  assert.match(
    source,
    /const editedPhotoIds = new Set\(\s*userImages\s*\.filter\(\(userImage\) => !isDefaultPhotoEdits\(userImage\.edits\)\)\s*\.map\(\(userImage\) => userImage\.id\),\s*\);/,
  );
  assert.match(
    source,
    /pruneEditedPhotoCanvases\(new Set\(userImages\.map\(\(userImage\) => userImage\.id\)\), selectedImageId, editedPhotoIds\);/,
  );
});

test("P2-4 비교 버튼이 사라지거나 편집기를 나가면 compareHeld를 해제한다", () => {
  const source = readCanvasStage();

  assert.match(
    source,
    /if \(\(!photoEditSections\.showBox \|\| !hasEditedPhotos\) && photoEdit\.compareHeld\) \{\s*photoEdit\.onCompareHeldChange\(false\);\s*\}/,
  );
  assert.match(
    source,
    /useEffect\(\(\) => \(\) => \{\s*photoEdit\.onCompareHeldChange\(false\);\s*\}, \[photoEdit\.onCompareHeldChange\]\);/,
  );
});

test("P2-7 빈 칸 안내 레이블 그룹은 입력을 받지 않아 슬롯 배경의 파일 선택이 열린다", () => {
  const source = readCanvasStage();
  const labelStart = source.indexOf("{!hasImage && !exportMode && (() => {");

  assert.notEqual(labelStart, -1);
  assert.match(source.slice(labelStart), /return \(\s*<Group listening=\{false\}>/);
});
