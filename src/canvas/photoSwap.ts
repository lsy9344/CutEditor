import type { UserImage } from "../types/frame";

type Size = { width: number; height: number };
type PhotoTransform = Pick<UserImage, "x" | "y" | "scaleX" | "scaleY" | "rotation">;
// 한 칸의 크기와, 그 칸에 맞춰 그린 사진의 처음 크기(배율 1)
export type PhotoFitInSlot = { slot: Size; displaySize: Size };
type PhotoPlacement = Pick<UserImage, "x" | "y" | "scaleX" | "scaleY">;
export type PhotoSlotChange = Pick<UserImage, "id" | "slotId"> & PhotoPlacement;

const COVER_TOLERANCE_PX = 0.5; // 이만큼의 빈틈은 눈에 보이지 않아 칸을 채운 것으로 봅니다

// 사진의 가로·세로 축에서 본 칸: 칸 한가운데가 사진의 어디에 놓이는지(center)와, 네 모서리가 뻗는 거리(reach). 모두 화면 px입니다.
// 사진은 왼쪽 위 모서리를 축으로 돌고, x·y는 배율 1일 때의 가운데 자리에서 옮긴 만큼입니다.
const getSlotOnPhoto = (photo: PhotoTransform, { slot, displaySize }: PhotoFitInSlot) => {
  const radians = (photo.rotation * Math.PI) / 180;
  const [cos, sin] = [Math.cos(radians), Math.sin(radians)];
  const [toCenterX, toCenterY] = [displaySize.width / 2 - photo.x, displaySize.height / 2 - photo.y];
  return {
    cos,
    sin,
    center: { x: toCenterX * cos + toCenterY * sin, y: toCenterY * cos - toCenterX * sin },
    reach: {
      x: (slot.width * Math.abs(cos) + slot.height * Math.abs(sin)) / 2,
      y: (slot.width * Math.abs(sin) + slot.height * Math.abs(cos)) / 2,
    },
  };
};

const isWithin = (center: number, reach: number, length: number): boolean => (
  center - reach >= -COVER_TOLERANCE_PX && center + reach <= length + COVER_TOLERANCE_PX
);
const clampCenter = (center: number, reach: number, length: number): number => Math.min(Math.max(center, reach), length - reach);

// 사진을 다른 칸으로 옮긴 뒤의 위치와 배율입니다. 칸 크기에 맞춰 사진이 커지거나 작아진 만큼 위치도 함께 늘리거나 줄여서
// 칸 한가운데에 보이던 곳이 새 칸에서도 한가운데에 있습니다. 앞 칸을 빈틈없이 채우고 있었으면(돌린 사진도) 새 칸에서도
// 가장자리가 비지 않게 꼭 필요한 만큼만 키우고 밀어 줍니다. 앞 칸을 덜 채우던 사진은 확대 정도와
// 칸 대비 위치만 옮기므로, 여백의 크기는 칸 모양에 따라 달라질 수 있습니다.
export function getPhotoPlacementInNewSlot(photo: PhotoTransform, from: PhotoFitInSlot, to: PhotoFitInSlot): PhotoPlacement {
  const ratio = to.displaySize.width / from.displaySize.width;
  const moved = { ...photo, x: photo.x * ratio, y: photo.y * ratio };
  const placement: PhotoPlacement = { x: moved.x, y: moved.y, scaleX: photo.scaleX, scaleY: photo.scaleY };

  const before = getSlotOnPhoto(photo, from);
  const wasCovered = isWithin(before.center.x, before.reach.x, from.displaySize.width * photo.scaleX)
    && isWithin(before.center.y, before.reach.y, from.displaySize.height * photo.scaleY);
  if (!wasCovered) return placement;

  const { center, reach, cos, sin } = getSlotOnPhoto(moved, to);
  const [width, height] = [to.displaySize.width * photo.scaleX, to.displaySize.height * photo.scaleY];
  const enlargement = Math.max(1, (reach.x * 2) / width, (reach.y * 2) / height);
  const nextCenter = {
    x: clampCenter(center.x * enlargement, reach.x, width * enlargement),
    y: clampCenter(center.y * enlargement, reach.y, height * enlargement),
  };
  if (enlargement === 1 && nextCenter.x === center.x && nextCenter.y === center.y) return placement;
  return {
    x: to.displaySize.width / 2 - (nextCenter.x * cos - nextCenter.y * sin),
    y: to.displaySize.height / 2 - (nextCenter.x * sin + nextCenter.y * cos),
    scaleX: photo.scaleX * enlargement,
    scaleY: photo.scaleY * enlargement,
  };
}

// 고른 사진을 누른 칸으로 옮기고, 그 칸에 사진이 있으면 서로 맞바꿉니다. 바뀌는 사진의 칸과 위치·배율만 돌려줍니다.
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
    const { x, y, scaleX, scaleY } = from && to ? getPhotoPlacementInNewSlot(image, from, to) : image;
    return { id: image.id, slotId, x, y, scaleX, scaleY };
  };
  const otherImage = images.find((image) => image.slotId === targetSlotId);
  return [
    moveTo(movingImage, targetSlotId),
    ...(otherImage ? [moveTo(otherImage, movingImage.slotId)] : []),
  ];
}
