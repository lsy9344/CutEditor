// 새 기능 소개: 앱에 들어오면 한 장으로 새 기능을 알리는 팝업의 규칙과 글.
// 무엇을 소개하는지, 누구에게 얼마나 자주 보일지는 이 파일만 고치면 바뀝니다.

// 지금 소개하는 기능과 판. 소개할 기능이나 내용을 바꿔 이미 본 손님에게도 다시 보이려면 판을 올립니다.
export const FEATURE_INTRO_ID = "ai-face";
export const FEATURE_INTRO_VERSION = 1;

// 이 브라우저가 마지막으로 본 소개를 기억하는 자리(localStorage)와 값. 값에 판이 들어 있어 판을 올리면 다시 보입니다.
// 손님 정보는 넣지 않고, 손님이 바뀌는 화면(매장 PC·매장 기계)에는 아무것도 남기지 않습니다.
export const FEATURE_INTRO_STORAGE_KEY = "cuteditor.featureIntro.seen";
export const FEATURE_INTRO_SEEN_VALUE = `${FEATURE_INTRO_ID}@${FEATURE_INTRO_VERSION}`;

export type FeatureIntroAudience = "personal" | "shared";
export type FeatureIntroFrequency = "once-per-browser" | "every-visit" | "never";

// 누구에게 얼마나 자주 보일지. 이 표만 고치면 기준이 바뀝니다.
// - once-per-browser: 이 브라우저가 이 판을 본 적이 없을 때만(개인 휴대폰은 같은 손님이 다시 들어옵니다)
// - every-visit: 앱을 열 때마다(매장 PC와 매장 기계는 열 때마다 손님이 다릅니다)
// - never: 보이지 않음
export const FEATURE_INTRO_FREQUENCY: Record<FeatureIntroAudience, FeatureIntroFrequency> = {
  personal: "once-per-browser",
  shared: "every-visit",
};

// 손님이 바뀌는 화면인지 정합니다. 사용법 안내와 같은 기준입니다(Boothy로 열었거나 큰 화면이면 매장 기계로 봅니다).
export const getFeatureIntroAudience = ({ isMobileLayout, isBoothLaunch }: { isMobileLayout: boolean; isBoothLaunch: boolean }): FeatureIntroAudience =>
  (isBoothLaunch || !isMobileLayout ? "shared" : "personal");

// 앱에 들어올 때 소개를 띄울지 정합니다. seenValue는 이 브라우저에 남은 기억(없거나 읽지 못하면 null)입니다.
export const shouldShowFeatureIntro = ({ isMobileLayout, isBoothLaunch, seenValue, frequency = FEATURE_INTRO_FREQUENCY }: {
  isMobileLayout: boolean;
  isBoothLaunch: boolean;
  seenValue: string | null;
  frequency?: Record<FeatureIntroAudience, FeatureIntroFrequency>;
}): boolean => {
  const audienceFrequency = frequency[getFeatureIntroAudience({ isMobileLayout, isBoothLaunch })];
  if (audienceFrequency === "never") return false;
  if (audienceFrequency === "every-visit") return true;
  return seenValue !== FEATURE_INTRO_SEEN_VALUE;
};

type SeenStorage = Pick<Storage, "getItem" | "setItem">;

// 저장소를 못 쓰는 브라우저(저장 차단, 일부 사생활 보호 모드)에서는 null입니다.
export const getFeatureIntroStorage = (): SeenStorage | null => {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
};

export const readFeatureIntroSeen = (storage: SeenStorage | null): string | null => {
  try {
    return storage?.getItem(FEATURE_INTRO_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
};

// 소개가 보였을 때 부릅니다. 한 번만 보이는 화면에서만 본 판을 남깁니다.
export const rememberFeatureIntroSeen = ({ isMobileLayout, isBoothLaunch, storage, frequency = FEATURE_INTRO_FREQUENCY }: {
  isMobileLayout: boolean;
  isBoothLaunch: boolean;
  storage: SeenStorage | null;
  frequency?: Record<FeatureIntroAudience, FeatureIntroFrequency>;
}): void => {
  if (frequency[getFeatureIntroAudience({ isMobileLayout, isBoothLaunch })] !== "once-per-browser") return;
  try {
    storage?.setItem(FEATURE_INTRO_STORAGE_KEY, FEATURE_INTRO_SEEN_VALUE);
  } catch {
    // 기억하지 못하면 다음에 한 번 더 보일 뿐이라 넘깁니다.
  }
};

export type FeatureIntroCloseMethod = "start" | "close-button" | "escape" | "backdrop";

// 팝업의 글과 그림. 그림은 가상 가족사진에 앱의 얼굴 보정 「자연스럽게」를 그대로 돌린 결과입니다(아이는 피부톤만).
export const FEATURE_INTRO_CONTENT = {
  badge: "새 기능",
  title: "AI 얼굴 보정",
  lines: [
    "AI가 가족 얼굴을 찾아 한 번에 보정해요.",
    "사진을 고른 뒤 [AI 얼굴 보정]을 눌러요.",
  ],
  startLabel: "시작하기",
  closeLabel: "닫기",
  beforeLabel: "보정 전",
  afterLabel: "보정 후",
  beforeImage: "/feature-intro/ai-face-before.webp",
  afterImage: "/feature-intro/ai-face-after.webp",
  imageLabel: "가족사진의 AI 얼굴 보정 전과 후",
  imageNote: "예시 사진 속 가족은 가상 인물이에요.",
} as const;
