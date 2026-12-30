import test from "node:test";
import assert from "node:assert/strict";

import {
  SAVE_DONE_NEXT_STEP,
  getInlineStatusView,
  getNoticeView,
  isUnsupportedRawImageFile,
  splitPhotosByLayout,
} from "../../src/state/appNotice.ts";
import type { AppNotice, InlineStatus, SaveLocation } from "../../src/state/appNotice.ts";
import { PHOTO_FAILED_SAVE_MESSAGE, PHOTO_LOADING_SAVE_MESSAGE } from "../../src/state/photoLoadState.ts";
import { CUTOUT_COPY } from "../../src/photo/cutoutCopy.ts";
import type { CalendarPageChoice, LayoutTarget } from "../../src/types/editorLayout.ts";
import type { LayoutKind } from "../../src/utils/frameChangeFlow.ts";
import { getPhotoHandling } from "../../src/utils/frameChangeFlow.ts";

// 확인창 문구는 대상이 달력 장인지만 봅니다. 장과 틀의 내용은 쓰지 않습니다.
const CALENDAR_TARGET = { kind: "calendar", page: { id: "calendar-2027-4x6-3m-01-Crayon-04" }, layout: { id: "calendar-2027-4x6-3m-01-Crayon-04" } } as unknown as CalendarPageChoice;
const FRAME_TARGET: LayoutTarget = { kind: "frame", frameType: "6v_1" };
// 판단 함수와 같은 규칙으로 사진 처리 방식을 채웁니다(규칙 자체는 layout-change-flow 시험).
const frameChange = (fromKind: LayoutKind, target: LayoutTarget): AppNotice => ({
  kind: "layout-change",
  target,
  fromKind,
  photoHandling: getPhotoHandling({ fromKind, toKind: target.kind }),
});

const SAVE_LOCATIONS: SaveLocation[] = ["picked", "downloads", "downloads-after-picker-error", "downloads-after-write-error", "boothy"];

const RULE_NOTICES: AppNotice[] = [
  frameChange("frame", { kind: "frame", frameType: "4v_1" }),
  frameChange("frame", { kind: "frame", frameType: "2h" }),
  frameChange("frame", CALENDAR_TARGET),
  frameChange("calendar", FRAME_TARGET),
  frameChange("calendar", CALENDAR_TARGET),
  { kind: "empty-slots", emptySlotCount: 3 },
  { kind: "save-progress" },
  ...SAVE_LOCATIONS.map((location): AppNotice => ({ kind: "save-done", location, missingStickerCount: 1 })),
  { kind: "save-done", location: "downloads", missingStickerCount: 0, isStoreSaveMissed: true },
  { kind: "save-failed", hasPickedFile: false, isWaitingForPhotos: false },
  { kind: "save-failed", hasPickedFile: true, isWaitingForPhotos: false },
  { kind: "save-failed", hasPickedFile: false, isWaitingForPhotos: true },
  { kind: "sticker-needs-layout" },
];

const RULE_STATUSES: InlineStatus[] = [
  { kind: "save-cancelled" },
  { kind: "save-blocked", message: PHOTO_LOADING_SAVE_MESSAGE },
  { kind: "save-blocked", message: PHOTO_FAILED_SAVE_MESSAGE },
  { kind: "save-blocked", message: CUTOUT_COPY.exportBlocked },
  { kind: "import-failed", requestedFrom: "slot" },
  { kind: "import-failed", requestedFrom: "photo-add" },
  { kind: "calendar-load-failed" },
  { kind: "batch-upload-info", filledCount: 4 },
  { kind: "batch-upload-info", filledCount: 4, skippedCount: 2 },
  { kind: "batch-upload-partial-invalid", filledCount: 2, skippedCount: 1 },
  { kind: "batch-upload-partial-raw", filledCount: 2, rawSkippedCount: 1 },
  { kind: "batch-upload-partial-raw", filledCount: 2, rawSkippedCount: 1, otherSkippedCount: 1 },
  { kind: "batch-upload-invalid" },
  { kind: "unsupported-raw-photo" },
  { kind: "layout-switched", layoutKind: "frame" },
  { kind: "layout-switched", layoutKind: "calendar" },
];

