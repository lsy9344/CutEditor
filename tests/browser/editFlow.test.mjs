/* global document, window, getComputedStyle, KeyboardEvent, MouseEvent, PointerEvent, HTMLAnchorElement, HTMLCanvasElement -- 아래 화면 함수들은 브라우저 안에서 돕니다 */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { createServer } from "vite";

import { findBrowser, launchBrowser } from "../helpers/browserPage.mjs";
import { FEATURE_INTRO_ID, FEATURE_INTRO_SEEN_VALUE, FEATURE_INTRO_STORAGE_KEY, FEATURE_INTRO_VERSION } from "../../src/ui/featureIntro.ts";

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
  button?.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1, isPrimary: true }));
  button?.click();
  return Boolean(button);
};

// 이름이 꼭 같은 버튼을 화면 안으로 들인 뒤, 그 한가운데를 진짜로 누릅니다. 다른 것에 가려 있으면 누르지 못하고 시험이 멈춥니다.
const pressButton = async (page, name) => {
  const [x, y] = await page.waitFor(`누를 수 있는 [${name}]`, (expected) => {
    const button = [...document.querySelectorAll("button")].find((item) => (
      (item.getAttribute("aria-label") ?? item.textContent).trim() === expected && getComputedStyle(item).visibility === "visible" && !item.disabled
    ));
    if (!button || document.getAnimations().some((animation) => animation.transitionProperty)) return null;
    const readCenter = () => {
      const { left, top, width, height } = button.getBoundingClientRect();
      return [left + width / 2, top + height / 2];
    };
    if (button.contains(document.elementFromPoint(...readCenter()))) return readCenter();
    button.scrollIntoView({ block: "center" });
    return null; // 굴린 자리가 자리 잡은 뒤 다시 잽니다
  }, name);
  await page.press(x, y);
};

const openEditor = async ({ width, height, isTouch, userAgent }, frameName = "4컷 세로 1", editorBrowser = browser) => {
  const { port } = server.httpServer.address();
  const page = await editorBrowser.openPage({ url: `http://127.0.0.1:${port}/`, width, height, isTouch, userAgent });
  const tutorialSteps = isTouch ? [] : ["건너뛰기"]; // 휴대폰 배치에서는 튜토리얼이 저절로 뜨지 않습니다
  for (const name of [...tutorialSteps, frameName.slice(0, 2), frameName]) await page.waitFor(`[${name}]`, clickButton, name);
  return page;
};

// 12개월 달력 [눈 내리는 마을](휴대폰에서 칸이 44px보다 작은 틀)
const openSmallCalendar = async ({ width, height, isTouch }) => {
  const { port } = server.httpServer.address();
  const page = await browser.openPage({ url: `http://127.0.0.1:${port}/`, width, height, isTouch });
  for (const name of ["달력 만들기", "12개월"]) await page.waitFor(`[${name}]`, clickButton, name);
  await page.waitFor("[눈 내리는 마을]", () => {
    const card = document.querySelector('img[src*="12-month/09-Winter"]')?.closest('[role="button"]');
    card?.click();
    return Boolean(card);
  });
  await page.waitFor("편집 화면", () => Boolean(document.querySelector('[aria-labelledby="slot-list-title"] button')));
  return page;
};

const choosePhoto = async (page, slotNumber) => {
  await page.waitFor(`${slotNumber}번 칸`, clickButton, `${slotNumber}번 칸에 사진 넣기`);
  await page.setFile(SLOT_PHOTO_INPUT, PHOTO);
  await page.waitFor(`${slotNumber}번 칸 사진`, (name) => document.body.textContent.includes(name), `${slotNumber}번 칸 사진 바꾸기`);
};

const waitForFaceGuide = (page) => page.waitFor("첫 사진 얼굴 보정 안내", () =>
  document.querySelector("#tutorial-title")?.textContent === "AI 얼굴 보정");
const waitForGuideClosed = (page) => page.waitFor("안내 닫힘", () => !document.querySelector("#tutorial-title"));
const guidedPages = new WeakSet();
const addPhoto = async (page, slotNumber) => {
  await choosePhoto(page, slotNumber);
  if (guidedPages.has(page)) return;
  await waitForFaceGuide(page);
  await page.key("Escape");
  await waitForGuideClosed(page);
  guidedPages.add(page);
};

const UNDO = "되돌리기";
const REDO = "다시 살리기";
const COMPARE = "꾹 눌러 비교"; // PC. 휴대폰 세로는 [전후 비교]

for (const screen of SCREENS) {
  test(`${screen.name}(${screen.width}×${screen.height}): [다시 살리기]와 비교 버튼은 쓸 수 있을 때만 보이고, 그때도 [되돌리기]는 움직이지 않는다`, { skip }, async () => {
    const page = await openEditor(screen);
    // 보이고 사라지는 데 짧은 전환 효과가 있어, 바뀐 모습을 기다린 뒤 [되돌리기] 자리를 잽니다.
    const readRectWhen = (step, isRedoShown, isCompareShown) => page.waitFor(`${step}의 버튼`, (names, expected) => {
      const [undo, redo, compare] = names.map((name) => [...document.querySelectorAll("button")].find((item) => (item.getAttribute("aria-label") ?? item.textContent).trim() === name));
      const isShown = (button) => Boolean(button) && getComputedStyle(button).visibility === "visible";
      // 화면이 나타나는 효과가 끝나기 전에는 자리가 조금 어긋나 있습니다. 끝없이 도는 효과는 기다리지 않습니다.
      if (document.getAnimations().some((animation) => animation.effect.getComputedTiming().iterations !== Infinity)) return null;
      if (isShown(redo) !== expected[0] || isShown(compare) !== expected[1]) return null;
      const { left, top, width, height } = undo.getBoundingClientRect();
      return [left, top, width, height];
    }, [UNDO, REDO, screen.width <= 390 ? "전후 비교" : COMPARE], [isRedoShown, isCompareShown]);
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
    const button = [...document.querySelectorAll("button")].find((item) => item.textContent.trim() === name);
    button.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, isPrimary: true }));
    setTimeout(() => {
      button.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1, isPrimary: true }));
      setTimeout(() => resolve(document.body.textContent.includes("꾹 누르고 있는 동안")), 60);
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
const hasGuide = () => /(칸을|칸 번호를) 누르세요/.test(document.body.textContent);

