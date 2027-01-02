import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  USAGE_EVENT_NAMES,
  USAGE_PATHS,
  createThrottle,
  createUsageTracker,
  getAnalyticsScreen,
  getMenuOpenPath,
  getSafeImageFileType,
  getStickerAnalyticsId,
  getVercelUsagePath,
  removeUrlDetails,
} from "../../src/utils/usageTracking.ts";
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

test("Vercel로 보내는 주소에서 매장 실행 정보를 떼고 가상 경로는 그대로 둔다", () => {
  const origin = "https://editor.dabistudio.app";
  const launch = "launchContext=%7B%22sessionId%22%3A%22s1%22%7D";
  const readUrl = (url: string) => removeUrlDetails({ type: "pageview" as const, url }).url;
  for (const url of [`${origin}/?${launch}`, `${origin}/#/launch?${launch}`, `${origin}/?a=1#b\n${launch}`]) {
    assert.equal(readUrl(url), `${origin}/`, url);
  }
  for (const path of USAGE_PATHS) assert.equal(readUrl(`${origin}${path}`), `${origin}${path}`);
  assert.deepEqual(removeUrlDetails({ type: "vital" as const, url: `${origin}/?${launch}`, route: "/" }), { type: "vital", url: `${origin}/`, route: "/" });
  // 두 분석 도구에 모두 걸려 있다
  const mainSource = readFileSync("src/main.tsx", "utf8");
  for (const tool of ["Analytics", "SpeedInsights"]) assert.ok(mainSource.includes(`<${tool} beforeSend={removeUrlDetails} />`), tool);
});

test("메뉴 열기 경로는 메뉴 이름을 그대로 쓴다", () => {
  assert.equal(getMenuOpenPath("frames"), "/open/frames");
  assert.equal(getMenuOpenPath("calendar"), "/open/calendar");
  assert.equal(getMenuOpenPath("cutout"), "/open/cutout");
});

test("Vercel 경로는 모두 GA 이벤트에서 나온다(경로 이름은 그대로)", () => {
  const producedPaths = new Set<string>();
  for (const eventName of USAGE_EVENT_NAMES) {
    for (const params of [{}, { layout_kind: "calendar" }, { layout_kind: "frame" }]) {
      const path = getVercelUsagePath(eventName, params);
      if (path) producedPaths.add(path);
    }
    if (eventName === "menu_open") {
      for (const menu of ["frames", "calendar", "text", "sticker", "cutout"]) {
        producedPaths.add(getVercelUsagePath(eventName, { menu }) ?? "");
      }
    }
  }
  assert.deepEqual([...producedPaths].filter((path) => path !== "/open/undefined").sort(), [...USAGE_PATHS].sort());
  assert.equal(getVercelUsagePath("layout_select", { layout_kind: "calendar" }), "/f/calendar");
  assert.equal(getVercelUsagePath("layout_select", { layout_kind: "frame" }), "/f/frames");
  assert.equal(getVercelUsagePath("cutout_regenerate", {}), null); // 다듬기는 Vercel에서 세지 않는다
  // 틀 고르기 → 사진 넣기 → 저장 화면 → 길게 눌러 저장 → 저장 끝 사이의 빈 구간을 메우는 경로
  assert.equal(getVercelUsagePath("photo_add", {}), "/photo/add");
  assert.equal(getVercelUsagePath("save_preview", {}), "/save/preview");
  assert.equal(getVercelUsagePath("save_long_press", {}), "/save/long-press");
});

