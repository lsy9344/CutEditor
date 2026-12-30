import type { LayoutOrientation } from "../types/editorLayout";

export type ExportExperience = "share-sheet" | "save-file-picker" | "download";
export type MobileSaveFallback = "manual-preview" | "download";
export type MobileBrowserFamily = "in_app_webview" | "samsung_browser" | "chrome_mobile" | "safari_ios" | "other";
export type MobileExportLimits = {
  initialMaxWidthPx: number;
  fallbackMaxWidthPx: number;
};

type ExportExperienceArgs = {
  hasShareFiles: boolean;
  hasFilePicker: boolean;
  prefersTouchExperience: boolean;
};

type ExportRenderPlanArgs = {
  orientation: LayoutOrientation;
  logicalCanvasWidth: number;
  logicalCanvasHeight: number;
  targetDpi?: number;
  initialMaxWidthPx?: number;
  fallbackMaxWidthPx?: number;
};

type MobileSaveFallbackArgs = {
  userAgent?: string;
  isStandalone: boolean;
};

type MobileExportLimitsArgs = {
  userAgent?: string;
};

type ExportRenderPlan = {
  targetWidthPx: number;
  targetHeightPx: number;
  initialPixelRatio: number;
  fallbackPixelRatio: number | null;
};

const DEFAULT_TARGET_DPI = 1200;
const DEFAULT_FALLBACK_MAX_WIDTH = 3072;
const DEFAULT_MOBILE_EXPORT_LIMITS: MobileExportLimits = {
  initialMaxWidthPx: 3072,
  fallbackMaxWidthPx: 2048,
};
const IOS_MOBILE_EXPORT_LIMITS: MobileExportLimits = {
  initialMaxWidthPx: 2048,
  fallbackMaxWidthPx: 1536,
};

const cmToPx = (cm: number, dpi: number): number => Math.round((cm * dpi) / 2.54);

const isAndroidLikeUserAgent = (normalizedUserAgent: string): boolean => (
  normalizedUserAgent.includes("android") || normalizedUserAgent.includes("samsungbrowser")
);

// 카카오톡·인스타그램 같은 앱 안에서 열린 Android 화면(WebView). 내려받기가 조용히 실패하는 곳이라 따로 다룹니다.
const IN_APP_BROWSER_MARKS = ["; wv)", "kakaotalk", "naver(inapp", "instagram", "fban", "fbav", "line/"];

export const isAndroidInAppBrowser = (userAgent: string): boolean => {
  const normalizedUserAgent = userAgent.toLowerCase();
  return isAndroidLikeUserAgent(normalizedUserAgent) && IN_APP_BROWSER_MARKS.some((mark) => normalizedUserAgent.includes(mark));
};

const isIosLikeUserAgent = (normalizedUserAgent: string): boolean => (
  normalizedUserAgent.includes("iphone")
  || normalizedUserAgent.includes("ipad")
  || normalizedUserAgent.includes("ipod")
  || (normalizedUserAgent.includes("macintosh") && normalizedUserAgent.includes("mobile"))
);

// GA4 모바일 저장 진단용 브라우저 군 분류(고정 열거값만 반환해 개인정보·원문 UA를 노출하지 않습니다).
export const getMobileBrowserFamily = (userAgent: string): MobileBrowserFamily => {
  const normalizedUserAgent = userAgent.toLowerCase();
  if (IN_APP_BROWSER_MARKS.some((mark) => normalizedUserAgent.includes(mark))) {
    return "in_app_webview";
  }
  if (normalizedUserAgent.includes("samsungbrowser")) {
    return "samsung_browser";
  }
  if (normalizedUserAgent.includes("crios") || (isAndroidLikeUserAgent(normalizedUserAgent) && normalizedUserAgent.includes("chrome/"))) {
    return "chrome_mobile";
  }
  if (isIosLikeUserAgent(normalizedUserAgent)) {
    return "safari_ios";
  }
  return "other";
};

export function getExportExperience({
  hasShareFiles,
  hasFilePicker,
  prefersTouchExperience,
}: ExportExperienceArgs): ExportExperience {
  if (prefersTouchExperience) {
    return "share-sheet";
  }

  if (hasFilePicker && !prefersTouchExperience) {
    return "save-file-picker";
  }

  if (hasShareFiles) {
    return "share-sheet";
  }

  if (hasFilePicker) {
    return "save-file-picker";
  }

  return "download";
}

