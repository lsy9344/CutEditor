/* global document, window -- 아래 화면 함수들은 브라우저 안에서 돕니다 */
// 매장 실행 주소로 열었을 때의 저장·안내·닫기 경고를 실제 화면에서 봅니다.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createServer as createHttpServer } from "node:http";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { createServer } from "vite";

import { findBrowser, launchBrowser } from "../helpers/browserPage.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const LAUNCH = {
  launchId: "launch-1",
  sessionId: "session-1",
  initiallySelectedAssetIds: ["original:session-1:a.jpg"],
  completion: { saveUrl: "editor-bridge://session-1/launch-1/save", cancelUrl: "editor-bridge://x", statusUrl: null, maxPayloadBytes: 1000 },
};
const PHOTO = fileURLToPath(new URL("../../public/tutorial/erase-demo-still.png", import.meta.url));
const PANEL_PHOTO_INPUT = 'button + input[type="file"]'; // 내 사진 스티커 화면의 [사진 넣기]
// 스티커 만들기는 모델 대신 정해진 결과를 줍니다: 사진 가운데의 동그라미를 사람으로 봅니다.
const FAKE_SEGMENTATION = `
const findCenter = async ({ width, height }) => Float32Array.from({ length: width * height }, (_, index) => (
  Math.hypot((index % width) - width / 2, Math.floor(index / width) - height / 2) < Math.min(width, height) * 0.3 ? 1 : 0
));
export const preloadSegmentation = async () => {};
export const preloadPointSegmentation = async () => {};
export const abandonPendingSegmenters = () => {};
export const waitForSegmenter = async () => true;
export const segmentEveryone = findCenter;
export const segmentAtPoint = findCenter;`;
const SAVE_WAITING_LINE = "사진을 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요."; // appNotice.ts의 저장 대기 문장
const NOT_IN_STORE = /매장 사진 목록에는 들어가지 않았어요/;

const browserPath = findBrowser();
const skip = browserPath ? false : "Chromium이 없습니다(CHROME_PATH로 알려 줄 수 있음)";
let server;
let browser;
let baseUrl;
let saveServer;
let saveServerHost;
const posts = []; // 편집기 서버와 저장 서버에 실제로 닿은 POST(누가, 어느 주소로, 본문 크기, 저장 번호)

// 편집기를 iframe으로 띄우고 저장 부탁을 받아 주는 가짜 매장 창입니다. 편집기와 같은 주소에서 엽니다.
const hostPage = `<!doctype html><meta charset="utf-8"><body style="margin:0"><iframe style="border:0;width:100vw;height:100vh"></iframe><script>
window.received = [];
window.importReplies = []; // 사진을 부탁받을 때마다 차례로 주는 값
addEventListener("message", ({ data, source, origin }) => {
  if (!String(data?.type).startsWith("editor.")) return;
  received.push({ type: data.type, sessionId: data.sessionId, image: data.payload?.renderedImage.value.slice(0, 22) });
  if (data.type === "editor.import_requested") source.postMessage({ type: "editor.import_selected", correlationId: data.correlationId, asset: { photoId: "SECRET-photo.jpg", previewDataUrl: importReplies.shift() } }, origin);
  if (data.type === "editor.save_requested") source.postMessage({ type: "editor.save_succeeded", correlationId: data.correlationId }, origin);
});
document.querySelector("iframe").src = "/" + location.search;
</script>`;
const recordPost = async (serverName, request) => {
  let body = "";
  for await (const chunk of request) body += chunk;
  const launchId = body.startsWith("{") ? JSON.parse(body).launchId : null;
  posts.push({ serverName, path: request.url, launchId, hasImage: body.includes("data:image/png;base64,") });
};
// 이 PC의 저장 서버 흉내. /moved로 온 저장은 다른 주소로 넘깁니다.
const answerSave = async (request, response) => {
  response.setHeader("access-control-allow-origin", "*");
  response.setHeader("access-control-allow-headers", "content-type");
  if (request.method === "POST") await recordPost("save", request);
  if (request.url === "/moved" && request.method === "POST") response.writeHead(307, { location: "/elsewhere" });
  response.end();
};
const hostPagePlugin = {
  name: "fake-store-window",
  configureServer: ({ middlewares }) => {
    middlewares.use((request, response, next) => {
      if (request.method !== "POST") return next();
      return recordPost("editor", request).then(() => response.end());
    });
    middlewares.use("/fake-store", (_request, response) => {
      response.setHeader("content-type", "text/html");
      response.end(hostPage);
    });
  },
};

