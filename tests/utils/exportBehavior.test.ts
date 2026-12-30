import {
  getExportExperience,
  getExportSaveGuide,
  getMobileBrowserFamily,
  getMobileExportLimits,
  getMobileSaveFallback,
  isShareAbortError,
  getExportRenderPlan,
  isAndroidInAppBrowser,
  SAVE_LONG_PRESS_CANCEL_MIN_MS,
  shouldDownloadBeforeShare,
  shouldRecordLongPressOnTouchCancel,
  shouldShowManualSaveHintImmediately,
} from "../../src/utils/exportBehavior.ts";

function assertEqual<T>(actual: T, expected: T, message: string) {
  if (actual !== expected) {
    throw new Error(`${message}: expected ${String(expected)}, received ${String(actual)}`);
  }
}

function assertApproxEqual(actual: number, expected: number, message: string) {
  if (Math.abs(actual - expected) > 0.0001) {
    throw new Error(`${message}: expected ${String(expected)}, received ${String(actual)}`);
  }
}

assertEqual(
  getExportExperience({
    hasShareFiles: true,
    hasFilePicker: true,
    prefersTouchExperience: true,
  }),
  "share-sheet",
  "coarse pointer 환경에서는 공유 시트를 우선해야 한다",
);

assertEqual(
  getExportExperience({
    hasShareFiles: false,
    hasFilePicker: false,
    prefersTouchExperience: true,
  }),
  "share-sheet",
  "터치 환경에서는 공유 가능 여부와 관계없이 모바일 저장 시트를 유지해야 한다",
);

assertEqual(
  getExportExperience({
    hasShareFiles: false,
    hasFilePicker: true,
    prefersTouchExperience: false,
  }),
  "save-file-picker",
  "desktop 성격 환경에서는 파일 저장 위치 선택을 우선해야 한다",
);

assertEqual(
  getExportExperience({
    hasShareFiles: false,
    hasFilePicker: false,
    prefersTouchExperience: false,
  }),
  "download",
  "사용 가능한 저장 API가 없으면 다운로드로 폴백해야 한다",
);

const SAMSUNG_INTERNET = "Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S921N) AppleWebKit/537.36 SamsungBrowser/24.0 Chrome/120.0 Mobile Safari/537.36";
const ANDROID_CHROME = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const ANDROID_KAKAOTALK = "Mozilla/5.0 (Linux; Android 14; SM-S921N Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 KAKAOTALK/11.2.0 (INAPP)";
const ANDROID_INSTAGRAM = "Mozilla/5.0 (Linux; Android 14; SM-S921N Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 359.0.0.59.89 Android";
const IPHONE_SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";
const IPHONE_KAKAOTALK = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK/11.2.0 (INAPP)";

for (const userAgent of [SAMSUNG_INTERNET, ANDROID_CHROME]) {
  assertEqual(isAndroidInAppBrowser(userAgent), false, "Android의 삼성 인터넷·Chrome은 앱 안 화면이 아니다");
  assertEqual(
    getMobileSaveFallback({ userAgent, isStandalone: false }),
    "download",
    "Android의 삼성 인터넷·Chrome은 한 번 눌러 내려받아야 한다",
  );
  assertEqual(
    shouldDownloadBeforeShare({ userAgent, isStandalone: false }),
    true,
    "Android의 공유 화면에는 사진 저장이 없어 내려받기를 먼저 해야 한다",
  );
  assertEqual(
    shouldDownloadBeforeShare({ userAgent, isStandalone: true }),
    false,
    "홈 화면에 깐 앱은 지금 흐름(공유 → 길게 눌러 저장)을 그대로 둔다",
  );
}

for (const userAgent of [ANDROID_KAKAOTALK, ANDROID_INSTAGRAM]) {
  assertEqual(isAndroidInAppBrowser(userAgent), true, "카카오톡·인스타그램 안에서 열린 Android 화면을 알아봐야 한다");
  assertEqual(
    getMobileSaveFallback({ userAgent, isStandalone: false }),
    "manual-preview",
    "앱 안 화면은 내려받기가 조용히 실패하므로 길게 눌러 저장하게 해야 한다",
  );
  assertEqual(
    shouldShowManualSaveHintImmediately({ userAgent, isStandalone: false }),
    true,
    "앱 안 화면은 저장 화면이 열리자마자 길게 눌러 저장 안내를 보여야 한다",
  );
  assertEqual(shouldDownloadBeforeShare({ userAgent, isStandalone: false }), false, "앱 안 화면은 내려받기를 먼저 하지 않는다");
}

