/* global document -- closeFeatureIntro는 브라우저 안에서 돕니다 */
// 화면 배치(실제로 보이고 눌리는 자리)를 재는 시험용. 새 의존성 없이 설치된 Chromium을 DevTools 프로토콜로 엽니다.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync } from "node:fs";
import { rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const SYSTEM_BROWSERS = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
const PLAYWRIGHT_CACHE = join(homedir(), ".cache", "ms-playwright");
const WAIT_LIMIT_MS = 15_000;

// 앱이 그려졌는지 보고, 들어오자마자 뜨는 새 기능 소개가 있으면 손님처럼 [시작하기]를 눌러 닫습니다.
// 앱이 그려졌고 소개가 없으면 참. 앱은 이 화면이거나 그 안의 iframe(매장 창)입니다.
const closeFeatureIntro = () => {
  const editorDocument = document.querySelector("iframe")?.contentDocument ?? document;
  if (!editorDocument.querySelector(".app-container")) return false;
  const featureIntro = editorDocument.querySelector('[aria-labelledby="feature-intro-title"]');
  featureIntro?.querySelector("button.linear-button--primary").click();
  return !featureIntro;
};

// CHROME_PATH → 시스템 브라우저 → Playwright가 받아 둔 것(최신) 순서. 없으면 null이고, 시험은 이유를 남기고 건너뜁니다.
export const findBrowser = () => {
  const cached = existsSync(PLAYWRIGHT_CACHE)
    ? readdirSync(PLAYWRIGHT_CACHE)
      .filter((name) => name.startsWith("chromium_headless_shell-"))
      .sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]))
      .map((name) => join(PLAYWRIGHT_CACHE, name, "chrome-headless-shell-linux64", "chrome-headless-shell"))
    : [];
  return [process.env.CHROME_PATH, ...SYSTEM_BROWSERS, ...cached].find((path) => path && existsSync(path)) ?? null;
};

