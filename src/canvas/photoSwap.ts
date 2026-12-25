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

// 사진의 한 축에서 칸이 사진 밖으로 나가 비어 있는 폭을, 칸이 뻗는 길이에 대한 비율로 봅니다. 0이면 그 면은 차 있습니다.
type EmptyRatios = { low: number; high: number };
const getEmptyRatios = (center: number, reach: number, length: number): EmptyRatios => {
  const toRatio = (gap: number) => (gap > COVER_TOLERANCE_PX ? gap / (reach * 2) : 0);
  return { low: toRatio(reach - center), high: toRatio(center + reach - length) };
};
// 차 있던 면이 새 칸에서 비지 않으려면 사진이 적어도 이만큼 길어야 합니다. 양쪽이 다 비어 있었으면 상관없습니다.
const getMinLength = ({ low, high }: EmptyRatios, reach: number): number => (low > 0 && high > 0 ? 0 : reach * 2 * (1 - low - high));
// 비어 있던 면은 같은 비율로 비우고 차 있던 면은 채우는, 칸 한가운데의 자리입니다.
const getCenterKeepingEmptySides = ({ low, high }: EmptyRatios, center: number, reach: number, length: number): number => {
  if (low === 0 && high === 0) return Math.min(Math.max(center, reach), length - reach);
  if (high === 0) return reach - low * reach * 2;
  if (low === 0) return length - reach + high * reach * 2;
  const emptyLength = reach * 2 - length;
  if (emptyLength > 0) return reach - (emptyLength * low) / (low + high);
  return length / 2 - (low - high) * reach; // 사진이 새 칸보다 길어 양쪽을 다 비울 수 없으면 치우친 정도만 지킵니다
};

const UNCHANGED_TOLERANCE = 1e-6; // 계산 끝자리 차이

// 사진을 다른 칸으로 옮긴 뒤의 위치와 배율입니다. 칸 크기에 맞춰 사진이 커지거나 작아진 만큼 위치도 함께 늘리거나 줄여서
// 칸 한가운데에 보이던 곳이 새 칸에서도 한가운데에 있습니다. 앞 칸에서 차 있던 면은(돌린 사진도) 새 칸에서도 비지 않게
// 꼭 필요한 만큼만 키우고 밀어 주고, 손님이 비워 둔 면은 새 칸에서도 칸 크기에 대해 같은 비율로 비웁니다.
export function getPhotoPlacementInNewSlot(photo: PhotoTransform, from: PhotoFitInSlot, to: PhotoFitInSlot): PhotoPlacement {
  const ratio = to.displaySize.width / from.displaySize.width;
  const moved = { ...photo, x: photo.x * ratio, y: photo.y * ratio };

  const before = getSlotOnPhoto(photo, from);
  const emptyX = getEmptyRatios(before.center.x, before.reach.x, from.displaySize.width * photo.scaleX);
  const emptyY = getEmptyRatios(before.center.y, before.reach.y, from.displaySize.height * photo.scaleY);

  const { center, reach, cos, sin } = getSlotOnPhoto(moved, to);
  const [width, height] = [to.displaySize.width * photo.scaleX, to.displaySize.height * photo.scaleY];
  const enlargement = Math.max(1, getMinLength(emptyX, reach.x) / width, getMinLength(emptyY, reach.y) / height);
  const nextCenter = {
    x: getCenterKeepingEmptySides(emptyX, center.x * enlargement, reach.x, width * enlargement),
    y: getCenterKeepingEmptySides(emptyY, center.y * enlargement, reach.y, height * enlargement),
  };
  const isUnchanged = [enlargement - 1, nextCenter.x - center.x, nextCenter.y - center.y].every((change) => Math.abs(change) < UNCHANGED_TOLERANCE);
  if (isUnchanged) return { x: moved.x, y: moved.y, scaleX: photo.scaleX, scaleY: photo.scaleY };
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
