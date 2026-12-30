import type { LayoutTarget } from "../types/editorLayout.ts";
import type { LayoutKind, PhotoHandling } from "../utils/frameChangeFlow.ts";
import { CUTOUT_COPY } from "../photo/cutoutCopy.ts";

export type NoticeTone = "info" | "success" | "warning" | "error";
export type NoticeActionId = "close" | "new-work" | "keep-frame" | "change-frame" | "add-photos" | "save-anyway" | "retry-save" | "pick-frame" | "pick-calendar";
export type NoticeAction = { id: NoticeActionId; label: string; isPrimary: boolean; isDanger?: boolean };
// 취소는 저장이 아니므로 장소에 없습니다(설계 D9).
export type SaveLocation =
  | "picked"
  | "downloads"
  | "downloads-after-picker-error"
  | "downloads-after-write-error"
  | "boothy";
export type AppNotice =
  // 빠질 사진 장수는 상태에 두지 않고 그릴 때마다 지금 사진 목록으로 셉니다(UX1-2).
  // target: 바꿀 틀(프레임 또는 불러온 달력 장), fromKind: 지금 틀의 종류. 제목·문구는 바뀌는 방향을 따릅니다.
  | { kind: "layout-change"; target: LayoutTarget; fromKind: LayoutKind; photoHandling: PhotoHandling }
  | { kind: "empty-slots"; emptySlotCount: number }
  | { kind: "save-progress" }
  // isStoreSaveMissed: 매장 실행인데 매장 창과 이어지지 않아 이 기기에만 저장함(boothyLaunch.ts)
  // canStartNewWork: 메인 작품 저장 완료 시 [새 작품 만들기] 바로가기 버튼을 함께 제공합니다.
  | { kind: "save-done"; location: SaveLocation; missingStickerCount: number; isStoreSaveMissed?: boolean; canStartNewWork?: boolean }
  // isWaitingForPhotos: [다시 저장하기]를 눌렀을 때 사진이 아직 준비 중이었음(결정 F, 설계 4.5).
  // saveTarget: '이 스티커만 저장'의 실패(설계 7.5). 없으면 메인 저장입니다.
  | { kind: "save-failed"; hasPickedFile: boolean; isWaitingForPhotos: boolean; saveTarget?: "sticker" }
  // 틀을 고르기 전에 스티커를 눌렀을 때. 보이지 않는 곳에 붙이지 않고 먼저 할 일을 알립니다.
  | { kind: "sticker-needs-layout" };
// 사진 가져오기를 시작한 곳: 캔버스의 칸 또는 내 사진 스티커 패널의 [사진 넣기](늘 첫 빈 칸에 넣음)
export type ImportRequestSource = "slot" | "photo-add";
export type InlineStatus =
  | { kind: "save-cancelled" }
  | { kind: "save-blocked"; message: string }
  | { kind: "import-failed"; requestedFrom: ImportRequestSource }
  | { kind: "calendar-load-failed" }
  | { kind: "batch-upload-info"; filledCount: number; skippedCount?: number }
  | { kind: "batch-upload-partial-invalid"; filledCount: number; skippedCount: number }
  | { kind: "batch-upload-partial-raw"; filledCount: number; rawSkippedCount: number; otherSkippedCount?: number }
  | { kind: "batch-upload-invalid" }
  | { kind: "unsupported-raw-photo" }
  | { kind: "layout-switched"; layoutKind: LayoutKind };
export type NoticeView = {
  title: string;
  lines: string[];
  tone: NoticeTone;
  actions: NoticeAction[];
  isBusy: boolean;
  closeActionId: NoticeActionId | null;
};
export type InlineStatusView = { tone: NoticeTone; lines: string[] };

// 완료 뒤 '다음에 할 일'은 매장 흐름을 사람이 확인한 뒤 채웁니다(설계 17.1 결정 4).
export const SAVE_DONE_NEXT_STEP: string | null = null;

