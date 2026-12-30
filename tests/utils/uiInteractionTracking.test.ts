import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { createRageClickDetector, getLabelTextExcludingSelects, getSafeErrorDescription, getUiKind, getUiLabel, isRepeatClickExpected } from "../../src/utils/uiInteractionTracking.ts";

test("버튼 이름은 data-analytics-label > aria-label > 글자 > title > 그림 설명 순으로 고른다", () => {
  assert.equal(getUiLabel({ analyticsLabel: "저장", ariaLabel: "사진 저장", text: "저장하기" }), "저장");
  assert.equal(getUiLabel({ ariaLabel: "닫기", text: "×" }), "닫기");
  assert.equal(getUiLabel({ text: "  글씨\n 넣기  " }), "글씨 넣기");
  assert.equal(getUiLabel({ text: "", title: "확대" }), "확대");
  assert.equal(getUiLabel({ imageAlt: "하트 스티커" }), "하트 스티커");
  assert.equal(getUiLabel({}), "(이름 없음)");
  assert.equal(getUiLabel({ text: "가".repeat(80) }).length, 60);
});

test("누른 것의 종류를 이름 붙인다", () => {
  assert.equal(getUiKind({ tagName: "BUTTON", role: null, inputType: null }), "button");
  assert.equal(getUiKind({ tagName: "DIV", role: "button", inputType: null }), "card");
  assert.equal(getUiKind({ tagName: "BUTTON", role: "tab", inputType: null }), "tab");
  assert.equal(getUiKind({ tagName: "A", role: null, inputType: null }), "link");
  assert.equal(getUiKind({ tagName: "INPUT", role: null, inputType: "range" }), "range");
});

test("같은 곳을 1초 안에 3번 누르면 한 번만 알린다", () => {
  let currentTime = 0;
  const detect = createRageClickDetector(() => currentTime);
  assert.equal(detect("panel|저장"), null);
  currentTime = 200;
  assert.equal(detect("panel|저장"), null);
  currentTime = 400;
  assert.equal(detect("panel|저장"), 3);
  currentTime = 600;
  assert.equal(detect("panel|저장"), null); // 같은 연타에서는 한 번만
  currentTime = 3000;
  assert.equal(detect("panel|저장"), null); // 시간이 지나면 다시 센다
  currentTime = 3100;
  assert.equal(detect("panel|닫기"), null); // 다른 곳으로 바뀌면 처음부터
});

test("글 칸·숫자 칸·목록과 여러 번 눌러 쓰는 버튼은 잇달아 눌러도 연타로 세지 않는다", () => {
  for (const targetTagName of ["TEXTAREA", "INPUT", "SELECT", "OPTION"]) {
    assert.equal(isRepeatClickExpected({ targetTagName, isRepeatControl: false }), true, targetTagName);
  }
  assert.equal(isRepeatClickExpected({ targetTagName: "BUTTON", isRepeatControl: true }), true);
  assert.equal(isRepeatClickExpected({ targetTagName: "BUTTON", isRepeatControl: false }), false);
  assert.equal(isRepeatClickExpected({ targetTagName: "P", isRepeatControl: false }), false); // 입력 칸 밖의 label 글자

  const trackingSource = readFileSync("src/utils/uiInteractionTracking.ts", "utf8");
  assert.ok(
    trackingSource.indexOf('sendAnalyticsEvent("ui_click", description);') < trackingSource.indexOf("if (isRepeatClickExpected("),
    "클릭 자체는 그대로 세고 연타만 뺍니다",
  );
  const canvasSource = readFileSync("src/canvas/CanvasStage.tsx", "utf8");
  assert.equal(
    canvasSource.split("data-analytics-repeat").length - 1,
    2,
    "CanvasStage에는 되돌리기·다시 살리기 두 버튼에 직접 붙고, 미세조절 버튼은 useHoldRepeat로 붙습니다",
  );
  const holdRepeatHookSource = readFileSync("src/hooks/useHoldRepeat.ts", "utf8");
  assert.ok(holdRepeatHookSource.includes('"data-analytics-repeat": true'));
});

test("클릭이 어느 영역에서 났는지 알 수 있게 큰 영역마다 이름이 있다", () => {
  const read = (path: string) => readFileSync(path, "utf8");
  const appSource = read("src/App.tsx");
  assert.equal(appSource.match(/data-analytics-area="가운데 화면"/g)?.length, 2); // 휴대폰·데스크톱 캔버스
  assert.ok(appSource.includes('data-analytics-area="아래 메뉴"'));
  assert.ok(read("src/ui/DesktopNavigationRail.tsx").includes('data-analytics-area="왼쪽 메뉴"'));
  assert.equal(read("src/ui/SidebarLeft.tsx").match(/data-analytics-area="틀 고르기 패널"/g)?.length, 2);
  const editorPanelSource = read("src/ui/EditorPanel.tsx");
  assert.ok(editorPanelSource.includes('data-analytics-area="편집 아이콘"'));
  assert.ok(editorPanelSource.includes('data-analytics-area="편집 패널"'));
  // 글씨체 버튼과 추천 문구 select는 화면 글자(미리보기 문장·option 전체 나열)가 아니라 고정 이름으로 센다
  assert.ok(editorPanelSource.includes('data-analytics-label="글씨체 고르기"'));
  assert.ok(editorPanelSource.includes("data-analytics-label={`글씨체: ${font.displayName}`}"));
  assert.ok(editorPanelSource.includes('data-analytics-label="추천 문구 목록"'));
});

test("select를 감싼 label에서 이름 텍스트를 뽑을 때 select·option 문자열이 섞이지 않는다", () => {
  const fakeSelect = { nodeType: 1, tagName: "SELECT", childNodes: [{ nodeType: 1, tagName: "OPTION", textContent: "다비야, 너의 1000일을 축하해 :)" }] };
  const fakeParagraph = { nodeType: 1, tagName: "P", childNodes: [{ nodeType: 3, textContent: "추천 문구" }] };
  const fakeLabel = { tagName: "LABEL", childNodes: [fakeParagraph, fakeSelect] } as unknown as Element;

  assert.equal(getLabelTextExcludingSelects(fakeLabel).trim(), "추천 문구");
  assert.equal(getLabelTextExcludingSelects(fakeSelect as unknown as Element), "");
});

test("오류 기록에는 오류 문구 원문을 싣지 않고 종류·흔한 문구·우리 파일 위치만 싣는다", () => {
  const typedTextError = new TypeError("손님글씨SECRET is not a function at /save?sessionId=demo");
  assert.equal(
    getSafeErrorDescription({ error: typedTextError, fileName: "https://editor.dabistudio.app/assets/index-abc.js?v=1", lineNumber: 12, columnNumber: 345 }),
    "TypeError | is not a function | index-abc.js:12:345",
  );
  assert.equal(getSafeErrorDescription({ error: new DOMException("cancel", "AbortError") }), "AbortError");
  assert.equal(getSafeErrorDescription({ error: "/save?sessionId=demo 손님글씨" }), "string");
  assert.equal(getSafeErrorDescription({ error: null, message: "Script error." }), "unknown | Script error");
  assert.ok(!getSafeErrorDescription({ error: new Error("sessionId=demo") }).includes("demo"));
});
