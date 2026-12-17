import test from "node:test";
import assert from "node:assert/strict";

import {
  getGoogleAnalyticsMode,
  getSafeReferrer,
  getScreenLocation,
  initGoogleAnalytics,
  sendAnalyticsEvent,
  toSafeAnalyticsParams,
  toSafeAnalyticsText,
} from "../../src/utils/googleAnalytics.ts";
import { readGtagCommands, withFakeBrowser } from "../helpers/fakeGtagBrowser.ts";

test("GA는 운영 주소에서만 켜고, 다른 곳은 ga_debug=1일 때만 켠다", () => {
  const measurementId = "G-TEST";
  assert.deepEqual(getGoogleAnalyticsMode({ hostname: "editor.dabistudio.app", search: "", measurementId }), { isEnabled: true, isDebug: false });
  assert.deepEqual(getGoogleAnalyticsMode({ hostname: "dabistudio.vercel.app", search: "?launchContext=x", measurementId }), { isEnabled: true, isDebug: false });
  assert.deepEqual(getGoogleAnalyticsMode({ hostname: "cut-editor-abc.vercel.app", search: "", measurementId }), { isEnabled: false, isDebug: false });
  assert.deepEqual(getGoogleAnalyticsMode({ hostname: "localhost", search: "?ga_debug=1", measurementId }), { isEnabled: true, isDebug: true });
  assert.deepEqual(getGoogleAnalyticsMode({ hostname: "editor.dabistudio.app", search: "", measurementId: "" }), { isEnabled: false, isDebug: false });
});

test("보내는 글에서 주소(사진·저장 주소)를 지우고 100자로 자른다", () => {
  assert.equal(toSafeAnalyticsText("TypeError: failed to fetch https://booth.local/save?sessionId=abc blob:https://x/1"), "TypeError: failed to fetch [url] [url]");
  assert.equal(toSafeAnalyticsText("가".repeat(150)).length, 100);
});

test("매개변수는 빈 값을 빼고 숫자는 소수 둘째 자리까지 보낸다", () => {
  assert.deepEqual(
    toSafeAnalyticsParams({ menu: "text", duration_ms: 1234.5678, is_bold: false, empty: undefined, missing: null, broken: Number.NaN }),
    { menu: "text", duration_ms: 1234.57, is_bold: false },
  );
});

test("들어온 곳은 출처까지만, 화면 주소는 가상 주소로 보낸다", () => {
  assert.equal(getSafeReferrer("http://127.0.0.1:5173/launch?launchContext=%7B%22sessionId%22%7D"), "http://127.0.0.1:5173");
  assert.equal(getSafeReferrer(""), "");
  assert.equal(getSafeReferrer("not a url"), "");
  assert.equal(getScreenLocation("https://editor.dabistudio.app", "panel/text"), "https://editor.dabistudio.app/screen/panel/text");
});

test("GA 스크립트가 실제 주소로 첫 page_view를 보내지 않게 send_page_view:false와 가상 주소를 js보다 먼저 set한다", () => {
  withFakeBrowser({ hostname: "editor.dabistudio.app", search: "?launchContext=%7B%7D", origin: "https://editor.dabistudio.app" }, (fakeWindow) => {
    initGoogleAnalytics();
    sendAnalyticsEvent("save_done", { photo_count: 4 });
    const commands = readGtagCommands(fakeWindow);
    assert.deepEqual(commands[0], [
      "set",
      {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        page_location: "https://editor.dabistudio.app/screen/start",
        page_referrer: "",
        page_title: "시작",
      },
    ]);
    assert.equal(commands[1][0], "js");
    assert.deepEqual(commands[2], ["config", "G-BFJW90CJ53", { send_page_view: false }]);
    assert.deepEqual(commands[commands.length - 1], ["event", "save_done", { photo_count: 4 }]); // 운영 기록엔 시험 표시가 없다
    assert.ok(!JSON.stringify(commands).includes("launchContext"));
  });
});