const SAVE_LOCATION_LINES: Record<SaveLocation, string> = {
  picked: "고른 곳에 저장했어요.",
  downloads: "다운로드 폴더에 저장했어요.",
  "downloads-after-picker-error": "저장할 곳을 고르지 못해서 다운로드 폴더에 저장했어요.",
  "downloads-after-write-error": "대신 다운로드 폴더에 저장했어요.",
  boothy: "오늘 찍은 사진과 같은 곳에 저장했어요.",
};
// 매장 저장이 된 것처럼 보이지 않게 합니다. 저장 완료 안내와 휴대폰 저장 화면이 함께 씁니다.
export const STORE_SAVE_MISSED_LINES = ["매장 사진 목록에는 들어가지 않았어요.", "직원에게 알려 주세요."];
// 고른 파일 열기·쓰기·닫기가 실패하면 창이 이미 비운 파일이 남을 수 있습니다. 지우지 않고 알리기만 합니다(설계 5.1, 확정 결정 N2).
const WRITE_ERROR_EMPTY_FILE_LINE = "고른 곳에는 빈 파일이 남았을 수 있어요.";

const LAYOUT_KIND_NAMES: Record<LayoutKind, string> = { frame: "프레임", calendar: "달력" };
// 바뀌는 방향(지금 틀 → 새 틀)별 제목과 바꾸기 버튼 이름(스펙 '틀 바꾸기 규칙')
const LAYOUT_CHANGE_COPY: Record<LayoutKind, Record<LayoutKind, { title: string; actionLabel: string }>> = {
  frame: {
    frame: { title: "프레임을 바꿀까요?", actionLabel: "프레임 바꾸기" },
    calendar: { title: "달력으로 바꿀까요?", actionLabel: "달력으로 바꾸기" },
  },
  calendar: {
    frame: { title: "프레임으로 바꿀까요?", actionLabel: "프레임으로 바꾸기" },
    calendar: { title: "달력을 바꿀까요?", actionLabel: "달력 바꾸기" },
  },
};

// 사진을 모두 비우면(달력끼리) 넣은 사진 수를, 같은 번호 칸을 남기면 새 틀(프레임 또는 달력)에 없는 칸의 사진 수를 씁니다.
const getLayoutChangePhotoLines = (photoHandling: PhotoHandling, toKind: LayoutKind, droppedPhotoCount: number): string[] => {
  if (photoHandling === "clear-all") {
    return [...(droppedPhotoCount > 0 ? [`넣은 사진 ${droppedPhotoCount}장은 빠져요.`] : []), "글씨와 스티커는 그대로 있어요."];
  }
  return droppedPhotoCount > 0
    ? [`새 ${LAYOUT_KIND_NAMES[toKind]}에 없는 칸의 사진 ${droppedPhotoCount}장은 빠져요.`, "나머지 사진과 글씨, 스티커는 그대로 있어요."]
    : ["사진과 글씨, 스티커는 그대로 있어요."];
};
const CALL_STAFF_LINE = "계속 안 되면 직원을 불러 주세요.";
const PHOTO_WAITING_RETRY_LINE = "사진을 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요.";

