/* global document, requestAnimationFrame, window -- 아래 화면 함수들은 브라우저 안에서 돕니다 */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { createServer } from "vite";

import { findBrowser, launchBrowser } from "../helpers/browserPage.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const PHOTO = fileURLToPath(new URL("../../public/tutorial/erase-demo-still.png", import.meta.url));
const PANEL_PHOTO_INPUT = 'button + input[type="file"]'; // 내 사진 스티커 화면의 [사진 넣기]
const SCREENS = [
  { name: "데스크톱", width: 1920, height: 1080, isTouch: false },
  { name: "휴대폰 세로", width: 390, height: 844, isTouch: true },
  { name: "낮은 가로", width: 844, height: 390, isTouch: true },
  { name: "주소창이 있는 낮은 가로", width: 844, height: 340, isTouch: true },
];

// 배치만 보는 시험이라 모델 대신 정해진 결과를 줍니다: 사람은 못 찾고, 누른 점 둘레의 동그라미를 찾습니다.
const FAKE_SEGMENTATION = `
export const preloadSegmentation = async () => {};
export const preloadPointSegmentation = async () => {};
export const abandonPendingSegmenters = () => {};
export const waitForSegmenter = async () => true;
export const segmentEveryone = async ({ width, height }) => new Float32Array(width * height);
export const segmentAtPoint = async ({ width, height }, point) => Float32Array.from({ length: width * height }, (_, index) => (
  Math.hypot((index % width) - point.x * width, Math.floor(index / width) - point.y * height) < Math.min(width, height) * 0.3 ? 1 : 0
));`;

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
    cacheDir: "node_modules/.vite-browser-test",
    plugins: [react(), { name: "fake-segmentation", enforce: "pre", load: (id) => (id.endsWith("/src/photo/segmentation.ts") ? FAKE_SEGMENTATION : null) }],
    server: { host: "127.0.0.1", port: 0, hmr: false, watch: null },
  });
  await server.listen();
  browser = await launchBrowser(browserPath);
});

after(async () => {
  await browser?.close();
  await server?.close();
});

// 화면에 보이고 다른 것에 가리지 않아 실제로 눌리는 넓이의 비율(0~1). 버튼이 없으면 null입니다.
const getClickableRatio = (label) => {
  const button = [...document.querySelectorAll("button")].find((item) => item.textContent.trim() === label);
  if (!button) return null;
  const { left, top, width, height } = button.getBoundingClientRect();
  let hits = 0;
  let total = 0;
  for (let y = top + 2; y < top + height - 1; y += 4) {
    for (let x = left + 2; x < left + width - 1; x += 4) {
      total += 1;
      if (button.contains(document.elementFromPoint(x, y))) hits += 1;
    }
  }
  return hits / total;
};

const clickButton = (name) => {
  const button = [...document.querySelectorAll('button, [role="button"]')]
    .find((item) => item.getClientRects().length > 0 && (item.getAttribute("aria-label") ?? item.textContent).includes(name));
  button?.click();
  return Boolean(button);
};

const openAutoCenterResult = async ({ width, height, isTouch }, frameName = "4컷 세로 1") => {
  const { port } = server.httpServer.address();
  const page = await browser.openPage({ url: `http://127.0.0.1:${port}/`, width, height, isTouch });
  const tutorialSteps = isTouch ? [] : ["건너뛰기"]; // 휴대폰 배치에서는 튜토리얼이 저절로 뜨지 않습니다
  for (const name of [...tutorialSteps, frameName.slice(0, 2), frameName, "사진 스티커"]) await page.waitFor(`[${name}]`, clickButton, name);
  await page.waitFor("사진 넣는 자리", (selector) => document.querySelector(selector) !== null, PANEL_PHOTO_INPUT);
  await page.setFile(PANEL_PHOTO_INPUT, PHOTO);
  await page.waitFor("[오리기]", clickButton, "1번째 사진으로");
  await page.waitFor("붙은 스티커의 안내", () => document.querySelector("[data-center-cutout-notice]") !== null);
  await page.evaluate(() => new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(resolve)); }));
  return page;
};