const FORBIDDEN_WORDS = ["실패", "오류", "세션", "내보내기"];

test("프레임 바꾸기 확인은 빠지는 사진이 없으면 그대로 있다는 문장을 보인다", () => {
  const view = getNoticeView(frameChange("frame", { kind: "frame", frameType: "4v_1" }), 0);

  assert.equal(view.title, "프레임을 바꿀까요?");
  assert.deepEqual(view.lines, [
    "사진과 글씨, 스티커는 그대로 있어요.",
    "바꾸고 나면 되돌리기로 지금 프레임에 돌아올 수 없어요.",
  ]);
  assert.equal(view.tone, "warning");
});

test("프레임 바꾸기 확인은 빠지는 사진 수를 문장에 넣는다", () => {
  const view = getNoticeView(frameChange("frame", { kind: "frame", frameType: "2h" }), 2);

  assert.deepEqual(view.lines, [
    "새 프레임에 없는 칸의 사진 2장은 빠져요.",
    "나머지 사진과 글씨, 스티커는 그대로 있어요.",
    "바꾸고 나면 되돌리기로 지금 프레임에 돌아올 수 없어요.",
  ]);
});

test("프레임 바꾸기 확인은 버튼 둘이고 그대로 두기가 주 버튼이며 그대로 두기로 닫힌다", () => {
  const view = getNoticeView(frameChange("frame", { kind: "frame", frameType: "4v_1" }), 0);

  assert.deepEqual(view.actions, [
    { id: "change-frame", label: "프레임 바꾸기", isPrimary: false, isDanger: true },
    { id: "keep-frame", label: "그대로 두기", isPrimary: true },
  ]);
  assert.equal(view.closeActionId, "keep-frame");
  assert.equal(view.isBusy, false);
});

test("확인창 제목은 바뀌는 방향을 따른다", () => {
  assert.equal(getNoticeView(frameChange("frame", FRAME_TARGET), 0).title, "프레임을 바꿀까요?");
  assert.equal(getNoticeView(frameChange("frame", CALENDAR_TARGET), 0).title, "달력으로 바꿀까요?");
  assert.equal(getNoticeView(frameChange("calendar", FRAME_TARGET), 0).title, "프레임으로 바꿀까요?");
  assert.equal(getNoticeView(frameChange("calendar", CALENDAR_TARGET), 0).title, "달력을 바꿀까요?");
});

test("달력끼리 바꾸면 넣은 사진 수가 빠진다고 알리고 글씨와 스티커는 남는다고 한다", () => {
  const view = getNoticeView(frameChange("calendar", CALENDAR_TARGET), 3);

  assert.deepEqual(view.lines, [
    "넣은 사진 3장은 빠져요.",
    "글씨와 스티커는 그대로 있어요.",
    "바꾸고 나면 되돌리기로 지금 달력에 돌아올 수 없어요.",
  ]);
});

test("달력끼리 바꿀 때 사진이 없으면 빠지는 사진 줄 없이 글씨와 스티커가 남는다고만 한다", () => {
  const view = getNoticeView(frameChange("calendar", CALENDAR_TARGET), 0);

  assert.deepEqual(view.lines, ["글씨와 스티커는 그대로 있어요.", "바꾸고 나면 되돌리기로 지금 달력에 돌아올 수 없어요."]);
});

test("달력에서 프레임으로 바꾸면 지금 프레임 문구로 빠지는 사진을 알리고 마지막 줄은 달력이다", () => {
  const view = getNoticeView(frameChange("calendar", FRAME_TARGET), 1);

  assert.deepEqual(view.lines, [
    "새 프레임에 없는 칸의 사진 1장은 빠져요.",
    "나머지 사진과 글씨, 스티커는 그대로 있어요.",
    "바꾸고 나면 되돌리기로 지금 달력에 돌아올 수 없어요.",
  ]);
});

