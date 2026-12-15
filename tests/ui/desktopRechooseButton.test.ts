import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// 데스크톱 캔버스 위 "다시 고르기" 버튼: 달력 장이 열려 있으면 달력 패널을, 프레임이면 프레임 갤러리를 엽니다.
const appSource = readFileSync("src/App.tsx", "utf8");

test("달력 장이 열려 있으면 '← 달력 다시 고르기'로 보이고 달력 패널을 연다", () => {
  const start = appSource.indexOf('<div className="app-desktop-center-panel">');
  const end = appSource.indexOf("{mainCanvasContent}", start);
  assert.ok(start >= 0 && end > start, "데스크톱 가운데 패널을 찾지 못했습니다");
  const centerPanel = appSource.slice(start, end);

  assert.ok(
    centerPanel.includes("onClick={() => (selectedCalendarPage ? setDesktopPanel('calendar') : setCanvasMode('gallery'))}"),
    "달력일 때 달력 패널을 열지 않습니다",
  );
  assert.ok(
    centerPanel.includes("{selectedCalendarPage ? '← 달력 다시 고르기' : '← 프레임 다시 고르기'}"),
    "달력일 때 버튼 이름이 달력이 아닙니다",
  );
});