for (const screen of [SCREENS[0], SCREENS[1], SCREENS[3]]) {
  test(`${screen.name}: [자리 바꾸기]를 누르고 다른 칸을 누르면 색을 바꾼 채로 맞바뀌고, [되돌리기] 한 번에 돌아온다`, { skip }, async () => {
    const page = await openEditor(screen);
    await addPhoto(page, 2);
    await addPhoto(page, 1);
    await page.waitFor("[흑백]", clickButton, "흑백");
    await waitForSlots(page, "왼쪽 칸만 흑백", true, false);

    await page.waitFor("[자리 바꾸기]", clickButton, "자리 바꾸기");
    await page.waitFor("안내", hasGuide);
    await page.waitFor("2번 칸", clickButton, screen.height < 400 ? "2번 칸과 바꾸기" : "2번 칸 사진과 바꾸기"); // 낮은 가로는 칸이 작아 목록에서 고릅니다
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
      if (!group || document.getAnimations().some((animation) => animation.transitionProperty)) return null;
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
    assert.deepEqual(texts, ["평생 함께 해♥", "너는 우리 행복 ♥"], "이름이 없는 짧은 문구만 꺼냅니다");
    assert.equal(listed[0], "다비야, 너의 1000일을 축하해 :)", "목록의 순서와 내용은 그대로입니다");
    assert.ok(texts.every((text) => listed.includes(text)));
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

const readUndoRect = () => {
  if (document.getAnimations().length > 0) return null;
  const { left, top, width, height } = [...document.querySelectorAll(".canvas-control-panel button")].find((item) => item.textContent.trim() === "되돌리기").getBoundingClientRect();
  return [left, top, width, height];
};
for (const screen of [SCREENS[0], SCREENS[3]]) {
  test(`${screen.name}: 고른 것이 풀려도 [되돌리기]는 제자리라, 같은 자리를 계속 누르면 처음까지 되돌려진다`, { skip }, async () => {
    const page = await openEditor(screen);
    const [left, top, width, height] = await page.waitFor("처음의 [되돌리기]", readUndoRect);
    await addPhoto(page, 1);
    await pressButton(page, "흑백");
    await addPhoto(page, 2);
    await page.evaluate(() => { document.querySelector(".canvas-control-panel").scrollTop = 0; window.scrollTo(0, 0); });
    const spot = [left + width / 2, top + height / 2];
    if (!screen.isTouch) await page.mouse("mouseMoved", ...spot);
    const selected = await page.waitFor("사진을 고른 때의 [되돌리기]", readUndoRect);
    // 마우스가 올라가면 겹친 카드가 모두 4px 떠오르는 효과가 있어 그만큼은 봐줍니다
    assert.ok([left, top, width, height].every((value, index) => Math.abs(selected[index] - value) <= 4), `${selected} ≠ ${[left, top, width, height]}`);
    const readState = () => ({ filled: [...document.querySelectorAll('[aria-labelledby="slot-list-title"] button')].filter((button) => button.textContent.includes("바꾸기")).length, isGray: document.querySelector("[data-analytics-label='누르는 동안 원래 사진']").style.visibility !== "hidden" });
    const states = [];
    for (let count = 0; count < 3; count += 1) {
      await page.press(...spot);
      await new Promise((resolve) => { setTimeout(resolve, 60); }); // 쉬지 않고 누릅니다
      states.push(await page.evaluate(readState));
    }
    assert.deepEqual(states, [{ filled: 1, isGray: true }, { filled: 1, isGray: false }, { filled: 0, isGray: false }]);
  });
}

for (const [screen, frameName] of [[SCREENS[1], "달력"], [SCREENS[2], "달력"], [SCREENS[3], "9컷 세로 1"]]) {
  test(`${screen.name}(${screen.width}×${screen.height}) ${frameName}: 칸이 작으면 번호가 적힌 버튼 목록에서 골라 자리를 바꾼다`, { skip }, async () => {
    const page = await (frameName === "달력" ? openSmallCalendar(screen) : openEditor(screen, frameName));
    await addPhoto(page, 2);
    await addPhoto(page, 1);
    await pressButton(page, "자리 바꾸기");
    const readList = () => {
      const buttons = [...document.querySelectorAll('[aria-labelledby="slot-list-title"] button')];
      if (buttons[0].textContent !== "취소" || document.getAnimations().some((animation) => animation.transitionProperty)) return null;
      return {
        labels: buttons.slice(0, 3).map((button) => button.textContent),
        isTouchSized: buttons.every((button) => button.offsetWidth >= 44 && button.offsetHeight >= 44 && button.scrollWidth <= button.clientWidth),
        smallSlotButtons: [...document.querySelectorAll('.canvas-stage-area [data-swap-control] button')].length,
        numbers: [...document.querySelectorAll('.canvas-stage-area [data-swap-control] span')].slice(0, 3).map((item) => item.textContent),
        isOverflowing: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    };
    assert.deepEqual(await page.waitFor("칸 목록", readList), {
      labels: ["취소", "2번 칸과 바꾸기", "3번 칸으로 옮기기"], isTouchSized: true, smallSlotButtons: 0, numbers: ["1", "2", "3"], isOverflowing: false,
    });
    await pressButton(page, "3번 칸으로 옮기기");
    const waitForFilled = (label, expected) => page.waitFor(label, (filled) => {
      const labels = [...document.querySelectorAll('[aria-labelledby="slot-list-title"] button')].slice(0, 3).map((button) => button.textContent.includes("사진 바꾸기"));
      return JSON.stringify(labels) === JSON.stringify(filled);
    }, expected);
    await waitForFilled("3번 칸으로 옮겨짐", [false, true, true]);

    // 키보드: Enter로 시작하면 첫 칸 버튼에 초점이 가고, Tab으로 옮겨 Enter로 고릅니다
    await page.evaluate(() => { [...document.querySelectorAll("button")].find((item) => item.textContent.trim() === "자리 바꾸기").focus(); });
    await page.key("Enter");
    await page.waitFor("첫 칸 초점", () => document.activeElement.textContent === "1번 칸으로 옮기기");
    await page.key("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "2번 칸과 바꾸기");
    await page.key("Tab", { shift: true });
    await page.key("Enter");
    await waitForFilled("1번 칸으로 옮겨짐", [true, true, false]);

    await pressButton(page, "자리 바꾸기");
    await page.waitFor("칸 목록", readList);
    await pressButton(page, "취소");
    await page.waitFor("취소", () => !/칸 번호를 누르세요/.test(document.body.textContent));
    await waitForFilled("취소하면 그대로", [true, true, false]);
  });
}

test("다른 메뉴를 열거나 되돌리면 자리 바꾸기가 끝나고, 비교 안내와 겹치지 않는다", { skip }, async () => {
  const page = await openEditor(SCREENS[0]);
  await addPhoto(page, 2);
  await addPhoto(page, 1);
  await pressButton(page, "흑백");
  const startSwap = async () => {
    await pressButton(page, "자리 바꾸기");
    await page.waitFor("안내", hasGuide);
  };
  const waitForEnd = (label) => page.waitFor(label, () => !document.body.textContent.includes("칸을 누르세요") && !document.body.textContent.includes("바꾸기 취소"));

  await pressButton(page, COMPARE);
  await page.waitFor("비교 안내", () => document.body.textContent.includes("꾹 누르고 있는 동안"));
  await startSwap();
  assert.equal(await page.evaluate(() => document.body.textContent.includes("꾹 누르고 있는 동안")), false, "안내는 하나만 보인다");

  await pressButton(page, "글씨");
  await waitForEnd("메뉴를 열면 끝남");
  await pressButton(page, "글씨");
  await startSwap();
  await pressButton(page, UNDO);
  await waitForEnd("[되돌리기]를 누르면 끝남");
  await startSwap();
  await pressButton(page, REDO);
  await waitForEnd("[다시 살리기]를 누르면 끝남");

  await page.evaluate(() => { [...document.querySelectorAll("button")].find((item) => item.textContent.trim() === "자리 바꾸기").focus(); });
  await page.key("Enter");
  await page.waitFor("칸 초점", () => document.activeElement.getAttribute("aria-label") === "2번 칸 사진과 바꾸기");
  await page.key("z", { ctrl: true });
  await waitForEnd("Ctrl+Z로 되돌리면 끝남");
  assert.notEqual(await page.evaluate(() => document.activeElement.tagName), "BODY", "사라진 칸 버튼에 있던 초점");
});

for (const isKeyboard of [true, false]) {
  test(`자리 바꾸기 중에 ${isKeyboard ? "키보드로" : "눌러서"} 비교하면 자리 바꾸기가 끝나고 안내는 하나만 남는다(반대 순서도 같다)`, { skip }, async () => {
    const page = await openEditor(SCREENS[0]);
    await addPhoto(page, 2);
    await addPhoto(page, 1);
    await pressButton(page, "흑백");
    const readGuides = () => ({
      swap: document.body.textContent.includes("칸을 누르세요"),
      compare: document.body.textContent.includes("꾹 누르고 있는 동안"),
      slotButtons: document.querySelectorAll(".canvas-stage-area [data-swap-control] button").length,
    });
    await pressButton(page, "자리 바꾸기");
    await page.waitFor("자리 바꾸기 안내", hasGuide);
    if (isKeyboard) {
      await page.key("Tab", { shift: true });
      await page.key("Tab", { shift: true });
      assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), COMPARE);
      await page.key(" ");
    } else await pressButton(page, COMPARE);
    await page.waitFor("비교 안내", () => document.body.textContent.includes("꾹 누르고 있는 동안"));
    assert.deepEqual(await page.evaluate(readGuides), { swap: false, compare: true, slotButtons: 0 }, "자리 바꾸기 → 비교");
    if (isKeyboard) {
      assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), COMPARE, "초점은 비교 버튼에 남는다");
      await page.key("Tab");
      await page.key("Tab");
      await page.key("Enter");
    } else await pressButton(page, "자리 바꾸기");
    await page.waitFor("자리 바꾸기 안내", hasGuide);
    const { swap, compare, slotButtons } = await page.evaluate(readGuides);
    assert.deepEqual({ swap, compare }, { swap: true, compare: false }, "비교 → 자리 바꾸기");
    assert.ok(slotButtons > 0);
  });
}

for (const screen of [SCREENS[1], SCREENS[2]]) {
  test(`${screen.name}(${screen.width}×${screen.height}): 칸 목록 끝에서 Esc로 취소하면 초점이 돌아간 [자리 바꾸기]가 캔버스에 가려지지 않는다`, { skip }, async () => {
    const page = await openSmallCalendar(screen);
    await addPhoto(page, 1);
    await page.waitFor("[자리 바꾸기]", () => {
      const button = [...document.querySelectorAll("button")].find((item) => item.textContent.trim() === "자리 바꾸기");
      button?.focus();
      return Boolean(button);
    });
    await page.key("Enter");
    await page.waitFor("첫 칸 초점", () => document.activeElement.textContent === "2번 칸으로 옮기기");
    for (let count = 0; count < 4; count += 1) await page.key("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "6번 칸으로 옮기기");
    await page.key("Escape");
    const result = await page.evaluate(() => {
      const button = document.activeElement;
      const { left, top, width, height } = button.getBoundingClientRect();
      return { name: button.textContent.trim(), visible: [0.1, 0.5, 0.9].map((ratio) => button.contains(document.elementFromPoint(left + width / 2, top + height * ratio))) };
    });
    assert.deepEqual(result, { name: "자리 바꾸기", visible: [true, true, true] });
  });
}

test("자리 바꾸기 중에 연 글씨체 창에서는 Esc와 초점을 그 창이 맡는다", { skip }, async () => {
  const page = await openEditor(SCREENS[0]);
  await addPhoto(page, 1);
  await pressButton(page, "글씨");
  await pressButton(page, "사진 편집 펼치기");
  await pressButton(page, "자리 바꾸기");
  await page.waitFor("안내", hasGuide);
  const [x, y] = await page.waitFor("[글씨체]", () => {
    if (document.getAnimations().some((animation) => animation.transitionProperty)) return null;
    const { left, top, width, height } = document.querySelector('[data-analytics-label="글씨체 고르기"]').getBoundingClientRect();
    return [left + width / 2, top + height / 2];
  });
  await page.press(x, y);
  await page.waitFor("글씨체 창", () => Boolean(document.querySelector('[role="dialog"]')));
  assert.equal(await page.evaluate(hasGuide), false, "창을 열면 자리 바꾸기가 끝난다");
  await page.key("Escape");
  await page.waitFor("창이 닫힘", () => !document.querySelector('[role="dialog"]'));
  assert.notEqual(await page.evaluate(() => document.activeElement.textContent.trim()), "자리 바꾸기", "초점은 창이 돌려준 곳에 있다");
});

test("비교 버튼의 이름은 화면 글자이고, Ctrl+Z로 버튼이 사라지면 초점은 [되돌리기]로 간다", { skip }, async () => {
  const page = await openEditor(SCREENS[0]);
  await addPhoto(page, 1);
  await pressButton(page, "흑백");
  const button = await page.waitFor("비교 버튼", (name) => {
    const item = [...document.querySelectorAll("button")].find((candidate) => candidate.textContent.trim() === name);
    if (getComputedStyle(item).visibility !== "visible") return null;
    item.focus();
    return { label: item.getAttribute("aria-label"), description: document.getElementById(item.getAttribute("aria-describedby")).textContent, analytics: item.dataset.analyticsLabel };
  }, COMPARE);
  assert.deepEqual(button, { label: null, description: "누르고 있는 동안 고치기 전 사진이 보여요", analytics: "누르는 동안 원래 사진" });
  await page.key("z", { ctrl: true });
  await page.waitFor("[되돌리기] 초점", (name) => document.activeElement.textContent.trim() === name, UNDO);
});

// 글씨를 하나 넣고, 시계를 멈춰 '쉬지 않고 이어서 한 조작'으로 만듭니다.
const openWithText = async (text) => {
  const page = await openEditor(SCREENS[0]);
  await pressButton(page, "글씨");
  await page.waitFor("글씨 칸", () => { document.querySelector("textarea")?.focus(); return document.activeElement.tagName === "TEXTAREA"; });
  for (const letter of text) await page.key(letter);
  await pressButton(page, "글씨 넣기");
  await page.evaluate(() => new Promise((resolve) => { setTimeout(resolve, 700); })); // 넣은 글씨가 한 단계로 기록되기를 기다립니다
  await page.evaluate(() => { const now = Date.now(); Date.now = () => now; });
  return page;
};
// 저장 위치 창 대신 쓰고 버리는 파일을 줍니다. window.saveOutcome으로 다음 저장을 취소("cancel")하거나, 그림을 만들지 못해 실패("fail")하게 합니다.
const stubSave = () => {
  const stream = { write: async () => {}, close: async () => {}, abort: async () => {} };
  window.saveOutcome = "done";
  window.showSaveFilePicker = async ({ suggestedName }) => {
    if (window.saveOutcome === "cancel") throw new DOMException("취소", "AbortError");
    return { name: suggestedName, createWritable: async () => stream };
  };
  HTMLCanvasElement.prototype.toBlob = function toBlob(done, type) { setTimeout(() => done(window.saveOutcome === "fail" ? null : new Blob(["png"], { type })), 0); }; // 큰 그림을 압축하는 시간만 줄입니다
};
const waitForTextSize = (page, size) => page.waitFor(`글씨 크기 ${size}`, (expected) => document.querySelector('input[aria-label="글씨 크기"]')?.value === expected, String(size));

test("저장한 뒤에 바꾼 크기는 저장한 상태와 한 단계로 묶이지 않는다", { skip }, async () => {
  const page = await openWithText("a");
  await page.evaluate(stubSave);
  await pressButton(page, "글씨 크기 늘리기");
  await waitForTextSize(page, 20);
  await pressButton(page, "저장");
  await pressButton(page, "빈 칸 그대로 저장하기");
  await page.waitFor("저장 끝", () => [...document.querySelectorAll('[role="dialog"]')].some((dialog) => dialog.textContent.includes("저장했")));
  await pressButton(page, "닫기");
  await pressButton(page, "글씨 크기 늘리기");
  await waitForTextSize(page, 24);
  await pressButton(page, UNDO);
  await waitForTextSize(page, 20);
  await pressButton(page, REDO);
  await waitForTextSize(page, 24);
  await pressButton(page, UNDO);
  await waitForTextSize(page, 20);
  await pressButton(page, UNDO);
  await waitForTextSize(page, 16);
});

test("저장할 위치 고르기를 취소하면 저장한 것이 없으므로, 이어서 바꾼 크기는 한 단계다", { skip }, async () => {
  const page = await openWithText("a");
  await page.evaluate(() => { window.showSaveFilePicker = async () => { window.pickCount = 1; throw new DOMException("취소", "AbortError"); }; });
  await pressButton(page, "글씨 크기 늘리기");
  await waitForTextSize(page, 20);
  await pressButton(page, "저장");
  await pressButton(page, "빈 칸 그대로 저장하기");
  await page.waitFor("위치 고르기 취소", () => window.pickCount === 1);
  await pressButton(page, "글씨 크기 늘리기");
  await waitForTextSize(page, 24);
  await pressButton(page, UNDO);
  await waitForTextSize(page, 16);
  await pressButton(page, REDO);
  await waitForTextSize(page, 24);
});

test("쉬지 않고 두 줄을 써도 되돌리기 한 번에는 둘째 줄만 사라진다", { skip }, async () => {
  const page = await openWithText("a");
  await page.evaluate(() => { const input = document.querySelector("textarea"); input.focus(); input.setSelectionRange(input.value.length, input.value.length); });
  for (const letter of ["b", "Enter", "c", "d"]) await page.key(letter);
  const waitForText = (text) => page.waitFor(`글씨 ${JSON.stringify(text)}`, (expected) => document.querySelector("textarea").value === expected, text);
  await waitForText("ab\ncd");
  await pressButton(page, UNDO);
  await waitForText("ab");
  await pressButton(page, REDO);
  await waitForText("ab\ncd");
  await pressButton(page, UNDO);
  await pressButton(page, UNDO);
  await waitForText("a");
});

// 창을 닫으려 할 때 브라우저가 물을지. 앞 조작이 화면에 반영될 때까지 잠깐 둔 뒤 봅니다.
const assertLeaveWarning = async (page, expected, step) => {
  const isWarned = await page.evaluate(async () => {
    await new Promise((resolve) => { setTimeout(resolve, 250); });
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
  assert.equal(isWarned, expected, step);
};
const saveWithResult = async (page, outcome, resultText) => {
  await page.evaluate((nextOutcome) => { window.saveOutcome = nextOutcome; }, outcome);
  await pressButton(page, "저장");
  await pressButton(page, "빈 칸 그대로 저장하기");
  await page.waitFor(`저장 결과 "${resultText}"`, (text) => document.body.innerText.includes(text), resultText);
};
const saveAndClose = async (page) => {
  await saveWithResult(page, "done", "저장했어요");
  await pressButton(page, "닫기");
};

test("닫기 경고는 저장한 모습과 다를 때만 뜨고, 저장을 취소하거나 실패하면 앞서 저장한 모습을 기준으로 삼는다", { skip }, async () => {
  const page = await openWithText("a");
  await page.evaluate(stubSave);
  const resizeTo = async (size) => { await pressButton(page, "글씨 크기 늘리기"); await waitForTextSize(page, size); };
  const jumpTo = async (name, size) => { await pressButton(page, name); await waitForTextSize(page, size); };
  await assertLeaveWarning(page, true, "저장하기 전");
  await resizeTo(20);
  await saveAndClose(page);
  await assertLeaveWarning(page, false, "저장한 뒤");
  await resizeTo(24);
  await assertLeaveWarning(page, true, "저장한 뒤 고침");
  await jumpTo(UNDO, 20);
  await assertLeaveWarning(page, false, "저장한 모습으로 되돌림");
  await jumpTo(REDO, 24);
  await assertLeaveWarning(page, true, "다시 살림");

  await saveWithResult(page, "cancel", "저장을 취소했어요");
  await assertLeaveWarning(page, true, "저장 취소");
  await jumpTo(UNDO, 20);
  await assertLeaveWarning(page, false, "취소 뒤에도 앞서 저장한 모습이 기준");
  await jumpTo(REDO, 24);
  await saveWithResult(page, "fail", "저장하지 못했어요");
  await pressButton(page, "닫기");
  await assertLeaveWarning(page, true, "저장 실패");
  await jumpTo(UNDO, 20);
  await assertLeaveWarning(page, false, "실패 뒤에도 앞서 저장한 모습이 기준");
  await jumpTo(UNDO, 16);
  await assertLeaveWarning(page, true, "저장하기 전 모습은 저장한 것과 다름");
});

test("저장한 뒤 사진을 바꾸거나 자리만 바꿔도 닫기 경고가 켜지고, 되돌리면 꺼진다", { skip }, async () => {
  const page = await openEditor(SCREENS[0]);
  await page.evaluate(stubSave);
  await addPhoto(page, 1);
  await saveAndClose(page);
  await assertLeaveWarning(page, false, "저장한 뒤");

  await pressButton(page, "자리 바꾸기");
  await pressButton(page, "2번 칸으로 옮기기");
  await assertLeaveWarning(page, true, "자리만 바꿈");
  await pressButton(page, UNDO);
  await assertLeaveWarning(page, false, "자리를 되돌림");

  await page.waitFor("[1번 칸 사진 바꾸기]", clickButton, "1번 칸 사진 바꾸기"); // 되돌리면 고른 것이 풀립니다
  await page.setFile(SLOT_PHOTO_INPUT, PHOTO);
  await assertLeaveWarning(page, true, "사진만 바꿈");
  await pressButton(page, UNDO);
  await assertLeaveWarning(page, false, "사진을 되돌림");
});

test("휴대폰: 저장 화면을 열었다 닫기만 하면 저장한 것으로 치지 않고, [사진에 저장]을 누르면 그 모습이 기준이 된다", { skip }, async () => {
  const page = await openEditor({ ...SCREENS[1], userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36" });
  await page.evaluate(stubSave);
  await page.evaluate(() => { HTMLAnchorElement.prototype.click = () => {}; }); // 실제로 내려받지는 않습니다
  await addPhoto(page, 1);
  await saveWithResult(page, "done", "사진이 준비됐어요");
  await pressButton(page, "닫기");
  await assertLeaveWarning(page, true, "한 번도 저장하지 않고 닫음");

  await saveWithResult(page, "done", "사진이 준비됐어요");
  await pressButton(page, "사진에 저장");
  await assertLeaveWarning(page, false, "내려받음");
  await pressButton(page, "닫기");

  await pressButton(page, "흑백");
  await assertLeaveWarning(page, true, "저장한 뒤 고침");
  await saveWithResult(page, "done", "사진이 준비됐어요");
  await pressButton(page, "닫기");
  await assertLeaveWarning(page, true, "고친 뒤 저장 화면만 열었다 닫음");
  await pressButton(page, UNDO);
  await assertLeaveWarning(page, false, "앞서 저장한 모습으로 되돌림");
});

test("매장 PC: 처음 자동 튜토리얼은 3단계(1 / 3)로 뜨고, 왼쪽 [사용법]을 누르면 전체 10단계(1 / 10)가 열린다", { skip }, async () => {
  const { port } = server.httpServer.address();
  const page = await browser.openPage({ url: `http://127.0.0.1:${port}/?ga_debug=1`, width: 1920, height: 1080, isTouch: false });

  await page.waitFor("자동 3단계 튜토리얼", () => document.body.textContent.includes("1 / 3") && document.body.textContent.includes("① 틀·사진 넣기"));
  const step1State = await page.evaluate(() => ({
    highlighted: [...document.querySelectorAll(".tutorial-highlight")].map((el) => el.textContent.trim()),
    demoImgCount: document.querySelectorAll('[role="dialog"] img').length,
    hasLeftWord: (document.querySelector('[role="dialog"]')?.textContent ?? "").includes("왼쪽"),
  }));
  assert.deepEqual(step1State, { highlighted: ["프레임", "달력"], demoImgCount: 0, hasLeftWord: false });

  await pressButton(page, "다음 →");
  await page.waitFor("2 / 3", () => document.body.textContent.includes("2 / 3") && document.body.textContent.includes("② 글씨·보정·스티커"));
  const step2State = await page.evaluate(() => ({
    highlighted: [...document.querySelectorAll(".tutorial-highlight")].map((el) => el.textContent.trim()),
    demoImgCount: document.querySelectorAll('[role="dialog"] img').length,
    hasLeftWord: (document.querySelector('[role="dialog"]')?.textContent ?? "").includes("왼쪽"),
  }));
  assert.deepEqual(step2State, { highlighted: ["글씨", "스티커", "내 사진 스티커"], demoImgCount: 0, hasLeftWord: false });

  await pressButton(page, "다음 →");
  await page.waitFor("3 / 3", () => document.body.textContent.includes("3 / 3") && document.body.textContent.includes("③ 저장"));
  const step3HasLeft = await page.evaluate(() => (document.querySelector('[role="dialog"]')?.textContent ?? "").includes("왼쪽"));
  assert.equal(step3HasLeft, false, "3단계 안내에 데스크톱 전용 방향 표현('왼쪽')이 없어야 합니다");
  await pressButton(page, "시작하기");
  await page.waitFor("튜토리얼 닫힘", () => !document.body.textContent.includes("3 / 3"));

  await page.waitFor("[사용법] 열기", clickButton, "사용법");
  await page.waitFor("전체 10단계 튜토리얼", () => document.body.textContent.includes("1 / 10") && document.body.textContent.includes("① 프레임 고르기"));
  const fullState = await page.waitFor("전체 튜토리얼 시연 그림과 이벤트", () => {
    const img = document.querySelector('[role="dialog"] img');
    const openEvent = (window.dataLayer ?? []).find((item) => item[0] === "event" && item[1] === "tutorial_open");
    if (!img || !openEvent) return null;
    return { imgSrc: img.getAttribute("src"), tutorialMode: openEvent[2]?.tutorial_mode };
  });
  assert.match(fullState.imgSrc, /frames-demo/);
  assert.equal(fullState.tutorialMode, "full");
});

test("글씨 패널: [글씨 지우기]는 글씨를 골랐을 때만 보이고, 색 스와치와 꾹 누르기 연속 조절이 동작한다", { skip }, async () => {
  const page = await openEditor(SCREENS[0]);
  await pressButton(page, "글씨");

  const hasDeleteBefore = await page.evaluate(() => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "글씨 지우기"));
  assert.equal(hasDeleteBefore, false, "글씨를 고르기 전에는 [글씨 지우기]가 보이지 않아야 합니다");
  const insertRectBefore = await page.evaluate(() => {
    const btn = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "글씨 넣기");
    return { left: btn.offsetLeft, width: btn.offsetWidth };
  });

  await pressButton(page, "평생 함께 해♥");
  await pressButton(page, "글씨 넣기");
  await page.waitFor("[글씨 지우기] 나타남", () => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "글씨 지우기"));
  const doneRectAfter = await page.evaluate(() => {
    const btn = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "수정 끝");
    const addAnotherBtn = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "+ 새 글씨 하나 더");
    return btn && addAnotherBtn ? { left: btn.offsetLeft, width: btn.offsetWidth } : null;
  });
  assert.deepEqual(doneRectAfter, insertRectBefore, "글씨를 골라 [수정 끝]·[글씨 지우기]가 나타나도 주 버튼 위치·폭이 흔들리지 않아야 합니다");

  // 글씨 색 스와치 6종 + 직접 색 고르기 입력이 PC 패널에서 줄바꿈 없이 한 줄에 정렬된다
  const swatchRows = await page.evaluate(() => {
    const group = document.querySelector('[role="group"][aria-label="글씨 색"]');
    const tops = [...(group?.children ?? [])].map((el) => Math.round(el.getBoundingClientRect().top));
    return { count: tops.length, rows: new Set(tops).size };
  });
  assert.deepEqual(swatchRows, { count: 7, rows: 1 }, "글씨 색 스와치 6종과 컬러 피커가 한 줄에 들어와야 합니다");

  // 원클릭 색 스와치(레드)로 즉시 색 변경
  await pressButton(page, "레드");
  const fillAfterSwatch = await page.waitFor("글씨 색 반영", () => {
    const textNode = window.Konva.stages.at(-1)?.find("Text").find((node) => node.text().includes("평생 함께"));
    const colorInput = document.querySelector('input[aria-label="직접 글씨 색 고르기"]');
    return textNode?.fill()?.toLowerCase() === "#dc2626" && colorInput?.value?.toLowerCase() === "#dc2626"
      ? textNode.fill().toLowerCase()
      : null;
  });
  assert.equal(fillAfterSwatch, "#dc2626");

  // 꾹 누르기(550ms)로 글씨 크기가 여러 단계 연속 커지고, 손을 뗄 때 중복 증가하지 않음
  const sizeBefore = await page.evaluate(() => Number(document.querySelector('input[aria-label="글씨 크기"]').value));
  const plusRect = await page.evaluate(() => {
    const rect = document.querySelector('button[aria-label="글씨 크기 늘리기"]').getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, right: rect.right };
  });
  await page.mouse("mouseMoved", plusRect.x, plusRect.y);
  await page.mouse("mousePressed", plusRect.x, plusRect.y, true);
  await new Promise((resolve) => { setTimeout(resolve, 560); });
  await page.mouse("mouseReleased", plusRect.x, plusRect.y);
  const sizeAfterHold = await page.evaluate(() => Number(document.querySelector('input[aria-label="글씨 크기"]').value));
  assert.ok(sizeAfterHold >= sizeBefore + 8, `꾹 누르기로 여러 단계 커져야 합니다: before=${sizeBefore}, after=${sizeAfterHold}`);

  // 꾹 누르다 버튼 밖으로 포인터를 뺐다가 다시 버튼 위로 돌아와 떼어도 1회 중복 증가(+4 점프)가 없어야 함
  await page.mouse("mouseMoved", plusRect.x, plusRect.y);
  await page.mouse("mousePressed", plusRect.x, plusRect.y, true);
  await new Promise((resolve) => { setTimeout(resolve, 420); });
  await page.mouse("mouseMoved", plusRect.right + 80, plusRect.y, true);
  const sizeWhileOutside = await page.evaluate(() => Number(document.querySelector('input[aria-label="글씨 크기"]').value));
  await page.mouse("mouseMoved", plusRect.x, plusRect.y, true);
  await page.mouse("mouseReleased", plusRect.x, plusRect.y);
  const sizeAfterReenterRelease = await page.evaluate(() => Number(document.querySelector('input[aria-label="글씨 크기"]').value));
  assert.equal(sizeAfterReenterRelease, sizeWhileOutside, "버튼 밖 이탈 후 재진입해 뗄 때 click 중복 증가가 없어야 합니다");

  // 꾹 누르다 버튼 밖으로 포인터를 빼서 중단한 뒤에도, 다른 버튼의 첫 키보드 Enter가 삼켜지지 않아야 함
  await page.mouse("mouseMoved", plusRect.x, plusRect.y);
  await page.mouse("mousePressed", plusRect.x, plusRect.y, true);
  await new Promise((resolve) => { setTimeout(resolve, 420); });
  await page.mouse("mouseMoved", plusRect.right + 80, plusRect.y, true);
  await page.mouse("mouseReleased", plusRect.right + 80, plusRect.y);
  const sizeAfterDragOff = await page.evaluate(() => Number(document.querySelector('input[aria-label="글씨 크기"]').value));
  await page.evaluate(() => document.querySelector('button[aria-label="글씨 크기 줄이기"]')?.focus());
  await page.key("Enter");
  const sizeAfterKeyboardMinus = await page.evaluate(() => Number(document.querySelector('input[aria-label="글씨 크기"]').value));
  assert.equal(sizeAfterKeyboardMinus, sizeAfterDragOff - 4, "포인터 이탈 뒤 첫 키보드 Enter로 즉시 글씨 크기가 줄어야 합니다");

  // 글씨를 지우면 [글씨 지우기] 버튼이 다시 사라진다
  await pressButton(page, "글씨 지우기");
  await page.waitFor("[글씨 지우기] 사라짐", () => ![...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "글씨 지우기"));
});

