import type { UserImage } from "../types/frame";

type Size = { width: number; height: number };
type PhotoTransform = Pick<UserImage, "x" | "y" | "scaleX" | "scaleY" | "rotation">;
// 한 칸의 크기와, 그 칸에 맞춰 그린 사진의 처음 크기(배율 1)
export type PhotoFitInSlot = { slot: Size; displaySize: Size };
export type PhotoSlotChange = Pick<UserImage, "id" | "slotId" | "x" | "y">;

const COVER_TOLERANCE_PX = 0.5; // 이만큼의 빈틈은 눈에 보이지 않아 칸을 채운 것으로 봅니다

// 사진이 앞 칸을 빈틈없이 채우고 있었으면, 모양이 다른 새 칸에서도 가장자리가 비지 않을 만큼만 밀어 줍니다.
const closeEdgeGap = (offset: number, before: { offset: number; slot: number; display: number }, after: { slot: number; display: number }, scale: number): number => {
  const startBefore = before.offset - before.display / 2; // 칸 가운데에서 본 사진의 시작 가장자리
  const wasCovered = startBefore <= -before.slot / 2 + COVER_TOLERANCE_PX
    && startBefore + before.display * scale >= before.slot / 2 - COVER_TOLERANCE_PX;
  if (!wasCovered || after.display * scale < after.slot) return offset;
  const largestOffset = (after.display - after.slot) / 2;
  const smallestOffset = (after.slot + after.display) / 2 - after.display * scale;
  return Math.min(largestOffset, Math.max(smallestOffset, offset));
};

// 사진을 다른 칸으로 옮긴 뒤의 위치입니다. 배율과 기울기는 그대로 두고, 칸 크기에 맞춰 사진이 커지거나 작아진 만큼
// 위치도 함께 늘리거나 줄여서 칸 한가운데에 보이던 곳이 새 칸에서도 한가운데에 있습니다.
export function getPhotoOffsetInNewSlot(photo: PhotoTransform, from: PhotoFitInSlot, to: PhotoFitInSlot): { x: number; y: number } {
  const ratio = to.displaySize.width / from.displaySize.width;
  const offset = { x: photo.x * ratio, y: photo.y * ratio };
  if (photo.rotation % 360 !== 0) return offset; // 기울인 사진은 손님이 맞춘 모습 그대로 둡니다
  return {
    x: closeEdgeGap(offset.x, { offset: photo.x, slot: from.slot.width, display: from.displaySize.width }, { slot: to.slot.width, display: to.displaySize.width }, photo.scaleX),
    y: closeEdgeGap(offset.y, { offset: photo.y, slot: from.slot.height, display: from.displaySize.height }, { slot: to.slot.height, display: to.displaySize.height }, photo.scaleY),
  };
}

// 고른 사진을 누른 칸으로 옮기고, 그 칸에 사진이 있으면 서로 맞바꿉니다. 바뀌는 사진의 칸과 위치만 돌려줍니다.
export function getPhotoSlotChanges({ images, imageId, targetSlotId, getFitInSlot }: {
  images: UserImage[];
  imageId: string;
  targetSlotId: string;
  getFitInSlot: (image: UserImage, slotId: string) => PhotoFitInSlot | null; // 아직 못 읽은 사진은 null
}): PhotoSlotChange[] {
  const movingImage = images.find((image) => image.id === imageId);
  if (!movingImage || movingImage.slotId === targetSlotId) return [];
  const moveTo = (image: UserImage, slotId: string): PhotoSlotChange => {
    const from = getFitInSlot(image, image.slotId);
    const to = getFitInSlot(image, slotId);
    const offset = from && to ? getPhotoOffsetInNewSlot(image, from, to) : { x: image.x, y: image.y };
    return { id: image.id, slotId, ...offset };
  };
  const otherImage = images.find((image) => image.slotId === targetSlotId);
  return [
    moveTo(movingImage, targetSlotId),
    ...(otherImage ? [moveTo(otherImage, movingImage.slotId)] : []),
  ];
}