export const getNoticeView = (notice: AppNotice, droppedPhotoCount = 0): NoticeView => {
  switch (notice.kind) {
    case "layout-change": {
      const { title, actionLabel } = LAYOUT_CHANGE_COPY[notice.fromKind][notice.target.kind];
      return {
        title,
        lines: [
          ...getLayoutChangePhotoLines(notice.photoHandling, notice.target.kind, droppedPhotoCount),
          `바꾸고 나면 되돌리기로 지금 ${LAYOUT_KIND_NAMES[notice.fromKind]}에 돌아올 수 없어요.`,
        ],
        tone: "warning",
        actions: [
          { id: "change-frame", label: actionLabel, isPrimary: false, isDanger: true },
          { id: "keep-frame", label: "그대로 두기", isPrimary: true },
        ],
        isBusy: false,
        closeActionId: "keep-frame",
      };
    }
    case "empty-slots":
      return {
        title: `빈 칸이 ${notice.emptySlotCount}개 있어요`,
        lines: ["빈 칸은 사진 없이 저장돼요."],
        tone: "warning",
        actions: [
          { id: "save-anyway", label: "빈 칸 그대로 저장하기", isPrimary: false },
          { id: "add-photos", label: "사진 더 넣기", isPrimary: true },
        ],
        isBusy: false,
        closeActionId: "add-photos",
      };
    case "save-progress":
      return { title: "저장 준비 중이에요", lines: ["잠시만 기다려 주세요."], tone: "info", actions: [], isBusy: true, closeActionId: null };
    case "save-done": {
      const isWriteError = notice.location === "downloads-after-write-error";
      const lines = [SAVE_LOCATION_LINES[notice.location]];
      if (isWriteError) lines.push(WRITE_ERROR_EMPTY_FILE_LINE);
      if (notice.isStoreSaveMissed) lines.push(...STORE_SAVE_MISSED_LINES);
      if (notice.missingStickerCount > 0) lines.push(CUTOUT_COPY.missingStickers(notice.missingStickerCount));
      if (SAVE_DONE_NEXT_STEP !== null) lines.push(SAVE_DONE_NEXT_STEP);
      return {
        title: isWriteError ? "고른 곳에 저장하지 못했어요" : notice.isStoreSaveMissed ? "이 기기에만 저장했어요" : "저장했어요",
        lines,
        tone: isWriteError || notice.isStoreSaveMissed ? "warning" : "success",
        actions: notice.canStartNewWork
          ? [
              { id: "new-work", label: "새 작품 만들기", isPrimary: false },
              { id: "close", label: "닫기", isPrimary: true },
            ]
          : [{ id: "close", label: "닫기", isPrimary: true }],
        isBusy: false,
        closeActionId: "close",
      };
    }
    case "save-failed": {
      // 스티커 저장 실패(설계 7.5). 메인의 [다시 저장하기]는 캔버스 전체를 저장하므로 쓰지 않습니다.
      if (notice.saveTarget === "sticker") {
        return {
          title: "스티커를 저장하지 못했어요",
          lines: [
            ...(notice.hasPickedFile ? ["고른 파일은 아직 비어 있어요."] : []),
            `[${CUTOUT_COPY.saveSticker}]을 다시 눌러 주세요.`,
            CALL_STAFF_LINE,
          ],
          tone: "error",
          actions: [{ id: "close", label: "닫기", isPrimary: true }],
          isBusy: false,
          closeActionId: "close",
        };
      }
      return {
        title: "사진을 저장하지 못했어요",
        lines: [
          ...(notice.isWaitingForPhotos ? [PHOTO_WAITING_RETRY_LINE] : []),
          ...(notice.hasPickedFile
            ? ["고른 파일은 아직 비어 있어요.", "[다시 저장하기]를 누르면 같은 파일에 다시 저장해요.", CALL_STAFF_LINE]
            : ["[다시 저장하기]를 눌러 주세요.", CALL_STAFF_LINE]),
        ],
        tone: "error",
        actions: [
          { id: "close", label: "닫기", isPrimary: false },
          { id: "retry-save", label: "다시 저장하기", isPrimary: true },
        ],
        isBusy: false,
        closeActionId: "close",
      };
    }
    case "sticker-needs-layout":
      return {
        title: "먼저 프레임이나 달력을 골라 주세요",
        lines: ["고른 다음 스티커를 누르면 바로 붙어요."],
        tone: "info",
        actions: [
          { id: "pick-calendar", label: "달력 고르기", isPrimary: false },
          { id: "pick-frame", label: "프레임 고르기", isPrimary: true },
        ],
        isBusy: false,
        closeActionId: "pick-frame", // 닫으면 바로 뒤에 프레임 고르기 화면이 있습니다
      };
  }
};

// 칸에서 시작했으면 [사진 넣기]가 보여도 그 버튼을 누르라고 하지 않습니다. 버튼은 첫 빈 칸에 넣어 누른 칸과 다를 수 있습니다.
const getImportRetryLine = (requestedFrom: ImportRequestSource, hasPhotoAddButton: boolean): string => {
  if (requestedFrom === "slot") return "눌렀던 칸을 다시 눌러 주세요.";
  return hasPhotoAddButton ? `[${CUTOUT_COPY.addPhoto}]를 다시 눌러 주세요.` : "사진을 넣을 칸을 눌러 주세요.";
};

