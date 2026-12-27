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

test("스티커·글씨 변환 중 리렌더가 발생해도 배율이 폭주하지 않고, 끌기·변환 중 tr.nodes 재설정 스래싱이 없다", { skip }, async () => {
  const { port } = server.httpServer.address();
  const page = await browser.openPage({ url: `http://127.0.0.1:${port}/`, width: 1920, height: 1080, isTouch: false });
  for (const name of ["건너뛰기", "4컷", "4컷 세로 1"]) await page.waitFor(`[${name}]`, clickButton, name);
  await page.evaluate(() => {
    window.pageErrors = [];
    window.addEventListener("error", (event) => window.pageErrors.push(event.message));
  });

  // 1) 스티커 변환 중 리렌더 & 스티커 끌기 스래싱 점검
  await page.waitFor("[스티커]", () => {
    const stickerMenu = [...document.querySelectorAll("button")].find((button) => button.textContent.trim() === "스티커");
    stickerMenu?.click();
    return Boolean(stickerMenu);
  });
  await page.waitFor("첫 스티커", clickFirstSticker);
  const stickerPoints = await page.waitFor("스티커 손잡이", getHandleAndCanvasPoints);

  const stickerBefore = await page.evaluate(() => {
    const stage = window.Konva.stages.at(-1);
    const tr = stage.findOne("Transformer");
    const node = tr.nodes()[0];
    window.__stickerNodesSetCalls = 0;
    const originalNodes = tr.nodes.bind(tr);
    tr.nodes = (...args) => {
      if (args.length > 0) window.__stickerNodesSetCalls += 1;
      return originalNodes(...args);
    };
    const box = node.getClientRect();
    const stageBox = stage.container().getBoundingClientRect();
    return {
      scaleX: Math.abs(node.scaleX()),
      width: box.width,
      center: { x: stageBox.left + box.x + box.width / 2, y: stageBox.top + box.y + box.height / 2 },
    };
  });

  // 손잡이를 잡고 소폭(+24px) 끌어 늘리는 도중 실제 리렌더(창 크기 변경 + 패널 상태 토글)를 유발합니다.
  await page.mouse("mouseMoved", stickerPoints.handle.x, stickerPoints.handle.y);
  await page.mouse("mousePressed", stickerPoints.handle.x, stickerPoints.handle.y, true);
  await page.mouse("mouseMoved", stickerPoints.handle.x + 12, stickerPoints.handle.y + 12, true);
  await page.resize(1880, 1080);
  await page.evaluate(() => {
    const toggleBtn = [...document.querySelectorAll("button")].find((button) => button.textContent.trim().includes("고른 스티커 바꾸기"));
    toggleBtn?.click();
  });
  await new Promise((resolve) => { setTimeout(resolve, 60); });
  const isTransformingMidSticker = await page.evaluate(() => window.Konva.stages.at(-1).findOne("Transformer")?.isTransforming() ?? false);
  await page.mouse("mouseMoved", stickerPoints.handle.x + 24, stickerPoints.handle.y + 24, true);
  await page.mouse("mouseReleased", stickerPoints.handle.x + 24, stickerPoints.handle.y + 24);
  await new Promise((resolve) => { setTimeout(resolve, 80); });

  const stickerAfterTransform = await page.evaluate(() => {
    const stage = window.Konva.stages.at(-1);
    const tr = stage.findOne("Transformer");
    const node = tr?.nodes()[0];
    const box = node?.getClientRect();
    const stageBox = stage.container().getBoundingClientRect();
    return {
      scaleX: node ? Math.abs(node.scaleX()) : 0,
      width: box?.width ?? 0,
      nodesSetCalls: window.__stickerNodesSetCalls,
      center: box ? { x: stageBox.left + box.x + box.width / 2, y: stageBox.top + box.y + box.height / 2 } : null,
    };
  });
  assert.equal(isTransformingMidSticker, true, "리렌더가 일어나도 스티커 변환 상태가 끊기지 않아야 합니다");
  assert.equal(stickerAfterTransform.nodesSetCalls, 0, "스티커 변환 중 tr.nodes가 재설정되면 안 됩니다");
  const stickerRatio = stickerAfterTransform.scaleX / stickerBefore.scaleX;
  assert.ok(stickerRatio > 1.02 && stickerRatio < 1.8, `스티커 배율이 비정상 폭주했습니다: ratio=${stickerRatio.toFixed(3)}`);

  // 스티커 본체를 여러 프레임 끌어도(onDragMove → onStickerUpdate 매 프레임 리렌더) tr.nodes 스래싱이 0회여야 함
  await page.mouse("mouseMoved", stickerAfterTransform.center.x, stickerAfterTransform.center.y);
  await page.mouse("mousePressed", stickerAfterTransform.center.x, stickerAfterTransform.center.y, true);
  for (let step = 1; step <= 5; step += 1) {
    await page.mouse("mouseMoved", stickerAfterTransform.center.x + step * 8, stickerAfterTransform.center.y + step * 6, true);
  }
  await page.mouse("mouseReleased", stickerAfterTransform.center.x + 40, stickerAfterTransform.center.y + 30);
  await new Promise((resolve) => { setTimeout(resolve, 60); });
  const dragNodesSetCalls = await page.evaluate(() => window.__stickerNodesSetCalls);
  assert.equal(dragNodesSetCalls, 0, "스티커 끌기 중 tr.nodes 재설정 스래싱이 발생하면 안 됩니다");

  // 2) 글씨 변환 중 리렌더 안정성 점검
  await page.resize(1920, 1080);
  await page.waitFor("[글씨]", () => {
    const textMenu = [...document.querySelectorAll("button")].find((button) => button.textContent.trim() === "글씨");
    textMenu?.click();
    return Boolean(textMenu);
  });
  await page.waitFor("추천 문구", clickButton, "평생 함께 해♥");
  await page.waitFor("[글씨 넣기]", clickButton, "글씨 넣기");
  const textPoints = await page.waitFor("글씨 손잡이", getHandleAndCanvasPoints);

  const textBefore = await page.evaluate(() => {
    const stage = window.Konva.stages.at(-1);
    const tr = stage.findOne("Transformer");
    const node = tr.nodes()[0];
    window.__textNodesSetCalls = 0;
    const originalNodes = tr.nodes.bind(tr);
    tr.nodes = (...args) => {
      if (args.length > 0) window.__textNodesSetCalls += 1;
      return originalNodes(...args);
    };
    return { fontSize: node.fontSize(), width: node.width() };
  });

  await page.mouse("mouseMoved", textPoints.handle.x, textPoints.handle.y);
  await page.mouse("mousePressed", textPoints.handle.x, textPoints.handle.y, true);
  await page.mouse("mouseMoved", textPoints.handle.x + 10, textPoints.handle.y + 10, true);
  await page.resize(1860, 1080);
  await page.evaluate(() => {
    const detailBtn = [...document.querySelectorAll("button")].find((button) => button.textContent.trim() === "자세히");
    detailBtn?.click();
  });
  await new Promise((resolve) => { setTimeout(resolve, 60); });
  const isTransformingMidText = await page.evaluate(() => window.Konva.stages.at(-1).findOne("Transformer")?.isTransforming() ?? false);
  await page.mouse("mouseMoved", textPoints.handle.x + 20, textPoints.handle.y + 20, true);
  await page.mouse("mouseReleased", textPoints.handle.x + 20, textPoints.handle.y + 20);
  await new Promise((resolve) => { setTimeout(resolve, 80); });

  const textAfter = await page.evaluate(() => {
    const stage = window.Konva.stages.at(-1);
    const tr = stage.findOne("Transformer");
    const node = tr?.nodes()[0];
    return {
      fontSize: node?.fontSize() ?? 0,
      width: node?.width() ?? 0,
      nodesSetCalls: window.__textNodesSetCalls,
    };
  });
  assert.equal(isTransformingMidText, true, "리렌더가 일어나도 글씨 변환 상태가 끊기지 않아야 합니다");
  assert.equal(textAfter.nodesSetCalls, 0, "글씨 변환 중 tr.nodes가 재설정되면 안 됩니다");
  const textRatio = textAfter.fontSize / textBefore.fontSize;
  assert.ok(textRatio > 1.0 && textRatio < 1.35, `글씨 크기가 소폭 드래그에 비정상 폭주했습니다: before=${textBefore.fontSize}, after=${textAfter.fontSize}, ratio=${textRatio.toFixed(3)}`);
  assert.deepEqual(await page.evaluate(() => window.pageErrors), []);
});

