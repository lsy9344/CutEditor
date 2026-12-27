import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// 2026-12 4주차 사용 기록에서 나온 다듬기: 꺼진 버튼을 339번 누름(55명), 글씨 패널에 평균 21분 머묾, 휴대폰 손님 82%.
const read = (path: string) => readFileSync(path, "utf8");
const css = read("src/components/components.css");
const canvasStage = read("src/canvas/CanvasStage.tsx");
const editorPanel = read("src/ui/EditorPanel.tsx");
const app = read("src/App.tsx");

const getRule = (selector: string): string => {
  const start = css.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `${selector} 규칙이 있어야 한다`);
  return css.slice(start, css.indexOf("}", start) + 1);
};

test("꺼진 버튼은 흐리고 납작하며 마우스를 올리거나 눌러도 떠오르지 않는다", () => {
  const disabledRule = getRule(".linear-button:disabled");
  assert.match(disabledRule, /cursor: not-allowed;/);
  assert.match(disabledRule, /opacity: 0\.5;/);
  assert.match(disabledRule, /transform: none;/);
  assert.match(disabledRule, /box-shadow: none;/);

  // 같은 무게의 선택자라 뒤에 있어야 hover·active의 떠오름을 이긴다
  const disabledIndex = css.indexOf(".linear-button:disabled {");
  assert.ok(css.indexOf(".linear-button:hover {") < disabledIndex);
  assert.ok(css.indexOf(".linear-button:active {") < disabledIndex);
});

test("꺼진 모양은 CSS 한 곳에서 정하고 버튼마다 투명도를 따로 적지 않는다", () => {
  const inlineDisabledOpacity = /opacity: [^,}\n]*\? (?:1 : 0\.5|0\.5 : 1)/g;
  assert.doesNotMatch(canvasStage, inlineDisabledOpacity);
  assert.doesNotMatch(app, inlineDisabledOpacity);
  assert.doesNotMatch(read("src/ui/DesktopNavigationRail.tsx"), inlineDisabledOpacity);
  // 스티커 그림 칸은 공통 버튼이 아니라 제 투명도를 그대로 둔다
  assert.deepEqual(editorPanel.match(inlineDisabledOpacity), ["opacity: isInsertable ? 1 : 0.5"]);
});

