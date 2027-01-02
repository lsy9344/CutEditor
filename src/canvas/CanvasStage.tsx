import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from "react";
import { Stage, Layer, Image as KonvaImage, Rect, Group, Text, Line, Circle, Transformer } from "react-konva/es/ReactKonvaCore";
import type Konva from "konva";
import KonvaCore from "konva/lib/Core";
import "konva/lib/shapes/Image";
import "konva/lib/shapes/Rect";
import "konva/lib/shapes/Text";
import "konva/lib/shapes/Line";
import "konva/lib/shapes/Circle";
import "konva/lib/shapes/Transformer";
import type { Template } from "../state/types";
import type { UserImage } from "../types/frame";
import type { EditorLayout } from "../types/editorLayout";
import type { AngleDraft } from "./keyboardShortcuts";
import { getNextTextTransformState } from "./textTransform";
import { getTextDimensions } from "./textTransform";
import {
  getAngleInputDegrees,
  getAngleInputValue,
  getCanvasEscapeAction,
  getControlPanelEscapeAction,
  getCenterRotatedTransform,
  getCenterScaledTransform,
  getClampedKeyboardMove,
  getFittedImageSize,
  getNextImageSelection,
  getNudgedPosition,
  getScaleFromPercent,
  getScalePercent,
  getScaledTransform,
  getSelectedImageFromState,
  isActivationKey,
  isTabLeavingImages,
  KEYBOARD_MOVE_FAST_STEP,
  KEYBOARD_MOVE_STEP,
  KEYBOARD_ROTATE_STEP,
  KEYBOARD_SCALE_FACTOR,
} from "./keyboardShortcuts";
import {
  getStickerEditResetUpdates,
  hasStickerEditChanges,
} from "./stickerEdit";
import {
  createStickerTintFilter,
  getStickerTintMode,
} from "./stickerTint";
import { getAutoFitZoomChange, getEraseZoomView, getPickZoomView, getZoomToFit, PICK_GUIDE_SIDE_SPACE } from "./zoomSizing";
import { getFreedPointerIds, KONVA_MOUSE_POINTER_ID } from "./pointerCapture";
import { cleanupTransformer, guardTransformerAnchors } from "./transformerSafety";
import { FACE_FIELDS, FACE_PRESETS, useFaceRetouch, type FaceRetouchAnalytics, type FaceRetouchApplySummary } from "../hooks/useFaceRetouch";
import { useHoldRepeat } from "../hooks/useHoldRepeat";
import { getReadableMarkColor } from "../utils/colorContrast";
import { getStickerAssetCandidates } from "../utils/stickerAssetCandidates";
import { findStickerSrc } from "../ui/stickerCatalog";
import { getRotateHandleOffset } from "../utils/stickerSizing";
import { STICKER_DRAG_TYPE, getCanvasDropPoint } from "../utils/stickerDrag";
import type { CanvasPoint } from "../utils/stickerDrag";
import type { BrushStroke, PhotoEdits } from "../photo/photoEdits";
import { getCutoutImagesState } from "../photo/cutoutTypes";
import type { CutoutChanges, CutoutImagesState, CutoutRect, CutoutSize, CutoutSource, CutoutStroke } from "../photo/cutoutTypes";
import { hasCutoutWorkingCanvas, peekCutoutWorkingCanvas } from "../photo/cutoutCache";
import { CUTOUT_COPY } from "../photo/cutoutCopy";
import { canvasPointToPhotoUv, getCutoutBrushScreenRadius, getRestoreClip, stickerStrokeToSourceStroke } from "../photo/cutoutGeometry";
import type { PhotoPlacement, StickerFrame } from "../photo/cutoutGeometry";
import { getCutoutPickButtons, getRestartChanges, isCenterTarget } from "../photo/cutoutCreate";
import {
  applyPresetToEdits,
  hasFaceEffect,
  isDefaultPhotoEdits,
  PHOTO_ADJUST_FIELDS,
  PHOTO_PRESETS,
  stepAdjustField,
} from "../photo/photoEdits";
import { getEditedPhotoCanvas, getPhotoEditDisplayKey, pruneEditedPhotoCanvases } from "../photo/photoRenderCache";
import { getPhotoEditSections, PHOTO_EDIT_FEATURES } from "../photo/photoEditFeatures";
import type { BrushSize, PhotoToolMode } from "../photo/photoTool";
import {
  BRUSH_SCREEN_RADIUS,
  BRUSH_SIZE_OPTIONS,
  BRUSH_CURSOR_FILL_COLOR,
  BRUSH_CURSOR_STROKE_COLOR,
  ERASE_PREVIEW_COLOR,
  getDefaultBrushSize,
  getLocalBrushRadius,
  getVisiblePhotoSpanWidth,
  isBrushPointerStart,
  toNormalizedStroke,
} from "../photo/photoTool";
import { getEraseModeFocusTarget } from "../state/modalFocus";
import type { EraseModeFocusTarget } from "../state/modalFocus";
import type { LoadedPhotoImage, PhotoImagesState } from "../state/photoLoadState";
import { getPhotoImagesState, isCurrentPhotoLoad } from "../state/photoLoadState";
import { getDecorImagesState, isFrameColorApplied } from "../state/decorImagesState";
import type { DecorImagesState, FrameColorResult, FrameLoad } from "../state/decorImagesState";
import { getPhotoSlotChanges, type PhotoSlotChange } from "./photoSwap";
import { getSlotButtonLabel, getSlotLabel, getSwatchName } from "../state/editorLabels";
import { isUnsupportedRawImageFile } from "../state/appNotice";
import type { StageDisplayTransform } from "../utils/stageExport";

// 끌기 대안(설계 8.2): 한 번 누를 때 20px씩 옮깁니다(방향키 Shift와 같은 값).
const MOVE_BUTTONS = [
  { label: '위로 옮기기', delta: { x: 0, y: -KEYBOARD_MOVE_FAST_STEP } },
  { label: '아래로 옮기기', delta: { x: 0, y: KEYBOARD_MOVE_FAST_STEP } },
  { label: '왼쪽으로 옮기기', delta: { x: -KEYBOARD_MOVE_FAST_STEP, y: 0 } },
  { label: '오른쪽으로 옮기기', delta: { x: KEYBOARD_MOVE_FAST_STEP, y: 0 } },
] as const;
const STICKER_TILT_STEP = 15; // 스티커 기울이기 각도(설계 8.2)
const STICKER_SCALE_FACTOR = 1.2; // 스티커 [작게]·[크게] 한 번의 배율
const DETAIL_BUTTON_STYLE = { minHeight: '32px', fontSize: '14px', padding: '0 8px' } as const;
const PHOTO_DETAIL_BUTTON_STYLE = { ...DETAIL_BUTTON_STYLE, minHeight: '44px' } as const;
const PHOTO_PANEL_BUTTON_STYLE = { minHeight: '44px', fontSize: '14px' } as const;

// 모바일에서 드래그 중에도 동일 노드가 터치 이벤트를 계속 받도록 유지한다.
KonvaCore.hitOnDragEnabled = true;
KonvaCore.capturePointerEventsEnabled = true;

export type CanvasHistoryControls = {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
};

export type CanvasPhotoEditProps = {
  workingMaxSide: number;
  compareHeld: boolean;
  onCompareHeldChange: (held: boolean) => void;
  onEditsChange: (imageId: string, edits: PhotoEdits) => void;
  onFaceApply: (imageId: string, edits: PhotoEdits, summary: FaceRetouchApplySummary) => void;
  faceAnalytics?: FaceRetouchAnalytics;
  onFaceDialogLayout: (mobile: boolean | null) => void;
  onFacePhotoLoad: (imageId: string, loaded: boolean) => void;
  isFaceGuideOpen: boolean;
  onEraseStrokeAdd: (imageId: string, stroke: BrushStroke) => void;
  onApplyAdjustToAll: (sourceImageId: string) => void;
  toolMode: PhotoToolMode;
  onToolModeChange: (mode: PhotoToolMode) => void;
  brushSize: BrushSize;
  onBrushSizeChange: (size: BrushSize) => void;
};

export type CanvasCutoutPick = { sourceImageId: string; stickerId: string | null; message: string };

export type CanvasCutoutEditProps = {
  isCenterCutout: boolean; // 고른 스티커가 사람을 못 찾아 자동으로 사진 가운데 것을 오린 것인지
  errorMessage: string | null;
  onRegenerate: (stickerId: string, changes: CutoutChanges) => void;
  onCreate: ((imageId: string) => void) | null; // 고른 사진으로 바로 내 사진 스티커 만들기(기능이 꺼져 있으면 null)
  onSave: ((stickerId: string, opener: HTMLElement) => void) | null;
  pick: CanvasCutoutPick | null; // 첫 고르기(stickerId null)·다시 고르기 중일 때
  onPick: (point: { x: number; y: number }) => void;
  onPickStart: (stickerId: string) => void;
  onPickCancel: () => void;
  firstPickCancelRef: React.RefObject<HTMLButtonElement>;
};

// 튜토리얼이 가리킬 편집 카드와 그 구획(카드 내용과 동작은 바꾸지 않고 자리만 알려 줌). 구획이 없으면 null입니다.
export type CanvasTutorialAnchorRefs = {
  card: React.MutableRefObject<HTMLDivElement | null>;
  face: React.MutableRefObject<HTMLButtonElement | null>;
  erase: React.MutableRefObject<HTMLDivElement | null>;
  color: React.MutableRefObject<HTMLDivElement | null>;
  frameColor: React.MutableRefObject<HTMLDivElement | null>;
};

export type CanvasStageProps = {
  template: Template | null;
  selection: string | null;
  selectedSlot: string | null;
  zoom: number;
  selectedLayout: EditorLayout | null; // 고른 틀(없으면 아직 고르지 않음)
  userImages: UserImage[];
  frameColor: string;
  historyControls: CanvasHistoryControls;
  photoEdit: CanvasPhotoEditProps;
  cutoutEdit: CanvasCutoutEditProps;
  // 준비 보고는 보고를 낸 Stage와 함께 보냅니다. 저장이 렌더할 Stage의 보고인지 알아보는 데 씁니다(UX3-1).
  onPhotoImagesStateChange: (state: PhotoImagesState, userImages: UserImage[], stage: Konva.Stage | null) => void;
  onCutoutImagesStateChange: (state: CutoutImagesState, stage: Konva.Stage | null) => void;
  onDecorImagesStateChange: (state: DecorImagesState, stage: Konva.Stage | null) => void; // 프레임 이미지·색 처리와 일반 스티커(UX4-2)
  isEditLocked: boolean;
  exportMode?: boolean; // 내보내기 시 UI 오버레이 숨김
  stageRefExternal?: React.RefObject<Konva.Stage | null>; // 외부에서 Stage 접근용
  stageDisplayRefExternal?: React.MutableRefObject<StageDisplayTransform | null>; // 마지막으로 커밋한 Stage 표시 변환(저장 뒤 복원용, 보정표 D-13)
  isTouchEditor?: boolean; // 모바일·터치 태블릿(<=1024px coarse 포함) 편집 배치
  isMobilePortraitLayout?: boolean; // components.css의 휴대폰 세로 배치 미디어 조건 값(App이 change 이벤트로 따라감)
  isShortLandscapeLayout?: boolean; // 낮은 가로(height <= 500px) 모바일 편집 화면: 자리 바꾸기를 번호 버튼 목록으로 제공
  isNarrowLandscapeLayout?: boolean; // 768px 이하 낮은 가로 편집 화면: 캔버스와 제어판을 가로로 놓음(App이 정함)
  isDesktopInspectorCollapsed?: boolean; // 데스크톱에서 좌측 패널이 열려 우측 인스펙터를 자동 접음
  isDesktopInspectorManuallyExpanded?: boolean; // 좌측 패널이 열린 상태에서 사용자가 우측 인스펙터를 직접 펼침
  onToggleDesktopInspector?: () => void; // 우측 인스펙터 펼치기/접기 전환
  onBatchImageUpload?: (files: File[]) => void; // 빈 칸 2개 이상일 때 여러 사진 한 번에 넣기
  onOpenTutorial?: () => void; // 모바일 편집 상단 바에서 사용법 열기
  tutorialAnchorRefs?: CanvasTutorialAnchorRefs;
  texts?: Array<{
    id: string;
    text: string;
    x: number;
    y: number;
    boxWidth: number;
    fontSize: number;
    fontFamily: string;
    fontColor: string;
    isBold: boolean;
    isItalic: boolean;
    isVertical: boolean;
    textAlign: "left" | "center" | "right";
    rotation: number;
  }>;
  stickers?: Array<{
    id: string;
    src: string;
    x: number;
    y: number;
    width: number;
    height: number;
    scaleX: number;
    scaleY: number;
    rotation: number;
    flipX: boolean;
    flipY: boolean;
    tintColor: string | null;
    cutout?: CutoutSource;
  }>;
  onSelect?: (id: string | null) => void;
  onReselect?: (id: string) => void; // 이미 고른 글씨·스티커를 다시 누르거나 끌기 시작함(메뉴 맞추기)
  onSlotSelect?: (slotId: string | null) => void;
  onZoomChange?: (zoom: number) => void;
  onImageUpload?: (file: File, slotId: string) => void;
  onRequestImageImport?: (slotId: string) => boolean;
  onOpenFrameGallery?: () => void;
  onImageTransform?: (imageId: string, transform: Partial<UserImage>) => void;
  onFrameColorChange?: (color: string) => void;
  onTextMove?: (textId: string, x: number, y: number) => void;
  onTextUpdate?: (textId: string, updates: Partial<{
    text: string;
    x: number;
    y: number;
    boxWidth: number;
    fontSize: number;
    fontFamily: string;
    fontColor: string;
    isBold: boolean;
    isItalic: boolean;
    isVertical: boolean;
    textAlign: "left" | "center" | "right";
    rotation: number;
  }>) => void;
  onImageDelete?: (imageId: string) => void;
  isPhotoDeletedNoticeVisible?: boolean;
  onUndoPhotoDelete?: () => void;
  onPhotoSwap?: (changes: PhotoSlotChange[]) => void;
  swapEndKey: string; // 창이 뜨거나 되돌리면 바뀌는 값. 바뀌면 자리 바꾸기를 끝냅니다
  onTextDelete?: (textId: string) => void;
  onStickerDelete?: (stickerId: string) => void;
  onStartStickerReplace?: () => void; // 고른 일반 스티커를 1-탭으로 다른 스티커로 교체하기 위해 스티커 패널을 교체 모드로 엽니다
  onStickerDrop?: (src: string, dropCenter: CanvasPoint) => void; // 목록의 스티커를 캔버스에 끌어 놓음
  stickerReloadRequest?: { stickerId: string; nonce: number } | null;
  onFailedStickerIdsChange?: (ids: ReadonlySet<string>) => void;
  onStickerUpdate?: (stickerId: string, updates: Partial<{
    x: number;
    y: number;
    width: number;
    height: number;
    scaleX: number;
    scaleY: number;
    rotation: number;
    flipX: boolean;
    flipY: boolean;
    tintColor: string | null;
  }>) => void;
};

const SLOT_LIST_VISIBLE_STYLE: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: '6px' };
// 되돌리기 줄 버튼의 좌우 안쪽 여백. 세 버튼 줄의 가장 좁은 너비는 156px + 여백 6번이고, 휴대폰 세로의 패널 안쪽은 '화면 너비 - 140px'입니다.
// 화면이 1px 좁아질 때 여백을 1/6px씩 줄여 320px 화면에서도 줄이 좌우로 삐져나오지 않게 합니다(WCAG 1.4.10).
// 버튼은 minWidth: min-content로 한 단어 글자가 버튼 밖으로 나가지 않게 합니다.
const HISTORY_BUTTON_PADDING = '0 clamp(3px, calc(14px - (390px - 100vw) / 6), 10px)';
// 넓은 화면(매장 PC)에서는 '다시 살리기'가 두 줄로 깨지지 않게 글자를 한 줄로 두고 버튼이 글자만큼 넓어집니다.
// 제어판은 고른 것에 따라 왼쪽으로 넓어집니다. 오른쪽 끝은 그대로이므로, 줄 너비를 정해 오른쪽에 붙이면
// 무엇을 되돌려 선택이 풀려도 [되돌리기]가 손 밑에서 움직이지 않습니다. 337px는 아무것도 고르지 않았을 때의 줄 너비입니다.
const HISTORY_ROW_FIXED_STYLE: React.CSSProperties = { width: '337px', maxWidth: '100%', marginLeft: 'auto' };
const HISTORY_BUTTON_ONE_LINE_STYLE: React.CSSProperties = { whiteSpace: 'nowrap', minWidth: 'min-content' };
// 비교 버튼을 이보다 짧게 눌렀다 떼면 누르고 있어야 하는 줄 모르는 것으로 보고 안내를 잠깐 띄웁니다.
const COMPARE_TAP_MAX_MS = 500;
const COMPARE_HINT_DURATION_MS = 3000;
const COMPARE_DESCRIPTION = '누르고 있는 동안 고치기 전 사진이 보여요';

// 손가락으로 누르는 버튼의 가장 작은 크기. 자리 바꾸기에서 이보다 작은 칸이 있으면 칸 위 버튼 대신 목록을 씁니다.
const MIN_TOUCH_SIZE_PX = 44;
// 자리 바꾸기 칸 목록: 가장 좁은 휴대폰에서도 두 개씩 나란히 놓고, 제어판을 넓히지 않습니다.
const SWAP_LIST_STYLE: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(112px, 48%), 1fr))', gap: '6px', width: 0, minWidth: '100%' };
// 캔버스 위에 띄우는 한 줄 안내. 아래에 있는 것을 누르는 데 방해되지 않습니다. 상자는 공통 강조(tutorial-highlight)를 씁니다.
const getCanvasGuideStyle = (isSmall: boolean): React.CSSProperties => ({ margin: 0, padding: isSmall ? '4px 6px' : '8px 12px', fontSize: isSmall ? '13px' : '16px', fontWeight: 800, lineHeight: 1.3, textAlign: 'center', wordBreak: 'keep-all' });

const CANVAS_GUIDE_ROW_STYLE: React.CSSProperties = { position: 'absolute', top: '12px', left: '6px', right: '6px', display: 'flex', justifyContent: 'center', pointerEvents: 'none' };

type EditedPhotoDisplay = {
  key: string;
  canvas: HTMLCanvasElement | null;
};