for (const screen of SCREENS) {
  test(`${screen.name}(${screen.width}×${screen.height}): 자동으로 가운데 것을 오린 직후 [작게]·[크게]·[눌러서 고르기]가 굴리지 않아도 모두 눌린다`, { skip }, async () => {
    const page = await openAutoCenterResult(screen);
    for (const label of ["작게", "크게", "눌러서 고르기"]) {
      const ratio = await page.evaluate(getClickableRatio, label);
      assert.ok(ratio !== null && ratio > 0.95, `[${label}]에서 눌리는 넓이가 ${ratio === null ? "없음" : `${Math.round(ratio * 100)}%`}입니다.`);
    }
  });
}

for (const screen of SCREENS.slice(0, 3)) {
  for (const frameName of ["4컷 세로 1", "2컷 가로"]) {
    test(`${screen.name}(${screen.width}×${screen.height}) ${frameName}: 눌러서 고르기 안내가 누를 사진을 덮지 않는다`, { skip }, async () => {
      const page = await openAutoCenterResult(screen, frameName);
      await page.waitFor("[눌러서 고르기]", clickButton, "눌러서 고르기");
      const { guide, photo } = await page.waitFor("사진 위 안내", () => {
        const guideElement = document.querySelector("p.tutorial-highlight");
        const stage = window.Konva.stages.at(-1);
        const pickTarget = stage.find("Rect").find((rect) => rect.eventListeners.pointerdown && rect.fill() === "transparent");
        if (!guideElement || !pickTarget) return null;
        const stageBox = stage.container().getBoundingClientRect();
        const guideBox = guideElement.getBoundingClientRect();
        return {
          guide: { right: guideBox.right - stageBox.left, bottom: guideBox.bottom - stageBox.top },
          photo: pickTarget.getClientRect(),
        };
      });
      assert.ok(guide.bottom <= photo.y || guide.right <= photo.x, `안내(오른쪽 ${guide.right}, 아래 ${guide.bottom})가 사진(${JSON.stringify(photo)})을 덮습니다.`);
    });
  }
}

for (const screen of SCREENS.slice(0, 3)) {
  test(`${screen.name}(${screen.width}×${screen.height}) 2컷 가로: 가운데 붙은 스티커의 손잡이 다섯 개가 모두 캔버스 안에 있다`, { skip }, async () => {
    const page = await openAutoCenterResult(screen, "2컷 가로");
    const { stageSize, handles } = await page.evaluate(() => {
      const stage = window.Konva.stages.at(-1);
      return {
        stageSize: stage.size(),
        handles: stage.find("._anchor").filter((anchor) => anchor.isVisible()).map((anchor) => ({ name: anchor.name().split(" ")[0], ...anchor.getClientRect() })),
      };
    });
    assert.equal(handles.length, 5);
    for (const { name, x, y, width, height } of handles) {
      const isInside = x >= -0.01 && y >= -0.01 && x + width <= stageSize.width + 0.01 && y + height <= stageSize.height + 0.01;
      assert.ok(isInside, `${name} 손잡이가 잘립니다: ${JSON.stringify({ x, y, width, height, stageSize })}`);
    }
  });
}

test("휴대폰 세로(390×844): 내 사진 스티커 모달 시트에서 키보드로 [이 스티커 지우기]를 누르면 초점이 모달 안에 머문다", { skip }, async () => {
  const page = await openAutoCenterResult(SCREENS[1]);
  await page.waitFor("내 사진 시트 다시 열기", clickButton, "사진 스티커");
  await page.waitFor("모달 시트 안 [이 스티커 지우기] 초점", () => {
    const dialog = document.querySelector('[role="dialog"]');
    const delBtn = [...(dialog?.querySelectorAll("button") ?? [])].find((button) => button.textContent.trim() === "이 스티커 지우기");
    if (!delBtn) return false;
    delBtn.focus();
    return document.activeElement === delBtn;
  });
  await page.key("Enter");
  await page.waitFor("[이 스티커 지우기] 사라짐", () => {
    const dialog = document.querySelector('[role="dialog"]');
    return dialog && ![...dialog.querySelectorAll("button")].some((button) => button.textContent.trim() === "이 스티커 지우기");
  });
  const focusState = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const active = document.activeElement;
    return {
      isInsideDialog: Boolean(dialog && active && dialog.contains(active)),
      activeTag: active?.tagName ?? "",
    };
  });
  assert.equal(focusState.isInsideDialog, true, `초점이 모달 바깥으로 이탈했습니다: ${JSON.stringify(focusState)}`);
  assert.notEqual(focusState.activeTag, "BODY");
});
