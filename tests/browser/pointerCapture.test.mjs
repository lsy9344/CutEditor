/* global document, window -- 아래 화면 함수들은 브라우저 안에서 돕니다 */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { createServer } from "vite";

import { findBrowser, launchBrowser } from "../helpers/browserPage.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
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
    cacheDir: "node_modules/.vite-browser-test-pointer", // 다른 화면 시험과 같은 때 돌아도 미리 묶은 파일이 겹치지 않게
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
  const button = [...document.querySelectorAll('button, [role="button"]')]
    .find((item) => item.getClientRects().length > 0 && (item.getAttribute("aria-label") ?? item.textContent).includes(name));
  button?.click();
  return Boolean(button);
};

const clickFirstSticker = () => {
  const stickerButton = document.querySelector('img[alt^="기본 스티커 스티커"]')?.closest("button");
  if (!stickerButton || stickerButton.disabled) return false;
  stickerButton.click();
  return true;
};

// 고른 스티커의 손잡이 하나와 캔버스 가운데의 화면 좌표(손잡이가 실제 노드에 붙어 화면 안에 놓인 뒤 반환)
const getHandleAndCanvasPoints = () => {
  const stage = window.Konva.stages.at(-1);
  const handle = stage?.find("._anchor").find((anchor) => anchor.isVisible() && anchor.name().startsWith("bottom-right"));
  if (!handle) return null;
  const stageBox = stage.container().getBoundingClientRect();
  const handleBox = handle.getClientRect();
  if (handleBox.x < 0 || handleBox.y < 0 || handleBox.x > stageBox.width || handleBox.y > stageBox.height) return null;
  return {
    handle: { x: stageBox.left + handleBox.x + handleBox.width / 2, y: stageBox.top + handleBox.y + handleBox.height / 2 },
    canvas: { x: stageBox.left + stageBox.width / 2, y: stageBox.top + stageBox.height / 2 },
  };
};

// 운영 오류(TypeError: Cannot read properties of null — Transformer 손잡이의 mouseenter)를 되짚습니다.
test("손잡이를 누른 채 캔버스 밖에서 떼고 스티커를 지운 뒤 캔버스로 돌아와도 오류가 나지 않는다", { skip }, async () => {
  const { port } = server.httpServer.address();
  const page = await browser.openPage({ url: `http://127.0.0.1:${port}/`, width: 1920, height: 1080, isTouch: false });
  for (const name of ["건너뛰기", "4컷", "4컷 세로 1"]) await page.waitFor(`[${name}]`, clickButton, name);
  await page.waitFor("[스티커]", () => {
    const stickerMenu = [...document.querySelectorAll("button")].find((button) => button.textContent.trim() === "스티커");
    stickerMenu?.click();
    return Boolean(stickerMenu);
  });
  await page.waitFor("첫 스티커", clickFirstSticker);
  const points = await page.waitFor("스티커 손잡이", getHandleAndCanvasPoints);
  await page.evaluate(() => {
    window.pageErrors = [];
    window.addEventListener("error", (event) => window.pageErrors.push(event.message));
  });

  await page.mouse("mouseMoved", points.handle.x, points.handle.y);
  await page.mouse("mousePressed", points.handle.x, points.handle.y, true);
  await page.mouse("mouseMoved", 4, 4, true);
  await page.mouse("mouseReleased", 4, 4); // 캔버스 밖(화면 왼쪽 위 모서리)에서 뗍니다
  await page.waitFor("[이 스티커 지우기]", clickButton, "이 스티커 지우기");
  await page.waitFor("손잡이가 사라짐", () => window.Konva.stages.at(-1).find("._anchor").length === 0);
  await page.mouse("mouseMoved", points.canvas.x, points.canvas.y);
  await page.mouse("mouseMoved", points.canvas.x + 10, points.canvas.y + 10);

  assert.deepEqual(await page.evaluate(() => window.pageErrors), []);
});