test("App은 모든 GA 이벤트를 실제 기능 자리에서 보낸다", () => {
  const appSource = readFileSync("src/App.tsx", "utf8");
  // 한 줄에서 둘 중 하나를 고르는 호출
  const branchCalls: Record<string, string> = {
    tutorial_complete: "trackUsage(nextStep === null ? 'tutorial_complete' : 'tutorial_next'",
    tutorial_next: "trackUsage(nextStep === null ? 'tutorial_complete' : 'tutorial_next'",
    cutout_failed: "trackUsage(message === CUTOUT_COPY.loadFailed ? 'cutout_failed' : 'cutout_not_found'",
  };
  for (const eventName of USAGE_EVENT_NAMES) {
    const branchCall = branchCalls[eventName];
    if (branchCall) assert.ok(appSource.includes(branchCall), eventName);
    else assert.match(appSource, new RegExp(`trackUsage(?:Throttled)?\\(\\s*'${eventName}'`), eventName);
  }
  assert.doesNotMatch(appSource, /markUsage|markMenuOpen/); // 옛 기록 호출은 남기지 않는다
  assert.match(appSource, /trackMenuOpen\(panel, desktopPanel, 'rail'\)/);
  for (const menu of ["frames", "calendar", "text", "sticker", "cutout"]) {
    assert.match(appSource, new RegExp(`trackMenuOpen\\('${menu}', mobilePanel, 'toolbar'\\)`), menu);
  }
  // 휴대폰 저장(공유·다운로드)은 스티커만 저장할 때 세지 않는다.
  assert.equal(appSource.split("if (!isStickerExportPreview) trackSaveDone(").length - 1, 2);
  // 글 내용은 보내지 않는다(글자 수만).
  assert.doesNotMatch(appSource, /trackUsage\([^;]*textData\.text(?![A-Za-z.])/);
});

test("같은 열쇠의 잇단 편집은 정한 시간에 한 번만 센다", () => {
  let currentTime = 0;
  const shouldSend = createThrottle(3000, () => currentTime);
  assert.equal(shouldSend("text_move"), true);
  currentTime = 1000;
  assert.equal(shouldSend("text_move"), false);
  assert.equal(shouldSend("sticker_edit"), true);
  currentTime = 3000;
  assert.equal(shouldSend("text_move"), true);
});

test("스티커는 파일 이름과 묶음만 보내고 사진에서 만든 것은 custom으로 보낸다", () => {
  assert.deepEqual(getStickerAnalyticsId("/stickers/1s_28ss.svg"), { sticker_id: "1s_28ss", sticker_group: "basic" });
  assert.deepEqual(getStickerAnalyticsId("/stickers/1S_28ss.PNG"), { sticker_id: "1S_28ss", sticker_group: "basic" });
  assert.deepEqual(getStickerAnalyticsId("/stickers/2s_10ss.png?v=1"), { sticker_id: "2s_10ss", sticker_group: "lettering" });
  assert.deepEqual(getStickerAnalyticsId("/stickers/3s_9ss.png"), { sticker_id: "3s_9ss", sticker_group: "bubble" });
  assert.deepEqual(getStickerAnalyticsId("/stickers/basic/heart%20red.png?v=2"), { sticker_id: "heart red", sticker_group: "basic" });
  assert.deepEqual(getStickerAnalyticsId("blob:https://editor.dabistudio.app/1234"), { sticker_id: "custom", sticker_group: "custom" });
  assert.deepEqual(getStickerAnalyticsId("data:image/png;base64,AAAA"), { sticker_id: "custom", sticker_group: "custom" });
});

test("화면 이름은 새 기능 소개 > 사용법 > 저장 화면 > 열린 패널 > 틀 고르기·편집 순이다", () => {
  const base = { isFeatureIntroOpen: false, isTutorialOpen: false, isExportOverlayOpen: false, openPanel: null, canvasMode: "editor" } as const;
  assert.deepEqual(getAnalyticsScreen({ ...base, isFeatureIntroOpen: true, isTutorialOpen: true, canvasMode: "gallery" }), { id: "feature-intro", title: "새 기능 소개" });
  assert.equal(getAnalyticsScreen({ ...base, isTutorialOpen: true, openPanel: "text" }).id, "tutorial");
  assert.equal(getAnalyticsScreen({ ...base, isExportOverlayOpen: true, openPanel: "text" }).id, "save-sheet");
  assert.deepEqual(getAnalyticsScreen({ ...base, openPanel: "cutout" }), { id: "panel/cutout", title: "내 사진 스티커 패널" });
  assert.equal(getAnalyticsScreen({ ...base, canvasMode: "gallery" }).id, "gallery");
  assert.equal(getAnalyticsScreen(base).id, "editor");
});

test("사진 파일 종류는 이미지 종류만 남기고 붙어 온 파일 이름은 버린다", () => {
  assert.equal(getSafeImageFileType("image/jpeg"), "image/jpeg");
  assert.equal(getSafeImageFileType("image/png;name=customer-photo.png"), "image/png");
  assert.equal(getSafeImageFileType("IMAGE/HEIC"), "image/heic");
  assert.equal(getSafeImageFileType(""), "unknown");
  assert.equal(getSafeImageFileType("application/x-customer name"), "unknown");
});
