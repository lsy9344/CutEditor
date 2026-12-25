/* global document, getComputedStyle, KeyboardEvent, PointerEvent -- 아래 화면 함수들은 브라우저 안에서 돕니다 */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { createServer } from "vite";

import { findBrowser, launchBrowser } from "../helpers/browserPage.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const PHOTO = fileURLToPath(new URL("../../public/tutorial/sticker-demo-still.png", import.meta.url));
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

// 캔버스에서 [왼쪽 위 칸, 오른쪽 위 칸]이 얼마나 알록달록한지(0이면 흑백이거나 빈 칸)와 밝기
const readTopSlots = () => {
  const layers = [...document.querySelectorAll(".canvas-stage-area canvas")];
  const canvas = Object.assign(document.createElement("canvas"), { width: layers[0].width, height: layers[0].height });
  const context = canvas.getContext("2d");
  for (const layer of layers) context.drawImage(layer, 0, 0);
  // 칸 가운데의 빨간 안내선을 피한 자리를 봅니다
  return [0.2, 0.62].map((ratio) => {
    const { data } = context.getImageData(Math.round(canvas.width * (ratio - 0.04)), Math.round(canvas.height * 0.18), Math.round(canvas.width * 0.08), Math.round(canvas.height * 0.1));
    let colorfulness = 0;
    for (let index = 0; index < data.length; index += 4) colorfulness += Math.max(data[index], data[index + 1], data[index + 2]) - Math.min(data[index], data[index + 1], data[index + 2]);
    return Math.round(colorfulness / (data.length / 4));
  });
};
const waitForSlots = (page, label, isLeftGray, isRightGray) => page.waitFor(label, (read, expected) => {
  const isGray = new Function(`return (${read})()`)().map((colorfulness) => colorfulness < 2);
  return isGray[0] === expected[0] && isGray[1] === expected[1];
}, readTopSlots.toString(), [isLeftGray, isRightGray]);
const readFilledSlots = () => [...document.querySelectorAll('[aria-labelledby="slot-list-title"] button')].map((button) => button.textContent.includes("바꾸기"));
const hasGuide = () => document.body.textContent.includes("칸을 누르세요");

for (const screen of [SCREENS[0], SCREENS[1], SCREENS[3]]) {
  test(`${screen.name}: [자리 바꾸기]를 누르고 다른 칸을 누르면 색을 바꾼 채로 맞바뀌고, [되돌리기] 한 번에 돌아온다`, { skip }, async () => {
    const page = await openEditor(screen);
    await addPhoto(page, 2);
    await addPhoto(page, 1);
    await page.waitFor("[흑백]", clickButton, "흑백");
    await waitForSlots(page, "왼쪽 칸만 흑백", true, false);

    await page.waitFor("[자리 바꾸기]", clickButton, "자리 바꾸기");
    await page.waitFor("안내", hasGuide);
    await page.waitFor("2번 칸", clickButton, "2번 칸 사진과 바꾸기");
    await waitForSlots(page, "오른쪽 칸만 흑백", false, true);
    assert.equal(await page.evaluate(hasGuide), false, "바꾸면 안내가 사라진다");
    await page.waitFor("[되돌리기]", clickButton, UNDO);
    await waitForSlots(page, "되돌린 뒤 왼쪽 칸만 흑백", true, false);
  });
}

