import test from "node:test";
import assert from "node:assert/strict";

import { isSameEditorDocument } from "../../src/state/editorDocument.ts";
import type { CanvasSticker, CanvasText, EditorDocument } from "../../src/state/editorDocument.ts";
import { HISTORY_LIMIT, createHistory, mapHistory, pushHistory, redoHistory, undoHistory } from "../../src/state/history.ts";
import type { History } from "../../src/state/history.ts";
import {
  HISTORY_GROUP_PAUSE_MS,
  closeHistoryGroup,
  getContinuousEditKey,
  pushGroupedHistory,
} from "../../src/state/historyGroup.ts";
import { createDefaultPhotoEdits } from "../../src/photo/photoEdits.ts";
import type { UserImage } from "../../src/types/frame.ts";

const makeText = (overrides: Partial<CanvasText> = {}): CanvasText => ({
  id: "text-1", text: "", x: 10, y: 20, boxWidth: 100, fontSize: 24, fontFamily: "A", fontColor: "#000000",
  isBold: false, isItalic: false, isVertical: false, textAlign: "center", rotation: 0, ...overrides,
});
const makeSticker = (overrides: Partial<CanvasSticker> = {}): CanvasSticker => ({
  id: "sticker-1", src: "/a.png", x: 0, y: 0, width: 50, height: 50, scaleX: 1, scaleY: 1, rotation: 0,
  flipX: false, flipY: false, tintColor: null, ...overrides,
});
const makePhoto = (overrides: Partial<UserImage> = {}): UserImage => ({
  id: "img-1", file: new File(["a"], "a.jpg"), url: "blob:a", slotId: "1", x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0,
  edits: createDefaultPhotoEdits(), ...overrides,
});
const makeDocument = (overrides: Partial<EditorDocument> = {}): EditorDocument => ({
  userImages: [], texts: [makeText()], stickers: [], frameColor: "#ffffff", ...overrides,
});

const record = (history: History<EditorDocument>, next: EditorDocument, now: number) => pushGroupedHistory(history, next, {
  isSame: isSameEditorDocument, getEditKey: getContinuousEditKey, now,
});
const withText = (overrides: Partial<CanvasText>) => makeDocument({ texts: [makeText(overrides)] });

// 한 글자마다 한 번씩 기록이 불리는 것처럼 줄을 칩니다.
const typeLine = (history: History<EditorDocument>, line: string, startAt: number, gapMs: number) => Array.from(line).reduce(
  (typed, _letter, index) => record(typed, withText({ text: line.slice(0, index + 1), boxWidth: 100 + index }), startAt + index * gapMs),
  history,
);

test("글자 사이가 0.5~1초여도 한 줄 타자는 한 단계라 되돌리기 한 번에 사라진다", () => {
  for (const gapMs of [500, 1000]) {
    const start = createHistory(makeDocument());
    const typed = typeLine(start, "우리 가족 첫 여행", 0, gapMs);
    assert.equal(typed.past.length, 1);
    assert.equal(undoHistory(typed).present, start.present);
  }
});

test("글씨 치기, 크기 바꾸기, 옮기기는 이어서 해도 각각 한 단계다", () => {
  let history = typeLine(createHistory(makeDocument()), "안녕", 0, 500);
  history = record(history, withText({ text: "안녕", boxWidth: 101, fontSize: 28 }), 1500);
  history = record(history, withText({ text: "안녕", boxWidth: 120, fontSize: 32 }), 2000);
  history = record(history, withText({ text: "안녕", boxWidth: 120, fontSize: 32, x: 15 }), 2500);
  history = record(history, withText({ text: "안녕", boxWidth: 120, fontSize: 32, x: 15, y: 25 }), 3000);

  assert.equal(history.past.length, 3);
  const afterMoveUndo = undoHistory(history);
  assert.deepEqual([afterMoveUndo.present.texts[0].x, afterMoveUndo.present.texts[0].fontSize], [10, 32]);
  const afterSizeUndo = undoHistory(afterMoveUndo);
  assert.deepEqual([afterSizeUndo.present.texts[0].text, afterSizeUndo.present.texts[0].fontSize], ["안녕", 24]);
  assert.equal(undoHistory(afterSizeUndo).present.texts[0].text, "");
});

test("긴 글을 쳐도 앞서 한 편집이 50단계 한도에서 밀려나지 않는다", () => {
  const start = createHistory(makeDocument());
  const withStickerDocument = makeDocument({ stickers: [makeSticker()] });
  let history = record(start, withStickerDocument, 0);
  for (let index = 1; index <= HISTORY_LIMIT * 3; index += 1) {
    history = record(history, { ...withStickerDocument, texts: [makeText({ text: "가".repeat(index) })] }, index * 700);
  }
  assert.equal(history.past.length, 2);
  assert.equal(history.past[0], start.present);
});

test("다시 하기는 묶은 단위 그대로 돌아온다", () => {
  const typed = typeLine(createHistory(makeDocument()), "안녕하세요", 0, 800);
  const redone = redoHistory(undoHistory(typed));
  assert.equal(redone.present.texts[0].text, "안녕하세요");
  assert.equal(redone.past.length, 1);
});