export const launchBrowser = async (browserPath, { webgl = false } = {}) => {
  const profileDir = mkdtempSync(join(tmpdir(), "cuteditor-browser-"));
  const child = spawn(browserPath, [
    "--headless", "--no-sandbox", webgl ? "--use-angle=swiftshader" : "--disable-gpu", "--no-first-run", "--remote-debugging-port=0", `--user-data-dir=${profileDir}`,
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", // 분석 요청을 비롯해 밖으로 나가는 요청을 막습니다
    "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  const exited = new Promise((resolve) => { child.once("exit", resolve); });
  const endpoint = await new Promise((resolve, reject) => {
    let log = "";
    child.stderr.on("data", (chunk) => {
      log += chunk;
      const found = log.match(/DevTools listening on (ws:\S+)/);
      if (found) resolve(found[1]);
    });
    child.once("error", reject);
    child.once("exit", () => reject(new Error(`브라우저가 바로 꺼졌습니다: ${log.slice(-400)}`)));
  });

  const socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let lastId = 0;
  const pending = new Map();
  socket.onmessage = ({ data }) => {
    const { id, result, error } = JSON.parse(data);
    const request = pending.get(id);
    if (!request) return;
    pending.delete(id);
    if (error) request.reject(new Error(error.message));
    else request.resolve(result);
  };
  const send = (method, params = {}, sessionId = undefined) => new Promise((resolve, reject) => {
    lastId += 1;
    pending.set(lastId, { resolve, reject });
    socket.send(JSON.stringify({ id: lastId, method, params, sessionId }));
  });

  // userAgent를 주면 그 브라우저인 척합니다(휴대폰 종류에 따라 갈리는 저장 흐름 시험용).
  // 새 기능 소개는 닫고 시작합니다. 소개 자체를 보는 시험만 keepFeatureIntro로 남겨 둡니다.
  const openPage = async ({ url, width, height, isTouch, userAgent, keepFeatureIntro = false }) => {
    const { browserContextId } = await send("Target.createBrowserContext");
    const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const call = (method, params) => send(method, params, sessionId);
    await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: isTouch ? 2 : 1, mobile: isTouch });
    await call("Emulation.setTouchEmulationEnabled", { enabled: isTouch });
    if (userAgent) await call("Emulation.setUserAgentOverride", { userAgent });
    await call("Page.navigate", { url });

    const evaluate = async (pageFunction, ...args) => {
      const { result, exceptionDetails } = await call("Runtime.evaluate", {
        expression: `(${pageFunction})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true, userGesture: true,
      });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };
    // 참이 될 때까지 기다립니다.
    const waitFor = async (label, pageFunction, ...args) => {
      const deadline = Date.now() + WAIT_LIMIT_MS;
      while (Date.now() < deadline) {
        const value = await evaluate(pageFunction, ...args).catch(() => null); // 화면이 바뀌는 중이면 다시 봅니다
        if (value) return value;
        await new Promise((resolve) => { setTimeout(resolve, 50); });
      }
      throw new Error(`${width}×${height}에서 기다리다 멈춤: ${label}`);
    };
    const setFile = async (selector, filePath) => {
      const { root } = await call("DOM.getDocument");
      const { nodeId } = await call("DOM.querySelector", { nodeId: root.nodeId, selector });
      await call("DOM.setFileInputFiles", { nodeId, files: [filePath] });
    };
    // 진짜 마우스 입력(브라우저가 pointer·mouse 이벤트를 함께 만듭니다). type: mouseMoved, mousePressed, mouseReleased
    const mouse = (type, x, y, isButtonDown = false) => call("Input.dispatchMouseEvent", {
      type, x, y, button: type === "mouseMoved" ? "none" : "left", buttons: isButtonDown ? 1 : 0, clickCount: type === "mouseMoved" ? 0 : 1,
    });
    // 그 자리를 진짜로 한 번 누르고 뗍니다. 손가락 화면은 터치, PC는 마우스입니다.
    const press = async (x, y) => {
      if (isTouch) {
        await call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        await call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        return;
      }
      await mouse("mouseMoved", x, y);
      await mouse("mousePressed", x, y, true);
      await mouse("mouseReleased", x, y);
    };
    // 진짜 키 입력. 글자는 그대로 쳐 넣고, Tab·Enter·Escape·Delete는 이름으로 받습니다.
    const key = async (name, { ctrl = false, shift = false } = {}) => {
      const [code, keyCode, text] = { Tab: ["Tab", 9, ""], Enter: ["Enter", 13, "\r"], Escape: ["Escape", 27, ""], Delete: ["Delete", 46, ""] }[name]
        ?? [/[a-z]/i.test(name) ? `Key${name.toUpperCase()}` : "", name.toUpperCase().charCodeAt(0), name];
      const event = { key: name, code, windowsVirtualKeyCode: keyCode, modifiers: (ctrl ? 2 : 0) + (shift ? 8 : 0) };
      await call("Input.dispatchKeyEvent", { ...event, type: text && !ctrl ? "keyDown" : "rawKeyDown", ...(text && !ctrl ? { text } : {}) });
      await call("Input.dispatchKeyEvent", { ...event, type: "keyUp" });
    };
    const resize = (nextWidth, nextHeight) => call("Emulation.setDeviceMetricsOverride", {
      width: nextWidth, height: nextHeight, deviceScaleFactor: isTouch ? 2 : 1, mobile: isTouch,
    });
    if (!keepFeatureIntro) await waitFor("새 기능 소개 닫기", closeFeatureIntro);
    return { evaluate, waitFor, setFile, mouse, press, key, resize };
  };

  const close = async () => {
    // Windows에서 강제 종료하면 렌더러가 프로필을 계속 잠글 수 있다.
    const timeout = setTimeout(() => child.kill(), 5_000);
    try {
      if (socket.readyState === WebSocket.OPEN) {
        void send("Browser.close").catch(() => child.kill());
      } else {
        child.kill();
      }
      await exited;
    } finally {
      clearTimeout(timeout);
      socket.close();
    }
    await rm(profileDir, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
  };
  return { openPage, close };
};
