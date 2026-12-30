// Google Analytics 4 연결. 운영 주소에서만 켜고, 미리보기·개발 화면은 주소에 ?ga_debug=1을 붙였을 때만 켠다.
// 매장 기계(Boothy)가 여는 주소에는 세션 ID·사진 주소·저장 주소(launchContext)가 실려 오므로
// 실제 주소는 보내지 않고 "/screen/<화면>" 가상 주소만 보낸다. 손님이 쓴 글·사진 이름도 보내지 않는다.
export const GA_MEASUREMENT_ID = "G-BFJW90CJ53";

const PRODUCTION_HOSTNAMES = ["editor.dabistudio.app", "dabistudio.vercel.app"];
const DEBUG_QUERY_NAME = "ga_debug";
const MAX_PARAM_TEXT_LENGTH = 100; // GA4 이벤트 매개변수 값 한도
const SCRIPT_LOAD_DELAY_MS = 300; // 첫 화면 페인트 직후 빠르게 받아 단기 모바일 이탈 누락을 줄인다

export type AnalyticsParamValue = string | number | boolean | null | undefined;
export type AnalyticsParams = Record<string, AnalyticsParamValue>;

type Gtag = (...args: unknown[]) => void;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

export const getGoogleAnalyticsMode = ({ hostname, search, measurementId }: { hostname: string; search: string; measurementId: string }) => {
  if (!measurementId) return { isEnabled: false, isDebug: false };
  const isDebug = new URLSearchParams(search).get(DEBUG_QUERY_NAME) === "1";
  return { isEnabled: isDebug || PRODUCTION_HOSTNAMES.includes(hostname), isDebug };
};

// 오류 문장 등에 섞일 수 있는 주소(사진·저장 주소)는 지우고 길이를 GA 한도로 자른다.
export const toSafeAnalyticsText = (value: string): string =>
  value
    .replace(/(?:https?:|blob:|data:|file:)\S*/gi, "[url]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_PARAM_TEXT_LENGTH);

export const toSafeAnalyticsParams = (params: AnalyticsParams): Record<string, string | number | boolean> => {
  const safeParams: Record<string, string | number | boolean> = {};
  for (const [name, value] of Object.entries(params)) {
    if (value === null || value === undefined) continue;
    if (typeof value === "string") safeParams[name] = toSafeAnalyticsText(value);
    else if (typeof value === "number") {
      if (Number.isFinite(value)) safeParams[name] = Math.round(value * 100) / 100;
    } else safeParams[name] = value;
  }
  return safeParams;
};

// 들어온 곳은 출처(도메인)까지만 남긴다. 주소 뒤쪽에 손님 정보가 있을 수 있다.
export const getSafeReferrer = (referrer: string): string => {
  if (!referrer) return "";
  try {
    return new URL(referrer).origin;
  } catch {
    return "";
  }
};

export const getScreenLocation = (origin: string, screenId: string) => `${origin}/screen/${screenId}`;

let gtag: Gtag | null = null;
let currentScreenId: string | null = null;
// 시험(?ga_debug=1) 기록 표시. GA는 config의 debug_mode를 받지 않아 이벤트마다 붙인다(2026-12-17 시험).
// GA의 '개발자 트래픽' 필터가 이 표시로 시험 기록을 보고서에서 뺀다.
let debugEventParams: AnalyticsParams = {};

const loadGtagScript = () => {
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
  document.head.appendChild(script);
};

const loadGtagScriptAfterFirstPaint = () => {
  const scheduleLoad = () => {
    if (typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(() => {
        window.setTimeout(loadGtagScript, SCRIPT_LOAD_DELAY_MS);
      });
      return;
    }
    window.setTimeout(loadGtagScript, SCRIPT_LOAD_DELAY_MS);
  };
  if (document.readyState === "loading" && typeof document.addEventListener === "function") {
    document.addEventListener("DOMContentLoaded", scheduleLoad, { once: true });
    return;
  }
  scheduleLoad();
};

// 스크립트가 오기 전 보낸 이벤트는 dataLayer에 쌓였다가 스크립트가 온 뒤 한꺼번에 나간다.
export const initGoogleAnalytics = () => {
  if (typeof window === "undefined" || gtag) return;
  const { isEnabled, isDebug } = getGoogleAnalyticsMode({
    hostname: window.location.hostname,
    search: window.location.search,
    measurementId: GA_MEASUREMENT_ID,
  });
  if (!isEnabled) return;

  const dataLayer = (window.dataLayer = window.dataLayer ?? []);
  // gtag.js는 arguments 객체 그대로를 받아야 명령으로 읽는다.
  window.gtag = function gtagCommand() {
    // eslint-disable-next-line prefer-rest-params
    dataLayer.push(arguments);
  };
  gtag = window.gtag;
  // set은 뒤에 오는 모든 이벤트에 붙는다. 실제 주소 대신 가상 주소가 나가게 맨 앞에 둔다.
  // send_page_view를 config에만 두거나 set을 js 뒤에 두면, GA 쪽 태그가 스크립트를 받자마자
  // 실제 주소(launchContext 포함)로 page_view를 한 번 보낸다(2026-12-17 시험). 이 순서를 바꾸지 않는다.
  gtag("set", {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_location: getScreenLocation(window.location.origin, "start"),
    page_referrer: getSafeReferrer(document.referrer),
    page_title: "시작",
  });
  gtag("js", new Date());
  gtag("config", GA_MEASUREMENT_ID, { send_page_view: false }); // 화면은 trackScreen이 보낸다
  if (isDebug) debugEventParams = { debug_mode: true };
  loadGtagScriptAfterFirstPaint();
};

export const sendAnalyticsEvent = (eventName: string, params: AnalyticsParams = {}) => {
  if (!gtag) return;
  try {
    gtag("event", eventName, { ...toSafeAnalyticsParams(params), ...debugEventParams });
  } catch {
    // 기록 실패는 편집에 영향을 주지 않는다.
  }
};

// 화면(가상 페이지)이 바뀔 때 부른다. GA의 '페이지 및 화면' 보고서에 화면별 머문 시간이 잡힌다.
export const trackScreen = (screenId: string, screenTitle: string) => {
  if (!gtag || currentScreenId === screenId) return;
  currentScreenId = screenId;
  try {
    gtag("set", { page_location: getScreenLocation(window.location.origin, screenId), page_title: screenTitle });
    gtag("event", "page_view", debugEventParams);
  } catch {
    // 기록 실패는 편집에 영향을 주지 않는다.
  }
};

export const getCurrentScreenId = () => currentScreenId ?? "start";

export const isGoogleAnalyticsEnabled = () => gtag !== null;

export const setAnalyticsUserProperties = (properties: AnalyticsParams) => {
  if (!gtag) return;
  try {
    gtag("set", "user_properties", toSafeAnalyticsParams(properties));
  } catch {
    // 기록 실패는 편집에 영향을 주지 않는다.
  }
};