test("정한 시간보다 오래 멈추면 새 단계가 된다", () => {
  const first = record(createHistory(makeDocument()), withText({ text: "가" }), 0);
  assert.equal(record(first, withText({ text: "가나" }), HISTORY_GROUP_PAUSE_MS).past.length, 1);
  assert.equal(record(first, withText({ text: "가나" }), HISTORY_GROUP_PAUSE_MS + 1).past.length, 2);
});

test("줄을 바꾸면 새 단계가 되어 쉬지 않고 쓴 여러 줄이 한 번에 사라지지 않는다", () => {
  let history = typeLine(createHistory(makeDocument()), "첫 줄", 0, 300);
  history = record(history, withText({ text: "첫 줄\n" }), 1200);
  history = record(history, withText({ text: "첫 줄\n둘째" }), 1500);
  assert.equal(history.past.length, 2);
  assert.equal(undoHistory(history).present.texts[0].text, "첫 줄");
});

test("되돌리기·다른 단계·묶음 닫기 뒤의 같은 조작은 앞 단계에 합쳐지지 않는다", () => {
  const typed = typeLine(createHistory(makeDocument()), "가나", 0, 300);
  assert.equal(record(closeHistoryGroup(typed), withText({ text: "가나다" }), 700).past.length, 2);
  assert.equal(record(redoHistory(undoHistory(typed)), withText({ text: "가나다" }), 700).past.length, 2);
  const dragged = pushHistory(typed, withText({ text: "가나", x: 99 }), isSameEditorDocument);
  assert.equal(record(dragged, withText({ text: "가나", x: 104 }), 700).past.length, 3);
});

test("치고 다 지우면 아무 일도 하지 않는 단계가 남지 않고 처음 문서 객체로 돌아온다", () => {
  const start = createHistory(makeDocument());
  const typed = record(start, withText({ text: "가" }), 0);
  const erased = record(typed, makeDocument(), 500);
  assert.equal(erased.past.length, 0);
  assert.equal(erased.present, start.present);
});

test("글꼴이 도착해 기록을 다시 재도 묶음은 이어진다", () => {
  const typed = record(createHistory(makeDocument()), withText({ text: "가" }), 0);
  const remeasured = mapHistory(typed, (document) => ({ ...document, texts: document.texts.map((text) => ({ ...text, boxWidth: 200 })) }));
  assert.equal(record(remeasured, withText({ text: "가나", boxWidth: 210 }), 500).past.length, 1);
});

test("이어질 수 있는 조작만 이름이 있다", () => {
  const base = makeDocument({ stickers: [makeSticker(), makeSticker({ id: "sticker-2" })], userImages: [makePhoto()] });
  const withSticker = (overrides: Partial<CanvasSticker>) => ({ ...base, stickers: [makeSticker(overrides), base.stickers[1]] });
  const withPhoto = (overrides: Partial<UserImage>) => ({ ...base, userImages: [makePhoto(overrides)] });
  const defaultEdits = createDefaultPhotoEdits();
  const brighterEdits = { ...defaultEdits, presetId: null, adjust: { ...defaultEdits.adjust, brightness: 10 } };

  assert.equal(getContinuousEditKey(base, withSticker({ scaleX: 1.1, scaleY: 1.1, x: -2, y: -2 })), "sticker-1:scale");
  assert.equal(getContinuousEditKey(base, withSticker({ rotation: 5, x: 1 })), "sticker-1:rotate");
  assert.equal(getContinuousEditKey(base, withSticker({ x: 5 })), "sticker-1:move");
  assert.equal(getContinuousEditKey(base, withSticker({ y: 5 })), "sticker-1:move");
  assert.equal(getContinuousEditKey(base, withPhoto({ x: 5 })), "img-1:move");
  assert.equal(getContinuousEditKey(base, withPhoto({ edits: brighterEdits })), "img-1:adjust-brightness");

  assert.equal(getContinuousEditKey(base, withSticker({ tintColor: "#ff0000" })), null, "색 고르기");
  assert.equal(getContinuousEditKey(base, withSticker({ flipX: true })), null, "뒤집기");
  assert.equal(getContinuousEditKey(base, withPhoto({ slotId: "2" })), null, "사진 자리 바꾸기");
  assert.equal(getContinuousEditKey(base, withPhoto({ edits: { ...brighterEdits, presetId: "bright" as never } })), null, "분위기 고르기");
  assert.equal(getContinuousEditKey(base, { ...base, stickers: [...base.stickers, makeSticker({ id: "sticker-3" })] }), null, "스티커 붙이기");
  assert.equal(getContinuousEditKey(base, { ...base, stickers: [] }), null, "스티커 떼기");
  assert.equal(getContinuousEditKey(base, { ...base, userImages: [makePhoto({ id: "img-2" })] }), null, "사진 바꾸기");
  assert.equal(getContinuousEditKey(base, { ...base, frameColor: "#000000" }), null, "프레임 색");
  assert.equal(getContinuousEditKey(base, { ...withSticker({ x: 5 }), texts: [makeText({ x: 11 })] }), null, "두 대상이 함께 바뀜");
  assert.equal(getContinuousEditKey(base, { ...base, texts: [makeText({ boxWidth: 140 })] }), null, "글씨 상자 폭");
  assert.equal(getContinuousEditKey(base, { ...base, texts: [makeText({ fontFamily: "B", boxWidth: 90 })] }), null, "글씨체");
});