export function getExportRenderPlan({
  orientation,
  logicalCanvasWidth,
  logicalCanvasHeight,
  targetDpi = DEFAULT_TARGET_DPI,
  initialMaxWidthPx,
  fallbackMaxWidthPx = DEFAULT_FALLBACK_MAX_WIDTH,
}: ExportRenderPlanArgs): ExportRenderPlan {
  const targetWidthPx = cmToPx(orientation === "horizontal" ? 15 : 10, targetDpi);
  const aspectRatio = logicalCanvasHeight / logicalCanvasWidth;
  const targetHeightPx = Math.round(targetWidthPx * aspectRatio);
  const initialWidthPx = Math.min(targetWidthPx, initialMaxWidthPx ?? targetWidthPx);
  const initialPixelRatio = Number((initialWidthPx / logicalCanvasWidth).toFixed(4));

  const fallbackWidthPx = Math.min(initialWidthPx, fallbackMaxWidthPx);
  const fallbackPixelRatio = fallbackWidthPx < initialWidthPx
    ? Number((fallbackWidthPx / logicalCanvasWidth).toFixed(4))
    : null;

  return {
    targetWidthPx,
    targetHeightPx,
    initialPixelRatio,
    fallbackPixelRatio,
  };
}

export function getMobileSaveFallback({
  userAgent = "",
  isStandalone,
}: MobileSaveFallbackArgs): MobileSaveFallback {
  if (isStandalone) {
    return "manual-preview";
  }

  // Android의 Chrome·삼성 인터넷은 내려받기가 되므로 한 번 눌러 저장합니다. 앱 안 화면과 iPhone은 길게 눌러 저장합니다.
  if (isAndroidInAppBrowser(userAgent) || isIosLikeUserAgent(userAgent.toLowerCase())) {
    return "manual-preview";
  }

  return "download";
}

export function shouldShowManualSaveHintImmediately({
  userAgent = "",
  isStandalone,
}: MobileSaveFallbackArgs): boolean {
  return isStandalone || isAndroidInAppBrowser(userAgent);
}

// Android의 공유 화면에는 [사진에 저장]이 없어, 공유보다 내려받기를 먼저 합니다(홈 화면에 깐 앱과 앱 안 화면은 빼고).
export function shouldDownloadBeforeShare({
  userAgent = "",
  isStandalone,
}: MobileSaveFallbackArgs): boolean {
  return !isStandalone && isAndroidLikeUserAgent(userAgent.toLowerCase()) && !isAndroidInAppBrowser(userAgent);
}

// 휴대폰 저장 화면('사진이 준비됐어요')의 한 줄 안내.
export function getExportSaveGuide({
  hasDownloadStarted,
  isManualSaveRequired,
}: { hasDownloadStarted: boolean; isManualSaveRequired: boolean }): string {
  if (hasDownloadStarted) {
    return "내려받았어요. 갤러리의 다운로드 앨범에서 볼 수 있어요. 안 보이면 아래 사진을 길게 눌러 저장해 주세요.";
  }
  if (isManualSaveRequired) {
    return "아래 사진을 길게 눌러 저장해 주세요.";
  }
  return "[사진에 저장]을 누르면 사진 앱에 넣을 수 있어요.";
}

export function getMobileExportLimits({
  userAgent = "",
}: MobileExportLimitsArgs): MobileExportLimits {
  const normalizedUserAgent = userAgent.toLowerCase();

  if (isIosLikeUserAgent(normalizedUserAgent)) {
    return IOS_MOBILE_EXPORT_LIMITS;
  }

  return DEFAULT_MOBILE_EXPORT_LIMITS;
}

export function isShareAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

// 휴대폰 저장 미리보기 이미지 길게 누르기 판정 기준:
// - 12px 이내 미세 흔들림은 길게 누르기로 허용(스와이프·스크롤은 취소)
// - iOS Safari·일부 Android WebView는 ~350ms 시점에 네이티브 저장 시트를 띄우며 touchcancel을 먼저 보내므로,
//   흔들림 없이 300ms 이상 누른 뒤 온 touchcancel도 길게 누르기로 인정합니다.
export const SAVE_LONG_PRESS_DURATION_MS = 500;
export const SAVE_LONG_PRESS_CANCEL_MIN_MS = 300;
export const SAVE_LONG_PRESS_MOVE_TOLERANCE_PX = 12;

export function shouldRecordLongPressOnTouchCancel({
  hasTouchStart,
  elapsedMs,
}: {
  hasTouchStart: boolean;
  elapsedMs: number;
}): boolean {
  return hasTouchStart && Number.isFinite(elapsedMs) && elapsedMs >= SAVE_LONG_PRESS_CANCEL_MIN_MS;
}
