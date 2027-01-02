import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { applyPhotoAdjust } from "../photo/photoAdjust.ts";
import {
  changeFaceSettings, hasFaceEffect, isIdentityAdjust,
  type FaceEdit, type FacePoint, type FaceSettings, type PhotoEdits,
} from "../photo/photoEdits.ts";
import { getWorkingSize, renderPhotoBase } from "../photo/photoRender.ts";
import { applyFaceRetouch, getFaceBox } from "../photo/faceRetouch.ts";
import { getFaceRetouchPresetId, type FacePresetId } from "../utils/usageTracking.ts";
import type { UserImage } from "../types/frame.ts";

export type FaceRetouchFailReason = "no-webgl" | "no-face" | "load-error" | "preview-error";
export type FaceRetouchCancelStage = "detecting" | "ready" | "error";

export type FaceRetouchApplySummary = {
  faceCount: number;
  retouchedFaceCount: number;
  presetId: FacePresetId;
  editedIndividual: boolean;
  usedCompare: boolean;
};

export type FaceRetouchAnalytics = {
  onOpen?: (params: { hasExistingRetouch: boolean }) => void;
  onReady?: (params: { faceCount: number; durationMs: number; fromCache: boolean }) => void;
  onCancel?: (params: { stage: FaceRetouchCancelStage; faceCount?: number }) => void;
  onFailed?: (params: { failReason: FaceRetouchFailReason }) => void;
};

export const FACE_PRESETS = [
  { label: "보정 끄기", settings: { eyes: 0, contour: 0, skin: 0 } },
  { label: "자연스럽게", settings: { eyes: 32, contour: 28, skin: 48 } },
  { label: "화사하게", settings: { eyes: 46, contour: 40, skin: 68 } },
];

export const FACE_FIELDS = [
  { label: "피부톤", key: "skin" },
  { label: "눈 크기", key: "eyes" },
  { label: "얼굴 윤곽", key: "contour" },
] as const;

type Photo = HTMLImageElement | HTMLCanvasElement;
type Draft = { base: Photo; faces: FaceEdit[]; thumbnails: string[] };

function cropArea(source: Photo, points?: FacePoint[]) {
  const width = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const height = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  if (!points) return { x: 0, y: 0, w: width, h: height, width, height };
  const box = getFaceBox(points, width, height);
  const side = Math.min(width, height, Math.max(box.width, box.height) * 1.85);
  const x = Math.max(0, Math.min(width - side, box.x + (box.width - side) / 2));
  const y = Math.max(0, Math.min(height - side, box.y + (box.height - side) / 2));
  return { x, y, w: side, h: side, width, height };
}

function thumbnail(base: Photo, { points }: FaceEdit) {
  const { x, y, w, h } = cropArea(base, points);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  canvas.getContext("2d")?.drawImage(base, x, y, w, h, 0, 0, 96, 96);
  return canvas.toDataURL();
}

// 선택한 사람을 확대할 땐 원본의 해당 부분을 직접 잘라 작은 얼굴의 세부를 유지합니다.
function drawPreview(canvas: HTMLCanvasElement, base: Photo, area: ReturnType<typeof cropArea>, edits: PhotoEdits, faces?: FaceEdit[]) {
  const { x, y, w, h, width, height } = area;
  const size = getWorkingSize(Math.round(w), Math.round(h), w === width && h === height ? 1200 : 640);
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("미리보기를 만들 수 없습니다");
  ctx.drawImage(base, x, y, w, h, 0, 0, size.width, size.height);
  if (faces) applyFaceRetouch(ctx, faces.map((face) => ({
    ...face,
    points: face.points.map((p) => ({ x: (p.x * width - x) / w, y: (p.y * height - y) / h })),
  })));
  if (!isIdentityAdjust(edits.adjust)) {
    const pixels = ctx.getImageData(0, 0, size.width, size.height);
    applyPhotoAdjust(pixels.data, edits.adjust);
    ctx.putImageData(pixels, 0, 0);
  }
}

