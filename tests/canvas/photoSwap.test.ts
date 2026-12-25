import test from "node:test";
import assert from "node:assert/strict";
import { getPhotoOffsetInNewSlot, getPhotoSlotChanges, type PhotoFitInSlot } from "../../src/canvas/photoSwap.ts";
import { getFittedImageSize } from "../../src/canvas/keyboardShortcuts.ts";
import { getContinuousEditKey } from "../../src/state/historyGroup.ts";
import { createDefaultPhotoEdits } from "../../src/photo/photoEdits.ts";
import type { PhotoFit } from "../../src/types/editorLayout.ts";
import type { UserImage } from "../../src/types/frame.ts";

const createImage = (id: string, slotId: string, changes: Partial<UserImage> = {}): UserImage => ({
  id, slotId, url: `blob:${id}`, x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, edits: createDefaultPhotoEdits(), ...changes,
} as UserImage);
const PHOTO = { width: 3000, height: 2000 };
const fit = (width: number, height: number, photoFit: PhotoFit = "cover"): PhotoFitInSlot => ({
  slot: { width, height }, displaySize: getFittedImageSize(photoFit, PHOTO.width, PHOTO.height, width, height),
});
// 칸 가운데에 보이는 사진 속 자리(0~1)
const getCenterUv = (photo: UserImage, { displaySize }: PhotoFitInSlot, offset: { x: number; y: number }) => [
  (displaySize.width / 2 - offset.x) / photo.scaleX / displaySize.width,
  (displaySize.height / 2 - offset.y) / photo.scaleY / displaySize.height,
];
const isCovering = (photo: UserImage, { slot, displaySize }: PhotoFitInSlot, offset: { x: number; y: number }) => (
  (["x", "y"] as const).every((axis) => {
    const side = axis === "x" ? "width" : "height";
    const scale = axis === "x" ? photo.scaleX : photo.scaleY;
    const start = offset[axis] - displaySize[side] / 2;
    return start <= -slot[side] / 2 + 0.01 && start + displaySize[side] * scale >= slot[side] / 2 - 0.01;
  })
);

test("칸 크기가 같으면 확대·위치가 그대로다", () => {
  const photo = createImage("a", "s1", { x: 12, y: -7, scaleX: 1.4, scaleY: 1.4, rotation: 10 });
  assert.deepEqual(getPhotoOffsetInNewSlot(photo, fit(200, 300), fit(200, 300)), { x: 12, y: -7 });
});

test("크기만 다른 칸에서는 칸 한가운데에 보이던 곳이 그대로 한가운데에 있다", () => {
  for (const rotation of [0, 15]) {
    const photo = createImage("a", "s1", { x: -60, y: -40, scaleX: 1.5, scaleY: 1.5, rotation });
    const [from, to] = [fit(200, 300), fit(100, 150)];
    const offset = getPhotoOffsetInNewSlot(photo, from, to);
    const [before, after] = [getCenterUv(photo, from, photo), getCenterUv(photo, to, offset)];
    before.forEach((value, index) => assert.ok(Math.abs(value - after[index]) < 1e-9, `${rotation}도`));
  }
});

test("칸을 꽉 채우던 사진은 모양이 다른 칸으로 가도 가장자리가 비지 않는다", () => {
  const [tall, wide] = [fit(60, 150), fit(150, 80)];
  const photo = createImage("a", "s1", { x: 80, y: 0 }); // 세로로 긴 칸에서 왼쪽 끝을 보이게 끌어 둔 사진
  assert.equal(isCovering(photo, tall, photo), true, "앞 칸");
  assert.equal(isCovering(photo, wide, getPhotoOffsetInNewSlot(photo, tall, wide)), true, "새 칸");
});

test("손님이 일부러 비워 둔 자리는 채우지 않는다", () => {
  const photo = createImage("a", "s1", { x: 90, scaleX: 0.5, scaleY: 0.5 });
  const [from, to] = [fit(200, 300), fit(100, 150)];
  assert.deepEqual(getPhotoOffsetInNewSlot(photo, from, to), { x: 45, y: 0 });
});

test("사진이 있는 칸을 누르면 맞바꾸고, 빈 칸이면 옮기고, 같은 칸이면 아무 일도 없다", () => {
  const images = [createImage("a", "s1", { x: 10 }), createImage("b", "s2", { x: -20 })];
  const slots: Record<string, PhotoFitInSlot> = { s1: fit(200, 300), s2: fit(100, 150), s3: fit(200, 300) };
  const getFitInSlot = (_image: UserImage, slotId: string) => slots[slotId];
  assert.deepEqual(getPhotoSlotChanges({ images, imageId: "a", targetSlotId: "s2", getFitInSlot }), [
    { id: "a", slotId: "s2", x: 5, y: 0 },
    { id: "b", slotId: "s1", x: -40, y: 0 },
  ]);
  assert.deepEqual(getPhotoSlotChanges({ images, imageId: "a", targetSlotId: "s3", getFitInSlot }), [{ id: "a", slotId: "s3", x: 10, y: 0 }]);
  assert.deepEqual(getPhotoSlotChanges({ images, imageId: "a", targetSlotId: "s1", getFitInSlot }), []);
  assert.deepEqual(getPhotoSlotChanges({ images, imageId: "없음", targetSlotId: "s2", getFitInSlot }), []);
});

test("빈 칸으로 옮기기를 이어서 해도 앞뒤 조작과 한 단계로 묶이지 않는다", () => {
  const createDocument = (userImages: UserImage[]) => ({ frameColor: "#fff", userImages, texts: [], stickers: [] } as unknown as Parameters<typeof getContinuousEditKey>[0]);
  const before = createDocument([createImage("a", "s1", { x: 10 })]);
  const after = createDocument([createImage("a", "s2", { x: 5 })]);
  assert.equal(getContinuousEditKey(before, after), null);
});