test("[자리 바꾸기]에서 빈 칸을 누르면 옮겨지고, 다시 누르거나 Esc로 취소하면 그대로다", { skip }, async () => {
  const page = await openEditor(SCREENS[0]);
  await addPhoto(page, 1);
  await page.waitFor("[자리 바꾸기]", clickButton, "자리 바꾸기");
  await page.waitFor("[바꾸기 취소]", clickButton, "바꾸기 취소");
  assert.equal(await page.evaluate(hasGuide), false, "다시 눌러 취소");
  await page.waitFor("[자리 바꾸기]", clickButton, "자리 바꾸기");
  await page.waitFor("안내", hasGuide);
  const focusedLabel = await page.evaluate(() => document.activeElement.getAttribute("aria-label"));
  assert.equal(focusedLabel, "2번 칸으로 옮기기", "키보드로 시작하면 첫 칸 버튼에 초점이 간다");
  await page.evaluate(() => { document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
  await page.waitFor("취소 뒤 초점", () => document.activeElement.textContent.trim() === "자리 바꾸기");
  assert.deepEqual(await page.evaluate(readFilledSlots), [true, false, false, false], "취소하면 그대로");

  await page.waitFor("[자리 바꾸기]", clickButton, "자리 바꾸기");
  await page.waitFor("3번 칸", clickButton, "3번 칸으로 옮기기");
  await page.waitFor("옮겨짐", () => document.body.textContent.includes("3번 칸 사진 바꾸기"));
  assert.deepEqual(await page.evaluate(readFilledSlots), [false, false, true, false]);
  await page.waitFor("[되돌리기]", clickButton, UNDO);
  await page.waitFor("되돌아옴", () => document.body.textContent.includes("1번 칸 사진 바꾸기"));
});

test("[다른 사진으로 바꾸기]는 그 칸의 사진을 바꾸고 [되돌리기] 한 번에 앞 사진으로 돌아온다", { skip }, async () => {
  const page = await openEditor(SCREENS[0]);
  await addPhoto(page, 1);
  await page.waitFor("[흑백]", clickButton, "흑백");
  await waitForSlots(page, "흑백", true, true);
  await page.waitFor("[다른 사진으로 바꾸기]", clickButton, "다른 사진으로 바꾸기");
  await page.setFile(SLOT_PHOTO_INPUT, PHOTO);
  await waitForSlots(page, "새 사진(색 보정 없음)", false, true);
  assert.deepEqual(await page.evaluate(readFilledSlots), [true, false, false, false]);
  await page.waitFor("[되돌리기]", clickButton, UNDO);
  await waitForSlots(page, "앞 사진(흑백)", true, true);
});

test("칸이 하나뿐인 틀에는 [자리 바꾸기]가 없다", { skip }, async () => {
  const page = await openEditor(SCREENS[0], "1컷 프레임");
  await addPhoto(page, 1);
  await page.waitFor("[다른 사진으로 바꾸기]", (name) => document.body.textContent.includes(name), "다른 사진으로 바꾸기");
  assert.equal(await page.evaluate(() => document.body.textContent.includes("자리 바꾸기")), false);
});

for (const screen of SCREENS) {
  test(`${screen.name}(${screen.width}×${screen.height}): 추천 문구 두 개는 바로 보이는 버튼이고, 누르면 글씨 칸에 들어간다`, { skip }, async () => {
    const page = await openEditor(screen);
    await page.waitFor("[글씨]", clickButton, "글씨");
    const readSuggestions = () => {
      const group = document.querySelector('[role="group"][aria-label="추천 문구"]');
      if (!group || document.getAnimations().length > 0) return null;
      let panel = group;
      while (getComputedStyle(panel).overflowY !== "auto") panel = panel.parentElement;
      const buttons = [...group.querySelectorAll("button")];
      const controls = [...buttons, group.querySelector("select")];
      return {
        texts: buttons.map((button) => button.textContent),
        isTouchSized: controls.every((button) => button.offsetWidth >= 44 && button.offsetHeight >= 44),
        isTextInside: buttons.every((button) => button.scrollWidth <= button.clientWidth && button.scrollHeight <= button.clientHeight),
        listed: [...group.querySelector("select").options].map((option) => option.value).filter(Boolean),
        isPanelScrolling: panel.scrollHeight > panel.clientHeight,
        isOverflowing: panel.scrollWidth > panel.clientWidth || document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    };
    const { texts, listed, isPanelScrolling, ...layout } = await page.waitFor("추천 문구", readSuggestions);
    assert.deepEqual(layout, { isTouchSized: true, isTextInside: true, isOverflowing: false });
    assert.equal(texts.length, 2);
    assert.ok(listed.length > 0 && !listed.some((text) => texts.includes(text)), "꺼내 놓은 문구가 목록에 또 있으면 안 됩니다");
    if (!screen.isTouch) assert.equal(isPanelScrolling, false, "PC 글씨 패널은 굴리지 않고 다 보여야 합니다");
    for (const text of texts) {
      await page.waitFor(`[${text}]`, clickButton, text);
      const isFilled = await page.evaluate((expected) => {
        const input = document.querySelector("textarea");
        return input.value === expected && document.activeElement === input;
      }, text);
      assert.equal(isFilled, true, text);
    }
  });
}