test("스티커·글씨 회전 손잡이(rotater)를 돌리는 중 창 높이 변경으로 배율·rotateAnchorOffset이 바뀌어도 변환이 유지되고 크기가 폭주하지 않는다", { skip }, async () => {
  const { port } = server.httpServer.address();
  const page = await browser.openPage({ url: `http://127.0.0.1:${port}/`, width: 1920, height: 1080, isTouch: false });
  for (const name of ["건너뛰기", "4컷", "4컷 세로 1"]) await page.waitFor(`[${name}]`, clickButton, name);
  await page.evaluate(() => {
    window.pageErrors = [];
    window.addEventListener("error", (event) => window.pageErrors.push(event.message));
  });

  const getRotaterPoint = () => {
    const stage = window.Konva.stages.at(-1);
    const tr = stage?.findOne("Transformer");
    const rotater = tr?.findOne(".rotater");
    if (!rotater || !rotater.isVisible()) return null;
    const stageBox = stage.container().getBoundingClientRect();
    const box = rotater.getClientRect();
    return { x: stageBox.left + box.x + box.width / 2, y: stageBox.top + box.y + box.height / 2 };
  };

  // 1) 스티커 회전 손잡이 + 높이 리사이즈(stageView.scale·rotateAnchorOffset 동시 변경)
  await page.waitFor("[스티커]", () => {
    const stickerMenu = [...document.querySelectorAll("button")].find((button) => button.textContent.trim() === "스티커");
    stickerMenu?.click();
    return Boolean(stickerMenu);
  });
  await page.waitFor("첫 스티커", clickFirstSticker);
  const stickerRotater = await page.waitFor("스티커 회전 손잡이", getRotaterPoint);

  const stickerBefore = await page.evaluate(() => {
    const stage = window.Konva.stages.at(-1);
    const tr = stage.findOne("Transformer");
    const node = tr.nodes()[0];
    window.__rotNodesSet = 0;
    const originalNodes = tr.nodes.bind(tr);
    tr.nodes = (...args) => {
      if (args.length > 0) window.__rotNodesSet += 1;
      return originalNodes(...args);
    };
    return { scaleX: Math.abs(node.scaleX()), stageScale: stage.scaleX() };
  });

  await page.mouse("mouseMoved", stickerRotater.x, stickerRotater.y);
  await page.mouse("mousePressed", stickerRotater.x, stickerRotater.y, true);
  await page.mouse("mouseMoved", stickerRotater.x + 30, stickerRotater.y + 15, true);
  await page.resize(1920, 820);
  await new Promise((resolve) => { setTimeout(resolve, 80); });
  const stickerMid = await page.evaluate(() => {
    const stage = window.Konva.stages.at(-1);
    return { isTransforming: stage.findOne("Transformer")?.isTransforming() ?? false, stageScale: stage.scaleX() };
  });
  await page.mouse("mouseMoved", stickerRotater.x + 60, stickerRotater.y + 40, true);
  await page.mouse("mouseReleased", stickerRotater.x + 60, stickerRotater.y + 40);
  await new Promise((resolve) => { setTimeout(resolve, 80); });

  const stickerAfter = await page.evaluate(() => {
    const stage = window.Konva.stages.at(-1);
    const node = stage.findOne("Transformer")?.nodes()[0];
    return {
      scaleX: node ? Math.abs(node.scaleX()) : 0,
      rotation: node?.rotation() ?? 0,
      nodesSetCalls: window.__rotNodesSet,
    };
  });
  assert.notEqual(stickerMid.stageScale, stickerBefore.stageScale, "창 높이 변경으로 stage 배율이 실제로 바뀌어야 합니다");
  assert.equal(stickerMid.isTransforming, true, "회전 중 리렌더가 일어나도 스티커 변환이 끊기지 않아야 합니다");
  assert.equal(stickerAfter.nodesSetCalls, 0, "회전 중 tr.nodes가 재설정되면 안 됩니다");
  assert.ok(Math.abs(stickerAfter.scaleX - stickerBefore.scaleX) < 1e-4, `회전만 했는데 스티커 크기가 변했습니다: before=${stickerBefore.scaleX}, after=${stickerAfter.scaleX}`);
  assert.ok(Math.abs(stickerAfter.rotation) > 5, `스티커가 실제로 회전해야 합니다: rotation=${stickerAfter.rotation}`);

  // 2) 글씨 회전 손잡이 + 높이 리사이즈
  await page.resize(1920, 1080);
  await page.waitFor("[글씨]", () => {
    const textMenu = [...document.querySelectorAll("button")].find((button) => button.textContent.trim() === "글씨");
    textMenu?.click();
    return Boolean(textMenu);
  });
  await page.waitFor("추천 문구", clickButton, "평생 함께 해♥");
  await page.waitFor("[글씨 넣기]", clickButton, "글씨 넣기");
  const textRotater = await page.waitFor("글씨 회전 손잡이", getRotaterPoint);

  const textBefore = await page.evaluate(() => {
    const stage = window.Konva.stages.at(-1);
    const tr = stage.findOne("Transformer");
    const node = tr.nodes()[0];
    window.__textRotNodesSet = 0;
    const originalNodes = tr.nodes.bind(tr);
    tr.nodes = (...args) => {
      if (args.length > 0) window.__textRotNodesSet += 1;
      return originalNodes(...args);
    };
    return { fontSize: node.fontSize() };
  });

  await page.mouse("mouseMoved", textRotater.x, textRotater.y);
  await page.mouse("mousePressed", textRotater.x, textRotater.y, true);
  await page.mouse("mouseMoved", textRotater.x + 28, textRotater.y + 16, true);
  await page.resize(1920, 820);
  await new Promise((resolve) => { setTimeout(resolve, 80); });
  const textMidTransforming = await page.evaluate(() => window.Konva.stages.at(-1).findOne("Transformer")?.isTransforming() ?? false);
  await page.mouse("mouseMoved", textRotater.x + 56, textRotater.y + 36, true);
  await page.mouse("mouseReleased", textRotater.x + 56, textRotater.y + 36);
  await new Promise((resolve) => { setTimeout(resolve, 80); });

  const textAfter = await page.evaluate(() => {
    const stage = window.Konva.stages.at(-1);
    const node = stage.findOne("Transformer")?.nodes()[0];
    return {
      fontSize: node?.fontSize() ?? 0,
      rotation: node?.rotation() ?? 0,
      nodesSetCalls: window.__textRotNodesSet,
    };
  });
  assert.equal(textMidTransforming, true, "회전 중 리렌더가 일어나도 글씨 변환이 끊기지 않아야 합니다");
  assert.equal(textAfter.nodesSetCalls, 0, "글씨 회전 중 tr.nodes가 재설정되면 안 됩니다");
  assert.equal(textAfter.fontSize, textBefore.fontSize, "회전만 했는데 글씨 크기가 변하면 안 됩니다");
  assert.ok(Math.abs(textAfter.rotation) > 5, `글씨가 실제로 회전해야 합니다: rotation=${textAfter.rotation}`);
  assert.deepEqual(await page.evaluate(() => window.pageErrors), []);
});
