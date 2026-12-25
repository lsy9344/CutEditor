import { isBoothySessionSave } from "./saveFlow.ts";

// 매장 프로그램(Boothy)이 편집기를 열 때 주소에 실어 주는 실행 정보입니다.
export type BoothyLaunchContext = {
  launchId?: string | null;
  sessionId?: string | null;
  initiallySelectedAssetIds?: string[] | null;
  completion?: { saveUrl?: string | null } | null;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isOptionalString = (value: unknown): boolean => value === undefined || value === null || typeof value === "string";

// 주소는 누구나 꾸밀 수 있습니다. 편집기가 읽는 값의 자료형이 맞지 않으면 실행 정보가 없는 것으로 보고 보통 편집을 엽니다.
export const toBoothyLaunchContext = (value: unknown): BoothyLaunchContext | null => {
  if (!isObject(value)) return null;
  const { launchId, sessionId, initiallySelectedAssetIds: assetIds, completion } = value;
  if (!isOptionalString(launchId) || !isOptionalString(sessionId)) return null;
  if (assetIds !== undefined && assetIds !== null && !(Array.isArray(assetIds) && assetIds.every((id) => typeof id === "string"))) return null;
  if (completion !== undefined && completion !== null && !(isObject(completion) && isOptionalString(completion.saveUrl))) return null;
  return value as BoothyLaunchContext;
};

export type StoreConnection = {
  isManagedByStore: boolean; // 확인된 매장 창이 이 편집기를 띄워 관리합니다. 이때만 닫기 경고를 끕니다
  canSaveToStore: boolean; // 매장 사진 목록에 저장할 길이 실제로 있습니다
  isStoreSaveMissed: boolean; // 매장 실행인데 저장할 길이 없습니다. 이 기기에 저장하고 그렇게 알립니다
};

// '매장 저장이 필요한 실행인가'와 '실제로 이어졌는가'를 따로 봅니다. 주소의 실행 정보만으로는 이어졌다고 보지 않습니다.
export const getStoreConnection = ({ launchContext, hasParentHost, hasLocalSaveUrl }: {
  launchContext: BoothyLaunchContext | null;
  hasParentHost: boolean;
  hasLocalSaveUrl: boolean;
}): StoreConnection => {
  const isStoreLaunch = Boolean(launchContext?.sessionId?.trim());
  const canSaveToStore = (hasParentHost || hasLocalSaveUrl) && isBoothySessionSave({
    saveUrl: launchContext?.completion?.saveUrl,
    sessionId: launchContext?.sessionId,
    launchId: launchContext?.launchId,
  });
  return { isManagedByStore: isStoreLaunch && hasParentHost, canSaveToStore, isStoreSaveMissed: isStoreLaunch && !canSaveToStore };
};
