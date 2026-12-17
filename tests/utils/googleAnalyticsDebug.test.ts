import test from "node:test";
import assert from "node:assert/strict";

import { initGoogleAnalytics, sendAnalyticsEvent, trackScreen } from "../../src/utils/googleAnalytics.ts";
import { readGtagCommands, withFakeBrowser } from "../helpers/fakeGtagBrowser.ts";

// GA 초기화는 모듈마다 한 번뿐이라 운영 모드 시험(googleAnalytics.test.ts)과 파일을 나눈다(node --test는 파일마다 따로 돈다).
test("시험 모드(?ga_debug=1)에서는 모든 이벤트에 debug_mode를 붙여 GA 개발자 트래픽 필터가 거르게 한다", () => {
  withFakeBrowser({ hostname: "127.0.0.1", search: "?ga_debug=1", origin: "http://127.0.0.1:4791" }, (fakeWindow) => {
    initGoogleAnalytics();
    sendAnalyticsEvent("ui_click", { ui_label: "저장" });
    trackScreen("editor", "편집 화면");
    const commands = readGtagCommands(fakeWindow);
    assert.deepEqual(commands[commands.length - 3], ["event", "ui_click", { ui_label: "저장", debug_mode: true }]);
    assert.deepEqual(commands[commands.length - 2], ["set", { page_location: "http://127.0.0.1:4791/screen/editor", page_title: "편집 화면" }]);
    assert.deepEqual(commands[commands.length - 1], ["event", "page_view", { debug_mode: true }]);
  });
});
