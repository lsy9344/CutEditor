import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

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
  assert.match(appSource, /onPhotoRequest: \(\) => handleBoothyImportRequest\(firstEmptySlotId\)/);
  assert.match(appSource, /onPhotoAdd: \(file: File\) => handleImageUpload\(file, firstEmptySlotId\)/);
});