test("프레임에서 달력으로 바꾸면 마지막 줄은 지금 프레임이다", () => {
  const view = getNoticeView(frameChange("frame", CALENDAR_TARGET), 0);

  assert.deepEqual(view.lines, ["사진과 글씨, 스티커는 그대로 있어요.", "바꾸고 나면 되돌리기로 지금 프레임에 돌아올 수 없어요."]);
});

test("빠지는 사진 문구는 네 방향 모두 새 틀의 종류를 따른다", () => {
  const expectedLines: [LayoutKind, LayoutTarget, number, string[]][] = [
    ["frame", FRAME_TARGET, 0, ["사진과 글씨, 스티커는 그대로 있어요.", "바꾸고 나면 되돌리기로 지금 프레임에 돌아올 수 없어요."]],
    ["frame", FRAME_TARGET, 2, ["새 프레임에 없는 칸의 사진 2장은 빠져요.", "나머지 사진과 글씨, 스티커는 그대로 있어요.", "바꾸고 나면 되돌리기로 지금 프레임에 돌아올 수 없어요."]],
    ["frame", CALENDAR_TARGET, 0, ["사진과 글씨, 스티커는 그대로 있어요.", "바꾸고 나면 되돌리기로 지금 프레임에 돌아올 수 없어요."]],
    ["frame", CALENDAR_TARGET, 3, ["새 달력에 없는 칸의 사진 3장은 빠져요.", "나머지 사진과 글씨, 스티커는 그대로 있어요.", "바꾸고 나면 되돌리기로 지금 프레임에 돌아올 수 없어요."]],
    ["calendar", FRAME_TARGET, 0, ["사진과 글씨, 스티커는 그대로 있어요.", "바꾸고 나면 되돌리기로 지금 달력에 돌아올 수 없어요."]],
    ["calendar", FRAME_TARGET, 1, ["새 프레임에 없는 칸의 사진 1장은 빠져요.", "나머지 사진과 글씨, 스티커는 그대로 있어요.", "바꾸고 나면 되돌리기로 지금 달력에 돌아올 수 없어요."]],
    ["calendar", CALENDAR_TARGET, 0, ["글씨와 스티커는 그대로 있어요.", "바꾸고 나면 되돌리기로 지금 달력에 돌아올 수 없어요."]],
    ["calendar", CALENDAR_TARGET, 3, ["넣은 사진 3장은 빠져요.", "글씨와 스티커는 그대로 있어요.", "바꾸고 나면 되돌리기로 지금 달력에 돌아올 수 없어요."]],
  ];
  for (const [fromKind, target, droppedPhotoCount, lines] of expectedLines) {
    assert.deepEqual(getNoticeView(frameChange(fromKind, target), droppedPhotoCount).lines, lines, `${fromKind}→${target.kind} ${droppedPhotoCount}장`);
  }
});

test("틀 바꾸기 확인은 방향과 관계없이 위험 바꾸기(danger)와 안전한 그대로 두기(primary) 두 버튼이고 그대로 두기로 닫힌다", () => {
  const expectedLabels: [LayoutKind, LayoutTarget, string][] = [
    ["frame", FRAME_TARGET, "프레임 바꾸기"],
    ["frame", CALENDAR_TARGET, "달력으로 바꾸기"],
    ["calendar", FRAME_TARGET, "프레임으로 바꾸기"],
    ["calendar", CALENDAR_TARGET, "달력 바꾸기"],
  ];
  for (const [fromKind, target, label] of expectedLabels) {
    const view = getNoticeView(frameChange(fromKind, target), 0);
    assert.deepEqual(view.actions, [
      { id: "change-frame", label, isPrimary: false, isDanger: true },
      { id: "keep-frame", label: "그대로 두기", isPrimary: true },
    ]);
    assert.equal(view.closeActionId, "keep-frame");
  }
});