before(async () => {
  if (!browserPath) return;
  server = await createServer({
    root: ROOT,
    configFile: false,
    logLevel: "error",
    cacheDir: "node_modules/.vite-browser-test-store", // 다른 화면 시험과 같은 때 돌아도 미리 묶은 파일이 겹치지 않게
    plugins: [
      react(), hostPagePlugin,
      { name: "fake-segmentation", enforce: "pre", load: (id) => (id.endsWith("/src/photo/segmentation.ts") ? FAKE_SEGMENTATION : null) },
    ],
    server: { host: "127.0.0.1", port: 0, hmr: false, watch: null },
  });
  await server.listen();
  baseUrl = `http://127.0.0.1:${server.httpServer.address().port}`;
  saveServer = createHttpServer(answerSave);
  await new Promise((resolve) => { saveServer.listen(0, "127.0.0.1", resolve); });
  saveServerHost = `127.0.0.1:${saveServer.address().port}`;
  browser = await launchBrowser(browserPath);
});

after(async () => {
  await browser?.close();
  await server?.close();
  saveServer?.close();
});

const toSearch = (launch) => (launch === undefined ? "" : `?launchContext=${encodeURIComponent(JSON.stringify(launch))}`);
const openEditor = ({ launch, isInStoreWindow = false, isPhone = false }) => browser.openPage({
  url: `${baseUrl}${isInStoreWindow ? "/fake-store" : "/"}${toSearch(launch)}`,
  width: isPhone ? 390 : 1920, height: isPhone ? 844 : 1080, isTouch: isPhone,
});

// 편집기 창은 이 화면이거나 가짜 매장 창 안의 iframe입니다.
const clickButton = (name) => {
  const editor = document.querySelector("iframe")?.contentWindow ?? window;
  const button = [...editor.document.querySelectorAll('button, [role="button"]')]
    .find((item) => item.getClientRects().length > 0 && !item.disabled && (item.getAttribute("aria-label") ?? item.textContent).trim() === name);
  button?.click();
  return Boolean(button);
};

// 위치 고르기 창은 사람이 있어야 하므로 없애고, 내려받기는 실제로 받지 않고 불렀는지만 적습니다.
const recordDownloads = () => {
  const editor = document.querySelector("iframe")?.contentWindow ?? window;
  window.downloads = [];
  editor.showSaveFilePicker = undefined;
  editor.HTMLAnchorElement.prototype.click = function click() {
    if (this.download) window.downloads.push(this.download);
  };
};
// 그림이 아직 오는 중이면 앱이 저장을 미루고 실패 안내에 기다림 문장을 붙입니다. 그때만 [다시 저장하기]를 누르고 다음 화면을 봅니다.
// 기다림 문장이 없는 실패 안내는 진짜 실패이므로 다시 누르지 않고 그대로 돌려줍니다.
const readSaveResult = (waitingLine) => {
  const { document: editorDocument } = document.querySelector("iframe")?.contentWindow ?? window;
  const text = editorDocument.body.innerText;
  if (text.includes(waitingLine)) {
    [...editorDocument.querySelectorAll("button")].find((item) => item.textContent.trim() === "다시 저장하기")?.click();
    return null;
  }
  return /저장했어요|저장하지 못했어요|사진이 준비됐어요/.test(text) ? text : null;
};
const saveEmptyFrame = async (page) => {
  await page.waitFor("[4컷]", clickButton, "4컷");
  await page.evaluate(recordDownloads);
  for (const name of ["4컷 세로 1", "저장", "빈 칸 그대로 저장하기"]) await page.waitFor(`[${name}]`, clickButton, name);
  return page.waitFor("저장 결과", readSaveResult, SAVE_WAITING_LINE);
};

