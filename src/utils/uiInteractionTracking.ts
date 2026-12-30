import { getCurrentScreenId, isGoogleAnalyticsEnabled, sendAnalyticsEvent, toSafeAnalyticsText } from "./googleAnalytics.ts";

// 앱 전체의 버튼·카드·탭 클릭과 슬라이더·선택 변경을 한곳에서 받아 GA로 보낸다.
// 버튼마다 코드를 달지 않아도 새 버튼이 자동으로 잡힌다. 이름은 화면에 보이는 이름(aria-label·글자)을 쓴다.
// 글씨 입력 칸(input·textarea)의 내용은 보내지 않는다.
const CLICKABLE_SELECTOR = [
  "button",
  "a[href]",
  "summary",
  "label",
  "[role='button']",
  "[role='tab']",
  "[role='menuitem']",
  "[role='option']",
  "[role='switch']",
  "[role='checkbox']",
  "[role='radio']",
].join(","); // 체크·라디오·파일 입력은 label 클릭이 대신 받는다(같은 클릭이 input에 한 번 더 와서 두 번 세지 않게). 체크 값은 change로 받는다.
const CHANGE_SELECTOR = "input[type='range'], input[type='checkbox'], input[type='radio'], input[type='color'], select";
const AREA_ROLES = ["dialog", "alertdialog", "navigation", "toolbar", "tablist", "group", "radiogroup", "region", "menu", "listbox"];
const MAX_LABEL_LENGTH = 60;
const MAX_AREA_DEPTH = 12;
const RAGE_CLICK_COUNT = 3;
const RAGE_CLICK_WINDOW_MS = 1000;

export type UiLabelParts = {
  analyticsLabel?: string | null;
  ariaLabel?: string | null;
  title?: string | null;
  text?: string | null;
  imageAlt?: string | null;
};

const normalizeLabel = (value: string | null | undefined) => toSafeAnalyticsText(value ?? "").slice(0, MAX_LABEL_LENGTH);

// 보이는 이름을 고른다: data-analytics-label > aria-label > 글자 > title > 그림 설명.
export const getUiLabel = (parts: UiLabelParts): string => {
  for (const candidate of [parts.analyticsLabel, parts.ariaLabel, parts.text, parts.title, parts.imageAlt]) {
    const label = normalizeLabel(candidate);
    if (label) return label;
  }
  return "(이름 없음)";
};

export const getUiKind = ({ tagName, role, inputType }: { tagName: string; role: string | null; inputType: string | null }): string => {
  if (role) return role === "button" && tagName !== "BUTTON" ? "card" : role;
  if (tagName === "INPUT") return inputType ?? "input";
  if (tagName === "A") return "link";
  return tagName.toLowerCase();
};

// 같은 곳을 짧은 사이에 여러 번 누르면(반응이 없다고 느낄 때) 한 번 알린다.
export const createRageClickDetector = (now: () => number = Date.now) => {
  let lastKey = "";
  let clickTimes: number[] = [];
  let hasReported = false;
  return (key: string): number | null => {
    const currentTime = now();
    if (key !== lastKey) {
      lastKey = key;
      clickTimes = [];
      hasReported = false;
    }
    clickTimes = [...clickTimes.filter((time) => currentTime - time <= RAGE_CLICK_WINDOW_MS), currentTime];
    if (clickTimes.length < RAGE_CLICK_COUNT) {
      hasReported = false;
      return null;
    }
    if (hasReported) return null;
    hasReported = true;
    return clickTimes.length;
  };
};

// 잇달아 누르는 것이 정상인 곳은 연타로 세지 않는다: 글 칸·숫자 칸·목록(커서 옮기기, 세 번 눌러 모두 고르기, 화살표로 숫자 올리기)과
// 되돌리기·다시 살리기처럼 여러 번 눌러 쓰는 버튼(data-analytics-repeat).
const REPEAT_CLICK_TAGS = ["INPUT", "TEXTAREA", "SELECT", "OPTION"];
export const isRepeatClickExpected = ({ targetTagName, isRepeatControl }: { targetTagName: string; isRepeatControl: boolean }): boolean =>
  isRepeatControl || REPEAT_CLICK_TAGS.includes(targetTagName);

// select 요소의 모든 option 텍스트가 ui_label로 합쳐지지 않도록 select와 select를 감싼 label의 텍스트 추출을 분리한다.
export const getLabelTextExcludingSelects = (element: Element): string => {
  if (element.tagName === "SELECT") return "";
  const parts: string[] = [];
  for (const child of Array.from(element.childNodes)) {
    if (child.nodeType === 3) {
      parts.push(child.textContent ?? "");
    } else if (child.nodeType === 1) {
      const childEl = child as Element;
      if (childEl.tagName === "SELECT" || childEl.tagName === "OPTION") continue;
      parts.push(getLabelTextExcludingSelects(childEl));
    }
  }
  return parts.join(" ");
};