test("빈 칸 확인은 칸 수를 제목에 넣고 안전한 사진 더 넣기가 주 버튼이며 사진 더 넣기로 닫힌다", () => {
  const view = getNoticeView({ kind: "empty-slots", emptySlotCount: 3 });

  assert.equal(view.title, "빈 칸이 3개 있어요");
  assert.deepEqual(view.lines, ["빈 칸은 사진 없이 저장돼요."]);
  assert.deepEqual(view.actions, [
    { id: "save-anyway", label: "빈 칸 그대로 저장하기", isPrimary: false },
    { id: "add-photos", label: "사진 더 넣기", isPrimary: true },
  ]);
  assert.equal(view.closeActionId, "add-photos");
  assert.equal(view.tone, "warning");
});

test("저장 준비 중 안내는 버튼 없이 기다리게 하고 닫을 수 없다", () => {
  const view = getNoticeView({ kind: "save-progress" });

  assert.equal(view.title, "저장 준비 중이에요");
  assert.deepEqual(view.lines, ["잠시만 기다려 주세요."]);
  assert.deepEqual(view.actions, []);
  assert.equal(view.isBusy, true);
  assert.equal(view.closeActionId, null);
  assert.equal(view.tone, "info");
});

test("저장했어요 안내는 고른 곳 문장과 닫기 버튼 하나를 보인다", () => {
  const view = getNoticeView({ kind: "save-done", location: "picked", missingStickerCount: 0 });

  assert.equal(view.title, "저장했어요");
  assert.deepEqual(view.lines, ["고른 곳에 저장했어요."]);
  assert.equal(view.tone, "success");
  assert.deepEqual(view.actions, [{ id: "close", label: "닫기", isPrimary: true }]);
  assert.equal(view.closeActionId, "close");
});

test("저장 장소별 문장이 설계와 같고 쓰기 실패 뒤 다운로드만 성공으로 보이지 않는다", () => {
  const expectedFirstLines: Record<SaveLocation, string> = {
    picked: "고른 곳에 저장했어요.",
    downloads: "다운로드 폴더에 저장했어요.",
    "downloads-after-picker-error": "저장할 곳을 고르지 못해서 다운로드 폴더에 저장했어요.",
    "downloads-after-write-error": "대신 다운로드 폴더에 저장했어요.",
    boothy: "오늘 찍은 사진과 같은 곳에 저장했어요.",
  };

  for (const location of SAVE_LOCATIONS) {
    const view = getNoticeView({ kind: "save-done", location, missingStickerCount: 0 });

    assert.equal(view.lines[0], expectedFirstLines[location], location);
    if (location === "downloads-after-write-error") {
      assert.equal(view.title, "고른 곳에 저장하지 못했어요", location);
      assert.equal(view.tone, "warning", location);
      assert.equal(view.lines[1], "고른 곳에는 빈 파일이 남았을 수 있어요.", location);
      continue;
    }
    assert.equal(view.title, "저장했어요", location);
    assert.equal(view.tone, "success", location);
  }
});

test("매장 실행인데 매장 창과 이어지지 않았으면 이 기기에만 저장했다고 알린다", () => {
  const view = getNoticeView({ kind: "save-done", location: "downloads", missingStickerCount: 0, isStoreSaveMissed: true });

  assert.equal(view.title, "이 기기에만 저장했어요");
  assert.deepEqual(view.lines, ["다운로드 폴더에 저장했어요.", "매장 사진 목록에는 들어가지 않았어요.", "직원에게 알려 주세요."]);
  assert.equal(view.tone, "warning");
  // 고른 곳에 쓰지 못한 사실은 그대로 앞에 남긴다
  assert.equal(getNoticeView({ kind: "save-done", location: "downloads-after-write-error", missingStickerCount: 0, isStoreSaveMissed: true }).title, "고른 곳에 저장하지 못했어요");
});

