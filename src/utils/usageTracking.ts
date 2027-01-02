import { pageview } from "@vercel/analytics";
import type { FaceEdit, FaceSettings } from "../photo/photoEdits.ts";
import { hasFaceEffect } from "../photo/photoEdits.ts";
import type { EditorMenu } from "../ui/editorMenu";
import { sendAnalyticsEvent, type AnalyticsParams } from "./googleAnalytics.ts";

// 기능 사용 기록. 같은 이벤트를 두 곳에 보낸다.
// - Google Analytics: 이름과 매개변수를 매번 그대로 보낸다(횟수·디자인·걸린 시간 분석).
// - Vercel(가상 페이지 방문): Hobby는 사용자 정의 이벤트를 받지 않으므로 기능마다 가짜 주소를
//   한 방문에 한 번 "열었다"고 보낸다. 경로를 바꾸면 과거 기록과 이어지지 않으니 이름은 바꾸지 않는다.
export const USAGE_PATHS = [
  "/open/frames", // 메뉴 버튼으로 패널을 열었다(데스크톱 레일·휴대폰 툴바)
  "/open/calendar",
  "/open/text",
  "/open/sticker",
  "/open/cutout",
  "/open/face", // AI 얼굴 보정 창을 열었다
  "/f/frames", // 프레임 틀을 골랐다
  "/f/calendar", // 달력 장을 골랐다
  "/f/text", // 글씨를 넣었다
  "/f/sticker", // 스티커를 붙였다
  "/f/cutout", // 내 사진 스티커 만들기를 눌렀다
  "/done/cutout", // 내 사진 스티커가 붙었다
  "/f/adjust", // 사진 보정(분위기·밝기 등)을 바꿨다
  "/f/face", // AI 얼굴 보정을 사진에 적용했다
  "/f/erase", // 얼룩 지우기 획을 그었다
  "/photo/add", // 사진을 넣었다(틀을 고른 사람 중 편집을 시작한 사람)
  "/save/start", // 저장을 시작했다
  "/save/preview", // 휴대폰 저장 화면('사진이 준비됐어요')까지 갔다. 길게 눌러 저장한 사람은 여기까지만 셀 수 있다
  "/save/long-press", // 휴대폰 저장 화면에서 완성 사진을 길게 눌러 저장 메뉴를 열었다(추정 저장)
  "/save/done", // 저장(또는 휴대폰 사진 저장·공유)을 마쳤다
  "/save/failed", // 저장이 실패했다
  "/tutorial/done", // 사용법 안내를 끝까지 봤다
  "/tutorial/skip", // 사용법 안내를 건너뛰었다
] as const;

export type UsagePath = (typeof USAGE_PATHS)[number];

