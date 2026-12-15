import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { createLatestRequest } from "../../src/utils/latestRequest.ts";

test("마지막으로 시작한 요청만 최신이다", () => {
  const request = createLatestRequest();
  const firstRequestId = request.start();
  const secondRequestId = request.start();

  assert.equal(request.isLatest(firstRequestId), false);
  assert.equal(request.isLatest(secondRequestId), true);
});

test("무효화하면 받는 중이던 요청은 최신이 아니다", () => {
  const request = createLatestRequest();
  const requestId = request.start();

  request.cancel();

  assert.equal(request.isLatest(requestId), false);
});

test("무효화한 뒤 새로 시작한 요청은 최신이다", () => {
  const request = createLatestRequest();
  request.start();
  request.cancel();
  const nextRequestId = request.start();

  assert.equal(request.isLatest(nextRequestId), true);
});

// App 연결: 달력 장을 받는 사이 다른 틀 고르기가 일어나면 늦게 온 장은 아무것도 하지 않습니다(리뷰 Spec 1).
const appSource = readFileSync("src/App.tsx", "utf8");
const getAppSection = (startMarker: string, endMarker: string): string => {
  const start = appSource.indexOf(startMarker);
  const end = appSource.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, `App에서 구간을 찾지 못했습니다: ${startMarker}`);
  return appSource.slice(start, end);
};

test("프레임 고르기, 틀 적용, 이미 열린 달력 장 고르기는 받는 중인 달력 장 요청을 무효화한다", () => {
  const frameSelectBody = getAppSection("const handleFrameSelect = ", "const chooseCalendarPageRef");
  assert.ok(frameSelectBody.includes("calendarPageRequest.cancel()"), "프레임 고르기가 달력 장 요청을 무효화하지 않습니다");

  const applyBody = getAppSection("const applyLayoutChange = ", "const handleFrameSelect = ");
  assert.ok(applyBody.includes("calendarPageRequest.cancel()"), "틀 적용이 달력 장 요청을 무효화하지 않습니다");

  const calendarSelectBody = getAppSection("const handleCalendarPageSelect = ", "const handleCategoryPick");
  const alreadyOpenBranch = calendarSelectBody.slice(0, calendarSelectBody.indexOf("calendarPageRequest.start()"));
  assert.ok(alreadyOpenBranch.includes("calendarPageRequest.cancel()"), "이미 열린 장을 고를 때 달력 장 요청을 무효화하지 않습니다");
  assert.ok(calendarSelectBody.includes("if (!calendarPageRequest.isLatest(requestId)) return;"), "늦게 온 달력 장을 거르지 않습니다");
});