test("스티커 패널: [고른 스티커 바꾸기]로 삭제 없이 바로 교체하고 [되돌리기]로 원래 스티커로 돌아간다", { skip }, async () => {
  const page = await openEditor(SCREENS[0]);
  await pressButton(page, "스티커");

  // 첫 스티커 붙이기
  const firstSrc = await page.waitFor("첫 스티커 붙이기", () => {
    const buttons = [...document.querySelectorAll('img[alt^="기본 스티커 스티커"]')].map((img) => ({ img, button: img.closest("button") })).filter(({ button }) => button && !button.disabled);
    if (buttons.length < 2) return null;
    buttons[0].button.click();
    return buttons[0].img.getAttribute("src");
  });
  await page.waitFor("[고른 스티커 바꾸기] 나타남", () => [...document.querySelectorAll("button")].some((b) => b.textContent.trim().includes("고른 스티커 바꾸기")));

  // 교체 모드 켜고 같은 스티커를 다시 누르면 불필요한 교체·되돌리기 단계가 생기지 않고, 다른 스티커를 누르면 바로 바뀐다
  await pressButton(page, "고른 스티커 바꾸기");
  await page.evaluate((sameSrc) => {
    const same = [...document.querySelectorAll('img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .find(({ img, button }) => button && !button.disabled && img.getAttribute("src") === sameSrc);
    same?.button.click();
  }, firstSrc);
  await new Promise((resolve) => { setTimeout(resolve, 150); });
  const secondSrc = await page.waitFor("둘째 스티커로 교체", (previousSrc) => {
    const next = [...document.querySelectorAll('img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .find(({ img, button }) => button && !button.disabled && img.getAttribute("src") !== previousSrc);
    if (!next) return null;
    next.button.click();
    return next.img.getAttribute("src");
  }, firstSrc);
  assert.notEqual(secondSrc, firstSrc);

  // 스티커는 1개 그대로 유지되고 그림만 둘째 스티커로 바뀜
  await page.waitFor("스티커 1개 교체 확인", (expectedSrc) => {
    const stage = window.Konva.stages.at(-1);
    const images = stage?.find("Image").filter((node) => node.image()?.src?.includes(expectedSrc)) ?? [];
    const stickerTransformers = stage?.find("Transformer") ?? [];
    return images.length === 1 && stickerTransformers.length === 1;
  }, secondSrc);

  // 되돌리기 한 번으로 첫 스티커 복원
  await pressButton(page, UNDO);
  await page.waitFor("첫 스티커 복원 확인", (expectedSrc) => {
    const stage = window.Konva.stages.at(-1);
    return (stage?.find("Image").filter((node) => node.image()?.src?.includes(expectedSrc)) ?? []).length === 1;
  }, firstSrc);

  // 키보드로 [이 스티커 지우기]를 누르면 버튼이 사라져도 포커스가 body로 빠지지 않고 스티커 패널 안에 남는다
  await page.waitFor("[이 스티커 지우기] 포커스", () => {
    const delBtn = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "이 스티커 지우기");
    if (!delBtn) return false;
    delBtn.focus();
    return document.activeElement === delBtn;
  });
  await page.key("Enter");
  await page.waitFor("[이 스티커 지우기] 사라짐", () => ![...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "이 스티커 지우기"));
  const activeTagAfterDelete = await page.evaluate(() => document.activeElement?.tagName ?? "");
  assert.notEqual(activeTagAfterDelete, "BODY", "키보드로 스티커를 지운 뒤 초점이 body로 빠지지 않아야 합니다");
});

test("달력 패널: 인기 디자인 TOP 4가 맨 앞에 오고 2027년 1월 달력이 기본으로 열린다", { skip }, async () => {
  const { port } = server.httpServer.address();
  const page = await browser.openPage({ url: `http://127.0.0.1:${port}/`, width: 1920, height: 1080, isTouch: false });
  await pressButton(page, "건너뛰기");
  await page.waitFor("[달력 만들기]", clickButton, "달력 만들기");

  const cardNames = await page.waitFor("달력 디자인 카드 9종", () => {
    const labels = [...document.querySelectorAll(".frame-gallery-card .label-text")].map((el) => el.textContent.trim());
    return labels.length === 9 ? labels : null;
  });
  assert.deepEqual(cardNames.slice(0, 4), ["크레용", "숲속 수채화", "모노크롬", "눈 내리는 마을"]);

  // 첫 카드(크레용)를 누르면 2027년 1–12월 달력이 열리고, 달력 패널을 다시 열었을 때 1–12월이 활성 상태다
  const firstCardThumb = await page.evaluate(() => document.querySelector(".frame-gallery-card img")?.getAttribute("src") ?? "");
  assert.match(firstCardThumb, /\/templates\/calendar\/2027\/4x6\/01-Crayon\.thumb\.webp$/);
  await page.evaluate(() => document.querySelector(".frame-gallery-card")?.click());
  await page.waitFor("편집 화면 진입", () => Boolean(document.querySelector('[aria-labelledby="slot-list-title"] button')));
  await page.waitFor("[달력] 다시 열기", clickButton, "달력");
  const activeRange = await page.waitFor("활성 월 범위 버튼", () => {
    const active = document.querySelector('[aria-label="월 범위"] button[aria-pressed="true"]');
    return active?.textContent.trim() ?? null;
  });
  assert.equal(activeRange, "1–12월");
});

for (const screen of [SCREENS[1], SCREENS[2]]) {
  test(`${screen.name}(${screen.width}×${screen.height}): 모바일 시트의 글씨 색 스와치·컬러 피커와 [고른 스티커 바꾸기]가 44px 터치 타깃을 지킨다`, { skip }, async () => {
    const page = await openEditor(screen);
    await page.waitFor("[글씨] 열기", clickButton, "글씨");
    const colorSizes = await page.waitFor("글씨 색 컨트롤 크기", () => {
      const group = document.querySelector('.app-mobile-sheet [role="group"][aria-label="글씨 색"]');
      if (!group || document.getAnimations().some((animation) => animation.transitionProperty)) return null;
      return [...group.children].map((el) => {
        const rect = el.getBoundingClientRect();
        return { width: Math.round(rect.width), height: Math.round(rect.height) };
      });
    });
    assert.equal(colorSizes.length, 7);
    for (const size of colorSizes) {
      assert.ok(size.width >= 44 && size.height >= 44, `글씨 색 컨트롤이 44px 미만입니다: ${JSON.stringify(size)}`);
    }

    await page.waitFor("시트 닫기", clickButton, "닫기");
    await page.waitFor("[스티커] 열기", clickButton, "스티커");
    const firstSrc = await page.waitFor("모바일 첫 스티커 붙이기", () => {
      const buttons = [...document.querySelectorAll('.app-mobile-sheet img[alt^="기본 스티커 스티커"]')]
        .map((img) => ({ img, button: img.closest("button") }))
        .filter(({ button }) => button && !button.disabled);
      if (buttons.length < 2) return null;
      buttons[0].button.click();
      return buttons[0].img.getAttribute("src");
    });
    await page.waitFor("시트 닫힘 대기", () => !document.querySelector(".app-mobile-sheet"));

    // 다시 스티커 시트를 열어 [고른 스티커 바꾸기] 높이가 44px 이상이고, 같은 스티커를 눌렀을 때 시트가 오닫힘하지 않는지 확인
    await page.waitFor("[스티커] 다시 열기", clickButton, "스티커");
    const replaceButtonHeight = await page.waitFor("[고른 스티커 바꾸기] 높이", () => {
      const btn = [...document.querySelectorAll(".app-mobile-sheet button")].find((b) => b.textContent.trim().includes("고른 스티커 바꾸기"));
      if (!btn || document.getAnimations().some((animation) => animation.transitionProperty)) return null;
      return Math.round(btn.getBoundingClientRect().height);
    });
    assert.ok(replaceButtonHeight >= 44, `[고른 스티커 바꾸기] 높이가 44px 미만입니다: ${replaceButtonHeight}`);

    await pressButton(page, "고른 스티커 바꾸기");
    await page.waitFor("모바일 교체 모드 켜짐", () => (
      [...document.querySelectorAll(".app-mobile-sheet button")].some((b) => b.textContent.trim().includes("고른 스티커 바꾸기") && b.getAttribute("aria-pressed") === "true")
    ));
    await page.evaluate((sameSrc) => {
      const same = [...document.querySelectorAll('.app-mobile-sheet img[alt^="기본 스티커 스티커"]')]
        .map((img) => ({ img, button: img.closest("button") }))
        .find(({ img, button }) => button && !button.disabled && img.getAttribute("src") === sameSrc);
      same?.button.click();
    }, firstSrc);
    await new Promise((resolve) => { setTimeout(resolve, 120); });
    const sheetStillOpen = await page.evaluate(() => Boolean(document.querySelector(".app-mobile-sheet")));
    assert.equal(sheetStillOpen, true, "모바일 교체 모드에서 같은 스티커를 눌렀을 때 시트가 닫히면 안 됩니다");
  });
}

test("스티커 교체 비동기 로딩 중 유령 Transformer 크래시가 없고, 삭제→되돌리기 시 구 교체 요청이 덮어쓰지 않으며, 실패 뒤 재시도할 수 있다", { skip }, async () => {
  const page = await openEditor(SCREENS[0]);
  await pressButton(page, "스티커");

  const [firstSrc, secondSrc] = await page.waitFor("스티커 목록 준비", () => {
    const buttons = [...document.querySelectorAll('img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .filter(({ button }) => button && !button.disabled);
    if (buttons.length < 2) return null;
    buttons[0].button.click();
    return [buttons[0].img.getAttribute("src"), buttons[1].img.getAttribute("src")];
  });
  await page.waitFor("첫 스티커 캔버스 반영", (expectedSrc) => {
    const stage = window.Konva.stages.at(-1);
    return (stage?.find("Image").filter((node) => node.image()?.src?.includes(expectedSrc)) ?? []).length === 1;
  }, firstSrc);

  await page.evaluate(() => {
    window.pageErrors = [];
    window.addEventListener("error", (event) => window.pageErrors.push(event.message));
  });

  // 1) 교체 대상 로딩 실패 시 기존 스티커가 유지되고(유령 Transformer 없음), 복구 후 다시 누르면 정상 교체된다
  await page.evaluate((blockedSrc) => {
    const NativeImage = window.Image;
    window.__blockedStickerSrc = blockedSrc;
    window.__failBlockedSticker = true;
    window.__deferBlockedSticker = false;
    window.__deferredResolvers = [];
    window.Image = function PatchedImage(...args) {
      const img = new NativeImage(...args);
      const srcDesc = Object.getOwnPropertyDescriptor(window.HTMLImageElement.prototype, "src");
      Object.defineProperty(img, "src", {
        configurable: true,
        get() { return srcDesc.get.call(this); },
        set(value) {
          const base = window.__blockedStickerSrc.replace(/\.[a-z]+$/i, "");
          if (String(value).includes(base)) {
            if (window.__failBlockedSticker) {
              setTimeout(() => img.onerror?.(new Event("error")), 10);
              return;
            }
            if (window.__deferBlockedSticker) {
              window.__deferredResolvers.push(() => srcDesc.set.call(img, value));
              return;
            }
          }
          srcDesc.set.call(this, value);
        },
      });
      return img;
    };
  }, secondSrc);

  await pressButton(page, "고른 스티커 바꾸기");
  await page.waitFor("교체 모드 켜짐(실패 시험)", () => (
    [...document.querySelectorAll("button")].some((b) => b.textContent.trim().includes("고른 스티커 바꾸기") && b.getAttribute("aria-pressed") === "true")
  ));
  await page.evaluate((targetSrc) => {
    const target = [...document.querySelectorAll('img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .find(({ img, button }) => button && !button.disabled && img.getAttribute("src") === targetSrc);
    target?.button.click();
  }, secondSrc);
  await new Promise((resolve) => { setTimeout(resolve, 120); });
  const stillFirstAfterFailure = await page.evaluate((expectedSrc) => {
    const stage = window.Konva.stages.at(-1);
    return (stage?.find("Image").filter((node) => node.image()?.src?.includes(expectedSrc)) ?? []).length;
  }, firstSrc);
  assert.equal(stillFirstAfterFailure, 1, "교체 이미지 로딩 실패 시 기존 작동 스티커를 유지해야 합니다");

  // 2) 비동기 교체 진행 중 삭제 → 되돌리기 후 늦게 도착한 구 교체 요청이 복원된 첫 스티커를 덮어쓰지 않는다
  await page.evaluate(() => {
    window.__failBlockedSticker = false;
    window.__deferBlockedSticker = true;
  });
  await page.evaluate((targetSrc) => {
    const target = [...document.querySelectorAll('img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .find(({ img, button }) => button && !button.disabled && img.getAttribute("src") === targetSrc);
    target?.button.click();
  }, secondSrc);
  await page.waitFor("지연 교체 요청 대기", () => window.__deferredResolvers.length > 0);
  await pressButton(page, "이 스티커 지우기");
  await page.waitFor("스티커 삭제 확인", () => (window.Konva.stages.at(-1)?.find("Transformer") ?? []).length === 0);
  await pressButton(page, UNDO);
  await page.waitFor("첫 스티커 복원", (expectedSrc) => {
    const stage = window.Konva.stages.at(-1);
    return (stage?.find("Image").filter((node) => node.image()?.src?.includes(expectedSrc)) ?? []).length === 1;
  }, firstSrc);

  // 구 교체 요청 완료 → 복원된 첫 스티커를 덮어쓰지 않아야 함
  await page.evaluate(() => {
    window.__deferBlockedSticker = false;
    window.__deferredResolvers.splice(0).forEach((fn) => fn());
  });
  await new Promise((resolve) => { setTimeout(resolve, 120); });
  const afterStaleResolve = await page.evaluate((expectedFirst, unexpectedSecond) => {
    const stage = window.Konva.stages.at(-1);
    const imgs = stage?.find("Image").map((n) => n.image()?.src ?? "") ?? [];
    return {
      hasFirst: imgs.some((src) => src.includes(expectedFirst)),
      hasSecond: imgs.some((src) => src.includes(unexpectedSecond)),
    };
  }, firstSrc, secondSrc);
  assert.deepEqual(afterStaleResolve, { hasFirst: true, hasSecond: false }, "삭제→되돌리기 뒤 구 교체 요청이 복원 스티커를 덮어쓰면 안 됩니다");

  // 3) 복구 후 재시도 교체: CanvasStage 이미지 로딩이 지연되는 동안 유령 Transformer가 남지 않고, 로딩 완료 후 정상 복구된다
  await page.waitFor("복원 스티커 다시 선택", () => {
    const stage = window.Konva.stages.at(-1);
    const imgNode = stage?.find("Image").find((node) => node.image()?.src?.includes("/stickers/"));
    if (!imgNode) return false;
    imgNode.fire("click");
    return true;
  });
  await page.waitFor("[고른 스티커 바꾸기] 재활성", () => [...document.querySelectorAll("button")].some((b) => b.textContent.trim().includes("고른 스티커 바꾸기")));
  await page.evaluate(() => {
    // 첫 Image 로드(App 치수 측정)는 통과시키고, 두 번째 Image 로드(CanvasStage 렌더 로딩)만 지연시킵니다.
    window.__deferOnSecondLoad = 0;
    const prevImage = window.Image;
    window.Image = function SecondDeferImage(...args) {
      const img = new prevImage(...args);
      const srcDesc = Object.getOwnPropertyDescriptor(window.HTMLImageElement.prototype, "src");
      Object.defineProperty(img, "src", {
        configurable: true,
        get() { return srcDesc.get.call(this); },
        set(value) {
          // 404 대체 확장자(.svg 등) 시도를 건너뛰고 실제 존재하는 자산 URL 기준으로 1차(App 치수)·2차(CanvasStage)를 구분합니다.
          if (String(value).endsWith(window.__blockedStickerSrc)) {
            window.__deferOnSecondLoad += 1;
            if (window.__deferOnSecondLoad === 2) {
              window.__deferredResolvers.push(() => srcDesc.set.call(img, value));
              return;
            }
          }
          srcDesc.set.call(this, value);
        },
      });
      return img;
    };
  });
  await pressButton(page, "고른 스티커 바꾸기");
  await page.waitFor("교체 모드 켜짐(실패 시험)", () => (
    [...document.querySelectorAll("button")].some((b) => b.textContent.trim().includes("고른 스티커 바꾸기") && b.getAttribute("aria-pressed") === "true")
  ));
  await page.evaluate((targetSrc) => {
    const target = [...document.querySelectorAll('img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .find(({ img, button }) => button && !button.disabled && img.getAttribute("src") === targetSrc);
    target?.button.click();
  }, secondSrc);
  await page.waitFor("CanvasStage 교체 로딩 중 유령 Transformer 없음", () => {
    if (window.__deferredResolvers.length === 0) return false;
    const stage = window.Konva.stages.at(-1);
    return (stage?.find("Transformer") ?? []).length === 0;
  });
  // 로딩 중 이전 손잡이 자리 위를 움직여도 유령 Transformer 크래시가 없어야 함(선택은 유지)
  const canvasCenter = await page.evaluate(() => {
    const rect = window.Konva.stages.at(-1).container().getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
  await page.mouse("mouseMoved", canvasCenter.x, canvasCenter.y);
  await page.mouse("mouseMoved", canvasCenter.x + 20, canvasCenter.y + 20);

  await page.evaluate(() => {
    window.__deferredResolvers.splice(0).forEach((fn) => fn());
  });
  await page.waitFor("복구 후 재시도 교체 성공 및 Transformer 자동 재부착", (expectedSrc) => {
    const stage = window.Konva.stages.at(-1);
    const matched = stage?.find("Image").filter((node) => node.image()?.src?.includes(expectedSrc)) ?? [];
    const transformers = stage?.find("Transformer") ?? [];
    return matched.length === 1 && transformers.length === 1 && transformers[0].nodes().length === 1;
  }, secondSrc);
  assert.deepEqual(await page.evaluate(() => window.pageErrors), []);
});

test("오프라인 삽입으로 실패한 스티커는 유령 Transformer를 만들지 않고, 네트워크 복구 뒤 [고른 스티커 바꾸기]로 같은 스티커를 재시도하면 복원된다", { skip }, async () => {
  const page = await openEditor(SCREENS[0]);
  await pressButton(page, "스티커");

  const firstSrc = await page.waitFor("첫 스티커 썸네일 준비", () => {
    const first = [...document.querySelectorAll('img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .find(({ button }) => button && !button.disabled);
    return first?.img.getAttribute("src") ?? null;
  });

  await page.evaluate((targetSrc) => {
    window.pageErrors = [];
    window.addEventListener("error", (event) => window.pageErrors.push(event.message));
    const NativeImage = window.Image;
    window.__retryBase = targetSrc.replace(/\.[a-z]+$/i, "");
    window.__failRetrySticker = true;
    window.Image = function RetryMockImage(...args) {
      const img = new NativeImage(...args);
      const srcDesc = Object.getOwnPropertyDescriptor(window.HTMLImageElement.prototype, "src");
      Object.defineProperty(img, "src", {
        configurable: true,
        get() { return srcDesc.get.call(this); },
        set(value) {
          if (window.__failRetrySticker && String(value).includes(window.__retryBase)) {
            setTimeout(() => img.onerror?.(new Event("error")), 10);
            return;
          }
          srcDesc.set.call(this, value);
        },
      });
      return img;
    };
  }, firstSrc);

  // 오프라인 상태에서 첫 스티커 삽입 → 실패하므로 유령 Transformer 없이 [고른 스티커 바꾸기]만 활성화됨
  await page.evaluate((targetSrc) => {
    const target = [...document.querySelectorAll('img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .find(({ img, button }) => button && !button.disabled && img.getAttribute("src") === targetSrc);
    target?.button.click();
  }, firstSrc);
  await page.waitFor("실패 스티커 선택 반영", () => (
    [...document.querySelectorAll("button")].some((b) => b.textContent.trim().includes("고른 스티커 바꾸기"))
  ));
  await new Promise((resolve) => { setTimeout(resolve, 150); });
  const failedState = await page.evaluate(() => ({
    transformers: (window.Konva.stages.at(-1)?.find("Transformer") ?? []).length,
    errors: window.pageErrors,
  }));
  assert.deepEqual(failedState, { transformers: 0, errors: [] });

  // 네트워크 복구 뒤 [고른 스티커 바꾸기]로 같은 스티커를 누르면 stickerReloadRequest로 복원됨
  await page.evaluate(() => { window.__failRetrySticker = false; });
  await pressButton(page, "고른 스티커 바꾸기");
  await page.waitFor("교체 모드 활성화", () => (
    [...document.querySelectorAll("button")].some((b) => b.textContent.trim().includes("고른 스티커 바꾸기") && b.getAttribute("aria-pressed") === "true")
  ));
  await page.evaluate((targetSrc) => {
    const target = [...document.querySelectorAll('img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .find(({ img, button }) => button && !button.disabled && img.getAttribute("src") === targetSrc);
    target?.button.click();
  }, firstSrc);
  await page.waitFor("실패 스티커 재시도 복원", (expectedSrc) => {
    const stage = window.Konva.stages.at(-1);
    const matched = stage?.find("Image").filter((node) => node.image()?.src?.includes(expectedSrc)) ?? [];
    const transformers = stage?.find("Transformer") ?? [];
    return matched.length === 1 && transformers.length === 1 && transformers[0].nodes().length === 1;
  }, firstSrc);
  assert.deepEqual(await page.evaluate(() => window.pageErrors), []);
});

test("모바일 스티커 교체 로딩 중 다른 시트([글씨])로 전환해도 늦게 끝난 교체가 새 시트를 닫지 않는다", { skip }, async () => {
  const page = await openEditor(SCREENS[1]);
  await page.waitFor("[스티커] 열기", clickButton, "스티커");
  const [firstSrc, secondSrc] = await page.waitFor("모바일 스티커 목록 준비", () => {
    const buttons = [...document.querySelectorAll('.app-mobile-sheet img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .filter(({ button }) => button && !button.disabled);
    if (buttons.length < 2) return null;
    buttons[0].button.click();
    return [buttons[0].img.getAttribute("src"), buttons[1].img.getAttribute("src")];
  });
  await page.waitFor("삽입 후 시트 닫힘", () => !document.querySelector(".app-mobile-sheet"));
  await page.waitFor("[스티커] 다시 열기", clickButton, "스티커");
  await pressButton(page, "고른 스티커 바꾸기");
  await page.waitFor("교체 모드 켜짐", () => (
    [...document.querySelectorAll(".app-mobile-sheet button")].some((b) => b.textContent.trim().includes("고른 스티커 바꾸기") && b.getAttribute("aria-pressed") === "true")
  ));

  // 둘째 스티커 치수 로딩을 지연시킨 채 교체를 시작하고, 그 사이 [글씨] 시트로 전환
  await page.evaluate((targetSrc) => {
    const NativeImage = window.Image;
    const base = targetSrc.replace(/\.[a-z]+$/i, "");
    window.__mobileDeferred = [];
    window.Image = function DeferredMobileImage(...args) {
      const img = new NativeImage(...args);
      const srcDesc = Object.getOwnPropertyDescriptor(window.HTMLImageElement.prototype, "src");
      Object.defineProperty(img, "src", {
        configurable: true,
        get() { return srcDesc.get.call(this); },
        set(value) {
          if (String(value).includes(base) && window.__mobileDeferred) {
            window.__mobileDeferred.push(() => srcDesc.set.call(img, value));
            return;
          }
          srcDesc.set.call(this, value);
        },
      });
      return img;
    };
    const target = [...document.querySelectorAll('.app-mobile-sheet img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .find(({ img, button }) => button && !button.disabled && img.getAttribute("src") === targetSrc);
    target?.button.click();
  }, secondSrc);
  await page.waitFor("지연 교체 요청 시작", () => window.__mobileDeferred.length > 0);
  await page.waitFor("스티커 시트 닫기", clickButton, "닫기");
  await page.waitFor("[글씨] 시트 열기", clickButton, "글씨");
  await page.waitFor("[글씨] 시트 열림 확인", () => Boolean(document.querySelector(".app-mobile-sheet textarea")));

  // 이제 지연된 교체 로딩을 끝내도 열려 있는 [글씨] 시트는 그대로 유지되어야 함
  await page.evaluate(() => {
    const pending = window.__mobileDeferred.splice(0);
    window.__mobileDeferred = null;
    pending.forEach((fn) => fn());
  });
  await new Promise((resolve) => { setTimeout(resolve, 200); });
  const textSheetStillOpen = await page.evaluate(() => Boolean(document.querySelector(".app-mobile-sheet textarea")));
  assert.equal(textSheetStillOpen, true, "스티커 교체가 늦게 완료돼도 사용자가 새로 연 [글씨] 시트를 닫으면 안 됩니다");
  assert.notEqual(firstSrc, secondSrc);
});

test("useHoldRepeat: 한 포인터로 꾹 누르는 중 다른 포인터가 버튼을 벗어나거나 취소돼도 연속 실행이 끊기지 않는다", { skip }, async () => {
  const page = await openEditor(SCREENS[0]);
  await pressButton(page, "글씨");
  const result = await page.evaluate(async () => {
    const plusBtn = document.querySelector('button[aria-label="글씨 크기 늘리기"]');
    const sizeInput = document.querySelector('input[aria-label="글씨 크기"]');
    const readSize = () => Number(sizeInput.value);

    plusBtn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 10, pointerType: "touch", button: 0, buttons: 1 }));
    await new Promise((resolve) => { setTimeout(resolve, 350); });
    const afterFirstTick = readSize();
    // 다른 손가락(pointerId: 11)의 pointerout·pointercancel은 무시되어야 함
    plusBtn.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerId: 11, pointerType: "touch", buttons: 1, relatedTarget: document.body }));
    plusBtn.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, pointerId: 11, pointerType: "touch" }));
    await new Promise((resolve) => { setTimeout(resolve, 220); });
    const afterOtherFinger = readSize();
    plusBtn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 10, pointerType: "touch", button: 0, buttons: 0 }));
    return { afterFirstTick, afterOtherFinger };
  });
  assert.ok(result.afterOtherFinger > result.afterFirstTick, `다른 포인터의 이탈/취소로 연속 실행이 중단됐습니다: ${JSON.stringify(result)}`);
});

for (const viewport of [
  { name: "Boothy 휴대폰 세로(390×844)", width: 390, height: 844 },
  { name: "Boothy 극단 낮은 가로(844×340)", width: 844, height: 340 },
]) {
  test(`${viewport.name}: 자동 3단계 튜토리얼이 모든 단계에서 다중 강조·화면 안 배치·강조 버튼 비가림을 지킨다`, { skip }, async () => {
    const { port } = server.httpServer.address();
    const launchContext = encodeURIComponent(JSON.stringify({ sessionId: "tut-mobile", hostOrigin: `http://127.0.0.1:${port}` }));
    const page = await browser.openPage({
      url: `http://127.0.0.1:${port}/?launchContext=${launchContext}`,
      width: viewport.width,
      height: viewport.height,
      isTouch: true,
    });
    await page.waitFor("자동 3단계 튜토리얼", () => document.body.textContent.includes("1 / 3"));

    const expectedHighlights = [
      ["프레임", "달력"],
      ["글씨", "스티커", "사진 스티커"],
      ["저장"],
    ];

    for (let stepIndex = 0; stepIndex < 3; stepIndex += 1) {
      await new Promise((resolve) => { setTimeout(resolve, 320); });
      const state = await page.evaluate(() => {
        const dialog = document.querySelector('[role="dialog"]');
        const dr = dialog.getBoundingClientRect();
        const highlighted = [...document.querySelectorAll(".tutorial-highlight")].map((el) => {
          const r = el.getBoundingClientRect();
          return { text: el.textContent.trim(), top: r.top, left: r.left, bottom: r.bottom, right: r.right };
        });
        const overlapsHighlight = highlighted.some((h) => !(dr.right <= h.left || dr.left >= h.right || dr.bottom <= h.top || dr.top >= h.bottom));
        return {
          highlighted: highlighted.map((h) => h.text),
          demoImgCount: dialog.querySelectorAll("img").length,
          hasLeftWord: dialog.textContent.includes("왼쪽"),
          outOfBounds: dr.top < 0 || dr.left < 0 || dr.bottom > window.innerHeight || dr.right > window.innerWidth,
          overlapsHighlight,
        };
      });
      assert.deepEqual(state, {
        highlighted: expectedHighlights[stepIndex],
        demoImgCount: 0,
        hasLeftWord: false,
        outOfBounds: false,
        overlapsHighlight: false,
      }, `단계 ${stepIndex + 1} 상태 불일치: ${JSON.stringify(state)}`);
      if (stepIndex < 2) await pressButton(page, "다음 →");
    }
  });
}

test("useHoldRepeat: 한 포인터로 꾹 누르는 중 다른 포인터의 pointerdown과 다른 버튼의 click이 와도 활성 hold와 종료 억제가 유지된다", { skip }, async () => {
  const page = await openEditor(SCREENS[0]);
  await pressButton(page, "글씨");
  const result = await page.evaluate(async () => {
    const plusBtn = document.querySelector('button[aria-label="글씨 크기 늘리기"]');
    const minusBtn = document.querySelector('button[aria-label="글씨 크기 줄이기"]');
    const sizeInput = document.querySelector('input[aria-label="글씨 크기"]');
    const readSize = () => Number(sizeInput.value);

    // 먼저 초기 크기를 올려 둔 뒤(− 버튼이 disabled가 아니게 함) 멀티포인터 시험을 시작합니다.
    plusBtn.click();
    plusBtn.click();
    await new Promise((resolve) => { setTimeout(resolve, 30); });
    const startSize = readSize();

    // 포인터 10이 + 버튼을 꾹 누르기 시작
    plusBtn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 10, pointerType: "touch", button: 0, buttons: 1 }));
    await new Promise((resolve) => { setTimeout(resolve, 350); });
    const afterFirstTick = readSize();

    // 다른 손가락(pointerId: 11)이 − 버튼을 누르고 떼며 click까지 발생시켜도 + hold는 살아 있어야 함
    minusBtn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 11, pointerType: "touch", button: 0, buttons: 1 }));
    plusBtn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 11, pointerType: "touch", button: 0, buttons: 1 }));
    minusBtn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 11, pointerType: "touch", button: 0, buttons: 0 }));
    minusBtn.click();
    const rightAfterOtherClick = readSize();

    // 포인터 10의 + 연속 반복이 계속 진행되어야 함
    await new Promise((resolve) => { setTimeout(resolve, 260); });
    const afterContinuedHold = readSize();

    // 포인터 10을 떼고 직후 합성 click이 도착해도 +가 중복 1회 더 증가하면 안 됨
    plusBtn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 10, pointerType: "touch", button: 0, buttons: 0 }));
    const atRelease = readSize();
    plusBtn.click();
    const afterSyntheticClick = readSize();
    return { startSize, afterFirstTick, rightAfterOtherClick, afterContinuedHold, atRelease, afterSyntheticClick };
  });

  assert.ok(result.afterFirstTick > result.startSize, `첫 틱이 동작해야 합니다: ${JSON.stringify(result)}`);
  assert.ok(result.afterContinuedHold > result.rightAfterOtherClick, `다른 포인터의 pointerdown·click 뒤에도 + hold가 계속 돌아야 합니다: ${JSON.stringify(result)}`);
  assert.equal(result.afterSyntheticClick, result.atRelease, `다른 버튼 click이 + 종료 뒤 중복 click 억제를 깨뜨리면 안 됩니다: ${JSON.stringify(result)}`);
});