const getElementLabel = (element: Element): string => {
  // 고정 이름이 있으면 화면 글자(innerText, 레이아웃 계산이 든다)를 읽지 않는다.
  const fixedLabel = normalizeLabel(element.getAttribute("data-analytics-label") || element.getAttribute("aria-label"));
  if (fixedLabel) return fixedLabel;
  if (element.tagName === "SELECT") {
    const labelFromTitle = normalizeLabel(element.getAttribute("title"));
    if (labelFromTitle) return labelFromTitle;
    const enclosingLabel = element.closest("label");
    if (enclosingLabel) {
      const labelText = normalizeLabel(
        enclosingLabel.getAttribute("data-analytics-label")
        || enclosingLabel.getAttribute("aria-label")
        || getLabelTextExcludingSelects(enclosingLabel),
      );
      if (labelText) return labelText;
    }
    return "(선택 목록)";
  }
  const imageAlt = element.querySelector("img[alt]")?.getAttribute("alt");
  const containsSelect = element.tagName === "LABEL" && Boolean(element.querySelector("select"));
  const text = containsSelect
    ? getLabelTextExcludingSelects(element)
    : (element instanceof HTMLElement ? element.innerText : element.textContent);
  return getUiLabel({
    analyticsLabel: element.getAttribute("data-analytics-label"),
    ariaLabel: element.getAttribute("aria-label"),
    text,
    title: element.getAttribute("title"),
    imageAlt,
  });
};

// 창 이름: aria-label, 없으면 aria-labelledby가 가리키는 제목 글자(앱 문구).
const getAccessibleName = (element: Element): string | null => {
  const ariaLabel = element.getAttribute("aria-label");
  if (ariaLabel) return ariaLabel;
  const labelledById = element.getAttribute("aria-labelledby")?.split(/\s+/)[0];
  return (labelledById && element.ownerDocument.getElementById(labelledById)?.textContent) || null;
};

// 누른 것이 속한 영역(패널·창·툴바)의 이름. 없으면 화면 이름만 쓴다.
const getElementArea = (element: Element): string => {
  let current = element.parentElement;
  for (let depth = 0; current && depth < MAX_AREA_DEPTH; depth += 1) {
    const analyticsArea = current.getAttribute("data-analytics-area");
    if (analyticsArea) return normalizeLabel(analyticsArea);
    const role = current.getAttribute("role");
    if (role && AREA_ROLES.includes(role)) return normalizeLabel(getAccessibleName(current) ?? role);
    if (current.tagName === "NAV" || current.tagName === "ASIDE" || current.tagName === "HEADER") {
      return normalizeLabel(current.getAttribute("aria-label") ?? current.tagName.toLowerCase());
    }
    current = current.parentElement;
  }
  return "(영역 없음)";
};

const describeElement = (element: Element) => ({
  ui_label: getElementLabel(element),
  ui_area: getElementArea(element),
  ui_kind: getUiKind({ tagName: element.tagName, role: element.getAttribute("role"), inputType: element.getAttribute("type") }),
  screen: getCurrentScreenId(),
});

const getChangeValue = (element: Element): string | number | boolean | null => {
  if (element instanceof HTMLSelectElement) return element.value;
  if (!(element instanceof HTMLInputElement)) return null;
  if (element.type === "range") return Number(element.value);
  if (element.type === "checkbox" || element.type === "radio") return element.checked;
  if (element.type === "color") return element.value;
  return null;
};

// 오류 문구에는 손님이 쓴 글·주소가 섞일 수 있어 그대로 보내지 않는다.
// 오류 종류(name), 아래 목록에 있는 흔한 브라우저 문구, 우리 코드 파일 이름·줄만 보낸다.
const KNOWN_ERROR_PHRASES = [
  "Failed to fetch",
  "Load failed",
  "NetworkError",
  "Script error",
  "ResizeObserver loop",
  "Cannot read properties of undefined",
  "Cannot read properties of null",
  "is not a function",
  "is not defined",
  "Maximum call stack size exceeded",
  "out of memory",
  "The operation was aborted",
  "The user aborted a request",
  "Permission denied",
  "Share canceled",
  "QuotaExceeded",
  "ChunkLoadError",
  "Failed to fetch dynamically imported module",
];

export type ErrorReport = { error: unknown; message?: string; fileName?: string; lineNumber?: number; columnNumber?: number };