test("손잡이 위에 마우스를 올린 채(또는 누른 채) Delete 키로 스티커를 지우고 마우스를 움직여도 mouseout null 오류가 나지 않는다", { skip }, async () => {
  const { port } = server.httpServer.address();
  const page = await browser.openPage({ url: `http://127.0.0.1:${port}/`, width: 1920, height: 1080, isTouch: false });
  for (const name of ["건너뛰기", "4컷", "4컷 세로 1"]) await page.waitFor(`[${name}]`, clickButton, name);
  await page.waitFor("[스티커]", () => {
    const stickerMenu = [...document.querySelectorAll("button")].find((button) => button.textContent.trim() === "스티커");
    stickerMenu?.click();
    return Boolean(stickerMenu);
  });
  await page.waitFor("첫 스티커", clickFirstSticker);
  const firstPoints = await page.waitFor("첫 스티커 손잡이", getHandleAndCanvasPoints);
  await page.evaluate(() => {
    window.pageErrors = [];
    window.addEventListener("error", (event) => window.pageErrors.push(event.message));
  });

  // 1) 호버 중 Delete 키로 삭제 후 마우스 이동
  await page.evaluate(() => document.querySelector('[data-focus-return="canvas"]')?.focus());
  await page.mouse("mouseMoved", firstPoints.handle.x, firstPoints.handle.y);
  await page.key("Delete");
  await page.waitFor("손잡이 사라짐(호버 삭제)", () => window.Konva.stages.at(-1).find("._anchor").length === 0);
  await page.mouse("mouseMoved", firstPoints.canvas.x, firstPoints.canvas.y);
  await page.mouse("mouseMoved", 4, 4);

  // 2) 손잡이를 누른 채 Delete 키로 삭제 후 마우스 이동
  await page.waitFor("둘째 스티커", clickFirstSticker);
  const secondPoints = await page.waitFor("둘째 스티커 손잡이", getHandleAndCanvasPoints);
  await page.evaluate(() => document.querySelector('[data-focus-return="canvas"]')?.focus());
  await page.mouse("mouseMoved", secondPoints.handle.x, secondPoints.handle.y);
  await page.mouse("mousePressed", secondPoints.handle.x, secondPoints.handle.y, true);
  await page.key("Delete");
  await page.waitFor("손잡이 사라짐(드래그 중 삭제)", () => window.Konva.stages.at(-1).find("._anchor").length === 0);
  await page.mouse("mouseMoved", secondPoints.canvas.x, secondPoints.canvas.y, true);
  await page.mouse("mouseReleased", secondPoints.canvas.x, secondPoints.canvas.y);
  await page.mouse("mouseMoved", 4, 4);

  assert.deepEqual(await page.evaluate(() => window.pageErrors), []);
});

test("글씨 손잡이 위에 마우스를 올린 채 [글씨 지우기]를 누르고 마우스를 움직여도 오류가 나지 않는다", { skip }, async () => {
  const { port } = server.httpServer.address();
  const page = await browser.openPage({ url: `http://127.0.0.1:${port}/`, width: 1920, height: 1080, isTouch: false });
  for (const name of ["건너뛰기", "4컷", "4컷 세로 1"]) await page.waitFor(`[${name}]`, clickButton, name);
  await page.waitFor("[글씨]", () => {
    const textMenu = [...document.querySelectorAll("button")].find((button) => button.textContent.trim() === "글씨");
    textMenu?.click();
    return Boolean(textMenu);
  });
  await page.waitFor("추천 문구", clickButton, "평생 함께 해♥");
  await page.waitFor("[글씨 넣기]", clickButton, "글씨 넣기");
  const points = await page.waitFor("글씨 손잡이", getHandleAndCanvasPoints);
  await page.evaluate(() => {
    window.pageErrors = [];
    window.addEventListener("error", (event) => window.pageErrors.push(event.message));
  });

  await page.mouse("mouseMoved", points.handle.x, points.handle.y);
  await page.waitFor("[글씨 지우기]", clickButton, "글씨 지우기");
  await page.waitFor("글씨 손잡이 사라짐", () => window.Konva.stages.at(-1).find("._anchor").length === 0);
  await page.mouse("mouseMoved", points.canvas.x, points.canvas.y);
  await page.mouse("mouseMoved", 4, 4);

  assert.deepEqual(await page.evaluate(() => window.pageErrors), []);
});