test("스티커 비동기 교체 중 선택 해제·새 스티커 삽입·모바일 시트 닫기 후 재오픈 시 옛 교체가 덮어쓰거나 새 시트를 닫지 않는다", { skip }, async () => {
  // 1) 데스크톱: 선택 해제(handleSelect) 및 새 스티커 삽입(handleStickerInsert) 경합
  const desktopPage = await openEditor(SCREENS[0]);
  await pressButton(desktopPage, "스티커");
  const [firstSrc, secondSrc, thirdSrc] = await desktopPage.waitFor("스티커 3종 준비", () => {
    const buttons = [...document.querySelectorAll('img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .filter(({ button }) => button && !button.disabled);
    if (buttons.length < 3) return null;
    buttons[0].button.click();
    return [buttons[0].img.getAttribute("src"), buttons[1].img.getAttribute("src"), buttons[2].img.getAttribute("src")];
  });
  await desktopPage.waitFor("첫 스티커 반영", (expectedSrc) => (
    (window.Konva.stages.at(-1)?.find("Image").filter((node) => node.image()?.src?.includes(expectedSrc)) ?? []).length === 1
  ), firstSrc);

  await desktopPage.evaluate((blockedSrc) => {
    const NativeImage = window.Image;
    window.__raceBlockedBase = blockedSrc.replace(/\.[a-z]+$/i, "");
    window.__raceDeferred = [];
    window.Image = function RaceDeferredImage(...args) {
      const img = new NativeImage(...args);
      const srcDesc = Object.getOwnPropertyDescriptor(window.HTMLImageElement.prototype, "src");
      Object.defineProperty(img, "src", {
        configurable: true,
        get() { return srcDesc.get.call(this); },
        set(value) {
          if (String(value).includes(window.__raceBlockedBase) && window.__raceDeferred) {
            window.__raceDeferred.push(() => srcDesc.set.call(img, value));
            return;
          }
          srcDesc.set.call(this, value);
        },
      });
      return img;
    };
  }, secondSrc);

  // 1-a) 교체 시작 → 캔버스 배경 클릭(선택 해제) → 지연 로딩 완료: 미선택 옛 스티커를 덮어쓰지 않아야 함
  await pressButton(desktopPage, "고른 스티커 바꾸기");
  await desktopPage.evaluate((targetSrc) => {
    const target = [...document.querySelectorAll('img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .find(({ img, button }) => button && !button.disabled && img.getAttribute("src") === targetSrc);
    target?.button.click();
  }, secondSrc);
  await desktopPage.waitFor("선택 해제 전 지연 교체 대기", () => window.__raceDeferred.length > 0);
  await desktopPage.evaluate(() => {
    const stage = window.Konva.stages.at(-1);
    stage.fire("click", { target: stage });
  });
  await desktopPage.waitFor("스티커 선택 해제 확인", () => (window.Konva.stages.at(-1)?.find("Transformer") ?? []).length === 0);
  await desktopPage.evaluate(() => { window.__raceDeferred.splice(0).forEach((fn) => fn()); });
  await new Promise((resolve) => { setTimeout(resolve, 150); });
  const afterDeselect = await desktopPage.evaluate((expectedFirst, unexpectedSecond) => {
    const srcs = window.Konva.stages.at(-1)?.find("Image").map((n) => n.image()?.src ?? "") ?? [];
    return {
      hasFirst: srcs.some((src) => src.includes(expectedFirst)),
      hasSecond: srcs.some((src) => src.includes(unexpectedSecond)),
    };
  }, firstSrc, secondSrc);
  assert.deepEqual(afterDeselect, { hasFirst: true, hasSecond: false }, "선택 해제 뒤 도착한 교체 요청이 미선택 스티커를 덮어쓰면 안 됩니다");

  // 1-b) 다시 선택 → 교체 시작 → 교체 모드 끄고 새 스티커 삽입(handleStickerInsert) → 지연 로딩 완료: 첫 스티커는 유지되고 둘째가 덮어쓰지 않음
  await desktopPage.waitFor("첫 스티커 재선택", () => {
    const imgNode = window.Konva.stages.at(-1)?.find("Image").find((node) => node.image()?.src?.includes("/stickers/"));
    if (!imgNode) return false;
    imgNode.fire("click");
    return true;
  });
  await desktopPage.waitFor("[고른 스티커 바꾸기] 표시", () => (
    [...document.querySelectorAll("button")].some((b) => b.textContent.trim().includes("고른 스티커 바꾸기"))
  ));
  await pressButton(desktopPage, "고른 스티커 바꾸기");
  await desktopPage.evaluate((targetSrc) => {
    const target = [...document.querySelectorAll('img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .find(({ img, button }) => button && !button.disabled && img.getAttribute("src") === targetSrc);
    target?.button.click();
  }, secondSrc);
  await desktopPage.waitFor("삽입 전 지연 교체 대기", () => window.__raceDeferred.length > 0);
  // 교체 모드를 끄고 세 번째 스티커를 새로 삽입합니다(활성화 상태라 버튼 글자가 "✓ 고른 스티커 바꾸기").
  await pressButton(desktopPage, "✓ 고른 스티커 바꾸기");
  await desktopPage.waitFor("교체 모드 해제 확인", () => (
    [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "고른 스티커 바꾸기" && b.getAttribute("aria-pressed") === "false")
  ));
  await desktopPage.evaluate((targetSrc) => {
    const target = [...document.querySelectorAll('img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .find(({ img, button }) => button && !button.disabled && img.getAttribute("src") === targetSrc);
    target?.button.click();
  }, thirdSrc);
  await desktopPage.waitFor("세 번째 스티커 삽입 반영", (expectedThird) => (
    (window.Konva.stages.at(-1)?.find("Image").filter((node) => node.image()?.src?.includes(expectedThird)) ?? []).length === 1
  ), thirdSrc);
  await desktopPage.evaluate(() => {
    const pending = window.__raceDeferred.splice(0);
    window.__raceDeferred = null;
    pending.forEach((fn) => fn());
  });
  await new Promise((resolve) => { setTimeout(resolve, 150); });
  const afterInsertRace = await desktopPage.evaluate((expectedFirst, unexpectedSecond, expectedThird) => {
    const srcs = window.Konva.stages.at(-1)?.find("Image").map((n) => n.image()?.src ?? "") ?? [];
    return {
      hasFirst: srcs.some((src) => src.includes(expectedFirst)),
      hasSecond: srcs.some((src) => src.includes(unexpectedSecond)),
      hasThird: srcs.some((src) => src.includes(expectedThird)),
    };
  }, firstSrc, secondSrc, thirdSrc);
  assert.deepEqual(afterInsertRace, { hasFirst: true, hasSecond: false, hasThird: true }, "handleStickerInsert 뒤 도착한 옛 교체 요청이 이전 스티커를 덮어쓰면 안 됩니다");

  // 2) 모바일: 스티커 교체 대기 중 [스티커] 시트 닫기 → 즉시 [스티커] 시트 재오픈 → 지연 로딩 완료 시 새로 연 시트가 오닫힘하지 않음
  const mobilePage = await openEditor(SCREENS[1]);
  await mobilePage.waitFor("[스티커] 열기", clickButton, "스티커");
  const [mFirstSrc, mSecondSrc] = await mobilePage.waitFor("모바일 스티커 2종 준비", () => {
    const buttons = [...document.querySelectorAll('.app-mobile-sheet img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .filter(({ button }) => button && !button.disabled);
    if (buttons.length < 2) return null;
    buttons[0].button.click();
    return [buttons[0].img.getAttribute("src"), buttons[1].img.getAttribute("src")];
  });
  await mobilePage.waitFor("삽입 후 시트 닫힘", () => !document.querySelector(".app-mobile-sheet"));
  await mobilePage.waitFor("[스티커] 다시 열기", clickButton, "스티커");
  await pressButton(mobilePage, "고른 스티커 바꾸기");
  await mobilePage.evaluate((targetSrc) => {
    const NativeImage = window.Image;
    const base = targetSrc.replace(/\.[a-z]+$/i, "");
    window.__reopenDeferred = [];
    window.Image = function ReopenDeferredImage(...args) {
      const img = new NativeImage(...args);
      const srcDesc = Object.getOwnPropertyDescriptor(window.HTMLImageElement.prototype, "src");
      Object.defineProperty(img, "src", {
        configurable: true,
        get() { return srcDesc.get.call(this); },
        set(value) {
          if (String(value).includes(base) && window.__reopenDeferred) {
            window.__reopenDeferred.push(() => srcDesc.set.call(img, value));
            return;
          }
          srcDesc.set.call(this, value);
        },
      });
      return img;
    };
    const target = [...document.querySelectorAll('.app-mobile-sheet img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .find(({ img, button }) => button && !button.disabled && img.getAttribute("src") === targetSrc);
    target?.button.click();
  }, mSecondSrc);
  await mobilePage.waitFor("모바일 지연 교체 시작", () => window.__reopenDeferred.length > 0);
  await mobilePage.waitFor("스티커 시트 닫기", clickButton, "닫기");
  await mobilePage.waitFor("시트 닫힘 확인", () => !document.querySelector(".app-mobile-sheet"));
  await mobilePage.waitFor("[스티커] 시트 재오픈", clickButton, "스티커");
  await mobilePage.waitFor("재오픈 시트 확인", () => Boolean(document.querySelector('.app-mobile-sheet [aria-label="스티커 종류"]')));

  await mobilePage.evaluate(() => {
    const pending = window.__reopenDeferred.splice(0);
    window.__reopenDeferred = null;
    pending.forEach((fn) => fn());
  });
  await new Promise((resolve) => { setTimeout(resolve, 200); });
  const mobileAfterReopen = await mobilePage.evaluate((expectedFirst, unexpectedSecond) => {
    const srcs = window.Konva.stages.at(-1)?.find("Image").map((n) => n.image()?.src ?? "") ?? [];
    return {
      stickerSheetStillOpen: Boolean(document.querySelector('.app-mobile-sheet [aria-label="스티커 종류"]')),
      hasFirst: srcs.some((src) => src.includes(expectedFirst)),
      hasSecond: srcs.some((src) => src.includes(unexpectedSecond)),
    };
  }, mFirstSrc, mSecondSrc);
  assert.deepEqual(mobileAfterReopen, { stickerSheetStillOpen: true, hasFirst: true, hasSecond: false }, "시트를 닫고 다시 연 뒤 옛 교체가 스티커를 덮어쓰거나 새 [스티커] 시트를 닫으면 안 됩니다");
});

for (const viewport of [
  { name: "데스크톱 FHD(1920×1080)", width: 1920, height: 1080 },
  { name: "데스크톱 HD(1280×720)", width: 1280, height: 720 },
]) {
  test(`${viewport.name}: quick(3단계)·full(10단계) 튜토리얼 말풍선과 화살표가 왼쪽 레일·강조 버튼과 겹치지 않고, 가로 전용 리사이즈에도 갱신된다`, { skip }, async () => {
    const { port } = server.httpServer.address();
    const page = await browser.openPage({ url: `http://127.0.0.1:${port}/`, width: viewport.width, height: viewport.height, isTouch: false });

    const assertNoOverlap = async (label) => {
      await new Promise((resolve) => { setTimeout(resolve, 320); });
      const metrics = await page.evaluate(() => {
        const dialog = document.querySelector('[role="dialog"]');
        const dr = dialog.getBoundingClientRect();
        const rail = document.querySelector('aside[data-analytics-area="왼쪽 메뉴"]');
        const railRect = rail ? rail.getBoundingClientRect() : null;
        // 말풍선 바깥으로 뻗는 왼쪽 화살표(left: -11px)까지 포함해 겹침 여부를 확인합니다.
        const arrowLeft = dr.left - 8;
        const highlighted = [...document.querySelectorAll(".tutorial-highlight")].map((el) => {
          const r = el.getBoundingClientRect();
          return { text: el.textContent.trim(), top: r.top, left: r.left, bottom: r.bottom, right: r.right };
        });
        const overlapsHighlight = highlighted.some((h) => !(dr.right <= h.left || arrowLeft >= h.right || dr.bottom <= h.top || dr.top >= h.bottom));
        const isRailTarget = highlighted.length > 0 && rail && highlighted.every((h) => h.right <= railRect.right);
        const overlapsRail = Boolean(isRailTarget && railRect && arrowLeft < railRect.right);
        return {
          title: document.getElementById("tutorial-title")?.textContent ?? "",
          left: Math.round(dr.left),
          arrowLeft: Math.round(arrowLeft),
          railRight: railRect ? Math.round(railRect.right) : null,
          outOfBounds: dr.top < 0 || dr.left < 0 || dr.bottom > window.innerHeight || dr.right > window.innerWidth,
          overlapsHighlight,
          overlapsRail,
        };
      });
      assert.equal(metrics.outOfBounds, false, `${label}: 화면 밖 이탈 ${JSON.stringify(metrics)}`);
      assert.equal(metrics.overlapsHighlight, false, `${label}: 강조 버튼과 겹침 ${JSON.stringify(metrics)}`);
      assert.equal(metrics.overlapsRail, false, `${label}: 왼쪽 레일과 겹침 ${JSON.stringify(metrics)}`);
      return metrics;
    };

    // 1) quick 3단계 전 단계 검증
    await page.waitFor("quick 1 / 3", () => document.body.textContent.includes("1 / 3"));
    for (let stepIndex = 0; stepIndex < 3; stepIndex += 1) {
      await assertNoOverlap(`quick ${stepIndex + 1}/3`);
      await pressButton(page, stepIndex === 2 ? "시작하기" : "다음 →");
    }
    await page.waitFor("quick 닫힘", () => !document.querySelector('[role="dialog"]'));

    // 2) full 10단계 전 단계 검증(첫 화면: 6~9단계는 가운데 배치이므로 가로 전용 리사이즈 검증도 함께 수행)
    await page.waitFor("[사용법] 열기", clickButton, "사용법");
    await page.waitFor("full 1 / 10", () => document.body.textContent.includes("1 / 10"));
    for (let stepIndex = 0; stepIndex < 10; stepIndex += 1) {
      const metrics = await assertNoOverlap(`full ${stepIndex + 1}/10`);
      if (stepIndex === 5) {
        // 6단계(가운데 배치)에서 높이는 그대로 두고 가로 폭만 줄였을 때 말풍선 left가 즉시 다시 계산되어야 합니다(Low #10).
        const narrowedWidth = viewport.width - 200;
        await page.resize(narrowedWidth, viewport.height);
        const movedLeft = await page.waitFor("가로 전용 리사이즈 말풍선 이동", (prevLeft) => {
          const left = Math.round(document.querySelector('[role="dialog"]').getBoundingClientRect().left);
          return left !== prevLeft ? left : null;
        }, metrics.left);
        assert.equal(movedLeft, Math.round((narrowedWidth - 224) / 2), "가로 전용 리사이즈 뒤 가운데 말풍선 left가 갱신되어야 합니다");
        await page.resize(viewport.width, viewport.height);
        await page.waitFor("원래 폭 복귀", (expectedLeft) => (
          Math.round(document.querySelector('[role="dialog"]').getBoundingClientRect().left) === expectedLeft
        ), metrics.left);
      }
      await pressButton(page, stepIndex === 9 ? "시작하기" : "다음 →");
    }
  });
}

for (const screen of [SCREENS[1], SCREENS[2]]) {
  test(`${screen.name}(${screen.width}×${screen.height}): 모바일 시트 글씨 [자세히] 구획 버튼과 각도 입력이 모두 44px 규칙을 지킨다`, { skip }, async () => {
    const page = await openEditor(screen);
    await page.waitFor("[글씨] 열기", clickButton, "글씨");
    await pressButton(page, "평생 함께 해♥");
    await pressButton(page, "글씨 넣기");
    await page.waitFor("[자세히] 열기", clickButton, "자세히");

    const heights = await page.waitFor("[자세히] 구획 컨트롤 높이", () => {
      const sheet = document.querySelector(".app-mobile-sheet");
      if (!sheet || document.getAnimations().some((animation) => animation.transitionProperty)) return null;
      const angleInput = sheet.querySelector('input[type="number"][step="1"]');
      if (!angleInput) return null;
      const detailLabels = [
        "접기", "왼쪽 맞춤", "가운데 맞춤", "오른쪽 맞춤",
        "위로 옮기기", "아래로 옮기기", "왼쪽으로 옮기기", "오른쪽으로 옮기기",
        "왼쪽으로 기울이기", "오른쪽으로 기울이기", "작게 하기", "크게 하기",
      ];
      const buttons = detailLabels.map((label) => {
        const button = [...sheet.querySelectorAll("button")].find((el) => (el.getAttribute("aria-label") ?? el.textContent).trim() === label);
        return { label, height: button ? Math.round(button.getBoundingClientRect().height) : 0 };
      });
      return {
        buttons,
        angleInputHeight: Math.round(angleInput.getBoundingClientRect().height),
      };
    });

    for (const item of heights.buttons) {
      assert.ok(item.height >= 44, `${screen.name} [${item.label}] 높이가 44px 미만입니다: ${item.height}`);
    }
    assert.ok(heights.angleInputHeight >= 44, `${screen.name} 글씨 각도 입력 높이가 44px 미만입니다: ${heights.angleInputHeight}`);
  });
}

test("데스크톱(1920×1080): 글씨 [자세히] 구획 버튼은 기존 32px 컴팩트 높이를 유지한다", { skip }, async () => {
  const page = await openEditor(SCREENS[0]);
  await pressButton(page, "글씨");
  await pressButton(page, "평생 함께 해♥");
  await pressButton(page, "글씨 넣기");
  await pressButton(page, "자세히");

  const desktopHeights = await page.waitFor("데스크톱 [자세히] 버튼 높이", () => {
    const collapseBtn = [...document.querySelectorAll("button")].find((el) => el.textContent.trim() === "접기");
    const moveBtn = [...document.querySelectorAll("button")].find((el) => el.textContent.trim() === "위로 옮기기");
    if (!collapseBtn || !moveBtn) return null;
    return {
      collapse: Math.round(collapseBtn.getBoundingClientRect().height),
      move: Math.round(moveBtn.getBoundingClientRect().height),
    };
  });
  assert.equal(desktopHeights.collapse, 32);
  assert.equal(desktopHeights.move, 32);
});

test("useHoldRepeat: pointerId 없는 합성 click(Safari MouseEvent)이 같은 버튼 hold 중에 도착해도 반복·억제가 깨지지 않고, 다른 버튼 시작 뒤에도 직전 버튼 지연 click이 억제된다", { skip }, async () => {
  const page = await openEditor(SCREENS[0]);
  await pressButton(page, "글씨");
  const result = await page.evaluate(async () => {
    const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
    const plusBtn = document.querySelector('button[aria-label="글씨 크기 늘리기"]');
    const minusBtn = document.querySelector('button[aria-label="글씨 크기 줄이기"]');
    const sizeInput = document.querySelector('input[aria-label="글씨 크기"]');
    const readSize = () => Number(sizeInput.value);

    plusBtn.click();
    plusBtn.click();
    plusBtn.click();
    await wait(50);
    const startSize = readSize();

    // 1) 포인터 10이 + hold 중 같은 + 버튼에 pointerId 없는 MouseEvent click(Safari·키보드)이 도착해도 hold와 종료 억제가 유지되어야 함
    plusBtn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 10, pointerType: "touch", button: 0, buttons: 1 }));
    await wait(340);
    const afterFirstTick = readSize();

    plusBtn.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    await wait(30);
    const rightAfterSameButtonMouseClick = readSize();

    await wait(300);
    const afterContinuedHold = readSize();

    plusBtn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 10, pointerType: "touch", button: 0, buttons: 0 }));
    await wait(30);
    const atRelease = readSize();
    plusBtn.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    await wait(30);
    const afterTrailingClick = readSize();

    // 2) − hold 종료 직후 + hold를 바로 시작해도 −의 지연 합성 click은 여전히 억제되어야 함
    minusBtn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 20, pointerType: "touch", button: 0, buttons: 1 }));
    await wait(340);
    minusBtn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 20, pointerType: "touch", button: 0, buttons: 0 }));
    await wait(30);
    const afterMinusRelease = readSize();

    plusBtn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 21, pointerType: "touch", button: 0, buttons: 1 }));
    await wait(20);
    minusBtn.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    await wait(30);
    const afterDelayedMinusClick = readSize();
    plusBtn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 21, pointerType: "touch", button: 0, buttons: 0 }));

    return {
      startSize,
      afterFirstTick,
      rightAfterSameButtonMouseClick,
      afterContinuedHold,
      atRelease,
      afterTrailingClick,
      afterMinusRelease,
      afterDelayedMinusClick,
    };
  });

  assert.ok(result.afterFirstTick > result.startSize, `첫 틱이 동작해야 합니다: ${JSON.stringify(result)}`);
  assert.ok(
    result.afterContinuedHold > result.rightAfterSameButtonMouseClick,
    `pointerId 없는 같은 버튼 click 뒤에도 활성 hold가 끊기지 않고 계속 돌아야 합니다: ${JSON.stringify(result)}`,
  );
  assert.equal(
    result.afterTrailingClick,
    result.atRelease,
    `같은 버튼 MouseEvent 뒤 종료 시에도 중복 합성 click이 억제되어야 합니다: ${JSON.stringify(result)}`,
  );
  assert.equal(
    result.afterDelayedMinusClick,
    result.afterMinusRelease,
    `다른 버튼(+) hold를 바로 시작해도 직전 버튼(−)의 지연 합성 click이 억제되어야 합니다: ${JSON.stringify(result)}`,
  );
});

