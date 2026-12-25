import type { EditorDocument } from "./editorDocument";
import { isSameEditorDocument } from "./editorDocument.ts";

// 손님이 만든 작업 한 벌: 문서(사진·글씨·스티커·프레임 색)와 그것을 올린 틀
export type EditorWork = { document: EditorDocument; layoutId: string | null };

// 닫거나 새로 고치면 잃는 작업이 있는지. 틀만 고르거나 색만 바꾼 상태는 잃을 것이 없어 묻지 않습니다
// (매장 PC에서 다음 손님이 새로 고칠 때 방해하지 않게).
export const hasUnsavedWork = ({ work, savedWork }: { work: EditorWork; savedWork: EditorWork | null }): boolean => {
  const { userImages, texts, stickers } = work.document;
  if (userImages.length + texts.length + stickers.length === 0) return false;
  if (savedWork === null) return true;
  return work.layoutId !== savedWork.layoutId || !isSameEditorDocument(work.document, savedWork.document);
};