// hasPhotoAddButton: 내 사진 스티커 패널 안 [사진 넣기] 바로 위에 보일 때
export const getInlineStatusView = (status: InlineStatus, hasPhotoAddButton = false): InlineStatusView => {
  switch (status.kind) {
    case "save-cancelled":
      return { tone: "info", lines: ["저장을 취소했어요."] };
    case "save-blocked":
      return { tone: "warning", lines: [status.message] };
    case "import-failed":
      // 호스트가 보낸 상세 문구는 손님에게 보이지 않고 콘솔에만 남깁니다(설계 4.4).
      return {
        tone: "error",
        lines: ["오늘 찍은 사진을 불러오지 못했어요.", getImportRetryLine(status.requestedFrom, hasPhotoAddButton), CALL_STAFF_LINE],
      };
    case "calendar-load-failed":
      // 지금 틀은 그대로 두므로 부드럽게 알립니다(스펙 '편집기의 고른 틀').
      return { tone: "warning", lines: ["달력을 불러오지 못했어요.", "다시 눌러 주세요.", CALL_STAFF_LINE] };
    case "batch-upload-info":
      return {
        tone: "info",
        lines: status.skippedCount && status.skippedCount > 0
          ? [`빈 칸 ${status.filledCount}개에 사진을 먼저 넣었어요.`, `사진이 아닌 파일 ${status.skippedCount}개는 건너뛰었어요.`]
          : [`빈 칸 ${status.filledCount}개에 사진을 먼저 넣었어요.`],
      };
    case "batch-upload-partial-invalid":
      return {
        tone: "warning",
        lines: [`사진 ${status.filledCount}장을 넣었어요. 사진이 아닌 파일 ${status.skippedCount}개는 건너뛰었어요.`],
      };
    case "batch-upload-partial-raw":
      return {
        tone: "warning",
        lines: [
          status.otherSkippedCount && status.otherSkippedCount > 0
            ? `사진 ${status.filledCount}장을 넣었어요. 카메라 원본(RAW) ${status.rawSkippedCount}개와 지원하지 않는 파일 ${status.otherSkippedCount}개는 건너뛰었어요.`
            : `사진 ${status.filledCount}장을 넣었어요. 카메라 원본(RAW) 파일 ${status.rawSkippedCount}개는 건너뛰었어요.`,
          "RAW 파일은 JPG나 PNG로 바꾼 뒤 넣어 주세요.",
        ],
      };
    case "batch-upload-invalid":
      return { tone: "warning", lines: ["JPG나 PNG 사진을 골라 주세요."] };
    case "unsupported-raw-photo":
      return {
        tone: "warning",
        lines: ["카메라 원본(RAW) 파일은 바로 열 수 없어요.", "JPG나 PNG로 바꾼 뒤 넣어 주세요."],
      };
    case "layout-switched":
      return {
        tone: "info",
        lines: [
          status.layoutKind === "calendar"
            ? "달력 디자인을 바꿨어요. 넣은 사진은 그대로 있어요."
            : "프레임을 바꿨어요. 사진과 글씨, 스티커는 그대로 있어요.",
        ],
      };
  }
};

const UNSUPPORTED_RAW_MIME_TYPES = new Set([
  "image/cr2",
  "image/x-canon-cr2",
  "image/x-canon-crw",
  "image/x-nikon-nef",
  "image/x-sony-arw",
  "image/x-adobe-dng",
  "image/dng",
  "image/x-fuji-raf",
  "image/x-olympus-orf",
  "image/x-panasonic-rw2",
  "image/x-pentax-pef",
  "image/x-dcraw",
  "image/x-raw",
]);

const UNSUPPORTED_RAW_EXTENSION_RE = /\.(?:cr2|cr3|crw|nef|arw|dng|raf|orf|rw2|pef|srw|raw)$/i;

// 브라우저 <img>가 디코딩하지 못하는 카메라 RAW 원본 파일(.cr2 등)을 미리 걸러 친절히 안내합니다.
export const isUnsupportedRawImageFile = (file: { name?: string; type?: string }): boolean => {
  const baseType = (file.type ?? "").split(";")[0].trim().toLowerCase();
  if (UNSUPPORTED_RAW_MIME_TYPES.has(baseType)) return true;
  return UNSUPPORTED_RAW_EXTENSION_RE.test((file.name ?? "").trim());
};

// 새 틀의 칸에 남는 사진과 빠지는 사진을 나눕니다. 안내의 장수와 적용 결과가 같은 계산을 씁니다(UX1-2).
// 달력끼리 바꿀 때(clear-all)는 같은 번호 칸이 있어도 모두 뺍니다.
export const splitPhotosByLayout = <Photo extends { slotId: string }>({
  photos,
  nextSlotIds,
  photoHandling = "keep-same-slot",
}: {
  photos: Photo[];
  nextSlotIds: string[];
  photoHandling?: PhotoHandling;
}): { kept: Photo[]; dropped: Photo[] } => {
  if (photoHandling === "clear-all") return { kept: [], dropped: photos };
  const nextSlotIdSet = new Set(nextSlotIds);
  return {
    kept: photos.filter((photo) => nextSlotIdSet.has(photo.slotId)),
    dropped: photos.filter((photo) => !nextSlotIdSet.has(photo.slotId)),
  };
};