for (const userAgent of [IPHONE_SAFARI, IPHONE_KAKAOTALK]) {
  assertEqual(isAndroidInAppBrowser(userAgent), false, "iPhone은 Android 앱 안 화면으로 보지 않는다");
  assertEqual(shouldDownloadBeforeShare({ userAgent, isStandalone: false }), false, "iPhone은 공유 화면의 [이미지 저장]을 그대로 쓴다");
}

assertEqual(
  getMobileSaveFallback({
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
    isStandalone: true,
  }),
  "manual-preview",
  "설치형 웹앱에서는 새 탭 이동 대신 현재 화면 미리보기를 유지해야 한다",
);

assertEqual(
  getMobileSaveFallback({
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
    isStandalone: false,
  }),
  "manual-preview",
  "iPhone Safari도 blob 다운로드 대신 현재 화면의 수동 미리보기를 우선해야 한다",
);

assertEqual(
  shouldShowManualSaveHintImmediately({ userAgent: SAMSUNG_INTERNET, isStandalone: false }),
  false,
  "삼성 인터넷은 [사진에 저장]으로 내려받을 수 있어 처음부터 길게 누르라고 하지 않는다",
);

assertEqual(
  shouldShowManualSaveHintImmediately({ userAgent: SAMSUNG_INTERNET, isStandalone: true }),
  true,
  "홈 화면에 깐 앱은 저장 화면이 열리자마자 길게 눌러 저장 안내를 보여야 한다",
);

assertEqual(
  shouldShowManualSaveHintImmediately({
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
    isStandalone: false,
  }),
  false,
  "iPhone Safari는 저장 시트 진입 직후에는 공유 저장 흐름을 유지할 수 있어야 한다",
);

assertEqual(
  getExportSaveGuide({ hasDownloadStarted: false, isManualSaveRequired: false }),
  "[사진에 저장]을 누르면 사진 앱에 넣을 수 있어요.",
  "처음에는 [사진에 저장]을 누르라고 안내한다",
);
assertEqual(
  getExportSaveGuide({ hasDownloadStarted: false, isManualSaveRequired: true }),
  "아래 사진을 길게 눌러 저장해 주세요.",
  "버튼으로 저장할 수 없는 화면은 길게 누르라고 안내한다",
);
for (const isManualSaveRequired of [false, true]) {
  const downloadedGuide = getExportSaveGuide({ hasDownloadStarted: true, isManualSaveRequired });
  assertEqual(downloadedGuide.includes("다운로드 앨범"), true, "내려받은 뒤에는 사진이 어디에 있는지 알려 준다");
  assertEqual(downloadedGuide.includes("길게 눌러"), true, "내려받기가 안 됐을 때 쓸 길게 눌러 저장을 함께 알려 준다");
}

const iosMobileExportLimits = getMobileExportLimits({
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
});

assertEqual(
  iosMobileExportLimits.initialMaxWidthPx,
  2048,
  "iPhone Safari는 초기 내보내기 폭을 더 낮게 시작해야 한다",
);

assertEqual(
  iosMobileExportLimits.fallbackMaxWidthPx,
  1536,
  "iPhone Safari는 실패 시 더 낮은 폭으로 한 번 더 폴백해야 한다",
);

const androidMobileExportLimits = getMobileExportLimits({
  userAgent: "Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S921N) AppleWebKit/537.36 SamsungBrowser/24.0 Chrome/120.0 Mobile Safari/537.36",
});

assertEqual(
  androidMobileExportLimits.initialMaxWidthPx,
  3072,
  "안드로이드 계열 모바일 브라우저는 기존 초기 해상도 상한을 유지해야 한다",
);

assertEqual(
  androidMobileExportLimits.fallbackMaxWidthPx,
  2048,
  "안드로이드 계열 모바일 브라우저는 기존 폴백 해상도 상한을 유지해야 한다",
);