test("저장했어요 안내는 빠진 스티커가 있으면 기존 스티커 문장을 더한다", () => {
  const view = getNoticeView({ kind: "save-done", location: "picked", missingStickerCount: 2 });

  assert.equal(view.lines[1], CUTOUT_COPY.missingStickers(2));
});

test("다음에 할 일 문장은 아직 없고 저장했어요 문장은 장소 문장만 보인다", () => {
  assert.equal(SAVE_DONE_NEXT_STEP, null);

  for (const location of SAVE_LOCATIONS) {
    const view = getNoticeView({ kind: "save-done", location, missingStickerCount: 0 });
    const expectedLineCount = location === "downloads-after-write-error" ? 2 : 1;

    assert.equal(view.lines.length, expectedLineCount, location);
  }
});

test("저장하지 못했어요 안내는 고른 파일이 없으면 다시 저장하기와 직원 호출을 알린다", () => {
  const view = getNoticeView({ kind: "save-failed", hasPickedFile: false, isWaitingForPhotos: false });

  assert.equal(view.title, "사진을 저장하지 못했어요");
  assert.deepEqual(view.lines, ["[다시 저장하기]를 눌러 주세요.", "계속 안 되면 직원을 불러 주세요."]);
  assert.equal(view.tone, "error");
  assert.deepEqual(view.actions, [
    { id: "close", label: "닫기", isPrimary: false },
    { id: "retry-save", label: "다시 저장하기", isPrimary: true },
  ]);
  assert.equal(view.closeActionId, "close");
});

test("저장하지 못했어요 안내는 고른 파일이 있으면 같은 파일에 다시 저장한다고 알린다", () => {
  const view = getNoticeView({ kind: "save-failed", hasPickedFile: true, isWaitingForPhotos: false });

  assert.deepEqual(view.lines, [
    "고른 파일은 아직 비어 있어요.",
    "[다시 저장하기]를 누르면 같은 파일에 다시 저장해요.",
    "계속 안 되면 직원을 불러 주세요.",
  ]);
  assert.deepEqual(view.actions, [
    { id: "close", label: "닫기", isPrimary: false },
    { id: "retry-save", label: "다시 저장하기", isPrimary: true },
  ]);
});

test("저장 취소는 상태 줄에 정보 문장 하나로 보인다", () => {
  assert.deepEqual(getInlineStatusView({ kind: "save-cancelled" }), { tone: "info", lines: ["저장을 취소했어요."] });
});

test("저장 막힘은 받은 문구를 그대로 경고 문장으로 보인다", () => {
  assert.deepEqual(getInlineStatusView({ kind: "save-blocked", message: PHOTO_LOADING_SAVE_MESSAGE }), {
    tone: "warning",
    lines: [PHOTO_LOADING_SAVE_MESSAGE],
  });
});

const IMPORT_FAILED_LINE = "오늘 찍은 사진을 불러오지 못했어요.";
const CALL_STAFF_LINE = "계속 안 되면 직원을 불러 주세요.";

test("칸을 눌러 시작한 가져오기 실패는 호스트 문구 없이 눌렀던 칸을 다시 누르라고 한다", () => {
  assert.deepEqual(getInlineStatusView({ kind: "import-failed", requestedFrom: "slot" }), {
    tone: "error",
    lines: [IMPORT_FAILED_LINE, "눌렀던 칸을 다시 눌러 주세요.", CALL_STAFF_LINE],
  });
});

test("칸을 눌러 시작했으면 [사진 넣기]가 보이는 패널에서도 다른 칸에 넣는 그 버튼을 누르라고 하지 않는다", () => {
  assert.deepEqual(getInlineStatusView({ kind: "import-failed", requestedFrom: "slot" }, true).lines, [
    IMPORT_FAILED_LINE,
    "눌렀던 칸을 다시 눌러 주세요.",
    CALL_STAFF_LINE,
  ]);
});

