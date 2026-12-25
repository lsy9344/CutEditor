import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { initGoogleAnalytics } from "../../src/utils/googleAnalytics.ts";
import { getErrorPlace, reportCaughtError } from "../../src/utils/uiInteractionTracking.ts";
import { readGtagCommands, withFakeBrowser } from "../helpers/fakeGtagBrowser.ts";

const createError = (stack: string) => {
  const error = new TypeError("손님글씨SECRET is not a function");
  error.stack = stack;
  return error;
};

test("오류 자리는 stack 첫 줄에서 파일 이름·줄·칸만 읽는다", () => {
  const chromeStack = "TypeError: x\n    at App (https://editor.dabistudio.app/assets/index-abc.js?v=1:12:345)\n    at b (https://editor.dabistudio.app/assets/other.js:1:2)";
  assert.deepEqual(getErrorPlace(createError(chromeStack)), { fileName: "index-abc.js", lineNumber: 12, columnNumber: 345 });
  const safariStack = "App@https://editor.dabistudio.app/assets/index-abc.js:7:8\nb@https://editor.dabistudio.app/assets/other.js:1:2";
  assert.deepEqual(getErrorPlace(createError(safariStack)), { fileName: "index-abc.js", lineNumber: 7, columnNumber: 8 });
  assert.deepEqual(getErrorPlace(createError("TypeError: x")), {});
  assert.deepEqual(getErrorPlace("글자"), {});
});

test("오류 안내 화면이 잡은 오류는 GA 예외로 한 번만, 문구 원문 없이 보낸다", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 10_000 });
  withFakeBrowser({ hostname: "127.0.0.1", search: "?ga_debug=1", origin: "http://127.0.0.1:4791" }, (fakeWindow) => {
    initGoogleAnalytics();
    const error = createError("TypeError: x\n    at App (http://127.0.0.1:4791/assets/index-abc.js:12:345)");
    reportCaughtError(error);
    reportCaughtError(error);
    const readExceptions = () => readGtagCommands(fakeWindow).filter((command) => command[1] === "exception");
    const exceptions = readExceptions();
    assert.equal(exceptions.length, 1);
    assert.deepEqual(exceptions[0][2], {
      description: "TypeError | is not a function | index-abc.js:12:345",
      fatal: false,
      debug_mode: true,
    });
    // 같은 오류 객체라도 1초가 지나 다시 던져지면 새로 센다
    t.mock.timers.tick(999);
    reportCaughtError(error);
    assert.equal(readExceptions().length, 1);
    t.mock.timers.tick(1);
    reportCaughtError(error);
    assert.equal(readExceptions().length, 2);
  });
});

test("오류 안내 화면이 App 전체를 감싸고 다시 시작하기 버튼 하나만 둔다", () => {
  assert.match(readFileSync("src/main.tsx", "utf8"), /<AppErrorBoundary>\s*<App \/>\s*<\/AppErrorBoundary>/);
  const source = readFileSync("src/ui/AppErrorBoundary.tsx", "utf8");
  assert.equal(source.match(/<button/g)?.length, 1);
  assert.ok(source.includes("작업은 지워졌을 수 있어요"), "작업이 지워졌을 수 있다는 것을 숨기지 않습니다");
});
