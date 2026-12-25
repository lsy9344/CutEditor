// 매장 프로그램(Boothy)과 주고받는 상대와 저장 주소를 정하는 규칙입니다. 허용 범위를 바꿀 때는 이 파일만 고칩니다.
export type BoothyHost = { window: Window; origin: string };

// 이 PC 안에서만 닿는 이름입니다. Boothy(Tauri) 창은 http://tauri.localhost, 개발 창은 http://localhost:1420 입니다.
const LOCAL_HOSTNAMES = ["localhost", "127.0.0.1", "[::1]"];
const LOCAL_HOSTNAME_SUFFIX = ".localhost";

// `http:localhost/save`처럼 빗금이 빠지거나 모자란 주소. new URL은 이 PC 주소로 읽지만 fetch는 편집기 서버의 상대 주소로 봅니다.
const ABSOLUTE_WEB_URL = /^https?:\/\/[^/\\]/i;

const parseLocalUrl = (value: string): URL | null => {
  if (!ABSOLUTE_WEB_URL.test(value)) return null;
  try {
    const url = new URL(value);
    const isLocal = LOCAL_HOSTNAMES.includes(url.hostname) || url.hostname.endsWith(LOCAL_HOSTNAME_SUFFIX);
    return isLocal && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
};

// 완성 사진을 직접 보내도 되는 저장 주소. 주소 창의 실행 정보는 누구나 꾸밀 수 있어 이 PC 밖으로는 보내지 않습니다.
// 검사한 주소와 보내는 주소가 달라지지 않도록, 보낼 때는 받은 글자가 아니라 여기서 돌려준 값만 씁니다.
// Boothy가 지금 주는 editor-bridge:// 주소는 여기서 거부되고, 실제 저장은 창 메시지로 합니다.
export const getLocalSaveUrl = (saveUrl: unknown): string | null =>
  typeof saveUrl === "string" ? parseLocalUrl(saveUrl.trim())?.href ?? null : null;

// 매장 창이 보내 주는 사진 값인지. Boothy는 늘 data:image/jpeg·png로 보내므로 다른 주소는 받으러 가지 않습니다.
export const isPhotoDataUrl = (value: unknown): value is string => typeof value === "string" && /^data:image\//i.test(value);

// 편집기를 띄운 창을 믿을지. 편집기와 같은 주소이거나 이 PC 안의 창만 믿습니다.
export const isTrustedHostOrigin = (hostOrigin: string, editorOrigin: string): boolean =>
  hostOrigin !== "null" && (hostOrigin === editorOrigin || parseLocalUrl(hostOrigin) !== null);

// 받은 메시지가 그 창에서 온 것인지. Boothy 창에서는 source나 origin이 비어 올 때가 있어 빈 값은 correlationId 확인에 맡깁니다.
export const isMessageFromHost = ({ source, origin }: Pick<MessageEvent, "source" | "origin">, host: BoothyHost): boolean =>
  (!source || source === host.window) && (!origin || origin === host.origin);

const readSameOrigin = (target: Window): string | null => {
  try {
    return target.location.origin;
  } catch {
    return null; // 다른 주소의 창은 읽을 수 없습니다
  }
};

const toTrustedHost = (target: Window, origin: string | null | undefined): BoothyHost | null =>
  origin && isTrustedHostOrigin(origin, window.location.origin) ? { window: target, origin } : null;

// 편집기를 iframe으로 띄운 창입니다. 준비 알림·가져오기·저장을 모두 이 창하고만 주고받습니다.
// Boothy는 모든 실행 방식에서 편집기를 iframe에 띄우므로, 새 창으로 연 쪽(window.opener)은 보지 않습니다.
export const findParentHost = (): BoothyHost | null => {
  if (typeof window === "undefined" || !window.parent || window.parent === window) return null;
  return toTrustedHost(window.parent, window.location.ancestorOrigins?.[0] ?? readSameOrigin(window.parent));
};