test("데스크톱 스티커 비동기 교체 중 [고른 스티커 바꾸기] 끄기·갤러리 이동·패널 전환 시 옛 교체가 취소되어 덮어쓰거나 화면을 빼앗지 않는다", { skip }, async () => {
  const page = await openEditor(SCREENS[0]);
  await pressButton(page, "스티커");
  const [firstSrc, secondSrc] = await page.waitFor("스티커 2종 준비", () => {
    const buttons = [...document.querySelectorAll('img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .filter(({ button }) => button && !button.disabled);
    if (buttons.length < 2) return null;
    buttons[0].button.click();
    return [buttons[0].img.getAttribute("src"), buttons[1].img.getAttribute("src")];
  });
  await page.waitFor("첫 스티커 반영", (expectedSrc) => (
    (window.Konva.stages.at(-1)?.find("Image").filter((node) => node.image()?.src?.includes(expectedSrc)) ?? []).length === 1
  ), firstSrc);

  await page.evaluate((blockedSrc) => {
    const NativeImage = window.Image;
    const blockedBase = blockedSrc.replace(/\.[a-z]+$/i, "");
    window.__desktopRaceDeferred = [];
    window.Image = function DesktopRaceDeferredImage(...args) {
      const img = new NativeImage(...args);
      const srcDesc = Object.getOwnPropertyDescriptor(window.HTMLImageElement.prototype, "src");
      Object.defineProperty(img, "src", {
        configurable: true,
        get() { return srcDesc.get.call(this); },
        set(value) {
          if (String(value).includes(blockedBase) && window.__desktopRaceDeferred) {
            window.__desktopRaceDeferred.push(() => srcDesc.set.call(img, value));
            return;
          }
          srcDesc.set.call(this, value);
        },
      });
      return img;
    };
  }, secondSrc);

  const triggerSecondSticker = async () => {
    await page.evaluate((targetSrc) => {
      const target = [...document.querySelectorAll('img[alt^="기본 스티커 스티커"]')]
        .map((img) => ({ img, button: img.closest("button") }))
        .find(({ img, button }) => button && !button.disabled && img.getAttribute("src") === targetSrc);
      target?.button.click();
    }, secondSrc);
    await page.waitFor("지연 교체 요청 대기", () => window.__desktopRaceDeferred.length > 0);
  };

  // 1) [고른 스티커 바꾸기] 토글 OFF만 눌러도 진행 중이던 교체가 취소되어야 함
  await pressButton(page, "고른 스티커 바꾸기");
  await triggerSecondSticker();
  await pressButton(page, "✓ 고른 스티커 바꾸기");
  await page.evaluate(() => { window.__desktopRaceDeferred.splice(0).forEach((fn) => fn()); });
  await new Promise((resolve) => { setTimeout(resolve, 150); });
  const afterToggleOff = await page.evaluate((expectedFirst, unexpectedSecond) => {
    const srcs = window.Konva.stages.at(-1)?.find("Image").map((n) => n.image()?.src ?? "") ?? [];
    return { hasFirst: srcs.some((s) => s.includes(expectedFirst)), hasSecond: srcs.some((s) => s.includes(unexpectedSecond)) };
  }, firstSrc, secondSrc);
  assert.deepEqual(afterToggleOff, { hasFirst: true, hasSecond: false }, "바꾸기 토글을 끄면 대기 중인 교체가 취소되어야 합니다");

  // 2) 데스크톱 [스티커] 패널을 닫거나 다른 패널로 전환해도 대기 중인 교체가 취소되어야 함
  await pressButton(page, "고른 스티커 바꾸기");
  await triggerSecondSticker();
  await page.waitFor("데스크톱 [글씨] 패널로 전환", () => {
    const textBtn = [...document.querySelectorAll("button")].find((button) => button.textContent.trim() === "글씨");
    textBtn?.click();
    return Boolean(textBtn);
  });
  await page.evaluate(() => { window.__desktopRaceDeferred.splice(0).forEach((fn) => fn()); });
  await new Promise((resolve) => { setTimeout(resolve, 150); });
  const afterPanelSwitch = await page.evaluate((expectedFirst, unexpectedSecond) => {
    const srcs = window.Konva.stages.at(-1)?.find("Image").map((n) => n.image()?.src ?? "") ?? [];
    return { hasFirst: srcs.some((s) => s.includes(expectedFirst)), hasSecond: srcs.some((s) => s.includes(unexpectedSecond)) };
  }, firstSrc, secondSrc);
  assert.deepEqual(afterPanelSwitch, { hasFirst: true, hasSecond: false }, "데스크톱 스티커 패널을 떠나면 대기 중인 교체가 취소되어야 합니다");

  // 3) ← 프레임 다시 고르기(갤러리)로 이동하면 대기 중인 교체가 취소되어 갤러리 화면을 빼앗지 않아야 함
  await page.waitFor("데스크톱 [스티커] 패널 복귀", () => {
    const stickerBtn = [...document.querySelectorAll("button")].find((button) => button.textContent.trim() === "스티커");
    stickerBtn?.click();
    return Boolean(stickerBtn);
  });
  await pressButton(page, "고른 스티커 바꾸기");
  await triggerSecondSticker();
  await pressButton(page, "← 프레임 다시 고르기");
  await page.waitFor("갤러리 전환 확인", () => !document.body.textContent.includes("프레임 다시 고르기"));
  await page.evaluate(() => {
    const pending = window.__desktopRaceDeferred.splice(0);
    window.__desktopRaceDeferred = null;
    pending.forEach((fn) => fn());
  });
  await new Promise((resolve) => { setTimeout(resolve, 150); });
  const stayedInGallery = await page.evaluate(() => !document.body.textContent.includes("프레임 다시 고르기"));
  assert.equal(stayedInGallery, true, "갤러리로 이동한 뒤 옛 교체가 완료돼도 편집 화면으로 강제 복귀하면 안 됩니다");
});

for (const viewport of [
  { name: "데스크톱 편집 화면 FHD(1920×1080)", width: 1920, height: 1080 },
  { name: "데스크톱 편집 화면 HD(1280×720)", width: 1280, height: 720 },
]) {
  test(`${viewport.name}: 오른쪽 편집 카드가 열린 상태에서 full 튜토리얼 6~9단계(카드 왼쪽 배치)가 가로 전용 리사이즈를 즉시 추적한다`, { skip }, async () => {
    const page = await openEditor({ ...viewport, isTouch: false });
    await page.waitFor("[사용법] 열기", clickButton, "사용법");
    await page.waitFor("full 1 / 10", () => document.body.textContent.includes("1 / 10"));

    for (let stepIndex = 0; stepIndex < 5; stepIndex += 1) {
      await pressButton(page, "다음 →");
    }
    await page.waitFor("full 6 / 10", () => document.body.textContent.includes("6 / 10"));

    for (let stepIndex = 5; stepIndex <= 8; stepIndex += 1) {
      await new Promise((resolve) => { setTimeout(resolve, 280); });
      const before = await page.evaluate(() => {
        const dialog = document.querySelector('[role="dialog"]');
        const dr = dialog.getBoundingClientRect();
        return {
          left: Math.round(dr.left),
          right: Math.round(dr.right),
          outOfBounds: dr.top < 0 || dr.left < 0 || dr.bottom > window.innerHeight || dr.right > window.innerWidth,
        };
      });
      assert.equal(before.outOfBounds, false, `${viewport.name} ${stepIndex + 1}/10 화면 이탈`);

      if (stepIndex === 5) {
        const narrowedWidth = viewport.width - 180;
        await page.resize(narrowedWidth, viewport.height);
        const movedLeft = await page.waitFor("편집 카드 왼쪽 말풍선 가로 리사이즈 추적", (prevLeft) => {
          const left = Math.round(document.querySelector('[role="dialog"]').getBoundingClientRect().left);
          return left !== prevLeft ? left : null;
        }, before.left);
        assert.ok(movedLeft < before.left, `가로 전용 리사이즈로 편집 카드가 왼쪽으로 이동하면 말풍선도 왼쪽으로 따라와야 합니다: before=${before.left}, after=${movedLeft}`);
        await page.resize(viewport.width, viewport.height);
        await page.waitFor("편집 카드 말풍선 원래 위치 복귀", (expectedLeft) => (
          Math.round(document.querySelector('[role="dialog"]').getBoundingClientRect().left) === expectedLeft
        ), before.left);
      }

      await pressButton(page, "다음 →");
    }
  });
}

test("스티커 비동기 교체 중 확인창(empty-slots)·튜토리얼·사진 업로드·저장 진행(showSaveFilePicker)·데스크톱→모바일 전환 시 지연 교체가 스티커를 덮어쓰지 않는다", { skip }, async () => {
  const page = await openEditor(SCREENS[0], "1컷 프레임");
  await pressButton(page, "스티커");

  const [firstSrc, secondSrc] = await page.waitFor("1컷 스티커 2종 준비", () => {
    const buttons = [...document.querySelectorAll('img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .filter(({ button }) => button && !button.disabled);
    if (buttons.length < 2) return null;
    buttons[0].button.click();
    return [buttons[0].img.getAttribute("src"), buttons[1].img.getAttribute("src")];
  });
  await page.waitFor("첫 스티커 반영", (expectedSrc) => (
    (window.Konva.stages.at(-1)?.find("Image").filter((node) => node.image()?.src?.includes(expectedSrc)) ?? []).length === 1
  ), firstSrc);

  await page.evaluate((blockedSrc) => {
    const NativeImage = window.Image;
    const blockedBase = blockedSrc.replace(/\.[a-z]+$/i, "");
    window.__low1Deferred = [];
    window.Image = function Low1DeferredImage(...args) {
      const img = new NativeImage(...args);
      const srcDesc = Object.getOwnPropertyDescriptor(window.HTMLImageElement.prototype, "src");
      Object.defineProperty(img, "src", {
        configurable: true,
        get() { return srcDesc.get.call(this); },
        set(value) {
          if (String(value).includes(blockedBase) && window.__low1Deferred) {
            window.__low1Deferred.push(() => srcDesc.set.call(img, value));
            return;
          }
          srcDesc.set.call(this, value);
        },
      });
      return img;
    };
  }, secondSrc);

  const ensureReplaceModeAndTrigger = async () => {
    const isPressed = await page.evaluate(() => (
      [...document.querySelectorAll("button")].some((b) => b.textContent.trim().includes("고른 스티커 바꾸기") && b.getAttribute("aria-pressed") === "true")
    ));
    if (!isPressed) {
      await pressButton(page, "고른 스티커 바꾸기");
      await page.waitFor("교체 모드 활성화", () => (
        [...document.querySelectorAll("button")].some((b) => b.textContent.trim().includes("고른 스티커 바꾸기") && b.getAttribute("aria-pressed") === "true")
      ));
    }
    await page.evaluate((targetSrc) => {
      const target = [...document.querySelectorAll('img[alt^="기본 스티커 스티커"]')]
        .map((img) => ({ img, button: img.closest("button") }))
        .find(({ img, button }) => button && !button.disabled && img.getAttribute("src") === targetSrc);
      target?.button.click();
    }, secondSrc);
    await page.waitFor("지연 교체 요청 대기", () => window.__low1Deferred.length > 0);
  };

  const flushAndAssertFirstOnly = async (reason) => {
    await page.evaluate(() => { window.__low1Deferred.splice(0).forEach((fn) => fn()); });
    await new Promise((resolve) => { setTimeout(resolve, 150); });
    const state = await page.evaluate((expectedFirst, unexpectedSecond) => {
      const srcs = window.Konva.stages.at(-1)?.find("Image").map((n) => n.image()?.src ?? "") ?? [];
      return {
        hasFirst: srcs.some((s) => s.includes(expectedFirst)),
        hasSecond: srcs.some((s) => s.includes(unexpectedSecond)),
      };
    }, firstSrc, secondSrc);
    assert.deepEqual(state, { hasFirst: true, hasSecond: false }, reason);
  };

  // 1) 빈 칸 확인창(empty-slots) 열림 중 지연 교체 무효화
  await ensureReplaceModeAndTrigger();
  await pressButton(page, "저장");
  await page.waitFor("빈 칸 확인창 열림", () => document.body.textContent.includes("빈 칸 그대로 저장하기"));
  await flushAndAssertFirstOnly("empty-slots 확인창이 열렸을 때 지연 교체가 스티커를 덮어쓰면 안 됩니다");
  await pressButton(page, "사진 더 넣기");
  await page.waitFor("확인창 닫힘", () => !document.body.textContent.includes("빈 칸 그대로 저장하기"));

  // 2) 튜토리얼 열림 중 지연 교체 무효화
  await ensureReplaceModeAndTrigger();
  await page.waitFor("[사용법] 열기", clickButton, "사용법");
  await page.waitFor("튜토리얼 열림", () => document.body.textContent.includes("1 / 10"));
  await flushAndAssertFirstOnly("튜토리얼이 열렸을 때 지연 교체가 스티커를 덮어쓰면 안 됩니다");
  await pressButton(page, "건너뛰기");
  await page.waitFor("튜토리얼 닫힘", () => !document.querySelector('[role="dialog"]'));

  // 3) 사진 업로드(handleImageUpload, !keepsSelection) 중 지연 교체 무효화 및 선택 ref 동기 해제
  await ensureReplaceModeAndTrigger();
  await addPhoto(page, 1);
  await flushAndAssertFirstOnly("사진 업로드로 스티커 선택이 풀린 뒤 지연 교체가 덮어쓰면 안 됩니다");

  // 4) 저장 진행 중(exportInFlightRef / showSaveFilePicker 대기 중) 지연 교체 무효화
  await page.waitFor("첫 스티커 재선택", () => {
    const imgNode = window.Konva.stages.at(-1)?.find("Image").find((node) => node.image()?.src?.includes("/stickers/"));
    if (!imgNode) return false;
    imgNode.fire("click");
    return true;
  });
  await page.waitFor("[스티커] 패널 확인", () => [...document.querySelectorAll("button")].some((b) => b.textContent.trim().includes("고른 스티커 바꾸기")));
  await page.evaluate(() => {
    window.__savePickerOpened = false;
    window.__finishSavePicker = null;
    window.showSaveFilePicker = () => new Promise((_, reject) => {
      window.__savePickerOpened = true;
      window.__finishSavePicker = () => reject(new DOMException("취소", "AbortError"));
    });
  });
  await ensureReplaceModeAndTrigger();
  await pressButton(page, "저장");
  await page.waitFor("showSaveFilePicker 진입 대기", () => window.__savePickerOpened === true);
  await flushAndAssertFirstOnly("저장 진행 중(showSaveFilePicker) 지연 교체가 스티커를 덮어쓰면 안 됩니다");
  await page.evaluate(() => { window.__finishSavePicker?.(); });
  await page.waitFor("저장 취소 반영", () => document.body.textContent.includes("저장을 취소했어요"));

  // 5) 데스크톱 → 모바일 축소 전환(isMobileEditor 전환) 중 지연 교체 무효화
  await ensureReplaceModeAndTrigger();
  await page.resize(390, 844);
  await page.waitFor("모바일 배치 전환", () => Boolean(document.querySelector(".app-mobile-toolbar")));
  await page.evaluate(() => {
    const pending = window.__low1Deferred.splice(0);
    window.__low1Deferred = null;
    pending.forEach((fn) => fn());
  });
  await new Promise((resolve) => { setTimeout(resolve, 180); });
  const afterMobileShrink = await page.evaluate((expectedFirst, unexpectedSecond) => {
    const srcs = window.Konva.stages.at(-1)?.find("Image").map((n) => n.image()?.src ?? "") ?? [];
    return {
      hasFirst: srcs.some((s) => s.includes(expectedFirst)),
      hasSecond: srcs.some((s) => s.includes(unexpectedSecond)),
    };
  }, firstSrc, secondSrc);
  assert.deepEqual(afterMobileShrink, { hasFirst: true, hasSecond: false }, "데스크톱→모바일 축소 전환 중 지연 교체가 스티커를 덮어쓰면 안 됩니다");
});

test("useHoldRepeat: 동일 버튼 빠른 재터치 중 직전 hold의 Safari MouseEvent·이전 pointerId 지연 click을 억제하고, 지연 click 없는 50ms 뒤 정상 빠른 단일 탭은 실행한다", { skip }, async () => {
  const page = await openEditor(SCREENS[0]);
  await pressButton(page, "글씨");
  const result = await page.evaluate(async () => {
    const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
    const plusBtn = document.querySelector('button[aria-label="글씨 크기 늘리기"]');
    const sizeInput = document.querySelector('input[aria-label="글씨 크기"]');
    const readSize = () => Number(sizeInput.value);

    // 1-a) 340ms hold → 15ms 빠른 재터치 중 직전 hold의 Safari MouseEvent(pointerId 없음) 지연 click 억제 + 새 hold 유지
    plusBtn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 30, pointerType: "touch", button: 0, buttons: 1 }));
    await wait(340);
    plusBtn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 30, pointerType: "touch", button: 0, buttons: 0 }));
    const afterHold1 = readSize();

    await wait(15);
    plusBtn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 31, pointerType: "touch", button: 0, buttons: 1 }));
    await wait(10);
    plusBtn.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    await wait(30);
    const afterDelayedSafariClick = readSize();

    await wait(320);
    const afterRetouchHoldTick = readSize();
    plusBtn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 31, pointerType: "touch", button: 0, buttons: 0 }));
    const atHold2Release = readSize();
    plusBtn.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    await wait(30);
    const afterHold2TrailingClick = readSize();

    // 1-b) 340ms hold → 15ms 빠른 재터치 중 이전 pointerId(40) 지연 PointerEvent click 억제 + 새 포인터(41) 짧은 탭은 실행
    plusBtn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 40, pointerType: "touch", button: 0, buttons: 1 }));
    await wait(340);
    plusBtn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 40, pointerType: "touch", button: 0, buttons: 0 }));
    const afterHold3 = readSize();

    await wait(15);
    plusBtn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 41, pointerType: "touch", button: 0, buttons: 1 }));
    await wait(10);
    plusBtn.dispatchEvent(new PointerEvent("click", { bubbles: true, cancelable: true, pointerId: 40, pointerType: "touch" }));
    await wait(30);
    const afterDelayedPrevPointerClick = readSize();

    plusBtn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 41, pointerType: "touch", button: 0, buttons: 0 }));
    plusBtn.dispatchEvent(new PointerEvent("click", { bubbles: true, cancelable: true, pointerId: 41, pointerType: "touch" }));
    await wait(30);
    const afterShortRetouchTap = readSize();

    // 2) 340ms hold 해제 후 지연 click 없이 50ms 뒤 정상 빠른 단일 탭 실행(먹히지 않음)
    plusBtn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 50, pointerType: "touch", button: 0, buttons: 1 }));
    await wait(340);
    plusBtn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 50, pointerType: "touch", button: 0, buttons: 0 }));
    const afterHold4 = readSize();

    await wait(50);
    plusBtn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 51, pointerType: "touch", button: 0, buttons: 1 }));
    await wait(20);
    plusBtn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 51, pointerType: "touch", button: 0, buttons: 0 }));
    plusBtn.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    await wait(30);
    const afterNormalQuickTap = readSize();

    return {
      afterHold1,
      afterDelayedSafariClick,
      afterRetouchHoldTick,
      atHold2Release,
      afterHold2TrailingClick,
      afterHold3,
      afterDelayedPrevPointerClick,
      afterShortRetouchTap,
      afterHold4,
      afterNormalQuickTap,
    };
  });

  assert.equal(result.afterDelayedSafariClick, result.afterHold1, `Safari 지연 MouseEvent click으로 중복 +4가 발생하면 안 됩니다: ${JSON.stringify(result)}`);
  assert.ok(result.afterRetouchHoldTick > result.afterHold1, `지연 click 억제 뒤 새 hold가 정상 진행되어야 합니다: ${JSON.stringify(result)}`);
  assert.equal(result.afterHold2TrailingClick, result.atHold2Release, `새 hold 종료 뒤 trailing click은 억제되어야 합니다: ${JSON.stringify(result)}`);
  assert.equal(result.afterDelayedPrevPointerClick, result.afterHold3, `이전 pointerId 지연 click으로 중복 +4가 발생하면 안 됩니다: ${JSON.stringify(result)}`);
  assert.equal(result.afterShortRetouchTap, result.afterHold3 + 4, `지연 click 소비 뒤 새 포인터의 정상 짧은 탭은 1회 실행되어야 합니다: ${JSON.stringify(result)}`);
  assert.equal(result.afterNormalQuickTap, result.afterHold4 + 4, `hold 해제 후 지연 click 없이 50ms 뒤 정상 빠른 단일 탭은 먹히지 않고 실행되어야 합니다: ${JSON.stringify(result)}`);
});

