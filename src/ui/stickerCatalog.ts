import { buildStickerCandidatesForKey } from "../utils/stickerAssetCandidates.ts";

export const STICKER_EXTENSIONS = ["svg", "png", "webp", "jpg", "jpeg"] as const;

const SVG_STICKER_SLOT_KEY_PATTERN = /^(1s|2s|3s)_\d+ss$/;

export type StickerSlot = {
  key: string;
  candidates: string[];
};

export type StickerCategory = {
  id: string;
  label: string;
  tabLabel: string; // 패널 위 탭에 쓰는 짧은 이름
  assetPrefix: string;
  slotCount: number;
  stickers: StickerSlot[]; // 보이는 순서(많이 붙인 것이 앞)
};

function buildStickerPath(key: string, extensions: readonly string[] = STICKER_EXTENSIONS): string[] {
  return extensions.map((extension) => `/stickers/${key}.${extension}`);
}

export function buildStickerCandidates(key: string): string[] {
  if (SVG_STICKER_SLOT_KEY_PATTERN.test(key)) {
    return buildStickerCandidatesForKey(key);
  }

  return buildStickerPath(key);
}

export function buildStickerSlots(prefix: string, slotCount: number): StickerSlot[] {
  return Array.from({ length: slotCount }, (_, index) => {
    const key = `${prefix}_${index + 1}ss`;

    return {
      key,
      candidates: buildStickerCandidates(key),
    };
  });
}

// 손님이 많이 붙인 스티커 번호(2026-12-18~24 사용 기록). 종류마다 맨 앞에 보여 굴리지 않고 고르게 합니다.
const POPULAR_STICKER_NUMBERS: Record<string, number[]> = {
  "1s": [36, 28, 37, 41, 27, 38],
  "2s": [10, 19, 12],
  "3s": [9],
};

// 스티커 이름(예: 1s_36ss)에 든 번호. 보이는 순서가 바뀌어도 스티커를 같은 번호로 부릅니다.
export const getStickerSlotNumber = (key: string): number => Number(key.match(/_(\d+)ss$/)?.[1] ?? 0);

// 많이 붙인 스티커를 적힌 순서대로 앞에 두고, 나머지는 원래 순서를 지킵니다.
export function orderPopularFirst(slots: StickerSlot[], popularNumbers: number[]): StickerSlot[] {
  const popularSlots = popularNumbers.flatMap((popularNumber) => slots.filter((slot) => getStickerSlotNumber(slot.key) === popularNumber));
  return [...popularSlots, ...slots.filter((slot) => !popularSlots.includes(slot))];
}

const buildCategoryStickers = (prefix: string, slotCount: number): StickerSlot[] =>
  orderPopularFirst(buildStickerSlots(prefix, slotCount), POPULAR_STICKER_NUMBERS[prefix] ?? []);

export const STICKER_CATEGORIES: StickerCategory[] = [
  {
    id: "basic",
    label: "기본 스티커",
    tabLabel: "기본",
    assetPrefix: "1s",
    slotCount: 49,
    stickers: buildCategoryStickers("1s", 49),
  },
  {
    id: "deco",
    label: "레터링 스티커",
    tabLabel: "레터링",
    assetPrefix: "2s",
    slotCount: 31,
    stickers: buildCategoryStickers("2s", 31),
  },
  {
    id: "point",
    label: "말풍선/화살표",
    tabLabel: "말풍선",
    assetPrefix: "3s",
    slotCount: 31,
    stickers: buildCategoryStickers("3s", 31),
  }
];

// 목록에 있는 스티커 이름을 붙일 주소로 바꿉니다. 목록에 없으면 null
export const findStickerSrc = (key: string): string | null => STICKER_CATEGORIES
  .flatMap((category) => category.stickers)
  .find((slot) => slot.key === key)?.candidates[0] ?? null;
