import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import type { CanvasText, EditorDocument } from "../../src/state/editorDocument.ts";
import { hasUnsavedWork } from "../../src/state/unsavedWork.ts";

const makeText = (text: string): CanvasText => ({
  id: "text-1", text, x: 0, y: 0, boxWidth: 100, fontSize: 20, fontFamily: "Test", fontColor: "#000000",
  isBold: false, isItalic: false, isVertical: false, textAlign: "center", rotation: 0,
});
const EMPTY: EditorDocument = { userImages: [], texts: [], stickers: [], frameColor: "#ffffff" };
const WITH_TEXT: EditorDocument = { ...EMPTY, texts: [makeText("우리 가족")] };

test("아무것도 넣지 않았으면 저장 안 한 작업이 아니다(틀만 고르거나 색만 바꾼 때 포함)", () => {
  assert.equal(hasUnsavedWork({ work: { document: EMPTY, layoutId: null }, savedWork: null }), false);
  assert.equal(hasUnsavedWork({ work: { document: { ...EMPTY, frameColor: "#000000" }, layoutId: "4v_1" }, savedWork: null }), false);
});

test("사진·글씨·스티커를 넣고 저장하지 않았으면 저장 안 한 작업이다", () => {
  assert.equal(hasUnsavedWork({ work: { document: WITH_TEXT, layoutId: "4v_1" }, savedWork: null }), true);
});

test("저장한 그대로면 저장 안 한 작업이 아니고, 저장 뒤 고치면 다시 저장 안 한 작업이다", () => {
  const savedWork = { document: WITH_TEXT, layoutId: "4v_1" };
  assert.equal(hasUnsavedWork({ work: { document: structuredClone(WITH_TEXT), layoutId: "4v_1" }, savedWork }), false);
  assert.equal(hasUnsavedWork({ work: { document: { ...EMPTY, texts: [makeText("생일 축하해")] }, layoutId: "4v_1" }, savedWork }), true);
  assert.equal(hasUnsavedWork({ work: { document: { ...WITH_TEXT, frameColor: "#000000" }, layoutId: "4v_1" }, savedWork }), true);
});

test("저장 뒤 같은 사진으로 틀만 바꿔도 저장 안 한 작업이고, 모두 지우면 아니다", () => {
  const savedWork = { document: WITH_TEXT, layoutId: "4v_1" };
  assert.equal(hasUnsavedWork({ work: { document: WITH_TEXT, layoutId: "2h" }, savedWork }), true);
  assert.equal(hasUnsavedWork({ work: { document: EMPTY, layoutId: "4v_1" }, savedWork }), false);
});

test("App은 저장을 마친 자리 한 곳에서 저장한 상태를 적고, Boothy·iframe에서는 닫기 경고를 걸지 않는다", () => {
  const appSource = readFileSync("src/App.tsx", "utf8");
  assert.match(appSource, /const trackSaveDone = \(params: AnalyticsParams\) => \{\s*hasSavedRef\.current = true;\s*setSavedWork\(renderedWorkRef\.current\);/);
  assert.equal(appSource.match(/setSavedWork\(/g)?.length, 1);
  assert.match(appSource, /const canWarnBeforeLeave = boothyLaunchContext === null && window\.parent === window;/);
  assert.match(appSource, /if \(!canWarnBeforeLeave \|\| !isWorkUnsaved\) return;/);
});