// 창을 닫으려 할 때 브라우저가 물을지. 편집기가 막으면(preventDefault) 묻습니다.
const readWarning = () => {
  const editor = document.querySelector("iframe")?.contentWindow ?? window;
  const event = new editor.Event("beforeunload", { cancelable: true });
  editor.dispatchEvent(event);
  return event.defaultPrevented;
};
const typeText = () => {
  const editor = document.querySelector("iframe")?.contentWindow ?? window;
  const input = [...editor.document.querySelectorAll("textarea")].find((item) => item.getClientRects().length > 0);
  if (!input) return false;
  Object.getOwnPropertyDescriptor(editor.HTMLTextAreaElement.prototype, "value").set.call(input, "우리 가족");
  input.dispatchEvent(new editor.Event("input", { bubbles: true }));
  return true;
};
// 글씨를 넣어 저장하지 않은 작업을 만든 앞뒤로, 경고가 걸려 있는지 돌려줍니다.
const readWarnings = async (options) => {
  const page = await openEditor(options);
  for (const name of ["4컷", "4컷 세로 1"]) await page.waitFor(`[${name}]`, clickButton, name);
  const isWarnedWhenEmpty = await page.evaluate(readWarning);
  await page.waitFor("[글씨]", clickButton, "글씨");
  await page.waitFor("글씨 칸", typeText);
  await page.waitFor("[글씨 넣기]", clickButton, "글씨 넣기");
  await page.evaluate(() => new Promise((resolve) => { setTimeout(resolve, 300); })); // 넣은 글씨가 편집 상태에 들어갈 때까지
  return { isWarnedWhenEmpty, isWarnedWithWork: await page.evaluate(readWarning) };
};

