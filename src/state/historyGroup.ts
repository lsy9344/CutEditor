import type { UserImage } from "../types/frame";
import type { CanvasSticker, CanvasText, EditorDocument } from "./editorDocument";
import { isDeepEqual } from "./editorDocument.ts";
import { pushHistory } from "./history.ts";
import type { History } from "./history.ts";

// 되돌리기 한 번에 함께 사라질 만큼 '이어진' 조작으로 보는 가장 긴 멈춤입니다.
// 한 글자에 0.5~1초가 걸리는 손님의 타자는 이어지고, 멈춰 생각한 뒤의 조작은 새 단계가 됩니다.
export const HISTORY_GROUP_PAUSE_MS = 2000;

type EditedObject = CanvasText | CanvasSticker | UserImage;

// 바뀐 항목이 이 목록 안에 모두 들어가면 그 종류의 이어질 수 있는 조작입니다. 앞에 있는 종류부터 봅니다.
// 글꼴·글씨색·분위기처럼 하나씩 골라 보는 조작은 넣지 않습니다. 고를 때마다 한 단계입니다.
// 글씨 상자 폭은 글자와 크기를 따라 저절로 바뀌므로 함께 허용하고, 폭만 바꾸면 이어지지 않습니다.
const TEXT_BOX_FIELDS = ["boxWidth", "boxWidthBeforeFontLoad"];
const CONTINUOUS_EDITS: { kind: string; mainField: string; fields: string[] }[] = [
  { kind: "typing", mainField: "text", fields: ["text", ...TEXT_BOX_FIELDS] },
  { kind: "text-size", mainField: "fontSize", fields: ["fontSize", ...TEXT_BOX_FIELDS] },
  { kind: "scale", mainField: "scaleX", fields: ["scaleX", "scaleY", "x", "y"] },
  { kind: "rotate", mainField: "rotation", fields: ["rotation", "x", "y"] },
  { kind: "move", mainField: "x", fields: ["x", "y"] },
  { kind: "move", mainField: "y", fields: ["x", "y"] },
];

const getChangedFields = (before: object, after: object): string[] => {
  const beforeRecord = before as Record<string, unknown>;
  const afterRecord = after as Record<string, unknown>;
  return Array.from(new Set([...Object.keys(beforeRecord), ...Object.keys(afterRecord)]))
    .filter((field) => !isDeepEqual(beforeRecord[field], afterRecord[field]));
};

// 사진 색의 −/+ 버튼 하나만 바뀌었으면 그 항목 이름을 돌려줍니다. 분위기 고르기·얼룩 획은 null입니다.
const getAdjustedField = (before: UserImage, after: UserImage): string | null => {
  if (!isDeepEqual(before.edits.erase, after.edits.erase)) return null;
  if (after.edits.presetId !== null) return null;
  const adjustedFields = getChangedFields(before.edits.adjust, after.edits.adjust);
  return adjustedFields.length === 1 ? adjustedFields[0] : null;
};

const getObjectEditKind = (before: EditedObject, after: EditedObject): string | null => {
  const changedFields = getChangedFields(before, after);
  if (changedFields.length === 1 && changedFields[0] === "edits") {
    const adjustedField = getAdjustedField(before as UserImage, after as UserImage);
    return adjustedField === null ? null : `adjust-${adjustedField}`;
  }
  const edit = CONTINUOUS_EDITS.find(({ mainField, fields }) => (
    changedFields.includes(mainField) && changedFields.every((field) => fields.includes(field))
  ));
  if (!edit) return null;
  // 줄을 바꾸면 새 단계입니다. 여러 줄을 쉬지 않고 써도 한 번에 모두 사라지지 않습니다.
  return edit.kind === "typing" ? `typing-line-${(after as CanvasText).text.split("\n").length}` : edit.kind;
};

// 두 문서의 차이가 '한 대상의 한 종류 조작'이면 그 이름을, 아니면(넣기·빼기·여러 대상·고르기) null을 돌려줍니다.
export function getContinuousEditKey(before: EditorDocument, after: EditorDocument): string | null {
  if (before.frameColor !== after.frameColor) return null;
  const objectLists: [EditedObject[], EditedObject[]][] = [
    [before.texts, after.texts],
    [before.stickers, after.stickers],
    [before.userImages, after.userImages],
  ];
  const changedPairs: { before: EditedObject; after: EditedObject }[] = [];
  for (const [beforeObjects, afterObjects] of objectLists) {
    if (beforeObjects.length !== afterObjects.length) return null;
    for (let index = 0; index < afterObjects.length; index += 1) {
      const beforeObject = beforeObjects[index];
      const afterObject = afterObjects[index];
      if (beforeObject.id !== afterObject.id) return null;
      if (!isDeepEqual(beforeObject, afterObject)) changedPairs.push({ before: beforeObject, after: afterObject });
    }
  }
  if (changedPairs.length !== 1) return null;
  const [changedPair] = changedPairs;
  const editKind = getObjectEditKind(changedPair.before, changedPair.after);
  return editKind === null ? null : `${changedPair.after.id}:${editKind}`;
}

// 직전 단계와 같은 대상·같은 종류의 조작이 짧은 사이에 이어지면 단계를 늘리지 않고 직전 단계에 합칩니다.
// 묶음이 처음 값으로 돌아오면(글자를 치고 다 지움) 아무 일도 하지 않는 되돌리기가 남지 않게 그 단계를 없앱니다.
export function pushGroupedHistory<T>(
  history: History<T>,
  next: T,
  { isSame, getEditKey, now }: {
    isSame: (a: T, b: T) => boolean;
    getEditKey: (before: T, after: T) => string | null;
    now: number;
  },
): History<T> {
  if (isSame(history.present, next)) return history;

  const editKey = getEditKey(history.present, next);
  if (editKey === null) return pushHistory(history, next, isSame);

  const group = { key: editKey, lastEditAt: now };
  const isContinued = history.group?.key === editKey && now - history.group.lastEditAt <= HISTORY_GROUP_PAUSE_MS;
  if (!isContinued) return { ...pushHistory(history, next, isSame), group };

  const groupStart = history.past[history.past.length - 1];
  if (isSame(groupStart, next)) return { past: history.past.slice(0, -1), present: groupStart, future: [] };
  return { past: history.past, present: next, future: [], group };
}

// 다음 조작이 앞 단계에 합쳐지지 않게 묶음을 닫습니다. 열린 묶음이 없으면 같은 객체를 돌려줍니다.
export function closeHistoryGroup<T>(history: History<T>): History<T> {
  if (!history.group) return history;
  return { past: history.past, present: history.present, future: history.future };
}