test("[사진 넣기]로 시작한 가져오기 실패는 그 버튼이 보이면 버튼을, 안 보이면 사진을 넣을 칸을 누르라고 한다", () => {
  const status: InlineStatus = { kind: "import-failed", requestedFrom: "photo-add" };

  assert.deepEqual(getInlineStatusView(status, true).lines, [IMPORT_FAILED_LINE, "[사진 넣기]를 다시 눌러 주세요.", CALL_STAFF_LINE]);
  assert.deepEqual(getInlineStatusView(status).lines, [IMPORT_FAILED_LINE, "사진을 넣을 칸을 눌러 주세요.", CALL_STAFF_LINE]);
});

test("달력을 불러오지 못하면 지금 틀을 두고 다시 누르라는 부드러운 문장을 보인다", () => {
  assert.deepEqual(getInlineStatusView({ kind: "calendar-load-failed" }), {
    tone: "warning",
    lines: ["달력을 불러오지 못했어요.", "다시 눌러 주세요.", "계속 안 되면 직원을 불러 주세요."],
  });
});

test("틀이 없을 때 스티커를 누르면 프레임과 달력을 고르는 버튼을 보이고, 닫으면 뒤의 프레임 고르기가 남는다", () => {
  const view = getNoticeView({ kind: "sticker-needs-layout" });

  assert.equal(view.title, "먼저 프레임이나 달력을 골라 주세요");
  assert.deepEqual(view.lines, ["고른 다음 스티커를 누르면 바로 붙어요."]);
  assert.deepEqual(view.actions, [
    { id: "pick-calendar", label: "달력 고르기", isPrimary: false },
    { id: "pick-frame", label: "프레임 고르기", isPrimary: true },
  ]);
  assert.equal(view.closeActionId, "pick-frame");
  assert.equal(view.tone, "info");
});

test("모든 안내는 주 버튼 0~1개, 닫기 규칙, 금지 낱말 없음을 지킨다", () => {
  for (const notice of RULE_NOTICES) {
    for (const droppedPhotoCount of [0, 2]) {
      const view = getNoticeView(notice, droppedPhotoCount);
      const label = JSON.stringify({ notice, droppedPhotoCount });

      assert.ok(view.actions.filter((action) => action.isPrimary).length <= 1, `${label}: 주 버튼`);
      if (view.closeActionId !== null) {
        assert.ok(view.actions.some((action) => action.id === view.closeActionId), `${label}: closeActionId`);
      }
      assert.equal(view.isBusy, notice.kind === "save-progress", `${label}: isBusy`);
      for (const action of view.actions) {
        assert.ok(!action.label.includes("확인") && !action.label.includes("취소"), `${label}: 버튼 이름 ${action.label}`);
      }
      for (const text of [view.title, ...view.lines, ...view.actions.map((action) => action.label)]) {
        for (const word of FORBIDDEN_WORDS) {
          assert.ok(!text.includes(word), `${label}: '${text}'에 '${word}'`);
        }
      }
    }
  }

  for (const status of RULE_STATUSES) {
    const lines = [...getInlineStatusView(status).lines, ...getInlineStatusView(status, true).lines];

    for (const line of lines) {
      for (const word of FORBIDDEN_WORDS) {
        assert.ok(!line.includes(word), `${JSON.stringify(status)}: '${line}'에 '${word}'`);
      }
    }
  }
});

const photoAt = (slotId: string) => ({ slotId });

test("빠지는 사진은 새 프레임에 없는 칸의 사진만 센다", () => {
  const fourSlotPhotos = ["slot-1", "slot-2", "slot-3", "slot-4"].map(photoAt);

  assert.equal(splitPhotosByLayout({ photos: fourSlotPhotos, nextSlotIds: ["slot-1", "slot-2"] }).dropped.length, 2);
  assert.equal(
    splitPhotosByLayout({ photos: ["slot-1", "slot-2"].map(photoAt), nextSlotIds: ["slot-1", "slot-2", "slot-3"] }).dropped.length,
    0,
  );
  assert.equal(splitPhotosByLayout({ photos: [], nextSlotIds: ["slot-1", "slot-2"] }).dropped.length, 0);
});