test("꺼진 버튼에 마우스를 올리면 왜 꺼져 있는지 알려 주고, [글씨 지우기]는 글씨를 골랐을 때만 보인다", () => {
  assert.match(canvasStage, /title=\{historyControls\.canUndo \? '마지막 변경을 되돌립니다 \(Ctrl\+Z\)' : '아직 되돌릴 것이 없어요'\}/);
  assert.match(editorPanel, /\{selectedText && \(\s*<button[\s\S]*?onClick=\{handleTextDelete\}[\s\S]*?글씨 지우기/);
});

test("넓은 화면에서는 되돌리기 줄과 글씨 버튼의 글자가 두 줄로 깨지지 않는다", () => {
  assert.match(canvasStage, /const HISTORY_BUTTON_ONE_LINE_STYLE: React\.CSSProperties = \{ whiteSpace: 'nowrap', minWidth: 'min-content' \};/);
  // 휴대폰 줄은 좁아 두 줄을 그대로 둔다(UX6-4)
  assert.match(canvasStage, /const historyButtonOneLineStyle = isMobilePortraitLayout \|\| isNarrowLandscapeLayout \? undefined : HISTORY_BUTTON_ONE_LINE_STYLE;/);
  assert.equal(canvasStage.split("...historyButtonOneLineStyle").length - 1, 2, "다시 살리기와 비교 버튼에 붙인다");

  for (const label of ["글씨 지우기", "글씨 넣기"]) {
    const labelMatch = editorPanel.match(new RegExp(`>\\n\\s+${label}\\n`));
    assert.ok(labelMatch && labelMatch.index !== undefined, `${label} 버튼을 찾지 못했습니다`);
    const button = editorPanel.slice(editorPanel.lastIndexOf("<button", labelMatch.index), labelMatch.index);
    assert.match(button, /padding: '0 4px', whiteSpace: 'nowrap', minWidth: 0/);
  }
  assert.match(editorPanel, /style=\{\{ flex: '1 1 auto', minHeight: '44px', fontSize: '14px', whiteSpace: 'nowrap' \}\}/);
});

test("글씨 크기는 숫자를 쳐 넣지 않아도 −/+ 버튼(꾹 눌러 연속 조절 포함)으로 바꾼다", () => {
  const stepperStart = editorPanel.indexOf('aria-label="글씨 크기 줄이기"');
  const stepperEnd = editorPanel.indexOf('aria-label="글씨 크기 늘리기"');
  assert.ok(stepperStart !== -1 && stepperStart < stepperEnd);

  const stepper = editorPanel.slice(editorPanel.lastIndexOf("<p ", stepperStart), editorPanel.indexOf("</button>", stepperEnd));
  assert.match(stepper, /handleTextSizeChange\(Math\.max\(TEXT_SIZE_MIN, displayedTextSize - TEXT_SIZE_STEP\)\)/);
  assert.match(stepper, /handleTextSizeChange\(Math\.min\(TEXT_SIZE_MAX, displayedTextSize \+ TEXT_SIZE_STEP\)\)/);
  assert.match(stepper, /disabled=\{displayedTextSize <= TEXT_SIZE_MIN\}/);
  assert.match(stepper, /disabled=\{displayedTextSize >= TEXT_SIZE_MAX\}/);
  assert.match(stepper, /className="linear-input linear-input--number"\s+aria-label="글씨 크기"/);
  // label로 감싸면 '글씨 크기' 글자를 눌렀을 때 첫 버튼(−)이 눌린다
  assert.doesNotMatch(stepper, /<label/);
  // 미세조절 버튼은 bindHoldRepeat를 통해 data-analytics-repeat와 꾹 누르기 연속 조절을 함께 제공한다
  assert.match(read("src/hooks/useHoldRepeat.ts"), /"data-analytics-repeat": true/);
  assert.ok(editorPanel.includes("bindHoldRepeat(\n                        'text-size-down'"));
  assert.ok(editorPanel.includes("bindHoldRepeat(\n                        'text-size-up'"));
  assert.ok(editorPanel.includes("bindHoldRepeat(`text-move-${moveButton.label}`"));
  assert.ok(canvasStage.includes("bindHoldRepeat(\n                            `adjust-${field.key}-down`"));
  assert.ok(canvasStage.includes("bindHoldRepeat('sticker-scale-down'"));
});

test("글씨 색은 원클릭 스와치 6종과 직접 색 고르기를 함께 제공한다", () => {
  for (const label of ["검정", "흰색", "진회색", "따뜻한 브라운", "레드", "핑크"]) {
    assert.ok(editorPanel.includes(`label: '${label}'`), `글씨 색 스와치 '${label}'가 있어야 한다`);
  }
  assert.match(editorPanel, /role="group" aria-label="글씨 색"/);
  assert.match(editorPanel, /aria-label="직접 글씨 색 고르기"/);
});

test("글씨를 고르면 손잡이가 글자를 덮지 않는다", () => {
  assert.match(canvasStage, /id=\{`transformer-text-\$\{textItem\.id\}`\}\s+padding=\{12\}/);
});

test("빨간 십자 안내선은 고른 사진의 칸에만 그린다", () => {
  assert.match(canvasStage, /selectedLayout\.slots\.filter\(\(slot\) => slot\.id === selectedImageSlotId\)\.map\(\(slot\) => \(\s*<Group key=\{`guide-\$\{slot\.id\}`\}>/);
  assert.doesNotMatch(canvasStage, /selectedLayout\.slots\.map\(\(slot\) => \(\s*<Group key=\{`guide-/);
});

test("휴대폰에서 캔버스는 가운데에 있고 아래 메뉴 여섯 칸은 44px보다 넓다", () => {
  const centerRule = getRule(".app-main--mobile-editor .canvas-stage-area > div");
  assert.match(centerRule, /margin-left: auto;/);
  assert.match(centerRule, /margin-right: auto;/);

  // 360px 폭: 화면 360 - 바깥 여백 48 - 카드 테두리 6 - 카드 안쪽 여백 16 - 간격 4 x 5 = 270 → 칸마다 45
  assert.match(app, /gridTemplateColumns: `repeat\(\$\{mobileToolbarButtonCount\}, minmax\(0, 1fr\)\)`, gap: '4px', padding: '8px' \}/);
});

test("휴대폰 시트 안의 패널은 카드 속 카드가 되지 않고 누르는 것은 44px보다 작지 않다", () => {
  const flatStart = css.indexOf(".app-mobile-sheet__content > .linear-card,");
  assert.notEqual(flatStart, -1);
  const flatRule = css.slice(flatStart, css.indexOf("}", flatStart) + 1);
  assert.match(flatRule, /\.app-mobile-sheet__content > div > \.linear-card:hover \{/);
  assert.match(flatRule, /border: 0;/);
  assert.match(flatRule, /box-shadow: none;/);
  // 오른쪽·아래에는 버튼 그림자가 잘리지 않을 자리만 남긴다
  assert.match(flatRule, /padding: 0 var\(--panel-right-room\) var\(--panel-right-room\) 0;/);
  assert.match(css, /\.app-mobile-sheet__content \{[^}]*--panel-right-room: 4px;/);
  // 편집 패널은 PC의 스크롤바 자리(24px)를 시트에서는 그 값으로 줄인다
  assert.match(editorPanel, /const PANEL_RIGHT_ROOM = 'var\(--panel-right-room, var\(--linear-space-3\)\)';/);
  assert.equal(editorPanel.split("paddingRight: PANEL_RIGHT_ROOM").length - 1, 5);
  assert.doesNotMatch(editorPanel, /paddingRight: 'var\(--linear-space-3\)'/);
  assert.match(flatRule, /transform: none;/);
  // 카드의 hover 규칙(.linear-card:not(...):hover)보다 뒤에 있어야 이긴다
  assert.ok(css.indexOf(".linear-card:not(.linear-card--static):hover") < flatStart);

  const touchStart = css.indexOf(".app-mobile-sheet .linear-button,");
  assert.notEqual(touchStart, -1);
  const touchRule = css.slice(touchStart, css.indexOf("}", touchStart) + 1);
  assert.match(touchRule, /\.app-mobile-sheet \.linear-input,\s*\.app-mobile-sheet \.linear-select \{\s*min-height: 44px;/);

  // 글씨 [자세히] 구획 버튼과 각도 input은 인라인 minHeight로 모바일 시트 44px 규칙을 무력화하지 않는다
  assert.match(editorPanel, /const DETAIL_BUTTON_STYLE = \{ fontSize: '14px', padding: '0 8px' \} as const;/);
  assert.doesNotMatch(editorPanel, /const DETAIL_BUTTON_STYLE = \{[^}]*minHeight/);
  assert.match(editorPanel, /onBlur=\{\(\) => setTextAngleDraft\(null\)\}\s+style=\{\{ width: '88px', fontSize: '14px' \}\}/);
});