test("useHoldRepeat: 마우스 재사용 pointerId 지연 click, 재터치 pointercancel, 다른 포인터 초단기 탭 뒤 이전 pointerId 지연 click을 모두 정확히 억제한다", { skip }, async () => {
  const page = await openEditor(SCREENS[0]);
  await pressButton(page, "글씨");
  const result = await page.evaluate(async () => {
    const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
    const plusBtn = document.querySelector('button[aria-label="글씨 크기 늘리기"]');
    const minusBtn = document.querySelector('button[aria-label="글씨 크기 줄이기"]');
    const sizeInput = document.querySelector('input[aria-label="글씨 크기"]');
    const readSize = () => Number(sizeInput.value);

    // 1) 마우스/단일터치 재사용 pointerId(1): 340ms hold → 15ms 뒤 같은 pointerId(1) 재터치 중 지연 click(1) 도착
    plusBtn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, pointerType: "mouse", button: 0, buttons: 1 }));
    await wait(340);
    plusBtn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1, pointerType: "mouse", button: 0, buttons: 0 }));
    const afterMouseHold1 = readSize();

    await wait(15);
    plusBtn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, pointerType: "mouse", button: 0, buttons: 1 }));
    await wait(10);
    plusBtn.dispatchEvent(new PointerEvent("click", { bubbles: true, cancelable: true, pointerId: 1, pointerType: "mouse" }));
    await wait(30);
    const afterReusedPidDelayedClick = readSize();

    await wait(320);
    const afterMouseHold2Tick = readSize();
    plusBtn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1, pointerType: "mouse", button: 0, buttons: 0 }));
    await wait(30);

    // 2) 340ms hold → 15ms 빠른 재터치가 pointercancel로 취소돼도 직전 hold의 지연 click은 여전히 억제
    minusBtn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 55, pointerType: "touch", button: 0, buttons: 1 }));
    await wait(340);
    minusBtn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 55, pointerType: "touch", button: 0, buttons: 0 }));
    const afterCancelBaseHold = readSize();

    await wait(15);
    minusBtn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 56, pointerType: "touch", button: 0, buttons: 1 }));
    await wait(5);
    minusBtn.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, pointerId: 56, pointerType: "touch" }));
    await wait(10);
    minusBtn.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    await wait(30);
    const afterCancelledRetouchDelayedClick = readSize();

    // 3) 포인터 60 hold → 15ms 뒤 포인터 61 초단기 10ms 탭(pointerdown→pointerup) 완료 → 포인터 60 지연 click(60) → 포인터 61 정상 click(61)
    plusBtn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 60, pointerType: "touch", button: 0, buttons: 1 }));
    await wait(340);
    plusBtn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 60, pointerType: "touch", button: 0, buttons: 0 }));
    const afterFinger1Hold = readSize();

    await wait(15);
    plusBtn.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 61, pointerType: "touch", button: 0, buttons: 1 }));
    await wait(10);
    plusBtn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 61, pointerType: "touch", button: 0, buttons: 0 }));
    await wait(10);
    plusBtn.dispatchEvent(new PointerEvent("click", { bubbles: true, cancelable: true, pointerId: 60, pointerType: "touch" }));
    await wait(20);
    const afterFinger1DelayedClick = readSize();
    plusBtn.dispatchEvent(new PointerEvent("click", { bubbles: true, cancelable: true, pointerId: 61, pointerType: "touch" }));
    await wait(30);
    const afterFinger2LegitClick = readSize();

    return {
      afterMouseHold1,
      afterReusedPidDelayedClick,
      afterMouseHold2Tick,
      afterCancelBaseHold,
      afterCancelledRetouchDelayedClick,
      afterFinger1Hold,
      afterFinger1DelayedClick,
      afterFinger2LegitClick,
    };
  });

  assert.equal(result.afterReusedPidDelayedClick, result.afterMouseHold1, `재사용 pointerId 지연 click으로 중복 +4가 생기면 안 됩니다: ${JSON.stringify(result)}`);
  assert.ok(result.afterMouseHold2Tick > result.afterMouseHold1, `재사용 pointerId 지연 click 억제 뒤에도 새 hold가 살아 있어야 합니다: ${JSON.stringify(result)}`);
  assert.equal(result.afterCancelledRetouchDelayedClick, result.afterCancelBaseHold, `pointercancel된 재터치가 직전 hold의 지연 click 억제를 풀면 안 됩니다: ${JSON.stringify(result)}`);
  assert.equal(result.afterFinger1DelayedClick, result.afterFinger1Hold, `다른 포인터 초단기 탭 뒤 도착한 이전 pointerId(60) 지연 click은 억제되어야 합니다: ${JSON.stringify(result)}`);
  assert.equal(result.afterFinger2LegitClick, result.afterFinger1Hold + 4, `포인터 61의 정상 짧은 탭 click은 1회 실행되어야 합니다: ${JSON.stringify(result)}`);
});