test("사진을 모두 비우는 방식이면 같은 번호 칸이 있어도 모든 사진이 빠진다", () => {
  const photos = ["slot-1", "slot-2", "slot-3"].map(photoAt);
  const { kept, dropped } = splitPhotosByLayout({ photos, nextSlotIds: ["slot-1", "slot-2", "slot-3"], photoHandling: "clear-all" });

  assert.deepEqual(kept, []);
  assert.deepEqual(dropped, photos);
});

test("남는 사진은 새 프레임의 칸에 있는 사진이고 빠지는 사진과 겹치지 않는다", () => {
  const photos = ["slot-1", "slot-2", "slot-3"].map(photoAt);
  const { kept, dropped } = splitPhotosByLayout({ photos, nextSlotIds: ["slot-1", "slot-3"] });

  assert.deepEqual(kept, [photos[0], photos[2]]);
  assert.deepEqual(dropped, [photos[1]]);
});

// 확인창에는 대상 프레임만 저장하고, 안내 문구는 그릴 때마다 지금 사진 목록으로 다시 셉니다(UX1-2).
test("확인창을 연 뒤 사진이 늘어나면 같은 계산이 늘어난 장수를 돌려준다", () => {
  const twoSlotFrame = ["slot-1", "slot-2"];
  const photosWhenOpened = ["slot-1"].map(photoAt);
  const photosAfterLateImport = ["slot-1", "slot-3"].map(photoAt);

  assert.equal(splitPhotosByLayout({ photos: photosWhenOpened, nextSlotIds: twoSlotFrame }).dropped.length, 0);
  assert.equal(splitPhotosByLayout({ photos: photosAfterLateImport, nextSlotIds: twoSlotFrame }).dropped.length, 1);
});

test("사진을 기다리는 중 저장하지 못했어요 안내는 첫 줄만 더하고 나머지는 같다", () => {
  const waitingView = getNoticeView({ kind: "save-failed", hasPickedFile: true, isWaitingForPhotos: true });
  const baseView = getNoticeView({ kind: "save-failed", hasPickedFile: true, isWaitingForPhotos: false });

  assert.equal(waitingView.lines[0], "사진을 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요.");
  assert.deepEqual(waitingView.lines.slice(1), baseView.lines);
  assert.equal(waitingView.title, baseView.title);
  assert.equal(waitingView.tone, baseView.tone);
  assert.deepEqual(waitingView.actions, baseView.actions);
  assert.equal(waitingView.closeActionId, "close");
  assert.equal(waitingView.isBusy, false);
});

test("스티커 저장 실패 안내는 닫기 하나와 다시 누르기 줄을 보인다", () => {
  const view = getNoticeView({ kind: "save-failed", hasPickedFile: false, isWaitingForPhotos: false, saveTarget: "sticker" });
  assert.equal(view.title, "스티커를 저장하지 못했어요");
  assert.deepEqual(view.lines, ["[이 스티커만 저장]을 다시 눌러 주세요.", "계속 안 되면 직원을 불러 주세요."]);
  assert.equal(view.tone, "error");
  assert.deepEqual(view.actions, [{ id: "close", label: "닫기", isPrimary: true }]);
  assert.equal(view.closeActionId, "close");

  const pickedView = getNoticeView({ kind: "save-failed", hasPickedFile: true, isWaitingForPhotos: false, saveTarget: "sticker" });
  assert.deepEqual(pickedView.lines, [
    "고른 파일은 아직 비어 있어요.",
    "[이 스티커만 저장]을 다시 눌러 주세요.",
    "계속 안 되면 직원을 불러 주세요.",
  ]);
  for (const noticeView of [view, pickedView]) {
    for (const word of FORBIDDEN_WORDS) {
      assert.equal([noticeView.title, ...noticeView.lines].some((text) => text.includes(word)), false, word);
    }
  }
});

