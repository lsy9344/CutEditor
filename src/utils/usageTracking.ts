import { pageview } from "@vercel/analytics";
import type { EditorMenu } from "../ui/editorMenu";

// 기능 사용 기록(가상 페이지 방문). Vercel Hobby는 사용자 정의 이벤트를 받지 않으므로
// 기능을 쓸 때 가짜 주소를 "열었다"고 보내고, 주소별 방문자 수를 그 기능을 쓴 사람 수로 읽는다.
// 경로를 바꾸면 Vercel 화면의 과거 기록과 이어지지 않으니 이름은 바꾸지 않는다.
export const USAGE_PATHS = [
  "/open/frames", // 메뉴 버튼으로 패널을 열었다(데스크톱 레일·휴대폰 툴바)
  "/open/calendar",
  "/open/text",
  "/open/sticker",
  "/open/cutout",
  "/f/frames", // 프레임 틀을 골랐다
  "/f/calendar", // 달력 장을 골랐다
  "/f/text", // 글씨를 넣었다
  "/f/sticker", // 스티커를 붙였다
  "/f/cutout", // 내 사진 스티커 만들기를 눌렀다
  "/done/cutout", // 내 사진 스티커가 붙었다
  "/f/adjust", // 사진 보정(분위기·밝기 등)을 바꿨다
  "/f/erase", // 얼룩 지우기 획을 그었다
  "/save/start", // 저장을 시작했다
  "/save/done", // 저장(또는 휴대폰 사진 저장·공유)을 마쳤다
  "/save/failed", // 저장이 실패했다
  "/tutorial/done", // 사용법 안내를 끝까지 봤다
  "/tutorial/skip", // 사용법 안내를 건너뛰었다
] as const;

export type UsagePath = (typeof USAGE_PATHS)[number];

export const getMenuOpenPath = (menu: EditorMenu): UsagePath => `/open/${menu}`;

// 같은 방문(페이지를 연 뒤)에서 같은 기능은 한 번만 보낸다.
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

export const markUsage = createUsageTracker((path) => pageview({ route: path, path }));