// 저장 그림을 만드는 데 시험마다 몇 초씩 걸려 세 개씩 나란히 돌립니다. 화면은 시험마다 따로 엽니다.
describe("매장 실행 주소로 연 편집기", { concurrency: 3 }, () => {
  test("매장 창과 이어지지 않은 매장 실행: 이 기기에 저장하고 매장 목록에는 없다고 알린다", { skip }, async () => {
    const page = await openEditor({ launch: LAUNCH });
    const text = await saveEmptyFrame(page);
    assert.match(text, /이 기기에만 저장했어요/);
    assert.match(text, NOT_IN_STORE);
    assert.match(text, /직원에게 알려 주세요/);
    assert.doesNotMatch(text, /오늘 찍은 사진과 같은 곳에 저장했어요/);
    assert.equal((await page.evaluate(() => window.downloads)).length, 1);
  });

  test("휴대폰에서 연 매장 실행: 저장 화면에서도 매장 목록에는 없다고 알린다", { skip }, async () => {
    const text = await saveEmptyFrame(await openEditor({ launch: LAUNCH, isPhone: true }));
    assert.match(text, /사진이 준비됐어요/);
    assert.match(text, NOT_IN_STORE);
  });

  // 스티커는 원래 이 기기에만 저장하므로 매장 목록에 없다는 말을 붙이지 않습니다. 전체 작업은 저장하지 않았으니 닫기 경고는 남습니다.
  test("매장 창 없이 연 매장 실행에서 스티커만 저장: 매장 목록 안내를 붙이지 않는다", { skip }, async () => {
    const saveSticker = async (isPhone) => {
      const page = await openEditor({ launch: LAUNCH, isPhone });
      for (const name of ["4컷", "4컷 세로 1", "내 사진 스티커"]) await page.waitFor(`[${name}]`, clickButton, name);
      await page.waitFor("사진 넣는 자리", (selector) => document.querySelector(selector) !== null, PANEL_PHOTO_INPUT);
      await page.setFile(PANEL_PHOTO_INPUT, PHOTO);
      await page.waitFor("[오리기]", clickButton, "1번째 사진으로 내 사진 스티커 만들기");
      await page.evaluate(recordDownloads);
      await page.waitFor("[이 스티커만 저장]", clickButton, "이 스티커만 저장");
      const text = await page.waitFor("스티커 저장 결과", readSaveResult, SAVE_WAITING_LINE);
      return { text, isWarned: await page.evaluate(readWarning) };
    };
    const [desktop, phone] = await Promise.all([saveSticker(false), saveSticker(true)]);
    assert.match(desktop.text, /다운로드 폴더에 저장했어요/);
    assert.match(phone.text, /사진이 준비됐어요/);
    for (const { text, isWarned } of [desktop, phone]) {
      assert.doesNotMatch(text, /이 기기에만 저장했어요|매장 사진 목록에는|직원에게 알려 주세요/);
      assert.equal(isWarned, true);
    }
  });

  test("보통 주소와 자료형이 틀린 매장 주소: 오류 화면 없이 지금처럼 저장한다", { skip }, async () => {
    const texts = await Promise.all([undefined, { ...LAUNCH, sessionId: 123 }].map(async (launch) => saveEmptyFrame(await openEditor({ launch }))));
    for (const text of texts) {
      assert.match(text, /다운로드 폴더에 저장했어요/);
      assert.doesNotMatch(text, NOT_IN_STORE);
    }
  });

  test("매장 창 안: 준비를 알리고 매장 목록에 저장한다", { skip }, async () => {
    const page = await openEditor({ launch: LAUNCH, isInStoreWindow: true });
    const text = await saveEmptyFrame(page);
    assert.match(text, /오늘 찍은 사진과 같은 곳에 저장했어요/);
    assert.doesNotMatch(text, NOT_IN_STORE);
    const received = await page.evaluate(() => window.received);
    assert.ok(received.some((message) => message.type === "editor.host_ready" && message.sessionId === "session-1"));
    assert.deepEqual(received.filter((message) => message.type === "editor.save_requested").map((message) => message.image), ["data:image/png;base64,"]);
    assert.deepEqual(await page.evaluate(() => window.downloads), []);
  });

  // 저장 주소로 연 뒤 저장하고, 화면에 보인 말과 실제로 나간 POST를 함께 돌려줍니다.
  const saveTo = async (launchId, saveUrl) => {
    const text = await saveEmptyFrame(await openEditor({ launch: { ...LAUNCH, launchId, completion: { saveUrl } } }));
    return { text, posts: posts.filter((post) => post.launchId === launchId) };
  };

  test("이 PC의 저장 주소: 검사한 그 주소로 완성 사진을 한 번 보낸다", { skip }, async () => {
    const result = await saveTo("normal", `http://${saveServerHost}/save`);
    assert.deepEqual(result.posts, [{ serverName: "save", path: "/save", launchId: "normal", hasImage: true }]);
    assert.match(result.text, /오늘 찍은 사진과 같은 곳에 저장했어요/);
  });

  test("빗금이 빠진 저장 주소: 어디로도 보내지 않고 이 기기에 저장한다", { skip }, async () => {
    const results = [await saveTo("no-slash", `http:${saveServerHost}/save`), await saveTo("one-slash", `http:/${saveServerHost}/save`)];
    for (const result of results) {
      assert.deepEqual(result.posts, []);
      assert.match(result.text, NOT_IN_STORE);
    }
  });

  test("저장 서버가 다른 주소로 넘기면: 따라가지 않고 저장 실패를 알린다", { skip }, async () => {
    const { text, posts: sentPosts } = await saveTo("moved", `http://${saveServerHost}/moved`);
    assert.deepEqual(sentPosts.map((post) => post.path), ["/moved"]);
    assert.match(text, /사진을 저장하지 못했어요/);
  });

  test("닫기 경고는 확인된 매장 창이 관리할 때만 끈다", { skip }, async () => {
    const cases = [
      { name: "보통 주소", options: {}, isWarned: true },
      { name: "빈 실행 정보", options: { launch: {} }, isWarned: true },
      { name: "자료형이 틀려 받지 않은 실행 정보", options: { launch: { ...LAUNCH, sessionId: 123 } }, isWarned: true },
      { name: "매장 창과 이어지지 않은 매장 실행", options: { launch: LAUNCH }, isWarned: true },
      { name: "매장과 무관한 iframe", options: { isInStoreWindow: true }, isWarned: true },
      { name: "매장 창", options: { launch: LAUNCH, isInStoreWindow: true }, isWarned: false },
    ];
    const results = await Promise.all(cases.map(({ options }) => readWarnings(options)));
    cases.forEach(({ name, isWarned }, index) => {
      assert.deepEqual(results[index], { isWarnedWhenEmpty: false, isWarnedWithWork: isWarned }, name);
    });
  });

  // 한 가지 색으로 칠한 사진을 매장 창이 줄 값으로 넣어 둡니다. 색이 아니면 받은 글자 그대로 줍니다.
  const queueImport = (value) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 60, height: 80 });
    const context = canvas.getContext("2d");
    context.fillStyle = value;
    context.fillRect(0, 0, 60, 80);
    window.importReplies.push(value.startsWith("#") ? canvas.toDataURL("image/png") : value);
  };
  // 첫 칸 안쪽 한 점의 색이 [빨강, 초록, 파랑]과 같은지
  const isFirstSlotColor = (expected) => {
    const layers = [...document.querySelector("iframe").contentDocument.querySelectorAll(".canvas-stage-area canvas")];
    const canvas = Object.assign(document.createElement("canvas"), { width: layers[0].width, height: layers[0].height });
    const context = canvas.getContext("2d");
    for (const layer of layers) context.drawImage(layer, 0, 0);
    const { data } = context.getImageData(Math.round(canvas.width * 0.2), Math.round(canvas.height * 0.2), 1, 1);
    return expected.every((value, index) => Math.abs(data[index] - value) <= 3);
  };
  const countFileChoosers = () => {
    const editor = document.querySelector("iframe")?.contentWindow ?? window;
    window.fileChooserCount = 0;
    editor.HTMLInputElement.prototype.click = function click() { if (this.type === "file") window.fileChooserCount += 1; };
  };

  test("매장 창 안의 [다른 사진으로 바꾸기]: 매장 창에 사진을 부탁하고, 사진이 아닌 값이 오면 원래 사진을 그대로 둔다", { skip }, async () => {
    const page = await openEditor({ launch: LAUNCH, isInStoreWindow: true });
    const countRequests = () => page.evaluate(() => window.received.filter((message) => message.type === "editor.import_requested").length);
    await page.waitFor("첫 사용법 닫기", clickButton, "건너뛰기");
    for (const name of ["4컷", "4컷 세로 1"]) await page.waitFor(`[${name}]`, clickButton, name);
    await page.evaluate(countFileChoosers);
    await page.evaluate(queueImport, "#d02020");
    await page.waitFor("1번 칸", clickButton, "1번 칸에 사진 넣기");
    await page.waitFor("처음 사진", isFirstSlotColor, [208, 32, 32]);
    await page.waitFor("매장에서 가져온 첫 사진의 얼굴 보정 안내", () => {
      const guide = document.querySelector("iframe").contentDocument.querySelector('[aria-labelledby="tutorial-title"]');
      if (!guide?.textContent.includes("AI 얼굴 보정")) return false;
      const close = [...guide.querySelectorAll("button")].find((button) => button.textContent === "닫기");
      close?.click();
      return !!close;
    });
    await page.evaluate(queueImport, "#2040d0");
    await page.waitFor("[다른 사진으로 바꾸기]", clickButton, "다른 사진으로 바꾸기");
    await page.waitFor("바꾼 사진", isFirstSlotColor, [32, 64, 208]);
    assert.equal(await countRequests(), 2);

    await page.evaluate(queueImport, `${baseUrl}/tutorial/erase-demo-still.png`);
    await page.waitFor("[다른 사진으로 바꾸기]", clickButton, "다른 사진으로 바꾸기");
    await page.waitFor("가져오기 실패 안내", () => document.querySelector("iframe").contentDocument.body.innerText.includes("사진을 불러오지 못했어요"));
    assert.equal(await countRequests(), 3);
    assert.equal(await page.evaluate(isFirstSlotColor, [32, 64, 208]), true, "원래 사진이 남는다");
    assert.equal(await page.evaluate(() => window.fileChooserCount), 0, "파일 고르기는 열지 않는다");
  });

  test("매장 창과 이어지지 않았으면 [다른 사진으로 바꾸기]는 보통 파일 고르기를 연다", { skip }, async () => {
    const counts = await Promise.all([undefined, LAUNCH].map(async (launch) => {
      const page = await openEditor({ launch });
      for (const name of ["4컷", "4컷 세로 1"]) await page.waitFor(`[${name}]`, clickButton, name);
      await page.evaluate(countFileChoosers);
      await page.waitFor("1번 칸", clickButton, "1번 칸에 사진 넣기");
      await page.setFile('.linear-card > input[type="file"]', PHOTO);
      await page.waitFor("[다른 사진으로 바꾸기]", clickButton, "다른 사진으로 바꾸기");
      return page.evaluate(() => window.fileChooserCount);
    }));
    assert.deepEqual(counts, [2, 2]);
  });
});
