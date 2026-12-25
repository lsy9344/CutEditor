/* global document, getComputedStyle, PointerEvent -- 아래 화면 함수들은 브라우저 안에서 돕니다 */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { createServer } from "vite";

import { findBrowser, launchBrowser } from "../helpers/browserPage.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const PHOTO = fileURLToPath(new URL("../../public/tutorial/erase-demo-still.png", import.meta.url));
const SLOT_PHOTO_INPUT = '.linear-card > input[type="file"]'; // 칸에 사진을 넣는 숨은 입력
const SCREENS = [
  { name: "데스크톱", width: 1920, height: 1080, isTouch: false },
  { name: "휴대폰 세로", width: 390, height: 844, isTouch: true },
  { name: "좁은 휴대폰", width: 320, height: 640, isTouch: true },
  { name: "낮은 가로", width: 844, height: 390, isTouch: true },
];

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
    cacheDir: "node_modules/.vite-browser-test-edit-flow",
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

const clickButton = (name) => {
  const button = [...document.querySelectorAll('button, [role="button"]')].find((item) => (
    item.getClientRects().length > 0
    && getComputedStyle(item).visibility === "visible"
    && !item.disabled
    && (item.getAttribute("aria-label") ?? item.textContent).trim().includes(name)
  ));
  button?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, isPrimary: true })); // 누르는 순간 앞 편집이 한 단계로 기록됩니다
  button?.click();
  return Boolean(button);
};

const openEditor = async ({ width, height, isTouch }, frameName = "4컷 세로 1") => {
  const { port } = server.httpServer.address();
  const page = await browser.openPage({ url: `http://127.0.0.1:${port}/`, width, height, isTouch });
  const tutorialSteps = isTouch ? [] : ["건너뛰기"]; // 휴대폰 배치에서는 튜토리얼이 저절로 뜨지 않습니다
  for (const name of [...tutorialSteps, frameName.slice(0, 2), frameName]) await page.waitFor(`[${name}]`, clickButton, name);
  return page;
};

const addPhoto = async (page, slotNumber) => {
  await page.waitFor(`${slotNumber}번 칸`, clickButton, `${slotNumber}번 칸에 사진 넣기`);
  await page.setFile(SLOT_PHOTO_INPUT, PHOTO);
  await page.waitFor(`${slotNumber}번 칸 사진`, (name) => document.body.textContent.includes(name), `${slotNumber}번 칸 사진 바꾸기`);
};

const UNDO = "되돌리기";
const REDO = "다시 살리기";
const COMPARE = "누르는 동안 원래 사진";

for (const screen of SCREENS) {
  test(`${screen.name}(${screen.width}×${screen.height}): [다시 살리기]와 비교 버튼은 쓸 수 있을 때만 보이고, 그때도 [되돌리기]는 움직이지 않는다`, { skip }, async () => {
    const page = await openEditor(screen);
    // 보이고 사라지는 데 짧은 전환 효과가 있어, 바뀐 모습을 기다린 뒤 [되돌리기] 자리를 잽니다.
    const readRectWhen = (step, isRedoShown, isCompareShown) => page.waitFor(`${step}의 버튼`, (names, expected) => {
      const [undo, redo, compare] = names.map((name) => [...document.querySelectorAll("button")].find((item) => (item.getAttribute("aria-label") ?? item.textContent).trim() === name));
      const isShown = (button) => Boolean(button) && getComputedStyle(button).visibility === "visible";
      if (document.getAnimations().length > 0) return null;
      if (isShown(redo) !== expected[0] || isShown(compare) !== expected[1]) return null;
      const { left, top, width, height } = undo.getBoundingClientRect();
      return [left, top, width, height];
    }, [UNDO, REDO, COMPARE], [isRedoShown, isCompareShown]);
    await addPhoto(page, 1);
    const start = await readRectWhen("사진을 넣은 뒤", false, false);
    await page.waitFor("[흑백]", clickButton, "흑백");
    assert.deepEqual(await readRectWhen("사진 색을 바꾼 뒤", false, true), start);
    await page.waitFor("[되돌리기]", clickButton, UNDO);
    assert.deepEqual(await readRectWhen("되돌린 뒤", true, false), start);
    await page.waitFor("[다시 살리기]", clickButton, REDO);
    assert.deepEqual(await readRectWhen("다시 살린 뒤", false, true), start);
    const isOverflowing = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert.equal(isOverflowing, false, "가로 넘침");
  });
}

test("비교 버튼을 짧게 한 번만 누르면 누르고 있으라고 알려 주고, 누르고 있던 손님에게는 띄우지 않는다", { skip }, async () => {
  const page = await openEditor(SCREENS[0]);
  await addPhoto(page, 1);
  await page.waitFor("[흑백]", clickButton, "흑백");
  const press = (name, heldMs) => new Promise((resolve) => {
    const button = document.querySelector(`[aria-label="${name}"]`);
    button.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, isPrimary: true }));
    setTimeout(() => {
      button.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1, isPrimary: true }));
      setTimeout(() => resolve(document.body.textContent.includes("누르고 있는 동안")), 60);
    }, heldMs);
  });
  assert.equal(await page.evaluate(press, COMPARE, 700), false, "길게 누름");
  assert.equal(await page.evaluate(press, COMPARE, 60), true, "짧게 누름");
});

test("키보드로 [다시 살리기]를 눌러 버튼이 사라지면 초점은 [되돌리기]로 간다", { skip }, async () => {
  const page = await openEditor(SCREENS[0]);
  await addPhoto(page, 1);
  await page.waitFor("되돌리기", clickButton, UNDO);
  await page.waitFor("다시 살리기", (name) => {
    const button = [...document.querySelectorAll("button")].find((item) => item.textContent.trim() === name);
    if (getComputedStyle(button).visibility !== "visible") return false;
    button.focus();
    button.click();
    return true;
  }, REDO);
  assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), UNDO);
});