test("비동기 달력 불러오기 완료(layout-change 확인창 setNotice)와 같은 마이크로태스크에 스티커 지연 교체가 완료돼도 스티커를 덮어쓰지 않는다", { skip }, async () => {
  const page = await openEditor(SCREENS[0], "1컷 프레임");
  await pressButton(page, "스티커");

  const [firstSrc, secondSrc] = await page.waitFor("1컷 스티커 2종 준비", () => {
    const buttons = [...document.querySelectorAll('img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .filter(({ button }) => button && !button.disabled);
    if (buttons.length < 2) return null;
    buttons[0].button.click();
    return [buttons[0].img.getAttribute("src"), buttons[1].img.getAttribute("src")];
  });
  await page.waitFor("첫 스티커 반영", (expectedSrc) => (
    (window.Konva.stages.at(-1)?.find("Image").filter((node) => node.image()?.src?.includes(expectedSrc)) ?? []).length === 1
  ), firstSrc);

  await page.evaluate((blockedSrc) => {
    const NativeFetch = window.fetch.bind(window);
    window.__calMicrotaskResolve = null;
    window.fetch = (...args) => {
      const url = String(args[0] ?? "");
      if (url.includes("/templates/calendar/") && url.endsWith(".json") && !url.includes("catalog.json")) {
        return new Promise((resolve) => {
          NativeFetch(...args).then((response) => { window.__calMicrotaskResolve = () => resolve(response); });
        });
      }
      return NativeFetch(...args);
    };
    const NativeImage = window.Image;
    const blockedBase = blockedSrc.replace(/\.[a-z]+$/i, "");
    window.__microtaskStickerImg = null;
    window.Image = function MicrotaskDeferredImage(...args) {
      const img = new NativeImage(...args);
      const srcDesc = Object.getOwnPropertyDescriptor(window.HTMLImageElement.prototype, "src");
      Object.defineProperty(img, "src", {
        configurable: true,
        get() { return srcDesc.get.call(this); },
        set(value) {
          if (String(value).includes(blockedBase) && !window.__microtaskStickerImg) {
            window.__microtaskStickerImg = img;
            return;
          }
          srcDesc.set.call(this, value);
        },
      });
      return img;
    };
  }, secondSrc);

  await pressButton(page, "달력");
  await page.waitFor("12개월", clickButton, "12개월");
  await page.waitFor("달력 장 선택", () => {
    const card = document.querySelector('img[src*="12-month/09-Winter"]')?.closest('[role="button"]');
    card?.click();
    return Boolean(card);
  });
  await page.waitFor("달력 fetch 보류", () => typeof window.__calMicrotaskResolve === "function");

  await pressButton(page, "스티커");
  await page.waitFor("첫 스티커 재선택", () => {
    const imgNode = window.Konva.stages.at(-1)?.find("Image").find((node) => node.image()?.src?.includes("/stickers/"));
    if (!imgNode) return false;
    imgNode.fire("click");
    return true;
  });
  await pressButton(page, "고른 스티커 바꾸기");
  await page.evaluate((targetSrc) => {
    const target = [...document.querySelectorAll('img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .find(({ img, button }) => button && !button.disabled && img.getAttribute("src") === targetSrc);
    target?.button.click();
  }, secondSrc);
  await page.waitFor("스티커2 지연 요청 대기", () => Boolean(window.__microtaskStickerImg));

  const raceResult = await page.evaluate(async (expectedFirst, unexpectedSecond) => {
    const stickerImg = window.__microtaskStickerImg;
    const overlayDone = new Promise((resolve) => {
      const OrigImg = window.Image;
      window.Image = function CalendarOverlaySpy(...args) {
        const img = new OrigImg(...args);
        const origOnloadDesc = Object.getOwnPropertyDescriptor(window.HTMLImageElement.prototype, "onload")
          || Object.getOwnPropertyDescriptor(window.HTMLElement.prototype, "onload");
        let onloadHandler = null;
        Object.defineProperty(img, "onload", {
          configurable: true,
          get() { return onloadHandler; },
          set(fn) {
            onloadHandler = function (...ev) {
              const out = fn?.apply(this, ev);
              // 달력 오버레이 로드 완료로 setNotice({ kind: "layout-change" })가 호출된 직후,
              // React 커밋·useLayoutEffect가 돌기 전 같은 턴의 마이크로태스크에서 스티커2 로드를 완료합니다.
              window.queueMicrotask(() => {
                window.queueMicrotask(() => {
                  Object.defineProperty(stickerImg, "naturalWidth", { value: 200 });
                  Object.defineProperty(stickerImg, "naturalHeight", { value: 200 });
                  stickerImg.dispatchEvent(new window.Event("load"));
                  resolve(true);
                });
              });
              return out;
            };
            origOnloadDesc?.set?.call(img, onloadHandler);
          },
        });
        return img;
      };
    });
    window.__calMicrotaskResolve();
    await overlayDone;
    await new Promise((resolve) => { setTimeout(resolve, 180); });
    const srcs = window.Konva.stages.at(-1)?.find("Image").map((node) => node.image()?.src ?? "") ?? [];
    return {
      noticeVisible: document.body.textContent.includes("바꿀까요"),
      hasFirst: srcs.some((src) => src.includes(expectedFirst)),
      hasSecond: srcs.some((src) => src.includes(unexpectedSecond)),
    };
  }, firstSrc, secondSrc);

  assert.deepEqual(
    raceResult,
    { noticeVisible: true, hasFirst: true, hasSecond: false },
    `layout-change 확인창 setNotice 직후 마이크로태스크에서 지연 스티커 교체가 덮어쓰면 안 됩니다: ${JSON.stringify(raceResult)}`,
  );
});

for (const scenario of [
  { name: "1920×1080(사이드 패널 닫힘)", width: 1920, height: 1080, openSidePanel: false },
  { name: "1920×1080(사이드 패널 열림)", width: 1920, height: 1080, openSidePanel: true },
  { name: "1280×720(사이드 패널 닫힘)", width: 1280, height: 720, openSidePanel: false },
  { name: "1280×720(사이드 패널 열림)", width: 1280, height: 720, openSidePanel: true },
  { name: "1025×720(사이드 패널 닫힘)", width: 1025, height: 720, openSidePanel: false },
  { name: "1025×720(사이드 패널 열림)", width: 1025, height: 720, openSidePanel: true },
]) {
  test(`데스크톱 ${scenario.name}: full 튜토리얼 6~9단계(카드 내부 구획) 말풍선이 .canvas-control-panel 외곽과 겹치지 않고 버튼이 화면 안에 있다`, { skip }, async () => {
    const page = await openEditor({ width: scenario.width, height: scenario.height, isTouch: false });
    // 사진을 넣어 6단계(face)·7단계(erase)·8단계(color)·9단계(frameColor) 내부 구획이 모두 렌더되게 합니다.
    await addPhoto(page, 1);
    if (scenario.openSidePanel) {
      await pressButton(page, "글씨");
      await page.waitFor("사이드 패널 열림", () => Boolean(document.querySelector("textarea")));
    }

    await page.waitFor("[사용법] 열기", clickButton, "사용법");
    await page.waitFor("full 1 / 10", () => document.body.textContent.includes("1 / 10"));
    for (let stepIndex = 0; stepIndex < 5; stepIndex += 1) {
      await pressButton(page, "다음 →");
    }
    await page.waitFor("full 6 / 10", () => document.body.textContent.includes("6 / 10"));

    for (let stepIndex = 5; stepIndex <= 8; stepIndex += 1) {
      await new Promise((resolve) => { setTimeout(resolve, 320); });
      const metrics = await page.evaluate(() => {
        const dialog = document.querySelector('[role="dialog"]');
        const panel = document.querySelector(".canvas-control-panel");
        const dr = dialog.getBoundingClientRect();
        const pr = panel.getBoundingClientRect();
        const buttons = [...dialog.querySelectorAll("button")];
        const btnsInView = buttons.length === 2 && buttons.every((btn) => {
          const br = btn.getBoundingClientRect();
          return br.top >= 0 && br.left >= 0 && br.bottom <= window.innerHeight && br.right <= window.innerWidth;
        });
        return {
          title: document.getElementById("tutorial-title")?.textContent ?? "",
          dRight: Math.round(dr.right),
          arrowRight: Math.round(dr.right + 8),
          panelLeft: Math.round(pr.left),
          oob: dr.top < 0 || dr.left < 0 || dr.bottom > window.innerHeight || dr.right > window.innerWidth,
          btnsInView,
          stepText: dialog.textContent.match(/\d+ \/ \d+/)?.[0] ?? "",
          buttonNames: buttons.map((btn) => btn.textContent.trim()),
          demoSrc: dialog.querySelector("img")?.getAttribute("src") ?? "",
          highlighted: [...document.querySelectorAll(".tutorial-highlight")].map((el) => el.textContent.trim()),
        };
      });
      if (stepIndex === 5) {
        // [사용법] 전체 안내의 ⑥은 첫 사진 한 장 안내와 달리 단계 표시·[건너뛰기]·[다음 →]을 그대로 두고, 가리키는 버튼을 강조합니다.
        assert.deepEqual(
          { title: metrics.title, stepText: metrics.stepText, buttonNames: metrics.buttonNames, highlighted: metrics.highlighted },
          { title: "⑥ AI 얼굴 보정", stepText: "6 / 10", buttonNames: ["건너뛰기", "다음 →"], highlighted: ["AI 얼굴 보정"] },
          scenario.name,
        );
        assert.match(metrics.demoSrc, /^\/tutorial\/face-demo\./, scenario.name);
      } else {
        assert.deepEqual(metrics.highlighted, [], `${scenario.name} ${stepIndex + 1}/10 얼굴 보정 버튼 강조는 ⑥에서만`);
      }
      assert.ok(metrics.dRight <= metrics.panelLeft, `${scenario.name} ${stepIndex + 1}/10 dRight(${metrics.dRight}) <= panelLeft(${metrics.panelLeft}): ${JSON.stringify(metrics)}`);
      assert.ok(metrics.arrowRight <= metrics.panelLeft, `${scenario.name} ${stepIndex + 1}/10 화살표 끝(${metrics.arrowRight}) <= panelLeft(${metrics.panelLeft}): ${JSON.stringify(metrics)}`);
      assert.equal(metrics.oob, false, `${scenario.name} ${stepIndex + 1}/10 화면 이탈: ${JSON.stringify(metrics)}`);
      assert.equal(metrics.btnsInView, true, `${scenario.name} ${stepIndex + 1}/10 버튼 화면 이탈: ${JSON.stringify(metrics)}`);
      await pressButton(page, "다음 →");
    }
  });
}

test("사진 한 번에 넣기는 비이미지 경고·초과분 안내·되돌리기 한 번 복원을 지키고, 데스크톱 저장 완료는 미리보기 이미지를 표시한다", { skip }, async () => {
  const page = await openEditor({ width: 1280, height: 720, isTouch: false });
  await page.evaluate(() => { window.showSaveFilePicker = undefined; });

  // 1) 이미지가 아닌 파일만 선택한 경우 침묵 실패 대신 안내를 표시합니다.
  await page.evaluate(() => {
    const input = document.querySelector('input[type="file"][multiple]');
    const dt = new window.DataTransfer();
    dt.items.add(new window.File(["not-image"], "note.txt", { type: "text/plain" }));
    input.files = dt.files;
    input.dispatchEvent(new window.Event("change", { bubbles: true }));
  });
  await page.waitFor("비이미지 경고", () => document.body.textContent.includes("JPG나 PNG 사진을 골라 주세요."));

  // 2) 빈 칸 4개에 사진 5장을 선택하면 4칸만 채우고 초과 안내를 보이며, 되돌리기 1회로 4칸 모두 비워집니다.
  await page.evaluate(async () => {
    const response = await window.fetch("/tutorial/sticker-demo-still.png");
    const blob = await response.blob();
    const input = document.querySelector('input[type="file"][multiple]');
    const dt = new window.DataTransfer();
    for (let index = 0; index < 5; index += 1) {
      dt.items.add(new window.File([blob], `batch-${index + 1}.png`, { type: "image/png" }));
    }
    input.files = dt.files;
    input.dispatchEvent(new window.Event("change", { bubbles: true }));
  });
  await page.waitFor("4칸 채워짐", () => document.body.textContent.includes("사진 4/4"));
  await waitForFaceGuide(page);
  await pressButton(page, "닫기");
  await waitForGuideClosed(page);
  await page.waitFor("초과분 안내", () => document.body.textContent.includes("빈 칸 4개에 사진을 먼저 넣었어요."));

  await pressButton(page, UNDO);
  await page.waitFor("되돌리기 한 번으로 4칸 비움", () => document.body.textContent.includes("사진 0/4"));

  await pressButton(page, REDO);
  await page.waitFor("다시 살리기로 4칸 복원", () => document.body.textContent.includes("사진 4/4"));
  assert.equal(await page.evaluate(() => Boolean(document.querySelector("#tutorial-title"))), false);

  // 3) 데스크톱 저장 완료 모달에 완성 사진 미리보기가 정상 디코드되어 표시되고, 닫기 시 모달이 닫힙니다.
  await pressButton(page, "사진 저장");
  await page.waitFor("저장 완료 모달", () => document.body.textContent.includes("다운로드 폴더에 저장했어요."));
  const preview = await page.waitFor("저장 미리보기 이미지", () => {
    const img = document.querySelector('img[alt="저장한 사진 미리보기"]');
    if (!img || !img.complete || img.naturalWidth === 0) return null;
    return { naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight };
  });
  assert.ok(preview.naturalWidth > 0 && preview.naturalHeight > 0, `미리보기 이미지가 비어 있습니다: ${JSON.stringify(preview)}`);
  await pressButton(page, "닫기");
  await page.waitFor("저장 완료 모달 닫힘", () => !document.querySelector('img[alt="저장한 사진 미리보기"]'));
});

test("데스크톱 1280×720: 홈 첫 화면 무스크롤·A3 접힌 인스펙터 비넘침·사진 색 프리셋 텍스트 비잘림·유일 Primary CTA를 지킨다", { skip }, async () => {
  const { port } = server.httpServer.address();
  const page = await browser.openPage({ url: `http://127.0.0.1:${port}/`, width: 1280, height: 720, isTouch: false });
  await page.waitFor("튜토리얼 닫기", clickButton, "건너뛰기");

  const homeMetrics = await page.waitFor("홈 화면 안정화", () => {
    const wrap = document.querySelector(".atelier-home-wrap");
    const cta = [...document.querySelectorAll("button")].find((btn) => btn.textContent?.includes("이 프레임으로 바로 꾸미기"));
    if (!wrap || !cta) return null;
    const ctaRect = cta.getBoundingClientRect();
    return {
      overflowY: wrap.scrollHeight - wrap.clientHeight,
      ctaBottom: Math.round(ctaRect.bottom),
      vh: window.innerHeight,
    };
  });
  assert.ok(homeMetrics.overflowY <= 2, `1280×720 홈 세로 스크롤 발생: ${JSON.stringify(homeMetrics)}`);
  assert.ok(homeMetrics.ctaBottom <= homeMetrics.vh, `1280×720 홈 주 CTA가 화면 밖으로 잘림: ${JSON.stringify(homeMetrics)}`);

  await pressButton(page, "이 프레임으로 바로 꾸미기");
  await addPhoto(page, 1);
  await page.waitFor("[화사하게]", clickButton, "화사하게");
  await page.waitFor("[따뜻하게]", clickButton, "따뜻하게");
  await pressButton(page, UNDO);

  // 선택된 프리셋 버튼 텍스트 잘림(scrollWidth > clientWidth)이 없어야 합니다.
  const presetClip = await page.evaluate(() => {
    const buttons = [...document.querySelectorAll(".atelier-preset-btn")];
    return buttons
      .filter((btn) => btn.scrollWidth > btn.clientWidth + 1)
      .map((btn) => ({ text: btn.textContent?.trim(), sw: btn.scrollWidth, cw: btn.clientWidth }));
  });
  assert.deepEqual(presetClip, [], `프리셋 버튼 텍스트가 잘렸습니다: ${JSON.stringify(presetClip)}`);

  // 데스크톱 편집기(사이드 패널 닫힘)에서 Primary 버튼은 상단바 [사진 저장] 하나뿐입니다.
  const editorPrimaries = await page.evaluate(() => (
    [...document.querySelectorAll("button.linear-button--primary")]
      .filter((btn) => btn.getClientRects().length > 0 && getComputedStyle(btn).visibility === "visible")
      .map((btn) => btn.textContent?.trim())
  ));
  assert.deepEqual(editorPrimaries, ["사진 저장"]);

  // A3: 좌측 [글씨] 패널 열림 시 우측 접힌 인스펙터의 [되돌리기]·[다시 살리기]·[꾹 눌러 비교] 모두 카드 및 뷰포트 내부에 수납됩니다.
  await pressButton(page, "글씨");
  await page.waitFor("접힌 인스펙터", () => Boolean(document.querySelector(".canvas-control-panel--collapsed")));
  const collapsedOverflow = await page.evaluate(() => {
    const panel = document.querySelector(".canvas-control-panel--collapsed");
    const pr = panel.getBoundingClientRect();
    return [...panel.querySelectorAll("button")]
      .filter((btn) => !btn.closest('[aria-labelledby="slot-list-title"]') && getComputedStyle(btn).visibility === "visible" && btn.getClientRects().length > 0)
      .filter((btn) => {
        const br = btn.getBoundingClientRect();
        return br.right > pr.right + 1 || br.left < pr.left - 1 || br.right > window.innerWidth + 1;
      })
      .map((btn) => ({ text: btn.textContent?.trim(), brRight: Math.round(btn.getBoundingClientRect().right), prRight: Math.round(pr.right) }));
  });
  assert.deepEqual(collapsedOverflow, [], `접힌 인스펙터 버튼이 카드/뷰포트 밖으로 넘쳤습니다: ${JSON.stringify(collapsedOverflow)}`);
});

test("12/30 개선: 홈 1위(사진에 글씨새기기) 1클릭·글씨 [수정 끝] 중복방지·같은 12개월 달력 디자인 교체 사진 유지·[새 작품 만들기]·모바일 스티커 1탭 교체·RAW 안내가 동작한다", { skip }, async () => {
  const { port } = server.httpServer.address();
  const page = await browser.openPage({ url: `http://127.0.0.1:${port}/?ga_debug=1`, width: 1280, height: 720, isTouch: false });
  await page.waitFor("튜토리얼 닫기", clickButton, "건너뛰기");

  // 1) 홈 화면에 1위 '사진에 글씨새기기' 1클릭 카드와 모노크롬(05-Awaiting) 달력 샘플이 있고 WebP를 쓴다
  const homeAudit = await page.evaluate(() => {
    const quickCard = [...document.querySelectorAll(".atelier-mini-card")].find((card) => card.textContent?.includes("사진에 글씨새기기"));
    const imgs = [...document.querySelectorAll(".atelier-home img")].map((img) => ({
      src: img.getAttribute("src") ?? "",
      hasSrcSet: img.hasAttribute("srcset"),
    }));
    return {
      has1lQuickPick: Boolean(quickCard),
      hasMonochromeSample: document.body.textContent?.includes("모노크롬") ?? false,
      hasRibbonSample: document.body.textContent?.includes("핑크 리본") ?? false,
      allWebp: imgs.length >= 7 && imgs.every((item) => item.src.endsWith(".webp") && !item.hasSrcSet),
    };
  });
  assert.deepEqual(homeAudit, {
    has1lQuickPick: true,
    hasMonochromeSample: true,
    hasRibbonSample: false,
    allWebp: true,
  });

  // 1l 1클릭 진입 → 빈 1칸 [사진 넣기] 버튼 확인 → RAW(.cr2) 파일 경고 확인 → 정상 사진 추가
  await page.waitFor("홈 1l 1클릭", clickButton, "사진에 글씨새기기");
  await page.waitFor("1컷 빈 칸 사진 넣기 CTA", () => (
    [...document.querySelectorAll("button")].some((btn) => btn.getAttribute("data-analytics-label") === "빈 칸 사진 넣기")
  ));
  await page.evaluate(() => {
    const input = document.querySelector('.linear-card > input[type="file"]');
    const dt = new window.DataTransfer();
    dt.items.add(new window.File(["raw"], "IMG_001.CR2", { type: "image/cr2" }));
    input.files = dt.files;
    // 슬롯 클릭 없이 직접 넣기 전 1번 칸 선택을 먼저 세팅
    document.querySelector('[data-analytics-label="빈 칸 사진 넣기"]')?.click();
    input.files = dt.files;
    input.dispatchEvent(new window.Event("change", { bubbles: true }));
  });
  await page.waitFor("RAW 파일 안내", () => document.body.textContent?.includes("카메라 원본(RAW) 파일은 바로 열 수 없어요."));
  assert.equal(await page.evaluate(() => !!document.querySelector("#tutorial-title")), false);
  await addPhoto(page, 1);

  // 2) 글씨 넣기 후 [수정 끝]을 누르면 중복 생성 없이 선택 해제 + 입력창 초기화로 [글씨 넣기]가 비활성화된다
  await pressButton(page, "글씨");
  await pressButton(page, "평생 함께 해♥");
  await pressButton(page, "글씨 넣기");
  await page.waitFor("글씨 1개 생성", () => (window.Konva.stages.at(-1)?.find("Text").length ?? 0) === 1);
  await pressButton(page, "수정 끝");
  const afterDoneState = await page.waitFor("[수정 끝] 후 [글씨 넣기] 비활성 복귀", () => {
    const btn = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "글씨 넣기");
    if (!btn) return null;
    return {
      textCount: window.Konva.stages.at(-1)?.find("Text").length ?? 0,
      inputValue: document.querySelector("textarea")?.value ?? null,
      insertDisabled: btn.disabled,
    };
  });
  assert.deepEqual(afterDoneState, { textCount: 1, inputValue: "", insertDisabled: true }, "[수정 끝] 뒤 중복 생성 방지 및 입력창 초기화가 되어야 합니다");

  // 2-1) 글씨가 있는 세로 틀(1l) → 가로 틀(2h) 전환 시 확인창을 유지해 글씨가 캔버스 밖으로 밀리는 사고를 막는다
  await page.waitFor("[프레임] 열기", clickButton, "프레임");
  await page.waitFor("2컷 선택", clickButton, "2컷");
  await page.waitFor("2컷 가로 클릭", clickButton, "2컷 가로");
  await page.waitFor("세로→가로 방향 전환 확인창", () => document.body.textContent?.includes("프레임을 바꿀까요?"));
  await pressButton(page, "그대로 두기");

  // 3) 같은 기간 12개월 달력 디자인 교체(크레용 → 숲속 수채화): 확인창 없이 사진 유지
  await page.waitFor("[달력] 열기", clickButton, "달력");
  await page.waitFor("크레용 달력 카드", () => {
    const card = document.querySelector('img[src*="01-Crayon"]')?.closest('[role="button"]');
    card?.click();
    return Boolean(card);
  });
  await page.waitFor("프레임→달력 확인창", () => document.body.textContent?.includes("달력으로 바꿀까요?"));
  await pressButton(page, "달력으로 바꾸기");
  await page.waitFor("크레용 달력 진입(사진 1/6 유지)", () => document.body.textContent?.includes("사진 1/6"));

  await page.waitFor("[달력] 다시 열기", clickButton, "달력");
  await page.waitFor("숲속 수채화 달력 카드", () => {
    const card = document.querySelector('img[src*="02-Woodland"]')?.closest('[role="button"]');
    card?.click();
    return Boolean(card);
  });
  await page.waitFor("확인창 없이 디자인 교체 완료 + 사진 1/6 유지", () => (
    document.body.textContent?.includes("숲속 수채화")
    && document.body.textContent?.includes("사진 1/6")
    && document.body.textContent?.includes("달력 디자인을 바꿨어요. 넣은 사진은 그대로 있어요.")
    && !document.body.textContent?.includes("달력을 바꿀까요?")
  ));

  // 4) 데스크톱 저장 완료 모달의 [새 작품 만들기] 클릭 시 캔버스 초기화 + 홈 복귀 + 포커스 복원 + work_reset 기록
  await page.evaluate(() => { window.showSaveFilePicker = undefined; });
  await pressButton(page, "사진 저장");
  await pressButton(page, "빈 칸 그대로 저장하기");
  await page.waitFor("저장 완료 모달의 [새 작품 만들기]", () => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "새 작품 만들기"));
  await pressButton(page, "새 작품 만들기");
  const afterNewWork = await page.waitFor("홈 화면 복귀·포커스 복원·work_reset 이벤트", () => {
    if (!document.body.textContent?.includes("이 프레임으로 바로 꾸미기")) return null;
    if (!(window.dataLayer ?? []).some((item) => item[0] === "event" && item[1] === "work_reset")) return null;
    return {
      activeFocusAttr: document.activeElement?.getAttribute?.("data-focus-return") ?? null,
    };
  });
  assert.equal(afterNewWork.activeFocusAttr, "first-frame-card", "[새 작품 만들기] 후 포커스가 body로 빠지지 않고 홈 첫 프레임 선택 버튼으로 이동해야 합니다");
  await page.waitFor("새 작품 1컷", clickButton, "사진에 글씨새기기");
  await choosePhoto(page, 1);
  await waitForFaceGuide(page);
  await page.key("Escape");
  await waitForGuideClosed(page);

  // 5) 모바일에서 스티커 삽입 후 인스펙터의 [다른 모양으로 바꾸기]로 1-탭 교체, 이후 일반 [스티커] 재열기 시 교체 모드가 남지 않는다
  const mobilePage = await openEditor(SCREENS[1]);
  await mobilePage.waitFor("[스티커] 열기", clickButton, "스티커");
  const [mFirstSrc, mSecondSrc] = await mobilePage.waitFor("모바일 스티커 2종 준비", () => {
    const buttons = [...document.querySelectorAll('.app-mobile-sheet img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .filter(({ button }) => button && !button.disabled);
    if (buttons.length < 2) return null;
    buttons[0].button.click();
    return [buttons[0].img.getAttribute("src"), buttons[1].img.getAttribute("src")];
  });
  await mobilePage.waitFor("시트 닫힘 및 [다른 모양으로 바꾸기] 표시", () => (
    !document.querySelector(".app-mobile-sheet")
    && [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "다른 모양으로 바꾸기")
  ));
  await pressButton(mobilePage, "다른 모양으로 바꾸기");
  await mobilePage.waitFor("교체 모드 자동 활성화된 스티커 시트", () => (
    [...document.querySelectorAll(".app-mobile-sheet button")].some(
      (b) => b.textContent.trim().includes("고른 스티커 바꾸기") && b.getAttribute("aria-pressed") === "true",
    )
  ));
  await mobilePage.waitFor("바꿀 스티커가 준비되면 한 번 누르기", (targetSrc) => {
    const target = [...document.querySelectorAll('.app-mobile-sheet img[alt^="기본 스티커 스티커"]')]
      .map((img) => ({ img, button: img.closest("button") }))
      .find(({ img, button }) => button && !button.disabled && img.getAttribute("src") === targetSrc);
    if (!target) return false;
    target.button.click();
    return true;
  }, mSecondSrc);
  await mobilePage.waitFor("1-탭 스티커 교체 완료", (expectedSrc, prevSrc) => {
    const srcs = window.Konva.stages.at(-1)?.find("Image").map((n) => n.image()?.src ?? "") ?? [];
    return srcs.some((s) => s.includes(expectedSrc)) && !srcs.some((s) => s.includes(prevSrc));
  }, mSecondSrc, mFirstSrc);
  // 교체 완료 후 일반 [스티커] 버튼을 눌렀을 때 교체 모드가 오동작으로 켜져 있지 않아야 한다
  await mobilePage.waitFor("교체 완료 후 시트 닫힘", () => !document.querySelector(".app-mobile-sheet"));
  await mobilePage.waitFor("일반 [스티커] 다시 열기", clickButton, "스티커");
  const reopenReplaceState = await mobilePage.waitFor("일반 열기 시 교체 모드 OFF 확인", () => {
    const btn = [...document.querySelectorAll(".app-mobile-sheet button")].find((b) => b.textContent.trim().includes("고른 스티커 바꾸기"));
    return btn ? btn.getAttribute("aria-pressed") : null;
  });
  assert.equal(reopenReplaceState, "false", "일반 [스티커] 열기에서는 교체 모드가 자동으로 켜져 있으면 안 됩니다");
});

test("여러 장 중 첫 사진이 손상돼도 처음 읽을 수 있는 사진으로 보정을 안내한다", { skip }, async () => {
  const page = await openEditor(SCREENS[0]);
  await page.evaluate(async () => {
    const input = document.querySelector('input[type="file"][multiple]');
    const files = new window.DataTransfer();
    const picture = await (await window.fetch("/tutorial/sticker-demo-still.png")).blob();
    files.items.add(new window.File(["broken"], "bad.png", { type: "image/png" }));
    files.items.add(new window.File([picture], "family.png", { type: "image/png" }));
    input.files = files.files;
    input.dispatchEvent(new window.Event("change", { bubbles: true }));
  });
  await page.waitFor("첫 칸 다시 고르기", () => document.body.innerText.includes("1번 칸 사진 다시 고르기"));
  await waitForFaceGuide(page);
  assert.equal(await page.evaluate(() => document.querySelector("button.tutorial-highlight")?.disabled), false);
  await page.key("Escape");
  await waitForGuideClosed(page);
});

for (const [index, screen] of SCREENS.entries()) {
  test(`${screen.name}: 첫 사진의 얼굴 보정 안내는 즉시 닫히고 다음 사진에는 반복되지 않는다`, { skip }, async () => {
    const page = await openEditor(screen);
    assert.equal(await page.evaluate(() => !!document.querySelector("#tutorial-title")), false);
    await choosePhoto(page, 1);
    await waitForFaceGuide(page);
    const details = await page.waitFor("안내 위치와 시연", (landscape) => {
      const guide = document.querySelector('[aria-labelledby="tutorial-title"]');
      const img = guide?.querySelector("img");
      if (!guide || (!landscape && !img?.naturalWidth)) return null;
      const rect = guide.getBoundingClientRect();
      const highlight = document.querySelector("button.tutorial-highlight");
      const target = highlight?.getBoundingClientRect();
      if (!target) return null;
      return {
        fits: rect.top >= 0 && rect.bottom <= window.innerHeight && rect.left >= 0 && rect.right <= window.innerWidth,
        clear: rect.right <= target.left || rect.bottom <= target.top,
        image: img?.getAttribute("src") ?? null,
        highlight: highlight.textContent.trim(),
        focused: guide.contains(document.activeElement),
        analyzed: window.performance.getEntriesByType("resource").some((entry) => entry.name.includes("/mediapipe/face/")),
      };
    }, screen.height < 500);
    assert.deepEqual(details, {
      fits: true, clear: true, image: screen.height < 500 ? null : "/tutorial/face-demo.webp",
      highlight: "AI 얼굴 보정", focused: true, analyzed: false,
    });
    if (index === 0) await page.key("Escape");
    else if (index === 1) await page.press(5, 5);
    else await pressButton(page, "닫기");
    await waitForGuideClosed(page);
    await choosePhoto(page, 2);
    await page.waitFor("둘째 사진 준비", () => [...document.querySelectorAll("button")].some((button) =>
      !button.disabled && button.textContent.trim() === "AI 얼굴 보정"));
    assert.equal(await page.evaluate(() => !!document.querySelector("#tutorial-title")), false);
  });
}

// 실제 모델로 저장소에 있는 튜토리얼 속 3인 가족을 찾습니다. 개인 사진은 시험 자료에 넣지 않습니다.
test("가족사진 얼굴 보정을 사람별로 확인한 뒤 한 번에 적용하고 되돌릴 수 있다", { skip }, async (t) => {
  const faceBrowser = await launchBrowser(browserPath, { webgl: true });
  t.after(() => faceBrowser.close());
  const page = await openEditor(SCREENS[0], "1컷 프레임", faceBrowser);
  await choosePhoto(page, 1);
  await waitForFaceGuide(page);
  const open = async (label) => {
    await page.waitFor("얼굴 보정 열기", clickButton, label);
    await page.waitFor("얼굴 분석 완료", () => !!document.querySelector("dialog[open]") && !document.querySelector("dialog .linear-progress"));
    const result = await page.evaluate(() => ({
      count: document.querySelectorAll("dialog[open] button[aria-label$='번째 얼굴']").length,
      message: document.querySelector("dialog").innerText,
    }));
    assert.equal(result.count, 3, result.message);
  };
  await open("보정해 보기");
  await page.waitFor("두 번째 얼굴", clickButton, "2번째 얼굴");
  await page.waitFor("보정 끄기", clickButton, "보정 끄기");
  const skin = () => page.evaluate(() => document.querySelector('dialog input[aria-label="피부톤"]').valueAsNumber);
  assert.equal(await skin(), 0);
  await page.resize(390, 844);
  await page.waitFor("좁은 화면", () => window.innerWidth === 390);
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 250)));
  assert.equal(await skin(), 0);
  await page.waitFor("첫 번째 얼굴", clickButton, "1번째 얼굴");
  assert.ok(await skin() > 0);
  await page.waitFor("적용", clickButton, "사진에 적용");
  await page.waitFor("보정 적용", () => !document.querySelector("dialog[open]") && document.body.textContent.includes("2명 보정"));
  await open("AI 얼굴 보정");
  await page.waitFor("두 번째 얼굴", clickButton, "2번째 얼굴");
  assert.equal(await skin(), 0);
  await page.waitFor("취소", clickButton, "취소");
  await page.waitFor("되돌리기", clickButton, UNDO);
  await page.waitFor("적용 전", () => !document.body.textContent.includes("2명 보정") && document.body.textContent.includes("1번 칸 사진 바꾸기"));
  await page.waitFor("다시 살리기", clickButton, REDO);
  await page.waitFor("적용 후", () => document.body.textContent.includes("2명 보정"));
});

test("그래픽 가속을 쓸 수 없어도 안내를 닫고 원본을 편집할 수 있다", { skip }, async () => {
  const page = await openEditor(SCREENS[0], "1컷 프레임");
  await addPhoto(page, 1);
  await page.evaluate(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      return kind.startsWith("webgl") ? null : getContext.call(this, kind, ...args);
    };
  });
  await page.waitFor("얼굴 보정", clickButton, "AI 얼굴 보정");
  const message = await page.waitFor("그래픽 설정 안내", () => document.querySelector("dialog[open]:not(:has(.linear-progress)) [role='status']")?.textContent);
  assert.match(message, /그래픽 가속/);
  await page.waitFor("닫기", clickButton, "닫기");
  await page.waitFor("사진 색 보정", clickButton, "흑백");
  await page.waitFor("흑백 선택", () => [...document.querySelectorAll("button[aria-pressed=true]")].some((button) => button.textContent.includes("흑백")));
});

