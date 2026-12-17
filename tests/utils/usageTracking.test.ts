import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { USAGE_PATHS, createUsageTracker, getMenuOpenPath } from "../../src/utils/usageTracking.ts";
import type { UsagePath } from "../../src/utils/usageTracking.ts";

test("같은 방문에서 같은 기능은 한 번만 보낸다", () => {
  const sentPaths: UsagePath[] = [];
  const markUsage = createUsageTracker((path) => sentPaths.push(path));

  markUsage("/f/text");
  markUsage("/f/text");
  markUsage("/f/sticker");
  markUsage("/f/text");

  assert.deepEqual(sentPaths, ["/f/text", "/f/sticker"]);
});

test("기록기마다 보낸 목록을 따로 가진다", () => {
  const firstSent: UsagePath[] = [];
  const secondSent: UsagePath[] = [];
  createUsageTracker((path) => firstSent.push(path))("/save/done");
  createUsageTracker((path) => secondSent.push(path))("/save/done");

  assert.deepEqual(firstSent, ["/save/done"]);
  assert.deepEqual(secondSent, ["/save/done"]);
});

test("보내기가 실패해도 편집을 막지 않는다", () => {
  const markUsage = createUsageTracker(() => {
    throw new Error("analytics unavailable");
  });

  assert.doesNotThrow(() => markUsage("/f/erase"));
});

test("메뉴 열기 경로는 메뉴 이름을 그대로 쓴다", () => {
  assert.equal(getMenuOpenPath("frames"), "/open/frames");
  assert.equal(getMenuOpenPath("calendar"), "/open/calendar");
  assert.equal(getMenuOpenPath("cutout"), "/open/cutout");
});

test("App은 모든 기록 경로를 실제 기능 자리에서 보낸다", () => {
  const appSource = readFileSync("src/App.tsx", "utf8");
  const openPaths = USAGE_PATHS.filter((path) => path.startsWith("/open/"));
  const actionPaths = USAGE_PATHS.filter((path) => !path.startsWith("/open/"));

  for (const path of actionPaths) {
    assert.match(appSource, new RegExp(`markUsage\\('${path}'\\)`), path);
  }
  // 메뉴 열기는 메뉴 이름으로 경로를 만든다(데스크톱 레일·휴대폰 툴바).
  assert.equal(openPaths.length, 5);
  assert.match(appSource, /markUsage\(getMenuOpenPath\(panel\)\)/);
  assert.match(appSource, /markMenuOpen\(panel, desktopPanel\)/);
  for (const menu of ["frames", "calendar", "text", "sticker", "cutout"]) {
    assert.match(appSource, new RegExp(`markMenuOpen\\('${menu}', mobilePanel\\)`), menu);
  }
  // 휴대폰 저장(공유·다운로드)은 스티커만 저장할 때 세지 않는다.
  const mobileSaveDoneCount = appSource.split("if (!isStickerExportPreview) markUsage('/save/done')").length - 1;
  assert.equal(mobileSaveDoneCount, 2);
});
