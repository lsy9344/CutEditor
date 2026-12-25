import test from "node:test";
import assert from "node:assert/strict";

import { getStoreConnection, toBoothyLaunchContext } from "../../src/state/boothyLaunch.ts";

// Boothy가 실제로 주는 모양(비어 올 수 있는 값은 null)
const LAUNCH = {
  launchId: "launch-1",
  sessionId: "session-1",
  transport: null,
  photos: [{ assetId: "original:session-1:a.jpg", photoId: "a.jpg" }],
  initiallySelectedAssetIds: ["original:session-1:a.jpg"],
  completion: { saveUrl: "editor-bridge://session-1/launch-1/save", cancelUrl: "editor-bridge://x", statusUrl: null, maxPayloadBytes: 1000 },
};

test("Boothy가 주는 실행 정보는 비어 온 값이 있어도 그대로 받는다", () => {
  assert.equal(toBoothyLaunchContext(LAUNCH), LAUNCH);
  for (const launch of [{}, { sessionId: "s" }, { launchId: null, sessionId: "s", completion: null, initiallySelectedAssetIds: null }]) {
    assert.equal(toBoothyLaunchContext(launch), launch);
  }
});

test("자료형이 맞지 않는 실행 정보는 없는 것으로 본다", () => {
  const wrongValues = [
    null, 1, "글자", true, [], [LAUNCH],
    { ...LAUNCH, sessionId: 123 }, { ...LAUNCH, launchId: {} },
    { ...LAUNCH, initiallySelectedAssetIds: "a" }, { ...LAUNCH, initiallySelectedAssetIds: [1] },
    { ...LAUNCH, completion: "x" }, { ...LAUNCH, completion: [] }, { ...LAUNCH, completion: { saveUrl: 5193 } },
  ];
  for (const value of wrongValues) assert.equal(toBoothyLaunchContext(value), null, JSON.stringify(value));
});

test("매장 실행인지와 매장 창에 실제로 이어졌는지를 따로 본다", () => {
  const connect = (launchContext: Parameters<typeof getStoreConnection>[0]["launchContext"], hasParentHost: boolean, hasLocalSaveUrl = false) =>
    getStoreConnection({ launchContext, hasParentHost, hasLocalSaveUrl });
  assert.deepEqual(connect(LAUNCH, true), { isManagedByStore: true, canSaveToStore: true, isStoreSaveMissed: false });
  // 매장 주소를 보통 브라우저로 열었거나 매장 창을 확인하지 못했을 때
  assert.deepEqual(connect(LAUNCH, false), { isManagedByStore: false, canSaveToStore: false, isStoreSaveMissed: true });
  // 저장 주소가 빠진 매장 실행
  assert.deepEqual(connect({ ...LAUNCH, completion: null }, true), { isManagedByStore: true, canSaveToStore: false, isStoreSaveMissed: true });
  // 이 PC의 저장 주소로 직접 보낼 수 있을 때
  assert.deepEqual(connect(LAUNCH, false, true), { isManagedByStore: false, canSaveToStore: true, isStoreSaveMissed: false });
  // 매장 실행이 아니면 어느 창 안이든 보통 편집
  for (const launch of [null, {}, { sessionId: "  " }]) {
    assert.deepEqual(connect(launch, true), { isManagedByStore: false, canSaveToStore: false, isStoreSaveMissed: false });
  }
});