// 새 기능 소개: 앱에 들어오면 한 장으로 먼저 뜹니다. 다른 시험은 도우미가 이 소개를 닫고 시작합니다.
// 그림이 다 오고 초점이 창 안으로 들어온 뒤의 모습을 읽습니다.
const readFeatureIntro = () => {
  const card = document.querySelector('[role="dialog"][aria-modal="true"][aria-labelledby="feature-intro-title"]');
  if (!card || document.activeElement !== card) return null;
  if ([...card.querySelectorAll("img")].some((image) => !image.complete || image.naturalWidth !== 640)) return null;
  const cardBox = card.getBoundingClientRect();
  return {
    title: document.getElementById("feature-intro-title").textContent,
    buttons: [...card.querySelectorAll("button")].map((button) => button.getAttribute("aria-label") ?? button.textContent.trim()),
    fits: cardBox.left >= 0 && cardBox.top >= 0 && cardBox.right <= window.innerWidth && cardBox.bottom <= window.innerHeight
      && card.scrollHeight <= card.clientHeight + 1 && document.documentElement.scrollWidth <= window.innerWidth,
    hasGuide: Boolean(document.querySelector("#tutorial-title")),
    highlightCount: document.querySelectorAll(".tutorial-highlight").length,
    // 소개 덮개와 (비어 있는) 사용법 안내 덮개 말고는 모두 잠겨 있어야 합니다.
    liveLayerCount: [...document.querySelectorAll(".app-container > :not([inert])")].length,
  };
};
const readFeatureIntroEvents = () => (window.dataLayer ?? [])
  .filter((item) => item[0] === "event" && String(item[1]).startsWith("feature_intro_"))
  .map((item) => [item[1], item[2].feature_id, item[2].intro_version ?? item[2].close_method]);

test("새 기능 소개: 매장 PC에서는 사용법 안내보다 먼저 뜨고, Esc로 닫으면 안내가 이어 뜨며 초점을 받는다", { skip }, async () => {
  const { port } = server.httpServer.address();
  const page = await browser.openPage({ url: `http://127.0.0.1:${port}/?ga_debug=1`, width: 1280, height: 720, isTouch: false, keepFeatureIntro: true });
  assert.deepEqual(await page.waitFor("새 기능 소개", readFeatureIntro), {
    title: "AI 얼굴 보정", buttons: ["닫기", "시작하기"], fits: true, hasGuide: false, highlightCount: 0, liveLayerCount: 2,
  });
  // Tab을 돌려도 초점이 창 안의 두 버튼을 오갑니다.
  const focused = [];
  for (let count = 0; count < 3; count += 1) {
    await page.key("Tab");
    focused.push(await page.evaluate(() => document.activeElement.getAttribute("aria-label") ?? document.activeElement.textContent.trim()));
  }
  assert.deepEqual(focused, ["닫기", "시작하기", "닫기"]);

  await page.key("Escape");
  const afterClose = await page.waitFor("사용법 안내", () => {
    const guide = document.querySelector('[aria-labelledby="tutorial-title"]');
    if (!guide || document.querySelector('[aria-labelledby="feature-intro-title"]')) return null;
    return { title: document.getElementById("tutorial-title").textContent, focused: guide.contains(document.activeElement) ? document.activeElement.textContent.trim() : null };
  });
  assert.deepEqual(afterClose, { title: "① 틀·사진 넣기", focused: "다음 →" });
  assert.deepEqual(await page.evaluate(readFeatureIntroEvents), [
    ["feature_intro_show", FEATURE_INTRO_ID, FEATURE_INTRO_VERSION], ["feature_intro_close", FEATURE_INTRO_ID, "escape"],
  ]);

  // 매장 PC는 손님이 바뀌므로 브라우저 저장소에 아무것도 남기지 않고, 다시 들어오면 또 뜹니다.
  assert.equal(await page.evaluate(() => window.localStorage.length + window.sessionStorage.length), 0);
  await page.evaluate(() => window.location.reload());
  assert.equal((await page.waitFor("다시 들어온 뒤 소개", readFeatureIntro)).hasGuide, false);
});

test("새 기능 소개: 휴대폰에서는 바깥을 눌러 닫으면 첫 화면이 그대로 나오고, 다시 들어오면 뜨지 않는다", { skip }, async () => {
  const { port } = server.httpServer.address();
  for (const { name, width, height } of [{ name: "휴대폰 세로", width: 390, height: 844 }, { name: "작은 휴대폰", width: 360, height: 640 }]) {
    const page = await browser.openPage({ url: `http://127.0.0.1:${port}/`, width, height, isTouch: true, keepFeatureIntro: true });
    assert.deepEqual(await page.waitFor(`${name} 새 기능 소개`, readFeatureIntro), {
      title: "AI 얼굴 보정", buttons: ["닫기", "시작하기"], fits: true, hasGuide: false, highlightCount: 0, liveLayerCount: 2,
    }, name);
    // 누르는 자리가 손가락에 충분히 큽니다.
    const buttonSizes = await page.evaluate(() => [...document.querySelectorAll('[aria-labelledby="feature-intro-title"] button')]
      .map((button) => Math.round(Math.min(button.getBoundingClientRect().width, button.getBoundingClientRect().height))));
    assert.ok(buttonSizes.every((size) => size >= 44), `${name} 버튼 크기 ${buttonSizes}`);

    await page.press(6, 6);
    await page.waitFor(`${name} 소개 닫힘`, () => !document.querySelector('[aria-labelledby="feature-intro-title"]'));
    // 남는 것은 본 판 하나뿐입니다.
    assert.deepEqual(await page.evaluate(() => ({
      hasGuide: Boolean(document.querySelector("#tutorial-title")),
      inertCount: document.querySelectorAll(".app-container > [inert]").length,
      saved: Object.entries(window.localStorage),
      sessionCount: window.sessionStorage.length,
    })), { hasGuide: false, inertCount: 0, saved: [[FEATURE_INTRO_STORAGE_KEY, FEATURE_INTRO_SEEN_VALUE]], sessionCount: 0 }, name);

    await page.evaluate(() => { window.isBeforeReload = true; window.location.reload(); });
    await page.waitFor(`${name} 다시 들어온 첫 화면`, () => !window.isBeforeReload && Boolean(document.querySelector(".app-container button")));
    assert.equal(await page.evaluate(() => Boolean(document.querySelector('[aria-labelledby="feature-intro-title"]'))), false, name);
  }
});
