/* global document, window, HTMLAnchorElement, MouseEvent, Touch, TouchEvent, getComputedStyle -- 아래 화면 함수들은 브라우저 안에서 돕니다 */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { createServer } from "vite";

import { findBrowser, launchBrowser } from "../helpers/browserPage.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const ANDROID_CHROME = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const ANDROID_KAKAOTALK = "Mozilla/5.0 (Linux; Android 14; SM-S921N Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 KAKAOTALK/11.2.0 (INAPP)";
const IPHONE_SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const LONG_PRESS_GUIDE = "아래 사진을 길게 눌러 저장해 주세요.";
const TAP_SAVE_GUIDE = "[사진에 저장]을 누르면 사진 앱에 넣을 수 있어요.";

const browserPath = findBrowser();
const skip = browserPath ? false : "Chromium이 없습니다(CHROME_PATH로 알려 줄 수 있음)";
let server;
let browser;

before(async () => {
  if (!browserPath) return;
  server = await createServer({
    root: ROOT,
    configFile: false,
    logLevel: "error",
    cacheDir: "node_modules/.vite-browser-test-save", // 다른 화면 시험과 같은 때 돌아도 미리 묶은 파일이 겹치지 않게
    plugins: [react()],
    server: { host: "127.0.0.1", port: 0, hmr: false, watch: null },
  });
  await server.listen();
  browser = await launchBrowser(browserPath);
});

after(async () => {
  await browser?.close();
  await server?.close();
});

// 프레임 카드는 이름표(aria-label)로, 나머지 버튼은 보이는 글자로 찾습니다.
const clickButton = (name) => {
  const button = [...document.querySelectorAll('button, [role="button"]')]
    .find((item) => item.getClientRects().length > 0 && !item.disabled && (item.getAttribute("aria-label") ?? item.textContent).trim() === name);
  button?.click();
  return Boolean(button);
};

// 공유 화면(손님이 취소함)과 내려받기를 가짜로 바꿔, 무엇을 불렀는지만 적습니다.
const recordSaveCalls = () => {
  window.saveCalls = [];
  navigator.canShare = () => true;
  navigator.share = async () => {
    window.saveCalls.push("share");
    throw new DOMException("cancelled", "AbortError");
  };
  const clickLink = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function click() {
    if (!this.download) return clickLink.call(this);
    window.saveCalls.push("download");
    return undefined;
  };
};

const readSaveGuide = () => document.querySelector('[aria-labelledby="export-overlay-title"] p[role="status"]')?.textContent.trim() ?? null;

// 프레임 그림이 아직 오는 중이면 앱이 저장을 미루므로, [다시 저장하기]가 보이면 눌러 가며 저장 화면의 안내를 기다립니다.
const openSaveGuide = () => {
  [...document.querySelectorAll("button")].find((item) => item.textContent.trim() === "다시 저장하기")?.click();
  return document.querySelector('[aria-labelledby="export-overlay-title"] p[role="status"]')?.textContent.trim() ?? null;
};

// 휴대폰 저장 화면을 열고 [사진에 저장]을 누른 앞뒤의 안내와 부른 저장 방법을 돌려줍니다.
const saveOnPhone = async (userAgent) => {
  const { port } = server.httpServer.address();
  const page = await browser.openPage({ url: `http://127.0.0.1:${port}/`, width: 390, height: 844, isTouch: true, userAgent });
  for (const name of ["4컷", "4컷 세로 1", "저장", "빈 칸 그대로 저장하기"]) await page.waitFor(`[${name}]`, clickButton, name);
  const guideBefore = await page.waitFor("저장 화면의 안내", openSaveGuide);
  await page.evaluate(recordSaveCalls); // 화면이 다 뜬 뒤에 바꿔야 처음 불러올 때의 새로 고침에 지워지지 않습니다
  await page.waitFor("[사진에 저장]", clickButton, "사진에 저장");
  const saveCalls = await page.waitFor("저장 방법", () => (window.saveCalls.length > 0 ? window.saveCalls : null));
  return { guideBefore, guideAfter: await page.evaluate(readSaveGuide), saveCalls };
};

test("Android Chrome: [사진에 저장]을 누르면 공유 화면 없이 내려받고, 어디에 있는지와 길게 눌러 저장을 알려 준다", { skip }, async () => {
  const { guideBefore, guideAfter, saveCalls } = await saveOnPhone(ANDROID_CHROME);
  assert.equal(guideBefore, TAP_SAVE_GUIDE);
  assert.deepEqual(saveCalls, ["download"]);
  assert.match(guideAfter, /다운로드 앨범/);
  assert.match(guideAfter, /길게 눌러 저장/);
});

test("앱 안에서 열린 Android 화면: 처음부터 길게 눌러 저장을 알리고, 공유를 취소해도 그 안내가 남는다", { skip }, async () => {
  const { guideBefore, guideAfter, saveCalls } = await saveOnPhone(ANDROID_KAKAOTALK);
  assert.equal(guideBefore, LONG_PRESS_GUIDE);
  assert.deepEqual(saveCalls, ["share"]);
  assert.equal(guideAfter, LONG_PRESS_GUIDE);
});

test("iPhone Safari: 지금처럼 공유 화면([이미지 저장])을 연다", { skip }, async () => {
  const { guideBefore, saveCalls } = await saveOnPhone(IPHONE_SAFARI);
  assert.equal(guideBefore, TAP_SAVE_GUIDE);
  assert.deepEqual(saveCalls, ["share"]);
});

for (const viewport of [
  { name: "Android Chrome 좁은 높이(390×664)", width: 390, height: 664 },
  { name: "작은 휴대폰(360×640)", width: 360, height: 640 },
  { name: "휴대폰 가로(844×390)", width: 844, height: 390 },
  { name: "극단 낮은 가로(844×340)", width: 844, height: 340 },
]) {
  test(`${viewport.name}: 저장 화면을 열자마자 스크롤 없이 [사진에 저장] 버튼이 화면 안에 보이고 미리보기는 높이가 제한된다`, { skip }, async () => {
    const { port } = server.httpServer.address();
    const page = await browser.openPage({ url: `http://127.0.0.1:${port}/`, width: viewport.width, height: viewport.height, isTouch: true, userAgent: ANDROID_CHROME });
    for (const name of ["4컷", "4컷 세로 1", "저장", "빈 칸 그대로 저장하기"]) await page.waitFor(`[${name}]`, clickButton, name);
    await page.waitFor("저장 화면의 안내", openSaveGuide);

    const layout = await page.waitFor("미리보기 이미지와 저장 버튼", () => {
      const overlay = document.querySelector('[aria-labelledby="export-overlay-title"]');
      const previewImg = overlay?.querySelector('img[alt="저장할 사진 미리보기"]');
      const saveButton = [...(overlay?.querySelectorAll("button") ?? [])].find((item) => item.textContent.trim() === "사진에 저장");
      if (!previewImg || !saveButton || !previewImg.complete) return null;
      const imgRect = previewImg.getBoundingClientRect();
      const buttonRect = saveButton.getBoundingClientRect();
      const imgStyle = getComputedStyle(previewImg);
      const contextEvent = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
      previewImg.dispatchEvent(contextEvent);
      return {
        innerHeight: window.innerHeight,
        imgHeight: imgRect.height,
        imgObjectFit: imgStyle.objectFit,
        buttonTop: buttonRect.top,
        buttonBottom: buttonRect.bottom,
        contextMenuPrevented: contextEvent.defaultPrevented,
      };
    });

    assert.equal(layout.imgObjectFit, "contain");
    assert.ok(layout.imgHeight <= layout.innerHeight * 0.49, `미리보기 높이(${layout.imgHeight})가 48dvh를 넘습니다(창 ${layout.innerHeight})`);
    assert.ok(layout.buttonTop >= 0 && layout.buttonBottom <= layout.innerHeight, `[사진에 저장]이 스크롤 아래로 밀렸습니다: top=${layout.buttonTop}, bottom=${layout.buttonBottom}, viewport=${layout.innerHeight}`);
    assert.equal(layout.contextMenuPrevented, false, "길게 눌러 저장 메뉴를 막지 않아야 합니다");
  });
}

test("모바일 저장 화면: 길게 누르기 중 미세한 손가락 흔들림(3px)은 허용하고 큰 스와이프(25px)는 취소해 save_long_press를 정확히 1회 기록한다", { skip }, async () => {
  const { port } = server.httpServer.address();
  const page = await browser.openPage({ url: `http://127.0.0.1:${port}/?ga_debug=1`, width: 390, height: 664, isTouch: true, userAgent: ANDROID_CHROME });
  for (const name of ["4컷", "4컷 세로 1", "저장", "빈 칸 그대로 저장하기"]) await page.waitFor(`[${name}]`, clickButton, name);
  await page.waitFor("저장 화면의 안내", openSaveGuide);

  // 1) 큰 스와이프(25px)는 길게 누르기가 아니므로 기록하지 않는다
  await page.evaluate(() => {
    const img = document.querySelector('[aria-labelledby="export-overlay-title"] img[alt="저장할 사진 미리보기"]');
    const rect = img.getBoundingClientRect();
    const startTouch = new Touch({ identifier: 1, target: img, clientX: rect.left + 30, clientY: rect.top + 30 });
    img.dispatchEvent(new TouchEvent("touchstart", { touches: [startTouch], targetTouches: [startTouch], changedTouches: [startTouch], bubbles: true }));
    const moveTouch = new Touch({ identifier: 1, target: img, clientX: rect.left + 55, clientY: rect.top + 30 });
    img.dispatchEvent(new TouchEvent("touchmove", { touches: [moveTouch], targetTouches: [moveTouch], changedTouches: [moveTouch], bubbles: true }));
  });
  await new Promise((resolve) => { setTimeout(resolve, 560); });
  const countAfterSwipe = await page.evaluate(() => (window.dataLayer ?? []).filter((item) => item[0] === "event" && item[1] === "save_long_press").length);
  assert.equal(countAfterSwipe, 0, "큰 이동은 길게 누르기로 세면 안 됩니다");

  // 2) 미세 흔들림(3px)은 길게 누르기로 인정해 500ms 후 1회 기록한다
  await page.evaluate(() => {
    const img = document.querySelector('[aria-labelledby="export-overlay-title"] img[alt="저장할 사진 미리보기"]');
    const rect = img.getBoundingClientRect();
    const startTouch = new Touch({ identifier: 2, target: img, clientX: rect.left + 30, clientY: rect.top + 30 });
    img.dispatchEvent(new TouchEvent("touchstart", { touches: [startTouch], targetTouches: [startTouch], changedTouches: [startTouch], bubbles: true }));
    const jitterTouch = new Touch({ identifier: 2, target: img, clientX: rect.left + 33, clientY: rect.top + 31 });
    img.dispatchEvent(new TouchEvent("touchmove", { touches: [jitterTouch], targetTouches: [jitterTouch], changedTouches: [jitterTouch], bubbles: true }));
  });
  await new Promise((resolve) => { setTimeout(resolve, 560); });
  const countAfterJitter = await page.evaluate(() => (window.dataLayer ?? []).filter((item) => item[0] === "event" && item[1] === "save_long_press").length);
  assert.equal(countAfterJitter, 1, "3px 미세 흔들림이 있는 500ms 길게 누르기는 1회 기록되어야 합니다");
});

test("극단 낮은 가로(844×340): 다운로드 안내 노출 후에도 미리보기와 [사진에 저장]이 충분히 보이고, 350ms touchcancel도 save_long_press로 기록한다", { skip }, async () => {
  const { port } = server.httpServer.address();
  const page = await browser.openPage({ url: `http://127.0.0.1:${port}/?ga_debug=1`, width: 844, height: 340, isTouch: true, userAgent: ANDROID_CHROME });
  for (const name of ["4컷", "4컷 세로 1", "저장", "빈 칸 그대로 저장하기"]) await page.waitFor(`[${name}]`, clickButton, name);
  await page.waitFor("저장 화면의 안내", openSaveGuide);
  await page.evaluate(recordSaveCalls);
  await page.waitFor("[사진에 저장]", clickButton, "사진에 저장");
  await page.waitFor("다운로드 안내 표시", () => (
    document.querySelector('[aria-labelledby="export-overlay-title"] p[role="status"]')?.textContent?.includes("다운로드 앨범") ?? false
  ));

  const metrics = await page.evaluate(() => {
    const overlay = document.querySelector('[aria-labelledby="export-overlay-title"]');
    const img = overlay?.querySelector('img[alt="저장할 사진 미리보기"]');
    const saveButton = [...(overlay?.querySelectorAll("button") ?? [])].find((item) => item.textContent.trim() === "사진에 저장");
    const imgRect = img.getBoundingClientRect();
    const btnRect = saveButton.getBoundingClientRect();
    const visibleImgHeight = Math.max(0, Math.min(imgRect.bottom, window.innerHeight) - Math.max(imgRect.top, 0));
    return {
      visibleImgHeight,
      imgHeight: imgRect.height,
      buttonTop: btnRect.top,
      buttonBottom: btnRect.bottom,
      viewportHeight: window.innerHeight,
    };
  });
  assert.ok(metrics.visibleImgHeight >= 140, `극단 낮은 가로(844×340)에서 미리보기 가시 높이가 너무 작습니다: ${JSON.stringify(metrics)}`);
  assert.ok(metrics.buttonTop >= 0 && metrics.buttonBottom <= metrics.viewportHeight, `[사진에 저장] 버튼이 잘렸습니다: ${JSON.stringify(metrics)}`);

  // 1) 짧은 100ms touchcancel은 길게 누르기로 세지 않는다
  await page.evaluate(() => {
    const img = document.querySelector('[aria-labelledby="export-overlay-title"] img[alt="저장할 사진 미리보기"]');
    const rect = img.getBoundingClientRect();
    const t = new Touch({ identifier: 10, target: img, clientX: rect.left + 20, clientY: rect.top + 20 });
    img.dispatchEvent(new TouchEvent("touchstart", { touches: [t], targetTouches: [t], changedTouches: [t], bubbles: true }));
    setTimeout(() => {
      img.dispatchEvent(new TouchEvent("touchcancel", { touches: [], targetTouches: [], changedTouches: [t], bubbles: true }));
    }, 100);
  });
  await new Promise((resolve) => { setTimeout(resolve, 180); });
  const countAfterShortCancel = await page.evaluate(() => (window.dataLayer ?? []).filter((item) => item[0] === "event" && item[1] === "save_long_press").length);
  assert.equal(countAfterShortCancel, 0, "100ms touchcancel은 save_long_press로 기록하면 안 됩니다");

  // 2) 350ms 시점의 정지 상태 touchcancel(iOS/WebView 네이티브 시트 진입)은 save_long_press 1회로 기록한다
  await page.evaluate(() => {
    const img = document.querySelector('[aria-labelledby="export-overlay-title"] img[alt="저장할 사진 미리보기"]');
    const rect = img.getBoundingClientRect();
    const t = new Touch({ identifier: 11, target: img, clientX: rect.left + 20, clientY: rect.top + 20 });
    img.dispatchEvent(new TouchEvent("touchstart", { touches: [t], targetTouches: [t], changedTouches: [t], bubbles: true }));
    setTimeout(() => {
      img.dispatchEvent(new TouchEvent("touchcancel", { touches: [], targetTouches: [], changedTouches: [t], bubbles: true }));
    }, 350);
  });
  await new Promise((resolve) => { setTimeout(resolve, 430); });
  const countAfterLongCancel = await page.evaluate(() => (window.dataLayer ?? []).filter((item) => item[0] === "event" && item[1] === "save_long_press").length);
  assert.equal(countAfterLongCancel, 1, "350ms 정지 touchcancel은 save_long_press 1회로 기록되어야 합니다");
});
