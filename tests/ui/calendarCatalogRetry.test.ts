import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// 달력 catalog 받기가 실패하면 "불러오는 중"에 갇히지 않고, 패널 안 [다시 불러오기]로 다시 받습니다(리뷰 Spec 3).
const appSource = readFileSync("src/App.tsx", "utf8");
const sidebarSource = readFileSync("src/ui/SidebarLeft.tsx", "utf8");

const getSection = (source: string, startMarker: string, endMarker: string): string => {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, `구간을 찾지 못했습니다: ${startMarker}`);
  return source.slice(start, end);
};

test("catalog 받기가 실패하면 실패를 기억해 다시 받지 않고, 다시 불러오기를 누르면 실패를 지워 다시 받는다", () => {
  const catalogEffect = getSection(appSource, "fetch(CALENDAR_CATALOG_PATH)", "}, [isCalendarMenuOpen, calendarPicker, isCalendarCatalogFailed]);");
  assert.ok(catalogEffect.includes("setIsCalendarCatalogFailed(true)"), "실패를 기억하지 않습니다");
  assert.ok(!catalogEffect.includes("calendar-load-failed"), "패널과 다른 '다시 눌러 주세요' 상태 줄을 띄웁니다");
  assert.ok(
    appSource.includes("if (!isCalendarMenuOpen || calendarPicker !== null || isCalendarCatalogFailed) return;"),
    "실패한 뒤에도 effect가 곧바로 다시 받습니다",
  );
  assert.equal(
    appSource.split("onCalendarCatalogRetry={() => setIsCalendarCatalogFailed(false)}").length - 1,
    2,
    "데스크톱 패널과 휴대폰 시트 둘 다 다시 받기를 넘기지 않습니다",
  );
});

test("달력 패널은 실패하면 안내와 같은 이름의 linear-button으로 다시 받게 한다", () => {
  const failedView = getSection(sidebarSource, "isCalendarCatalogFailed ? (", ") : (");
  assert.ok(failedView.includes("달력을 불러오지 못했어요."), "실패 안내가 없습니다");
  assert.ok(failedView.includes("[다시 불러오기]를 눌러 주세요."), "다시 받는 방법 안내가 없습니다");
  assert.ok(failedView.includes('className="linear-button linear-button--primary"'), "공통 버튼 클래스를 쓰지 않습니다");
  assert.ok(failedView.includes("onClick={onCalendarCatalogRetry}"), "버튼이 다시 받기를 부르지 않습니다");
  assert.match(failedView, />\s*다시 불러오기\s*<\/button>/, "버튼 이름이 안내 문구와 다릅니다");
});
