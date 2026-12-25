import test from "node:test";
import assert from "node:assert/strict";
import { getPhotoPlacementInNewSlot, getPhotoSlotChanges, type PhotoFitInSlot } from "../../src/canvas/photoSwap.ts";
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
type Placement = Pick<UserImage, "x" | "y" | "scaleX" | "scaleY">;
// 칸의 네 모서리를 사진 좌표로 되돌려, 모두 사진 안에 있는지 봅니다.
const isCovering = (rotation: number, { slot, displaySize }: PhotoFitInSlot, { x, y, scaleX, scaleY }: Placement) => {
  const radians = (rotation * Math.PI) / 180;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([sideX, sideY]) => {
    const fromPhotoX = (sideX * slot.width) / 2 - (x - displaySize.width / 2);
    const fromPhotoY = (sideY * slot.height) / 2 - (y - displaySize.height / 2);
    const photoX = (fromPhotoX * Math.cos(radians) + fromPhotoY * Math.sin(radians)) / scaleX;
    const photoY = (-fromPhotoX * Math.sin(radians) + fromPhotoY * Math.cos(radians)) / scaleY;
    return photoX >= -0.01 && photoX <= displaySize.width + 0.01 && photoY >= -0.01 && photoY <= displaySize.height + 0.01;
  });
};
// 사진 한가운데가 칸 한가운데에 오도록 돌린 사진
const createCenteredPhoto = (rotation: number, scale: number, { displaySize }: PhotoFitInSlot) => {
  const radians = (rotation * Math.PI) / 180;
  const [halfWidth, halfHeight] = [(displaySize.width * scale) / 2, (displaySize.height * scale) / 2];
  return createImage("a", "s1", {
    rotation, scaleX: scale, scaleY: scale,
    x: displaySize.width / 2 - (halfWidth * Math.cos(radians) - halfHeight * Math.sin(radians)),
    y: displaySize.height / 2 - (halfWidth * Math.sin(radians) + halfHeight * Math.cos(radians)),
  });
};

test("칸 크기가 같으면 확대·위치가 그대로다", () => {
  const photo = createImage("a", "s1", { x: 12, y: -7, scaleX: 1.4, scaleY: 1.4, rotation: 10 });
  assert.deepEqual(getPhotoPlacementInNewSlot(photo, fit(200, 300), fit(200, 300)), { x: 12, y: -7, scaleX: 1.4, scaleY: 1.4 });
});

test("크기만 다른 칸에서는 칸 한가운데에 보이던 곳이 그대로 한가운데에 있다", () => {
  for (const rotation of [0, 15]) {
    const photo = createImage("a", "s1", { x: -60, y: -40, scaleX: 1.5, scaleY: 1.5, rotation });
    const [from, to] = [fit(200, 300), fit(100, 150)];
    const offset = getPhotoPlacementInNewSlot(photo, from, to);
    const [before, after] = [getCenterUv(photo, from, photo), getCenterUv(photo, to, offset)];
    before.forEach((value, index) => assert.ok(Math.abs(value - after[index]) < 1e-9, `${rotation}도`));
  }
});

test("칸을 꽉 채우던 사진은 모양이 다른 칸으로 가도 가장자리가 비지 않는다", () => {
  const [tall, wide] = [fit(60, 150), fit(150, 80)];
  const photo = createImage("a", "s1", { x: 80, y: 0 }); // 세로로 긴 칸에서 왼쪽 끝을 보이게 끌어 둔 사진
  assert.equal(isCovering(0, tall, photo), true, "앞 칸");
  assert.equal(isCovering(0, wide, getPhotoPlacementInNewSlot(photo, tall, wide)), true, "새 칸");
});

test("돌린 사진도 앞 칸을 꽉 채웠으면 모양이 다른 새 칸의 네 모서리를 덮고, 필요한 만큼만 커진다", () => {
  const slots = [fit(60, 150), fit(150, 80), fit(100, 100)];
  for (const rotation of [90, -90, 180, 270, 12, -37, 45, 450]) {
    for (const from of slots) {
      const scale = [1, 1.5, 2, 3, 4, 6].find((candidate) => isCovering(rotation, from, createCenteredPhoto(rotation, candidate, from)))!;
      const photo = createCenteredPhoto(rotation, scale, from);
      for (const to of slots) {
        const placement = getPhotoPlacementInNewSlot(photo, from, to);
        const label = `${rotation}도 ${from.slot.width}×${from.slot.height} → ${to.slot.width}×${to.slot.height}`;
        assert.equal(isCovering(rotation, to, placement), true, label);
        assert.ok(placement.scaleX >= photo.scaleX && placement.scaleX === placement.scaleY, label);
        if (placement.scaleX > photo.scaleX) {
          const smaller = createCenteredPhoto(rotation, placement.scaleX * 0.99, to);
          assert.equal(isCovering(rotation, to, smaller), false, `${label}: 더 작아도 덮을 수 있으면 안 됩니다`);
        }
      }
    }
  }
});