assertEqual(
  isShareAbortError(new DOMException("cancelled", "AbortError")),
  true,
  "공유 시트 취소는 AbortError로 식별해야 한다",
);

assertEqual(
  isShareAbortError(new Error("share failed")),
  false,
  "일반 공유 실패는 취소와 구분해야 한다",
);

// 저장 크기는 프레임 이름이 아니라 고른 틀의 방향으로 정합니다(달력 장도 같은 규칙).
const verticalPlan = getExportRenderPlan({
  orientation: "vertical",
  logicalCanvasWidth: 480,
  logicalCanvasHeight: 720,
  fallbackMaxWidthPx: 3072,
});

assertEqual(
  verticalPlan.targetWidthPx,
  4724,
  "세로 프레임은 10cm 기준 목표 폭을 사용해야 한다",
);

assertApproxEqual(
  verticalPlan.initialPixelRatio,
  9.8417,
  "화면 줌이 아닌 논리 캔버스 폭으로 pixelRatio를 계산해야 한다",
);

assertApproxEqual(
  verticalPlan.fallbackPixelRatio ?? 0,
  6.4,
  "기본 폴백은 3072px 기준으로 한 번만 낮춰야 한다",
);

const horizontalPlan = getExportRenderPlan({
  orientation: "horizontal",
  logicalCanvasWidth: 720,
  logicalCanvasHeight: 480,
  fallbackMaxWidthPx: 3072,
});

assertEqual(
  horizontalPlan.targetWidthPx,
  7087,
  "가로 프레임은 15cm 기준 목표 폭을 사용해야 한다",
);

assertEqual(
  verticalPlan.targetHeightPx,
  7086,
  "세로 틀은 폭 10cm에 2:3 비율 높이를 사용해야 한다",
);

assertEqual(
  horizontalPlan.targetHeightPx,
  4725,
  "가로 틀은 폭 15cm에 3:2 비율 높이를 사용해야 한다",
);

assertEqual(
  shouldRecordLongPressOnTouchCancel({ hasTouchStart: true, elapsedMs: SAVE_LONG_PRESS_CANCEL_MIN_MS }),
  true,
  "흔들림 없이 기준 시간 이상 누른 뒤 온 touchcancel은 길게 누르기로 인정해야 한다",
);
assertEqual(
  shouldRecordLongPressOnTouchCancel({ hasTouchStart: true, elapsedMs: 350 }),
  true,
  "iOS Safari·WebView의 350ms 시점 네이티브 시트 touchcancel도 길게 누르기로 인정해야 한다",
);
assertEqual(
  shouldRecordLongPressOnTouchCancel({ hasTouchStart: true, elapsedMs: SAVE_LONG_PRESS_CANCEL_MIN_MS - 1 }),
  false,
  "짧은 터치 직후 touchcancel은 길게 누르기로 세면 안 된다",
);
assertEqual(
  shouldRecordLongPressOnTouchCancel({ hasTouchStart: false, elapsedMs: 600 }),
  false,
  "스와이프로 취소된 뒤(hasTouchStart=false) 온 touchcancel은 길게 누르기로 세면 안 된다",
);

assertEqual(getMobileBrowserFamily(ANDROID_KAKAOTALK), "in_app_webview", "안드로이드 카톡 인앱은 in_app_webview로 분류한다");
assertEqual(getMobileBrowserFamily(IPHONE_KAKAOTALK), "in_app_webview", "아이폰 카톡 인앱도 in_app_webview로 분류한다");
assertEqual(getMobileBrowserFamily(SAMSUNG_INTERNET), "samsung_browser", "삼성 인터넷은 samsung_browser로 분류한다");
assertEqual(getMobileBrowserFamily(ANDROID_CHROME), "chrome_mobile", "안드로이드 크롬은 chrome_mobile로 분류한다");
assertEqual(getMobileBrowserFamily(IPHONE_SAFARI), "safari_ios", "아이폰 사파리는 safari_ios로 분류한다");
assertEqual(getMobileBrowserFamily("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0"), "other", "데스크톱 등은 other로 분류한다");
