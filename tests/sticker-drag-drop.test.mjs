import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { STICKER_CATEGORIES, findStickerSrc } from "../src/ui/stickerCatalog.ts";
import { STICKER_DRAG_TYPE, getCanvasDropPoint } from "../src/utils/stickerDrag.ts";

const read = (path) => readFileSync(path, "utf8");

test("놓은 화면 위치를 캔버스 좌표로 바꾼다", () => {
  const point = getCanvasDropPoint({
    clientX: 652 + 310,
    clientY: 75 + 465,
    stageRect: { left: 652, top: 75 },
    stageView: { scale: 1.25, x: 10, y: -35 },
  });
  assert.deepEqual(point, { x: 240, y: 400 });
});

test("스티커 전용 형식은 브라우저가 소문자로 바꿔도 같은 이름이다", () => {
  assert.equal(STICKER_DRAG_TYPE, STICKER_DRAG_TYPE.toLowerCase());
  assert.equal(STICKER_DRAG_TYPE, "application/x-cuteditor-sticker");
});

test("목록 버튼이 등록된 스티커 이름을 담아 끌고, 안의 그림은 따로 끌리지 않는다", () => {
  const source = read("src/ui/EditorPanel.tsx");
  const start = source.indexOf("onStickerInsert(previewSrc");
  const button = source.slice(start, source.indexOf("</button>", start));

  assert.match(button, /draggable=\{isInsertable\}/);
  assert.match(button, /onDragStart=\{\(event\) => event\.dataTransfer\.setData\(STICKER_DRAG_TYPE, slot\.key\)\}/);
  assert.match(button, /<img[\s\S]{0,400}draggable=\{false\}/);
});

test("목록에 있는 스티커 이름만 주소로 바꾼다", () => {
  assert.equal(findStickerSrc("1s_7ss"), "/stickers/1s_7ss.png");
  for (const slot of STICKER_CATEGORIES.flatMap((category) => category.stickers)) {
    assert.equal(findStickerSrc(slot.key), slot.candidates[0]);
  }
  for (const unknown of ["", "1s_999ss", "toString", "https://example.com/a.png", "/stickers/1s_7ss.png"]) {
    assert.equal(findStickerSrc(unknown), null);
  }
});

test("캔버스는 파일보다 스티커를 먼저 보고, 스티커면 칸 사진을 건드리지 않고 끝낸다", () => {
  const source = read("src/canvas/CanvasStage.tsx");
  const start = source.indexOf("const handleDrop = ");
  const dropBody = source.slice(start, source.indexOf("// 슬롯 클릭 핸들러", start));
  const stickerIndex = dropBody.indexOf("getData(STICKER_DRAG_TYPE)");
  const returnIndex = dropBody.indexOf("return;", stickerIndex); // 목록에 없는 값이어도 여기서 끝납니다
  const filesIndex = dropBody.indexOf("dataTransfer.files");

  assert.ok(stickerIndex > 0 && stickerIndex < returnIndex && returnIndex < filesIndex);
  assert.match(dropBody.slice(stickerIndex, returnIndex), /if \(stickerSrc && stageRect\) \{\s*onStickerDrop\?\.\(stickerSrc, getCanvasDropPoint\(/);
  assert.doesNotMatch(dropBody.slice(stickerIndex, returnIndex), /onImageUpload/);
});

test("끌어 놓기는 누르기와 같은 길로 붙인다", () => {
  const source = read("src/App.tsx");
  assert.match(source, /onStickerInsert: \(src: string, isKeyboardFocused: boolean\) => handleStickerInsert\(src, \{ isKeyboardFocused \}\),/);
  assert.match(source, /onStickerDrop=\{\(src, dropCenter\) => handleStickerInsert\(src, \{ dropCenter \}\)\}/);
  assert.equal(source.match(/trackUsage\('sticker_add'/g)?.length, 1);
});