export function useFaceRetouch(
  image: UserImage | null,
  source: HTMLImageElement | null,
  maxSide: number,
  onApply: (id: string, edits: PhotoEdits, summary: FaceRetouchApplySummary) => void,
  analytics?: FaceRetouchAnalytics,
) {
  const dialog = useRef<HTMLDialogElement>(null);
  const before = useRef<HTMLCanvasElement>(null);
  const after = useRef<HTMLCanvasElement>(null);
  const [owner, setOwner] = useState<UserImage | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [selected, select] = useState<number | null>(null);
  const [split, setSplitState] = useState<number | null>(null);
  const [error, setError] = useState("");
  const analyticsRef = useRef(analytics);
  analyticsRef.current = analytics;
  const editedIndividualRef = useRef(false);
  const usedCompareRef = useRef(false);
  const failedReportedRef = useRef(false);
  const active = !!owner && owner.id === image?.id && owner.url === image.url && !!source;

  const closeDialog = () => {
    dialog.current?.close();
    setOwner(null);
    setDraft(null);
  };

  const close = () => {
    if (active) {
      const stage: FaceRetouchCancelStage = error ? "error" : draft ? "ready" : "detecting";
      analyticsRef.current?.onCancel?.({ stage, faceCount: draft?.faces.length });
    }
    closeDialog();
  };

  const reportFailure = (failReason: FaceRetouchFailReason, message: string) => {
    if (!failedReportedRef.current) {
      failedReportedRef.current = true;
      analyticsRef.current?.onFailed?.({ failReason });
    }
    setError(message);
  };

  useLayoutEffect(() => {
    if (!active) {
      setOwner(null);
      setDraft(null);
      return;
    }
    dialog.current?.showModal();
  }, [active]);

  useEffect(() => {
    if (!active || !owner || !source) return;
    const abort = new AbortController();
    const startedAt = performance.now();
    const prepare = async () => {
      let faces = owner.edits.faces;
      const fromCache = Boolean(faces?.length);
      if (!faces?.length) {
        // CPU 추론도 MediaPipe에 사진을 넘길 때 WebGL을 씁니다.
        const gl = document.createElement("canvas").getContext("webgl2");
        if (!gl) {
          reportFailure("no-webgl", "이 브라우저에서 얼굴을 분석할 수 없어요. 그래픽 가속을 켜거나 다른 브라우저로 시도해 주세요.");
          return;
        }
        gl.getExtension("WEBGL_lose_context")?.loseContext();
        const { detectPhotoFaces } = await import("../photo/faceDetection.ts");
        if (abort.signal.aborted) return;
        const found = await detectPhotoFaces(source, abort.signal);
        faces = found.map((points) => ({ points, settings: FACE_PRESETS[1].settings }));
      }
      if (abort.signal.aborted) return;
      if (!faces.length) {
        reportFailure("no-face", "얼굴을 찾지 못했어요. 얼굴이 더 잘 보이는 사진을 골라 주세요.");
        return;
      }
      const base = owner.edits.erase.length ? renderPhotoBase(source, owner.edits.erase, maxSide) : source;
      setDraft({ base, faces, thumbnails: faces.map((face) => thumbnail(base, face)) });
      analyticsRef.current?.onReady?.({ faceCount: faces.length, durationMs: performance.now() - startedAt, fromCache });
    };
    prepare().catch(() => {
      if (!abort.signal.aborted) reportFailure("load-error", "얼굴 보정을 준비하지 못했어요. 연결 상태를 확인한 뒤 다시 시도해 주세요.");
    });
    return () => abort.abort();
  }, [active, owner, source, maxSide]);

  const base = draft?.base;
  const focus = selected === null ? undefined : draft?.faces[selected]?.points;
  useEffect(() => {
    if (!base || !owner || !before.current) return;
    try {
      drawPreview(before.current, base, cropArea(base, focus), owner.edits);
    } catch {
      reportFailure("preview-error", "사진 미리보기를 만들지 못했어요. 다른 사진으로 시도해 주세요.");
    }
  }, [base, focus, owner]);

  useEffect(() => {
    if (!draft || !owner) return;
    const frame = requestAnimationFrame(() => {
      if (!after.current) return;
      try {
        drawPreview(after.current, draft.base, cropArea(draft.base, focus), owner.edits, draft.faces);
      } catch {
        reportFailure("preview-error", "얼굴 보정 미리보기를 만들지 못했어요. 다른 사진으로 시도해 주세요.");
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [draft, focus, owner]);

  return {
    dialog, before, after, active, selected, select, split, error, draft, close,
    setSplit: (nextSplit: number | null) => {
      if (nextSplit !== null) usedCompareRef.current = true;
      setSplitState(nextSplit);
    },
    open: () => {
      editedIndividualRef.current = false;
      usedCompareRef.current = false;
      failedReportedRef.current = false;
      setError("");
      setSplitState(null);
      select(null);
      setOwner(image);
      if (image && source) analyticsRef.current?.onOpen?.({ hasExistingRetouch: Boolean(image.edits.faces?.some(hasFaceEffect)) });
    },
    change: (value: Partial<FaceSettings>) => {
      if (selected !== null) editedIndividualRef.current = true;
      setDraft((current) => current && { ...current, faces: changeFaceSettings(current.faces, selected, value) });
    },
    apply: () => {
      if (!active || !image || !draft || error) return;
      const retouchedFaceCount = draft.faces.filter(hasFaceEffect).length;
      const faces = retouchedFaceCount > 0 ? draft.faces : undefined;
      onApply(image.id, { ...image.edits, faces }, {
        faceCount: draft.faces.length,
        retouchedFaceCount,
        presetId: getFaceRetouchPresetId(draft.faces),
        editedIndividual: editedIndividualRef.current,
        usedCompare: usedCompareRef.current,
      });
      closeDialog();
    },
  };
}