// Vercel로 보내기 직전에 주소의 쿼리·해시를 뗀다. 매장 실행 주소에는 세션 정보(launchContext)가 실려 있다.
// 가상 페이지 경로는 쿼리가 없어 그대로 남는다.
export const removeUrlDetails = <T extends { url: string }>(event: T): T => ({ ...event, url: event.url.replace(/[?#].*$/s, "") });

// GA 이벤트 이름과 함께 보내는 매개변수. 이름을 바꾸면 GA 보고서의 과거 기록과 이어지지 않는다.
export const USAGE_EVENT_NAMES = [
  "menu_open", // menu, menu_place(rail·toolbar·gallery: 처음 화면의 [달력 만들기])
  "home_quick_pick_click", // slot_role(hero·quick_1..3·calendar), layout_id
  "category_pick", // category
  "calendar_months_pick", // months_per_page, place(panel·lightbox)
  "calendar_preview_open", // design_id, months_per_page
  "layout_select", // layout_kind, layout_id, design_id, months_per_page
  "photo_add", // file_type, file_size_mb
  "boothy_import_request", // 매장 기계에 오늘 찍은 사진을 달라고 했다
  "boothy_import_done",
  "photo_transform", // 칸 안에서 사진 옮기기·확대
  "photo_delete",
  "photo_replace", // 사진이 있던 칸에 다른 사진을 넣었다(photo_add도 함께 센다)
  "photo_swap", // is_empty_target(빈 칸으로 옮김). 두 칸의 자리를 바꿨다
  "photo_adjust", // preset_id
  "adjust_apply_all",
  "face_retouch_open", // has_existing_retouch
  "face_retouch_ready", // face_count, duration_ms, from_cache
  "face_retouch_apply", // face_count, retouched_face_count, face_preset(off·natural·bright·custom), edited_individual, used_compare
  "face_retouch_cancel", // stage(detecting·ready·error), face_count
  "face_retouch_failed", // fail_reason(no-webgl·no-face·load-error·preview-error)
  "photo_tool_mode", // mode
  "photo_erase", // 얼룩 지우기 획
  "frame_color_change", // color
  "text_add", // font_family, font_size, font_color, is_bold, is_italic, is_vertical, text_align, text_length
  "text_edit", // fields, font_family
  "text_move",
  "text_delete",
  "sticker_add", // sticker_id, sticker_group
  "sticker_replace", // sticker_id, sticker_group (고른 스티커를 다른 스티커로 바로 교체)
  "sticker_edit", // fields, is_cutout
  "sticker_delete", // is_cutout
  "cutout_start", // subject_kind
  "cutout_done", // duration_ms, attempt, found_by(start: 처음 방법, center: 사람을 못 찾아 자동으로 사진 가운데)
  "cutout_not_found", // 사진 가운데에서도 못 찾아 직접 고르기로 넘어갔다
  "cutout_failed", // attempt
  "cutout_cancel", // 만드는 중 취소
  "cutout_pick_cancel", // 직접 고르기 취소·Esc(attempt)
  "cutout_regenerate", // 다시 고르기·다듬기 시작(attempt)
  "cutout_regenerate_done", // 다시 고르기·다듬기 성공(attempt)
  "undo",
  "redo",
  "save_start", // save_route
  "save_preview", // 휴대폰 저장 화면이 열렸다
  "save_preview_open_tab", // 휴대폰 저장 화면에서 [사진 크게 보기]로 새 탭을 열었다(layout_kind, layout_id, browser_family)
  "save_long_press", // 휴대폰 저장 화면에서 완성 사진을 길게 눌러 저장 메뉴를 열었다(추정 저장, trigger_type, layout_kind, layout_id, browser_family)
  "save_done", // save_location, duration_ms, missing_sticker_count, photo_count, text_count, sticker_count, layout_kind, layout_id
  "work_reset", // 저장 완료 후 [새 작품 만들기]로 캔버스를 비웠다
  "save_failed", // fail_reason
  "save_cancelled",
  "sticker_save", // '이 스티커만 저장'
  "notice_show", // notice_kind, notice_detail
  "tutorial_next", // step, tutorial_mode(quick·full)
  "tutorial_complete", // step, tutorial_mode(quick·full)
  "tutorial_skip", // step, tutorial_mode(quick·full)
  "tutorial_open", // tutorial_mode(full)
  "feature_intro_show", // feature_id, intro_version. 앱에 들어와 새 기능 소개 팝업이 보였다
  "feature_intro_close", // feature_id, close_method(start·close-button·escape·backdrop), duration_ms
  "editor_leave", // 화면을 떠날 때(앱 전환 hidden·닫기 pagehide)의 상태
] as const;

export type UsageEventName = (typeof USAGE_EVENT_NAMES)[number];

export const getMenuOpenPath = (menu: EditorMenu): UsagePath => `/open/${menu}`;

// GA 이벤트 중 Vercel에도 셀 것만 경로로 바꾼다.
export const getVercelUsagePath = (eventName: UsageEventName, params: AnalyticsParams): UsagePath | null => {
  switch (eventName) {
    case "menu_open":
      return getMenuOpenPath(params.menu as EditorMenu);
    case "layout_select":
      return params.layout_kind === "calendar" ? "/f/calendar" : "/f/frames";
    case "text_add":
      return "/f/text";
    case "sticker_add":
      return "/f/sticker";
    case "cutout_start":
      return "/f/cutout";
    case "cutout_done":
      return "/done/cutout";
    case "photo_adjust":
      return "/f/adjust";
    case "face_retouch_open":
      return "/open/face";
    case "face_retouch_apply":
      return params.face_preset === "off" ? null : "/f/face";
    case "photo_erase":
      return "/f/erase";
    case "photo_add":
      return "/photo/add";
    case "save_start":
      return "/save/start";
    case "save_preview":
      return "/save/preview";
    case "save_long_press":
      return "/save/long-press";
    case "save_done":
      return "/save/done";
    case "save_failed":
      return "/save/failed";
    case "tutorial_complete":
      return "/tutorial/done";
    case "tutorial_skip":
      return "/tutorial/skip";
    default:
      return null;
  }
};

// 같은 방문(페이지를 연 뒤)에서 같은 경로는 한 번만 보낸다.
// 주소별 방문자 수가 곧 사용한 사람 수가 되고, 무료 월 5만 건 한도도 아낀다.
export const createUsageTracker = (send: (path: UsagePath) => void) => {
  const sentPaths = new Set<UsagePath>();
  return (path: UsagePath): void => {
    if (sentPaths.has(path)) return;
    sentPaths.add(path);
    try {
      send(path);
    } catch {
      // 기록 실패는 편집에 영향을 주지 않는다.
    }
  };
};

const markVercelUsage = createUsageTracker((path) => pageview({ route: path, path }));

export const trackUsage = (eventName: UsageEventName, params: AnalyticsParams = {}) => {
  const vercelPath = getVercelUsagePath(eventName, params);
  if (vercelPath) markVercelUsage(vercelPath);
  sendAnalyticsEvent(eventName, params);
};

// 끌기·글자 고치기처럼 잇달아 생기는 편집은 같은 열쇠로 일정 시간에 한 번만 센다.
export const createThrottle = (intervalMs: number, now: () => number = Date.now) => {
  const lastSentAt = new Map<string, number>();
  return (key: string): boolean => {
    const currentTime = now();
    const previousTime = lastSentAt.get(key);
    if (previousTime !== undefined && currentTime - previousTime < intervalMs) return false;
    lastSentAt.set(key, currentTime);
    return true;
  };
};

const EDIT_THROTTLE_MS = 3000;
const shouldSendEdit = createThrottle(EDIT_THROTTLE_MS);

export const trackUsageThrottled = (eventName: UsageEventName, params: AnalyticsParams = {}, throttleKey = "") => {
  if (!shouldSendEdit(`${eventName}:${throttleKey}`)) return;
  trackUsage(eventName, params);
};

const decodePathPart = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

// 사진 파일 종류만 남긴다. 매장 기계 사진은 종류 뒤에 ';name=<파일 이름>'이 붙어 올 수 있어 떼어 낸다.
export const getSafeImageFileType = (fileType: string) => {
  const baseType = fileType.split(";")[0].trim().toLowerCase();
  return /^image\/[a-z0-9.+-]{1,30}$/.test(baseType) ? baseType : "unknown";
};

const STICKER_PREFIX_GROUPS: ReadonlyArray<readonly [string, string]> = [
  ["1s_", "basic"],
  ["2s_", "lettering"],
  ["3s_", "bubble"],
];

// 스티커 주소에서 파일 이름(디자인 이름)과 묶음을 뽑는다. 파일명 접두사(1s_/2s_/3s_)를 우선 분류하고,
// 그 외 경로는 폴더 이름을 쓴다. 사진에서 만든 스티커(blob·data)는 'custom'.
export const getStickerAnalyticsId = (src: string) => {
  if (/^(?:blob|data):/i.test(src)) return { sticker_id: "custom", sticker_group: "custom" };
  const pathParts = src.split(/[?#]/)[0].split("/").filter(Boolean);
  const fileName = pathParts[pathParts.length - 1] ?? "unknown";
  const stickerId = decodePathPart(fileName.replace(/\.[a-z0-9]+$/i, ""));
  const lowerStickerId = stickerId.toLowerCase();
  const matchedPrefix = STICKER_PREFIX_GROUPS.find(([prefix]) => lowerStickerId.startsWith(prefix));
  return {
    sticker_id: stickerId,
    sticker_group: matchedPrefix ? matchedPrefix[1] : decodePathPart(pathParts[pathParts.length - 2] ?? "none"),
  };
};

const MENU_SCREEN_TITLES: Record<EditorMenu, string> = {
  frames: "프레임 패널",
  calendar: "달력 패널",
  text: "글씨 패널",
  sticker: "스티커 패널",
  cutout: "내 사진 스티커 패널",
};

export type FacePresetId = "off" | "natural" | "bright" | "custom";

const FACE_PRESET_TARGETS: ReadonlyArray<readonly [Exclude<FacePresetId, "custom">, FaceSettings]> = [
  ["off", { eyes: 0, contour: 0, skin: 0 }],
  ["natural", { eyes: 32, contour: 28, skin: 48 }],
  ["bright", { eyes: 46, contour: 40, skin: 68 }],
];

// AI 얼굴 보정 적용 시 모든 얼굴이 같은 프리셋 값이면 프리셋 ID를, 하나라도 다르면 'custom'을 반환한다.
export const getFaceRetouchPresetId = (faces: readonly FaceEdit[]): FacePresetId => {
  if (faces.length === 0 || !faces.some(hasFaceEffect)) return "off";
  for (const [presetId, target] of FACE_PRESET_TARGETS) {
    if (faces.every(({ settings }) => settings.skin === target.skin && settings.eyes === target.eyes && settings.contour === target.contour)) {
      return presetId;
    }
  }
  return "custom";
};

// GA 화면(가상 페이지) 이름. 새 기능 소개 > 사용법 > 저장 화면 > AI 얼굴 보정 > 열린 패널 > 틀 고르기·편집 순으로 앞의 것을 고른다.
export const getAnalyticsScreen = ({ isFeatureIntroOpen, isTutorialOpen, isExportOverlayOpen, isFaceRetouchOpen = false, openPanel, canvasMode }: {
  isFeatureIntroOpen: boolean;
  isTutorialOpen: boolean;
  isExportOverlayOpen: boolean;
  isFaceRetouchOpen?: boolean;
  openPanel: EditorMenu | null;
  canvasMode: "gallery" | "editor";
}): { id: string; title: string } => {
  if (isFeatureIntroOpen) return { id: "feature-intro", title: "새 기능 소개" };
  if (isTutorialOpen) return { id: "tutorial", title: "사용법" };
  if (isExportOverlayOpen) return { id: "save-sheet", title: "휴대폰 저장 화면" };
  if (isFaceRetouchOpen) return { id: "face-retouch", title: "AI 얼굴 보정" };
  if (openPanel) return { id: `panel/${openPanel}`, title: MENU_SCREEN_TITLES[openPanel] };
  if (canvasMode === "gallery") return { id: "gallery", title: "틀 고르기" };
  return { id: "editor", title: "편집 화면" };
};