test("일괄 사진 넣기 안내와 비이미지 경고는 평이한 한국어로 보인다", () => {
  assert.deepEqual(getInlineStatusView({ kind: "batch-upload-info", filledCount: 3 }), {
    tone: "info",
    lines: ["빈 칸 3개에 사진을 먼저 넣었어요."],
  });
  assert.deepEqual(getInlineStatusView({ kind: "batch-upload-info", filledCount: 4, skippedCount: 2 }), {
    tone: "info",
    lines: ["빈 칸 4개에 사진을 먼저 넣었어요.", "사진이 아닌 파일 2개는 건너뛰었어요."],
  });
  assert.deepEqual(getInlineStatusView({ kind: "batch-upload-partial-invalid", filledCount: 2, skippedCount: 1 }), {
    tone: "warning",
    lines: ["사진 2장을 넣었어요. 사진이 아닌 파일 1개는 건너뛰었어요."],
  });
  assert.deepEqual(getInlineStatusView({ kind: "batch-upload-invalid" }), {
    tone: "warning",
    lines: ["JPG나 PNG 사진을 골라 주세요."],
  });
});

test("메인 작품 저장 완료 안내는 [새 작품 만들기]와 [닫기] 두 버튼을 제공하고 닫기가 주 버튼이다", () => {
  const view = getNoticeView({ kind: "save-done", location: "downloads", missingStickerCount: 0, canStartNewWork: true });

  assert.equal(view.title, "저장했어요");
  assert.deepEqual(view.actions, [
    { id: "new-work", label: "새 작품 만들기", isPrimary: false },
    { id: "close", label: "닫기", isPrimary: true },
  ]);
  assert.equal(view.closeActionId, "close");
});

test("카메라 RAW 파일 판별과 안내는 .cr2·.nef·.arw·.dng를 걸러내고 JPG·PNG·WebP는 통과시킨다", () => {
  for (const rawFile of [
    { name: "IMG_0001.CR2", type: "image/cr2" },
    { name: "IMG_0002.cr2", type: "" },
    { name: "DSC_1000.NEF", type: "image/x-nikon-nef" },
    { name: "A7_001.ARW", type: "" },
    { name: "photo.dng", type: "image/x-adobe-dng" },
    { name: "photo.cr3", type: "" },
  ]) {
    assert.equal(isUnsupportedRawImageFile(rawFile), true, JSON.stringify(rawFile));
  }
  for (const normalFile of [
    { name: "photo.jpg", type: "image/jpeg" },
    { name: "photo.png", type: "image/png" },
    { name: "photo.webp", type: "image/webp" },
    { name: "photo.heic", type: "image/heic" },
    { name: "", type: "" },
  ]) {
    assert.equal(isUnsupportedRawImageFile(normalFile), false, JSON.stringify(normalFile));
  }
  assert.deepEqual(getInlineStatusView({ kind: "unsupported-raw-photo" }), {
    tone: "warning",
    lines: ["카메라 원본(RAW) 파일은 바로 열 수 없어요.", "JPG나 PNG로 바꾼 뒤 넣어 주세요."],
  });
  assert.deepEqual(getInlineStatusView({ kind: "layout-switched", layoutKind: "calendar" }), {
    tone: "info",
    lines: ["달력 디자인을 바꿨어요. 넣은 사진은 그대로 있어요."],
  });
  assert.deepEqual(getInlineStatusView({ kind: "batch-upload-partial-raw", filledCount: 2, rawSkippedCount: 1 }), {
    tone: "warning",
    lines: [
      "사진 2장을 넣었어요. 카메라 원본(RAW) 파일 1개는 건너뛰었어요.",
      "RAW 파일은 JPG나 PNG로 바꾼 뒤 넣어 주세요.",
    ],
  });
});
