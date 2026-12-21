/* global document, requestAnimationFrame -- 아래 화면 함수들은 브라우저 안에서 돕니다 */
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

const openAutoCenterResult = async ({ width, height, isTouch }) => {
  const { port } = server.httpServer.address();
  const page = await browser.openPage({ url: `http://127.0.0.1:${port}/`, width, height, isTouch });
  for (const name of ["건너뛰기", "4컷", "4컷 세로 1", "사진 스티커"]) await page.waitFor(`[${name}]`, clickButton, name);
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