export const CanvasStage: React.FC<CanvasStageProps> = ({
  selection,
  zoom,
  selectedLayout,
  selectedSlot,
  userImages,
  frameColor,
  historyControls,
  photoEdit,
  cutoutEdit,
  onPhotoImagesStateChange,
  onCutoutImagesStateChange,
  onDecorImagesStateChange,
  isEditLocked,
  exportMode = false,
  stageRefExternal,
  stageDisplayRefExternal,
  isTouchEditor = false,
  isMobilePortraitLayout = false,
  isShortLandscapeLayout = false,
  isNarrowLandscapeLayout = false,
  isDesktopInspectorCollapsed = false,
  isDesktopInspectorManuallyExpanded = false,
  onToggleDesktopInspector,
  onBatchImageUpload,
  onOpenTutorial,
  tutorialAnchorRefs,
  texts = [],
  stickers = [],
  onSelect,
  onReselect,
  onSlotSelect,
  onImageUpload,
  onRequestImageImport,
  onOpenFrameGallery,
  onImageTransform: onImageTransformProp,
  onFrameColorChange,
  onTextMove: onTextMoveProp,
  onTextUpdate: onTextUpdateProp,
  onZoomChange,
  onImageDelete,
  isPhotoDeletedNoticeVisible = false,
  onUndoPhotoDelete,
  onPhotoSwap,
  swapEndKey,
  onTextDelete,
  onStickerDelete,
  onStartStickerReplace,
  onStickerDrop,
  stickerReloadRequest = null,
  onFailedStickerIdsChange,
  onStickerUpdate: onStickerUpdateProp
}) => {
  // 모든 hook들을 먼저 호출 (조건부 렌더링 전에)
  const editLockedRef = useRef(isEditLocked);
  editLockedRef.current = isEditLocked; // 렌더 중에 대입: 잠금 커밋에서 없어지는 노드의 끝 이벤트도 잠금을 봄
  const onImageTransform: NonNullable<CanvasStageProps["onImageTransform"]> = (imageId, transform) => {
    if (editLockedRef.current) return; // 잠금 중 이동·종료 콜백은 문서를 바꾸지 않음
    onImageTransformProp?.(imageId, transform);
  };
  const onTextMove: NonNullable<CanvasStageProps["onTextMove"]> = (textId, x, y) => {
    if (editLockedRef.current) return;
    onTextMoveProp?.(textId, x, y);
  };
  const onTextUpdate: NonNullable<CanvasStageProps["onTextUpdate"]> = (textId, updates) => {
    if (editLockedRef.current) return;
    onTextUpdateProp?.(textId, updates);
  };
  const onStickerUpdate: NonNullable<CanvasStageProps["onStickerUpdate"]> = (stickerId, updates) => {
    if (editLockedRef.current) return;
    onStickerUpdateProp?.(stickerId, updates);
  };
  const stageRef = useRef<Konva.Stage | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const multiFileInputRef = useRef<HTMLInputElement>(null);
  // 컨테이너 측정 크기 (피드백 루프 방지용)
  const [containerSize, setContainerSize] = useState<{ width: number; height: number; contentWidth: number; contentHeight: number }>({
    width: 0,
    height: 0,
    contentWidth: 0,
    contentHeight: 0,
  });
  // 커스텀 컬러 팔레트 관련
  const [showCustomPalette, setShowCustomPalette] = useState(false);
  const [isFrameColorOpen, setIsFrameColorOpen] = useState(false); // 프레임 색은 기본으로 접어 둡니다
  const paletteCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const paletteAnchorRef = useRef<HTMLDivElement | null>(null);
  const customPickButtonRef = useRef<HTMLButtonElement | null>(null);
  // 어느 틀용으로 읽었는지와 함께 둡니다. image가 null이면 모든 후보를 읽지 못한 것입니다. 틀을 바꾼 직후에는 옛 틀 결과를 쓰지 않습니다(UX4-2).
  const [frameLoad, setFrameLoad] = useState<{ layoutId: string; image: HTMLImageElement | null } | null>(null);
  const isFrameLoadCurrent = frameLoad !== null && frameLoad.layoutId === selectedLayout?.id;
  const frameImage = isFrameLoadCurrent ? frameLoad.image : null;
  const [loadedImages, setLoadedImages] = useState<Map<string, LoadedPhotoImage<HTMLImageElement>>>(new Map());
  const [loadedStickerImages, setLoadedStickerImages] = useState<Map<string, { src: string; image: HTMLImageElement | null }>>(new Map());
  const [failedStickerSources, setFailedStickerSources] = useState<Map<string, string>>(new Map()); // 스티커 id → 모든 후보를 읽지 못한 src
  const pendingImageLoadsRef = useRef<Map<string, { url: string; image: HTMLImageElement }>>(new Map());
  const userImageUrlsRef = useRef<Map<string, string>>(new Map());
  userImageUrlsRef.current = new Map(userImages.map((userImage) => [userImage.id, userImage.url] as const));
  // 색 처리 결과는 처리한 이미지·색과 함께 둡니다. 지금 이미지·색에 대한 결과일 때만 그립니다(UX4-2).
  const [processedFrame, setProcessedFrame] = useState<(FrameColorResult<HTMLImageElement> & { canvas: HTMLCanvasElement | null }) | null>(null);
  const processedFrameCanvas = isFrameColorApplied(processedFrame, frameImage, frameColor) ? processedFrame?.canvas ?? null : null;
  const [draggedSlotId, setDraggedSlotId] = useState<string | null>(null);
  const [isSlotListFocused, setIsSlotListFocused] = useState(false); // 칸 버튼 목록은 포커스가 안에 있을 때만 보입니다
  const currentSlotIdRef = useRef<string | null>(null);
  const stickerLoadSourcesRef = useRef<Map<string, string>>(new Map());
  const stickerLoadTokensRef = useRef<Map<string, number>>(new Map());
  const nextStickerLoadTokenRef = useRef(0);
  const handledStickerReloadNonceRef = useRef<number | null>(null);
  const stickerImageRefs = useRef<Record<string, Konva.Image | null>>({});
  const textNodeRefs = useRef<Record<string, Konva.Text>>({});
  // 빠른 선택 스와치 색상 (외부 설정으로 오버라이드 가능)
  const [presetColors, setPresetColors] = useState<string[]>([
    '#FFFFFF', // White
    '#000000', // Black
    '#DCDCDC', // Light Gray.
    '#fe9fb3', // Deep Pink.
    '#ffe4c4', // Gold
    '#C8F7DC', // Mint.
    '#C6E2FF', // Light Blue.
    '#ffc1cc', // Rose Pink.
  ]);

  const selectedImage = getSelectedImageFromState({ selection, selectedSlot, userImages });
  const selectedImageId = selectedImage?.id ?? null;
  const loadedPhoto = selectedImage ? loadedImages.get(selectedImage.id) : null;
  const currentPhoto = loadedPhoto && loadedPhoto.url === selectedImage?.url ? loadedPhoto : null;
  const faceSource = currentPhoto?.image ?? null;
  const retouch = useFaceRetouch(selectedImage, faceSource, photoEdit.workingMaxSide, photoEdit.onFaceApply, photoEdit.faceAnalytics);
  const { onFaceDialogLayout, onFacePhotoLoad } = photoEdit;
  useEffect(() => {
    if (currentPhoto && selectedImageId && PHOTO_EDIT_FEATURES.adjust) onFacePhotoLoad(selectedImageId, currentPhoto.image !== null);
  }, [currentPhoto, selectedImageId, onFacePhotoLoad]);
  // 화면을 돌려도 대화상자 안에서 조절 중인 값을 잃지 않게 편집기 재마운트를 닫은 뒤로 미룹니다.
  useLayoutEffect(() => {
    if (!retouch.active) return;
    onFaceDialogLayout(isTouchEditor);
    return () => onFaceDialogLayout(null);
  }, [retouch.active, isTouchEditor, onFaceDialogLayout]);
  const faceCount = selectedImage?.edits.faces?.filter(hasFaceEffect).length ?? 0;
  const [isAdjustDetailOpen, setIsAdjustDetailOpen] = useState(false);
  const [isPositionDetailOpen, setIsPositionDetailOpen] = useState(false);
  // 사진 지우기 붓 크기는 스티커 붓 크기(photoEdit.brushSize)와 따로 둡니다(SP-3).
  const [photoEraseBrushSize, setPhotoEraseBrushSize] = useState<BrushSize>("medium");
  // 지우기 모드에서 제어판이 받는 폭을 보통 상태와 같게 지킵니다(SP-8).
  const [erasePanelWidth, setErasePanelWidth] = useState<number | null>(null);
  const [erasePanelAvailableWidth, setErasePanelAvailableWidth] = useState<number | null>(null);
  const controlPanelRef = useRef<HTMLDivElement | null>(null);
  const photoDeleteUndoButtonRef = useRef<HTMLButtonElement | null>(null);
  const isPhotoDeleteFocusRequestedRef = useRef(false);
  const setControlPanelElement = useCallback((panel: HTMLDivElement | null) => {
    controlPanelRef.current = panel;
    if (tutorialAnchorRefs) tutorialAnchorRefs.card.current = panel;
  }, [tutorialAnchorRefs]);
  const activeBrushSize = photoEdit.toolMode === "erase-photo" ? photoEraseBrushSize : photoEdit.brushSize;
  const setActiveBrushSize = (size: BrushSize) => {
    if (photoEdit.toolMode === "erase-photo") setPhotoEraseBrushSize(size);
    else photoEdit.onBrushSizeChange(size);
  };
  // 누끼 붓 종류: 지우개 | 되살리기. 붓에 들어갈 때마다 지우개로 시작합니다(설계 Q12).
  const [cutoutBrushAction, setCutoutBrushAction] = useState<"erase" | "restore">("erase");
  useEffect(() => {
    if (photoEdit.toolMode === "erase-cutout") setCutoutBrushAction("erase");
  }, [photoEdit.toolMode]);
  const [isStickerDetailOpen, setIsStickerDetailOpen] = useState(false); // 스티커 '자세히'는 기본으로 접어 둡니다
  const [stickerAngleDraft, setStickerAngleDraft] = useState<AngleDraft | null>(null); // 각도 칸에 쓰는 중인 글자. 스티커 ID에 묶어 다른 스티커가 선택되면 버립니다(UX5-6)
  const [appliedToAllCount, setAppliedToAllCount] = useState<number | null>(null); // '모든 사진에 적용' 결과 표시
  const [editedPhotoDisplays, setEditedPhotoDisplays] = useState<Map<string, EditedPhotoDisplay>>(new Map());
  const editedPhotoDisplaysRef = useRef(editedPhotoDisplays);
  const userImagesRef = useRef(userImages);
  const loadedImagesRef = useRef(loadedImages);
  const workingMaxSideRef = useRef(photoEdit.workingMaxSide);
  const selectedImageIdRef = useRef<string | null>(selectedImageId);
  editedPhotoDisplaysRef.current = editedPhotoDisplays;
  userImagesRef.current = userImages;
  loadedImagesRef.current = loadedImages;
  workingMaxSideRef.current = photoEdit.workingMaxSide;
  selectedImageIdRef.current = selectedImageId;

  useEffect(() => {
    setIsAdjustDetailOpen(false);
    setIsPositionDetailOpen(false);
  }, [selectedImageId]);

  useEffect(() => {
    setAppliedToAllCount(null);
  }, [selectedImageId]);

  useEffect(() => {
    let cancelled = false;
    let frameId: number | null = null;

    const imagesById = new Map(userImages.map((userImage) => [userImage.id, userImage] as const));
    const nextDisplays = new Map(editedPhotoDisplaysRef.current);
    let displaysChanged = false;

    nextDisplays.forEach((_display, imageId) => {
      const currentImage = imagesById.get(imageId);
      if (!currentImage || isDefaultPhotoEdits(currentImage.edits)) {
        nextDisplays.delete(imageId);
        displaysChanged = true;
      }
    });

    if (displaysChanged) {
      editedPhotoDisplaysRef.current = nextDisplays;
      setEditedPhotoDisplays(nextDisplays);
    }

    const jobs: Array<{
      imageId: string;
      url: string;
      key: string;
    }> = [];

    userImages.forEach((userImage) => {
      if (isDefaultPhotoEdits(userImage.edits)) return;
      const loadedEntry = loadedImages.get(userImage.id);
      if (!loadedEntry?.image || loadedEntry.url !== userImage.url) return;
      const key = getPhotoEditDisplayKey(userImage.edits, photoEdit.workingMaxSide);
      if (nextDisplays.get(userImage.id)?.key === key) return;
      jobs.push({ imageId: userImage.id, url: userImage.url, key });
    });

    let jobIndex = 0;

    const scheduleNext = () => {
      if (cancelled || jobIndex >= jobs.length) return;
      frameId = requestAnimationFrame(processNext);
    };

    const processNext = () => {
      frameId = null;
      if (cancelled || jobIndex >= jobs.length) return;

      const job = jobs[jobIndex];
      jobIndex += 1;

      const currentImage = userImagesRef.current.find((userImage) => userImage.id === job.imageId);
      const currentLoaded = loadedImagesRef.current.get(job.imageId);
      if (
        !currentImage
        || currentImage.url !== job.url
        || !currentLoaded?.image
        || currentLoaded.url !== job.url
        || getPhotoEditDisplayKey(currentImage.edits, workingMaxSideRef.current) !== job.key
      ) {
        scheduleNext();
        return;
      }

      const canvas = getEditedPhotoCanvas(
        job.imageId,
        currentLoaded.image,
        currentImage.edits,
        workingMaxSideRef.current,
        currentImage.id === selectedImageIdRef.current,
      );

      if (!cancelled) {
        const latestImage = userImagesRef.current.find((userImage) => userImage.id === job.imageId);
        const latestLoaded = loadedImagesRef.current.get(job.imageId);
        const latestKey = latestImage
          ? getPhotoEditDisplayKey(latestImage.edits, workingMaxSideRef.current)
          : null;

        if (
          latestImage
          && latestImage.url === job.url
          && latestLoaded?.url === job.url
          && latestKey === job.key
        ) {
          const latestDisplays = new Map(editedPhotoDisplaysRef.current);
          latestDisplays.set(job.imageId, { key: job.key, canvas });
          editedPhotoDisplaysRef.current = latestDisplays;
          setEditedPhotoDisplays(latestDisplays);
        }
      }

      scheduleNext();
    };

    scheduleNext();

    return () => {
      cancelled = true;
      if (frameId !== null) cancelAnimationFrame(frameId);
    };
  }, [userImages, loadedImages, photoEdit.workingMaxSide, selectedImageId]);

  const isEditedPhotoDisplayReady = useMemo(() => {
    for (const userImage of userImages) {
      if (isDefaultPhotoEdits(userImage.edits)) continue;
      const loadedEntry = loadedImages.get(userImage.id);
      if (!loadedEntry?.image || loadedEntry.url !== userImage.url) continue;
      const display = editedPhotoDisplays.get(userImage.id);
      if (!display || display.key !== getPhotoEditDisplayKey(userImage.edits, photoEdit.workingMaxSide)) {
        return false;
      }
    }
    return true;
  }, [userImages, loadedImages, editedPhotoDisplays, photoEdit.workingMaxSide]);

  const editedPhotoRenderFailureIds = useMemo(() => {
    const failedImageIds: string[] = [];

    userImages.forEach((userImage) => {
      if (isDefaultPhotoEdits(userImage.edits)) return;
      const loadedEntry = loadedImages.get(userImage.id);
      if (!loadedEntry?.image || loadedEntry.url !== userImage.url) return;
      const display = editedPhotoDisplays.get(userImage.id);
      if (!display || display.key !== getPhotoEditDisplayKey(userImage.edits, photoEdit.workingMaxSide)) return;
      if (display.canvas === null) failedImageIds.push(userImage.id);
    });

    return failedImageIds;
  }, [userImages, loadedImages, editedPhotoDisplays, photoEdit.workingMaxSide]);

  useEffect(() => {
    const editedPhotoIds = new Set(
      userImages
        .filter((userImage) => !isDefaultPhotoEdits(userImage.edits))
        .map((userImage) => userImage.id),
    );
    pruneEditedPhotoCanvases(new Set(userImages.map((userImage) => userImage.id)), selectedImageId, editedPhotoIds);
  }, [userImages, selectedImageId]);

  useEffect(() => () => pruneEditedPhotoCanvases(new Set(), null), []);

  const selectedText = selection ? texts.find((text) => text.id === selection) ?? null : null;
  const selectedSticker = selection ? stickers.find((sticker) => sticker.id === selection) ?? null : null;
  const photoEditSections = getPhotoEditSections(PHOTO_EDIT_FEATURES);
  const isPhotoEraseMode = Boolean(selectedImage) && photoEditSections.showErase && photoEdit.toolMode === "erase-photo";
  const hasEditedPhotos = userImages.some((image) => !isDefaultPhotoEdits(image.edits));
  // 휴대폰 되돌리기 줄은 좁아 두 줄 글자를 그대로 둡니다(UX6-4).
  const historyButtonOneLineStyle = isMobilePortraitLayout || isNarrowLandscapeLayout ? undefined : HISTORY_BUTTON_ONE_LINE_STYLE;
  const canResetStickerEdit = selectedSticker ? hasStickerEditChanges(selectedSticker) : false;
  const isCutoutCacheMissing = selectedSticker?.cutout ? !hasCutoutWorkingCanvas(selectedSticker.id) : false;
  // 공통 조작 높이: 모바일·터치 태블릿 배치와 누끼 다듬기에서는 44px 터치 타깃을 보장하고, 데스크톱 일반 스티커만 32px 컴팩트를 유지합니다.
  const isTouchStickerLayout = isTouchEditor || isMobilePortraitLayout || isShortLandscapeLayout || isNarrowLandscapeLayout;
  const stickerControlHeight = selectedSticker?.cutout || isTouchStickerLayout ? '44px' : '32px';
  const stickerDetailButtonStyle = selectedSticker?.cutout || isTouchStickerLayout ? PHOTO_DETAIL_BUTTON_STYLE : DETAIL_BUTTON_STYLE;
  const brushScreenRadius = photoEdit.toolMode === "erase-cutout" && selectedSticker?.cutout
    ? getCutoutBrushScreenRadius(BRUSH_SCREEN_RADIUS[activeBrushSize], selectedSticker, zoom)
    : BRUSH_SCREEN_RADIUS[activeBrushSize];
  const isCutoutPickMode = photoEdit.toolMode === "pick-point" && cutoutEdit.pick !== null;
  const cutoutSourcePhotoMissing = selectedSticker?.cutout ? !userImages.some((image) => image.id === selectedSticker.cutout?.sourceImageId) : false;
  const isCutoutPickDisabled = isCutoutCacheMissing || cutoutSourcePhotoMissing;
  // 바꾸라는 안내는 [눌러서 고르기]를 누를 수 있을 때만 보입니다. 못 누를 때는 그 이유만 보입니다.
  const isCenterNoticeShown = isCenterTarget(selectedSticker?.cutout?.target) && !isCutoutPickDisabled;
  // 칸 목록으로 골라 selection이 비어 있어도 사진 지우기 모드에서는 캔버스가 터치를 모두 받아야 획이 페이지 스크롤로 새지 않습니다.
  // 첫 고르기는 선택이 비어 있어도 칸 사진 누름이 스크롤로 새지 않게 합니다.
  const isTouchManipulationActive = Boolean(selection) || isPhotoEraseMode || isCutoutPickMode;

  useEffect(() => {
    if ((!photoEditSections.showBox || !hasEditedPhotos) && photoEdit.compareHeld) {
      photoEdit.onCompareHeldChange(false);
    }
  }, [photoEditSections.showBox, hasEditedPhotos, photoEdit.compareHeld, photoEdit.onCompareHeldChange]);

  useEffect(() => () => {
    photoEdit.onCompareHeldChange(false);
  }, [photoEdit.onCompareHeldChange]);

  const compareStartedAtRef = useRef<number | null>(null);
  const [isCompareHintShown, setIsCompareHintShown] = useState(false);
  const startCompare = () => {
    compareStartedAtRef.current = Date.now();
    setSwapStart(null); // 키보드로 누르면 click이 나지 않으므로 여기서 자리 바꾸기를 끝냅니다. 두 안내가 겹치지 않습니다
    setIsCompareHintShown(false);
    photoEdit.onCompareHeldChange(true);
  };
  const endCompare = () => {
    const startedAt = compareStartedAtRef.current;
    if (startedAt === null) return;
    compareStartedAtRef.current = null;
    photoEdit.onCompareHeldChange(false);
    if (Date.now() - startedAt < COMPARE_TAP_MAX_MS) setIsCompareHintShown(true);
  };
  useEffect(() => {
    if (!isCompareHintShown) return;
    const timerId = window.setTimeout(() => setIsCompareHintShown(false), COMPARE_HINT_DURATION_MS);
    return () => window.clearTimeout(timerId);
  }, [isCompareHintShown]);

  // 마지막으로 다시 살려 버튼이 사라지면, 키보드 손님이 자리를 잃지 않게 [되돌리기]로 초점을 옮깁니다.
  const undoButtonRef = useRef<HTMLButtonElement | null>(null);
  const redoButtonRef = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    if (!historyControls.canRedo && document.activeElement === redoButtonRef.current) undoButtonRef.current?.focus();
  }, [historyControls.canRedo]);
  // 비교 버튼도 마찬가지입니다. Ctrl+Z로 마지막 사진 고치기를 되돌리면 버튼이 사라집니다.
  const compareButtonRef = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    if (hasEditedPhotos || document.activeElement !== compareButtonRef.current) return;
    (historyControls.canUndo ? undoButtonRef.current : stageWrapperRef.current)?.focus({ preventScroll: true });
  }, [hasEditedPhotos, historyControls.canUndo]);

  type BrushDraft = {
    pointerId: number;
    mode: PhotoToolMode;
    targetId: string;
    overlay: Konva.Node;
    stagePoints: number[];
    localPoints: number[];
    // 누끼 획을 시작할 때의 붓 종류·반지름·대상·경계입니다. 획이 끝나면 이 값만 씁니다(2단계 Codex 2차 필수 11).
    cutout?: { action: "erase" | "restore"; localRadius: number; src: string; crop: CutoutRect; workingSize: CutoutSize; stickerSize: CutoutSize };
  };

  const brushLineRef = useRef<Konva.Line | null>(null);
  const brushDraftRef = useRef<BrushDraft | null>(null);
  const eraseStartButtonRef = useRef<HTMLButtonElement | null>(null);
  const eraseDoneButtonRef = useRef<HTMLButtonElement | null>(null);
  const eraseFocusTargetRef = useRef<EraseModeFocusTarget>("none");
  const brushCursorRef = useRef<Konva.Circle | null>(null);
  const restoreUnderlayRef = useRef<Konva.Group | null>(null); // 되살리기 때 원본을 흐리게 까는 Group(선택 스티커 하나)

  const drawBrushPreview = (points: number[]) => {
    brushLineRef.current?.points(points);
    brushLineRef.current?.getLayer()?.batchDraw();
  };

  const hideBrushCursor = () => {
    const brushCursor = brushCursorRef.current;
    if (!brushCursor || !brushCursor.visible()) return;
    brushCursor.visible(false);
    brushCursor.getLayer()?.batchDraw();
  };

  // 마우스로 칠하기 전에만 붓 원을 보입니다. 터치·펜과 칠하는 중에는 미리보기 선이 알려 줍니다(설계 8.4).
  const moveBrushCursor = (event: Konva.KonvaEventObject<PointerEvent>) => {
    if (event.evt.pointerType !== "mouse" || brushDraftRef.current) {
      hideBrushCursor();
      return;
    }
    const brushCursor = brushCursorRef.current;
    const pointerPosition = event.target.getStage()?.getRelativePointerPosition();
    if (!brushCursor || !pointerPosition) return;
    brushCursor.position(pointerPosition);
    brushCursor.visible(true);
    brushCursor.getLayer()?.batchDraw();
  };

  const cancelBrushStroke = () => {
    brushDraftRef.current = null;
    drawBrushPreview([]);
    hideBrushCursor();
  };

  // 미리보기 원과 같은 상한 반지름을 노드 로컬 좌표로 바꿉니다. 획, 입력 넓힘, 원본 깔기가 같은 값을 씁니다.
  const getCutoutLocalRadius = (targetSticker: StickerFrame, node: Konva.Node) => {
    const requestedScreenRadius = BRUSH_SCREEN_RADIUS[activeBrushSize];
    return getLocalBrushRadius(
      getCutoutBrushScreenRadius(requestedScreenRadius, targetSticker, zoom),
      node.getAbsoluteScale().x,
    );
  };

  const startBrushStroke = (event: Konva.KonvaEventObject<PointerEvent>, targetId: string) => {
    if (!isBrushPointerStart(event.evt.pointerType, event.evt.isPrimary, event.evt.button)) return;
    if (brushDraftRef.current) cancelBrushStroke();
    hideBrushCursor();
    const overlay = event.target;
    const local = overlay.getRelativePointerPosition();
    const stagePoint = overlay.getStage()?.getRelativePointerPosition();
    if (!local || !stagePoint) return;
    const targetSticker = photoEdit.toolMode === "erase-cutout" ? stickers.find((sticker) => sticker.id === targetId) : undefined;
    brushDraftRef.current = {
      pointerId: event.evt.pointerId,
      mode: photoEdit.toolMode,
      targetId,
      overlay,
      stagePoints: [stagePoint.x, stagePoint.y],
      localPoints: [local.x, local.y],
      cutout: targetSticker?.cutout
        ? {
          action: cutoutBrushAction,
          localRadius: getCutoutLocalRadius(targetSticker, overlay),
          src: targetSticker.src,
          crop: targetSticker.cutout.crop,
          workingSize: targetSticker.cutout.workingSize,
          stickerSize: { width: targetSticker.width, height: targetSticker.height },
        }
        : undefined,
    };
    drawBrushPreview(brushDraftRef.current.stagePoints);
  };

  const moveBrushStroke = (event: Konva.KonvaEventObject<PointerEvent>) => {
    const draft = brushDraftRef.current;
    if (!draft || event.evt.pointerId !== draft.pointerId) return;
    const local = draft.overlay.getRelativePointerPosition();
    const stagePoint = draft.overlay.getStage()?.getRelativePointerPosition();
    if (!local || !stagePoint) return;
    draft.localPoints.push(local.x, local.y);
    draft.stagePoints.push(stagePoint.x, stagePoint.y);
    drawBrushPreview(draft.stagePoints);
  };

  const finishBrushStroke = (pointerId: number) => {
    const draft = brushDraftRef.current;
    if (!draft || draft.pointerId !== pointerId) return;
    cancelBrushStroke();
    if (draft.mode !== photoEdit.toolMode) return;
    const requestedScreenRadius = BRUSH_SCREEN_RADIUS[activeBrushSize];
    if (draft.mode === "erase-photo") {
      const targetImage = userImages.find((userImage) => userImage.id === draft.targetId);
      if (!targetImage) return;
      const localRadius = getLocalBrushRadius(requestedScreenRadius, draft.overlay.getAbsoluteScale().x);
      const stroke = toNormalizedStroke(draft.localPoints, draft.overlay.width(), draft.overlay.height(), localRadius);
      if (!stroke) return;
      photoEdit.onEraseStrokeAdd(targetImage.id, stroke);
    }
    if (draft.mode === "erase-cutout") {
      const targetSticker = stickers.find((sticker) => sticker.id === draft.targetId);
      if (!targetSticker?.cutout) return;
      const snapshot = draft.cutout;
      if (!snapshot || targetSticker.src !== snapshot.src) return; // 획 도중 대상 PNG가 바뀌면 이 획은 버립니다(Codex 2차 필수 11)
      const isRestore = snapshot.action === "restore";
      const sourceStroke = stickerStrokeToSourceStroke(draft.localPoints, snapshot.localRadius, snapshot.stickerSize, snapshot.crop, snapshot.workingSize, isRestore ? snapshot.localRadius : 0);
      if (!sourceStroke) return;
      const stroke: CutoutStroke = isRestore
        ? { ...sourceStroke, action: "restore", clip: getRestoreClip(snapshot.crop, snapshot.workingSize, sourceStroke.radius) } // 획 시작 때 경계 + 반지름(Codex 필수 8)
        : { ...sourceStroke, action: "erase" };
      cutoutEdit.onRegenerate(targetSticker.id, { eraseStrokes: [...targetSticker.cutout.eraseStrokes, stroke] });
    }
  };

  // 칸 사진을 누르면 사진 전체 0~1 좌표로 바꿔 App에 넘깁니다(설계 5.2). 칸 밖·빈 여백은 무시합니다.
  const handlePhotoPick = (event: Konva.KonvaEventObject<PointerEvent>, placement: PhotoPlacement) => {
    event.cancelBubble = true; // 선택이 바뀌지 않게
    const point = event.target.getLayer()?.getRelativePointerPosition();
    if (!point) return;
    const uv = canvasPointToPhotoUv(point, placement);
    if (uv) cutoutEdit.onPick(uv);
  };

  const finishBrushStrokeRef = useRef(finishBrushStroke);
  finishBrushStrokeRef.current = finishBrushStroke;
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const draft = brushDraftRef.current;
      if (!draft) return;
      if (draft.pointerId !== event.pointerId) {
        cancelBrushStroke(); // 두 번째 손가락
        return;
      }
      // 같은 id라도 새로 눌린 주 입력이면, 종료를 놓친 이전 임시 획을 버린다.
      if (isBrushPointerStart(event.pointerType, event.isPrimary, event.button)) cancelBrushStroke();
    };
    const onPointerUp = (event: PointerEvent) => finishBrushStrokeRef.current(event.pointerId);
    const onPointerCancel = (event: PointerEvent) => {
      if (brushDraftRef.current?.pointerId === event.pointerId) cancelBrushStroke();
    };
    const cancelBrushStrokeOnHidden = () => {
      if (document.visibilityState === "hidden") cancelBrushStroke();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);
    window.addEventListener("blur", cancelBrushStroke);
    document.addEventListener("visibilitychange", cancelBrushStrokeOnHidden);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("blur", cancelBrushStroke);
      document.removeEventListener("visibilitychange", cancelBrushStrokeOnHidden);
    };
  }, []);

  // 도구 모드나 선택이 바뀌면 진행 중 획을 취소합니다.
  // 획을 긋는 도중 Stage 크기·배율·위치가 바뀌어도(창 크기 변경 등) 그 획은 저장하지 않습니다(보정표 D-7). 저장된 획과 되돌리기 기록은 그대로입니다.
  // Stage 크기·배율·위치(stageWidth, stageHeight, stageView)는 zoom, 프레임 배치, 확대할 칸(모드, 고른 사진의 칸, 저장 중)에서만 계산됩니다.
  const selectedImageSlotId = selectedImage?.slotId ?? null;
  useEffect(() => {
    cancelBrushStroke();
  }, [photoEdit.toolMode, selection, zoom, selectedLayout, isPhotoEraseMode, selectedImageSlotId, exportMode]);

  // 안내가 제어판을 넓히지 않게 제어판 너비 안에서 줄바꿈합니다. 가운데 것을 오린 스티커에서는 바꾸는 버튼을 밀어내지 않게 그 아래에 둡니다.
  const stickerMoveGuide = (
    <p style={{ margin: 0, fontSize: '14px', color: 'var(--linear-secondary-300)', width: 0, minWidth: '100%', boxSizing: 'border-box' }}>
      끌어서 옮기고, [작게]·[크게]로 크기를 바꿔요
    </p>
  );

  const renderBrushControls = (guideText: string, brushPair?: React.ReactNode) => (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      {brushPair}
      {/* 붓 종류에 따라 안내 길이가 달라도 제어판 너비가 바뀌어 캔버스가 옮겨지지 않게, 제어판 너비 안에서 줄바꿈합니다 */}
      <p style={{ margin: 0, fontSize: "14px", color: "var(--linear-neutral-50)", width: 0, minWidth: "100%", boxSizing: "border-box" }}>{guideText}</p>
      <div role="group" aria-label="붓 크기" style={{ display: "flex", gap: "6px" }}>
        {BRUSH_SIZE_OPTIONS.map((option) => {
          const isBrushSelected = activeBrushSize === option.size;
          return (
            <button
              key={option.size}
              type="button"
              className="linear-button linear-button--secondary"
              aria-pressed={isBrushSelected}
              onClick={() => setActiveBrushSize(option.size)}
              style={{
                flex: 1,
                minWidth: "44px",
                minHeight: "44px",
                padding: "0 8px",
                fontSize: "14px",
              }}
            >
              {isBrushSelected ? <span aria-hidden="true">✓ </span> : null}{option.label}
            </button>
          );
        })}
      </div>
      <button
        ref={eraseDoneButtonRef}
        type="button"
        className="linear-button linear-button--secondary atelier-accent-action"
        onClick={(event) => {
          if (photoEdit.toolMode === "erase-photo") {
            eraseFocusTargetRef.current = getEraseModeFocusTarget({ change: "exit", isKeyboardFocused: event.detail === 0 });
          }
          photoEdit.onToolModeChange("none");
        }}
        style={{
          minHeight: "48px",
          fontSize: "15px",
        }}
      >
        완료
      </button>
    </div>
  );

  // 제어판 안 어디에 포커스가 있어도 Esc로 지우기 모드를 끝냅니다(S-15). 창 단위 Esc 듣기(App 되돌리기, 글씨체 창)로 올라가지 않게 멈춥니다.
  const handleControlPanelKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape") return;
    const action = getControlPanelEscapeAction(photoEdit.toolMode);
    if (action === "none") return;
    event.preventDefault();
    event.stopPropagation();
    if (action === "end-pick-mode") {
      cutoutEdit.onPickCancel();
      return;
    }
    eraseFocusTargetRef.current = getEraseModeFocusTarget({ change: "exit", isKeyboardFocused: true });
    photoEdit.onToolModeChange("none");
  };

  const focusCanvasArea = useCallback(() => {
    stageWrapperRef.current?.focus({ preventScroll: true });
  }, []);

  const setStageCursor = useCallback((cursor: string) => {
    const stageContainer = stageRef.current?.container();
    if (stageContainer) {
      stageContainer.style.cursor = cursor;
    }
  }, []);

  // 캔버스 밖에서 손을 떼면 Konva에 남는 포인터 묶임을 풉니다. 남겨 두면 사라진 손잡이로 이벤트가 가서 오류가 납니다.
  // 떼는 이벤트는 Konva가 먼저 처리한 뒤에, 이동 이벤트는 Konva보다 먼저(capture) 봅니다.
  const activePointerIdsRef = useRef(new Set<number>());
  const selectionRef = useRef(selection);
  selectionRef.current = selection;
  const transformerRefs = useRef(new Map<string, Konva.Transformer>());
  const transformerRefCallbacks = useRef(new Map<string, (node: Konva.Transformer | null) => void>());
  const stickerImageRefCallbacks = useRef(new Map<string, (node: Konva.Image | null) => void>());
  const textNodeRefCallbacks = useRef(new Map<string, (node: Konva.Text | null) => void>());
  const { bindHoldRepeat } = useHoldRepeat();

  // react-konva의 Stage 내부 reconciler는 상위 컴포넌트 useEffect보다 늦게 노드를 붙일 수 있어,
  // ref 콜백과 useEffect 양쪽에서 같은 동기화 함수를 불러 Transformer가 첫 프레임부터 정확히 붙도록 보장합니다.
  // 변환 중(tr.isTransforming)이나 끌기 중(tr.isDragging)에 불필요하게 tr.nodes를 다시 설정하면
  // Konva 앵커 기준이 깨져 배율이 폭주하거나 프레임마다 스래싱이 생기므로 건너뜁니다.
  const syncStickerTransformer = useCallback((stickerId: string) => {
    const tr = (transformerRefs.current.get(`sticker:${stickerId}`)
      ?? stageRef.current?.findOne(`#transformer-${stickerId}`)) as Konva.Transformer | null | undefined;
    if (!tr) return;

    const node = stickerImageRefs.current[stickerId];
    if (selectionRef.current === stickerId && node && node.getStage()) {
      if (tr.isTransforming()) return;
      if (tr.nodes()[0] !== node || tr.nodes().length !== 1) {
        tr.nodes([node]);
      } else if (tr.isDragging() || node.isDragging()) {
        return;
      } else {
        tr.forceUpdate();
      }
    } else if (tr.nodes().length > 0) {
      if (tr.isTransforming()) {
        tr.stopTransform();
      }
      tr.nodes([]);
    }
    tr.getLayer()?.batchDraw();
  }, []);

  const syncTextTransformer = useCallback((textId: string) => {
    const tr = (transformerRefs.current.get(`text:${textId}`)
      ?? stageRef.current?.findOne(`#transformer-text-${textId}`)) as Konva.Transformer | null | undefined;
    if (!tr) return;

    const node = textNodeRefs.current[textId];
    if (selectionRef.current === textId && node && node.getStage()) {
      if (tr.isTransforming()) return;
      if (tr.nodes()[0] !== node || tr.nodes().length !== 1) {
        tr.nodes([node]);
      } else if (tr.isDragging() || node.isDragging()) {
        return;
      } else {
        tr.forceUpdate();
      }
    } else if (tr.nodes().length > 0) {
      if (tr.isTransforming()) {
        tr.stopTransform();
      }
      tr.nodes([]);
    }
    tr.getLayer()?.batchDraw();
  }, []);

  const getStickerImageRef = useCallback((stickerId: string) => {
    let callback = stickerImageRefCallbacks.current.get(stickerId);
    if (!callback) {
      callback = (node: Konva.Image | null) => {
        if (node) {
          stickerImageRefs.current[stickerId] = node;
          stickerImageRefCallbacks.current.set(stickerId, callback!);
        } else {
          delete stickerImageRefs.current[stickerId];
        }
        syncStickerTransformer(stickerId);
      };
      stickerImageRefCallbacks.current.set(stickerId, callback);
    }
    return callback;
  }, [syncStickerTransformer]);

  const getTextNodeRef = useCallback((textId: string) => {
    let callback = textNodeRefCallbacks.current.get(textId);
    if (!callback) {
      callback = (node: Konva.Text | null) => {
        if (node) {
          textNodeRefs.current[textId] = node;
          textNodeRefCallbacks.current.set(textId, callback!);
        } else {
          delete textNodeRefs.current[textId];
        }
        syncTextTransformer(textId);
      };
      textNodeRefCallbacks.current.set(textId, callback);
    }
    return callback;
  }, [syncTextTransformer]);

  const getTransformerRef = useCallback((key: string) => {
    let callback = transformerRefCallbacks.current.get(key);
    if (!callback) {
      callback = (node: Konva.Transformer | null) => {
        if (node) {
          guardTransformerAnchors(node);
          transformerRefs.current.set(key, node);
          transformerRefCallbacks.current.set(key, callback!);
          if (key.startsWith("sticker:")) {
            syncStickerTransformer(key.slice("sticker:".length));
          } else if (key.startsWith("text:")) {
            syncTextTransformer(key.slice("text:".length));
          }
          return;
        }
        const previous = transformerRefs.current.get(key);
        if (previous) {
          cleanupTransformer(previous, activePointerIdsRef.current, stageRef.current);
          transformerRefs.current.delete(key);
        }
      };
      transformerRefCallbacks.current.set(key, callback);
    }
    return callback;
  }, [syncStickerTransformer, syncTextTransformer]);

  useEffect(() => {
    const transformers = transformerRefs.current;
    const pointerIds = activePointerIdsRef.current;
    return () => {
      const stage = stageRef.current;
      transformers.forEach((transformer) => cleanupTransformer(transformer, pointerIds, stage));
      transformers.clear();
    };
  }, []);

  useEffect(() => {
    const trackDownPointers = (event: PointerEvent | TouchEvent) => {
      if ("pointerId" in event) {
        activePointerIdsRef.current.add(event.pointerId);
      } else {
        Array.from(event.changedTouches, (touch) => activePointerIdsRef.current.add(touch.identifier));
      }
    };
    const releaseFreedCaptures = (event: PointerEvent | MouseEvent | TouchEvent) => {
      const stage = stageRef.current;
      const freedIds = getFreedPointerIds(event);
      freedIds.forEach((pointerId) => {
        activePointerIdsRef.current.delete(pointerId);
        stage?.releaseCapture(pointerId);
      });
    };
    const releaseAllActivePointers = () => {
      const stage = stageRef.current;
      const pointerIds = new Set<number>([KONVA_MOUSE_POINTER_ID, ...activePointerIdsRef.current]);
      activePointerIdsRef.current.clear();
      pointerIds.forEach((pointerId) => {
        stage?.releaseCapture(pointerId);
      });
    };
    const downEvents = ["pointerdown", "touchstart"] as const;
    const releaseEvents = ["pointerup", "pointercancel", "mouseup", "touchend", "touchcancel"] as const;
    const moveEvents = ["pointermove", "mousemove"] as const;
    const resetEvents = ["blur", "contextmenu"] as const;
    downEvents.forEach((eventType) => window.addEventListener(eventType, trackDownPointers, true));
    releaseEvents.forEach((eventType) => window.addEventListener(eventType, releaseFreedCaptures));
    moveEvents.forEach((eventType) => window.addEventListener(eventType, releaseFreedCaptures, true));
    resetEvents.forEach((eventType) => window.addEventListener(eventType, releaseAllActivePointers));
    return () => {
      downEvents.forEach((eventType) => window.removeEventListener(eventType, trackDownPointers, true));
      releaseEvents.forEach((eventType) => window.removeEventListener(eventType, releaseFreedCaptures));
      moveEvents.forEach((eventType) => window.removeEventListener(eventType, releaseFreedCaptures, true));
      resetEvents.forEach((eventType) => window.removeEventListener(eventType, releaseAllActivePointers));
    };
  }, []);

  // 지우기 모드에 키보드로 들어가고 나올 때, 다음 그리기 뒤 한 번만 포커스를 옮깁니다(설계 8.3, src/ui/EditorPanel.tsx 201-208 본보기).
  useLayoutEffect(() => {
    const focusTarget = eraseFocusTargetRef.current;
    if (focusTarget === "none") return;
    eraseFocusTargetRef.current = "none";
    if (focusTarget === "erase-done") eraseDoneButtonRef.current?.focus();
    else eraseStartButtonRef.current?.focus();
  });

  // 오버레이가 사라질 때는 onMouseLeave가 오지 않으므로, 모드가 끝나면 십자 커서를 되돌립니다(설계 8.4).
  useEffect(() => {
    if (photoEdit.toolMode !== "erase-photo") return;
    return () => setStageCursor("default");
  }, [photoEdit.toolMode, setStageCursor]);

  // 지우기 모드에서는 Stage 경계 안(오버레이, 칸 여백, 다른 칸)의 휠과 두 손가락 핀치가 사진 크기를 바꾸지 않게 합니다(SP-2).
  // Konva 이벤트는 대상 → 부모 순이라 Stage onWheel로는 사진 처리보다 늦습니다. 감싸개에서 capture 단계로 먼저 막습니다.
  useEffect(() => {
    const stageWrapper = stageWrapperRef.current;
    if (!stageWrapper || !isPhotoEraseMode) return;
    const blockStageGesture = (event: Event) => {
      if (event.type !== "wheel" && (event as TouchEvent).touches.length < 2) return;
      event.preventDefault();
      event.stopPropagation();
    };
    const listenerOptions = { capture: true, passive: false };
    stageWrapper.addEventListener("wheel", blockStageGesture, listenerOptions);
    stageWrapper.addEventListener("touchstart", blockStageGesture, listenerOptions);
    stageWrapper.addEventListener("touchmove", blockStageGesture, listenerOptions);
    return () => {
      stageWrapper.removeEventListener("wheel", blockStageGesture, { capture: true });
      stageWrapper.removeEventListener("touchstart", blockStageGesture, { capture: true });
      stageWrapper.removeEventListener("touchmove", blockStageGesture, { capture: true });
    };
  }, [isPhotoEraseMode]);

  // 모드에서 거는 제어판 최소 폭이 지금 쓸 수 있는 폭을 넘지 않게, 창 크기가 바뀔 때마다 다시 잽니다(보정표 D-6).
  useEffect(() => {
    if (!isPhotoEraseMode) return;
    const measurePanelAvailableWidth = () => {
      const panelParent = controlPanelRef.current?.parentElement;
      setErasePanelAvailableWidth(panelParent ? panelParent.clientWidth : null);
    };
    measurePanelAvailableWidth();
    window.addEventListener("resize", measurePanelAvailableWidth);
    return () => {
      window.removeEventListener("resize", measurePanelAvailableWidth);
      setErasePanelAvailableWidth(null); // 다음 진입의 첫 그리기가 지난 값을 쓰지 않게 비웁니다.
    };
  }, [isPhotoEraseMode]);

  const selectImage = useCallback((imageId: string, slotId: string) => {
    if (selection === imageId && selectedSlot === slotId) {
      focusCanvasArea();
      return;
    }
    onSelect?.(imageId);
    onSlotSelect?.(slotId);
    focusCanvasArea();
  }, [focusCanvasArea, onSelect, onSlotSelect, selectedSlot, selection]);

  const selectSticker = useCallback((stickerId: string) => {
    if (selection === stickerId) {
      onReselect?.(stickerId);
      focusCanvasArea();
      return;
    }
    onSelect?.(stickerId);
    focusCanvasArea();
  }, [focusCanvasArea, onReselect, onSelect, selection]);

  const selectText = useCallback((textId: string) => {
    if (selection === textId) {
      onReselect?.(textId);
      focusCanvasArea();
      return;
    }
    onSelect?.(textId);
    focusCanvasArea();
  }, [focusCanvasArea, onReselect, onSelect, selection]);

  const clearCanvasSelection = useCallback(() => {
    onSelect?.(null);
    onSlotSelect?.(null);
    setStageCursor("default");
  }, [onSelect, onSlotSelect, setStageCursor]);

  const handleStagePointerDown = useCallback((e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (e.target === e.target.getStage()) {
      focusCanvasArea();
      clearCanvasSelection();
    }
  }, [clearCanvasSelection, focusCanvasArea]);

  const getImageDisplayContext = useCallback((image: Pick<UserImage, "id" | "slotId">) => {
    if (!selectedLayout) return null;

    const slot = selectedLayout.slots.find((item) => item.id === image.slotId);
    if (!slot) return null;

    const loadedEntry = loadedImages.get(image.id);
    const currentUrl = userImageUrlsRef.current.get(image.id);
    if (!loadedEntry || !currentUrl || loadedEntry.url !== currentUrl || !(loadedEntry.image instanceof HTMLImageElement)) return null;
    const loadedImage = loadedEntry.image;

    return {
      slot,
      displaySize: getFittedImageSize(
        selectedLayout.photoFit,
        loadedImage.width,
        loadedImage.height,
        slot.width,
        slot.height,
      ),
    };
  }, [selectedLayout, loadedImages]);

  // 텍스트 세로 배치 유틸리티 함수
  const formatVerticalText = (text: string, isVertical: boolean): string => {
    // 세로 배치일 때 기존 줄바꿈은 무시하거나 적절히 처리할 수 있지만, 여기서는 단순 문자 단위 분리
    return isVertical ? text.replace(/\n/g, ' ').split('').join('\n') : text;
  };

  // 팔레트 미리보기 상태 (항상 동일 훅 순서 유지를 위해 상단으로 이동)
  const [palettePreview, setPalettePreview] = useState<{
    visible: boolean;
    x: number;
    y: number;
    color: string;
  }>({ visible: false, x: 0, y: 0, color: '#FFFFFF' });

  // 프레임 이미지 로드 (캐시 우회 및 오류 처리)
  useEffect(() => {
    if (selectedLayout) {
      let cancelled = false;
      const layoutId = selectedLayout.id;
      const sources = selectedLayout.overlay.sources;
      const paintsOverlayColor = selectedLayout.overlay.paintsFrameColor;
      let currentSourceIndex = 0;

      const tryLoad = () => {
        if (cancelled) return;

        const source = sources[currentSourceIndex];
        if (!source) {
          console.warn(`[CanvasStage] 프레임 이미지를 불러오지 못했습니다: ${layoutId}`);
          setFrameLoad({ layoutId, image: null });
          return;
        }

        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (!cancelled) {
            setFrameLoad({ layoutId, image: img });
          }
        };
        img.onerror = () => {
          currentSourceIndex += 1;
          tryLoad();
        };

        // 달력 오버레이(0.4–2.3MB)는 캐시를 그대로 써서 전송량을 줄입니다. 장을 고를 때 미리 받은 그림을 다시 씁니다.
        img.src = paintsOverlayColor ? `${source}${source.includes("?") ? "&" : "?"}t=${Date.now()}` : source;
      };

      setFrameLoad(null);
      tryLoad();

      return () => {
        cancelled = true;
      };
    } else {
      setFrameLoad(null);
    }
  }, [selectedLayout?.id, selectedLayout?.overlay.sources]);

  // 헥사 색상 -> RGB 변환
  const hexToRgb = (hex: string): { r: number; g: number; b: number } | null => {
    const s = hex.replace('#', '');
    if (s.length === 3) {
      const r = parseInt(s[0] + s[0], 16);
      const g = parseInt(s[1] + s[1], 16);
      const b = parseInt(s[2] + s[2], 16);
      return { r, g, b };
    }
    if (s.length === 6) {
      const r = parseInt(s.slice(0, 2), 16);
      const g = parseInt(s.slice(2, 4), 16);
      const b = parseInt(s.slice(4, 6), 16);
      return { r, g, b };
    }
    return null;
  };

  // 프레임 이미지의 흰색 영역을 선택된 색으로 치환(칠하지 않는 틀은 원본 그대로)
  const paintsFrameColor = selectedLayout?.overlay.paintsFrameColor ?? false;
  useEffect(() => {
    if (!frameImage) {
      setProcessedFrame(null);
      return;
    }
    // 색이 없거나 처리할 수 없으면 원본을 그리지만, 처리를 마친 것으로 기록해 저장이 기다리지 않게 합니다.
    const useOriginalFrame = () => setProcessedFrame({ image: frameImage, color: frameColor, canvas: null });
    if (!frameColor || !paintsFrameColor) {
      useOriginalFrame();
      return;
    }

    const rgb = hexToRgb(frameColor);
    if (!rgb) {
      useOriginalFrame();
      return;
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      useOriginalFrame();
      return;
    }

    // 원본 이미지 크기 기준으로 처리
    const w = frameImage.naturalWidth || frameImage.width;
    const h = frameImage.naturalHeight || frameImage.height;
    canvas.width = w;
    canvas.height = h;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(frameImage, 0, 0, w, h);

    try {
      const imageData = ctx.getImageData(0, 0, w, h);
      const data = imageData.data;
      // 임계값: 거의 흰색(밝은 영역)만 치환
      const whiteThreshold = 245; // 0~255
      const alphaThreshold = 10;  // 투명 픽셀은 무시

      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const a = data[i + 3];
        if (a > alphaThreshold && r >= whiteThreshold && g >= whiteThreshold && b >= whiteThreshold) {
          data[i] = rgb.r;
          data[i + 1] = rgb.g;
          data[i + 2] = rgb.b;
          // alpha는 유지
        }
      }

      ctx.putImageData(imageData, 0, 0);
      setProcessedFrame({ image: frameImage, color: frameColor, canvas });
    } catch {
      // CORS 또는 다른 이유로 접근 실패 시 원본 사용
      useOriginalFrame();
    }
  }, [frameImage, frameColor, paintsFrameColor]);

  // 사용자 이미지 로드
  useEffect(() => {
    const activeImageUrls = new Map(userImages.map((userImage) => [userImage.id, userImage.url] as const));

    // 지금 문서에 없거나 URL이 바뀐 진행 중 로드만 버린다. 아직 활성인 다른 사진의 로드는 그대로 둔다.
    pendingImageLoadsRef.current.forEach((pendingLoad, imageId) => {
      if (activeImageUrls.get(imageId) === pendingLoad.url) return;
      pendingLoad.image.onload = null;
      pendingLoad.image.onerror = null;
      pendingImageLoadsRef.current.delete(imageId);
    });

    setLoadedImages((previous) => {
      let hasStale = false;
      const next = new Map(previous);
      next.forEach((loadedEntry, imageId) => {
        if (activeImageUrls.get(imageId) !== loadedEntry.url) {
          next.delete(imageId);
          hasStale = true;
        }
      });
      return hasStale ? next : previous;
    });

    userImages.forEach((userImage) => {
      if (loadedImages.get(userImage.id)?.url === userImage.url) return;
      if (pendingImageLoadsRef.current.get(userImage.id)?.url === userImage.url) return;

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        pendingImageLoadsRef.current.delete(userImage.id);
        if (!isCurrentPhotoLoad(userImage.id, userImage.url, userImageUrlsRef.current)) return;
        setLoadedImages((previous) => new Map(previous).set(userImage.id, { url: userImage.url, image: img }));
      };
      img.onerror = () => {
        pendingImageLoadsRef.current.delete(userImage.id);
        if (!isCurrentPhotoLoad(userImage.id, userImage.url, userImageUrlsRef.current)) return;
        console.error(`Failed to load image: ${userImage.id}`);
        // 로딩 실패한 이미지도 Map에 null로 추가하여 무한 재시도 방지
        setLoadedImages((previous) => new Map(previous).set(userImage.id, { url: userImage.url, image: null }));
      };
      pendingImageLoadsRef.current.set(userImage.id, { url: userImage.url, image: img });
      img.src = userImage.url;
    });
  }, [userImages]);

  useEffect(() => () => {
    pendingImageLoadsRef.current.forEach((pendingLoad) => {
      pendingLoad.image.onload = null;
      pendingLoad.image.onerror = null;
    });
    pendingImageLoadsRef.current.clear();
  }, []);

  const basePhotoImagesState = getPhotoImagesState(userImages, loadedImages);
  const photoImagesState: PhotoImagesState = basePhotoImagesState.kind === "failed"
    ? basePhotoImagesState
    : editedPhotoRenderFailureIds.length > 0
      ? { kind: "failed", imageIds: editedPhotoRenderFailureIds }
      : basePhotoImagesState.kind === "ready" && !isEditedPhotoDisplayReady
        ? { kind: "loading" }
        : basePhotoImagesState;
  const photoImagesStateKey = photoImagesState.kind === "failed"
    ? `failed:${photoImagesState.imageIds.join(",")}`
    : photoImagesState.kind;

  useEffect(() => {
    onPhotoImagesStateChange(photoImagesState, userImages, stageRef.current);
  }, [onPhotoImagesStateChange, photoImagesStateKey, userImages]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const activeStickerIds = new Set(stickers.map((sticker) => sticker.id));

    Object.keys(stickerImageRefs.current).forEach((stickerId) => {
      if (!activeStickerIds.has(stickerId)) {
        delete stickerImageRefs.current[stickerId];
      }
    });
    Array.from(stickerImageRefCallbacks.current.keys()).forEach((stickerId) => {
      if (!activeStickerIds.has(stickerId)) {
        stickerImageRefCallbacks.current.delete(stickerId);
      }
    });
    Array.from(transformerRefCallbacks.current.keys()).forEach((key) => {
      if (key.startsWith("sticker:") && !activeStickerIds.has(key.slice("sticker:".length))) {
        transformerRefCallbacks.current.delete(key);
      }
    });

    setLoadedStickerImages((prev) => {
      const next = new Map<string, { src: string; image: HTMLImageElement | null }>();
      prev.forEach((entry, stickerId) => {
        if (activeStickerIds.has(stickerId)) {
          next.set(stickerId, entry);
        }
      });
      return next;
    });

    setFailedStickerSources((prev) => {
      const next = new Map(Array.from(prev).filter(([stickerId]) => activeStickerIds.has(stickerId)));
      return next.size === prev.size ? prev : next;
    });

    Array.from(stickerLoadSourcesRef.current.keys()).forEach((stickerId) => {
      if (!activeStickerIds.has(stickerId)) {
        stickerLoadSourcesRef.current.delete(stickerId);
        stickerLoadTokensRef.current.delete(stickerId);
      }
    });

    if (stickerReloadRequest && handledStickerReloadNonceRef.current !== stickerReloadRequest.nonce) {
      handledStickerReloadNonceRef.current = stickerReloadRequest.nonce;
      stickerLoadSourcesRef.current.delete(stickerReloadRequest.stickerId);
    }

    stickers.forEach((sticker) => {
      if (stickerLoadSourcesRef.current.get(sticker.id) === sticker.src) {
        return;
      }

      const loadToken = ++nextStickerLoadTokenRef.current;
      stickerLoadSourcesRef.current.set(sticker.id, sticker.src);
      stickerLoadTokensRef.current.set(sticker.id, loadToken);
      setFailedStickerSources((prev) => {
        if (!prev.has(sticker.id)) return prev;
        const next = new Map(prev);
        next.delete(sticker.id);
        return next;
      });
      const candidates = getStickerAssetCandidates(sticker.src);
      let candidateIndex = 0;

      const tryLoadStickerImage = () => {
        const candidateSrc = candidates[candidateIndex];
        if (!candidateSrc) {
          if (stickerLoadTokensRef.current.get(sticker.id) !== loadToken) return;
          setLoadedStickerImages((prev) => new Map(prev).set(sticker.id, { src: sticker.src, image: null }));
          setFailedStickerSources((prev) => new Map(prev).set(sticker.id, sticker.src));
          return;
        }

        const image = new window.Image();
        image.crossOrigin = "anonymous";
        image.onload = () => {
          if (stickerLoadTokensRef.current.get(sticker.id) !== loadToken) return;
          setLoadedStickerImages((prev) => new Map(prev).set(sticker.id, { src: sticker.src, image }));
        };
        image.onerror = () => {
          if (stickerLoadTokensRef.current.get(sticker.id) !== loadToken) return;
          candidateIndex += 1;
          tryLoadStickerImage();
        };
        image.src = candidateSrc;
      };

      tryLoadStickerImage();
    });
  }, [stickers, stickerReloadRequest]);

  useEffect(() => {
    onFailedStickerIdsChange?.(new Set(failedStickerSources.keys()));
  }, [failedStickerSources, onFailedStickerIdsChange]);

  const cutoutImagesState = getCutoutImagesState(stickers
    .filter((sticker) => sticker.cutout)
    .map((sticker) => ({
      id: sticker.id,
      src: sticker.src,
      loadedSrc: loadedStickerImages.get(sticker.id)?.image?.src ?? null,
      failedSrc: failedStickerSources.get(sticker.id) ?? null,
    })));
  const cutoutImagesStateKey = cutoutImagesState.kind === "failed"
    ? `failed:${cutoutImagesState.stickerIds.join(",")}`
    : cutoutImagesState.kind;
  useEffect(() => {
    onCutoutImagesStateChange(cutoutImagesState, stageRef.current);
  }, [cutoutImagesStateKey, stickers]);

  // 프레임 이미지·색 처리와 일반 스티커(누끼가 아닌 것)가 그려질 준비가 됐는지 같은 방식으로 보고합니다(UX4-2).
  const frameLoadStatus: FrameLoad = !selectedLayout
    ? "none"
    : !isFrameLoadCurrent
      ? "loading"
      : frameLoad.image === null
        ? "failed"
        : "loaded";
  const decorImagesState = getDecorImagesState({
    frameLoad: frameLoadStatus,
    isFrameColorApplied: isFrameColorApplied(processedFrame, frameImage, frameColor),
    stickers: stickers
      .filter((sticker) => !sticker.cutout)
      .map((sticker) => {
        const loadedEntry = loadedStickerImages.get(sticker.id);
        return {
          isLoaded: Boolean(loadedEntry?.image && loadedEntry.src === sticker.src),
          isFailed: failedStickerSources.get(sticker.id) === sticker.src,
        };
      }),
  });
  const decorImagesStateKey = decorImagesState.kind === "ready"
    ? `ready:${decorImagesState.failedStickerCount}`
    : decorImagesState.kind;
  useEffect(() => {
    onDecorImagesStateChange(decorImagesState, stageRef.current);
  }, [decorImagesStateKey]);

  useEffect(() => {
    stickers.forEach((sticker) => {
      const node = stickerImageRefs.current[sticker.id];
      if (!node) return;

      if (sticker.tintColor) {
        node.cache();
      } else {
        node.clearCache();
      }
      node.getLayer()?.batchDraw();
    });
  }, [loadedStickerImages, stickers]);

  useEffect(() => {
    stickers.forEach((sticker) => {
      syncStickerTransformer(sticker.id);
    });
  }, [exportMode, loadedStickerImages, photoEdit.toolMode, selection, stickers, syncStickerTransformer]);

  useEffect(() => {
    const activeTextIds = new Set(texts.map((textItem) => textItem.id));
    Object.keys(textNodeRefs.current).forEach((textId) => {
      if (!activeTextIds.has(textId)) {
        delete textNodeRefs.current[textId];
      }
    });
    Array.from(textNodeRefCallbacks.current.keys()).forEach((textId) => {
      if (!activeTextIds.has(textId)) {
        textNodeRefCallbacks.current.delete(textId);
      }
    });
    Array.from(transformerRefCallbacks.current.keys()).forEach((key) => {
      if (key.startsWith("text:") && !activeTextIds.has(key.slice("text:".length))) {
        transformerRefCallbacks.current.delete(key);
      }
    });
  }, [texts]);

  useEffect(() => {
    texts.forEach((textItem) => {
      syncTextTransformer(textItem.id);
    });
  }, [exportMode, selection, syncTextTransformer, texts]); // 저장이 끝나 Transformer가 새로 생겨도 다시 붙입니다

  // 드래그 앤 드롭 핸들러
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();

    // 스티커를 먼저 봅니다. 브라우저가 스티커 그림을 파일로도 넘기면 칸 사진이 바뀌기 때문입니다.
    const stickerKey = e.dataTransfer.getData(STICKER_DRAG_TYPE);
    if (stickerKey) {
      const stickerSrc = findStickerSrc(stickerKey); // 목록에 없는 값이면 아무것도 붙이지 않습니다
      const stageRect = stageRef.current?.container().getBoundingClientRect();
      if (stickerSrc && stageRect) {
        onStickerDrop?.(stickerSrc, getCanvasDropPoint({ clientX: e.clientX, clientY: e.clientY, stageRect, stageView }));
      }
      setDraggedSlotId(null);
      currentSlotIdRef.current = null;
      return;
    }

    if (!onImageUpload) return;

    const files = Array.from(e.dataTransfer.files);
    const imageFile = files.find((file) => file.type.startsWith('image/') || isUnsupportedRawImageFile(file));
    const slotId = currentSlotIdRef.current;

    if (imageFile && slotId) {
      onImageUpload(imageFile, slotId);
    }

    setDraggedSlotId(null);
    currentSlotIdRef.current = null;
  };

  // 슬롯 클릭 핸들러 (선택 상태 변경 및 파일 선택)
  const handleSlotClick = (slotId: string) => {
    // 슬롯 선택 상태 업데이트
    onSelect?.(null);
    onSlotSelect?.(slotId);
    focusCanvasArea();

    setDraggedSlotId(slotId);
    requestPhotoForSlot(slotId);
  };

  const requestPhotoForSlot = (slotId: string) => {
    currentSlotIdRef.current = slotId; // ref에도 저장

    if (onRequestImageImport?.(slotId)) {
      return;
    }

    // 모바일/Safari에서도 사용자 제스처 내에서 동작하도록 즉시 트리거
    fileInputRef.current?.click();
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];

    const slotId = currentSlotIdRef.current; // ref에서 가져오기

    if (file && slotId && onImageUpload) {
      onImageUpload(file, slotId);
    }

    setDraggedSlotId(null);
    currentSlotIdRef.current = null; // ref 초기화
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleMultiFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length > 0 && onBatchImageUpload) {
      onBatchImageUpload(files);
    }
    if (multiFileInputRef.current) {
      multiFileInputRef.current.value = '';
    }
  };

  // 자리 바꾸기: 고른 사진을 둔 채 다음에 누르는 칸과 사진을 맞바꿉니다. 다른 것을 고르거나 저장·지우기로 넘어가거나,
  // 창이 뜨거나 되돌리면(swapEndKey가 바뀌면) 저절로 끝납니다.
  const [swapStart, setSwapStart] = useState<{ imageId: string; endKey: string } | null>(null);
  const isSwapStartedByKeyboardRef = useRef(false);
  const isSwapCanceledByKeyboardRef = useRef(false);
  const swapButtonRef = useRef<HTMLButtonElement | null>(null);
  const firstSwapTargetRef = useRef<HTMLButtonElement | null>(null);
  const isSwapContinuing = !exportMode && photoEdit.toolMode === 'none' && swapStart !== null && swapStart.endKey === swapEndKey;
  const swapImage = isSwapContinuing && selectedImage?.id === swapStart.imageId ? selectedImage : null;
  const isSwapMode = swapImage !== null;
  const swapSlots = selectedLayout && swapImage ? selectedLayout.slots : [];
  const firstSwapTargetId = swapSlots.find((slot) => slot.id !== swapImage?.slotId)?.id;
  useLayoutEffect(() => {
    if (!isSwapMode) {
      // 목록 아래쪽에서 Esc로 취소하면 초점이 돌아간 버튼이 휴대폰의 붙박이 캔버스 뒤에 있을 수 있어, 목록이 접힌 뒤 보이게 굴립니다.
      if (isSwapCanceledByKeyboardRef.current) swapButtonRef.current?.scrollIntoView({ block: 'nearest' });
      isSwapCanceledByKeyboardRef.current = false;
      return;
    }
    if (isSwapStartedByKeyboardRef.current) firstSwapTargetRef.current?.focus({ preventScroll: true });
    // 포커스가 어디에 있든 Esc로 취소합니다. 다른 Esc 동작(고르기 풀기 등)보다 먼저 받습니다.
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      isSwapCanceledByKeyboardRef.current = true;
      setSwapStart(null);
      swapButtonRef.current?.focus({ preventScroll: true });
    };
    // 메뉴·시트·색 고르기·되돌리기처럼 다른 버튼을 누르면 자리 바꾸기를 끝냅니다.
    const endOnOtherControl = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || event.target.closest('[data-swap-control]')) return;
      if (event.target.closest('button, [role="button"], a, input, select, textarea')) setSwapStart(null);
    };
    window.addEventListener('keydown', cancelOnEscape, true);
    window.addEventListener('click', endOnOtherControl, true);
    return () => {
      window.removeEventListener('keydown', cancelOnEscape, true);
      window.removeEventListener('click', endOnOtherControl, true);
      setSwapStart(null);
      // 누르고 있던 칸 버튼이 함께 사라졌으면(Ctrl+Z 등) 키보드 손님이 자리를 잃지 않게 합니다.
      if (document.activeElement === document.body) (swapButtonRef.current ?? stageWrapperRef.current)?.focus({ preventScroll: true });
    };
  }, [isSwapMode]);
  const handleSwapStart = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (!selectedImage) return;
    isSwapStartedByKeyboardRef.current = event.detail === 0;
    setIsCompareHintShown(false); // 같은 자리에 뜨는 비교 안내와 겹치지 않게 합니다
    setSwapStart({ imageId: selectedImage.id, endKey: swapEndKey });
  };
  const handleSwapTargetClick = (targetSlotId: string) => {
    if (!swapImage) return;
    setSwapStart(null);
    setDraggedSlotId(null); // Boothy에서 넣은 사진은 처음 누른 칸의 파란 표시가 남아 있습니다
    focusCanvasArea();
    const changes = getPhotoSlotChanges({
      images: userImages,
      imageId: swapImage.id,
      targetSlotId,
      getFitInSlot: (image, slotId) => getImageDisplayContext({ id: image.id, slotId }),
    });
    if (changes.length > 0) onPhotoSwap?.(changes);
  };

  // 이미지 변형 핸들러
  const handleImageTransform = (
    imageId: string,
    newAttrs: { x?: number; y?: number; scaleX?: number; scaleY?: number; rotation?: number }
  ) => {
    if (!onImageTransform) return;
    const payload: Partial<UserImage> = {};
    if (typeof newAttrs.x === 'number' && Number.isFinite(newAttrs.x)) payload.x = newAttrs.x;
    if (typeof newAttrs.y === 'number' && Number.isFinite(newAttrs.y)) payload.y = newAttrs.y;
    if (typeof newAttrs.scaleX === 'number' && Number.isFinite(newAttrs.scaleX)) payload.scaleX = newAttrs.scaleX;
    if (typeof newAttrs.scaleY === 'number' && Number.isFinite(newAttrs.scaleY)) payload.scaleY = newAttrs.scaleY;
    if (typeof newAttrs.rotation === 'number' && Number.isFinite(newAttrs.rotation)) payload.rotation = newAttrs.rotation;
    // 변경이 없으면 호출 생략
    if (Object.keys(payload).length === 0) return;
    onImageTransform(imageId, payload);
  };

  const handleCanvasKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    // 자리를 바꾸는 동안 Tab은 칸 버튼 사이를 옮기고, Delete로 고른 사진이 빠지지 않습니다.
    if (exportMode || showCustomPalette || !selectedLayout || isSwapMode) return;

    const target = e.target as HTMLElement | null;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      target?.isContentEditable
    ) {
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      const escapeAction = getCanvasEscapeAction(photoEdit.toolMode);
      if (escapeAction === "end-erase-mode") {
        photoEdit.onToolModeChange("none");
        return;
      }
      if (escapeAction === "end-pick-mode") {
        cutoutEdit.onPickCancel();
        return;
      }
      onSelect?.(null);
      onSlotSelect?.(null);
      return;
    }

    if (photoEdit.toolMode !== "none") return;

    if (e.key === "Tab") {
      const slotOrder = selectedLayout.slots.map((slot) => slot.id);
      const direction = e.shiftKey ? -1 : 1;
      // 마지막 사진(뒤로는 첫 사진)이면 preventDefault 없이 넘겨서 브라우저가 다음 요소로 포커스를 옮기게 합니다.
      if (isTabLeavingImages({ selection, selectedSlot, slotOrder, userImages, direction })) return;
      const nextSelection = getNextImageSelection({ selection, selectedSlot, slotOrder, userImages, direction });

      if (nextSelection) {
        e.preventDefault();
        selectImage(nextSelection.imageId, nextSelection.slotId);
      }
      return;
    }

    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      if (selectedText) {
        onTextDelete?.(selectedText.id);
        return;
      }
      if (selectedSticker) {
        onStickerDelete?.(selectedSticker.id);
        return;
      }
      if (!selectedImage) return;
      onImageDelete?.(selectedImage.id);
      return;
    }

    if (!selectedImage && !selectedSticker && !selectedText) return;

    if (e.key === "+" || e.key === "=" || e.key === "-" || e.key === "_") {
      e.preventDefault();
      const scaleFactor = (e.key === "-" || e.key === "_") ? 1 / KEYBOARD_SCALE_FACTOR : KEYBOARD_SCALE_FACTOR;
      if (selectedText) {
        const dimensions = getTextDimensions(
          selectedText.text,
          selectedText.fontSize,
          selectedText.fontFamily,
          selectedText.isBold,
          selectedText.isItalic,
          selectedText.isVertical,
        );
        const renderedWidth = selectedText.isVertical ? dimensions.width : selectedText.boxWidth;
        const nextScaleState = getNextTextTransformState(
          { boxWidth: renderedWidth, fontSize: selectedText.fontSize },
          {
            x: selectedText.x,
            y: selectedText.y,
            rotation: selectedText.rotation,
            width: renderedWidth,
            scaleX: scaleFactor,
            scaleY: scaleFactor,
          },
        );
        onTextUpdate?.(selectedText.id, {
          boxWidth: nextScaleState.boxWidth,
          fontSize: nextScaleState.fontSize,
        });
        return;
      }
      if (selectedSticker) {
        onStickerUpdate?.(selectedSticker.id, getCenterScaledTransform({
          item: selectedSticker,
          size: { width: selectedSticker.width, height: selectedSticker.height },
          scaleFactor,
          canvasSize: { width: selectedLayout.canvasWidth, height: selectedLayout.canvasHeight },
        }));
        return;
      }
      if (!selectedImage) return;
      handleImageTransform(selectedImage.id, getScaledTransform({
        image: selectedImage,
        scaleFactor,
      }));
      return;
    }

    if (e.key.toLowerCase() === "r") {
      e.preventDefault();
      const deltaDegrees = e.shiftKey ? -KEYBOARD_ROTATE_STEP : KEYBOARD_ROTATE_STEP;
      if (selectedText) {
        onTextUpdate?.(selectedText.id, { rotation: selectedText.rotation + deltaDegrees });
        return;
      }
      if (selectedSticker) {
        onStickerUpdate?.(selectedSticker.id, getCenterRotatedTransform({
          image: selectedSticker,
          displaySize: { width: selectedSticker.width, height: selectedSticker.height },
          deltaDegrees,
        }));
        return;
      }
      if (!selectedImage) return;
      const context = getImageDisplayContext(selectedImage);
      if (!context) return;
      handleImageTransform(selectedImage.id, getCenterRotatedTransform({
        image: selectedImage,
        displaySize: context.displaySize,
        deltaDegrees,
      }));
      return;
    }

    const movementByKey: Record<string, { x: number; y: number }> = {
      ArrowUp: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 },
      ArrowLeft: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 },
    };

    const movement = movementByKey[e.key];
    if (!movement) return;

    e.preventDefault();
    const step = e.shiftKey ? KEYBOARD_MOVE_FAST_STEP : KEYBOARD_MOVE_STEP;
    const delta = {
      x: movement.x * step,
      y: movement.y * step,
    };

    if (selectedText) {
      onTextUpdate?.(selectedText.id, getNudgedPosition({
        x: selectedText.x,
        y: selectedText.y,
        delta,
      }));
      return;
    }

    if (selectedSticker) {
      onStickerUpdate?.(selectedSticker.id, getNudgedPosition({
        x: selectedSticker.x,
        y: selectedSticker.y,
        delta,
      }));
      return;
    }

    if (!selectedImage) return;
    const context = getImageDisplayContext(selectedImage);
    if (!context) return;

    handleImageTransform(selectedImage.id, getClampedKeyboardMove({
      image: selectedImage,
      slot: context.slot,
      displaySize: context.displaySize,
      delta,
    }));
  }, [
    exportMode,
    isSwapMode,
    selectedLayout,
    getImageDisplayContext,
    handleImageTransform,
    onImageDelete,
    onSelect,
    onSlotSelect,
    onTextDelete,
    onTextUpdate,
    onStickerDelete,
    onStickerUpdate,
    photoEdit.onToolModeChange,
    photoEdit.toolMode,
    cutoutEdit.onPickCancel,
    selectImage,
    selectedImage,
    selectedText,
    selectedSticker,
    selectedSlot,
    selection,
    showCustomPalette,
    userImages,
  ]);

  // 이미지 휠 줌 핸들러 (해당 슬롯/이미지에만 적용)
  const handleImageWheel = (
    e: Konva.KonvaEventObject<WheelEvent>,
    imageId: string,
    slot?: { x: number; y: number; width: number; height: number },
    displayWidth?: number,
    displayHeight?: number
  ) => {
    // 상위로 버블링되거나 페이지 스크롤 되지 않도록 차단
    e.evt.preventDefault();
    // Konva 이벤트 버블 차단
    (e as { cancelBubble?: boolean }).cancelBubble = true;

    const userImage = userImages.find(img => img.id === imageId);
    if (!userImage) return;

    // 휠 시 선택 동기화 (원본 PySide 동작 참고)
    onSelect?.(userImage.id);
    onSlotSelect?.(userImage.slotId);

    const scaleBy = 1.1;
    // 실제 노드 스케일을 우선 사용(상태-뷰 불일치 방지)
    let oldScale = Number.isFinite(userImage.scaleX) ? userImage.scaleX : 1;
    const deltaY = e.evt.deltaY;

    // deltaY NaN 체크
    if (isNaN(deltaY)) return;

    const newScale = deltaY > 0 ? oldScale / scaleBy : oldScale * scaleBy;

    // 스케일 제한 상한 제거 (하한만 유지하여 0 이하 방지)
    const clampedScale = Math.max(0.1, newScale);

    // 최종 NaN 체크
    if (isNaN(clampedScale)) return;

    // 스케일 적용 + 포인터 기준 위치 보정
    const nextTransform: Partial<UserImage> = { scaleX: clampedScale, scaleY: clampedScale };

    if (slot && displayWidth && displayHeight) {
      const targetNode = e.target as unknown as Konva.Node;
      // 실제 이미지 노드 찾기(배경 Rect에서 휠이 들어온 경우 대비)
      let imgNode: Konva.Image | null = null;
      if ((targetNode as Konva.Node & { className?: string }).className === 'Image') {
        imgNode = targetNode as unknown as Konva.Image;
      } else {
        const parent = (targetNode as Konva.Node & { getParent?: () => Konva.Container })?.getParent?.();
        const found = parent?.findOne('Image') as Konva.Image | undefined;
        if (found) imgNode = found;
      }
      if (!imgNode) return;

      const stage = imgNode.getStage();
      // 아래 포인터 → 캔버스 변환은 Stage 배율만 나누고 Stage 위치(stage.x/y)는 보지 않습니다.
      // Stage가 옮겨지는 사진 지우기 모드에서는 휠을 Stage 감싸개에서 먼저 막으므로 이 경로에 닿지 않습니다.
      // 휠 이벤트에서 getPointerPosition이 누락되는 경우가 있어, 이벤트 좌표로 보정
      let px: number | undefined;
      let py: number | undefined;
      if (stage && e.evt && typeof e.evt.clientX === 'number' && typeof e.evt.clientY === 'number') {
        try {
          const rect = stage.container().getBoundingClientRect();
          const stageScaleX = stage.scaleX() || 1;
          const stageScaleY = stage.scaleY() || 1;
          px = (e.evt.clientX - rect.left) / stageScaleX;
          py = (e.evt.clientY - rect.top) / stageScaleY;
        } catch {
          const pointer = stage.getPointerPosition();
          if (pointer) {
            const stageScaleX = stage.scaleX() || 1;
            const stageScaleY = stage.scaleY() || 1;
            px = pointer.x / stageScaleX;
            py = pointer.y / stageScaleY;
          }
        }
      } else if (stage) {
        const pointer = stage.getPointerPosition();
        if (pointer) {
          const stageScaleX = stage.scaleX() || 1;
          const stageScaleY = stage.scaleY() || 1;
          px = pointer.x / stageScaleX;
          py = pointer.y / stageScaleY;
        }
      }

      // 최신 노드 스케일을 기준(oldScale 보정)
      const nodeScale = Number.isFinite(imgNode.scaleX()) ? imgNode.scaleX() : oldScale;
      if (Number.isFinite(nodeScale)) oldScale = nodeScale;

      // 현재 노드 위치(무조건 유효값으로 보정)
      const imgX = Number.isFinite(imgNode.x()) ? imgNode.x() : slot.x;
      const imgY = Number.isFinite(imgNode.y()) ? imgNode.y() : slot.y;

      // 로컬 좌표(anchor): 포인터가 없으면 이미지 중앙 기준으로 고정
      const localX = px !== undefined ? (px - imgX) / oldScale : (displayWidth / 2);
      const localY = py !== undefined ? (py - imgY) / oldScale : (displayHeight / 2);

      // 새 스케일에서 포인터(또는 중앙) 고정되도록 원점 이동
      let newImgX = (px !== undefined ? px : (imgX + localX * oldScale)) - localX * clampedScale;
      let newImgY = (py !== undefined ? py : (imgY + localY * oldScale)) - localY * clampedScale;

      // 슬롯 경계로 위치 클램프 - X축과 Y축 모두 자유롭게 이동 허용
      const scaledW = displayWidth * clampedScale;
      const scaledH = displayHeight * clampedScale;

      // X축: 이미지가 슬롯 밖으로도 자유롭게 이동 허용
      const minX = slot.x - scaledW;
      const maxX = slot.x + slot.width;

      // Y축: X축과 동일하게 이미지가 슬롯 밖으로도 자유롭게 이동 허용
      const minY = slot.y - scaledH;
      const maxY = slot.y + slot.height;
      newImgX = Math.max(minX, Math.min(maxX, newImgX));
      newImgY = Math.max(minY, Math.min(maxY, newImgY));

      // 상태 저장용 상대 좌표로 변환 (항상 x/y 포함시켜 재렌더 시 튐 방지)
      const relX = newImgX - slot.x - (slot.width - displayWidth) / 2;
      const relY = newImgY - slot.y - (slot.height - displayHeight) / 2;
      if (!isNaN(relX)) nextTransform.x = relX;
      if (!isNaN(relY)) nextTransform.y = relY;
    }

    // 내부 핸들러 통해 상태 업데이트(유효 필드만 반영)
    handleImageTransform(imageId, nextTransform);
  };

  // ===== 모바일 핀치 줌 지원 =====
  const pinchRef = useRef<{
    imageId: string | null;
    initDistance: number;
    initScale: number;
    slot?: { x: number; y: number; width: number; height: number };
    displayWidth?: number;
    displayHeight?: number;
  } | null>(null);

  const getTouchDistance = (evt: TouchEvent) => {
    if (evt.touches.length < 2) return 0;
    const [t1, t2] = [evt.touches[0], evt.touches[1]];
    const dx = t1.clientX - t2.clientX;
    const dy = t1.clientY - t2.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  };

  const handleImageTouchStart = useCallback((
    e: Konva.KonvaEventObject<TouchEvent>,
    imageId: string,
    slot?: { x: number; y: number; width: number; height: number },
    displayWidth?: number,
    displayHeight?: number
  ) => {
    const userImage = userImages.find((img) => img.id === imageId);
    if (!userImage) return;

    const isSelectedImage = selection === imageId;
    if (!isSelectedImage && e.evt.touches.length < 2) {
      pinchRef.current = null;
      return;
    }

    if (!isSelectedImage) {
      selectImage(userImage.id, userImage.slotId);
    }

    if (e.evt.touches.length < 2) {
      pinchRef.current = null;
      return;
    }

    e.evt.preventDefault();
    pinchRef.current = {
      imageId,
      initDistance: getTouchDistance(e.evt),
      initScale: Number.isFinite(userImage.scaleX) ? userImage.scaleX : 1,
      slot,
      displayWidth,
      displayHeight,
    };
  }, [selectImage, selection, userImages]);

  const handleImageTouchMove = useCallback((
    e: Konva.KonvaEventObject<TouchEvent>,
    imageId: string
  ) => {
    const state = pinchRef.current;
    if (!state || state.imageId !== imageId) return;
    if (e.evt.touches.length < 2) return;
    e.evt.preventDefault();

    const newDist = getTouchDistance(e.evt);
    if (!newDist || !state.initDistance) return;
    const scaleBy = newDist / state.initDistance;
    let nextScale = state.initScale * scaleBy;
    const minScale = Math.max(0.2, 1e-3);
    const maxScale = 10;
    nextScale = Math.max(minScale, Math.min(maxScale, nextScale));

    const transform: Partial<UserImage> = { scaleX: nextScale, scaleY: nextScale };

    // 손가락 화면 좌표는 거리 비율에만 쓰고, Stage 위치(stage.x/y)를 반영한 캔버스 좌표로는 바꾸지 않습니다.
    // Stage가 옮겨지는 사진 지우기 모드에서는 두 손가락 터치를 Stage 감싸개에서 먼저 막으므로 이 경로에 닿지 않습니다.
    // 슬롯 경계 보정 (이미지 위치는 유지하되 범위를 벗어나지 않도록 클램프)
    if (state.slot && state.displayWidth && state.displayHeight) {
      const node = e.target as unknown as Konva.Node;
      const imgX = Number.isFinite(node.x()) ? node.x() : state.slot.x;
      const imgY = Number.isFinite(node.y()) ? node.y() : state.slot.y;
      const scaledW = state.displayWidth * nextScale;
      const scaledH = state.displayHeight * nextScale;
      const minX = state.slot.x - scaledW;
      const maxX = state.slot.x + state.slot.width;
      const minY = state.slot.y - scaledH;
      const maxY = state.slot.y + state.slot.height;
      const clampedX = Math.max(minX, Math.min(maxX, imgX));
      const clampedY = Math.max(minY, Math.min(maxY, imgY));
      const relX = clampedX - state.slot.x - (state.slot.width - state.displayWidth) / 2;
      const relY = clampedY - state.slot.y - (state.slot.height - state.displayHeight) / 2;
      if (!isNaN(relX)) transform.x = relX;
      if (!isNaN(relY)) transform.y = relY;
    }

    handleImageTransform(imageId, transform);
  }, [handleImageTransform]);

  const handleImageTouchEnd = (e: Konva.KonvaEventObject<TouchEvent>) => {
    if (e.evt.touches.length < 2) {
      pinchRef.current = null;
    }
  };

  useLayoutEffect(() => {
    if (!isEditLocked) return;
    const stage = stageRef.current;
    stage?.find<Konva.Transformer>("Transformer").forEach((transformer) => transformer.stopTransform()); // 손잡이 조작
    stage?.find((node: Konva.Node) => node.isDragging()).forEach((node) => node.stopDrag()); // 끌기
    pinchRef.current = null; // 두 손가락 확대
    cancelBrushStroke(); // 붓 획(Phase 3)
  }, [isEditLocked]);

  // 이미지 드래그 이동 제한 핸들러
  const handleImageDragMove = (e: Konva.KonvaEventObject<DragEvent>, imageId: string, slot: { x: number; y: number; width: number; height: number }, displayWidth: number, displayHeight: number) => {
    const userImage = userImages.find(img => img.id === imageId);
    if (!userImage) return;

    const node = e.target;
    const currentX = node.x();
    const currentY = node.y();

    // NaN 체크
    if (isNaN(currentX) || isNaN(currentY)) return;

    // 즉시 갱신된 Konva 노드의 실제 스케일을 우선 사용 (휠 줌 직후 상태 반영 지연에 의한 튐 방지)
    const nodeScaleX = Number.isFinite((node as Konva.Node).scaleX()) ? (node as Konva.Node).scaleX() : (Number.isFinite(userImage.scaleX) ? userImage.scaleX : 1);
    const nodeScaleY = Number.isFinite((node as Konva.Node).scaleY()) ? (node as Konva.Node).scaleY() : (Number.isFinite(userImage.scaleY) ? userImage.scaleY : 1);
    const scaledWidth = displayWidth * nodeScaleX;
    const scaledHeight = displayHeight * nodeScaleY;

    // NaN 체크
    if (isNaN(scaledWidth) || isNaN(scaledHeight)) return;

    // 슬롯 밖으로 자유롭게 이미지 이동 허용 (X축과 Y축 동일하게)

    // X축: 이미지가 슬롯 밖으로도 자유롭게 이동 가능
    const minX = slot.x - scaledWidth;
    const maxX = slot.x + slot.width;

    // Y축: X축과 동일하게 이미지가 슬롯 밖으로도 자유롭게 이동 가능
    const minY = slot.y - scaledHeight;
    const maxY = slot.y + slot.height;

    // NaN 체크
    if (isNaN(minX) || isNaN(maxX) || isNaN(minY) || isNaN(maxY)) return;

    // 경계 제한 적용
    const clampedX = Math.max(minX, Math.min(maxX, currentX));
    const clampedY = Math.max(minY, Math.min(maxY, currentY));

    // 최종 NaN 체크
    if (!isNaN(clampedX)) {
      node.x(clampedX);
    }
    if (!isNaN(clampedY)) {
      node.y(clampedY);
    }
  };

  // 외부 팔레트 설정 로드 (배포자가 편집 가능)
  // 주의: 훅 순서를 안정화하기 위해 조건부 반환보다 위에서 호출
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch('/config/frame_palette.json', { cache: 'no-store' });
        if (!res.ok) return;
        const json = await res.json();
        const arr = Array.isArray(json) ? json : Array.isArray((json as Record<string, unknown>)?.frameColors) ? (json as Record<string, unknown>).frameColors : null;
        if (!arr) return;
        const hexRe = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
        const normalized = (arr as unknown[]).filter((c) => typeof c === 'string' && hexRe.test(c as string)) as string[];
        if (!cancelled && normalized.length > 0) {
          setPresetColors(normalized.slice(0, 24)); // 최대 24개까지 허용
        }
      } catch (error) {
        // 네트워크/파싱 오류 시 기본값 유지
        console.warn('Failed to load frame palette config:', error);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  // 커스텀 원형 팔레트 렌더링 (showCustomPalette 의존)
  // 주의: 훅 순서를 안정화하기 위해 조건부 반환보다 위에서 호출
  useEffect(() => {
    if (!showCustomPalette) return;
    const canvas = paletteCanvasRef.current;
    if (!canvas) return;
    const size = 160;
    const radius = size / 2 - 2; // padding for border
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - size / 2;
        const dy = y - size / 2;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const idx = (y * size + x) * 4;
        if (dist <= radius) {
          let angle = Math.atan2(dy, dx); // -PI..PI
          if (angle < 0) angle += Math.PI * 2; // 0..2PI
          const h = (angle * 180) / Math.PI; // 0..360
          const s = Math.min(1, dist / radius);
          const v = 1; // 최대 명도
          const { r, g, b } = hsvToRgb(h, s, v);
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = 255;
        } else {
          data[idx + 3] = 0;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    // 외곽선
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, radius + 0.5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }, [showCustomPalette]);

  // 팔레트 외부 클릭 시 닫기
  // 주의: 훅 순서를 안정화하기 위해 조건부 반환보다 위에서 호출
  useEffect(() => {
    if (!showCustomPalette) return;
    const onDown = (e: MouseEvent) => {
      const anchor = paletteAnchorRef.current;
      const btn = customPickButtonRef.current;
      if (!anchor || !btn) return;
      if (!anchor.contains(e.target as Node) && !btn.contains(e.target as Node)) {
        setShowCustomPalette(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowCustomPalette(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [showCustomPalette]);

  useEffect(() => {
    const stageContainer = stageRef.current?.container();
    if (!stageContainer) return;

    const touchAction = isTouchManipulationActive ? 'none' : 'pan-x pan-y';
    stageContainer.style.touchAction = touchAction;

    const canvases = stageContainer.querySelectorAll("canvas");
    canvases.forEach((canvas) => {
      canvas.style.touchAction = touchAction;
      canvas.style.userSelect = "none";
      canvas.style.webkitUserSelect = "none";
    });

    if (!isTouchManipulationActive) {
      setStageCursor("default");
    }
  }, [isTouchManipulationActive, setStageCursor]);

  // 컨테이너 크기 측정 (Stage 콘텐츠 크기와 독립적으로 동작)
  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;

    const measureContainer = () => {
      const measuredWidth = Math.round(node.clientWidth || node.getBoundingClientRect().width);
      const measuredHeight = Math.round(node.clientHeight || node.getBoundingClientRect().height);
      const computedStyle = typeof window !== 'undefined' ? window.getComputedStyle(node) : null;
      const paddingX = computedStyle
        ? (parseFloat(computedStyle.paddingLeft) || 0) + (parseFloat(computedStyle.paddingRight) || 0)
        : 0;
      const paddingY = computedStyle
        ? (parseFloat(computedStyle.paddingTop) || 0) + (parseFloat(computedStyle.paddingBottom) || 0)
        : 0;
      const contentWidth = Math.max(100, Math.round(measuredWidth - paddingX));
      const contentHeight = Math.max(100, Math.round(measuredHeight - paddingY));

      if (measuredWidth > 100 && measuredHeight > 100) {
        setContainerSize({ width: measuredWidth, height: measuredHeight, contentWidth, contentHeight });
      }
    };

    measureContainer();

    // ResizeObserver로 너비 변화 감지 (사이드바 크기 변경 등)
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => measureContainer());
      observer.observe(node);
      // 부모도 관찰하여 레이아웃 변화 감지
      const parent = node.parentElement;
      if (parent) observer.observe(parent);
      return () => observer.disconnect();
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', measureContainer);
      return () => window.removeEventListener('resize', measureContainer);
    }
  }, []);

  // 측정된 컨테이너 크기 기반으로 zoom 자동 조정
  useEffect(() => {
    if (!selectedLayout || !onZoomChange) return;
    if (!containerSize.width || !containerSize.height) return;
    const isMobileViewport = typeof window !== "undefined" && window.innerWidth <= 768;

    const fittedZoom = getZoomToFit({
      containerWidth: isMobilePortraitLayout ? containerSize.width : containerSize.contentWidth,
      containerHeight: isMobilePortraitLayout ? containerSize.height : containerSize.contentHeight,
      canvasWidth: selectedLayout.canvasWidth,
      canvasHeight: selectedLayout.canvasHeight,
      padding: isMobilePortraitLayout ? 16 : 20,
      fitMode: isMobileViewport && !isMobilePortraitLayout ? "width" : "contain",
    });

    // 저장 중(exportMode)에는 Stage 배율을 바꾸지 않습니다. 컨테이너 크기는 계속 기억하므로 저장이 끝나면 이 효과가 최신 크기로 한 번 맞춥니다(UX5-1).
    const nextZoom = getAutoFitZoomChange({ isSaving: exportMode, currentZoom: zoom, fittedZoom });
    if (nextZoom !== null) {
      onZoomChange(nextZoom);
    }
  }, [selectedLayout, containerSize, onZoomChange, zoom, exportMode, isMobilePortraitLayout]);

  // 휴대폰 세로 CSS의 html scroll-padding-top이 읽도록 캔버스 높이를 문서 루트에도 둡니다(설계 10장, E-2 4).
  // 세로 블록 밖에는 이 변수를 읽는 규칙이 없어 화면 크기를 따지지 않습니다.
  useEffect(() => {
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--mobile-canvas-height', `${containerSize.height}px`);
    return () => { rootStyle.removeProperty('--mobile-canvas-height'); };
  }, [containerSize.height]);

  // 칸 버튼 목록은 숨겨진 동안 패널 가운데에 절대 위치로 놓여, 포커스가 들어오면 브라우저가 그 옛 자리로 스크롤합니다.
  // 휴대폰 세로에서는 목록이 제자리에 펼쳐진 뒤 버튼이 위쪽 캔버스 뒤로 사라지므로, 펼쳐진 뒤 그 버튼을 화면 안으로 다시 옮깁니다(2.4.11).
  useLayoutEffect(() => {
    if (!isSlotListFocused) return;
    const focusedElement = document.activeElement;
    if (!(focusedElement instanceof HTMLElement)) return;
    // 자리 바꾸기 목록은 이미 펼쳐져 있습니다. 손가락으로 누르는 순간 굴리면 누르던 버튼이 손 밑에서 달아나 눌리지 않습니다.
    if (focusedElement.closest('[data-swap-control]') && !focusedElement.matches(':focus-visible')) return;
    focusedElement.scrollIntoView({ block: 'nearest' });
  }, [isSlotListFocused]);

  // Stage wrapper에 고정 크기를 설정하여 Stage 콘텐츠가 컨테이너를 확장하지 않도록 함
  const stageWidth = selectedLayout ? Math.ceil(selectedLayout.canvasWidth * zoom) : 0;
  const stageHeight = selectedLayout ? Math.ceil(selectedLayout.canvasHeight * zoom) : 0;
  const pickImage = isCutoutPickMode ? userImages.find((image) => image.id === cutoutEdit.pick?.sourceImageId) ?? null : null;
  const zoomImage = isPhotoEraseMode ? selectedImage : pickImage; // 사진 지우기 칸 또는 고르기 대상 사진의 칸
  const zoomSlot = selectedLayout && zoomImage && !exportMode
    ? selectedLayout.slots.find((slot) => slot.id === zoomImage.slotId) ?? null
    : null;
  const pickView = isCutoutPickMode ? getPickZoomView({ stageWidth, stageHeight, zoom, slot: zoomSlot }) : null;
  const stageView = pickView?.view ?? getEraseZoomView({ isErasing: zoomSlot !== null, stageWidth, stageHeight, zoom, slot: zoomSlot });
  const isCanvasGuideSmall = stageWidth < 400; // 휴대폰 캔버스에서는 비워 둔 자리를 넘지 않게 줄입니다
  // 휴대폰의 달력·9컷처럼 한 칸이라도 손가락으로 누르기 작거나 낮은 가로 화면이면, 칸 위에는 번호만 보이고 제어판의 버튼 목록에서 고릅니다.
  const isSwapListShown = swapSlots.length > 0 && (
    isShortLandscapeLayout
    || swapSlots.some((slot) => Math.min(slot.width, slot.height) * stageView.scale < MIN_TOUCH_SIZE_PX)
  );
  const swapGuide = swapSlots.some((slot) => slot.id !== swapImage?.slotId && userImages.some((image) => image.slotId === slot.id))
    ? `바꿀 ${isSwapListShown ? '칸 번호를' : '칸을'} 누르세요`
    : `옮길 ${isSwapListShown ? '칸 번호를' : '칸을'} 누르세요`;

  // 저장이 끝나면 App이 이 값을 한 묶음으로 Stage에 되돌립니다. Stage에 props가 적용된 같은 커밋에서 적습니다(보정표 D-13).
  useLayoutEffect(() => {
    if (!stageDisplayRefExternal) return;
    stageDisplayRefExternal.current = selectedLayout
      ? { size: { width: stageWidth, height: stageHeight }, scale: { x: stageView.scale, y: stageView.scale }, position: { x: stageView.x, y: stageView.y } }
      : null;
  }, [stageDisplayRefExternal, selectedLayout, stageWidth, stageHeight, stageView.scale, stageView.x, stageView.y]);

  useLayoutEffect(() => {
    if (!isPhotoDeleteFocusRequestedRef.current || selectedImage !== null) return;
    isPhotoDeleteFocusRequestedRef.current = false;
    if (photoDeleteUndoButtonRef.current) {
      photoDeleteUndoButtonRef.current.focus();
    } else if (undoButtonRef.current && !undoButtonRef.current.disabled) {
      undoButtonRef.current.focus();
    } else {
      stageWrapperRef.current?.focus({ preventScroll: true });
    }
  }, [selectedImage, isPhotoDeletedNoticeVisible]);

  // 프레임이 선택되지 않았을 때 메시지 표시
  if (!selectedLayout) {
    return (
      <div className="linear-card linear-fade-in" style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '400px',
        textAlign: 'center'
      }}>
        <div>
          <p style={{
            color: 'var(--linear-secondary-400)',
            fontSize: 'var(--linear-text-lg)',
            fontWeight: 'var(--linear-font-medium)'
          }}>
            먼저 프레임을 골라 주세요
          </p>
          {onOpenFrameGallery && (
            <button
              type="button"
              className="linear-button linear-button--primary"
              onClick={onOpenFrameGallery}
              style={{ marginTop: '16px', minHeight: '44px', fontSize: '16px' }}
            >
              프레임 고르기
            </button>
          )}
        </div>
      </div>
    );
  }

  // 지우기 모드에 들어가면 보일 사진의 화면 폭(px) = 사진 가로 구간과 칸이 겹치는 폭 × 확대 배율. 회전은 무시합니다(설계 9.5, SP-9).
  // 사진이 아직 없으면 NaN → 작게
  const getErasePhotoScreenWidth = (image: UserImage): number => {
    const displayContext = getImageDisplayContext(image);
    if (!displayContext) return Number.NaN;
    const { slot, displaySize } = displayContext;
    const enteredView = getEraseZoomView({ isErasing: true, stageWidth, stageHeight, zoom, slot });
    const photoOffsetX = Number.isFinite(image.x) ? image.x : 0;
    const photoScaleX = Number.isFinite(image.scaleX) ? image.scaleX : 1;
    const visiblePhotoWidth = getVisiblePhotoSpanWidth({
      photoLeft: slot.x + (slot.width - displaySize.width) / 2 + photoOffsetX,
      photoWidth: displaySize.width * photoScaleX,
      slotLeft: slot.x,
      slotWidth: slot.width,
    });
    return visiblePhotoWidth * enteredView.scale;
  };
  const stageWrapperStyle: React.CSSProperties = {
    boxSizing: 'content-box',
    overflow: 'hidden',
    position: 'relative',
    width: `${stageWidth}px`,
    height: `${stageHeight}px`,
    maxWidth: '100%',
    flexShrink: 0,
  };

  // HSV -> RGB 변환
  const hsvToRgb = (h: number, s: number, v: number) => {
    const c = v * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = v - c;
    let r1 = 0, g1 = 0, b1 = 0;
    if (0 <= h && h < 60) { r1 = c; g1 = x; b1 = 0; }
    else if (60 <= h && h < 120) { r1 = x; g1 = c; b1 = 0; }
    else if (120 <= h && h < 180) { r1 = 0; g1 = c; b1 = x; }
    else if (180 <= h && h < 240) { r1 = 0; g1 = x; b1 = c; }
    else if (240 <= h && h < 300) { r1 = x; g1 = 0; b1 = c; }
    else { r1 = c; g1 = 0; b1 = x; }
    const r = Math.round((r1 + m) * 255);
    const g = Math.round((g1 + m) * 255);
    const b = Math.round((b1 + m) * 255);
    return { r, g, b };
  };

  const rgbToHex = (r: number, g: number, b: number) => {
    const toHex = (n: number) => n.toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
  };

  const getColorFromPosition = (canvas: HTMLCanvasElement, x: number, y: number) => {
    const size = canvas.width;
    const radius = size / 2 - 2;
    const dx = x - size / 2;
    const dy = y - size / 2;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > radius) return null;
    let angle = Math.atan2(dy, dx);
    if (angle < 0) angle += Math.PI * 2;
    const h = (angle * 180) / Math.PI;
    const s = Math.min(1, dist / radius);
    const v = 1;
    const { r, g, b } = hsvToRgb(h, s, v);
    return rgbToHex(r, g, b);
  };

  const handlePalettePick = (evt: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = paletteCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = evt.clientX - rect.left;
    const y = evt.clientY - rect.top;
    const hex = getColorFromPosition(canvas, x, y);
    if (!hex) return;
    onFrameColorChange?.(hex);
    setShowCustomPalette(false);
  };

  const handlePaletteMove = (evt: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = paletteCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = evt.clientX - rect.left;
    const y = evt.clientY - rect.top;
    const hex = getColorFromPosition(canvas, x, y);
    if (!hex) {
      setPalettePreview((p) => ({ ...p, visible: false }));
      return;
    }
    // 미리보기는 커서 바로 위에 약간 오프셋
    const offsetX = 14;
    const offsetY = -18;
    setPalettePreview({ visible: true, x: x + offsetX, y: y + offsetY, color: hex });
  };

  const handlePaletteLeave = () => {
    setPalettePreview((p) => ({ ...p, visible: false }));
  };

  const rotateSelectedImageBy = (deltaDegrees: number) => {
    if (!selectedImage) return;
    const context = getImageDisplayContext(selectedImage);
    if (!context) return;
    handleImageTransform(selectedImage.id, getCenterRotatedTransform({
      image: selectedImage,
      displaySize: context.displaySize,
      deltaDegrees,
    }));
  };

  const moveSelectedImageBy = (delta: { x: number; y: number }) => {
    if (!selectedImage) return;
    const context = getImageDisplayContext(selectedImage);
    if (!context) return;
    handleImageTransform(selectedImage.id, getClampedKeyboardMove({
      image: selectedImage,
      slot: context.slot,
      displaySize: context.displaySize,
      delta,
    }));
  };

  const moveSelectedStickerBy = (delta: { x: number; y: number }) => {
    if (!selectedSticker) return;
    onStickerUpdate?.(selectedSticker.id, getNudgedPosition({ x: selectedSticker.x, y: selectedSticker.y, delta }));
  };

  // 스티커는 왼쪽 위 기준으로 그려지므로 가운데를 지키는 계산을 씁니다(설계 7.1).
  const scaleSelectedStickerBy = (scaleFactor: number) => {
    if (!selectedSticker || !selectedLayout) return;
    onStickerUpdate?.(selectedSticker.id, getCenterScaledTransform({
      item: selectedSticker,
      size: { width: selectedSticker.width, height: selectedSticker.height },
      scaleFactor,
      canvasSize: { width: selectedLayout.canvasWidth, height: selectedLayout.canvasHeight },
    }));
  };

  const rotateSelectedStickerBy = (deltaDegrees: number) => {
    if (!selectedSticker) return;
    onStickerUpdate?.(selectedSticker.id, getCenterRotatedTransform({
      image: selectedSticker,
      displaySize: { width: selectedSticker.width, height: selectedSticker.height },
      deltaDegrees,
    }));
  };

  const filledSlotCount = selectedLayout.slots.filter((slot) => userImages.some((image) => image.slotId === slot.id)).length;
  const emptySlotCount = selectedLayout.slots.length - filledSlotCount;
  const isInspectorCollapsed = isDesktopInspectorCollapsed
    && !isPhotoEraseMode
    && !isCutoutPickMode
    && !isSwapMode
    && photoImagesState.kind !== 'failed';
  const faceDraft = retouch.draft;
  const faceTargets = faceDraft
    ? (retouch.selected === null ? faceDraft.faces : [faceDraft.faces[retouch.selected]])
    : [];
  const stacked = isMobilePortraitLayout;
  const inspectorHeading = selectedSticker
    ? (selectedSticker.cutout ? CUTOUT_COPY.sectionTitle : '스티커 편집')
    : selectedImage
      ? '사진 편집'
      : '사진·프레임 편집';

  return (
    <div
      className="linear-card linear-card--static atelier-stage-shell linear-fade-in"
      style={{
        height: '100%',
        // sticky 자식이 문서 스크롤을 기준으로 붙도록 스크롤 컨테이너를 만들지 않는다.
        // clip을 지원하지 않는 브라우저는 기본값 hidden을 쓴다.
        overflow: 'var(--mobile-editor-card-overflow, hidden)',
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        ['--mobile-canvas-height' as string]: `${containerSize.height}px`,
      } as React.CSSProperties}
    >
      {(isMobilePortraitLayout || (isTouchEditor && !isShortLandscapeLayout && !isNarrowLandscapeLayout)) && !exportMode && (
        <div className="atelier-mobile-editor-bar">
          <div className="atelier-mobile-editor-bar__meta">
            <span className="atelier-mobile-editor-bar__title">{selectedLayout.label}</span>
            <span className={`atelier-chip${filledSlotCount === selectedLayout.slots.length ? ' atelier-chip--sage' : ''}`}>
              사진 {filledSlotCount}/{selectedLayout.slots.length}
            </span>
          </div>
          {onOpenTutorial && (
            <button
              type="button"
              className="linear-button linear-button--secondary linear-button--pill"
              onClick={onOpenTutorial}
              style={{ minHeight: '44px', padding: '0 14px', fontSize: '13.5px', flexShrink: 0 }}
            >
              사용법
            </button>
          )}
        </div>
      )}
      <div
        className="canvas-stage-layout"
        style={isNarrowLandscapeLayout ? { flexDirection: 'row', alignItems: 'stretch' } : undefined}
      >
        <div
          ref={containerRef}
          className="canvas-stage-area"
        >
          <div
            ref={stageWrapperRef}
            className="atelier-stage-canvas"
            style={stageWrapperStyle}
            tabIndex={0}
            role="application"
            data-focus-return="canvas"
            aria-label="캔버스 편집 영역"
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            onKeyDown={handleCanvasKeyDown}
          >
            <Stage
              ref={(node) => {
                stageRef.current = node;
                if (stageRefExternal) {
                  // 외부에서도 동일 참조를 사용할 수 있게 전달
                  (stageRefExternal as React.MutableRefObject<Konva.Stage | null>).current = node;
                }
              }}
              width={stageWidth}
              height={stageHeight}
              scaleX={stageView.scale}
              scaleY={stageView.scale}
              x={stageView.x}
              y={stageView.y}
              onMouseDown={handleStagePointerDown}
              onTouchStart={handleStagePointerDown}
              onPointerMove={moveBrushStroke}
              onClick={(e) => {
                if (e.target === e.target.getStage()) {
                  focusCanvasArea();
                  clearCanvasSelection();
                }
              }}
            >
              {/* 프레임 배경 + 사용자 이미지 레이어 (Konva 권장 5개 이하 레이어 유지를 위해 단일 레이어로 통합) */}
              <Layer>
                {/* 배경: 프레임 이미지가 있으면 먼저 그려서 보이도록 함. 달력은 칸 밑에 디자인 배경색을 깔고 오버레이는 사진 위에 얹음 */}
                {selectedLayout.slotBackgroundColor !== null ? (
                  <Rect
                    x={0}
                    y={0}
                    width={selectedLayout.canvasWidth}
                    height={selectedLayout.canvasHeight}
                    fill={selectedLayout.slotBackgroundColor}
                    listening={false}
                  />
                ) : frameImage && !selectedLayout.overlay.isAbovePhotos ? (
                  <KonvaImage
                    image={processedFrameCanvas ?? frameImage}
                    x={0}
                    y={0}
                    width={selectedLayout.canvasWidth}
                    height={selectedLayout.canvasHeight}
                    listening={false}
                  />
                ) : (
                  <Rect
                    x={0}
                    y={0}
                    width={selectedLayout.canvasWidth}
                    height={selectedLayout.canvasHeight}
                    fill="white"
                    listening={false}
                  />
                )}
                {selectedLayout.slots.map((slot) => {
                  const userImage = userImages.find(img => img.slotId === slot.id);
                  const loadedEntry = userImage ? loadedImages.get(userImage.id) : undefined;
                  const loadedImg = userImage && loadedEntry?.url === userImage.url ? loadedEntry.image : null;

                  if (userImage && loadedImg && loadedImg !== null) {
                    const isSelectedImage = selection === userImage.id;
                    const { width: displayWidth, height: displayHeight } = getFittedImageSize(
                      selectedLayout.photoFit,
                      loadedImg.width,
                      loadedImg.height,
                      slot.width,
                      slot.height,
                    );

                    // NaN 방어: 사용자 변형 값 보정
                    const uX = Number.isFinite(userImage.x) ? userImage.x : 0;
                    const uY = Number.isFinite(userImage.y) ? userImage.y : 0;
                    const uScaleX = Number.isFinite(userImage.scaleX) ? userImage.scaleX : 1;
                    const uScaleY = Number.isFinite(userImage.scaleY) ? userImage.scaleY : 1;
                    const uRotation = Number.isFinite(userImage.rotation) ? userImage.rotation : 0;

                    // 중앙 정렬을 위한 오프셋 계산 (top-left 좌표)
                    const centerX = slot.x + (slot.width - displayWidth) / 2 + uX;
                    const centerY = slot.y + (slot.height - displayHeight) / 2 + uY;

                    return (
                      <Group
                        key={slot.id}
                        clipFunc={(ctx) => {
                          // 슬롯 영역으로 클리핑
                          ctx.rect(slot.x, slot.y, slot.width, slot.height);
                        }}
                      >
                        {/* 슬롯 내부 빈 영역의 휠/클릭 처리를 위한 백그라운드 캡처 (이미지 아래 배치) */}
                        <Rect
                          x={slot.x}
                          y={slot.y}
                          width={slot.width}
                          height={slot.height}
                          fill={'transparent'}
                          listening={true}
                          onWheel={(e) => handleImageWheel(e as unknown as Konva.KonvaEventObject<WheelEvent>, userImage.id, slot, displayWidth, displayHeight)}
                          onClick={() => {
                            selectImage(userImage.id, slot.id);
                          }}
                          onTap={() => {
                            // 모바일 탭에서도 동일 동작
                            selectImage(userImage.id, slot.id);
                          }}
                          onTouchStart={(e) => handleImageTouchStart(e as unknown as Konva.KonvaEventObject<TouchEvent>, userImage.id, slot, displayWidth, displayHeight)}
                          onTouchMove={(e) => handleImageTouchMove(e as unknown as Konva.KonvaEventObject<TouchEvent>, userImage.id)}
                          onTouchEnd={(e) => handleImageTouchEnd(e as unknown as Konva.KonvaEventObject<TouchEvent>)}
                        />
                        <KonvaImage
                          key={userImage.id}
                          image={photoEdit.compareHeld || isDefaultPhotoEdits(userImage.edits)
                            ? loadedImg
                            : (editedPhotoDisplays.get(userImage.id)?.canvas ?? loadedImg)}
                          x={centerX}
                          y={centerY}
                          width={displayWidth}
                          height={displayHeight}
                          scaleX={uScaleX}
                          scaleY={uScaleY}
                          rotation={uRotation}
                          draggable={!exportMode && isSelectedImage && photoEdit.toolMode === "none"}
                          _useStrictMode={isEditLocked}
                          onClick={() => {
                            selectImage(userImage.id, slot.id);
                          }}
                          onTap={() => {
                            selectImage(userImage.id, slot.id);
                          }}
                          onMouseEnter={() => {
                            setStageCursor(isSelectedImage ? "grab" : "pointer");
                          }}
                          onMouseLeave={() => {
                            setStageCursor("default");
                          }}
                          onDragStart={() => {
                            selectImage(userImage.id, slot.id);
                            setStageCursor("grabbing");
                          }}
                          onWheel={(e) => handleImageWheel(e, userImage.id, slot, displayWidth, displayHeight)}
                          onTouchStart={(e) => handleImageTouchStart(e as unknown as Konva.KonvaEventObject<TouchEvent>, userImage.id, slot, displayWidth, displayHeight)}
                          onTouchMove={(e) => handleImageTouchMove(e as unknown as Konva.KonvaEventObject<TouchEvent>, userImage.id)}
                          onTouchEnd={(e) => handleImageTouchEnd(e as unknown as Konva.KonvaEventObject<TouchEvent>)}
                          onDragMove={(e) => handleImageDragMove(e, userImage.id, slot, displayWidth, displayHeight)}
                          onDragEnd={(e) => {
                            setStageCursor("grab");
                            // 드래그 종료 시 최종 위치 계산 및 상태 업데이트
                            const finalX = e.target.x();
                            const finalY = e.target.y();

                            // NaN 체크
                            if (isNaN(finalX) || isNaN(finalY)) return;

                            const newX = finalX - slot.x - (slot.width - displayWidth) / 2;
                            const newY = finalY - slot.y - (slot.height - displayHeight) / 2;

                            // 최종 NaN 체크
                            if (!isNaN(newX) && !isNaN(newY)) {
                              handleImageTransform(userImage.id, { x: newX, y: newY });
                            }
                          }}
                          onTransformEnd={(e) => {
                            const node = e.target;
                            handleImageTransform(userImage.id, {
                              scaleX: node.scaleX(),
                              scaleY: node.scaleY(),
                              rotation: node.rotation()
                            });
                          }}
                        />
                        {userImage.id === selectedImageId && photoEdit.toolMode === "erase-photo" && (
                          <Rect
                            x={centerX}
                            y={centerY}
                            width={displayWidth}
                            height={displayHeight}
                            scaleX={uScaleX}
                            scaleY={uScaleY}
                            rotation={uRotation}
                            fill="transparent"
                            onPointerDown={(event) => startBrushStroke(event, userImage.id)}
                            onPointerMove={moveBrushCursor}
                            onMouseEnter={() => setStageCursor("crosshair")}
                            onMouseLeave={() => {
                              setStageCursor("default");
                              hideBrushCursor();
                            }}
                          />
                        )}
                        {isCutoutPickMode && userImage.id === cutoutEdit.pick?.sourceImageId && (
                          <Rect
                            x={slot.x}
                            y={slot.y}
                            width={slot.width}
                            height={slot.height}
                            fill="transparent"
                            onPointerDown={(event) => handlePhotoPick(event, { slot, displaySize: { width: displayWidth, height: displayHeight }, offset: { x: uX, y: uY }, scale: { x: uScaleX, y: uScaleY }, rotation: uRotation })}
                            onMouseEnter={() => setStageCursor("crosshair")}
                            onMouseLeave={() => setStageCursor("default")}
                          />
                        )}
                      </Group>
                    );
                  }

                  return null;
                })}
                {/* 달력 오버레이: 칸 모양(하트·원)이 사진을 덮도록 사진 위에 얹고, 누르기는 아래 사진으로 보냄. 층 수를 늘리지 않으려고 사진 층 맨 위에 둠 */}
                {selectedLayout.overlay.isAbovePhotos && frameImage && (
                  <KonvaImage
                    image={frameImage}
                    x={0}
                    y={0}
                    width={selectedLayout.canvasWidth}
                    height={selectedLayout.canvasHeight}
                    listening={false}
                  />
                )}
              </Layer>

              {/* 가이드라인 + 슬롯 인터랙션 레이어 (가이드라인은 listening={false}라 상호작용에 영향 없이 단일 레이어에 결합) */}
              <Layer>
                {!exportMode && (
                  <>
                    {/* 프레임 전체 중앙선 */}
                    {(() => {
                      const isHorizontal = /v$/.test(selectedLayout.id);
                      const centerX = selectedLayout.canvasWidth / 2;
                      const centerY = selectedLayout.canvasHeight / 2;

                      if (isHorizontal) {
                        // 가로 프레임: 가로 중앙에 세로선 그리기
                        return (
                          <Line
                            points={[centerX, 0, centerX, selectedLayout.canvasHeight]}
                            stroke="rgba(128, 128, 128, 0.5)"
                            strokeWidth={1}
                            listening={false}
                          />
                        );
                      } else {
                        // 세로 프레임: 세로 중앙에 가로선 그리기
                        return (
                          <Line
                            points={[0, centerY, selectedLayout.canvasWidth, centerY]}
                            stroke="rgba(128, 128, 128, 0.5)"
                            strokeWidth={1}
                            listening={false}
                          />
                        );
                      }
                    })()}

                    {/* 고른 사진의 칸에만 브론즈 십자선. 자리를 맞추는 동안만 보이고, 고르지 않은 칸의 얼굴은 가리지 않습니다. */}
                    {selectedLayout.slots.filter((slot) => slot.id === selectedImageSlotId).map((slot) => (
                      <Group key={`guide-${slot.id}`}>
                        {/* 가로선 - 슬롯의 세로 중앙을 가로지름 */}
                        <Line
                          points={[slot.x, slot.y + slot.height / 2, slot.x + slot.width, slot.y + slot.height / 2]}
                          stroke="rgba(150, 116, 82, 0.72)"
                          strokeWidth={1}
                          dash={[8, 12]}
                          listening={false}
                        />
                        {/* 세로선 - 슬롯의 가로 중앙을 가로지름 */}
                        <Line
                          points={[slot.x + slot.width / 2, slot.y, slot.x + slot.width / 2, slot.y + slot.height]}
                          stroke="rgba(150, 116, 82, 0.72)"
                          strokeWidth={1}
                          dash={[8, 12]}
                          listening={false}
                        />
                      </Group>
                    ))}
                  </>
                )}
                {selectedLayout.slots.map((slot) => {
                  const userImage = userImages.find(img => img.slotId === slot.id);
                  const loadedEntry = userImage ? loadedImages.get(userImage.id) : undefined;
                  const hasImage = Boolean(userImage && loadedEntry && loadedEntry.url === userImage.url && loadedEntry.image);
                  const isSelected = selectedSlot === slot.id;

                  return (
                    <Group key={slot.id}>
                      {/* 슬롯 배경 (드롭 존) - 이미지가 있을 때는 투명하게 */}
                      <Rect
                        x={slot.x}
                        y={slot.y}
                        width={slot.width}
                        height={slot.height}
                        fill={exportMode ? 'transparent' : (hasImage ? 'transparent' : (draggedSlotId === slot.id ? 'rgba(150, 116, 82, 0.16)' : 'rgba(244, 244, 244, 0.62)'))}
                        stroke={exportMode ? 'transparent' : (hasImage ? 'transparent' : (isSelected ? 'transparent' : (draggedSlotId === slot.id ? '#967452' : '#CFC2B0')))}
                        strokeWidth={exportMode ? 0 : (isSelected ? 0 : 1.5)}
                        dash={exportMode || hasImage || isSelected ? undefined : [6, 5]}
                        listening={!hasImage} // 이미지가 있을 때는 클릭 이벤트 비활성화
                        onMouseEnter={() => {
                          if (!hasImage) {
                            setDraggedSlotId(slot.id);
                            currentSlotIdRef.current = slot.id;
                          }
                        }}
                        onMouseLeave={() => {
                          if (!hasImage) {
                            setDraggedSlotId(null);
                          }
                        }}
                        onClick={() => {
                          if (!hasImage) {
                            handleSlotClick(slot.id);
                          }
                        }}
                        onTap={() => {
                          if (!hasImage) {
                            // 모바일 탭 시 파일 선택 실행
                            handleSlotClick(slot.id);
                          }
                        }}
                        onTouchStart={() => {
                          if (!hasImage) {
                            // 일부 브라우저(구형 iOS) 호환을 위한 폴백
                            currentSlotIdRef.current = slot.id;
                          }
                        }}
                      />

                      {/* 슬롯 선택 표시 (밝은·어두운 사진 위에서도 선명한 아틀리에 브론즈 선택선) */}
                      {!exportMode && isSelected && (
                        <Group listening={false}>
                          <Rect
                            x={slot.x + 5}
                            y={slot.y + 5}
                            width={slot.width - 10}
                            height={slot.height - 10}
                            fill="transparent"
                            stroke="rgba(255, 255, 255, 0.94)"
                            strokeWidth={4}
                            cornerRadius={3}
                          />
                          <Rect
                            x={slot.x + 5}
                            y={slot.y + 5}
                            width={slot.width - 10}
                            height={slot.height - 10}
                            fill="transparent"
                            stroke="#967452"
                            strokeWidth={2}
                            cornerRadius={3}
                          />
                          {[
                            { x: slot.x + 5, y: slot.y + 5 },
                            { x: slot.x + slot.width - 5, y: slot.y + 5 },
                            { x: slot.x + 5, y: slot.y + slot.height - 5 },
                            { x: slot.x + slot.width - 5, y: slot.y + slot.height - 5 },
                          ].map((pos, i) => (
                            <Circle
                              key={i}
                              x={pos.x}
                              y={pos.y}
                              radius={5}
                              fill="#FFFFFF"
                              stroke="#967452"
                              strokeWidth={2}
                            />
                          ))}
                        </Group>
                      )}

                      {/* 슬롯 레이블 */}
                      {!hasImage && !exportMode && (() => {
                        const labelText = getSlotLabel({
                          hasUserImage: Boolean(userImage),
                          loadFailed: Boolean(userImage && loadedEntry?.url === userImage.url && loadedEntry.image === null),
                        });
                        const labelWidth = Math.min(180, slot.width - 16);
                        const labelX = slot.x + (slot.width - labelWidth) / 2;
                        const labelHeight = labelText.includes("\n") ? 48 : 32; // 좁은 칸에서는 두 줄이 세 줄로 꺾입니다
                        const labelY = slot.y + (slot.height - labelHeight) / 2;

                        return (
                          <Group listening={false}>
                            <Rect
                              x={labelX}
                              y={labelY}
                              width={labelWidth}
                              height={labelHeight}
                              fill="rgba(30, 30, 30, 0.82)"
                              cornerRadius={16}
                            />
                            <Text
                              x={labelX}
                              y={labelY}
                              width={labelWidth}
                              height={labelHeight}
                              text={labelText}
                              fontSize={14}
                              fill="#FFFFFF"
                              align="center"
                              verticalAlign="middle"
                            />
                          </Group>
                        );
                      })()}
                    </Group>
                  )
                })}
              </Layer>

              {/* 스티커 레이어 (텍스트 레이어 직전에 표시) */}
              <Layer listening={photoEdit.toolMode === "none" || photoEdit.toolMode === "erase-cutout"} opacity={isCutoutPickMode ? 0.3 : 1}>
                {stickers.map((sticker) => {
                  const isSelected = selection === sticker.id;
                  const loadedStickerEntry = loadedStickerImages.get(sticker.id);
                  const stickerImage = loadedStickerEntry && (sticker.cutout || loadedStickerEntry.src === sticker.src)
                    ? loadedStickerEntry.image
                    : null;
                  const effectiveScaleX = sticker.scaleX * (sticker.flipX ? -1 : 1);
                  const effectiveScaleY = sticker.scaleY * (sticker.flipY ? -1 : 1);

                  const tintFilter = sticker.tintColor
                    ? createStickerTintFilter(sticker.tintColor, getStickerTintMode(sticker.src))
                    : undefined;

                  const isRestoring = isSelected && Boolean(sticker.cutout) && photoEdit.toolMode === "erase-cutout" && cutoutBrushAction === "restore";
                  const restoreCanvas = isRestoring ? peekCutoutWorkingCanvas(sticker.id) : null;

                  return (
                    <Group key={sticker.id}>
                      {/* 되살리기: 원본을 흐리게 깔아 되살릴 곳을 보입니다. 스티커 사각형 + 붓 반지름까지만 보입니다(설계 5.5) */}
                      {restoreCanvas && sticker.cutout && (
                        <Group
                          ref={restoreUnderlayRef}
                          x={sticker.x}
                          y={sticker.y}
                          scaleX={effectiveScaleX}
                          scaleY={effectiveScaleY}
                          offsetX={sticker.flipX ? sticker.width : 0}
                          offsetY={sticker.flipY ? sticker.height : 0}
                          rotation={sticker.rotation}
                          listening={false}
                          clipFunc={(context) => {
                            const reach = restoreUnderlayRef.current ? getCutoutLocalRadius(sticker, restoreUnderlayRef.current) : 0;
                            context.rect(-reach, -reach, sticker.width + reach * 2, sticker.height + reach * 2);
                          }}
                        >
                          <KonvaImage
                            image={restoreCanvas}
                            x={-sticker.cutout.crop.x * (sticker.width / sticker.cutout.crop.width)}
                            y={-sticker.cutout.crop.y * (sticker.height / sticker.cutout.crop.height)}
                            width={sticker.cutout.workingSize.width * (sticker.width / sticker.cutout.crop.width)}
                            height={sticker.cutout.workingSize.height * (sticker.height / sticker.cutout.crop.height)}
                            opacity={0.4}
                            listening={false}
                          />
                        </Group>
                      )}
                      {stickerImage && (
                        <KonvaImage
                          ref={getStickerImageRef(sticker.id)}
                          image={stickerImage}
                          x={sticker.x}
                          y={sticker.y}
                          width={sticker.width}
                          height={sticker.height}
                          scaleX={effectiveScaleX}
                          scaleY={effectiveScaleY}
                          offsetX={sticker.flipX ? sticker.width : 0}
                          offsetY={sticker.flipY ? sticker.height : 0}
                          rotation={sticker.rotation}
                          draggable={!exportMode && isSelected && photoEdit.toolMode === "none"}
                          _useStrictMode={isEditLocked}
                          onClick={() => selectSticker(sticker.id)}
                          onTap={() => selectSticker(sticker.id)}
                          onDragStart={() => selectSticker(sticker.id)}
                          onDragMove={(e) => {
                            onStickerUpdate?.(sticker.id, {
                              x: e.target.x(),
                              y: e.target.y()
                            });
                          }}
                          filters={tintFilter ? [tintFilter] : undefined}
                          onDragEnd={(e) => {
                            onStickerUpdate?.(sticker.id, {
                              x: e.target.x(),
                              y: e.target.y()
                            });
                          }}
                          onTransformEnd={() => {
                            const node = stickerImageRefs.current[sticker.id];
                            if (!node) return;

                            const rawScaleX = node.scaleX();
                            const rawScaleY = node.scaleY();
                            const appliedScaleX = Math.abs(rawScaleX) || 1;
                            const appliedScaleY = Math.abs(rawScaleY) || 1;
                            onStickerUpdate?.(sticker.id, {
                              x: node.x(),
                              y: node.y(),
                              scaleX: appliedScaleX,
                              scaleY: appliedScaleY,
                              rotation: node.rotation()
                            });
                            node.scaleX(sticker.flipX ? -appliedScaleX : appliedScaleX);
                            node.scaleY(sticker.flipY ? -appliedScaleY : appliedScaleY);
                          }}
                        />
                      )}
                      {isSelected && sticker.cutout && photoEdit.toolMode === "erase-cutout" && (
                        <Rect
                          x={sticker.x}
                          y={sticker.y}
                          width={sticker.width}
                          height={sticker.height}
                          scaleX={effectiveScaleX}
                          scaleY={effectiveScaleY}
                          offsetX={sticker.flipX ? sticker.width : 0}
                          offsetY={sticker.flipY ? sticker.height : 0}
                          rotation={sticker.rotation}
                          fill="transparent"
                          hitFunc={(context, shape) => {
                            // 되살리기는 스티커 밖 붓 반지름 안에서 시작한 획도 받습니다. 로컬 좌표는 0..w 그대로입니다.
                            const reach = cutoutBrushAction === "restore" ? getCutoutLocalRadius(sticker, shape) : 0;
                            context.beginPath();
                            context.rect(-reach, -reach, shape.width() + reach * 2, shape.height() + reach * 2);
                            context.closePath();
                            context.fillStrokeShape(shape);
                          }}
                          onPointerDown={(event) => startBrushStroke(event, sticker.id)}
                        />
                      )}
                      {Boolean(stickerImage) && isSelected && !exportMode && photoEdit.toolMode === "none" && (
                        <Transformer
                          id={`transformer-${sticker.id}`}
                          ref={getTransformerRef(`sticker:${sticker.id}`)}
                          flipEnabled={false}
                          enabledAnchors={['top-left', 'top-right', 'bottom-left', 'bottom-right']}
                          keepRatio={true}
                          padding={12} // 손잡이 절반. 안쪽 끝이 스티커 가장자리에 닿고 그림을 덮지 않습니다.
                          rotateAnchorOffset={getRotateHandleOffset({ sticker, layout: selectedLayout, displayScale: zoom })}
                          borderStroke="#967452"
                          borderStrokeWidth={2}
                          anchorSize={24}
                          anchorStroke="#967452"
                          anchorStrokeWidth={2}
                          anchorFill="#FFFFFF"
                          anchorCornerRadius={999}
                          boundBoxFunc={(oldBox, newBox) => {
                            if (newBox.width < 10 || newBox.height < 10) {
                              return oldBox;
                            }
                            return newBox;
                          }}
                        />
                      )}
                    </Group>
                  );
                })}
              </Layer>

              {/* 텍스트 레이어 (최상위에 표시) */}
              <Layer listening={photoEdit.toolMode === "none"}>
                {texts.map((textItem) => {
                  const isSelected = selection === textItem.id;

                  const dimensions = getTextDimensions(
                    textItem.text,
                    textItem.fontSize,
                    textItem.fontFamily,
                    textItem.isBold,
                    textItem.isItalic,
                    textItem.isVertical
                  );
                  const renderedTextWidth = textItem.isVertical ? dimensions.width : textItem.boxWidth;

                  return (
                    <Group key={textItem.id}>
                      <Text
                        ref={getTextNodeRef(textItem.id)}
                        x={textItem.x}
                        y={textItem.y}
                        width={renderedTextWidth}
                        offsetX={renderedTextWidth / 2}
                        offsetY={dimensions.height / 2}
                        text={formatVerticalText(textItem.text, textItem.isVertical)}
                        fontSize={textItem.fontSize}
                        fontFamily={textItem.fontFamily}
                        fill={textItem.fontColor}
                        fontStyle={`${textItem.isItalic ? 'italic ' : ''}${textItem.isBold ? 'bold' : ''}`.trim() || 'normal'}
                        align={textItem.textAlign}
                        rotation={textItem.rotation}
                        wrap="none"
                        lineHeight={textItem.isVertical ? 1.2 : 1}
                        draggable={true}
                        onClick={() => selectText(textItem.id)}
                        onTap={() => selectText(textItem.id)}
                        onDragEnd={(e) => {
                          const newX = e.target.x();
                          const newY = e.target.y();
                          onTextMove?.(textItem.id, newX, newY);
                        }}
                        onTransformEnd={() => {
                          const node = textNodeRefs.current[textItem.id];
                          if (!node) return;

                          const nextState = getNextTextTransformState({
                            boxWidth: renderedTextWidth,
                            fontSize: textItem.fontSize,
                          }, {
                            x: node.x(),
                            y: node.y(),
                            rotation: node.rotation(),
                            width: node.width(),
                            scaleX: node.scaleX(),
                            scaleY: node.scaleY(),
                          });

                          onTextUpdate?.(textItem.id, nextState);
                          node.scaleX(1);
                          node.scaleY(1);
                        }}
                      />
                      {isSelected && !exportMode && (
                        <Transformer
                          id={`transformer-text-${textItem.id}`}
                          padding={12} // 손잡이 절반. 안쪽 끝이 글씨 가장자리에 닿고 글자를 덮지 않습니다.
                          ref={getTransformerRef(`text:${textItem.id}`)}
                          borderStroke="#967452"
                          borderStrokeWidth={2}
                          anchorSize={24}
                          anchorStroke="#967452"
                          anchorStrokeWidth={2}
                          anchorFill="#FFFFFF"
                          anchorCornerRadius={999}
                          keepRatio={true}
                          flipEnabled={false}
                          enabledAnchors={['top-left', 'top-right', 'bottom-left', 'bottom-right']}
                          boundBoxFunc={(oldBox, newBox) => {
                            if (newBox.width < 10 || newBox.height < 10) {
                              return oldBox;
                            }
                            return newBox;
                          }}
                        />
                      )}
                    </Group>
                  );
                })}
              </Layer>

              {(photoEdit.toolMode === "erase-photo" || photoEdit.toolMode === "erase-cutout") && (
                <Layer listening={false}>
                  <Line
                    ref={brushLineRef}
                    points={[]}
                    stroke={ERASE_PREVIEW_COLOR}
                    strokeWidth={(2 * brushScreenRadius) / stageView.scale}
                    lineCap="round"
                    lineJoin="round"
                  />
                  <Circle
                    ref={brushCursorRef}
                    visible={false}
                    radius={brushScreenRadius / stageView.scale}
                    stroke={BRUSH_CURSOR_STROKE_COLOR}
                    strokeWidth={1.5 / stageView.scale}
                    fill={BRUSH_CURSOR_FILL_COLOR}
                    listening={false}
                  />
                </Layer>
              )}
            </Stage>
            {/* 눌러서 고르기: 옆 카드의 글을 못 보고 지나치지 않게 누를 사진 위에도 띄웁니다. 화면 읽기 안내는 카드가 맡습니다 */}
            {isCutoutPickMode && !exportMode && (
              <div
                aria-hidden="true"
                style={{ position: 'absolute', top: isCanvasGuideSmall ? '6px' : '12px', left: '6px', ...(pickView?.guideSide === 'left' ? { width: `${PICK_GUIDE_SIDE_SPACE - 14}px` } : { right: '6px' }), display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}
              >
                <p className="tutorial-highlight" style={getCanvasGuideStyle(isCanvasGuideSmall)}>
                  {cutoutEdit.pick?.message}
                </p>
              </div>
            )}
            {/* 자리 바꾸기: 칸마다 버튼을 덮어, 사진을 끌거나 새 사진을 넣는 동작과 섞이지 않게 합니다. */}
            {swapImage && (
              <div role="group" aria-label="자리 바꾸기" aria-hidden={isSwapListShown || undefined} data-swap-control style={{ position: 'absolute', inset: 0 }}>
                {swapSlots.map((slot, slotIndex) => {
                  const isOwnSlot = slot.id === swapImage.slotId;
                  const hasPhoto = userImages.some((image) => image.slotId === slot.id);
                  const actionLabel = isOwnSlot ? '취소' : hasPhoto ? '바꾸기' : '옮기기';
                  const slotLabel = isOwnSlot ? '자리 바꾸기 취소' : hasPhoto ? `${slotIndex + 1}번 칸 사진과 바꾸기` : `${slotIndex + 1}번 칸으로 옮기기`;
                  const coverStyle: React.CSSProperties = {
                    position: 'absolute',
                    left: `${stageView.x + slot.x * stageView.scale}px`,
                    top: `${stageView.y + slot.y * stageView.scale}px`,
                    width: `${slot.width * stageView.scale}px`,
                    height: `${slot.height * stageView.scale}px`,
                    boxSizing: 'border-box',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 0,
                    overflow: 'hidden',
                    border: isOwnSlot ? 'none' : 'var(--border-width) dashed var(--linear-neutral-500)',
                    background: isOwnSlot ? 'rgba(255, 255, 255, 0.6)' : hasPhoto ? 'transparent' : 'var(--linear-neutral-700)', // 빈 칸은 '눌러서 사진 넣기'를 가립니다
                  };
                  const coverText = (
                    <span aria-hidden="true" style={{ padding: isSwapListShown ? '0 2px' : '4px 2px', fontSize: '13px', fontWeight: 700, whiteSpace: 'nowrap', color: 'var(--linear-neutral-50)', background: 'var(--linear-neutral-600)' }}>
                      {isSwapListShown ? slotIndex + 1 : actionLabel}
                    </span>
                  );
                  if (isSwapListShown) return <div key={slot.id} style={coverStyle}>{coverText}</div>;
                  return (
                    <button
                      key={slot.id}
                      ref={slot.id === firstSwapTargetId ? firstSwapTargetRef : undefined}
                      type="button"
                      aria-label={slotLabel}
                      onClick={() => handleSwapTargetClick(slot.id)}
                      style={{ ...coverStyle, cursor: 'pointer' }}
                    >
                      {coverText}
                    </button>
                  );
                })}
                {!isCanvasGuideSmall && !isSwapListShown && (
                  <div role="status" style={CANVAS_GUIDE_ROW_STYLE}>
                    <p className="tutorial-highlight" style={getCanvasGuideStyle(false)}>{swapGuide}</p>
                  </div>
                )}
              </div>
            )}
            {/* 비교 버튼을 짧게 눌렀을 때의 안내. 바뀐 사진 위에 띄워 다른 버튼을 밀지 않습니다. */}
            <div role="status" style={CANVAS_GUIDE_ROW_STYLE}>
              {isCompareHintShown && (
                <p className="tutorial-highlight" style={getCanvasGuideStyle(isCanvasGuideSmall)}>꾹 누르고 있는 동안 보여요</p>
              )}
            </div>
          </div>
        </div>

        <div
          ref={setControlPanelElement}
          className={`canvas-control-panel${isInspectorCollapsed ? ' canvas-control-panel--collapsed' : ''}`}
          onKeyDown={handleControlPanelKeyDown}
          style={{
            // 휴대폰 세로에서는 제어판을 스크롤 기준점에서 뺍니다. 그러지 않으면 '자세히'를 펼칠 때 문서가 밀려
            // 누른 버튼이 붙박이 캔버스 뒤로 들어갑니다(ST1-2).
            overflowAnchor: isMobilePortraitLayout ? 'none' : undefined,
            // 스크롤바가 생기고 없어질 때 맨 위의 [되돌리기]가 옆으로 밀리지 않게 그 자리를 늘 비워 둡니다.
            scrollbarGutter: isMobilePortraitLayout || isInspectorCollapsed ? undefined : 'stable',
            minWidth: isPhotoEraseMode && erasePanelWidth !== null ? `${Math.min(erasePanelWidth, erasePanelAvailableWidth ?? erasePanelWidth)}px` : undefined,
            // 768px 이하 낮은 가로: 768px 이하용 CSS(전체 폭·가로 줄바꿈)를 되돌려 세로 목록으로 두고, 캔버스 몫을 남깁니다(Codex 필수 5).
            ...(isNarrowLandscapeLayout ? { maxWidth: '50%', flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'stretch', justifyContent: 'flex-start' } : {}),
          }}
        >
          {(isShortLandscapeLayout || isNarrowLandscapeLayout) && !exportMode && (
            <div className="atelier-mobile-editor-bar atelier-mobile-editor-bar--landscape">
              <div className="atelier-mobile-editor-bar__meta">
                <span className="atelier-mobile-editor-bar__title">{selectedLayout.label}</span>
                <span className={`atelier-chip${filledSlotCount === selectedLayout.slots.length ? ' atelier-chip--sage' : ''}`}>
                  사진 {filledSlotCount}/{selectedLayout.slots.length}
                </span>
              </div>
              {onOpenTutorial && (
                <button
                  type="button"
                  className="linear-button linear-button--secondary linear-button--pill"
                  onClick={onOpenTutorial}
                  style={{ minHeight: '44px', padding: '0 12px', fontSize: '13px', flexShrink: 0 }}
                >
                  사용법
                </button>
              )}
            </div>
          )}
          {/* [다시 살리기]와 비교 버튼은 쓸 수 있을 때만 보입니다. 자리는 비워 두어 [되돌리기]를 연달아 누르는 손 밑이 바뀌지 않습니다. */}
          <div style={{ display: 'flex', gap: '6px', marginBottom: '8px', ...(isTouchStickerLayout || isInspectorCollapsed ? {} : HISTORY_ROW_FIXED_STYLE) }} className="canvas-history-row">
            <button
              ref={undoButtonRef}
              type="button"
              className="linear-button linear-button--secondary"
              onClick={historyControls.onUndo}
              data-analytics-repeat // 여러 번 눌러 쓰는 버튼이라 연타(rage_click)로 세지 않습니다
              disabled={!historyControls.canUndo}
              style={{ flex: 1, minHeight: '44px', minWidth: 'min-content', padding: HISTORY_BUTTON_PADDING, fontSize: '14px' }}
              title={historyControls.canUndo ? '마지막 변경을 되돌립니다 (Ctrl+Z)' : '아직 되돌릴 것이 없어요'}
            >
              되돌리기
            </button>
            <button
              ref={redoButtonRef}
              type="button"
              className="linear-button linear-button--secondary"
              onClick={historyControls.onRedo}
              data-analytics-repeat // 여러 번 눌러 쓰는 버튼이라 연타(rage_click)로 세지 않습니다
              style={{ visibility: historyControls.canRedo ? undefined : 'hidden', flex: 1, minHeight: '44px', minWidth: 'min-content', padding: HISTORY_BUTTON_PADDING, fontSize: '14px', ...historyButtonOneLineStyle }}
              title="방금 되돌린 것을 다시 살려요 (Ctrl+Shift+Z)"
            >
              다시 살리기
            </button>
            {photoEditSections.showBox && (
              <button
                ref={compareButtonRef}
                type="button"
                className={`linear-button linear-button--secondary atelier-compare-btn${!hasEditedPhotos ? ' atelier-compare-btn--hidden' : ''}`}
                onPointerDown={startCompare}
                onPointerUp={endCompare}
                onPointerLeave={endCompare}
                onPointerCancel={endCompare}
                onKeyDown={(event) => {
                  if (!isActivationKey(event.key)) return;
                  event.preventDefault();
                  if (event.repeat) return;
                  startCompare();
                }}
                onKeyUp={(event) => {
                  if (!isActivationKey(event.key)) return;
                  event.preventDefault();
                  endCompare();
                }}
                onBlur={endCompare}
                aria-pressed={photoEdit.compareHeld}
                aria-describedby="compare-description"
                data-analytics-label="누르는 동안 원래 사진" // 화면 글자를 바꿔도 사용 기록이 이어지게 이름을 지킵니다
                title={COMPARE_DESCRIPTION}
                onContextMenu={(event) => event.preventDefault()}
                style={{
                  visibility: hasEditedPhotos ? undefined : 'hidden',
                  flex: 1.4,
                  minHeight: '44px',
                  minWidth: '44px',
                  padding: HISTORY_BUTTON_PADDING,
                  fontSize: '14px',
                  touchAction: 'none',
                  userSelect: 'none',
                  ...historyButtonOneLineStyle
                }}
              >
                {/* 누르고 있어야 보인다는 것을 글자로 알립니다. 휴대폰 세로는 줄이 좁아 짧은 글자를 쓰고(60px 안, UX6-4), 짧게 누르면 안내를 띄웁니다. */}
                {isMobilePortraitLayout ? '전후 비교' : '꾹 눌러 비교'}
              </button>
            )}
            <span id="compare-description" hidden>{COMPARE_DESCRIPTION}</span>
          </div>
          {isInspectorCollapsed ? (
            <>
              <h2 className="sr-only">{inspectorHeading}</h2>
              {onToggleDesktopInspector && (
                <button
                  type="button"
                  className="linear-button linear-button--secondary atelier-inspector-toggle"
                  aria-expanded={false}
                  onClick={onToggleDesktopInspector}
                >
                  <span>{selectedSticker ? '스티커 편집 펼치기' : selectedImage ? '사진 편집 펼치기' : '사진·프레임 편집 펼치기'}</span>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>
              )}
              <div
                role="group"
                aria-labelledby="slot-list-title"
                className={isSlotListFocused ? undefined : 'sr-only'}
                style={isSlotListFocused ? SLOT_LIST_VISIBLE_STYLE : undefined}
                onFocus={() => setIsSlotListFocused(true)}
                onBlur={(event) => {
                  if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
                  setIsSlotListFocused(false);
                }}
              >
                <p id="slot-list-title" className={isSlotListFocused ? undefined : 'sr-only'} style={isSlotListFocused ? { margin: 0, fontSize: '14px', color: 'var(--linear-neutral-50)' } : undefined}>칸에 사진 넣기</p>
                {selectedLayout.slots.map((slot, slotIndex) => {
                  const hasPhoto = userImages.some((image) => image.slotId === slot.id);
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      className="linear-button linear-button--secondary"
                      onClick={() => handleSlotClick(slot.id)}
                      style={{ minHeight: '44px', fontSize: '14px' }}
                    >
                      {getSlotButtonLabel(slotIndex, hasPhoto)}
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <div className="atelier-inspector-head">
                <h2 className="atelier-panel-title">{inspectorHeading}</h2>
                {isDesktopInspectorManuallyExpanded && onToggleDesktopInspector && (
                  <button
                    type="button"
                    className="linear-button linear-button--secondary linear-button--pill"
                    aria-expanded={true}
                    onClick={onToggleDesktopInspector}
                    style={{ minHeight: '34px', padding: '0 10px', fontSize: '13px' }}
                  >
                    접기
                  </button>
                )}
              </div>

              {photoImagesState.kind === 'failed' && (() => {
                const failedSlots = photoImagesState.imageIds
                  .map((failedId) => {
                    const failedImg = userImages.find((img) => img.id === failedId);
                    if (!failedImg) return null;
                    const slotIndex = selectedLayout.slots.findIndex((slot) => slot.id === failedImg.slotId);
                    return slotIndex >= 0 ? { slotId: failedImg.slotId, slotNumber: slotIndex + 1 } : null;
                  })
                  .filter((entry): entry is { slotId: string; slotNumber: number } => entry !== null)
                  .sort((left, right) => left.slotNumber - right.slotNumber);
                const firstFailedSlot = failedSlots[0] ?? null;
                const slotLabelText = failedSlots.length > 0
                  ? `${failedSlots.map((item) => `${item.slotNumber}번`).join('·')} 칸 사진을 불러오지 못했어요. JPG나 PNG 사진으로 다시 골라 주세요.`
                  : '불러오지 못한 사진이 있어요. JPG나 PNG 사진으로 다시 골라 주세요.';
                return (
                  <div role="status" className="atelier-inline-status atelier-inline-status--warning" style={{ display: 'flex', flexDirection: 'column', gap: '6px', margin: 0, fontSize: '13.5px' }}>
                    <p style={{ margin: 0, color: 'inherit', fontSize: 'inherit' }}>{slotLabelText}</p>
                    {firstFailedSlot && (
                      <button
                        type="button"
                        className="linear-button linear-button--secondary"
                        onClick={() => requestPhotoForSlot(firstFailedSlot.slotId)}
                        style={{ minHeight: '44px', fontSize: '13.5px' }}
                      >
                        {firstFailedSlot.slotNumber}번 칸 사진 다시 고르기
                      </button>
                    )}
                  </div>
                );
              })()}

              {/* 잘못 넣은 사진은 빼지 않고 바로 바꿉니다. 가장 자주 쓰는 사진 조작이라 맨 위에 두고, [이 사진 빼기]는 맨 아래에 떨어뜨립니다. */}
              {selectedImage && !isPhotoEraseMode && !isCutoutPickMode && (
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    className="linear-button linear-button--secondary"
                    onClick={() => requestPhotoForSlot(selectedImage.slotId)}
                    style={{ ...PHOTO_PANEL_BUTTON_STYLE, flex: 2, minWidth: 'min-content', padding: HISTORY_BUTTON_PADDING }}
                  >
                    다른 사진으로 바꾸기
                  </button>
                  {selectedLayout.slots.length > 1 && (
                    <button
                      ref={swapButtonRef}
                      type="button"
                      data-swap-control
                      className="linear-button linear-button--secondary"
                      onClick={isSwapMode ? () => setSwapStart(null) : handleSwapStart}
                      style={{ ...PHOTO_PANEL_BUTTON_STYLE, flex: 1, minWidth: 'min-content', padding: HISTORY_BUTTON_PADDING }}
                    >
                      {isSwapMode ? '바꾸기 취소' : '자리 바꾸기'}
                    </button>
                  )}
                </div>
              )}
              {/* 작은 캔버스에서는 안내가 누를 칸을 가리므로 방금 누른 버튼 바로 아래(목록에서 고를 때는 목록 위)에 보입니다. */}
              {isSwapMode && (isCanvasGuideSmall || isSwapListShown) && (
                <p role="status" className="linear-status--warning" style={{ margin: 0, padding: '8px 12px', fontSize: '16px', fontWeight: 800, textAlign: 'center', wordBreak: 'keep-all', width: 0, minWidth: '100%', boxSizing: 'border-box' }}>{swapGuide}</p>
              )}
              {/* 첫 고르기: 못 찾았을 때 칸 사진을 눌러 고르게 하는 안내(설계 5.2).
                  긴 안내(준비 실패 등)가 제어판을 넓혀 누를 사진을 옮기지 않게, 제어판 너비 안에서 줄바꿈합니다. */}
              {cutoutEdit.pick && cutoutEdit.pick.stickerId === null && (
                <div style={{
                  borderTop: '1px solid var(--atelier-line)',
                  paddingTop: '10px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  width: 0,
                  minWidth: '100%',
                  boxSizing: 'border-box'
                }}>
                  <h3 style={{ margin: '0', fontSize: '14.5px', color: 'var(--linear-neutral-50)' }}>{CUTOUT_COPY.sectionTitle}</h3>
                  <p
                    role="status"
                    style={{ margin: 0, fontSize: '14px', color: 'var(--linear-secondary-300)' }}
                  >
                    {cutoutEdit.pick.message}
                  </p>
                  <button
                    ref={cutoutEdit.firstPickCancelRef}
                    type="button"
                    className="linear-button linear-button--secondary"
                    onClick={cutoutEdit.onPickCancel}
                    style={PHOTO_PANEL_BUTTON_STYLE}
                  >
                    {CUTOUT_COPY.cancel}
                  </button>
                </div>
              )}
              {/* 칸 버튼 목록: 키보드로 들어오면 보이고, 마우스 손님에게는 숨깁니다(설계 7.4). 자리 바꾸기에서 칸이 작으면 모두에게 보이고 자리를 바꿉니다. */}
              <div
                role="group"
                aria-labelledby="slot-list-title"
                data-swap-control={isSwapListShown || undefined}
                className={isSwapListShown || isSlotListFocused ? undefined : 'sr-only'}
                style={isSwapListShown ? SWAP_LIST_STYLE : isSlotListFocused ? SLOT_LIST_VISIBLE_STYLE : undefined}
                onFocus={() => setIsSlotListFocused(true)}
                onBlur={(event) => {
                  if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
                  setIsSlotListFocused(false);
                }}
              >
                <p id="slot-list-title" className={isSwapListShown || !isSlotListFocused ? 'sr-only' : undefined} style={isSwapListShown || !isSlotListFocused ? undefined : { margin: 0, fontSize: '14px', color: 'var(--linear-neutral-50)' }}>{isSwapListShown ? '자리 바꾸기' : '칸에 사진 넣기'}</p>
                {selectedLayout.slots.map((slot, slotIndex) => {
                  const hasPhoto = userImages.some((image) => image.slotId === slot.id);
                  const swapLabel = slot.id === swapImage?.slotId ? '취소' : hasPhoto ? `${slotIndex + 1}번 칸과 바꾸기` : `${slotIndex + 1}번 칸으로 옮기기`;
                  return (
                    <button
                      key={slot.id}
                      ref={isSwapListShown && slot.id === firstSwapTargetId ? firstSwapTargetRef : undefined}
                      type="button"
                      className="linear-button linear-button--secondary"
                      onClick={() => (isSwapListShown ? handleSwapTargetClick(slot.id) : handleSlotClick(slot.id))}
                      style={{ minHeight: '44px', fontSize: '14px', ...(isSwapListShown ? { padding: '0 4px' } : {}) }}
                    >
                      {isSwapListShown ? swapLabel : getSlotButtonLabel(slotIndex, hasPhoto)}
                    </button>
                  );
                })}
              </div>

              {isPhotoDeletedNoticeVisible && (
                <div role="status" className="atelier-inline-undo-bar">
                  <span style={{ fontSize: '13.5px', color: 'var(--atelier-ink)' }}>사진을 뺐어요</span>
                  {onUndoPhotoDelete && (
                    <button
                      ref={photoDeleteUndoButtonRef}
                      type="button"
                      className="linear-button linear-button--secondary"
                      onClick={(event) => {
                        const isKeyboardFocused = event.detail === 0 || event.currentTarget.matches(':focus-visible');
                        onUndoPhotoDelete();
                        if (isKeyboardFocused) {
                          window.requestAnimationFrame(() => {
                            stageWrapperRef.current?.focus({ preventScroll: true });
                          });
                        }
                      }}
                      style={{ minHeight: '44px', minWidth: '44px', fontSize: '13.5px', padding: '0 12px' }}
                    >
                      되돌리기
                    </button>
                  )}
                </div>
              )}

              {emptySlotCount >= 2 && !isPhotoEraseMode && !isCutoutPickMode && !selectedSticker && !onRequestImageImport && onBatchImageUpload && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <button
                    type="button"
                    data-analytics-label="사진 한 번에 넣기"
                    className={`linear-button linear-button--secondary${userImages.length === 0 ? ' atelier-accent-action' : ''}`}
                    onClick={() => multiFileInputRef.current?.click()}
                    style={{ ...PHOTO_PANEL_BUTTON_STYLE, minHeight: userImages.length === 0 ? '48px' : '44px', width: '100%', gap: '8px' }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="3" y="3" width="18" height="18" rx="2" />
                      <circle cx="8.5" cy="8.5" r="1.5" />
                      <polyline points="21 15 16 10 5 21" />
                    </svg>
                    사진 한 번에 넣기 (빈 칸 {emptySlotCount}개)
                  </button>
                  {userImages.length === 0 && (
                    <p style={{ margin: 0, fontSize: '12.5px', lineHeight: 1.35, color: 'var(--atelier-muted)', textAlign: 'center' }}>
                      여러 장을 한 번에 골라 빈 칸을 바로 채울 수 있어요.
                    </p>
                  )}
                </div>
              )}
              {userImages.length === 0 && emptySlotCount === 1 && selectedLayout.slots.length === 1 && !isPhotoEraseMode && !isCutoutPickMode && !selectedSticker && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <button
                    type="button"
                    data-analytics-label="빈 칸 사진 넣기"
                    className="linear-button linear-button--secondary atelier-accent-action"
                    onClick={() => handleSlotClick(selectedLayout.slots[0].id)}
                    style={{ ...PHOTO_PANEL_BUTTON_STYLE, minHeight: '48px', width: '100%', gap: '8px' }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="3" y="3" width="18" height="18" rx="2" />
                      <circle cx="8.5" cy="8.5" r="1.5" />
                      <polyline points="21 15 16 10 5 21" />
                    </svg>
                    사진 넣기
                  </button>
                </div>
              )}
              {isPhotoEraseMode && (
                <div
                  className="atelier-erase-section"
                  role="group"
                  aria-labelledby="erase-mode-title"
                >
                  <div className="atelier-erase-section__head">
                    <h3 id="erase-mode-title" style={{ margin: 0, fontSize: '15px', color: 'var(--atelier-ink)' }}>바닥 얼룩 지우는 중</h3>
                    <span className="atelier-chip atelier-chip--bronze">지우기 모드</span>
                  </div>
                  {renderBrushControls("얼룩을 손가락(마우스)으로 칠하세요. 손을 떼면 지워져요.")}
                </div>
              )}

              {!isPhotoEraseMode && (
                <>
                  {selectedImage && photoEditSections.showAdjust && !isCutoutPickMode && (
                    <button
                      ref={tutorialAnchorRefs?.face}
                      type="button"
                      className={`linear-button linear-button--secondary${photoEdit.isFaceGuideOpen ? ' tutorial-highlight' : ''}`}
                      aria-expanded={retouch.active}
                      aria-controls={retouch.active ? 'face-retouch-dialog' : undefined}
                      disabled={!faceSource}
                      onClick={retouch.open}
                      style={{ ...PHOTO_PANEL_BUTTON_STYLE, width: '100%', gap: '8px' }}
                    >
                      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3M8 9v1m8-1v1m-8 4q4 5 8 0" />
                      </svg>
                      AI 얼굴 보정
                      {faceCount > 0 && <span className="atelier-chip atelier-chip--sage">{faceCount}명 보정</span>}
                    </button>
                  )}
                  {selectedImage && photoEditSections.showErase && (
                    <div ref={tutorialAnchorRefs?.erase} style={{ display: 'flex', flexDirection: 'column', gap: '4px', width: '100%', boxSizing: 'border-box' }}>
                      <button
                        ref={eraseStartButtonRef}
                        type="button"
                        className="linear-button linear-button--secondary"
                        aria-describedby={selectedImage.edits.erase.length === 0 ? 'erase-start-guide' : undefined}
                        onClick={(event) => {
                          eraseFocusTargetRef.current = getEraseModeFocusTarget({ change: "enter", isKeyboardFocused: event.detail === 0 });
                          setShowCustomPalette(false);
                          setErasePanelWidth(controlPanelRef.current?.getBoundingClientRect().width ?? null);
                          setPhotoEraseBrushSize(getDefaultBrushSize(getErasePhotoScreenWidth(selectedImage)));
                          photoEdit.onToolModeChange("erase-photo");
                        }}
                        style={{ width: '100%', minHeight: '44px', gap: '8px', fontSize: '14.5px' }}
                      >
                        <svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M14 3l7 7-9 9-7-7z" />
                          <path d="M9 8l7 7" />
                          <path d="M3 22h18" />
                        </svg>
                        바닥 얼룩 지우기
                      </button>
                      {selectedImage.edits.erase.length === 0 && (
                        <p id="erase-start-guide" style={{ margin: 0, fontSize: '12.5px', lineHeight: 1.35, color: 'var(--atelier-muted)' }}>누른 뒤 얼룩을 칠하면 지워져요.</p>
                      )}
                    </div>
                  )}

                  {selectedImage && photoEditSections.showAdjust && (
                    <div
                      ref={tutorialAnchorRefs?.color}
                      role="group"
                      aria-labelledby="photo-color-title"
                      style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '100%', boxSizing: 'border-box', borderTop: '1px solid var(--atelier-line)', paddingTop: '8px' }}
                    >
                      <div className="atelier-inspector-section-head">
                        <h3 id="photo-color-title" style={{ margin: 0, fontSize: '14.5px', color: 'var(--atelier-ink)' }}>사진 색</h3>
                        <button
                          type="button"
                          className="linear-button linear-button--secondary linear-button--pill atelier-inspector-detail-btn"
                          onClick={() => setIsAdjustDetailOpen(!isAdjustDetailOpen)}
                          aria-expanded={isAdjustDetailOpen}
                        >
                          {isAdjustDetailOpen ? '접기' : '자세히'}
                        </button>
                      </div>
                      {isDefaultPhotoEdits(selectedImage.edits) && (
                        <p style={{ margin: 0, fontSize: '12.5px', lineHeight: 1.35, color: 'var(--atelier-muted)' }}>
                          누르면 바로 바뀌고 [되돌리기]로 돌아가요.
                        </p>
                      )}
                      <div className="atelier-preset-strip">
                        {PHOTO_PRESETS.map((preset) => {
                          const isPresetSelected = selectedImage.edits.presetId === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              className="linear-button linear-button--secondary atelier-preset-btn"
                              aria-pressed={isPresetSelected}
                              onClick={() => photoEdit.onEditsChange(selectedImage.id, applyPresetToEdits(selectedImage.edits, preset.id))}
                            >
                              {isPresetSelected ? <span aria-hidden="true">✓</span> : null}
                              <span>{preset.label}</span>
                            </button>
                          );
                        })}
                      </div>

                  {userImages.length >= 2 && (
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <button
                        type="button"
                        className="linear-button linear-button--secondary"
                        onClick={() => {
                          photoEdit.onApplyAdjustToAll(selectedImage.id);
                          setAppliedToAllCount(userImages.length);
                        }}
                        style={PHOTO_PANEL_BUTTON_STYLE}
                      >
                        모든 사진에 적용
                      </button>
                      <div role="status">
                        {appliedToAllCount !== null && (
                          <p
                            className="linear-status--success"
                            style={{ margin: '6px 0 0', fontSize: '13.5px' }}
                          >
                            사진 {appliedToAllCount}장에 적용했어요
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {isAdjustDetailOpen && PHOTO_ADJUST_FIELDS.map((field) => {
                    const adjustValue = selectedImage.edits.adjust[field.key];
                    const isMinDisabled = adjustValue <= field.min;
                    const isMaxDisabled = adjustValue >= field.max;
                    return (
                      <div key={field.key} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <p style={{ fontSize: '14px', width: '64px', margin: 0, color: 'var(--linear-secondary-300)' }}>{field.label}</p>
                        <button
                          type="button"
                          className="linear-button linear-button--secondary"
                          aria-label={`${field.label} 줄이기`}
                          disabled={isMinDisabled}
                          {...bindHoldRepeat(
                            `adjust-${field.key}-down`,
                            () => photoEdit.onEditsChange(selectedImage.id, stepAdjustField(selectedImage.edits, field.key, -1)),
                            isMinDisabled,
                          )}
                          style={{ minWidth: '44px', ...PHOTO_PANEL_BUTTON_STYLE }}
                        >
                          −
                        </button>
                        <span style={{ minWidth: '28px', textAlign: 'center', fontSize: '14px', color: 'var(--linear-neutral-50)' }}>{adjustValue}</span>
                        <button
                          type="button"
                          className="linear-button linear-button--secondary"
                          aria-label={`${field.label} 늘리기`}
                          disabled={isMaxDisabled}
                          {...bindHoldRepeat(
                            `adjust-${field.key}-up`,
                            () => photoEdit.onEditsChange(selectedImage.id, stepAdjustField(selectedImage.edits, field.key, 1)),
                            isMaxDisabled,
                          )}
                          style={{ minWidth: '44px', ...PHOTO_PANEL_BUTTON_STYLE }}
                        >
                          +
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {selectedImage && (
                <div
                  role="group"
                  aria-labelledby="photo-position-title"
                  style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '100%', boxSizing: 'border-box', borderTop: '1px solid var(--atelier-line)', paddingTop: '8px' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <h3 id="photo-position-title" style={{ margin: 0, fontSize: '14.5px', color: 'var(--atelier-ink)' }}>사진 크기와 위치</h3>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <label htmlFor="photo-scale-input" style={{ color: 'var(--atelier-muted)', fontSize: '13.5px' }}>크기</label>
                      <input
                        id="photo-scale-input"
                        type="number"
                        className="linear-input atelier-scale-input"
                        value={getScalePercent(selectedImage.scaleX)}
                        onChange={(e) => {
                          const nextScale = getScaleFromPercent(parseFloat(e.target.value));
                          if (nextScale === null) return;
                          handleImageTransform(selectedImage.id, { scaleX: nextScale, scaleY: nextScale });
                        }}
                        min="10"
                        step="10"
                        title="사진 크기(%)"
                      />
                      <span style={{ color: 'var(--atelier-muted)', fontSize: '13.5px' }}>%</span>
                    </div>
                  </div>
                  <div className="atelier-position-actions">
                    <button
                      type="button"
                      className="linear-button linear-button--secondary atelier-position-action-btn"
                      onClick={() => rotateSelectedImageBy(-90)}
                    >
                      왼쪽으로 돌리기
                    </button>
                    <button
                      type="button"
                      className="linear-button linear-button--secondary atelier-position-action-btn"
                      onClick={() => rotateSelectedImageBy(90)}
                    >
                      오른쪽으로 돌리기
                    </button>
                    <button
                      type="button"
                      className="linear-button linear-button--secondary atelier-position-detail-btn"
                      onClick={() => setIsPositionDetailOpen(!isPositionDetailOpen)}
                      aria-expanded={isPositionDetailOpen}
                    >
                      {isPositionDetailOpen ? '접기' : '자세히'}
                    </button>
                  </div>
                  {isPositionDetailOpen && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <p style={{ margin: 0, fontSize: '14px', color: 'var(--linear-secondary-300)' }}>사진 옮기기</p>
                      <div className="atelier-move-grid">
                        {MOVE_BUTTONS.map((moveButton) => (
                          <button
                            key={moveButton.label}
                            type="button"
                            className="linear-button linear-button--secondary"
                            {...bindHoldRepeat(`photo-move-${moveButton.label}`, () => moveSelectedImageBy(moveButton.delta))}
                            style={PHOTO_DETAIL_BUTTON_STYLE}
                          >
                            {moveButton.label}
                          </button>
                        ))}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        <button
                          type="button"
                          className="linear-button linear-button--secondary"
                          {...bindHoldRepeat('photo-tilt-left', () => rotateSelectedImageBy(-KEYBOARD_ROTATE_STEP))}
                          style={PHOTO_DETAIL_BUTTON_STYLE}
                        >
                          왼쪽으로 기울이기
                        </button>
                        <button
                          type="button"
                          className="linear-button linear-button--secondary"
                          {...bindHoldRepeat('photo-tilt-right', () => rotateSelectedImageBy(KEYBOARD_ROTATE_STEP))}
                          style={PHOTO_DETAIL_BUTTON_STYLE}
                        >
                          오른쪽으로 기울이기
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

          {!selectedLayout.isFrameColorLocked && (
            !selectedSticker && (
            <div ref={tutorialAnchorRefs?.frameColor} style={{ borderTop: selectedImage ? '1px solid var(--atelier-line)' : undefined, paddingTop: selectedImage ? '8px' : undefined }}>
              <div ref={paletteAnchorRef} style={{ marginBottom: isFrameColorOpen ? 8 : 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <button
                    type="button"
                    className="linear-button linear-button--secondary"
                    aria-expanded={isFrameColorOpen}
                    onClick={() => {
                      setIsFrameColorOpen((open) => !open);
                      setShowCustomPalette(false);
                    }}
                    style={{ flex: 1, minHeight: '44px', fontSize: '14px' }}
                  >
                    프레임 색 바꾸기
                  </button>
                  {isFrameColorOpen && (
                    <button
                      ref={customPickButtonRef}
                      type="button"
                      className="linear-button linear-button--secondary"
                      style={{ minHeight: '44px', padding: '0 12px', fontSize: '13.5px', flexShrink: 0 }}
                      onClick={() => setShowCustomPalette((v) => !v)}
                      aria-expanded={showCustomPalette}
                    >
                      직접 선택
                    </button>
                  )}
                </div>
                {showCustomPalette && (
                  <div
                    style={{
                      marginTop: 8,
                      paddingTop: 10,
                      borderTop: '1px solid var(--atelier-line)',
                    }}
                    role="group"
                    aria-label="원형 색상 팔레트"
                  >
                    <div style={{ position: 'relative' }}>
                      <canvas
                        ref={paletteCanvasRef}
                        onClick={handlePalettePick}
                        onMouseMove={handlePaletteMove}
                        onMouseLeave={handlePaletteLeave}
                        style={{
                          display: 'block',
                          width: 160,
                          height: 160,
                          cursor: 'crosshair',
                          borderRadius: '50%',
                        }}
                      />
                      {palettePreview.visible && (
                        <div
                          style={{
                            position: 'absolute',
                            left: palettePreview.x - 16,
                            top: palettePreview.y - 16,
                            width: 32,
                            height: 32,
                            borderRadius: '999px',
                            background: palettePreview.color,
                            border: '2px solid #FFFFFF',
                            boxShadow: '0 2px 8px rgba(34, 29, 25, 0.22)',
                            pointerEvents: 'none',
                          }}
                          aria-hidden
                          title={palettePreview.color}
                        />
                      )}
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginTop: '10px', fontSize: '13.5px', color: 'var(--atelier-muted)' }}>
                      <span>키보드로 색 고르기</span>
                      <input
                        type="color"
                        className="linear-input"
                        aria-label="프레임 색 직접 입력"
                        value={frameColor}
                        onChange={(event) => onFrameColorChange?.(event.target.value)}
                        style={{ width: '44px', height: '44px', borderRadius: '8px' }}
                      />
                    </label>
                  </div>
                )}
              </div>
              {/* 쉬운 팔레트: 외부 설정 기반 스와치 */}
              {isFrameColorOpen && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {presetColors.map((color) => {
                    const isSelected = color.toLowerCase() === frameColor.toLowerCase();
                    return (
                      <button
                        key={color}
                        type="button"
                        aria-label={getSwatchName(color)}
                        aria-pressed={isSelected}
                        className="linear-button linear-button--secondary atelier-frame-color-swatch"
                        onClick={() => onFrameColorChange?.(color)}
                        style={{
                          backgroundColor: color,
                          border: isSelected ? '2px solid var(--atelier-ink)' : '1px solid rgba(34, 29, 25, 0.2)',
                          boxShadow: isSelected ? '0 0 0 2px var(--atelier-focus-ring)' : 'none',
                          color: getReadableMarkColor(color),
                        }}
                        title={getSwatchName(color)}
                      >
                        {isSelected ? <span aria-hidden="true">✓</span> : null}
                      </button>
                    );
                  })}
                </div>
              )}
              {/* 기본 컬러 인풋 제거: 커스텀 원형 팔레트 사용 */}
            </div>
            )
          )}

          {/* 내 사진 스티커는 메뉴를 열어야만 보였습니다. 사진을 고른 자리에서 바로 만들 수 있게 합니다. */}
          {selectedImage && cutoutEdit.onCreate && (
            <button
              type="button"
              className="linear-button linear-button--secondary"
              onClick={() => cutoutEdit.onCreate?.(selectedImage.id)}
              style={{ ...PHOTO_PANEL_BUTTON_STYLE, width: '100%' }}
            >
              {CUTOUT_COPY.fromPhoto}
            </button>
          )}

          {/* 사진 빼기 버튼 */}
          {selectedImage && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <button
                type="button"
                className="linear-button linear-button--danger"
                onClick={(event) => {
                  isPhotoDeleteFocusRequestedRef.current = event.detail === 0 || event.currentTarget.matches(':focus-visible');
                  onImageDelete?.(selectedImage.id);
                }}
                style={{
                  minHeight: '44px',
                  width: '100%',
                  padding: '0 12px',
                  fontSize: '14px',
                }}
              >
                이 사진 빼기
              </button>
            </div>
          )}
            </>
          )}

          {/* 선택된 스티커 편집 도구 */}
          {selectedSticker && (
            <div style={{
              borderTop: '1px solid var(--atelier-line)',
              paddingTop: '10px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}>

              {!selectedSticker.cutout && onStartStickerReplace && (
                <button
                  type="button"
                  data-analytics-label="다른 스티커로 바꾸기"
                  className="linear-button linear-button--secondary atelier-accent-action"
                  onClick={onStartStickerReplace}
                  style={{ ...PHOTO_PANEL_BUTTON_STYLE, width: '100%' }}
                >
                  다른 모양으로 바꾸기
                </button>
              )}

              {/* 낮은 가로 화면에서도 고른 직후 버튼이 다 보이게 안내보다 위에 둡니다 */}
              <div role="group" aria-label="스티커 크기" style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  className="linear-button linear-button--secondary"
                  data-focus-return="sticker-edit"
                  {...bindHoldRepeat('sticker-scale-down', () => scaleSelectedStickerBy(1 / STICKER_SCALE_FACTOR))}
                  style={{ ...PHOTO_PANEL_BUTTON_STYLE, flex: 1 }}
                >
                  작게
                </button>
                <button
                  type="button"
                  className="linear-button linear-button--secondary"
                  {...bindHoldRepeat('sticker-scale-up', () => scaleSelectedStickerBy(STICKER_SCALE_FACTOR))}
                  style={{ ...PHOTO_PANEL_BUTTON_STYLE, flex: 1 }}
                >
                  크게
                </button>
              </div>
              {/* 가운데 것을 오린 스티커: 원한 것이 아닐 수 있어, 크기 버튼 바로 아래에서 알리고 바꾸는 버튼을 잇습니다 */}
              {isCenterNoticeShown && (
                <p
                  role="status"
                  data-center-cutout-notice
                  className={cutoutEdit.isCenterCutout ? 'linear-status--warning' : undefined}
                  style={{ margin: 0, padding: cutoutEdit.isCenterCutout ? '8px' : 0, fontSize: '14px', width: 0, minWidth: '100%', boxSizing: 'border-box' }}
                >
                  {cutoutEdit.isCenterCutout ? CUTOUT_COPY.centerUsed : CUTOUT_COPY.centerCheck}
                </p>
              )}
              {!isCenterNoticeShown && stickerMoveGuide}

              {selectedSticker.cutout && (() => {
                const cutout = selectedSticker.cutout;
                const outline = cutout.outline;
                const pick = cutoutEdit.pick?.stickerId === selectedSticker.id ? cutoutEdit.pick : null;

                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {isCutoutCacheMissing && (
                      <p style={{ margin: 0, fontSize: '14px', color: 'var(--linear-secondary-300)', width: 0, minWidth: '100%', boxSizing: 'border-box' }}>{CUTOUT_COPY.cacheMissing}</p>
                    )}
                    <button
                      type="button"
                      className="linear-button linear-button--secondary"
                      data-center-cutout-pick={isCenterNoticeShown ? '' : undefined}
                      onClick={() => cutoutEdit.onPickStart(selectedSticker.id)}
                      disabled={isCutoutPickDisabled}
                      style={PHOTO_PANEL_BUTTON_STYLE}
                    >
                      {CUTOUT_COPY.pickOne}
                    </button>
                    {cutoutSourcePhotoMissing && (
                      <p style={{ margin: 0, fontSize: '14px', color: 'var(--linear-secondary-300)', width: 0, minWidth: '100%', boxSizing: 'border-box' }}>{CUTOUT_COPY.pickNeedsPhoto}</p>
                    )}
                    {getCutoutPickButtons(cutout).includes("everyone") && (
                      <button
                        type="button"
                        className="linear-button linear-button--secondary"
                        onClick={() => cutoutEdit.onRegenerate(selectedSticker.id, { target: { kind: "everyone" } })}
                        disabled={isCutoutCacheMissing}
                        style={PHOTO_PANEL_BUTTON_STYLE}
                      >
                        {CUTOUT_COPY.everyone}
                      </button>
                    )}
                    {pick && (
                      <>
                        {/* 긴 안내(못 찾음·준비 실패)가 제어판을 넓혀 누를 사진을 옮기지 않게 제어판 너비 안에서 줄바꿈합니다 */}
                        <p
                          role="status"
                          style={{ margin: 0, fontSize: '14px', color: 'var(--linear-secondary-300)', width: 0, minWidth: '100%', boxSizing: 'border-box' }}
                        >
                          {pick.message}
                        </p>
                        <button
                          type="button"
                          className="linear-button linear-button--secondary"
                          onClick={cutoutEdit.onPickCancel}
                          style={PHOTO_PANEL_BUTTON_STYLE}
                        >
                          {CUTOUT_COPY.cancel}
                        </button>
                      </>
                    )}
                    {isCenterNoticeShown && stickerMoveGuide}
                    <button
                      type="button"
                      className="linear-button linear-button--secondary"
                      onClick={() => cutoutEdit.onRegenerate(selectedSticker.id, { outline: !outline })}
                      aria-pressed={outline}
                      disabled={isCutoutCacheMissing}
                      style={PHOTO_PANEL_BUTTON_STYLE}
                    >
                      {outline ? <span aria-hidden="true">✓ </span> : null}
                      {CUTOUT_COPY.outline}
                    </button>
                    {photoEdit.toolMode !== "erase-cutout" ? (
                      <button
                        type="button"
                        className="linear-button linear-button--secondary"
                        onClick={() => photoEdit.onToolModeChange("erase-cutout")}
                        disabled={isCutoutCacheMissing}
                        style={PHOTO_PANEL_BUTTON_STYLE}
                      >
                        {CUTOUT_COPY.eraser}
                      </button>
                    ) : renderBrushControls(
                      cutoutBrushAction === "restore" ? CUTOUT_COPY.restoreGuide : CUTOUT_COPY.eraserGuide,
                      <div
                        role="group"
                        aria-label={CUTOUT_COPY.eraser + "·" + CUTOUT_COPY.restore}
                        style={{ display: "flex", gap: "6px" }}
                      >
                        {(["erase", "restore"] as const).map((action) => {
                          const isActionSelected = cutoutBrushAction === action;
                          return (
                            <button
                              key={action}
                              type="button"
                              className="linear-button linear-button--secondary"
                              aria-pressed={isActionSelected}
                              onClick={() => setCutoutBrushAction(action)}
                              style={{ flex: 1, minHeight: "44px", fontSize: "14px" }}
                            >
                              {action === "erase" ? CUTOUT_COPY.eraser : CUTOUT_COPY.restore}
                            </button>
                          );
                        })}
                      </div>,
                    )}
                    <button
                      type="button"
                      className="linear-button linear-button--secondary"
                      onClick={() => cutoutEdit.onRegenerate(selectedSticker.id, getRestartChanges(cutout))}
                      disabled={isCutoutCacheMissing}
                      style={PHOTO_PANEL_BUTTON_STYLE}
                    >
                      {CUTOUT_COPY.restart}
                    </button>
                    {cutoutEdit.errorMessage && (
                      <p
                        className="linear-status--warning"
                        style={{ margin: 0, fontSize: '14px', width: 0, minWidth: '100%', boxSizing: 'border-box' }}
                      >
                        {cutoutEdit.errorMessage}
                      </p>
                    )}
                    {cutoutEdit.onSave && (
                      <button
                        type="button"
                        className="linear-button linear-button--secondary"
                        onClick={(event) => cutoutEdit.onSave?.(selectedSticker.id, event.currentTarget)}
                        style={PHOTO_PANEL_BUTTON_STYLE}
                      >
                        {CUTOUT_COPY.saveSticker}
                      </button>
                    )}
                  </div>
                );
              })()}

              {/* 반전 버튼 */}
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  className="linear-button linear-button--secondary"
                  onClick={() => onStickerUpdate?.(selectedSticker.id, { flipX: !selectedSticker.flipX })}
                  aria-pressed={Boolean(selectedSticker.flipX)}
                  style={{
                    flex: 1,
                    minHeight: stickerControlHeight,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                    minWidth: 0,
                    padding: '0 6px',
                    fontSize: '14px',
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="7 2 3 6 7 10" />
                    <polyline points="17 2 21 6 17 10" />
                    <line x1="3" y1="6" x2="21" y2="6" />
                  </svg>
                  {selectedSticker.flipX ? <span aria-hidden="true">✓ </span> : null}
                  좌우 뒤집기
                </button>
                <button
                  type="button"
                  className="linear-button linear-button--secondary"
                  onClick={() => onStickerUpdate?.(selectedSticker.id, { flipY: !selectedSticker.flipY })}
                  aria-pressed={Boolean(selectedSticker.flipY)}
                  style={{
                    flex: 1,
                    minHeight: stickerControlHeight,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                    minWidth: 0,
                    padding: '0 6px',
                    fontSize: '14px',
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="2 7 6 3 10 7" />
                    <polyline points="2 17 6 21 10 17" />
                    <line x1="6" y1="3" x2="6" y2="21" />
                  </svg>
                  {selectedSticker.flipY ? <span aria-hidden="true">✓ </span> : null}
                  위아래 뒤집기
                </button>
              </div>

              {/* 색상 틴트 */}
              {!selectedSticker.cutout && (
                <div>
                  <p style={{ fontSize: '14px', color: 'var(--linear-secondary-300)', margin: '0 0 6px 0' }}>색 바꾸기</p>
                  <div className="atelier-sticker-color-row">
                    <label
                      className="linear-button linear-button--secondary atelier-sticker-color-trigger"
                      title="스티커 색 고르기"
                    >
                      <input
                        type="color"
                        className="atelier-sticker-color-trigger__input"
                        value={selectedSticker.tintColor ?? '#888888'}
                        onChange={(e) => onStickerUpdate?.(selectedSticker.id, { tintColor: e.target.value })}
                        title="스티커 색 고르기"
                        aria-label="스티커 색 고르기"
                      />
                      {selectedSticker.tintColor ? (
                        <>
                          <span
                            className="atelier-sticker-color-trigger__swatch"
                            style={{ backgroundColor: selectedSticker.tintColor }}
                            aria-hidden="true"
                          />
                          <span>색 바꾸기</span>
                        </>
                      ) : (
                        <>
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <circle cx="13.5" cy="6.5" r=".8" fill="currentColor" />
                            <circle cx="17.5" cy="10.5" r=".8" fill="currentColor" />
                            <circle cx="8.5" cy="7.5" r=".8" fill="currentColor" />
                            <circle cx="6.5" cy="12.5" r=".8" fill="currentColor" />
                            <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.5-.75 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c3.31 0 6-2.69 6-6 0-4.96-4.49-9-10-9z" />
                          </svg>
                          <span>원래 색 · 색 고르기</span>
                        </>
                      )}
                    </label>
                    {selectedSticker.tintColor !== null && (
                      <button
                        type="button"
                        className="linear-button linear-button--secondary"
                        onClick={() => onStickerUpdate?.(selectedSticker.id, { tintColor: null })}
                        style={{ minHeight: '44px', padding: '0 12px', fontSize: '13.5px', whiteSpace: 'nowrap', flexShrink: 0 }}
                      >
                        원래 색
                      </button>
                    )}
                  </div>
                </div>
              )}

              <button
                type="button"
                className="linear-button linear-button--secondary"
                aria-expanded={isStickerDetailOpen}
                onClick={() => setIsStickerDetailOpen((open) => !open)}
                style={stickerDetailButtonStyle}
              >
                {isStickerDetailOpen ? '접기' : '자세히'}
              </button>
              {isStickerDetailOpen && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <p style={{ margin: 0, fontSize: '14px', color: 'var(--linear-secondary-300)' }}>스티커 옮기기</p>
                  <div className="atelier-move-grid">
                    {MOVE_BUTTONS.map((moveButton) => (
                      <button
                        key={moveButton.label}
                        type="button"
                        className="linear-button linear-button--secondary"
                        {...bindHoldRepeat(`sticker-move-${moveButton.label}`, () => moveSelectedStickerBy(moveButton.delta))}
                        style={stickerDetailButtonStyle}
                      >
                        {moveButton.label}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    <button
                      type="button"
                      className="linear-button linear-button--secondary"
                      {...bindHoldRepeat('sticker-tilt-left', () => rotateSelectedStickerBy(-STICKER_TILT_STEP))}
                      style={stickerDetailButtonStyle}
                    >
                      왼쪽으로 기울이기
                    </button>
                    <button
                      type="button"
                      className="linear-button linear-button--secondary"
                      {...bindHoldRepeat('sticker-tilt-right', () => rotateSelectedStickerBy(STICKER_TILT_STEP))}
                      style={stickerDetailButtonStyle}
                    >
                      오른쪽으로 기울이기
                    </button>
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px' }}>
                    스티커 각도(°)
                    <input
                      type="number"
                      className="linear-input"
                      step="1"
                      value={getAngleInputValue({ draft: stickerAngleDraft, targetId: selectedSticker.id, rotation: selectedSticker.rotation })}
                      onChange={(event) => {
                        const degrees = getAngleInputDegrees(event.currentTarget.valueAsNumber);
                        setStickerAngleDraft({ targetId: selectedSticker.id, text: degrees === null ? event.currentTarget.value : String(degrees) }); // 보이는 값 = 적용한 값(UP-6)
                        if (degrees === null) return;
                        rotateSelectedStickerBy(degrees - selectedSticker.rotation);
                      }}
                      onBlur={() => setStickerAngleDraft(null)}
                      style={{ width: '88px', minHeight: stickerControlHeight, fontSize: '14px' }}
                    />
                  </label>
                  <button
                    type="button"
                    className="linear-button linear-button--secondary"
                    onClick={() => onStickerUpdate?.(selectedSticker.id, getStickerEditResetUpdates())}
                    disabled={!canResetStickerEdit}
                    style={{
                      minHeight: stickerControlHeight,
                      fontSize: '14px',
                    }}
                  >
                    처음대로
                  </button>
                </div>
              )}
              {onStickerDelete && (
                <button
                  type="button"
                  className="linear-button linear-button--danger"
                  onClick={(event) => {
                    const isKeyboardFocused = event.detail === 0 || event.currentTarget.matches(':focus-visible');
                    onStickerDelete(selectedSticker.id);
                    if (isKeyboardFocused) {
                      window.requestAnimationFrame(() => {
                        if (undoButtonRef.current && !undoButtonRef.current.disabled) {
                          undoButtonRef.current.focus();
                        } else {
                          stageWrapperRef.current?.focus({ preventScroll: true });
                        }
                      });
                    }
                  }}
                  style={{ minHeight: '44px', width: '100%', padding: '0 12px', fontSize: '14px' }}
                >
                  고른 것 지우기
                </button>
              )}
            </div>
          )}

          {!isTouchStickerLayout && (
            <p className="atelier-shortcut-hint">
              {isPhotoEraseMode || photoEdit.toolMode === "erase-cutout"
                ? "Esc 지우기 끝내기 · Ctrl+Z 되돌리기"
                : "Ctrl+Z 되돌리기 · Ctrl+S 저장 · 방향키 이동 · +/− 크기 · R 회전 · Del 삭제"}
            </p>
          )}
            </>
          )}
        </div>
      </div>

      {retouch.active && (
        <dialog
          ref={retouch.dialog}
          id="face-retouch-dialog"
          className="linear-card linear-card--static"
          aria-labelledby="face-retouch-title"
          onCancel={(event) => { event.preventDefault(); retouch.close(); }}
          onKeyDown={(event) => {
            event.stopPropagation();
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') event.preventDefault();
          }}
          style={{
            position: 'fixed', margin: 'auto', width: faceDraft ? '920px' : '400px', maxWidth: 'calc(100vw - 20px)',
            maxHeight: 'calc(100dvh - 20px)', overflow: 'auto', overscrollBehavior: 'contain',
            padding: stacked || isShortLandscapeLayout ? '12px' : '20px', color: 'var(--atelier-ink)',
          }}
        >
          <div className="atelier-inspector-section-head" style={{ marginBottom: '12px' }}>
            <h2 id="face-retouch-title" style={{ margin: 0, fontSize: '19px' }}>AI 얼굴 보정</h2>
            {faceDraft && !retouch.error && (
              <button
                type="button"
                className="linear-button linear-button--secondary linear-button--pill"
                aria-pressed={retouch.split !== null}
                onClick={() => retouch.setSplit(retouch.split === null ? 50 : null)}
                style={{ ...PHOTO_PANEL_BUTTON_STYLE, padding: '0 14px' }}
              >
                {retouch.split === null ? '전후 비교' : '보정 후만 보기'}
              </button>
            )}
          </div>
          {faceDraft && !retouch.error ? (
            <div style={{ display: 'grid', gap: stacked ? '12px' : '20px', gridTemplateColumns: stacked ? '1fr' : 'minmax(0, 1fr) minmax(275px, 37%)' }}>
              <div style={{
                position: 'relative', minWidth: 0, borderRadius: '12px', overflow: 'hidden', background: 'var(--atelier-bg)',
                height: stacked ? 'clamp(150px, min(40dvh, 100dvh - 460px), 420px)' : 'clamp(250px, 58dvh, 590px)',
              }}>
                <canvas ref={retouch.after} aria-label="얼굴 보정 후" style={{ position: 'absolute', width: '100%', height: '100%', objectFit: 'contain' }} />
                <canvas ref={retouch.before} aria-label="얼굴 보정 전" hidden={retouch.split === null} style={{
                  position: 'absolute', width: '100%', height: '100%', objectFit: 'contain',
                  clipPath: `inset(0 ${100 - (retouch.split ?? 0)}% 0 0)`,
                }} />
                {retouch.split !== null && (
                  <>
                    <span className="atelier-chip" style={{ position: 'absolute', left: 10, top: 10 }}>보정 전</span>
                    <span className="atelier-chip" style={{ position: 'absolute', right: 10, top: 10 }}>보정 후</span>
                    <div aria-hidden="true" style={{ position: 'absolute', insetBlock: 0, left: `${retouch.split}%`, width: '2px', background: 'white', boxShadow: '0 0 5px #0006' }}>
                      <span className="atelier-chip" style={{ position: 'absolute', top: '50%', transform: 'translate(-50%, -50%)', padding: '6px 9px', boxShadow: 'var(--shadow-base)', fontSize: '20px' }}>↔</span>
                    </div>
                    <input type="range" aria-label="보정 전후 경계" min="0" max="100" value={retouch.split}
                      onChange={(event) => retouch.setSplit(event.target.valueAsNumber)}
                      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'ew-resize', margin: 0, touchAction: 'pan-y' }} />
                  </>
                )}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, gap: stacked ? '8px' : '14px' }}>
                <div className="atelier-inspector-section-head">
                  <strong style={{ fontSize: '15px' }}>{retouch.selected === null ? `전체 ${faceDraft.faces.length}명` : `${retouch.selected + 1}번째 얼굴`}</strong>
                  <span style={{ color: 'var(--atelier-muted)', fontSize: '13px' }}>얼굴을 누르면 확대돼요</span>
                </div>
                <div role="group" aria-label="보정할 사람" style={{ display: 'flex', alignItems: 'center', gap: '6px', overflowX: 'auto', padding: '3px' }}>
                  <button type="button" className="linear-button linear-button--secondary" aria-pressed={retouch.selected === null}
                    onClick={() => retouch.select(null)} style={{ padding: '0 10px', height: '50px', flexShrink: 0, fontSize: '14px' }}>
                    전체
                  </button>
                  {faceDraft.thumbnails.map((src, index) => (
                    <button type="button" key={index} className="linear-button linear-button--secondary" aria-label={`${index + 1}번째 얼굴`}
                      aria-pressed={retouch.selected === index} onClick={() => retouch.select(index)}
                      style={{ padding: '3px', flexShrink: 0, borderWidth: '2px' }}>
                      <img alt="" src={src} width={40} height={40} style={{ borderRadius: '6px', display: 'block' }} />
                    </button>
                  ))}
                </div>
                <div role="group" aria-label="추천 보정" style={{ display: 'flex', gap: '5px' }}>
                  {FACE_PRESETS.map(({ label, settings }) => (
                    <button type="button" className="linear-button linear-button--secondary" key={label}
                      aria-pressed={faceTargets.every((face) => FACE_FIELDS.every(({ key }) => face.settings[key] === settings[key]))}
                      onClick={() => retouch.change(settings)}
                      style={{ ...PHOTO_PANEL_BUTTON_STYLE, flex: 1, padding: '0 3px', fontSize: '13.5px' }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div style={{ paddingTop: '6px', borderTop: '1px solid var(--atelier-line)' }}>
                  {FACE_FIELDS.map(({ label, key }) => {
                    const value = faceTargets[0].settings[key];
                    const mixed = faceTargets.some((face) => face.settings[key] !== value);
                    return (
                      <label key={key} style={{ display: 'flex', alignItems: 'center', gap: '8px', minHeight: '44px', fontSize: '14px' }}>
                        <span style={{ minWidth: '58px' }}>{label}</span>
                        <input
                          type="range" aria-label={label} min="0" max="100" step="1" value={value}
                          aria-valuetext={mixed ? '사람마다 다름' : String(value)}
                          onChange={(event) => retouch.change({ [key]: event.target.valueAsNumber })}
                          style={{ minWidth: 0, flex: 1, height: '44px', margin: 0, accentColor: 'var(--atelier-bronze-text)', cursor: 'pointer' }}
                        />
                        <span style={{ width: '30px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{mixed ? '다름' : value}</span>
                      </label>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', gap: '8px', marginTop: 'auto' }}>
                  <button type="button" className="linear-button linear-button--secondary" onClick={retouch.close} style={{ ...PHOTO_PANEL_BUTTON_STYLE, flex: 1 }}>취소</button>
                  <button type="button" className="linear-button linear-button--primary" onClick={retouch.apply} style={{ ...PHOTO_PANEL_BUTTON_STYLE, flex: 2 }}>사진에 적용</button>
                </div>
              </div>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '14px' }}>
              <p role="status" style={{ margin: 0 }}>{retouch.error || '이 기기에서 얼굴을 찾고 있어요. 처음에는 조금 더 걸릴 수 있어요.'}</p>
              {!retouch.error && <div className="linear-progress" aria-hidden="true" />}
              <button type="button" className="linear-button linear-button--secondary" onClick={retouch.close} style={PHOTO_PANEL_BUTTON_STYLE}>
                {retouch.error ? '닫기' : '취소'}
              </button>
            </div>
          )}
        </dialog>
      )}

      <div style={{ display: 'none' }}>
        <input
          ref={multiFileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleMultiFileSelect}
        />
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleFileSelect}
      />
    </div>
  );
};