export const getSafeErrorDescription = ({ error, message, fileName, lineNumber, columnNumber }: ErrorReport): string => {
  const errorName = error instanceof Error || error instanceof DOMException ? error.name : typeof error === "string" ? "string" : "unknown";
  const errorMessage = error instanceof Error || error instanceof DOMException ? error.message : (message ?? "");
  const knownPhrase = KNOWN_ERROR_PHRASES.find((phrase) => errorMessage.includes(phrase)) ?? "";
  const scriptName = (fileName ?? "").split(/[?#]/)[0].split("/").pop() ?? "";
  const place = scriptName && lineNumber ? `${scriptName}:${lineNumber}:${columnNumber ?? 0}` : "";
  return [errorName, knownPhrase, place].filter(Boolean).join(" | ");
};

// 오류가 난 우리 코드의 자리를 stack 첫 줄에서 읽는다(파일 이름·줄·칸만. 주소는 남기지 않는다).
export const getErrorPlace = (error: unknown): Pick<ErrorReport, "fileName" | "lineNumber" | "columnNumber"> => {
  const place = error instanceof Error ? error.stack?.match(/([^/\s?#()@]+\.[jt]sx?)(?:\?[^\s:]*)?:(\d+):(\d+)/) : null;
  return place ? { fileName: place[1], lineNumber: Number(place[2]), columnNumber: Number(place[3]) } : {};
};

// 같은 오류가 window와 오류 안내 화면 두 곳으로 와도(개발판 React) 한 번만 보낸다.
// 같은 오류 객체가 나중에 다시 던져지면 새 오류이므로, 바로 이어 온 것만 거른다.
const DUPLICATE_ERROR_MS = 1000;
const reportedErrorTimes = new WeakMap<object, number>();

const reportException = (report: ErrorReport) => {
  if (typeof report.error === "object" && report.error !== null) {
    const now = Date.now();
    if (now - (reportedErrorTimes.get(report.error) ?? -Infinity) < DUPLICATE_ERROR_MS) return;
    reportedErrorTimes.set(report.error, now);
  }
  sendAnalyticsEvent("exception", { description: getSafeErrorDescription(report), fatal: false });
};

// 오류 안내 화면이 잡은 오류. 운영판 React는 잡힌 오류를 window로 다시 던지지 않아 여기서 직접 보낸다.
export const reportCaughtError = (error: unknown) => reportException({ error, ...getErrorPlace(error) });

let isInstalled = false;

export const installUiInteractionTracking = () => {
  if (typeof document === "undefined" || isInstalled || !isGoogleAnalyticsEnabled()) return;
  isInstalled = true;
  const detectRageClick = createRageClickDetector();
  // label을 누르면 브라우저가 연결된 입력(색·체크·파일 등)에 click을 한 번 더 보낸다. 같은 순간의 그 click은 세지 않는다.
  let forwardedLabelControl: Element | null = null;

  document.addEventListener("click", (event) => {
    if (!event.isTrusted) return; // 저장 다운로드처럼 코드가 대신 누른 클릭은 빼고 사람이 누른 것만
    const target = event.target instanceof Element ? event.target : null;
    if (target && target === forwardedLabelControl) {
      forwardedLabelControl = null;
      return;
    }
    const clickable = target?.closest(CLICKABLE_SELECTOR);
    if (!clickable) return;
    if (clickable instanceof HTMLLabelElement && clickable.control && clickable.control !== target) {
      if (clickable.control.matches(CLICKABLE_SELECTOR)) return; // 버튼을 감싼 label: 넘겨받은 버튼 click이 센다
      forwardedLabelControl = clickable.control;
      window.setTimeout(() => { forwardedLabelControl = null; }, 0); // 넘겨주는 click은 같은 작업 안에서 온다
    }
    const description = describeElement(clickable);
    sendAnalyticsEvent("ui_click", description);
    if (isRepeatClickExpected({ targetTagName: target?.tagName ?? "", isRepeatControl: clickable.hasAttribute("data-analytics-repeat") })) return;
    const rageClickCount = detectRageClick(`${description.ui_area}|${description.ui_label}`);
    if (rageClickCount) sendAnalyticsEvent("rage_click", { ...description, click_count: rageClickCount });
  }, { capture: true });

  // 꺼진(disabled) 버튼은 click이 오지 않는다. 눌러 봤다는 신호는 pointerdown으로 받는다.
  document.addEventListener("pointerdown", (event) => {
    if (!event.isTrusted) return;
    const target = event.target instanceof Element ? event.target : null;
    const disabledControl = target?.closest("button:disabled, [aria-disabled='true']");
    if (!disabledControl) return;
    sendAnalyticsEvent("ui_click_disabled", describeElement(disabledControl));
  }, { capture: true });

  document.addEventListener("change", (event) => {
    if (!event.isTrusted) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target?.matches(CHANGE_SELECTOR)) return;
    sendAnalyticsEvent("ui_change", { ...describeElement(target), ui_value: getChangeValue(target) });
  }, { capture: true });

  window.addEventListener("error", (event) => {
    reportException({
      error: event.error,
      message: event.message,
      fileName: event.filename,
      lineNumber: event.lineno,
      columnNumber: event.colno,
    });
  });
  window.addEventListener("unhandledrejection", (event) => {
    sendAnalyticsEvent("exception", { description: `rejection | ${getSafeErrorDescription({ error: event.reason })}`, fatal: false });
  });
};