test("한쪽으로 끌어 둔 돌린 사진도 덮고, 맞바꾸면 두 사진 모두 덮는다", () => {
  const [tall, wide] = [fit(60, 150), fit(150, 80)];
  const centered = createCenteredPhoto(90, 1, tall);
  const dragged = { ...centered, y: centered.y + 37 }; // 90도 돌리면 사진의 긴 변이 세로라 위아래로만 여유가 있습니다
  assert.equal(isCovering(90, tall, dragged), true, "앞 칸");
  const other = { ...createCenteredPhoto(20, 4, wide), id: "b", slotId: "s2" };
  assert.equal(isCovering(20, wide, other), true, "상대 칸");
  const changes = getPhotoSlotChanges({ images: [dragged, other], imageId: "a", targetSlotId: "s2", getFitInSlot: (_image, slotId) => (slotId === "s1" ? tall : wide) });
  assert.deepEqual(changes.map(({ id, slotId }) => [id, slotId]), [["a", "s2"], ["b", "s1"]]);
  assert.equal(isCovering(90, wide, changes[0]), true, "옮긴 사진");
  assert.equal(isCovering(20, tall, changes[1]), true, "맞바꾼 사진");
});

test("돌린 사진에 손님이 남긴 여백은 채우지 않는다", () => {
  const [from, to] = [fit(60, 150), fit(150, 80)];
  const photo = createCenteredPhoto(30, 0.5, from);
  assert.equal(isCovering(30, from, photo), false);
  const placement = getPhotoPlacementInNewSlot(photo, from, to);
  assert.deepEqual([placement.scaleX, placement.scaleY], [0.5, 0.5]);
});

test("손님이 일부러 비워 둔 자리는 채우지 않는다", () => {
  const photo = createImage("a", "s1", { x: 90, scaleX: 0.5, scaleY: 0.5 });
  const [from, to] = [fit(200, 300), fit(100, 150)];
  assert.deepEqual(getPhotoPlacementInNewSlot(photo, from, to), { x: 45, y: 0, scaleX: 0.5, scaleY: 0.5 });
});

test("사진이 있는 칸을 누르면 맞바꾸고, 빈 칸이면 옮기고, 같은 칸이면 아무 일도 없다", () => {
  const images = [createImage("a", "s1", { x: 10 }), createImage("b", "s2", { x: -20 })];
  const slots: Record<string, PhotoFitInSlot> = { s1: fit(200, 300), s2: fit(100, 150), s3: fit(200, 300) };
  const getFitInSlot = (_image: UserImage, slotId: string) => slots[slotId];
  assert.deepEqual(getPhotoSlotChanges({ images, imageId: "a", targetSlotId: "s2", getFitInSlot }), [
    { id: "a", slotId: "s2", x: 5, y: 0, scaleX: 1, scaleY: 1 },
    { id: "b", slotId: "s1", x: -40, y: 0, scaleX: 1, scaleY: 1 },
  ]);
  assert.deepEqual(getPhotoSlotChanges({ images, imageId: "a", targetSlotId: "s3", getFitInSlot }), [{ id: "a", slotId: "s3", x: 10, y: 0, scaleX: 1, scaleY: 1 }]);
  assert.deepEqual(getPhotoSlotChanges({ images, imageId: "a", targetSlotId: "s1", getFitInSlot }), []);
  assert.deepEqual(getPhotoSlotChanges({ images, imageId: "없음", targetSlotId: "s2", getFitInSlot }), []);
});

test("빈 칸으로 옮기기를 이어서 해도 앞뒤 조작과 한 단계로 묶이지 않는다", () => {
  const createDocument = (userImages: UserImage[]) => ({ frameColor: "#fff", userImages, texts: [], stickers: [] } as unknown as Parameters<typeof getContinuousEditKey>[0]);
  const before = createDocument([createImage("a", "s1", { x: 10 })]);
  const after = createDocument([createImage("a", "s2", { x: 5 })]);
  assert.equal(getContinuousEditKey(before, after), null);
});
