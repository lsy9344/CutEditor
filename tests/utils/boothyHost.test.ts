import test from "node:test";
import assert from "node:assert/strict";

import { isBoothySessionSave } from "../../src/state/saveFlow.ts";
import { findParentHost, getLocalSaveUrl, isMessageFromHost, isPhotoDataUrl, isTrustedHostOrigin } from "../../src/utils/boothyHost.ts";
import type { BoothyHost } from "../../src/utils/boothyHost.ts";

const EDITOR_ORIGIN = "https://editor.example";

// 창 관계를 잠깐 흉내 냅니다. 다른 주소의 창은 location을 읽으면 오류가 납니다(브라우저와 같음).
const makeWindow = (origin: string | null) => ({
  get location() {
    if (origin === null) throw new Error("SecurityError");
    return { origin };
  },
});
const withWindow = (
  { parent, opener, ancestorOrigins }: { parent?: object; opener?: object; ancestorOrigins?: string[] },
  run: () => void,
) => {
  const fakeWindow: Record<string, unknown> = { location: { origin: EDITOR_ORIGIN, ancestorOrigins }, opener: opener ?? null };
  fakeWindow.parent = parent ?? fakeWindow;
  Object.assign(globalThis, { window: fakeWindow });
  try {
    run();
  } finally {
    Reflect.deleteProperty(globalThis, "window");
  }
};

test("완성 사진은 이 PC 안의 http/https 주소로만 직접 보낸다", () => {
  for (const saveUrl of ["http://127.0.0.1:5193/save", " http://localhost:1420/save ", "https://localhost/save", "http://tauri.localhost/save", "http://[::1]:5193/save"]) {
    assert.equal(getLocalSaveUrl(saveUrl), saveUrl.trim(), saveUrl);
  }
  assert.equal(getLocalSaveUrl("HTTP://LOCALHOST:1420/a/../save"), "http://localhost:1420/save"); // 검사한 해석 결과를 돌려준다
});

test("꾸며 낸 저장 주소는 거부한다", () => {
  const forgedUrls = [
    "https://attacker.example/steal", "http://attacker.example/steal", // 허용 밖 주소
    "javascript:alert(1)", "data:text/plain,x", "file:///C:/save", "ftp://127.0.0.1/save", "//attacker.example/save", "/save", // 다른 스킴·상대 주소
    "http://user:pass@127.0.0.1/save", "http://user@localhost/save", // 계정 정보
    "http://localhost.attacker.example/save", "http://127.0.0.1.attacker.example/save", "http://localhost@attacker.example/save", "http://xlocalhost/save", "http://192.168.0.10/save", // 비슷한 이름
    "http:localhost/save", "http:/localhost/save", "http:127.0.0.1:5193/save", "http:\\\\localhost/save", "http:///localhost/save", "ht\ntp://localhost/save", // fetch가 다르게 읽을 수 있는 꼴
    "", "   ", undefined, null, 5193, {},
  ];
  for (const saveUrl of forgedUrls) assert.equal(getLocalSaveUrl(saveUrl), null, String(saveUrl));
});

test("지금 Boothy가 주는 실행 정보는 세션 저장으로 통하고, 주소로 직접 보내지는 않는다", () => {
  const saveUrl = "editor-bridge://session-1/launch-1/save?launchId=launch-1&sessionId=session-1";
  assert.equal(isBoothySessionSave({ saveUrl, sessionId: "session-1", launchId: "launch-1" }), true);
  assert.equal(getLocalSaveUrl(saveUrl), null);
  assert.equal(isTrustedHostOrigin("http://tauri.localhost", EDITOR_ORIGIN), true); // 매장 창에서 바깥 주소의 편집기를 띄울 때
  assert.equal(isTrustedHostOrigin("http://tauri.localhost", "http://tauri.localhost"), true); // 프로그램에 든 편집기를 띄울 때
  assert.equal(isTrustedHostOrigin("http://localhost:1420", EDITOR_ORIGIN), true); // 개발 창
});

test("매장 창이 보낸 사진은 data:image 값만 받는다", () => {
  for (const value of ["data:image/jpeg;base64,/9j/", "data:image/png;base64,iVBOR"]) assert.equal(isPhotoDataUrl(value), true, value);
  for (const value of ["https://attacker.example/a.jpg", "/a.jpg", "blob:http://127.0.0.1/x", "data:text/html,x", "", undefined, 1]) {
    assert.equal(isPhotoDataUrl(value), false, String(value));
  }
});

test("편집기와 같은 주소나 이 PC 안의 창이 아니면 믿지 않는다", () => {
  assert.equal(isTrustedHostOrigin(EDITOR_ORIGIN, EDITOR_ORIGIN), true);
  for (const origin of ["https://attacker.example", "http://tauri.localhost.attacker.example", "null", ""]) {
    assert.equal(isTrustedHostOrigin(origin, EDITOR_ORIGIN), false, origin);
  }
  assert.equal(isTrustedHostOrigin("null", "null"), false);
});

test("메시지는 그 창과 그 주소에서 온 것만 받고, 비어 온 값은 correlationId 확인에 맡긴다", () => {
  const hostWindow = {} as Window;
  const host: BoothyHost = { window: hostWindow, origin: "http://tauri.localhost" };
  assert.equal(isMessageFromHost({ source: hostWindow, origin: "http://tauri.localhost" }, host), true);
  assert.equal(isMessageFromHost({ source: null, origin: "http://tauri.localhost" }, host), true);
  assert.equal(isMessageFromHost({ source: null, origin: "" }, host), true);
  assert.equal(isMessageFromHost({ source: hostWindow, origin: "https://attacker.example" }, host), false);
  assert.equal(isMessageFromHost({ source: {} as Window, origin: "http://tauri.localhost" }, host), false);
  assert.equal(isMessageFromHost({ source: null, origin: "https://attacker.example" }, host), false);
});

test("띄운 창을 찾을 때 믿을 수 있는 창과 그 주소를 함께 돌려준다", () => {
  const crossOrigin = makeWindow(null);
  const sameOrigin = makeWindow(EDITOR_ORIGIN);
  withWindow({}, () => assert.equal(findParentHost(), null));
  withWindow({ parent: crossOrigin, ancestorOrigins: ["http://tauri.localhost"] }, () => {
    assert.equal(findParentHost()?.window, crossOrigin);
    assert.equal(findParentHost()?.origin, "http://tauri.localhost");
  });
  withWindow({ parent: crossOrigin, ancestorOrigins: ["https://attacker.example"] }, () => assert.equal(findParentHost(), null));
  withWindow({ parent: crossOrigin }, () => assert.equal(findParentHost(), null)); // 주소를 알 수 없는 브라우저
  withWindow({ parent: sameOrigin }, () => assert.equal(findParentHost()?.origin, EDITOR_ORIGIN));
  withWindow({ opener: sameOrigin }, () => assert.equal(findParentHost(), null)); // 새 창으로 연 쪽은 매장 창으로 보지 않는다
});
