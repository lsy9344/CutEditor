import React, { useMemo, useRef, useState, useCallback, useEffect, useLayoutEffect } from 'react'
import type Konva from 'konva'
import { SidebarLeft } from './ui/SidebarLeft'
import { CanvasStage } from './canvas/CanvasStage'
import { EditorPanel } from './ui/EditorPanel'
import { DesktopNavigationRail } from './ui/DesktopNavigationRail'
import { TutorialOverlay } from './ui/TutorialOverlay'
import { FeatureIntroPopup } from './ui/FeatureIntroPopup'
import { FrameGallery } from './canvas/FrameGallery'
import type { PhotoSlotChange } from './canvas/photoSwap'
import { createInitialState } from './state/store'
import type { EditorState } from './state/store'
import type { CanvasSticker, CanvasText, EditorDocument, TextAlign, TextDeleteRecord } from './state/editorDocument'
import { canUndoTextDelete, collectObjectUrls, collectUrlsToRevoke, createDocumentTextsMapper, hasEditorObject, isSameEditorDocument, mapTextDeleteRecord } from './state/editorDocument'
import type { History } from './state/history'
import {
  canRedo,
  canUndo,
  createHistory,
  getHistoryShortcut,
  HISTORY_CAPTURE_DELAY_MS,
  mapHistory,
  pushHistory,
  redoHistory,
  undoHistory,
} from './state/history'
import { closeHistoryGroup, getContinuousEditKey, pushGroupedHistory } from './state/historyGroup'
import type { PhotoImagesState } from './state/photoLoadState'
import { getPhotoSaveBlockMessage, PHOTO_FAILED_SAVE_MESSAGE, PHOTO_LOADING_SAVE_MESSAGE } from './state/photoLoadState'
import {
  beginPointer,
  createPointerPresence,
  endPointer,
  hasActivePointers,
  resetPointers,
} from './state/pointerPresence'
import {
  type UserImage,
} from './types/frame'
import { getFrameEditorLayout, getLayoutTargetLayout, type CalendarPageChoice, type EditorLayout, type LayoutTarget } from './types/editorLayout'
import { CALENDAR_CATALOG_PATH, getCalendarPageNames, getCalendarPicker, getDefaultCalendarPage, toCalendarEditorLayout, type CalendarMonthsOption, type CalendarPage } from './templates/calendarCatalog'
import { FRAME_OPTIONS_BY_CATEGORY } from './ui/SidebarLeft'
import {
  DEFAULT_STICKER_HEIGHT,
  DEFAULT_STICKER_WIDTH,
  getReplacedStickerPlacement,
  getStickerPlacement,
  loadStickerDimensions,
  tryLoadStickerDimensions,
} from './utils/stickerSizing'
import type { CanvasPoint } from './utils/stickerDrag'
import {
  applyLoadedFontBoxWidths,
  getMinimumTextBoxWidthForMeasuredWidth,
  resolveFontAwareTextBoxWidth,
} from './canvas/textBoxWidth'
import { fontLoader, resolveWithinTimeout } from './utils/fontLoader'
import { getCategorySelectionOutcome, getFrameSelectionDecision, getLayoutSelectionDecision, getPhotoHandling, hasLayoutContent, normalizeFrameType, type LayoutRef, type PhotoHandling } from './utils/frameChangeFlow'
import { createLatestRequest } from './utils/latestRequest'
import type { BrushStroke, PhotoEdits } from './photo/photoEdits'
import { appendEraseStroke, copyAdjustToAll, createDefaultPhotoEdits, hasFaceEffect } from './photo/photoEdits'
import type { FaceRetouchApplySummary, FaceRetouchCancelStage, FaceRetouchFailReason } from './hooks/useFaceRetouch'
import type { BrushSize, LayoutMediaMatches, PhotoToolMode } from './photo/photoTool'
import { LAYOUT_MEDIA_QUERIES, shouldEndPhotoEraseOnLayoutChange, shouldKeepCutoutPickMode, shouldKeepPhotoEraseMode } from './photo/photoTool'
import { PHOTO_WORKING_MAX_SIDE } from './photo/photoRender'
import {
  getExportSaveGuide,
  getMobileBrowserFamily,
  getMobileExportLimits,
  getMobileSaveFallback,
  isAndroidInAppBrowser,
  isShareAbortError,
  SAVE_LONG_PRESS_DURATION_MS,
  SAVE_LONG_PRESS_MOVE_TOLERANCE_PX,
  shouldDownloadBeforeShare,
  shouldRecordLongPressOnTouchCancel,
  shouldShowManualSaveHintImmediately,
} from './utils/exportBehavior'
import { exportStageToBlob } from './utils/stageExport'
import type { StageDisplayTransform } from './utils/stageExport'
import { abandonPendingSegmenters, preloadPointSegmentation, preloadSegmentation, segmentAtPoint, segmentEveryone, waitForSegmenter } from './photo/segmentation'
import {
  createCutoutWorkingCanvas,
  isCancelledAfterPendingInput,
  loadImageElement,
  renderCutoutSticker,
  renderStickerSavePng,
  waitForPaint,
} from './photo/cutoutRender'
import {
  getCutoutConfidence,
  getCutoutWorkingCanvas,
  peekCutoutConfidence,
  pruneCutoutCache,
  rememberCutoutConfidence,
  setCutoutWorkingCanvas,
} from './photo/cutoutCache'
import { keepStickerCenter } from './photo/cutoutGeometry'
import { CUTOUT_COPY } from './photo/cutoutCopy'
import type { CutoutChanges, CutoutImagesState, CutoutSubject } from './photo/cutoutTypes'
import type { CutoutAttempt } from './photo/cutoutCreate'
import { getCreateAttempts, getCutoutNotFoundMessage, getCutoutSubject, getPickChanges } from './photo/cutoutCreate'
import { getPhotoEditSections, PHOTO_EDIT_FEATURES } from './photo/photoEditFeatures'
import type { EditorMenu } from './ui/editorMenu'
import { getMenuAfterSelect, getSelectedMenu } from './ui/editorMenu'
import { getStoreConnection, toBoothyLaunchContext, type BoothyLaunchContext } from './state/boothyLaunch'
import { findParentHost, getLocalSaveUrl, isMessageFromHost, isPhotoDataUrl } from './utils/boothyHost'
import { getAnalyticsScreen, getSafeImageFileType, getStickerAnalyticsId, trackUsage, trackUsageThrottled } from './utils/usageTracking'
import { getCurrentScreenId, setAnalyticsUserProperties, trackScreen, type AnalyticsParams } from './utils/googleAnalytics'
import type { TutorialCardTarget, TutorialMenuTarget, TutorialMode, TutorialScreen, TutorialTarget } from './ui/tutorialSteps'
import { FACE_TUTORIAL_STEPS, getNextTutorialStep, getQuickTutorialSteps, getTutorialHighlightTargets, getTutorialSteps, isTutorialCardTarget, shouldOpenTutorialOnLoad } from './ui/tutorialSteps'
import type { FeatureIntroCloseMethod } from './ui/featureIntro'
import { FEATURE_INTRO_ID, FEATURE_INTRO_VERSION, getFeatureIntroStorage, readFeatureIntroSeen, rememberFeatureIntroSeen, shouldShowFeatureIntro } from './ui/featureIntro'
import { getInlineStatusView, getNoticeView, isUnsupportedRawImageFile, splitPhotosByLayout, STORE_SAVE_MISSED_LINES } from './state/appNotice'
import type { AppNotice, ImportRequestSource, InlineStatus, NoticeActionId, NoticeTone } from './state/appNotice'
import type { FocusReturnOrigin, PickFocusTarget } from './state/modalFocus'
import { getFocusReturnCandidates, getPickFocusTarget, getWrappedFocusIndex, isRectInViewport, pickFocusReturnIndex, setInertOutside, shouldCloseMobileSheet, shouldRefocusAfterLayoutChange } from './state/modalFocus'
import { countEmptySlots, countMissingStickers, fetchStickerPng, getCanvasPreparation, getSaveRequestStep, getSaveRoute, makeSaveFilename, makeStickerSaveFilename, resolveMobileEditor, runSaveFlow } from './state/saveFlow'
import type { DecorImagesState } from './state/decorImagesState'
import type { FileSaveDeps, SaveRetry } from './state/saveFlow'
import { hasUnsavedWork } from './state/unsavedWork'
import type { EditorWork } from './state/unsavedWork'
import { getSelectedImageFromState } from './canvas/keyboardShortcuts'

type FileSystemWritableFileStream = {
  write: (data: Blob | BufferSource | string) => Promise<void>;
  close: () => Promise<void>;
};

type FileSystemFileHandle = {
  kind: 'file';
  name: string;
  createWritable: () => Promise<FileSystemWritableFileStream>;
  queryPermission?: (options: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (options: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
};

type SaveFilePickerAcceptType = {
  description?: string;
  accept: Record<string, string[]>;
};

type SaveFilePickerOptions = {
  suggestedName?: string;
  types?: SaveFilePickerAcceptType[];
  excludeAcceptAllOption?: boolean;
  startIn?: FileSystemFileHandle | 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
};

// 첫 고르기(stickerId null)·다시 고르기 세션. 첫 고르기는 못 찾은 작업 캔버스를 다시 씁니다(설계 4.7).
type CutoutPickSession = { sourceImageId: string; stickerId: string | null; layoutId: string | null; subject: CutoutSubject; workingCanvas: HTMLCanvasElement | null; message: string };

type BoothySaveRequestPayload = {
  completionStatus: 'saved';
  composition: {
    frameId: string;
    slotAssignments: Array<{
      photoId?: string;
      slotId: string;
    }>;
  };
  idempotencyKey: string;
  launchId: string;
  occurredAt: string;
  renderedImage: {
    kind: 'data-url' | 'binaryUpload' | 'fileToken' | 'appAsset';
    mimeType: string;
    value: string;
    widthPx: number;
    heightPx: number;
  };
  sessionId: string;
  sourceAssetIds: string[];
};

type BoothySaveSucceededMessage = {
  correlationId: string;
  sessionId: string;
  type: 'editor.save_succeeded';
};

type BoothySaveFailedMessage = {
  correlationId: string;
  message: string;
  nextAction?: string;
  sessionId?: string;
  type: 'editor.save_failed';
};

type BoothyImportRequestMessage = {
  correlationId: string;
  sessionId?: string;
  type: 'editor.import_requested';
};

type BoothyImportSelectedMessage = {
  asset: {
    displayLabel: string;
    photoId: string;
    previewDataUrl: string;
  };
  correlationId: string;
  responseId: string;
  sessionId: string;
  type: 'editor.import_selected';
};

type BoothyImportCancelledMessage = {
  correlationId: string;
  responseId: string;
  sessionId: string;
  type: 'editor.import_cancelled';
};

type BoothyImportFailedMessage = {
  code: string;
  correlationId: string;
  message: string;
  nextAction: string;
  responseId: string;
  retryable: boolean;
  sessionId: string;
  type: 'editor.import_failed';
};

type BoothyImportResponseMessage =
  | BoothyImportSelectedMessage
  | BoothyImportCancelledMessage
  | BoothyImportFailedMessage;

type PendingBoothyImportState = {
  correlationId: string;
  slotId: string;
  requestedFrom: ImportRequestSource;
};

type HeldSticker = { sticker: CanvasSticker; dropCenter: CanvasPoint | null }; // 붙이기를 미룬 스티커와 끌어 놓은 점
const BOOTHY_HOST_SAVE_TIMEOUT_MS = 30_000;
const TUTORIAL_STEP_OPTIONS = { hasCutoutMenu: PHOTO_EDIT_FEATURES.cutout, photoEditSections: getPhotoEditSections(PHOTO_EDIT_FEATURES) }
const QUICK_TUTORIAL_STEPS = getQuickTutorialSteps(TUTORIAL_STEP_OPTIONS)
const TUTORIAL_STEPS = getTutorialSteps(TUTORIAL_STEP_OPTIONS)
// 프레임 색을 바꿀 수 없는 틀(1컷 '사진에 글씨새기기', 달력 장)은 ⑨ 프레임 색 글만 다릅니다(단계 수·순서는 같음)
const TUTORIAL_STEPS_FRAME_COLOR_LOCKED = getTutorialSteps({ ...TUTORIAL_STEP_OPTIONS, frameColorLock: 'frame' })
const TUTORIAL_STEPS_CALENDAR = getTutorialSteps({ ...TUTORIAL_STEP_OPTIONS, frameColorLock: 'calendar' })
// 저장 버튼이 막혔을 때 알려 주는 문구(스펙 '편집기의 고른 틀')
const SAVE_NEEDS_LAYOUT_MESSAGE = '먼저 프레임이나 달력을 골라 주세요';
// 카카오톡·인스타그램 안에서 열리면 만든 사진을 내려받지 못하는 일이 있어, 꾸미기 전에 알립니다.
const IN_APP_BROWSER_NOTICE = '앱 안에서 열린 화면이라 사진 저장이 안 될 수 있어요. 오른쪽 위 ⋮(또는 ⋯) 메뉴에서 [다른 브라우저로 열기]를 눌러 주세요.';
const FONT_LOAD_FAILED_MESSAGE = '글씨체를 받지 못해 저장하지 않았습니다. 인터넷 연결을 확인한 뒤 다시 저장해 주세요.';
// 저장할 때 폰트를 기다리는 상한. 넘으면 받기 실패와 같게 저장을 멈춘다.
const SAVE_FONT_WAIT_LIMIT_MS = 30_000;

declare global {
  interface Window {
    showSaveFilePicker?: (options?: SaveFilePickerOptions) => Promise<FileSystemFileHandle>;
  }
}

const NOTICE_TONE_CLASS: Record<NoticeTone, string> = {
  info: '',
  success: 'linear-status--success',
  warning: 'linear-status--warning',
  error: 'linear-status--error',
};

// 시트 안에서 Tab으로 갈 수 있는 요소(DOM 순서 = Tab 순서. 양수 tabIndex는 쓰지 않음)
const MOBILE_SHEET_FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

// 제어판·캔버스 배치 미디어 조건을 지금 값으로 읽습니다(보정표 D-13).
const readLayoutMediaMatches = (): LayoutMediaMatches => {
  const isMatched = (query: string) => typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia(query).matches;
  return {
    isMobilePortrait: isMatched(LAYOUT_MEDIA_QUERIES.isMobilePortrait),
    isNarrow: isMatched(LAYOUT_MEDIA_QUERIES.isNarrow),
    isShortLandscape: isMatched(LAYOUT_MEDIA_QUERIES.isShortLandscape),
  };
};

const describeFocusCandidate = (element: HTMLElement | null) => {
  if (!element) return { isConnected: false, isDisabled: false, isInert: false, isHidden: true };
  return {
    isConnected: element.isConnected,
    isDisabled: element.matches(':disabled'),
    isInert: element.closest('[inert]') !== null,
    isHidden: element.getClientRects().length === 0,
  };
};

// 요소에 포커스를 줍니다(닫힌 뒤 복귀, 시트 첫 포커스). 요소가 화면 안에 보이면 스크롤하지 않고, 보이지 않을 때만 브라우저가 보이게 합니다(UX6-2).
const focusWithoutScrollIfVisible = (element: HTMLElement) => {
  const isVisible = isRectInViewport({ rect: element.getBoundingClientRect(), viewportHeight: document.documentElement.clientHeight });
  element.focus({ preventScroll: isVisible });
};

function parseLaunchContextFromLocation(): BoothyLaunchContext | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const url = new URL(window.location.href);
  const directLaunchContext = url.searchParams.get('launchContext');

  if (directLaunchContext) {
    return parseLaunchContextValue(directLaunchContext);
  }

  const hashIndex = url.hash.indexOf('?');

  if (hashIndex === -1) {
    return null;
  }

  const hashQuery = url.hash.slice(hashIndex + 1);
  const hashSearchParams = new URLSearchParams(hashQuery);
  const hashLaunchContext = hashSearchParams.get('launchContext');

  return hashLaunchContext ? parseLaunchContextValue(hashLaunchContext) : null;
}

function parseLaunchContextValue(rawValue: string): BoothyLaunchContext | null {
  const normalizedValue = rawValue.trim();

  if (!normalizedValue) {
    return null;
  }

  try {
    return toBoothyLaunchContext(JSON.parse(normalizedValue));
  } catch {
    try {
      return toBoothyLaunchContext(JSON.parse(decodeURIComponent(normalizedValue)));
    } catch {
      return null;
    }
  }
}

function notifyBoothyHostReady(launchContext: BoothyLaunchContext | null) {
  if (typeof window === 'undefined') {
    return;
  }

  const message = {
    type: 'editor.host_ready',
    sessionId: launchContext?.sessionId?.trim() || undefined,
  };

  const host = findParentHost();
  host?.window.postMessage(message, host.origin);
}

async function createImportedFileFromDataUrl(dataUrl: string, photoId: string) {
  if (!isPhotoDataUrl(dataUrl)) {
    throw new Error('세션 사진 데이터의 형식이 맞지 않습니다.');
  }

  const response = await fetch(dataUrl);

  if (!response.ok) {
    throw new Error('세션 사진 데이터를 편집기로 가져오지 못했습니다.');
  }

  const blob = await response.blob();
  const safePhotoId = photoId.trim() || `session-photo-${Date.now()}`;

  return new File([blob], safePhotoId, {
    type: blob.type || 'image/jpeg',
  });
}

function trySaveToBoothyHost(
  payload: BoothySaveRequestPayload,
): Promise<boolean> {
  const host = findParentHost();

  if (!host) {
    return Promise.resolve(false);
  }

  const correlationId = `editor-save-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  return new Promise<boolean>((resolve, reject) => {
    let finished = false;

    const cleanup = () => {
      window.removeEventListener('message', handleMessage);
      window.clearTimeout(timeoutId);
    };

    const finishWith = (callback: () => void) => {
      if (finished) {
        return;
      }

      finished = true;
      cleanup();
      callback();
    };

    const handleMessage = (event: MessageEvent<BoothySaveSucceededMessage | BoothySaveFailedMessage>) => {
      if (!isMessageFromHost(event, host)) {
        return;
      }

      if (!event.data || typeof event.data !== 'object') {
        return;
      }

      const response = event.data;

      if (response.correlationId !== correlationId) {
        return;
      }

      if (response.type === 'editor.save_succeeded') {
        finishWith(() => resolve(true));
        return;
      }

      if (response.type === 'editor.save_failed') {
        finishWith(() => reject(new Error(response.message || '세션 저장에 실패했습니다.')));
      }
    };

    const timeoutId = window.setTimeout(() => {
      finishWith(() => resolve(false));
    }, BOOTHY_HOST_SAVE_TIMEOUT_MS);

    window.addEventListener('message', handleMessage);
    host.window.postMessage(
      {
        correlationId,
        payload,
        sessionId: payload.sessionId,
        type: 'editor.save_requested',
      },
      host.origin,
    );
  });
}

// 달력 장 JSON을 받아 틀로 바꾸고, 오버레이 그림도 미리 받아 둡니다. 캔버스는 캐시에서 같은 그림을 다시 씁니다.
async function loadCalendarPageChoice(page: CalendarPage): Promise<CalendarPageChoice> {
  const response = await fetch(page.templatePath);
  if (!response.ok) throw new Error(`달력 장 JSON 응답 ${response.status}`);
  const layout = toCalendarEditorLayout(await response.json(), page);
  await Promise.all(layout.overlay.sources.map((source) => new Promise<void>((resolve, reject) => {
    const overlayImage = new Image();
    overlayImage.crossOrigin = 'anonymous';
    overlayImage.onload = () => resolve();
    overlayImage.onerror = () => reject(new Error(`달력 오버레이를 받지 못했어요: ${source}`));
    overlayImage.src = source;
  })));
  return { kind: 'calendar', page, layout };
}

function buildSlotAssignments(layout: EditorLayout, userImages: UserImage[]) {
  const imagesBySlotId = new Map(userImages.map((image) => [image.slotId, image] as const));

  return layout.slots.map((slot) => {
    const slottedImage = imagesBySlotId.get(slot.id);

    return {
      slotId: slot.id,
      photoId: slottedImage?.file.name || undefined,
    };
  });
}

function buildSourceAssetIds(input: {
  launchContext: BoothyLaunchContext | null;
  sessionId: string;
  userImages: UserImage[];
}) {
  const launchSelectedAssetIds = (input.launchContext?.initiallySelectedAssetIds ?? [])
    .map((assetId) => assetId.trim())
    .filter(Boolean);

  if (launchSelectedAssetIds.length > 0) {
    return [...new Set(launchSelectedAssetIds)];
  }

  return [...new Set(
    input.userImages.map((image) => `original:${input.sessionId}:${image.file.name}`),
  )];
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
        return;
      }

      reject(new Error('PNG 데이터 URL을 만들지 못했습니다.'));
    };

    reader.onerror = () => {
      reject(reader.error ?? new Error('PNG 데이터 URL을 만들지 못했습니다.'));
    };

    reader.readAsDataURL(blob);
  });
}

// 글자를 치는 칸인지. 이 칸의 키 입력은 편집 기록·단축키가 가로채지 않습니다.
const isEditableElement = (target: EventTarget | null) => target instanceof HTMLInputElement
  || target instanceof HTMLTextAreaElement
  || target instanceof HTMLSelectElement
  || (target instanceof HTMLElement && target.isContentEditable);

const countLines = (text: string) => text.split('\n').length;

// 같은 대상·같은 종류의 이어지는 조작(타자, 옮기기·크기 버튼 연속 누름)은 한 단계로 묶고, 캔버스에서 끈 것은 한 번마다 한 단계로 남깁니다.
const getHistoryRecordOptions = (isCanvasGesture: boolean) => ({
  isSame: isSameEditorDocument,
  getEditKey: isCanvasGesture ? () => null : getContinuousEditKey,
  now: Date.now(),
});

function App() {
  const [editorState, setEditorState] = useState<EditorState>(createInitialState())
  // 고른 달력 장. 프레임을 고르면 비우고, 달력 장을 고르면 selectedFrame을 비웁니다.
  const [selectedCalendarPage, setSelectedCalendarPage] = useState<CalendarPageChoice | null>(null)
  // 편집기가 고른 틀(프레임 하나 또는 달력 장 하나). 캔버스·저장·글씨·튜토리얼은 프레임 이름 대신 이 틀의 성질을 봅니다.
  const selectedLayout = selectedCalendarPage?.layout ?? (editorState.selectedFrame ? getFrameEditorLayout(editorState.selectedFrame) : null)
  // 틀 고르기 판단에 넘기는 지금 틀(id와 종류)
  const currentLayout: LayoutRef | null = selectedLayout ? { id: selectedLayout.id, kind: selectedCalendarPage ? 'calendar' : 'frame' } : null
  // 달력 장은 `달력_3개월_4-6월_…png`, 프레임은 `컷사진_…png`로 저장합니다.
  const calendarFileNamePart = selectedCalendarPage ? getCalendarPageNames(selectedCalendarPage.page).fileNamePart : null
  // 달력 고르기 목록. 첫 화면에서는 받지 않고 달력 메뉴를 처음 열 때 받습니다(첫 방문 전송량).
  const [calendarPicker, setCalendarPicker] = useState<CalendarMonthsOption[] | null>(null)
  // catalog 받기가 실패했는지. 실패하면 패널에서 [다시 불러오기]를 누를 때까지 다시 받지 않습니다.
  const [isCalendarCatalogFailed, setIsCalendarCatalogFailed] = useState(false)
  const [canvasMode, setCanvasMode] = useState<'gallery' | 'editor'>('gallery')
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [texts, setTexts] = useState<CanvasText[]>([]);
  const [stickers, setStickers] = useState<CanvasSticker[]>([]);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const [exportMode, setExportMode] = useState<boolean>(false);
  const [compareHeld, setCompareHeld] = useState(false);
  const [photoToolMode, setPhotoToolMode] = useState<PhotoToolMode>("none");
  const [brushSize, setBrushSize] = useState<BrushSize>("medium");
  const [eraseOwnerImageId, setEraseOwnerImageId] = useState<string | null>(null);
  // 사진 지우기 모드를 끝낼 때 모드와 소유 사진 id를 함께 비웁니다(ST1-3). 포커스 복귀는 각 UI 핸들러가 맡습니다.
  const endPhotoEraseMode = useCallback(() => {
    setPhotoToolMode("none");
    setEraseOwnerImageId(null);
  }, []);
  // 선택이 바뀌면 도구 모드를 끕니다. 사진 지우기 모드는 빼고, 아래 소유 사진 효과가 정합니다(D-1).
  // 고르기 모드는 아래 세션 효과가 정합니다(Codex 필수 5).
  useEffect(() => { setPhotoToolMode((mode) => (mode === "erase-photo" || mode === "pick-point" ? mode : "none")); }, [editorState.selection]);
  const currentDocument = useMemo<EditorDocument>(() => ({
    userImages: editorState.userImages,
    texts,
    stickers,
    frameColor: editorState.frameColor,
  }), [editorState.userImages, editorState.frameColor, texts, stickers]);
  const [history, setHistory] = useState<History<EditorDocument>>(() => createHistory(currentDocument));
  const isHistoryPending = !isSameEditorDocument(history.present, currentDocument);
  const [textDeleteRecord, setTextDeleteRecord] = useState<TextDeleteRecord | null>(null); // 글씨 지우기 한 번의 기록(UR-2)
  const isTextDeletedNoticeVisible = canUndoTextDelete({ record: textDeleteRecord, history, currentDocument });
  useEffect(() => {
    // 다른 편집이 기록되거나 글씨를 새로 고르면 안내를 비웁니다. 그 편집을 되돌려도 다시 나타나지 않습니다.
    if (textDeleteRecord !== null && (!isTextDeletedNoticeVisible || selectedTextId !== null)) {
      setTextDeleteRecord(null);
    }
  }, [textDeleteRecord, isTextDeletedNoticeVisible, selectedTextId]);
  const [photoDeleteRecord, setPhotoDeleteRecord] = useState<TextDeleteRecord | null>(null);
  const isPhotoDeletedNoticeVisible = canUndoTextDelete({ record: photoDeleteRecord, history, currentDocument });
  useEffect(() => {
    if (photoDeleteRecord !== null && (!isPhotoDeletedNoticeVisible || editorState.selection !== null)) {
      setPhotoDeleteRecord(null);
    }
  }, [photoDeleteRecord, isPhotoDeletedNoticeVisible, editorState.selection]);
  const currentDocumentRef = useRef(currentDocument);
  currentDocumentRef.current = currentDocument;
  const trackedObjectUrlsRef = useRef(new Set<string>());
  const [cutoutBusyId, setCutoutBusyId] = useState<string | null>(null);
  const [cutoutError, setCutoutError] = useState<{ targetId: string; message: string } | null>(null);
  const [centerCutoutId, setCenterCutoutId] = useState<string | null>(null); // 사람을 못 찾아 자동으로 사진 가운데 것을 오린 마지막 스티커
  const [cutoutPreparing, setCutoutPreparing] = useState(false);
  const [cutoutSubject, setCutoutSubject] = useState<CutoutSubject>("person"); // 새로고침이면 기본값(설계 Q12)
  const [cutoutPick, setCutoutPick] = useState<CutoutPickSession | null>(null); // 첫 고르기(stickerId null)·다시 고르기 세션
  const firstPickCancelRef = useRef<HTMLButtonElement>(null);
  const [cutoutImagesState, setCutoutImagesState] = useState<CutoutImagesState>({ kind: "ready" }); // 내 사진 스티커의 현재 PNG가 캔버스에 올라갔는지
  const cutoutImagesStateRef = useRef(cutoutImagesState); // 저장 위치 창을 기다린 뒤에도 지금 값을 읽으려고 둡니다(UX2-1)
  cutoutImagesStateRef.current = cutoutImagesState;
  const cutoutRunRef = useRef(0); // 누끼 작업마다 1 올림. '취소'를 누르면 1 올려 그 작업의 결과를 버림
  // 고르기 모드를 끝냅니다. 진행 중인 누끼 작업이 있으면 결과를 버립니다(Codex 필수 5). 포커스는 부른 쪽이 정합니다.
  const endCutoutPickMode = useCallback(() => {
    setPhotoToolMode((mode) => (mode === "pick-point" ? "none" : mode));
    setCutoutPick(null);
    if (!cutoutBusyId) return;
    cutoutRunRef.current += 1;
    abandonPendingSegmenters();
    setCutoutBusyId(null);
    setCutoutPreparing(false);
    setCutoutError(null);
  }, [cutoutBusyId]);
  const cutoutLockRef = useRef<HTMLDivElement>(null);
  const appContainerRef = useRef<HTMLDivElement>(null); // 잠금 중 덮개를 뺀 나머지 자식에 inert를 걸 바깥 div
  const stickerReplaceRequestRef = useRef(0);
  const cancelPendingStickerReplace = useCallback(() => {
    stickerReplaceRequestRef.current += 1;
  }, []);
  const [notice, setNoticeState] = useState<AppNotice | null>(null); // 확인창 하나(설계 4.5)
  const isNoticeOpenRef = useRef(false);
  // 확인창을 여는 순간(렌더·useLayoutEffect 커밋 전 마이크로태스크 포함)에도 비동기 스티커 교체를 즉시 무효화합니다.
  const setNotice = useCallback((nextNotice: AppNotice | null) => {
    isNoticeOpenRef.current = nextNotice !== null;
    if (nextNotice !== null) {
      cancelPendingStickerReplace();
    }
    setNoticeState(nextNotice);
  }, [cancelPendingStickerReplace]);
  const [inlineStatus, setInlineStatus] = useState<InlineStatus | null>(null); // 상태 줄 하나(설계 4.6)
  const [isExportInFlight, setIsExportInFlight] = useState(false); // 저장 버튼 잠금 표시용
  const [lockedMobileLayout, setLockedMobileLayout] = useState<boolean | null>(null); // 저장하는 동안 고정한 배치. null이면 지금 화면 폭을 따릅니다(UX4-1)
  const [faceDialogLayout, setFaceDialogLayout] = useState<boolean | null>(null);
  const retrySaveRef = useRef<SaveRetry<FileSystemFileHandle> | null>(null); // [다시 저장하기]가 쓸 처음 저장의 경로·이름·핸들
  const noticeRef = useRef<HTMLDivElement>(null); // 확인창 배경(app-container의 직계 자식)
  const noticeCardRef = useRef<HTMLDivElement>(null); // 포커스를 받는 카드
  const noticeOpenerRef = useRef<HTMLElement | null>(null); // 확인창이나 저장을 시작한 요소
  const noticeFocusSelectorRef = useRef<string | null>(null); // 확인창이 닫히며 화면이 바뀐 뒤(예: 새 작품 만들기 → 홈) 포커스를 둘 선택자
  const isFocusReturnPendingRef = useRef(false); // 확인창·저장이 끝나면 포커스를 돌려줄지
  const focusReturnOriginRef = useRef<FocusReturnOrigin>('layout-change'); // 안내가 저장에서 시작했는지(UX2-2)
  const isSaveLayoutFocusPendingRef = useRef(false); // 저장에서 온 복귀 뒤 배치가 바뀌면 지금 배치의 저장 버튼으로 다시 돌려줄지(UX5-5)
  // 이어지는 안내(빈 칸 → 진행 → 완료) 동안 처음 연 곳과 시작한 곳을 지킵니다. 이미 기억 중이면 바꾸지 않습니다.
  const rememberNoticeOpener = (card: HTMLElement | null, origin: FocusReturnOrigin, openerElement: HTMLElement | null = null) => {
    if (isFocusReturnPendingRef.current) return;
    isFocusReturnPendingRef.current = true;
    focusReturnOriginRef.current = origin;
    // 누른 버튼을 받았으면 그 버튼을 기억합니다. 클릭이 포커스를 옮기지 않아도 연 곳이 맞습니다(Codex 2차 필수 6).
    if (openerElement) {
      noticeOpenerRef.current = openerElement;
      return;
    }
    const activeElement = document.activeElement;
    const isUsableOpener = activeElement instanceof HTMLElement
      && activeElement !== document.body
      && !(card?.contains(activeElement) ?? false);
    noticeOpenerRef.current = isUsableOpener ? activeElement : null;
  };
  const heldBoothyImportRef = useRef<{ file: File; slotId: string } | null>(null); // 잠금 중 도착한 Boothy 사진(마지막 한 건)
  const boothyReleasePendingRef = useRef(false); // 잠금 해제 때 Boothy 사진을 먼저 반영하고, 보류 스티커는 그다음 렌더로 미룸
  const isCutoutLocked = () => cutoutLockRef.current !== null; // 덮개가 떠 있으면 잠금. 옛 클로저의 비동기 콜백에서도 지금 값을 읽음
  const isCanvasGestureRef = useRef(false); // 마지막 조작이 캔버스를 누른 것인지(끌기는 묶지 않음)
  const flushHistory = useCallback(() => {
    // 호출 시점의 문서를 고정한다. 같은 배치의 후속 setState가 updater 실행 전에 반영되어
    // 기록 경계가 다음 변경까지 함께 닫히는 일을 막는다.
    const documentToRecord = currentDocumentRef.current;
    const recordOptions = getHistoryRecordOptions(isCanvasGestureRef.current);
    setHistory((previous) => pushGroupedHistory(previous, documentToRecord, recordOptions));
  }, []);
  // 지금 조작까지 기록하고, 다음 조작이 그 단계에 합쳐지지 않게 묶음을 닫는다.
  const closeHistoryStep = useCallback(() => {
    flushHistory();
    setHistory(closeHistoryGroup);
  }, [flushHistory]);
  const pointerPresenceRef = useRef(createPointerPresence());
  const [isPointerActive, setIsPointerActive] = useState(false);
  const heldStickerRef = useRef<HeldSticker[]>([]);
  const lastHeldStickerIdRef = useRef<string | null>(null);
  const photoImagesStateRef = useRef<PhotoImagesState>({ kind: 'ready' });
  const photoImagesSourceRef = useRef<UserImage[] | null>(null);
  const decorImagesStateRef = useRef<DecorImagesState>({ kind: 'ready', failedStickerCount: 0 }); // 프레임 이미지·색 처리와 일반 스티커의 준비(UX4-2)
  const reportedStageRef = useRef<Konva.Stage | null>(null); // 사진·누끼·프레임·스티커 준비 보고를 마지막으로 낸 캔버스. 새 캔버스의 보고가 오기 전에는 그 캔버스를 준비로 보지 않습니다(UX3-1)
  const handlePhotoImagesStateChange = useCallback((state: PhotoImagesState, userImages: UserImage[], stage: Konva.Stage | null) => {
    photoImagesStateRef.current = state;
    photoImagesSourceRef.current = userImages;
    reportedStageRef.current = stage;
  }, []);
  const handleCutoutImagesStateChange = useCallback((state: CutoutImagesState, stage: Konva.Stage | null) => {
    cutoutImagesStateRef.current = state; // 다음 렌더를 기다리지 않고 이 보고를 바로 읽을 수 있게 합니다
    reportedStageRef.current = stage;
    setCutoutImagesState(state);
  }, []);
  const handleDecorImagesStateChange = useCallback((state: DecorImagesState, stage: Konva.Stage | null) => {
    decorImagesStateRef.current = state;
    reportedStageRef.current = stage;
  }, []);

  useEffect(() => {
    const presence = pointerPresenceRef.current;
    const syncPointerActivity = () => setIsPointerActive(hasActivePointers(presence));
    const onPointerDown = (event: PointerEvent) => {
      if (!beginPointer(presence, event.pointerId, event.isPrimary)) return;
      syncPointerActivity();
      const isCanvasTarget = event.target instanceof HTMLCanvasElement;
      if (isCanvasTarget) closeHistoryStep();
      else flushHistory();
      isCanvasGestureRef.current = isCanvasTarget;
    };
    const onPointerEnd = (event: PointerEvent) => {
      if (!endPointer(presence, event.pointerId)) return;
      syncPointerActivity();
    };
    const onPointerReset = () => {
      if (!resetPointers(presence)) return;
      syncPointerActivity();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') onPointerReset();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (!isEditableElement(event.target) || isCanvasGestureRef.current) flushHistory();
      isCanvasGestureRef.current = false;
    };
    const onFocusOut = (event: FocusEvent) => {
      if (isEditableElement(event.target)) closeHistoryStep(); // 입력 칸을 떠나면 그때까지 친 글씨가 한 단계
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("pointerup", onPointerEnd, true);
    window.addEventListener("pointercancel", onPointerEnd, true);
    window.addEventListener("blur", onPointerReset);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("focusout", onFocusOut, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("pointerup", onPointerEnd, true);
      window.removeEventListener("pointercancel", onPointerEnd, true);
      window.removeEventListener("blur", onPointerReset);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("focusout", onFocusOut, true);
    };
  }, [flushHistory, closeHistoryStep]);

  useEffect(() => {
    if (isPointerActive) return;
    const timerId = window.setTimeout(flushHistory, HISTORY_CAPTURE_DELAY_MS);
    return () => window.clearTimeout(timerId);
  }, [currentDocument, flushHistory, isPointerActive]);

  useEffect(() => {
    const liveDocuments = [...history.past, history.present, ...history.future, currentDocument];
    liveDocuments.forEach((liveDocument) => {
      collectObjectUrls(liveDocument).forEach((url) => trackedObjectUrlsRef.current.add(url));
    });
    collectUrlsToRevoke(trackedObjectUrlsRef.current, liveDocuments).forEach((url) => {
      URL.revokeObjectURL(url);
      trackedObjectUrlsRef.current.delete(url);
    });
    if (!cutoutBusyId) {
      // 잠긴 동안에는 정리하지 않음. 붙이기 직전에 등록한 새 스티커의 캐시를 아직 문서에 없다고 지우지 않기 위해서
      pruneCutoutCache(new Set(liveDocuments.flatMap((liveDocument) => liveDocument.stickers.map((sticker) => sticker.id))));
    }
  }, [history, currentDocument, cutoutBusyId]);

  useEffect(() => {
    const container = appContainerRef.current;
    const lock = cutoutLockRef.current;
    if (!cutoutBusyId || !container || !lock) return;
    const returnFocusTarget = document.activeElement instanceof HTMLElement ? document.activeElement : null; // 누끼를 시작한 썸네일
    // 덮개를 뺀 나머지를 잠그되, 이미 inert인 것(열린 시트의 배경 등)은 건드리지 않아 풀 때도 자기가 건 것만 풉니다(UX6-1).
    const restoreInert = setInertOutside({ container, keep: [lock] });
    lock.querySelector("button")?.focus();
    const blockLockedKey = (event: KeyboardEvent) => {
      const isCancelKey = lock.contains(event.target as Node) && (event.key === "Enter" || event.key === " ");
      if (isCancelKey) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("keydown", blockLockedKey, true);
    window.addEventListener("keyup", blockLockedKey, true);
    return () => {
      window.removeEventListener("keydown", blockLockedKey, true);
      window.removeEventListener("keyup", blockLockedKey, true);
      restoreInert();
      if (returnFocusTarget?.isConnected) returnFocusTarget.focus();
    };
  }, [cutoutBusyId]);

  // 빠질 사진 장수는 그릴 때마다 지금 사진 목록과 대상 프레임으로 셉니다. 확인창을 연 뒤 늦게 온 사진도 들어갑니다(UX1-2).
  const droppedPhotoCount = notice?.kind === 'layout-change'
    ? splitPhotosByLayout({
      photos: editorState.userImages,
      nextSlotIds: getLayoutTargetLayout(notice.target).slots.map((slot) => slot.id),
      photoHandling: notice.photoHandling,
    }).dropped.length
    : 0;
  const noticeView = notice ? getNoticeView(notice, droppedPhotoCount) : null;
  const isNoticeOpen = notice !== null;
  const noticeKind = notice?.kind ?? null; // 카드 포커스는 안내가 열리거나 종류가 바뀔 때만 줍니다(UX2-3)
  const inlineStatusView = inlineStatus ? getInlineStatusView(inlineStatus) : null;

  // 확인창 배경: 연 곳 기억, 바깥 inert, Ctrl/Meta 단축키 막기
  useEffect(() => {
    const container = appContainerRef.current;
    const noticeElement = noticeRef.current;
    if (!isNoticeOpen || !container || !noticeElement) return;
    rememberNoticeOpener(noticeElement, 'layout-change');
    // 확인창, 누끼 잠금 덮개, 이미 inert인 요소는 건드리지 않습니다.
    const restoreInert = setInertOutside({ container, keep: [noticeElement, cutoutLockRef.current] });
    const blockShortcutKey = (event: KeyboardEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', blockShortcutKey, true);
    return () => {
      window.removeEventListener('keydown', blockShortcutKey, true);
      restoreInert();
    };
  }, [isNoticeOpen, cutoutBusyId]);

  // 카드에 포커스. 버튼이 아니라 카드에 줘서 미리 고른 버튼이 없게 합니다. 누끼 잠금이 풀리면 다시 줍니다(UP-5).
  // 같은 안내에서 문장만 바뀔 때(사진 기다림)는 다시 돌지 않아 눌러 둔 버튼의 포커스가 남습니다(UX2-3).
  useEffect(() => {
    if (!noticeKind || cutoutBusyId) return;
    noticeCardRef.current?.focus();
  }, [noticeKind, cutoutBusyId]);

  // 닫힌 뒤 포커스 돌려주기: 연 곳 → 열린 시트의 닫기 버튼 → 캔버스·저장 버튼 가운데 쓸 수 있는 첫 요소
  // (저장에서 시작했으면 저장 버튼이 캔버스보다 앞)
  const focusReturnTarget = ({ origin, opener }: { origin: FocusReturnOrigin; opener: HTMLElement | null }) => {
    const candidates = getFocusReturnCandidates({
      origin,
      opener,
      sheetCandidates: Array.from(document.querySelectorAll<HTMLElement>('[data-focus-return="sheet-close"]')),
      canvas: document.querySelector<HTMLElement>('[data-focus-return="canvas"]'),
      saves: Array.from(document.querySelectorAll<HTMLElement>('[data-focus-return="save"]')),
    });
    const returnIndex = pickFocusReturnIndex(candidates.map(describeFocusCandidate));
    const returnTarget = returnIndex >= 0 ? candidates[returnIndex] : null;
    if (returnTarget) focusWithoutScrollIfVisible(returnTarget);
  };
  useEffect(() => {
    if (isNoticeOpen || isExportInFlight || cutoutBusyId || !isFocusReturnPendingRef.current) return;
    const requestedTarget = noticeFocusSelectorRef.current
      ? document.querySelector<HTMLElement>(noticeFocusSelectorRef.current)
      : null;
    noticeFocusSelectorRef.current = null;
    focusReturnTarget({ origin: focusReturnOriginRef.current, opener: requestedTarget ?? noticeOpenerRef.current });
    isFocusReturnPendingRef.current = false;
    noticeOpenerRef.current = null;
    // 저장 끝에 배치 고정이 풀려 배치가 바뀌는 중이면, 돌려준 버튼이 곧 사라질 수 있습니다. 새 배치가 반영된 뒤 다시 확인합니다(UX5-5).
    isSaveLayoutFocusPendingRef.current = requestedTarget === null && focusReturnOriginRef.current === 'save';
  }, [isNoticeOpen, isExportInFlight, cutoutBusyId, inlineStatus]);

  const applyEditorDocument = (nextDocument: EditorDocument) => {
    cancelPendingStickerReplace();
    setEditorState((previous) => ({
      ...previous,
      userImages: nextDocument.userImages,
      frameColor: nextDocument.frameColor,
      selection: previous.selection && !hasEditorObject(nextDocument, previous.selection) ? null : previous.selection,
      // 자리 바꾸기를 되돌리면 고른 칸도 고른 사진을 따라갑니다.
      selectedSlot: nextDocument.userImages.find((image) => image.id === previous.selection)?.slotId ?? previous.selectedSlot,
    }));
    setTexts(nextDocument.texts);
    setStickers(nextDocument.stickers);
    if (selectedTextId && !hasEditorObject(nextDocument, selectedTextId)) setSelectedTextId(null);
    if (selectedStickerId && !hasEditorObject(nextDocument, selectedStickerId)) {
      selectedStickerIdRef.current = null;
      setSelectedStickerId(null);
    }
    setPhotoToolMode((mode) => (mode === "erase-photo" ? mode : "none"));
  };

  const [historyJumpCount, setHistoryJumpCount] = useState(0); // 되돌리거나 다시 살린 횟수

  const handleUndo = () => {
    if (isCutoutLocked()) return;
    const flushed = pushGroupedHistory(history, currentDocument, getHistoryRecordOptions(isCanvasGestureRef.current));
    const next = undoHistory(flushed);
    if (next === flushed) return;
    trackUsage('undo');
    setHistory(next);
    setHistoryJumpCount((count) => count + 1);
    applyEditorDocument(next.present);
  };

  const handleUndoTextDelete = () => {
    // 누르는 순간 다시 봅니다. 맨 위 기록이 그 지우기가 아니면 아무것도 되돌리지 않습니다.
    if (!canUndoTextDelete({ record: textDeleteRecord, history, currentDocument })) return;
    setTextDeleteRecord(null);
    handleUndo();
  };

  const handleUndoPhotoDelete = () => {
    if (!canUndoTextDelete({ record: photoDeleteRecord, history, currentDocument })) return;
    setPhotoDeleteRecord(null);
    handleUndo();
  };

  const handleRedo = () => {
    if (isCutoutLocked()) return;
    const flushed = pushGroupedHistory(history, currentDocument, getHistoryRecordOptions(isCanvasGestureRef.current));
    const next = redoHistory(flushed);
    if (next === flushed) return;
    trackUsage('redo');
    setHistory(next);
    setHistoryJumpCount((count) => count + 1);
    applyEditorDocument(next.present);
  };

  const [pendingBoothyImport, setPendingBoothyImport] = useState<PendingBoothyImportState | null>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  // 캔버스가 마지막으로 커밋한 Stage 표시 변환. 저장이 끝나면 이 값으로 되돌립니다(보정표 D-13).
  const stageDisplayRef = useRef<StageDisplayTransform | null>(null);
  // 저장이 끝나기 전에 같은 Stage로 두 번째 저장이 들어와 임시 크기·배율을 복원값으로
  // 기억하지 않도록 동기 ref로 중복 진입을 막는다.
  const exportInFlightRef = useRef(false);
  // 저장 중 도착한 Boothy 사진. 저장이 끝난 뒤 그 슬롯에 넣는다.
  const deferredBoothyImportRef = useRef<{ file: File; slotId: string } | null>(null);
  // 모바일 내보내기 오버레이 상태
  const [exportOverlayOpen, setExportOverlayOpen] = useState<boolean>(false);
  const [exportBlob, setExportBlob] = useState<Blob | null>(null);
  const [exportObjectUrl, setExportObjectUrl] = useState<string | null>(null);
  const [exportFilename, setExportFilename] = useState<string>("");
  const [exportManualSaveRequired, setExportManualSaveRequired] = useState<boolean>(false);
  const [hasExportDownloadStarted, setHasExportDownloadStarted] = useState(false); // [사진에 저장]으로 내려받기를 시작했는지(어디에 있는지 안내)
  const [exportMissingStickerCount, setExportMissingStickerCount] = useState(0); // 모바일 미리보기에 보여 줄 빠진 스티커 수
  const [isStickerExportPreview, setIsStickerExportPreview] = useState(false); // 공유 화면에 스티커를 보이는지(긴 그림 높이 제한)
  const [viewportWidth, setViewportWidth] = useState<number>(() => (
    typeof window === 'undefined' ? 1280 : window.innerWidth
  ));
  const [hasCoarsePointer, setHasCoarsePointer] = useState<boolean>(() => (
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false
  ));
  const isResponsiveMobile = useMemo(() => {
    // 얼굴 보정 중에는 배경 편집기만 고정하고, 대화상자 크기는 실제 화면의 미디어 조건을 따릅니다.
    if (faceDialogLayout !== null) return faceDialogLayout;
    return viewportWidth <= 768 || (hasCoarsePointer && viewportWidth <= 1024);
  }, [faceDialogLayout, hasCoarsePointer, viewportWidth]);
  // 제어판·캔버스 배치 미디어 조건은 change 이벤트로 따라가 회전 직후 첫 렌더부터 맞는 값을 씁니다(보정표 D-13).
  const [layoutMedia, setLayoutMedia] = useState<LayoutMediaMatches>(readLayoutMediaMatches);
  const [mobilePanel, setMobilePanel] = useState<EditorMenu | null>(null);
  const [desktopPanel, setDesktopPanel] = useState<EditorMenu | null>(null);
  const [stickerReplaceAutoNonce, setStickerReplaceAutoNonce] = useState(0);
  const handleConsumeStickerReplaceAuto = useCallback(() => {
    setStickerReplaceAutoNonce(0);
  }, []);
  const [isDesktopInspectorOverride, setIsDesktopInspectorOverride] = useState(false);
  const [savedPreviewBlob, setSavedPreviewBlob] = useState<Blob | null>(null);
  const [savedPreviewUrl, setSavedPreviewUrl] = useState<string | null>(null);
  const selectedStickerIdRef = useRef<string | null>(selectedStickerId);
  selectedStickerIdRef.current = selectedStickerId;
  const stickerSheetSessionRef = useRef(0);
  const previousMobilePanelRef = useRef<EditorMenu | null>(mobilePanel);
  const previousDesktopPanelRef = useRef<EditorMenu | null>(desktopPanel);
  const previousCanvasModeRef = useRef<'gallery' | 'editor'>(canvasMode);
  const closeMobileSheet = useCallback(() => {
    if (mobilePanel === 'sticker') {
      cancelPendingStickerReplace();
      setStickerReplaceAutoNonce(0);
      stickerSheetSessionRef.current += 1;
    }
    setMobilePanel(null);
  }, [mobilePanel, cancelPendingStickerReplace]);

  useLayoutEffect(() => {
    const previous = previousMobilePanelRef.current;
    previousMobilePanelRef.current = mobilePanel;
    if (previous === mobilePanel) return;
    if (previous === 'sticker') {
      cancelPendingStickerReplace();
      setStickerReplaceAutoNonce(0);
    }
    if (previous === 'sticker' || mobilePanel === 'sticker') {
      stickerSheetSessionRef.current += 1;
    }
  }, [mobilePanel, cancelPendingStickerReplace]);

  useLayoutEffect(() => {
    const previousDesktop = previousDesktopPanelRef.current;
    previousDesktopPanelRef.current = desktopPanel;
    if (previousDesktop !== desktopPanel) {
      setIsDesktopInspectorOverride(false);
    }
    if (previousDesktop === 'sticker' && desktopPanel !== 'sticker') {
      cancelPendingStickerReplace();
      setStickerReplaceAutoNonce(0);
    }
  }, [desktopPanel, cancelPendingStickerReplace]);

  useEffect(() => {
    if (notice?.kind !== 'save-done') {
      setSavedPreviewBlob(null);
    }
  }, [notice?.kind]);

  useEffect(() => {
    if (!savedPreviewBlob) {
      setSavedPreviewUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(savedPreviewBlob);
    setSavedPreviewUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [savedPreviewBlob]);

  useLayoutEffect(() => {
    const previousMode = previousCanvasModeRef.current;
    previousCanvasModeRef.current = canvasMode;
    if (previousMode === 'editor' && canvasMode !== 'editor') {
      cancelPendingStickerReplace();
      setStickerReplaceAutoNonce(0);
    }
  }, [canvasMode, cancelPendingStickerReplace]);
  // 손님이 메뉴 버튼으로 패널을 열 때만 셉니다(닫을 때와 캔버스에서 고른 대상으로 패널이 바뀔 때는 빼고).
  const trackMenuOpen = (panel: EditorMenu, openPanel: EditorMenu | null, menuPlace: 'rail' | 'toolbar' | 'gallery') => {
    if (openPanel !== panel) trackUsage('menu_open', { menu: panel, menu_place: menuPlace });
  };
  // 달력 메뉴를 처음 열 때 catalog를 받습니다. 받는 중에 패널을 닫으면 다음에 열 때 다시 받습니다.
  // 실패하면 패널에 안내와 [다시 불러오기]를 보입니다.
  const isCalendarMenuOpen = desktopPanel === 'calendar' || mobilePanel === 'calendar';
  useEffect(() => {
    if (!isCalendarMenuOpen || calendarPicker !== null || isCalendarCatalogFailed) return;
    let isCancelled = false;
    fetch(CALENDAR_CATALOG_PATH)
      .then((response) => {
        if (!response.ok) throw new Error(`달력 catalog 응답 ${response.status}`);
        return response.json();
      })
      .then((catalog: unknown) => {
        if (!isCancelled) setCalendarPicker(getCalendarPicker(catalog));
      })
      .catch((error: unknown) => {
        console.warn('[App] 달력 catalog를 불러오지 못했습니다', error);
        if (!isCancelled) setIsCalendarCatalogFailed(true);
      });
    return () => {
      isCancelled = true;
    };
  }, [isCalendarMenuOpen, calendarPicker, isCalendarCatalogFailed]);
  // 새 기능 소개를 띄울지는 앱에 들어올 때 한 번만 정합니다(누구에게 얼마나 자주인지는 featureIntro.ts).
  const [isFeatureIntroOpen, setIsFeatureIntroOpen] = useState<boolean>(() => shouldShowFeatureIntro({
    isMobileLayout: isResponsiveMobile,
    isBoothLaunch: parseLaunchContextFromLocation() !== null,
    seenValue: readFeatureIntroSeen(getFeatureIntroStorage()),
  }));
  const featureIntroLayerRef = useRef<HTMLDivElement>(null); // 새 기능 소개 덮개(app-container의 직계 자식)
  const featureIntroOpenedAtRef = useRef<number | null>(null); // 소개가 보인 때(보인 것을 한 번만 셉니다)
  // 열자마자 안내를 띄울지는 처음 한 번만 정합니다(휴대폰은 띄우지 않고 첫 화면의 [사용법 보기]로 엽니다).
  // 처음 자동 노출은 3단계 핵심 안내로 피로를 줄이고, [사용법]을 직접 누르면 전체 안내를 엽니다.
  const [tutorialStep, setTutorialStep] = useState<number | null>(() => (
    shouldOpenTutorialOnLoad({ isMobileLayout: isResponsiveMobile, isBoothLaunch: parseLaunchContextFromLocation() !== null }) ? 0 : null
  ));
  const [tutorialMode, setTutorialMode] = useState<TutorialMode>('quick');
  const faceGuideShownRef = useRef(false);
  const pendingFaceGuideRef = useRef<string[]>([]);
  const startFaceRetouchRef = useRef(false);
  const railFrameButtonRef = useRef<HTMLButtonElement>(null);
  const railCalendarButtonRef = useRef<HTMLButtonElement>(null);
  const railTextButtonRef = useRef<HTMLButtonElement>(null);
  const railStickerButtonRef = useRef<HTMLButtonElement>(null);
  const railCutoutButtonRef = useRef<HTMLButtonElement>(null);
  const railSaveButtonRef = useRef<HTMLButtonElement>(null);
  const toolbarFrameButtonRef = useRef<HTMLButtonElement>(null);
  const toolbarCalendarButtonRef = useRef<HTMLButtonElement>(null);
  const toolbarTextButtonRef = useRef<HTMLButtonElement>(null);
  const toolbarStickerButtonRef = useRef<HTMLButtonElement>(null);
  const toolbarCutoutButtonRef = useRef<HTMLButtonElement>(null);
  const toolbarSaveButtonRef = useRef<HTMLButtonElement>(null);
  // 튜토리얼 편집 카드 단계가 가리킬 카드와 그 구획(CanvasStage가 채움. 첫 화면 칸 고르기에는 카드가 없어 null)
  const tutorialCardRef = useRef<HTMLDivElement | null>(null);
  const tutorialFaceRef = useRef<HTMLButtonElement | null>(null);
  const tutorialEraseRef = useRef<HTMLDivElement | null>(null);
  const tutorialColorRef = useRef<HTMLDivElement | null>(null);
  const tutorialFrameColorRef = useRef<HTMLDivElement | null>(null);
  const tutorialAnchorRefs = useMemo(() => ({
    card: tutorialCardRef, face: tutorialFaceRef, erase: tutorialEraseRef, color: tutorialColorRef, frameColor: tutorialFrameColorRef,
  }), []);
  const mobileSheetOpenerRef = useRef<HTMLElement | null>(null); // 휴대폰 시트를 연 툴바 버튼
  const mobileSheetRef = useRef<HTMLDivElement>(null); // 시트 배경(app-container의 직계 자식)
  const mobileSheetCardRef = useRef<HTMLDivElement>(null); // 포커스를 받는 시트 카드
  const tutorialLayerRef = useRef<HTMLDivElement>(null); // 튜토리얼 덮개(app-container의 직계 자식)
  const tutorialOpenerRef = useRef<HTMLElement | null>(null); // '사용법'을 누른 버튼
  const wasTutorialOpenRef = useRef(false); // 초기 자동 튜토리얼이 방금 닫혔는지 추적해 스킵 링크 앞 포커스를 복구합니다
  const saveShortcutRef = useRef<(() => void) | null>(null); // 편집 중 Ctrl/Cmd+S 저장 단축키 처리기
  // 새 기능 소개가 떠 있는 동안 사용법 안내는 그 뒤에서 기다립니다. 소개를 닫으면 이어서 뜹니다.
  const isTutorialOpen = tutorialStep !== null && !isFeatureIntroOpen;

  // 되돌리기·다시 하기 단축키. 내보내는 중과 튜토리얼이 열린 동안은 포커스가 어디 있든 뒤 문서를 바꾸지 않습니다(UX3-4).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (exportMode || isTutorialOpen) return;
      if (
        (event.ctrlKey || event.metaKey)
        && !event.altKey
        && !event.shiftKey
        && event.key.toLowerCase() === 's'
        && !isEditableElement(event.target)
      ) {
        if (!document.querySelector('[role="dialog"]') && saveShortcutRef.current) {
          event.preventDefault();
          saveShortcutRef.current();
        }
        return;
      }
      const command = getHistoryShortcut({ key: event.key, ctrlKey: event.ctrlKey, metaKey: event.metaKey, shiftKey: event.shiftKey, isEditableTarget: isEditableElement(event.target) });
      if (!command) return;
      event.preventDefault();
      if (command === "undo") handleUndo();
      else handleRedo();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [exportMode, isTutorialOpen, handleUndo, handleRedo]);

  // 새 기능 소개가 떠 있는 동안 나머지 화면에 inert를 겁니다. 닫히면 자기가 건 것만 풉니다.
  // 비어 있는 튜토리얼 덮개는 그대로 둡니다. 소개를 닫자마자 뜨는 사용법 안내가 [다음] 버튼에 초점을 줄 수 있어야 합니다.
  useEffect(() => {
    const container = appContainerRef.current;
    const featureIntroLayer = featureIntroLayerRef.current;
    if (!isFeatureIntroOpen || !container || !featureIntroLayer) return;
    return setInertOutside({ container, keep: [featureIntroLayer, tutorialLayerRef.current, cutoutLockRef.current] });
  }, [isFeatureIntroOpen]);

  // 소개가 보이면 한 번 세고, 한 번만 보이는 화면(개인 휴대폰)이면 이 브라우저에 본 판을 남깁니다.
  useEffect(() => {
    if (!isFeatureIntroOpen || featureIntroOpenedAtRef.current !== null) return;
    featureIntroOpenedAtRef.current = Date.now();
    rememberFeatureIntroSeen({
      isMobileLayout: isResponsiveMobile,
      isBoothLaunch: parseLaunchContextFromLocation() !== null,
      storage: getFeatureIntroStorage(),
    });
    trackUsage('feature_intro_show', { feature_id: FEATURE_INTRO_ID, intro_version: FEATURE_INTRO_VERSION });
  }, [isFeatureIntroOpen, isResponsiveMobile]);

  // 튜토리얼이 떠 있는 동안 나머지 화면에 inert를 겁니다. 닫히면 자기가 건 것만 풉니다(설계 6.5).
  useEffect(() => {
    const container = appContainerRef.current;
    const tutorialLayer = tutorialLayerRef.current;
    if (!isTutorialOpen || !container || !tutorialLayer) return;
    return setInertOutside({ container, keep: [tutorialLayer, cutoutLockRef.current] });
  }, [isTutorialOpen]);

  // '사용법'으로 연 튜토리얼이 닫히면 연 곳으로 돌아갑니다.
  // 처음 로드 때 뜬 튜토리얼이 닫히면 앱 루트로 초점을 되돌려 첫 Tab이 [본문으로 건너뛰기] 스킵 링크에 닿게 합니다.
  useEffect(() => {
    const wasOpen = wasTutorialOpenRef.current;
    wasTutorialOpenRef.current = isTutorialOpen;
    if (isTutorialOpen) return;
    if (wasOpen && tutorialMode === 'face') {
      // 안내의 inert가 해제된 뒤 실제 버튼으로 돌아가야 보정 창으로 초점이 이어집니다.
      tutorialFaceRef.current?.focus({ preventScroll: true });
      if (startFaceRetouchRef.current) tutorialFaceRef.current?.click();
      startFaceRetouchRef.current = false;
      return;
    }
    if (!tutorialOpenerRef.current) {
      if (wasOpen) appContainerRef.current?.focus({ preventScroll: true });
      return;
    }
    const candidates = [tutorialOpenerRef.current, mobileSheetOpenerRef.current];
    tutorialOpenerRef.current = null;
    mobileSheetOpenerRef.current = null;
    const returnIndex = pickFocusReturnIndex(candidates.map(describeFocusCandidate));
    // 튜토리얼이 굴린 화면은 닫힐 때 되돌렸으므로 포커스를 돌려줄 때 다시 굴리지 않습니다(휴대폰 툴바 버튼).
    if (returnIndex >= 0) candidates[returnIndex]?.focus({ preventScroll: true });
  }, [isTutorialOpen, tutorialMode]);

  // 휴대폰 시트가 닫히면 연 툴바 버튼으로 돌아갑니다(배경, '닫기', 컷 수 고르기, 사진·스티커 넣기로 닫힐 때 모두).
  // 시트 '사용법'으로 튜토리얼이 열린 경우에는 튜토리얼이 닫힐 때 위 effect가 돌려줍니다.
  useEffect(() => {
    if (mobilePanel !== null || isTutorialOpen) return;
    const opener = mobileSheetOpenerRef.current;
    mobileSheetOpenerRef.current = null;
    if (opener && pickFocusReturnIndex([describeFocusCandidate(opener)]) === 0) focusWithoutScrollIfVisible(opener);
  }, [mobilePanel, isTutorialOpen]);

  // 스티커가 붙으면 [작게]·[크게]가 고정된 되돌리기 줄이나 굴려 둔 편집 칸에 가리지 않게 보이는 자리로 굴립니다.
  const insertedStickerIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!insertedStickerIdRef.current || insertedStickerIdRef.current !== selectedStickerId) return;
    insertedStickerIdRef.current = null;
    document.querySelector('[data-focus-return="sticker-edit"]')?.scrollIntoView({ block: 'nearest' });
    document.querySelector('[data-center-cutout-pick]')?.scrollIntoView({ block: 'nearest' }); // 가운데 것을 오렸으면 안내 아래 [눌러서 고르기]까지
  }, [selectedStickerId]);

  // 키보드로 스티커를 붙이면 시트를 연 버튼이 아니라 붙은 스티커의 첫 편집 버튼([작게])으로 갑니다.
  // 잠금이나 포인터 때문에 미뤘다 붙여도, 그 스티커가 선택된 렌더에서 한 번 옮깁니다.
  const stickerEditFocusIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!stickerEditFocusIdRef.current || stickerEditFocusIdRef.current !== selectedStickerId) return;
    stickerEditFocusIdRef.current = null;
    const editButton = document.querySelector<HTMLElement>('[data-focus-return="sticker-edit"]');
    if (editButton) focusWithoutScrollIfVisible(editButton);
  }, [selectedStickerId]);

  // 첫 고르기에 들어오면(잠금이 풀린 뒤) [취소]로 포커스를 옮깁니다. 잠금·시트 효과의 복귀보다 뒤에 선언해 마지막에 이깁니다(Codex 필수 6).
  useEffect(() => {
    if (!cutoutPick || cutoutPick.stickerId !== null || cutoutBusyId) return;
    firstPickCancelRef.current?.focus();
  }, [cutoutPick?.sourceImageId, cutoutPick?.stickerId, cutoutBusyId]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const coarseMedia = typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)')
      : null;

    const updateViewport = () => {
      setViewportWidth(window.innerWidth);
      setHasCoarsePointer(coarseMedia?.matches ?? false);
    };

    updateViewport();
    window.addEventListener('resize', updateViewport);
    coarseMedia?.addEventListener?.('change', updateViewport);

    return () => {
      window.removeEventListener('resize', updateViewport);
      coarseMedia?.removeEventListener?.('change', updateViewport);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const layoutMediaLists = Object.values(LAYOUT_MEDIA_QUERIES).map((query) => window.matchMedia(query));
    const updateLayoutMedia = () => setLayoutMedia(readLayoutMediaMatches());
    updateLayoutMedia();
    layoutMediaLists.forEach((mediaList) => mediaList.addEventListener?.('change', updateLayoutMedia));
    return () => {
      layoutMediaLists.forEach((mediaList) => mediaList.removeEventListener?.('change', updateLayoutMedia));
    };
  }, []);

  // 저장하는 동안에는 화면 폭이 바뀌어도 고정한 배치를 씁니다. 그래야 캔버스가 다시 마운트되지 않습니다(UX4-1).
  const isMobileEditor = resolveMobileEditor({ lockedMobileLayout, isResponsiveMobile });
  isNoticeOpenRef.current = isNoticeOpen;
  const isTutorialOpenRef = useRef(isTutorialOpen);
  isTutorialOpenRef.current = isTutorialOpen;
  const exportOverlayOpenRef = useRef(exportOverlayOpen);
  exportOverlayOpenRef.current = exportOverlayOpen;
  const previousIsMobileForStickerReplaceRef = useRef(isMobileEditor);

  useLayoutEffect(() => {
    if (isNoticeOpen) {
      cancelPendingStickerReplace();
    }
  }, [isNoticeOpen, cancelPendingStickerReplace]);

  useLayoutEffect(() => {
    if (isTutorialOpen) {
      cancelPendingStickerReplace();
    }
  }, [isTutorialOpen, cancelPendingStickerReplace]);

  useLayoutEffect(() => {
    const wasMobileEditor = previousIsMobileForStickerReplaceRef.current;
    previousIsMobileForStickerReplaceRef.current = isMobileEditor;
    if (wasMobileEditor !== isMobileEditor) {
      cancelPendingStickerReplace();
    }
  }, [isMobileEditor, cancelPendingStickerReplace]);

  // 배치가 데스크톱으로 바뀌면 열려 있던 휴대폰 시트 상태를 닫습니다(UX8-1). 다시 좁혀도 시트가 저절로 열려 누끼 작업 중 포커스를 뺏지 않게 합니다.
  // 시트가 사라지며 포커스가 body로 갔으면 기존 복귀 후보(캔버스·저장 버튼)로 돌려줍니다. 누끼 '취소'처럼 다른 곳에 있는 포커스는 건드리지 않습니다.
  const previousIsMobileEditorRef = useRef(isMobileEditor);
  useEffect(() => {
    const wasMobileEditor = previousIsMobileEditorRef.current;
    previousIsMobileEditorRef.current = isMobileEditor;
    if (!shouldCloseMobileSheet({ wasMobileEditor, isMobileEditor, isSheetOpen: mobilePanel !== null })) return;
    setMobilePanel(null);
    const activeElement = document.activeElement;
    const isRefocusNeeded = shouldRefocusAfterLayoutChange({
      isPending: true,
      activeElement: activeElement ? { isBody: activeElement === document.body, isConnected: activeElement.isConnected } : null,
    });
    if (isRefocusNeeded) focusReturnTarget({ origin: 'layout-change', opener: null });
  }, [isMobileEditor, mobilePanel]);

  // 배치가 휴대폰↔데스크톱으로 바뀌면 캔버스가 다시 마운트되어 붓이 기본값으로 돌아갑니다. 사진 지우기 모드도 함께 끝냅니다(D-6, ST1-1).
  // 휴대폰 회전처럼 제어판·캔버스 배치 미디어 조건만 바뀌어도 보통 상태의 제어판 폭이 달라지므로 끝냅니다(D-13).
  // 선택과 이미 그린 획은 그대로 둡니다. 모드 상자가 한 번도 그려지지 않도록 layout 효과로 둡니다.
  const previousLayoutForEraseRef = useRef({ isMobileEditor, layoutMedia });
  useLayoutEffect(() => {
    const previousLayout = previousLayoutForEraseRef.current;
    previousLayoutForEraseRef.current = { isMobileEditor, layoutMedia };
    if (!shouldEndPhotoEraseOnLayoutChange({
      wasMobileEditor: previousLayout.isMobileEditor,
      isMobileEditor,
      wasLayoutMedia: previousLayout.layoutMedia,
      layoutMedia,
      isPhotoEraseMode: photoToolMode === "erase-photo",
    })) return;
    endPhotoEraseMode();
  }, [isMobileEditor, layoutMedia, photoToolMode, endPhotoEraseMode]);

  // 휴대폰 시트가 떠 있는 동안 뒤 화면에 inert를 걸고, 카드에 포커스를 줍니다(미리 고른 버튼 없음, 설계 10장).
  // 시트는 isMobileEditor일 때만 그려지므로 같은 값으로 거릅니다. 시트가 안 그려지면 mobileSheetRef가 비어 아무것도 하지 않습니다.
  useEffect(() => {
    const container = appContainerRef.current;
    const sheet = mobileSheetRef.current;
    if (!isMobileEditor || mobilePanel === null || !container || !sheet) return;
    const restoreInert = setInertOutside({ container, keep: [sheet, cutoutLockRef.current] });
    if (mobileSheetCardRef.current) focusWithoutScrollIfVisible(mobileSheetCardRef.current);
    return restoreInert;
  }, [isMobileEditor, mobilePanel]);

  // 키보드로 컷 수 버튼이나 프레임 카드를 누르면 누른 버튼이 다른 화면으로 바뀌며 사라집니다. 그때 다음 화면의 시작점(첫 프레임 카드·캔버스)으로 포커스를 줍니다(A7-04).
  // 요청은 누른 쪽이 남기고, 화면이 바뀐 직후(그려진 뒤, 화면에 나타나기 전)에 한 번 쓰고 비웁니다. 마우스·터치는 요청을 남기지 않습니다.
  const pickFocusRequestRef = useRef<PickFocusTarget>('none');
  const requestPickFocus = (pressed: 'cut-count' | 'frame-card', isKeyboardFocused: boolean) => {
    pickFocusRequestRef.current = getPickFocusTarget({ pressed, isKeyboardFocused });
  };
  useLayoutEffect(() => {
    const pickFocusTarget = pickFocusRequestRef.current;
    if (pickFocusTarget === 'none') return;
    pickFocusRequestRef.current = 'none';
    const selector = pickFocusTarget === 'canvas' ? '[data-focus-return="canvas"]' : '[data-focus-return="first-frame-card"]';
    const target = document.querySelector<HTMLElement>(selector);
    if (target) focusWithoutScrollIfVisible(target);
  });

  // 저장에서 온 복귀 뒤 배치(isMobileEditor)가 바뀌어 활성 요소가 body이거나 사라졌으면 지금 배치의 저장 버튼으로 돌려줍니다(UX5-5).
  // 복귀 요청은 손님이 키를 누르거나 눌러서 다른 곳으로 옮기면 버립니다.
  useEffect(() => {
    if (!isSaveLayoutFocusPendingRef.current) return;
    const activeElement = document.activeElement;
    const isRefocusNeeded = shouldRefocusAfterLayoutChange({
      isPending: true,
      activeElement: activeElement ? { isBody: activeElement === document.body, isConnected: activeElement.isConnected } : null,
    });
    if (!isRefocusNeeded) return;
    isSaveLayoutFocusPendingRef.current = false;
    focusReturnTarget({ origin: 'save', opener: null });
  }, [isMobileEditor]);
  useEffect(() => {
    const dropSaveLayoutFocusRequest = () => { isSaveLayoutFocusPendingRef.current = false; };
    window.addEventListener('keydown', dropSaveLayoutFocusRequest, true);
    window.addEventListener('pointerdown', dropSaveLayoutFocusRequest, true);
    return () => {
      window.removeEventListener('keydown', dropSaveLayoutFocusRequest, true);
      window.removeEventListener('pointerdown', dropSaveLayoutFocusRequest, true);
    };
  }, []);

  const exportOverlayRef = useRef<HTMLDivElement>(null); // 공유 화면 바깥(app-container의 직계 자식)
  const exportOverlayCardRef = useRef<HTMLDivElement>(null);
  const wasExportOverlayShownRef = useRef(false);
  const exportOverlayReturnRef = useRef<{ origin: FocusReturnOrigin; opener: HTMLElement | null } | null>(null); // 공유 화면을 닫으면 돌아갈 곳(연 버튼)

  // 공유 화면이 떠 있는 동안 뒤 화면에 inert를 걸고 되돌리기·다시 하기 단축키를 막습니다(UP-12).
  // 미리보기 뒤에서 편집 데이터가 바뀌지 않게 합니다. 확인창이 닫히고 저장이 끝난 뒤에 겁니다(확인창 → 공유 화면 넘겨주기).
  useEffect(() => {
    const container = appContainerRef.current;
    const overlay = exportOverlayRef.current;
    if (!exportOverlayOpen || isExportInFlight || isNoticeOpen || !container || !overlay) return;
    const restoreInert = setInertOutside({ container, keep: [overlay, cutoutLockRef.current] });
    const blockHistoryShortcut = (event: KeyboardEvent) => {
      const command = getHistoryShortcut({ key: event.key, ctrlKey: event.ctrlKey, metaKey: event.metaKey, shiftKey: event.shiftKey, isEditableTarget: false });
      if (!command) return;
      event.preventDefault();
      event.stopPropagation(); // window 캡처 단계에서 멈추므로 위의 전역 되돌리기 처리기(버블 단계)에 닿지 않습니다
    };
    window.addEventListener('keydown', blockHistoryShortcut, true);
    return () => {
      window.removeEventListener('keydown', blockHistoryShortcut, true);
      restoreInert();
    };
  }, [exportOverlayOpen, isExportInFlight, isNoticeOpen]);

  // 공유 화면이 뜨면 카드에 포커스를 주고, 닫히면 덮개를 연 버튼으로 돌아갑니다(없으면 저장 또는 캔버스)(설계 10장).
  // 저장이 진행 중이거나 확인창이 아직 떠 있으면 기다립니다. 위 확인창 복귀 effect가 '저장'에 준 포커스를 카드가 이어받습니다.
  useEffect(() => {
    if (exportOverlayOpen) {
      if (isExportInFlight || isNoticeOpen) return;
      wasExportOverlayShownRef.current = true;
      exportOverlayCardRef.current?.focus();
      return;
    }
    if (!wasExportOverlayShownRef.current) return;
    wasExportOverlayShownRef.current = false;
    const overlayReturn = exportOverlayReturnRef.current ?? { origin: 'save' as const, opener: null };
    exportOverlayReturnRef.current = null;
    focusReturnTarget(overlayReturn);
  }, [exportOverlayOpen, isExportInFlight, isNoticeOpen]);

  const boothyLaunchContext = useMemo(() => parseLaunchContextFromLocation(), []);
  // canSaveToStore는 메인 저장 경로와 '이 스티커만 저장' 숨김이 함께 씁니다(설계 7.6).
  // 매장 실행인데 이어진 창도 저장 주소도 없으면(isStoreSaveMissed) 손님 기기에 파일로 남기고, 매장 목록에는 없다고 알립니다.
  const { canSaveToStore: expectsBoothySessionSave, isManagedByStore, isStoreSaveMissed } = useMemo(() => getStoreConnection({
    launchContext: boothyLaunchContext,
    hasParentHost: findParentHost() !== null,
    hasLocalSaveUrl: getLocalSaveUrl(boothyLaunchContext?.completion?.saveUrl) !== null,
  }), [boothyLaunchContext]);
  const isBoothyImportBridgeAvailable = isManagedByStore;

  useEffect(() => {
    const readyTimer = window.setTimeout(() => {
      notifyBoothyHostReady(boothyLaunchContext);
    }, 0);

    return () => {
      window.clearTimeout(readyTimer);
    };
  }, [boothyLaunchContext]);

  const handleSelect = (id: string | null) => {
    if (id !== selectedStickerIdRef.current) {
      cancelPendingStickerReplace();
      setStickerReplaceAutoNonce(0);
    }
    const selectedImage = id ? editorState.userImages.find((image) => image.id === id) : null;
    // 고른 대상의 메뉴. 열린 패널을 이 메뉴로 맞춥니다(설계 5.5). 휴대폰 시트는 모달이라 열린 동안 캔버스 선택이 없습니다.
    const selectedMenu = getSelectedMenu({ id, texts, stickers });

    setEditorState(prev => ({
      ...prev,
      selection: id,
      selectedSlot: selectedImage?.slotId ?? null,
    }))

    // 텍스트/스티커 선택 상태 업데이트
    if (selectedMenu === 'text') {
      setSelectedTextId(id);
      selectedStickerIdRef.current = null;
      setSelectedStickerId(null);
    } else if (selectedMenu === 'sticker' || selectedMenu === 'cutout') {
      selectedStickerIdRef.current = id;
      setSelectedStickerId(id);
      setSelectedTextId(null);
    } else {
      setSelectedTextId(null);
      selectedStickerIdRef.current = null;
      setSelectedStickerId(null);
    }

    // 휴대폰에서는 숨은 데스크톱 패널을 바꾸지 않습니다. 바꾸면 창을 넓혔을 때 사람이 열어 둔 패널이 다른 패널로 바뀌어 있습니다.
    if (!isMobileEditor) setDesktopPanel((openMenu) => getMenuAfterSelect({ openMenu, selectedMenu }));
  }

  // 이미 고른 글씨·스티커를 다시 누르거나 끌기 시작할 때도 열린 패널을 맞춥니다(Codex 필수 2). 데스크톱 배치에서만 합니다(Codex 2차 필수 3).
  const handleReselect = (id: string) => {
    if (isMobileEditor) return;
    const selectedMenu = getSelectedMenu({ id, texts, stickers });
    setDesktopPanel((openMenu) => getMenuAfterSelect({ openMenu, selectedMenu }));
  };

  const handleSlotSelect = (slotId: string | null) => {
    setEditorState(prev => ({ ...prev, selectedSlot: slotId }))
  }

  // 달력 장 받기 요청 번호. 받는 사이 다른 틀을 고르거나 적용하면 무효화해 늦게 온 장이 아무것도 하지 않게 합니다.
  const [calendarPageRequest] = useState(createLatestRequest);

  // 사진은 판단 결과의 처리 방식을 따릅니다. 같은 번호 칸을 남기거나(프레임이 낄 때) 모두 비웁니다(달력끼리). 글씨·스티커는 남깁니다.
  const applyLayoutChange = (target: LayoutTarget, photoHandling: PhotoHandling) => {
    if (isCutoutLocked()) return;
    trackUsage('layout_select', target.kind === 'calendar'
      ? { layout_kind: 'calendar', layout_id: target.page.id, design_id: target.page.designId, months_per_page: target.page.monthsPerPage, photo_handling: photoHandling }
      : { layout_kind: 'frame', layout_id: target.frameType, photo_handling: photoHandling });
    calendarPageRequest.cancel();
    cancelPendingStickerReplace();
    // 확인창 안내의 장수와 같은 계산입니다.
    const { kept: nextUserImages } = splitPhotosByLayout({
      photos: editorState.userImages,
      nextSlotIds: getLayoutTargetLayout(target).slots.map((slot) => slot.id),
      photoHandling,
    });
    const nextDocument: EditorDocument = { userImages: nextUserImages, texts, stickers, frameColor: editorState.frameColor };
    setHistory(createHistory(nextDocument));
    setTextDeleteRecord(null); // 기록을 초기화하므로 지우기 안내도 지웁니다(UR-2)
    setSelectedCalendarPage(target.kind === 'calendar' ? target : null);
    setEditorState((previous) => ({
      ...previous,
      selectedFrame: target.kind === 'frame' ? target.frameType : null,
      userImages: nextUserImages,
      selectedSlot: null,
      selection: null,
    }));
    // 텍스트 및 스티커는 삭제하지 않고 선택 상태만 초기화합니다.
    setSelectedTextId(null);
    selectedStickerIdRef.current = null;
    setSelectedStickerId(null);
    setInlineStatus(null);
    setMobilePanel(null);
    setDesktopPanel(null);
    setCanvasMode('editor');
  };

  const handleFrameSelect = (rawFrameType: string | null, isKeyboardFocused = false) => {
    const hasContent = hasLayoutContent({
      textCount: texts.length,
      stickerCount: stickers.length,
      userImageCount: editorState.userImages.length,
    });
    const nextFrameType = normalizeFrameType(rawFrameType);
    const nextFrameLayout = nextFrameType ? getFrameEditorLayout(nextFrameType) : null;
    const nextFrameDroppedCount = nextFrameLayout
      ? splitPhotosByLayout({
        photos: editorState.userImages,
        nextSlotIds: nextFrameLayout.slots.map((slot) => slot.id),
        photoHandling: 'keep-same-slot',
      }).dropped.length
      : undefined;
    const decision = getFrameSelectionDecision({
      rawFrameType,
      currentLayout,
      hasContent,
      droppedPhotoCount: nextFrameDroppedCount,
      fromOrientation: selectedLayout?.orientation,
      toOrientation: nextFrameLayout?.orientation,
      hasOverlayItems: texts.length > 0 || stickers.length > 0,
    });

    if (decision.kind === 'noop') return;
    calendarPageRequest.cancel(); // 받는 중인 달력 장은 버립니다
    if (decision.kind === 'activate-editor') {
      requestPickFocus('frame-card', isKeyboardFocused);
      setCanvasMode('editor');
      return;
    }
    if (decision.kind === 'confirm' && currentLayout) {
      setNotice({ kind: 'layout-change', target: { kind: 'frame', frameType: decision.frameType }, fromKind: currentLayout.kind, photoHandling: decision.photoHandling });
      return;
    }

    requestPickFocus('frame-card', isKeyboardFocused);
    applyLayoutChange({ kind: 'frame', frameType: decision.frameType }, decision.photoHandling);
    if (currentLayout && hasContent) {
      setInlineStatus({ kind: 'layout-switched', layoutKind: 'frame' });
    }
  }

  // 달력 장 고르기: 장 JSON과 오버레이를 다 받은 뒤 틀을 바꿉니다. 받는 동안 지금 캔버스는 그대로입니다.
  // 받기 전(이미 열린 장인지)과 받은 뒤(그때의 상태) 모두 같은 판단을 씁니다.
  const getCalendarPageDecision = (pageId: string, choiceLayout?: EditorLayout) => {
    const hasContent = hasLayoutContent({ textCount: texts.length, stickerCount: stickers.length, userImageCount: editorState.userImages.length });
    const nextPhotoHandling = currentLayout
      ? getPhotoHandling({
        fromKind: currentLayout.kind,
        toKind: 'calendar',
        fromId: currentLayout.id,
        toId: pageId,
        fromSlotCount: selectedLayout?.slots.length,
        toSlotCount: choiceLayout?.slots.length,
      })
      : 'keep-same-slot';
    const nextDroppedCount = choiceLayout
      ? splitPhotosByLayout({
        photos: editorState.userImages,
        nextSlotIds: choiceLayout.slots.map((slot) => slot.id),
        photoHandling: nextPhotoHandling,
      }).dropped.length
      : undefined;
    return getLayoutSelectionDecision({
      currentLayout,
      nextLayout: { id: pageId, kind: 'calendar' },
      hasContent,
      droppedPhotoCount: nextDroppedCount,
      fromSlotCount: selectedLayout?.slots.length,
      toSlotCount: choiceLayout?.slots.length,
    });
  };
  // 지금 틀을 그대로 두고 패널을 닫은 뒤 편집 화면으로 갑니다.
  const returnToEditor = (isKeyboardFocused: boolean) => {
    requestPickFocus('frame-card', isKeyboardFocused);
    setMobilePanel(null);
    setDesktopPanel(null);
    setCanvasMode('editor');
  };
  // 받은 뒤의 판단은 그때의 상태로 해야 하므로 렌더마다 새로 담는 함수로 넘깁니다.
  const chooseCalendarPageRef = useRef<(choice: CalendarPageChoice, isKeyboardFocused: boolean) => void>(() => undefined);
  chooseCalendarPageRef.current = (choice, isKeyboardFocused) => {
    const hasContent = hasLayoutContent({ textCount: texts.length, stickerCount: stickers.length, userImageCount: editorState.userImages.length });
    const decision = getCalendarPageDecision(choice.layout.id, choice.layout);
    if (decision.kind === 'activate-editor') {
      returnToEditor(isKeyboardFocused);
      return;
    }
    if (decision.kind === 'confirm' && currentLayout) {
      setNotice({ kind: 'layout-change', target: choice, fromKind: currentLayout.kind, photoHandling: decision.photoHandling });
      return;
    }
    requestPickFocus('frame-card', isKeyboardFocused);
    applyLayoutChange(choice, decision.photoHandling);
    if (currentLayout && hasContent) {
      setInlineStatus({ kind: 'layout-switched', layoutKind: 'calendar' });
    }
  };

  const handleCalendarPageSelect = async (page: CalendarPage, isKeyboardFocused = false) => {
    // 이미 열린 장이면 받지 않고 아무것도 지우지 않은 채 편집 화면으로 갑니다. 받는 중인 다른 장은 버립니다.
    if (getCalendarPageDecision(page.id).kind === 'activate-editor') {
      calendarPageRequest.cancel();
      returnToEditor(isKeyboardFocused);
      return;
    }
    const requestId = calendarPageRequest.start();
    try {
      const choice = await loadCalendarPageChoice(page);
      if (!calendarPageRequest.isLatest(requestId)) return; // 그 사이 다른 틀을 골랐으면 아무것도 하지 않습니다
      chooseCalendarPageRef.current(choice, isKeyboardFocused);
    } catch (error) {
      console.warn('[App] 달력 장을 불러오지 못했습니다', page.id, error);
      if (calendarPageRequest.isLatest(requestId)) setInlineStatus({ kind: 'calendar-load-failed' });
    }
  };

  const handleCategoryPick = (category: string, isKeyboardFocused = false) => {
    const outcome = getCategorySelectionOutcome({ selectedCategory, category });
    trackUsage('category_pick', { category });
    requestPickFocus('cut-count', isKeyboardFocused);
    setSelectedCategory(outcome.nextCategory);
    setCanvasMode(outcome.nextCanvasMode);
  };

  const handleImageUpload = useCallback((file: File, slotId: string, { keepsSelection = false }: { keepsSelection?: boolean } = {}) => {
    if (isUnsupportedRawImageFile(file)) {
      setInlineStatus({ kind: 'unsupported-raw-photo' });
      return;
    }
    trackUsage('photo_add', { file_type: getSafeImageFileType(file.type), file_size_mb: file.size / (1024 * 1024) });
    if (currentDocumentRef.current.userImages.some((image) => image.slotId === slotId)) trackUsage('photo_replace');
    const imageId = `img-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const url = URL.createObjectURL(file);

    const newImage: UserImage = {
      id: imageId,
      file,
      url,
      slotId,
      x: 0,
      y: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      edits: createDefaultPhotoEdits()
    };

    setEditorState(prev => {
      const filteredImages = prev.userImages.filter(img => img.slotId !== slotId);
      const newUserImages = [...filteredImages, newImage];
      return {
        ...prev,
        userImages: newUserImages,
        ...(keepsSelection ? {} : { selection: imageId, selectedSlot: slotId }),
      };
    });

    if (keepsSelection) return;
    setSelectedTextId(null);
    setSelectedStickerId(null);
    selectedStickerIdRef.current = null;
    cancelPendingStickerReplace();
    if (!faceGuideShownRef.current) pendingFaceGuideRef.current = [imageId];
  }, [cancelPendingStickerReplace]);

  // 빈 칸 2개 이상일 때 여러 장의 사진을 빈 칸에 차례로 한 번에 채웁니다.
  const handleBatchImageUpload = useCallback((files: File[]) => {
    if (!selectedLayout || files.length === 0 || isCutoutLocked() || exportInFlightRef.current) return;
    const rawFiles = files.filter((file) => isUnsupportedRawImageFile(file));
    const imageFiles = files.filter((file) => !isUnsupportedRawImageFile(file) && (!file.type || file.type.startsWith('image/')));
    const skippedInvalidCount = files.length - imageFiles.length;
    if (imageFiles.length === 0) {
      setInlineStatus({ kind: rawFiles.length > 0 ? 'unsupported-raw-photo' : 'batch-upload-invalid' });
      return;
    }
    const occupiedSlotIds = new Set(currentDocumentRef.current.userImages.map((image) => image.slotId));
    const emptySlots = selectedLayout.slots.filter((slot) => !occupiedSlotIds.has(slot.id));
    if (emptySlots.length === 0) return;

    const filesToPlace = imageFiles.slice(0, emptySlots.length);
    const createdImages: UserImage[] = filesToPlace.map((file, index) => {
      trackUsage('photo_add', { file_type: getSafeImageFileType(file.type), file_size_mb: file.size / (1024 * 1024) });
      return {
        id: `img-${Date.now()}-${index}-${Math.random().toString(36).substr(2, 9)}`,
        file,
        url: URL.createObjectURL(file),
        slotId: emptySlots[index].id,
        x: 0,
        y: 0,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        edits: createDefaultPhotoEdits(),
      };
    });
    const createdSlotIds = new Set(createdImages.map((image) => image.slotId));
    if (!faceGuideShownRef.current) pendingFaceGuideRef.current = createdImages.map((image) => image.id);

    flushHistory();
    setEditorState((prev) => ({
      ...prev,
      userImages: [...prev.userImages.filter((image) => !createdSlotIds.has(image.slotId)), ...createdImages],
      selection: createdImages[0].id,
      selectedSlot: createdImages[0].slotId,
    }));
    setSelectedTextId(null);
    setSelectedStickerId(null);
    selectedStickerIdRef.current = null;
    cancelPendingStickerReplace();

    if (imageFiles.length > emptySlots.length) {
      setInlineStatus({ kind: 'batch-upload-info', filledCount: emptySlots.length, ...(skippedInvalidCount > 0 ? { skippedCount: skippedInvalidCount } : {}) });
    } else if (rawFiles.length > 0) {
      const otherSkippedCount = skippedInvalidCount - rawFiles.length;
      setInlineStatus({
        kind: 'batch-upload-partial-raw',
        filledCount: createdImages.length,
        rawSkippedCount: rawFiles.length,
        ...(otherSkippedCount > 0 ? { otherSkippedCount } : {}),
      });
    } else if (skippedInvalidCount > 0) {
      setInlineStatus({ kind: 'batch-upload-partial-invalid', filledCount: createdImages.length, skippedCount: skippedInvalidCount });
    } else {
      setInlineStatus(null);
    }
  }, [cancelPendingStickerReplace, flushHistory, selectedLayout]);

  const handleBoothyImportRequest = useCallback((slotId: string, requestedFrom: ImportRequestSource = 'slot') => {
    if (!isBoothyImportBridgeAvailable) {
      return false;
    }

    const boothyHost = findParentHost();

    if (!boothyHost) {
      return false;
    }

    setInlineStatus(null); // 요청을 실제로 보낼 때만 지난 가져오기 실패 줄을 지움
    trackUsage('boothy_import_request');

    if (pendingBoothyImport) {
      // Recover from a missed host response by retrying the same correlation.
      setPendingBoothyImport({
        correlationId: pendingBoothyImport.correlationId,
        slotId,
        requestedFrom,
      });
      boothyHost.window.postMessage(
        {
          correlationId: pendingBoothyImport.correlationId,
          sessionId: boothyLaunchContext?.sessionId?.trim() || undefined,
          type: 'editor.import_requested',
        } satisfies BoothyImportRequestMessage,
        boothyHost.origin,
      );
      return true;
    }

    const request: BoothyImportRequestMessage = {
      correlationId: `editor-import-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      sessionId: boothyLaunchContext?.sessionId?.trim() || undefined,
      type: 'editor.import_requested',
    };

    setPendingBoothyImport({
      correlationId: request.correlationId,
      slotId,
      requestedFrom,
    });
    boothyHost.window.postMessage(request, boothyHost.origin);

    return true;
  }, [boothyLaunchContext, isBoothyImportBridgeAvailable, pendingBoothyImport]);

  useEffect(() => {
    if (!pendingBoothyImport) {
      return;
    }

    let isDisposed = false;

    const handleMessage = (event: MessageEvent<BoothyImportResponseMessage>) => {
      const boothyHost = findParentHost();

      if (!boothyHost || !isMessageFromHost(event, boothyHost)) {
        return;
      }

      if (!event.data || typeof event.data !== 'object') {
        return;
      }

      if (event.data.correlationId !== pendingBoothyImport.correlationId) {
        return;
      }

      if (event.data.type === 'editor.import_cancelled') {
        setPendingBoothyImport(null);
        return;
      }

      if (event.data.type === 'editor.import_failed') {
        setPendingBoothyImport(null);
        console.warn('오늘 찍은 사진을 불러오지 못했어요', event.data);
        setInlineStatus({ kind: 'import-failed', requestedFrom: pendingBoothyImport.requestedFrom });
        return;
      }

      if (event.data.type !== 'editor.import_selected') {
        return;
      }

      void createImportedFileFromDataUrl(
        event.data.asset.previewDataUrl,
        event.data.asset.photoId,
      )
        .then((file) => {
          if (isDisposed) {
            return;
          }

          trackUsage('boothy_import_done');
          if (isCutoutLocked()) {
            heldBoothyImportRef.current = { file, slotId: pendingBoothyImport.slotId }; // 잠금 중: 마지막 한 건만 보관했다가 풀린 뒤 적용
          } else if (exportInFlightRef.current) {
            deferredBoothyImportRef.current = { file, slotId: pendingBoothyImport.slotId }; // 저장 중: 저장이 끝난 뒤 적용
          } else {
            handleImageUpload(file, pendingBoothyImport.slotId);
          }
          setPendingBoothyImport(null);
        })
        .catch((error) => {
          if (isDisposed) {
            return;
          }

          setPendingBoothyImport(null);
          console.warn('오늘 찍은 사진을 불러오지 못했어요', error);
          setInlineStatus({ kind: 'import-failed', requestedFrom: pendingBoothyImport.requestedFrom });
        });
    };

    window.addEventListener('message', handleMessage);

    return () => {
      isDisposed = true;
      window.removeEventListener('message', handleMessage);
    };
  }, [handleImageUpload, pendingBoothyImport]);

  useEffect(() => {
    if (cutoutBusyId) return;
    flushHistory(); // 누끼 결과까지를 한 단계로 닫음
    const heldImport = heldBoothyImportRef.current;
    heldBoothyImportRef.current = null;
    if (heldImport) {
      boothyReleasePendingRef.current = true; // 사진이 문서에 들어간 다음 렌더에서 보류 스티커를 붙임(N17)
      // 방금 만든(또는 다듬던) 스티커가 골라져 있으면 그 카드와 안내를 그대로 둡니다.
      handleImageUpload(heldImport.file, heldImport.slotId, { keepsSelection: selectedStickerId !== null });
    }
  }, [cutoutBusyId]);

  // 저장이 끝나면 저장 중 도착한 Boothy 사진을 그 슬롯에 넣습니다.
  useEffect(() => {
    if (isExportInFlight) return;
    const deferredImport = deferredBoothyImportRef.current;
    deferredBoothyImportRef.current = null;
    if (deferredImport) handleImageUpload(deferredImport.file, deferredImport.slotId);
  }, [isExportInFlight]);

  const handleImageTransform = (imageId: string, transform: Partial<UserImage>) => {
    const fields = Object.keys(transform).sort().join(',');
    trackUsageThrottled('photo_transform', { fields }, fields);
    setEditorState(prev => ({
      ...prev,
      userImages: prev.userImages.map(img =>
        img.id === imageId ? { ...img, ...transform } : img
      )
    }));
  }

  const handlePhotoEditsChange = (imageId: string, edits: PhotoEdits) => {
    trackUsage('photo_adjust', { preset_id: edits.presetId ?? 'custom' }); // 분위기·밝기 등 보정 버튼에서만 부릅니다
    setEditorState((previous) => ({
      ...previous,
      userImages: previous.userImages.map((image) => (image.id === imageId ? { ...image, edits } : image)),
    }));
  }

  const handleFaceRetouchApply = (imageId: string, edits: PhotoEdits, summary: FaceRetouchApplySummary) => {
    trackUsage('face_retouch_apply', {
      face_count: summary.faceCount,
      retouched_face_count: summary.retouchedFaceCount,
      face_preset: summary.presetId,
      edited_individual: summary.editedIndividual,
      used_compare: summary.usedCompare,
    });
    setEditorState((previous) => ({
      ...previous,
      userImages: previous.userImages.map((image) => (image.id === imageId ? { ...image, edits } : image)),
    }));
  }

  const handleFaceRetouchOpen = ({ hasExistingRetouch }: { hasExistingRetouch: boolean }) => {
    trackUsage('face_retouch_open', { has_existing_retouch: hasExistingRetouch });
  }

  const handleFaceRetouchReady = ({ faceCount, durationMs, fromCache }: { faceCount: number; durationMs: number; fromCache: boolean }) => {
    trackUsage('face_retouch_ready', { face_count: faceCount, duration_ms: durationMs, from_cache: fromCache });
  }

  const handleFaceRetouchCancel = ({ stage, faceCount }: { stage: FaceRetouchCancelStage; faceCount?: number }) => {
    trackUsage('face_retouch_cancel', { stage, face_count: faceCount });
  }

  const handleFaceRetouchFailed = ({ failReason }: { failReason: FaceRetouchFailReason }) => {
    trackUsage('face_retouch_failed', { fail_reason: failReason });
  }

  const handleCalendarMonthsPick = (monthsPerPage: number, place: 'panel' | 'lightbox') => {
    trackUsage('calendar_months_pick', { months_per_page: monthsPerPage, place });
  }

  const handleCalendarPreviewOpen = (designId: string, monthsPerPage: number) => {
    trackUsage('calendar_preview_open', { design_id: designId, months_per_page: monthsPerPage });
  }

  const selectedPhotoId = getSelectedImageFromState({
    selection: editorState.selection,
    selectedSlot: editorState.selectedSlot,
    userImages: editorState.userImages,
  })?.id ?? null;

  // 지우기 모드는 들어갈 때 고른 사진(소유 사진)에 묶습니다(SP-1).
  const handlePhotoToolModeChange = (mode: PhotoToolMode) => {
    trackUsage('photo_tool_mode', { mode });
    setEraseOwnerImageId(mode === "erase-photo" ? selectedPhotoId : null);
    setPhotoToolMode(mode);
  };

  // 캔버스·칸 목록 어느 경로든 실제 선택 사진이 바뀌거나, 소유 사진이 문서에서 사라지면 모드를 끕니다.
  // 프레임 변경과 Delete는 선택이 null이 되거나 사진이 사라져 여기서 걸립니다. 그리기 전에 끄도록 layout 효과로 둡니다.
  useLayoutEffect(() => {
    if (photoToolMode !== "erase-photo") return;
    if (shouldKeepPhotoEraseMode({ eraseOwnerImageId, selectedImageId: selectedPhotoId, userImages: editorState.userImages })) return;
    endPhotoEraseMode();
  }, [photoToolMode, eraseOwnerImageId, selectedPhotoId, editorState.userImages, endPhotoEraseMode]);

  useLayoutEffect(() => {
    if (photoToolMode !== "pick-point") return;
    if (shouldKeepCutoutPickMode({ owner: cutoutPick, selection: editorState.selection, userImages: editorState.userImages, layoutId: selectedLayout?.id ?? null, isCanvasVisible: canvasMode === "editor" })) return;
    endCutoutPickMode(); // 다른 선택, 원본 사진 빼기·바꾸기(같은 칸 새 사진은 id가 바뀜), 프레임 변경, 프레임 갤러리로 나감(Codex 2차 필수 7)
  }, [photoToolMode, cutoutPick, editorState.selection, editorState.userImages, selectedLayout?.id, canvasMode, endCutoutPickMode]);
  // 되돌리기·저장 진입처럼 모드만 끈 길에서도 세션과 보관 캔버스를 비웁니다.
  // 갤러리로 나가면 CanvasStage가 내려가므로 캔버스 쪽 정리에 기대지 않습니다.
  useEffect(() => { if (photoToolMode !== "pick-point") setCutoutPick(null); }, [photoToolMode]);

  // 완성 획을 최신 문서에 덧붙입니다(SP-4).
  const handlePhotoEraseStrokeAdd = (imageId: string, stroke: BrushStroke) => {
    trackUsageThrottled('photo_erase'); // 획마다 부르므로 3초에 한 번만 셉니다
    setEditorState((previous) => ({ ...previous, userImages: appendEraseStroke(previous.userImages, imageId, stroke) }));
  };

  const handleApplyAdjustToAll = (sourceImageId: string) => {
    trackUsage('adjust_apply_all');
    setEditorState((previous) => ({ ...previous, userImages: copyAdjustToAll(previous.userImages, sourceImageId) }));
  }

  const photoWorkingMaxSide = isMobileEditor ? PHOTO_WORKING_MAX_SIDE.mobile : PHOTO_WORKING_MAX_SIDE.desktop;

  const handleFrameColorChange = (color: string) => {
    trackUsage('frame_color_change', { color });
    setEditorState(prev => ({ ...prev, frameColor: color }))
  }

  const handleZoomChange = (zoom: number) => {
    setEditorState(prev => ({ ...prev, zoom }))
  }

  useEffect(() => {
    if (!isResponsiveMobile) {
      setMobilePanel(null);
    }
  }, [isResponsiveMobile]);

  const getTextWidth = useCallback((textItem: CanvasText) => {
    if (textItem.isVertical) {
      return Math.max(textItem.fontSize * 0.6, 1);
    }

    if (typeof document === 'undefined') {
      const lines = textItem.text.split('\n');
      const maxLen = Math.max(...lines.map(l => l.length));
      return Math.max(maxLen * textItem.fontSize * 0.6, 1);
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const lines = textItem.text.split('\n');
      const maxLen = Math.max(...lines.map(l => l.length));
      return Math.max(maxLen * textItem.fontSize * 0.6, 1);
    }

    ctx.font = `${textItem.isItalic ? 'italic ' : ''}${textItem.isBold ? 'bold ' : ''}${textItem.fontSize}px ${textItem.fontFamily}`;
    const lines = textItem.text.split('\n');
    let maxWidth = 1;
    lines.forEach(line => {
      const text = line.length > 0 ? line : ' ';
      const width = ctx.measureText(text).width;
      if (width > maxWidth) maxWidth = width;
    });

    return maxWidth;
  }, []);

  const getMinimumTextBoxWidth = useCallback((textItem: Pick<CanvasText, 'text' | 'fontSize' | 'fontFamily' | 'isBold' | 'isItalic' | 'isVertical'>) => {
    const measuredWidth = getTextWidth(textItem as CanvasText);
    return getMinimumTextBoxWidthForMeasuredWidth({
      measuredWidth,
      isVertical: textItem.isVertical,
    });
  }, [getTextWidth]);

  // 글자에 쓰인 폰트를 받은 뒤 상자 너비를 실제 폰트로 다시 잰다(캔버스도 다시 그려진다).
  // 받지 못한 폰트 이름을 돌려준다. 그 글자는 받을 때까지 받기 전 기준 폭을 남겨 둔다.
  const loadTextFonts = useCallback(async (fontFamilies: string[]) => {
    const failedFontFamilies = await fontLoader.ensureLoaded(fontFamilies);
    const remeasureTexts = (prevTexts: CanvasText[]) => applyLoadedFontBoxWidths(prevTexts, {
      isFontReady: fontLoader.isReady,
      getMinimumBoxWidth: getMinimumTextBoxWidth,
    });
    // 재측정은 편집이 아니므로 기록 속 문서에도 똑같이 적용해 새 단계를 만들지 않는다(되돌리기·다시하기 한 번에).
    const remeasureDocument = createDocumentTextsMapper(remeasureTexts);
    setTexts(remeasureTexts);
    setHistory(prev => mapHistory(prev, remeasureDocument));
    setTextDeleteRecord(prev => mapTextDeleteRecord(prev, remeasureDocument));
    return failedFontFamilies;
  }, [getMinimumTextBoxWidth]);

  // 저장용: 못 받은 폰트는 한 번 더 받아 보고, 모두 합쳐 상한까지만 기다린다. 넘으면 쓰인 폰트를 모두 못 받은 것으로 본다.
  const loadTextFontsForSave = useCallback((fontFamilies: string[]) => resolveWithinTimeout(
    loadTextFonts(fontFamilies).then((failedFontFamilies) => (
      failedFontFamilies.length > 0 ? loadTextFonts(failedFontFamilies) : failedFontFamilies
    )),
    SAVE_FONT_WAIT_LIMIT_MS,
    fontFamilies,
  ), [loadTextFonts]);

  useEffect(() => {
    const pendingFontFamilies = texts
      .map(text => text.fontFamily)
      .filter(fontFamily => !fontLoader.isReady(fontFamily) && !fontLoader.hasFailed(fontFamily));
    if (pendingFontFamilies.length === 0) return;
    void loadTextFonts(pendingFontFamilies);
  }, [texts, loadTextFonts]);

  const handleTextInsert = (textData: {
    text: string;
    fontSize: number;
    fontFamily: string;
    fontColor: string;
    isBold: boolean;
    isItalic: boolean;
    isVertical: boolean;
    textAlign: TextAlign;
    x: number;
    y: number;
  }) => {
    if (!selectedLayout) {
      setInlineStatus({ kind: 'save-blocked', message: SAVE_NEEDS_LAYOUT_MESSAGE });
      return;
    }
    trackUsage('text_add', {
      font_family: textData.fontFamily,
      font_size: textData.fontSize,
      font_color: textData.fontColor,
      is_bold: textData.isBold,
      is_italic: textData.isItalic,
      is_vertical: textData.isVertical,
      text_align: textData.textAlign,
      text_length: textData.text.length, // 글자 수만 보냅니다. 글 내용은 보내지 않습니다
    });
    // 이미 같은 자리에 글씨가 있으면 새 글씨가 겹치지 않도록 살짝 옮겨 배치합니다.
    let insertX = textData.x;
    let insertY = textData.y;
    const stepY = Math.max(24, Math.round(textData.fontSize * 1.6));
    const minY = 24;
    const maxY = Math.max(minY, selectedLayout.canvasHeight - 24);
    let offsetStep = 0;
    while (
      offsetStep < 12 &&
      texts.some((existing) => Math.abs(existing.x - insertX) < 12 && Math.abs(existing.y - insertY) < 12)
    ) {
      offsetStep += 1;
      const nextDown = textData.y + stepY * offsetStep;
      const nextUp = textData.y - stepY * offsetStep;
      if (nextDown <= maxY) {
        insertY = nextDown;
      } else if (nextUp >= minY) {
        insertY = nextUp;
      } else {
        insertX = Math.min(Math.max(24, selectedLayout.canvasWidth - 24), insertX + 18);
        insertY = Math.max(minY, Math.min(maxY, textData.y + ((offsetStep % 3) - 1) * 18));
      }
    }
    const newText: CanvasText = {
      id: `text-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      ...textData,
      x: insertX,
      y: insertY,
      boxWidth: 0,
      rotation: 0,
    };
    Object.assign(newText, resolveFontAwareTextBoxWidth({
      previousBoxWidth: 0,
      hasExplicitBoxWidth: false,
      minimumBoxWidth: getMinimumTextBoxWidth(newText),
      didOrientationChange: false,
      isFontReady: fontLoader.isReady(newText.fontFamily),
    }));

    setTexts(prev => [...prev, newText]);
    cancelPendingStickerReplace();
    setSelectedTextId(newText.id); // 새로 삽입한 텍스트를 선택 상태로
    selectedStickerIdRef.current = null;
    setSelectedStickerId(null);
    setEditorState(prev => ({ ...prev, selection: newText.id, selectedSlot: null }));
  }


  const handleTextMove = (textId: string, x: number, y: number) => {
    trackUsageThrottled('text_move');
    setTexts(prev =>
      prev.map(text =>
        text.id === textId ? { ...text, x, y } : text
      )
    );
  }

  const handleTextUpdate = (textId: string, updates: Partial<{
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
    textAlign: TextAlign;
    rotation: number;
  }>) => {
    const fields = Object.keys(updates).sort().join(','); // 바뀐 항목 이름만 보냅니다(글 내용은 보내지 않음)
    trackUsageThrottled('text_edit', { fields, font_family: updates.fontFamily }, fields);
    // 줄 수가 바뀌면 앞줄까지를 한 단계로 남깁니다. 쉬지 않고 두 줄을 써도 되돌리기 한 번에 함께 사라지지 않습니다.
    const currentText = texts.find((text) => text.id === textId)?.text;
    if (updates.text !== undefined && currentText !== undefined && countLines(updates.text) !== countLines(currentText)) closeHistoryStep();
    setTexts(prev =>
      prev.map(text => {
        if (text.id !== textId) {
          return text;
        }

        const updatedText: CanvasText = { ...text, ...updates };
        const widthRelatedUpdated =
          updates.text !== undefined ||
          updates.boxWidth !== undefined ||
          updates.fontSize !== undefined ||
          updates.fontFamily !== undefined ||
          updates.isBold !== undefined ||
          updates.isItalic !== undefined ||
          updates.isVertical !== undefined;

        if (widthRelatedUpdated) {
          const minimumBoxWidth = getMinimumTextBoxWidth(updatedText);
          const didOrientationChange =
            updates.isVertical !== undefined &&
            updates.isVertical !== text.isVertical &&
            updates.boxWidth === undefined;

          const { boxWidth, boxWidthBeforeFontLoad } = resolveFontAwareTextBoxWidth({
            previousBoxWidth: updatedText.boxWidth,
            boxWidthBeforeFontLoad: text.boxWidthBeforeFontLoad,
            hasExplicitBoxWidth: updates.boxWidth !== undefined,
            minimumBoxWidth,
            didOrientationChange,
            isFontReady: fontLoader.isReady(updatedText.fontFamily),
          });
          updatedText.boxWidth = boxWidth;
          updatedText.boxWidthBeforeFontLoad = boxWidthBeforeFontLoad;
        }

        return updatedText;
      })
    );
  }

  const handleTextDelete = (textId: string) => {
    trackUsage('text_delete');
    setTextDeleteRecord({
      base: pushHistory(history, currentDocument, isSameEditorDocument).present, // 지우기 직전 기록 맨 위(누를 때 flush된 그 객체)
      deleted: { ...currentDocument, texts: currentDocument.texts.filter((text) => text.id !== textId) },
    });
    setTexts(prev => prev.filter(text => text.id !== textId));

    // 삭제된 텍스트가 선택된 상태였다면 선택 해제
    if (selectedTextId === textId) {
      setSelectedTextId(null);
      setEditorState(prev => ({ ...prev, selection: null }));
    }
  }

  const selectInsertedSticker = useCallback((stickerId: string) => {
    insertedStickerIdRef.current = stickerId;
    cancelPendingStickerReplace();
    selectedStickerIdRef.current = stickerId;
    setSelectedStickerId(stickerId);
    setSelectedTextId(null); // Text 선택 해제
    setEditorState(prev => ({ ...prev, selection: stickerId, selectedSlot: null }));
  }, [cancelPendingStickerReplace]);

  // 포인터를 누르고 있는 동안 끝난 스티커와 누끼 잠금 중 끝난 스티커는 진행 중인 끌기를 끊지 않도록 보류한다.
  const shouldHoldStickerInsert = useCallback(
    () => isCutoutLocked() || hasActivePointers(pointerPresenceRef.current),
    [],
  );

  // 크기와 자리는 붙이는 순간 placeSticker가 정합니다.
  const createSticker = (src: string, { width, height }: { width: number; height: number }): CanvasSticker => ({
    id: `sticker-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    src,
    x: 0,
    y: 0,
    width,
    height,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    flipX: false,
    flipY: false,
    tintColor: null,
  });

  const placeSticker = (sticker: CanvasSticker, existingStickers: CanvasSticker[], dropCenter: CanvasPoint | null = null): CanvasSticker => {
    if (!selectedLayout) return sticker; // 틀이 없으면 붙이기를 시작하지 않습니다
    // 내 사진 스티커는 새로 생긴 것이 바로 보이게 캔버스 가운데에 붙입니다. 달력은 가운데가 날짜라 사진 칸 안에 붙입니다.
    const isCanvasCentered = Boolean(sticker.cutout) && !selectedCalendarPage;
    const sourceSlotId = editorState.userImages.find((image) => image.id === sticker.cutout?.sourceImageId)?.slotId ?? null;
    const stageDisplay = stageDisplayRef.current; // 화면 배율에 맞춰 손잡이까지 보일 여백을 둡니다
    const { x, y, scale } = getStickerPlacement({
      kind: sticker.cutout ? "cutout" : "decor",
      dimensions: sticker,
      layout: selectedLayout,
      stickers: existingStickers,
      isCanvasCentered,
      selectedSlotId: isCanvasCentered ? sourceSlotId : editorState.selectedSlot,
      photoSlotIds: editorState.userImages.map((image) => image.slotId),
      dropCenter,
      displayScale: stageDisplay ? stageDisplay.size.width / selectedLayout.canvasWidth : null,
    });
    return { ...sticker, x, y, scaleX: scale, scaleY: scale };
  };
  const placeStickerRef = useRef(placeSticker); // 보류 스티커를 붙이는 effect가 지금 틀과 칸으로 자리를 정하려고 둡니다
  placeStickerRef.current = placeSticker;

  // 목록에서 누르기와 캔버스에 끌어 놓기가 함께 씁니다. 끌어 놓으면 dropCenter를 가운데로 붙입니다.
  const handleStickerInsert = async (
    src: string,
    { dropCenter = null, isKeyboardFocused = false }: { dropCenter?: CanvasPoint | null; isKeyboardFocused?: boolean } = {},
  ) => {
    cancelPendingStickerReplace();
    setMobilePanel(null); // 모바일 시트를 닫아 붙은 결과를 바로 보여 줌
    if (!selectedLayout) {
      rememberNoticeOpener(null, 'layout-change', mobileSheetOpenerRef.current);
      setNotice({ kind: 'sticker-needs-layout' });
      return;
    }
    trackUsage('sticker_add', getStickerAnalyticsId(src));
    setCanvasMode('editor'); // 프레임 고르기 화면에서 눌러도 붙는 것이 보이게 돌아감
    const dimensions = await loadStickerDimensions(src, {
      fallbackWidth: DEFAULT_STICKER_WIDTH,
      fallbackHeight: DEFAULT_STICKER_HEIGHT,
    });
    const newSticker = createSticker(src, dimensions);
    if (isKeyboardFocused) stickerEditFocusIdRef.current = newSticker.id;

    if (shouldHoldStickerInsert()) {
      heldStickerRef.current.push({ sticker: newSticker, dropCenter }); // 완료 순서대로 보관했다가 잠금·포인터가 풀린 뒤 하나씩 붙임
      return;
    }

    // 치수를 읽는 동안 끝난 앞선 편집과 섞이지 않도록 삽입 직전에 기록 경계를 닫는다.
    flushHistory();
    setStickers((previous) => [...previous, placeSticker(newSticker, previous, dropCenter)]); // 연달아 눌러도 앞 스티커를 보고 자리를 정함
    selectInsertedSticker(newSticker.id);
  }

  useEffect(() => {
    if (boothyReleasePendingRef.current) {
      // 잠금 해제에서 Boothy 사진을 먼저 반영했다. 그 사진이 문서에 들어간 다음 렌더에서
      // 보류 스티커를 붙여 되돌리기를 한 단계씩 나눈다(N17).
      boothyReleasePendingRef.current = false;
      return;
    }
    if (cutoutBusyId || shouldHoldStickerInsert()) return;
    const nextHeldSticker = heldStickerRef.current[0];
    if (!nextHeldSticker) {
      lastHeldStickerIdRef.current = null;
      return;
    }

    // 앞서 꺼낸 스티커가 아직 문서에 반영되지 않았으면 기다린다. 반영 전에 다음 항목을
    // 꺼내면 두 삽입이 한 기록 단계로 묶여 되돌리기 한 번에 함께 사라진다.
    const lastHeldStickerId = lastHeldStickerIdRef.current;
    if (lastHeldStickerId && !stickers.some((sticker) => sticker.id === lastHeldStickerId)) return;

    heldStickerRef.current.shift(); // 완료 순서대로 하나씩
    lastHeldStickerIdRef.current = nextHeldSticker.sticker.id;
    flushHistory(); // 바로 앞 단계(끌기 종료·앞서 붙인 보류 스티커·Boothy 사진)를 닫아 보류 스티커를 별도 단계로 남김
    const placeHeldSticker = placeStickerRef.current; // 함께 기다린 앞 스티커까지 보고 자리를 정함
    setStickers((previous) => [...previous, placeHeldSticker(nextHeldSticker.sticker, previous, nextHeldSticker.dropCenter)]);
    selectInsertedSticker(nextHeldSticker.sticker.id);
  }, [cutoutBusyId, currentDocument, flushHistory, isPointerActive, shouldHoldStickerInsert, selectInsertedSticker, stickers]);

  const handleCutoutCancel = () => {
    cutoutRunRef.current += 1; // 진행 중인 작업의 결과를 버림
    abandonPendingSegmenters(); // 아직 준비 중인 모델 요청을 버림. 이미 준비된 모델은 그대로
    setCutoutBusyId(null);
    setCutoutError(null); // 취소 클릭이 오류 예약 뒤에 처리돼도 안내를 남기지 않음
    setCutoutPreparing(false); // 준비 중 취소: 덮개가 닫히므로 글줄도 처음으로
    trackUsage('cutout_cancel');
  };

  // 첫 고르기·다시 고르기의 못 찾음·예외는 고르기 안내 한 곳에, 나머지는 지금 경고 자리에 보입니다(Codex 필수 7).
  const showCutoutMessage = (attempt: CutoutAttempt, targetId: string, message: string) => {
    trackUsage(message === CUTOUT_COPY.loadFailed ? 'cutout_failed' : 'cutout_not_found', { attempt }); // 못 찾음과 실패 안내는 모두 여기를 지납니다
    if (attempt === "first-pick" || attempt === "replace-pick") {
      setCutoutPick((pick) => (pick ? { ...pick, message } : pick));
      return;
    }
    setCutoutError({ targetId, message });
  };

  const focusAfterCutoutPick = (sourceImageId: string | null) => {
    window.requestAnimationFrame(() => {
      const thumbnail = sourceImageId ? document.querySelector<HTMLElement>(`[data-cutout-image-id="${CSS.escape(sourceImageId)}"]`) : null;
      if (thumbnail && thumbnail.offsetParent !== null) { thumbnail.focus(); return; } // 데스크톱 만들기 패널이 열려 있을 때
      if (document.activeElement && document.activeElement !== document.body) return;
      document.querySelector<HTMLElement>('[data-focus-return="canvas"]')?.focus();
    });
  };

  // [취소]·Esc(캔버스·제어판). 첫 고르기는 썸네일, 아니면 캔버스로 돌아갑니다.
  const handleCutoutPickCancel = () => {
    const returnImageId = cutoutPick?.stickerId === null ? cutoutPick.sourceImageId : null;
    trackUsage('cutout_pick_cancel', { attempt: cutoutPick?.stickerId === null ? 'first-pick' : 'replace-pick' });
    endCutoutPickMode();
    focusAfterCutoutPick(returnImageId);
  };

  const enterCutoutFirstPick = (sourceImageId: string, subject: CutoutSubject, workingCanvas: HTMLCanvasElement) => {
    trackUsage('cutout_not_found', { attempt: 'create', subject_kind: subject }); // 만들기에서 사람을 못 찾아 직접 고르기로 넘어감
    handleSelect(null);
    handlePhotoToolModeChange("pick-point");
    setCutoutPick({ sourceImageId, stickerId: null, layoutId: selectedLayout?.id ?? null, subject, workingCanvas, message: CUTOUT_COPY.notFound });
    setMobilePanel(null); // 휴대폰: 시트를 닫고 칸 사진을 누르게 함
    void preloadPointSegmentation().catch(() => undefined);
  };

  const enterCutoutReplacePick = (stickerId: string) => {
    const sticker = stickers.find((item) => item.id === stickerId);
    if (!sticker?.cutout) return;
    handlePhotoToolModeChange("pick-point");
    setCutoutPick({ sourceImageId: sticker.cutout.sourceImageId, stickerId, layoutId: selectedLayout?.id ?? null, subject: getCutoutSubject(sticker.cutout), workingCanvas: null, message: CUTOUT_COPY.pickGuide });
    setCutoutError(null);
    void preloadPointSegmentation().catch(() => undefined);
  };

  const handleCutoutPickPoint = (point: { x: number; y: number }) => {
    if (!cutoutPick) return;
    if (cutoutPick.stickerId === null) { void handleCutoutFirstPick(point); return; }
    void handleCutoutRegenerate(cutoutPick.stickerId, getPickChanges(point), "replace-pick");
  };

  const handleCutoutFirstPick = async (point: { x: number; y: number }) => {
    if (cutoutBusyId || !cutoutPick || cutoutPick.stickerId !== null || !cutoutPick.workingCanvas) return;
    const { sourceImageId, subject, workingCanvas } = cutoutPick;
    const target = getPickChanges(point).target;
    const cutoutStartedAt = performance.now();
    cutoutRunRef.current += 1;
    const runId = cutoutRunRef.current;
    const isCancelled = () => cutoutRunRef.current !== runId;
    let pendingUrl: string | null = null; // 붙이기 전까지 이 함수가 가진 PNG URL
    setCutoutBusyId(sourceImageId);
    setCutoutError(null);
    try {
      if (!(await waitForSegmenter("point", setCutoutPreparing, isCancelled))) return;
      await waitForPaint();
      if (isCancelled()) return;
      const confidence = await segmentAtPoint(workingCanvas, point, isCancelled); // 모델을 기다린 뒤 segment() 바로 앞에서도 확인
      if (!confidence || isCancelled()) return; // 취소됐으면 렌더를 시작하지 않음
      const result = await renderCutoutSticker(workingCanvas, confidence, { outline: true, eraseStrokes: [] });
      if (result.kind === "ok") pendingUrl = result.url; // 만들자마자 소유권을 잡음
      // 동기 계산 직후의 취소 입력을 처리한 뒤 결과를 반영한다.
      if (await isCancelledAfterPendingInput(isCancelled)) return;
      if (result.kind === "not-found") {
        showCutoutMessage("first-pick", sourceImageId, getCutoutNotFoundMessage("first-pick")); // 모드를 남겨 다시 누르게 함
        return;
      }
      await loadImageElement(result.url); // 붙이기 전에 PNG를 디코드
      if (await isCancelledAfterPendingInput(isCancelled)) return;
      // 여기부터 finally까지 await가 없습니다. 기록 경계·붙이기·캐시 등록·잠금 해제·모드 끄기가 한 배치입니다.
      const newSticker = placeSticker({
        ...createSticker(result.url, { width: result.width, height: result.height }),
        cutout: { sourceImageId, subject, target, outline: true, eraseStrokes: [], crop: result.crop, workingSize: result.workingSize },
      }, currentDocumentRef.current.stickers);
      flushHistory(); // 붙이기 직전에 기록 경계를 닫음
      setStickers((previous) => [...previous, newSticker]);
      trackUsage('cutout_done', { attempt: 'first-pick', subject_kind: subject, duration_ms: performance.now() - cutoutStartedAt });
      pendingUrl = null; // 문서로 넘김. 이제 'URL 해제' effect가 맡음
      selectInsertedSticker(newSticker.id);
      setCutoutWorkingCanvas(newSticker.id, workingCanvas);
      rememberCutoutConfidence(newSticker.id, target, confidence);
      setCutoutImagesState({ kind: "loading" }); // 캔버스가 새 PNG를 올릴 때까지 저장을 막음
      setCutoutPick(null);
      setPhotoToolMode("none");
      setDesktopPanel(null);
    } catch {
      if (await isCancelledAfterPendingInput(isCancelled)) return;
      showCutoutMessage("first-pick", sourceImageId, CUTOUT_COPY.loadFailed); // 모드를 남김
    } finally {
      if (pendingUrl) URL.revokeObjectURL(pendingUrl); // 붙이지 못한 URL
      if (!isCancelled()) setCutoutBusyId(null);
    }
  };

  const handleCutoutCreate = async (imageId: string, subject: CutoutSubject) => {
    if (cutoutBusyId) return;
    const image = editorState.userImages.find((userImage) => userImage.id === imageId);
    if (!image) return;
    endCutoutPickMode(); // 새 만들기는 열린 고르기를 끝냄
    setCanvasMode('editor'); // 프레임 고르기 화면에서 오려도 붙는 것과 직접 고르기가 보이게 돌아감
    trackUsage('cutout_start', { subject_kind: subject });
    const cutoutStartedAt = performance.now();
    const createAttempts = getCreateAttempts(subject); // 사람을 못 찾으면 사진 가운데 것까지 차례로 해 봄
    cutoutRunRef.current += 1;
    const runId = cutoutRunRef.current;
    const isCancelled = () => cutoutRunRef.current !== runId;
    let pendingUrl: string | null = null; // 붙이기 전까지 이 함수가 가진 PNG URL
    cancelPendingStickerReplace();
    setCutoutBusyId(imageId);
    setCutoutError(null);
    try {
      let workingCanvas: HTMLCanvasElement | null = null;
      for (const [attemptIndex, { subject: stickerSubject, target }] of createAttempts.entries()) {
        if (!(await waitForSegmenter(target.kind, setCutoutPreparing, isCancelled))) return;
        await waitForPaint();
        if (isCancelled()) return;
        if (!workingCanvas) {
          const source = await loadImageElement(image.url);
          if (isCancelled()) return; // 원본 디코드를 기다리는 동안 취소
          workingCanvas = createCutoutWorkingCanvas(source, image.edits);
        }
        const confidence = target.kind === "point"
          ? await segmentAtPoint(workingCanvas, { x: target.x, y: target.y }, isCancelled)
          : await segmentEveryone(workingCanvas, isCancelled); // 모델을 기다린 뒤 segment() 바로 앞에서도 확인
        if (!confidence || isCancelled()) return; // 취소됐으면 렌더를 시작하지 않음
        const result = await renderCutoutSticker(workingCanvas, confidence, { outline: true, eraseStrokes: [] });
        if (result.kind === "ok") pendingUrl = result.url; // 만들자마자 소유권을 잡음
        // 동기 계산 직후에는 계산 중에 누른 취소 입력이 아직 처리되지 않았을 수 있다.
        // 프레임 경계를 지나 대기 입력을 처리한 뒤 작업 번호를 다시 본다.
        if (await isCancelledAfterPendingInput(isCancelled)) return;
        if (result.kind === "not-found") {
          if (attemptIndex < createAttempts.length - 1) continue; // 손님에게 묻기 전에 다음 방법을 해 봄
          enterCutoutFirstPick(imageId, subject, workingCanvas); // 칸 사진을 눌러 고르게 함
          return;
        }
        await loadImageElement(result.url); // 붙이기 전에 PNG를 디코드
        if (await isCancelledAfterPendingInput(isCancelled)) return;
        // 여기부터 finally까지 await가 없습니다. 기록 경계·붙이기·캐시 등록·잠금 해제가 한 배치입니다.
        const newSticker = placeSticker({
          ...createSticker(result.url, { width: result.width, height: result.height }),
          cutout: { sourceImageId: imageId, subject: stickerSubject, target, outline: true, eraseStrokes: [], crop: result.crop, workingSize: result.workingSize },
        }, currentDocumentRef.current.stickers);
        // 붙이기 직전에 기록 경계를 닫음. 앞의 변경과 묶이지 않고 누끼만 한 단계가 됨
        flushHistory();
        setStickers((previous) => [...previous, newSticker]);
        trackUsage('cutout_done', { attempt: 'create', subject_kind: subject, found_by: attemptIndex > 0 ? 'center' : 'start', duration_ms: performance.now() - cutoutStartedAt });
        pendingUrl = null; // 문서로 넘김. 이제 'URL 해제' effect가 맡음
        selectInsertedSticker(newSticker.id);
        setCutoutWorkingCanvas(newSticker.id, workingCanvas);
        rememberCutoutConfidence(newSticker.id, target, confidence);
        setCutoutImagesState({ kind: "loading" }); // 캔버스가 새 PNG를 올릴 때까지 저장을 막음
        setCenterCutoutId(attemptIndex > 0 ? newSticker.id : null); // 자동으로 가운데 것을 오렸으면 카드에 알림
        setMobilePanel(null); // 모바일 시트를 닫아 붙은 결과를 바로 보여 줌
        setDesktopPanel(null); // 데스크톱에서도 우측 스티커 편집 인스펙터를 바로 열어 다듬기를 이어 갑니다
        return;
      }
    } catch {
      // 동기 추론 실패로 곧바로 catch에 들어온 경우에도 같은 경계를 둔다.
      if (await isCancelledAfterPendingInput(isCancelled)) return;
      showCutoutMessage("create", imageId, CUTOUT_COPY.loadFailed);
    } finally {
      if (pendingUrl) URL.revokeObjectURL(pendingUrl); // 붙이지 못한 URL
      if (!isCancelled()) setCutoutBusyId(null); // 취소했으면 이미 풀렸고, 그 뒤 시작한 새 작업의 잠금은 건드리지 않음
    }
  };

  const handleCutoutRegenerate = async (stickerId: string, changes: CutoutChanges, attempt: CutoutAttempt = "edit") => {
    if (cutoutBusyId) return;
    const sticker = stickers.find((item) => item.id === stickerId);
    if (!sticker?.cutout) return;
    if (attempt === "edit") endCutoutPickMode(); // 다시 고르기 중 다듬기 버튼: 세션을 끝내 안내가 한 곳에만 남게 함
    const workingCanvas = getCutoutWorkingCanvas(stickerId);
    if (!workingCanvas) {
      setCutoutError({ targetId: stickerId, message: CUTOUT_COPY.cacheMissing });
      return;
    }
    const nextSource = { ...sticker.cutout, ...changes };
    trackUsage('cutout_regenerate', { attempt });
    cutoutRunRef.current += 1;
    const runId = cutoutRunRef.current;
    const isCancelled = () => cutoutRunRef.current !== runId;
    let pendingUrl: string | null = null; // 바꾸기 전까지 이 함수가 가진 PNG URL
    setCutoutBusyId(stickerId);
    setCutoutError(null);
    try {
      const cachedConfidence = peekCutoutConfidence(stickerId, nextSource.target); // 캐시가 있으면 모델을 기다리지 않음(Codex 필수 4)
      if (!cachedConfidence && !(await waitForSegmenter(nextSource.target.kind, setCutoutPreparing, isCancelled))) return;
      await waitForPaint();
      if (isCancelled()) return;
      const confidence = await getCutoutConfidence(stickerId, nextSource.target, isCancelled); // 모델을 기다린 뒤 segment() 바로 앞에서도 확인
      if (isCancelled()) return; // 취소됐으면 렌더를 시작하지 않음
      if (!confidence) throw new Error("cutout cache missing");
      const result = await renderCutoutSticker(workingCanvas, confidence, { outline: nextSource.outline, eraseStrokes: nextSource.eraseStrokes });
      if (result.kind === "ok") pendingUrl = result.url; // 만들자마자 소유권을 잡음
      // 동기 계산 직후의 취소 입력을 처리한 뒤 결과를 반영한다.
      if (await isCancelledAfterPendingInput(isCancelled)) return;
      if (result.kind === "not-found") {
        showCutoutMessage(attempt, stickerId, getCutoutNotFoundMessage(attempt)); // 스티커·기록·캐시는 그대로
        return;
      }
      await loadImageElement(result.url); // 바꾸기 전에 PNG를 디코드
      if (await isCancelledAfterPendingInput(isCancelled)) return;
      // 여기부터 finally까지 await가 없습니다. 기록 경계·바꾸기·캐시 등록·잠금 해제가 한 배치입니다.
      flushHistory(); // 바꾸기 직전에 기록 경계를 닫음
      setStickers((previous) => previous.map((item) => (item.id === stickerId
        ? {
          ...item,
          ...keepStickerCenter(item, result.width, result.height),
          src: result.url,
          width: result.width,
          height: result.height,
          cutout: { ...nextSource, crop: result.crop, workingSize: result.workingSize },
        }
        : item)));
      pendingUrl = null; // 문서로 넘김. 이제 Phase 1의 'URL 해제' effect가 맡음
      rememberCutoutConfidence(stickerId, nextSource.target, confidence); // 성공한 작업의 마스크만 캐시에 넣음
      trackUsage('cutout_regenerate_done', { attempt });
      setCutoutImagesState({ kind: "loading" }); // 새 PNG를 캔버스가 올릴 때까지 저장을 막음
      if (attempt === "replace-pick") { setCutoutPick(null); setPhotoToolMode("none"); }
    } catch {
      if (await isCancelledAfterPendingInput(isCancelled)) return;
      showCutoutMessage(attempt, stickerId, CUTOUT_COPY.loadFailed);
    } finally {
      if (pendingUrl) URL.revokeObjectURL(pendingUrl); // 바꾸지 못한 URL
      if (!isCancelled()) setCutoutBusyId(null);
    }
  };

  const failedStickerIdsRef = useRef<ReadonlySet<string>>(new Set());
  const stickerReloadNonceRef = useRef(0);
  const [stickerReloadRequest, setStickerReloadRequest] = useState<{ stickerId: string; nonce: number } | null>(null);
  const handleFailedStickerIdsChange = useCallback((ids: ReadonlySet<string>) => {
    failedStickerIdsRef.current = ids;
  }, []);

  // 고른 일반 스티커를 삭제 없이 다른 스티커로 바로 바꿉니다(중심·긴 변 크기·회전·뒤집기·틴트 유지, 되돌리기 한 단계).
  // 같은 스티커라도 불러오기에 실패한 상태라면 다시 불러오기를 허용하고, 새 스티커가 불러오기에 실패하면 기존 스티커를 유지합니다.
  const handleStickerReplace = async (stickerId: string, nextSrc: string) => {
    if (
      isCutoutLocked()
      || exportInFlightRef.current
      || isNoticeOpenRef.current
      || isTutorialOpenRef.current
      || exportOverlayOpenRef.current
    ) {
      return;
    }
    if (selectedStickerIdRef.current !== stickerId) return;
    const initialTarget = currentDocumentRef.current.stickers.find((sticker) => sticker.id === stickerId && !sticker.cutout);
    const isFailedTarget = failedStickerIdsRef.current.has(stickerId);
    if (!initialTarget || (initialTarget.src === nextSrc && !isFailedTarget)) return;
    const startedStickerSheetSession = stickerSheetSessionRef.current;
    const wasStickerSheetOpen = isMobileEditor && mobilePanel === 'sticker';
    const requestId = ++stickerReplaceRequestRef.current;
    const dimensions = await tryLoadStickerDimensions(nextSrc);
    if (
      requestId !== stickerReplaceRequestRef.current
      || isCutoutLocked()
      || exportInFlightRef.current
      || isNoticeOpenRef.current
      || isTutorialOpenRef.current
      || exportOverlayOpenRef.current
      || !dimensions
      || selectedStickerIdRef.current !== stickerId
    ) {
      return;
    }
    const latestTarget = currentDocumentRef.current.stickers.find((sticker) => sticker.id === stickerId && !sticker.cutout);
    if (!latestTarget) return;
    const isLatestFailed = failedStickerIdsRef.current.has(stickerId);
    const shouldCloseSameStickerSheet = wasStickerSheetOpen && stickerSheetSessionRef.current === startedStickerSheetSession;
    if (latestTarget.src === nextSrc) {
      if (!isLatestFailed) return;
      setCanvasMode('editor');
      if (shouldCloseSameStickerSheet) {
        setMobilePanel((previous) => (previous === 'sticker' ? null : previous));
      }
      if (latestTarget.width !== dimensions.width || latestTarget.height !== dimensions.height) {
        setStickers((previous) => previous.map((sticker) => (
          sticker.id === stickerId && !sticker.cutout
            ? { ...sticker, ...getReplacedStickerPlacement(sticker, dimensions) }
            : sticker
        )));
      }
      setStickerReloadRequest({ stickerId, nonce: ++stickerReloadNonceRef.current });
      return;
    }
    setCanvasMode('editor');
    if (shouldCloseSameStickerSheet) {
      setMobilePanel((previous) => (previous === 'sticker' ? null : previous));
    }
    trackUsage('sticker_replace', getStickerAnalyticsId(nextSrc));
    flushHistory();
    setStickers((previous) => previous.map((sticker) => {
      if (sticker.id !== stickerId || sticker.cutout || sticker.src === nextSrc) return sticker;
      return {
        ...sticker,
        src: nextSrc,
        ...getReplacedStickerPlacement(sticker, dimensions),
      };
    }));
  };

  const handleStickerUpdate = (stickerId: string, updates: Partial<CanvasSticker>) => {
    const fields = Object.keys(updates).sort().join(',');
    trackUsageThrottled('sticker_edit', { fields, is_cutout: Boolean(stickers.find((sticker) => sticker.id === stickerId)?.cutout) }, fields);
    setStickers(prev =>
      prev.map(sticker => {
        if (sticker.id === stickerId) {
          return { ...sticker, ...updates };
        }
        return sticker;
      })
    );
  }

  const handleStickerDelete = (stickerId: string) => {
    cancelPendingStickerReplace();
    trackUsage('sticker_delete', { is_cutout: Boolean(stickers.find((sticker) => sticker.id === stickerId)?.cutout) });
    setStickers(prev => prev.filter(sticker => sticker.id !== stickerId));

    if (selectedStickerId === stickerId) {
      selectedStickerIdRef.current = null;
      setSelectedStickerId(null);
      setEditorState(prev => ({ ...prev, selection: null }));
    }
  }

  // 두 칸의 사진을 맞바꾸거나 빈 칸으로 옮깁니다. 사진 색·얼룩 지우기와 사진 id는 그대로라 그 사진으로 만든 스티커도 이어집니다.
  const handlePhotoSwap = (changes: PhotoSlotChange[]) => {
    trackUsage('photo_swap', { is_empty_target: changes.length === 1 });
    const [movedPhoto] = changes;
    setEditorState((previous) => ({
      ...previous,
      userImages: previous.userImages.map((image) => ({ ...image, ...changes.find((change) => change.id === image.id) })),
      selection: movedPhoto.id,
      selectedSlot: movedPhoto.slotId,
    }));
  };

  const handleImageDelete = (imageId: string) => {
    trackUsage('photo_delete');
    flushHistory();
    setPhotoDeleteRecord({
      base: pushHistory(history, currentDocument, isSameEditorDocument).present,
      deleted: { ...currentDocument, userImages: currentDocument.userImages.filter((img) => img.id !== imageId) },
    });
    setEditorState(prev => {
      // 삭제할 이미지 찾기
      const imageToDelete = prev.userImages.find(img => img.id === imageId);

      // userImages 배열에서 해당 이미지 제거
      const filteredImages = prev.userImages.filter(img => img.id !== imageId);

      return {
        ...prev,
        userImages: filteredImages,
        // 선택 상태 초기화 (선택된 이미지가 삭제된 경우)
        selection: prev.selection === imageId ? null : prev.selection,
        selectedSlot: prev.selectedSlot === imageToDelete?.slotId ? null : prev.selectedSlot,
      };
    });
  }

  const canShareExportFile = useCallback((file: File) => {
    const nav = navigator as Navigator & {
      canShare?: (data: { files: File[] }) => boolean;
    };

    if (typeof navigator === 'undefined') return false;
    if (typeof nav.canShare !== 'function') return false;

    try {
      return nav.canShare({ files: [file] });
    } catch {
      return false;
    }
  }, []);

  const getCurrentUserAgent = useCallback(() => (
    typeof navigator === 'undefined' ? '' : navigator.userAgent
  ), []);

  const exportBlobFromStage = useCallback(async ({
    layout,
    stage,
  }: {
    layout: EditorLayout;
    stage: Konva.Stage;
  }) => {
    const mobileExportLimits = isResponsiveMobile
      ? getMobileExportLimits({ userAgent: getCurrentUserAgent() })
      : null;

    return exportStageToBlob({
      layout,
      stage,
      getDisplayTransform: () => stageDisplayRef.current,
      initialMaxWidthPx: mobileExportLimits?.initialMaxWidthPx,
      fallbackMaxWidthPx: mobileExportLimits?.fallbackMaxWidthPx ?? 3072,
    });
  }, [getCurrentUserAgent, isResponsiveMobile]);

  const isStandaloneDisplayMode = useCallback(() => {
    if (typeof window === 'undefined') {
      return false;
    }

    const nav = navigator as Navigator & { standalone?: boolean };
    const isStandaloneMedia = typeof window.matchMedia === 'function'
      ? window.matchMedia('(display-mode: standalone)').matches
      : false;

    return isStandaloneMedia || nav.standalone === true;
  }, []);

  const saveToBoothySession = useCallback(async ({
    blob,
    layout,
  }: {
    blob: Blob;
    layout: EditorLayout;
  }) => {
    const saveUrl = boothyLaunchContext?.completion?.saveUrl?.trim() ?? '';
    const sessionId = boothyLaunchContext?.sessionId?.trim() ?? '';
    const launchId = boothyLaunchContext?.launchId?.trim() ?? '';

    if (!saveUrl || !sessionId || !launchId) {
      return false;
    }

    const sourceAssetIds = buildSourceAssetIds({
      launchContext: boothyLaunchContext,
      sessionId,
      userImages: editorState.userImages,
    });

    if (sourceAssetIds.length === 0) {
      throw new Error('세션 저장에 필요한 사진 정보가 없습니다.');
    }

    const renderedImageDataUrl = await blobToDataUrl(blob);
    const payload: BoothySaveRequestPayload = {
      completionStatus: 'saved',
      composition: {
        frameId: layout.id,
        slotAssignments: buildSlotAssignments(layout, editorState.userImages),
      },
      idempotencyKey: JSON.stringify({
        frameId: layout.id,
        launchId,
        sourceAssetIds,
        slotAssignments: buildSlotAssignments(layout, editorState.userImages),
      }),
      launchId,
      occurredAt: new Date().toISOString(),
      renderedImage: {
        kind: 'data-url',
        mimeType: 'image/png',
        value: renderedImageDataUrl,
        widthPx: layout.canvasWidth,
        heightPx: layout.canvasHeight,
      },
      sessionId,
      sourceAssetIds,
    };

    const savedViaHostMessage = await trySaveToBoothyHost(payload);

    if (savedViaHostMessage) {
      return true;
    }

    const localSaveUrl = getLocalSaveUrl(saveUrl);
    if (!localSaveUrl) {
      throw new Error('세션 저장 주소가 허용된 범위가 아닙니다.');
    }

    const response = await fetch(localSaveUrl, {
      method: 'POST',
      redirect: 'error', // 저장 서버가 다른 주소로 넘기면 완성 사진이 따라 나가므로 실패로 봅니다
      headers: {
        'content-type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const details = await response.text().catch(() => '');
      throw new Error(details || `세션 저장 요청 실패 (${response.status})`);
    }

    return true;
  }, [boothyLaunchContext, editorState.userImages]);

  // 저장: 저장 위치 창을 먼저 열고(설계 5.1 A), UI 오버레이를 뺀 고해상도 PNG를 만듭니다.
  const handleExport = async () => {
    if (isCutoutLocked()) return;
    const layout = selectedLayout;
    if (!layout) {
      return;
    }

    // 저장을 기다리지 않는다. 클릭 시점의 문서와 캔버스가 알린 사진 목록이 다르면 아직 최신 상태가 아니다.
    const photoImagesState = photoImagesStateRef.current;
    if (photoImagesSourceRef.current !== editorState.userImages) {
      setInlineStatus({ kind: 'save-blocked', message: PHOTO_LOADING_SAVE_MESSAGE });
      return;
    }
    const photoSaveBlockMessage = getPhotoSaveBlockMessage(photoImagesState);
    if (photoSaveBlockMessage) {
      setInlineStatus({ kind: 'save-blocked', message: photoSaveBlockMessage });
      return;
    }

    if (cutoutImagesState.kind === "loading") {
      setInlineStatus({ kind: 'save-blocked', message: CUTOUT_COPY.exportBlocked });
      return;
    }
    if (!stageRef.current) {
      console.error('저장할 캔버스를 찾지 못했어요');
      // 남은 재시도 정보가 있으면 그 핸들을 그대로 알립니다(결정 F).
      setNotice({ kind: 'save-failed', hasPickedFile: Boolean(retrySaveRef.current?.fileHandle), isWaitingForPhotos: false });
      return;
    }
    const textFontFamilies = texts.map((text) => text.fontFamily); // 누른 순간의 글씨에 쓰인 글꼴. 렌더 전에 받습니다
    let isFontLoadFailed = false;
    let missingStickerCount = 0; // 화면에도 그려지지 않는 스티커(누끼·일반) 수. 렌더할 캔버스의 보고로 prepareCanvas에서 셉니다. 저장을 막지 않음
    let renderedBlob: Blob | null = null;

    const isMobileLayoutAtSave = isResponsiveMobile; // 누른 순간의 배치. 저장이 끝날 때까지 이 배치를 지킵니다(UX4-1)

    // 사진 준비 확인을 통과한 저장만 Stage를 사용한다. Stage를 만지기 전에 동기 ref로
    // 중복 진입을 막아, 두 번째 저장이 첫 저장의 임시 크기·배율을 복원값으로 기억하지 않게 한다.
    if (exportInFlightRef.current) return;
    exportInFlightRef.current = true;

    try {
      cancelPendingStickerReplace();
      const saveStartedAt = performance.now();
      setIsExportInFlight(true);
      setLockedMobileLayout(isMobileLayoutAtSave); // 위치 창을 열기 전에 고정합니다. 풀기는 아래 finally 한 곳입니다
      setInlineStatus(null);
      const route = getSaveRoute({
        expectsBoothySessionSave,
        isMobileLayout: isMobileLayoutAtSave,
        hasFilePicker: typeof window.showSaveFilePicker === 'function',
      });
      trackUsage('save_start', { save_route: retrySaveRef.current?.route ?? route }); // 다시 저장은 앞선 경로를 이어 씁니다(runSaveFlow와 같음)
      // 여기부터 pickFile까지 await가 없어야 클릭의 사용자 활성화 안에서 창이 열립니다.
      // retrySaveRef는 렌더를 거친 저장이 끝날 때까지 비우지 않습니다(결정 F). 그 안의 경로·이름·핸들이 지금 route와 이름보다 앞섭니다.
      const result = await runSaveFlow(
        { route, filename: makeSaveFilename(new Date(), calendarFileNamePart), retry: retrySaveRef.current },
        {
          ...makeFileSaveDeps(),
          // 확인은 기다린 뒤 읽은 캔버스 하나에만 합니다(UX3-1). 렌더도 그 캔버스로 합니다.
          prepareCanvas: async () => {
            // 글꼴을 다 받기 전에 저장해도 고른 글꼴이 들어가도록 먼저 받습니다. 못 받거나 상한을 넘기면 대체 글꼴로 저장하지 않습니다.
            const failedFontFamilies = await loadTextFontsForSave(textFontFamilies);
            if (failedFontFamilies.length > 0) {
              isFontLoadFailed = true;
              throw new Error(`글씨체를 받지 못했어요: ${failedFontFamilies.join(', ')}`);
            }
            setCompareHeld(false);
            endPhotoEraseMode();
            setExportMode(true);
            await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
            const stage = stageRef.current; // 기다린 뒤 한 번만 읽습니다. 이 캔버스를 확인하고 이 캔버스로 렌더합니다
            const preparation = readCanvasPreparation(stage);
            if (preparation.kind === 'ready') {
              renderedWorkRef.current = { document: currentDocumentRef.current, layoutId: layout.id };
              closeHistoryStep(); // 지금 문서가 저장할 그림입니다. 저장 뒤의 조작이 저장한 상태에 합쳐지지 않게 기록을 닫습니다
              // 준비 확인이 본 보고가 이 캔버스의 보고이므로, 누락 안내의 장수도 그 보고에서 셉니다(UX4-2). 누끼와 일반 스티커 실패를 합칩니다(UX5-4).
              missingStickerCount = countMissingStickers({
                cutoutImagesState: cutoutImagesStateRef.current,
                decorImagesState: decorImagesStateRef.current,
              });
            }
            return preparation;
          },
          render: (stage) => exportBlobFromStage({ layout, stage }).then((blob) => {
            renderedBlob = blob;
            return blob;
          }),
          saveToBoothy: (blob) => saveToBoothySession({ blob, layout }),
          openShareSheet: (blob, name) => showExportOverlay(blob, name, {
            overlayMissingStickerCount: missingStickerCount,
            isSticker: false,
            overlayReturn: { origin: 'save', opener: null }, // 지금 닫힘 효과와 같음: 시트 → 지금 배치의 저장 버튼 → 캔버스
          }),
        },
      );

      if (result.kind === 'photos-not-ready') {
        // 렌더·쓰기 전에 멈췄습니다. 고른 경로·이름·핸들을 남기고 기존 사진 기다림 안내로 [다시 저장하기]를 보입니다(결정 F).
        retrySaveRef.current = result.retry;
        setNotice({ kind: 'save-failed', hasPickedFile: result.retry.fileHandle !== null, isWaitingForPhotos: true });
        return;
      }
      if (result.kind === 'photos-failed') {
        // 기다려도 풀리지 않는 사진 실패입니다. 고른 경로·이름·핸들은 남기고 저장 전에 막을 때와 같은 사진 실패 안내를 보입니다.
        trackUsage('save_failed', { fail_reason: 'photos' });
        retrySaveRef.current = result.retry;
        setNotice(null);
        setInlineStatus({ kind: 'save-blocked', message: PHOTO_FAILED_SAVE_MESSAGE });
        return;
      }
      if (result.kind === 'failed' && isFontLoadFailed) {
        // 렌더·쓰기 전에 멈췄습니다. 고른 경로·이름·핸들은 남겨 다시 저장할 때 씁니다.
        console.warn('글씨체 받기 실패', result.error);
        trackUsage('save_failed', { fail_reason: 'font' });
        retrySaveRef.current = result.retry;
        setNotice(null);
        setInlineStatus({ kind: 'save-blocked', message: FONT_LOAD_FAILED_MESSAGE });
        return;
      }
      if (result.kind === 'failed') {
        console.error('사진 저장 실패', result.error);
        trackUsage('save_failed', { fail_reason: 'error' });
        retrySaveRef.current = result.retry;
        setNotice({ kind: 'save-failed', hasPickedFile: result.retry.fileHandle !== null, isWaitingForPhotos: false });
        return;
      }
      retrySaveRef.current = null; // 렌더를 거친 저장이 끝났습니다(성공, 다운로드, 공유 화면). 취소는 retry가 null일 때만 생깁니다
      if (result.kind === 'cancelled') {
        trackUsage('save_cancelled');
        setNotice(null);
        setInlineStatus({ kind: 'save-cancelled' });
        return;
      }
      if (result.kind === 'share-sheet') {
        setNotice(null);
        return;
      }
      trackSaveDone({ save_location: result.location, duration_ms: performance.now() - saveStartedAt, missing_sticker_count: missingStickerCount });
      setSavedPreviewBlob(renderedBlob);
      setNotice({ kind: 'save-done', location: result.location, missingStickerCount, isStoreSaveMissed, canStartNewWork: true });
    } catch (error) {
      console.error('사진 저장 실패', error);
      trackUsage('save_failed', { fail_reason: 'exception' });
      // 예상 밖 오류에도 남은 핸들은 지우지 않습니다. 다시 저장하기가 같은 파일에 씁니다.
      setNotice({ kind: 'save-failed', hasPickedFile: Boolean(retrySaveRef.current?.fileHandle), isWaitingForPhotos: false });
    } finally {
      exportInFlightRef.current = false;
      setExportMode(false);
      setIsExportInFlight(false);
      setLockedMobileLayout(null); // 완료·취소·실패·대기·예외 어느 끝에서든 풉니다. 풀리면 지금 화면 폭의 배치로 돌아갑니다
    }
  }

  // 모바일: '사진에 저장' 버튼 핸들러 (사용자 제스처 컨텍스트 내)
  const openExportPreview = (previewUrl: string) => {
    const previewWindow = window.open(previewUrl, '_blank', 'noopener,noreferrer');
    if (previewWindow) {
      return true;
    }

    const anchor = document.createElement('a');
    anchor.href = previewUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    return true;
  };

  // 메인 저장과 '이 스티커만 저장'이 함께 쓰는 파일 저장 의존성(설계 7.2). 저장 창은 클릭 직후 첫 await입니다.
  const makeFileSaveDeps = (): FileSaveDeps<FileSystemFileHandle> => ({
    pickFile: (suggestedName) => window.showSaveFilePicker!({
      suggestedName,
      excludeAcceptAllOption: true,
      startIn: 'desktop',
      types: [{ description: 'PNG 이미지', accept: { 'image/png': ['.png'] } }],
    }),
    showProgress: () => setNotice({ kind: 'save-progress' }),
    openWritable: (fileHandle) => fileHandle.createWritable(),
    download: (blob, name) => {
      const downloadUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 2000);
    },
    warn: (message, error) => console.warn(message, error),
  });

  const hasSaveLongPressRef = useRef(false);
  const saveLongPressTimerRef = useRef<number | null>(null);
  const saveLongPressTouchStartRef = useRef<{ x: number; y: number; startedAt: number } | null>(null);
  const clearSaveLongPressTimer = useCallback(() => {
    if (saveLongPressTimerRef.current !== null) {
      window.clearTimeout(saveLongPressTimerRef.current);
      saveLongPressTimerRef.current = null;
    }
    saveLongPressTouchStartRef.current = null;
  }, []);
  const recordSaveLongPress = useCallback((triggerType: 'contextmenu' | 'timer' | 'touchcancel') => {
    clearSaveLongPressTimer();
    if (isStickerExportPreview || hasSaveLongPressRef.current) return;
    hasSaveLongPressRef.current = true;
    trackUsage('save_long_press', {
      trigger_type: triggerType,
      layout_kind: analyticsDocumentRef.current.layout_kind,
      layout_id: analyticsDocumentRef.current.layout_id,
      browser_family: getMobileBrowserFamily(getCurrentUserAgent()),
    });
  }, [clearSaveLongPressTimer, isStickerExportPreview]);
  useEffect(() => clearSaveLongPressTimer, [clearSaveLongPressTimer]);

  // 휴대폰 저장 덮개를 엽니다. 메인 저장과 스티커 저장이 함께 씁니다(설계 7.4, 계획 4.1 #15).
  // 덮개를 닫으면 돌아갈 곳은 부르는 쪽이 넘깁니다(Codex 필수 7, Codex 2차 필수 6).
  const showExportOverlay = (
    blob: Blob,
    name: string,
    { overlayMissingStickerCount, isSticker, overlayReturn }: {
      overlayMissingStickerCount: number;
      isSticker: boolean;
      overlayReturn: { origin: FocusReturnOrigin; opener: HTMLElement | null };
    },
  ) => {
    clearSaveLongPressTimer();
    hasSaveLongPressRef.current = false;
    exportOverlayReturnRef.current = overlayReturn;
    setIsStickerExportPreview(isSticker);
    const url = URL.createObjectURL(blob);
    setExportBlob(blob);
    setExportObjectUrl(url);
    setExportFilename(name);
    const isManualSaveHintImmediate = shouldShowManualSaveHintImmediately({
      userAgent: getCurrentUserAgent(),
      isStandalone: isStandaloneDisplayMode(),
    });
    setExportManualSaveRequired(isManualSaveHintImmediate);
    setHasExportDownloadStarted(false);
    // 길게 눌러 직접 저장하는 화면은 저장했는지 알 수 없어, 저장할 사진까지 보였는지를 따로 남깁니다.
    if (!isSticker) {
      hasSavePreviewRef.current = true;
      trackUsage('save_preview');
    }
    setExportMissingStickerCount(overlayMissingStickerCount);
    exportOverlayOpenRef.current = true;
    cancelPendingStickerReplace();
    setExportOverlayOpen(true);
  };

  const handleMobileSaveToPhotos = async () => {
    if (!exportBlob) return;
    const saveEnvironment = { userAgent: getCurrentUserAgent(), isStandalone: isStandaloneDisplayMode() };

    try {
      const file = new File([exportBlob], exportFilename || makeSaveFilename(new Date(), calendarFileNamePart), { type: 'image/png' });
      const nav = navigator as unknown as { canShare?: (data: { files: File[] }) => boolean; share?: (data: { files: File[]; title: string }) => Promise<void> };
      if (!shouldDownloadBeforeShare(saveEnvironment) && canShareExportFile(file) && 'share' in navigator) {
        await nav.share?.({ files: [file], title: '우리 사진' });
        if (!isStickerExportPreview) trackSaveDone({ save_location: 'share' }); // 스티커만 저장은 세지 않습니다
        // 공유 완료 후 오버레이 닫기
        handleCloseExportOverlay();
        return;
      }
    } catch (error) {
      if (isShareAbortError(error)) {
        if (!isStickerExportPreview) trackUsage('save_cancelled', { save_location: 'share' });
        return;
      }

      console.warn('Web Share API 실패 또는 미지원');
    }

    if (getMobileSaveFallback(saveEnvironment) === 'manual-preview') {
      setExportManualSaveRequired(true);
      return;
    }

    // 폴백 1: 다운로드 시도
    try {
      const url = exportObjectUrl || URL.createObjectURL(exportBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = exportFilename || makeSaveFilename(new Date(), calendarFileNamePart);
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setHasExportDownloadStarted(true);
      if (!isStickerExportPreview) trackSaveDone({ save_location: 'download' });
      return;
    } catch {
      console.warn('모바일 다운로드 폴백 실패');
    }

    // 폴백 2: 같은 탭에서 이미지 열기 → 사용자 공유/저장 유도
    try {
      const url = exportObjectUrl || (exportBlob ? URL.createObjectURL(exportBlob) : undefined);
      if (url) {
        openExportPreview(url);
        return;
      }
    } catch {
      console.warn('이미지 열기 폴백 실패');
    }
  };

  const handleCloseExportOverlay = () => {
    clearSaveLongPressTimer();
    hasSaveLongPressRef.current = false;
    exportOverlayOpenRef.current = false;
    setExportOverlayOpen(false);
    if (exportObjectUrl) {
      try {
        URL.revokeObjectURL(exportObjectUrl);
      } catch {
        // 무시
      }
    }
    setExportBlob(null);
    setExportObjectUrl(null);
    setExportFilename("");
    setExportManualSaveRequired(false);
    setHasExportDownloadStarted(false);
    setExportMissingStickerCount(0);
    setIsStickerExportPreview(false);
  };

  // '이 스티커만 저장'(설계 7장). 메인 저장 흐름을 그대로 쓰고 그리기만 '이미 만든 스티커 PNG 읽기'로 바꿉니다.
  // 캔버스를 그리지 않으므로 배치 고정·내보내기 모양·다시 저장하기는 쓰지 않습니다(설계 7.2).
  // opener는 누른 '이 스티커만 저장' 버튼(event.currentTarget)입니다. 안내와 공유 화면 복귀가 함께 씁니다(Codex 2차 필수 6).
  const handleStickerSave = async (stickerId: string, opener: HTMLElement) => {
    if (isCutoutLocked()) return;
    const sticker = stickers.find((item) => item.id === stickerId);
    if (!sticker?.cutout || exportInFlightRef.current) return;
    trackUsage('sticker_save');
    rememberNoticeOpener(null, 'sticker-save', opener); // 안내를 닫으면 이 버튼으로, 없으면 캔버스로 돌려줍니다(Codex 필수 7)
    // 누른 순간의 스티커 PNG와 뒤집기를 잡아 둡니다. 창이 떠 있는 동안 다시 만들기·지우기로 src가 바뀌어도 누른 것을 저장합니다(Codex 권장 1).
    // 읽기는 기다리지 않으므로 저장 창(pickFile)이 그대로 첫 await입니다. 거부는 render에서 받고, 여기서는 처리 안 된 거부 경고만 막습니다.
    const stickerPngPromise = fetchStickerPng(sticker.src, (url) => fetch(url));
    stickerPngPromise.catch(() => undefined);
    const stickerFlip = { flipX: sticker.flipX, flipY: sticker.flipY };
    exportInFlightRef.current = true;
    try {
      cancelPendingStickerReplace();
      setIsExportInFlight(true);
      setInlineStatus(null);
      const stickerRoute = getSaveRoute({
        expectsBoothySessionSave: false, // Boothy에서는 버튼이 없습니다(설계 7.6)
        isMobileLayout: isResponsiveMobile,
        hasFilePicker: typeof window.showSaveFilePicker === 'function',
      });
      const stickerSaveResult = await runSaveFlow(
        { route: stickerRoute, filename: makeStickerSaveFilename(new Date()), retry: null },
        {
          ...makeFileSaveDeps(),
          prepareCanvas: async () => ({ kind: 'ready' as const, stage: stickerPngPromise }),
          render: (pngPromise) => renderStickerSavePng(pngPromise, stickerFlip),
          saveToBoothy: async () => false,
          openShareSheet: (blob, name) => showExportOverlay(blob, name, {
            overlayMissingStickerCount: 0,
            isSticker: true,
            overlayReturn: { origin: 'sticker-save', opener }, // 공유 화면을 닫으면 누른 버튼, 사라졌으면 캔버스
          }),
        },
      );
      if (stickerSaveResult.kind === 'cancelled') {
        setNotice(null);
        setInlineStatus({ kind: 'save-cancelled' });
        return;
      }
      if (stickerSaveResult.kind === 'share-sheet') {
        setNotice(null);
        return;
      }
      if (stickerSaveResult.kind === 'done') {
        setNotice({ kind: 'save-done', location: stickerSaveResult.location, missingStickerCount: 0 });
        return;
      }
      // failed(스티커 PNG를 못 읽음, 뒤집기 그리기 실패). photos-not-ready·photos-failed는 준비가 늘 ready라 생기지 않습니다.
      // 빈 파일 안내는 실제로 고른 파일(핸들)이 있을 때만입니다. 다운로드·공유 경로는 핸들이 null입니다(Codex 권장 1).
      console.warn('스티커 저장 실패', stickerSaveResult.kind === 'failed' ? stickerSaveResult.error : stickerSaveResult.kind);
      setNotice({ kind: 'save-failed', hasPickedFile: stickerSaveResult.retry.fileHandle !== null, isWaitingForPhotos: false, saveTarget: 'sticker' });
    } catch (error) {
      console.warn('스티커 저장 실패', error);
      setNotice({ kind: 'save-failed', hasPickedFile: false, isWaitingForPhotos: false, saveTarget: 'sticker' });
    } finally {
      exportInFlightRef.current = false;
      setIsExportInFlight(false);
    }
  };

  // 메뉴 버튼 밖(안내의 [달력 고르기], 처음 화면의 [달력 만들기])에서 달력 메뉴를 엽니다.
  // 닫힐 때 포커스가 돌아갈 달력 메뉴 버튼을 돌려줍니다.
  const openCalendarMenu = (): HTMLButtonElement | null => {
    const calendarButton = (isMobileEditor ? toolbarCalendarButtonRef : railCalendarButtonRef).current;
    if (!isMobileEditor) {
      setDesktopPanel('calendar');
      return calendarButton;
    }
    mobileSheetOpenerRef.current = calendarButton;
    setMobilePanel('calendar');
    return calendarButton;
  };

  const handleGalleryCalendarOpen = () => {
    trackMenuOpen('calendar', isMobileEditor ? mobilePanel : desktopPanel, 'gallery');
    trackUsage('home_quick_pick_click', { slot_role: 'calendar', layout_id: 'calendar-picker' });
    openCalendarMenu();
  };

  const handleHomeQuickPickClick = (slotRole: 'hero' | 'quick_1' | 'quick_2' | 'quick_3', layoutId: string) => {
    trackUsage('home_quick_pick_click', { slot_role: slotRole, layout_id: layoutId });
  };

  // 저장 완료 후 [새 작품 만들기]: 현재 편집 내용을 모두 비우고 처음 화면으로 돌아갑니다.
  const handleStartNewWork = () => {
    if (isCutoutLocked()) return;
    faceGuideShownRef.current = false;
    pendingFaceGuideRef.current = [];
    trackUsage('work_reset', {
      previous_layout_id: selectedLayout?.id ?? 'none',
      had_saved: hasSavedRef.current,
    });
    calendarPageRequest.cancel();
    cancelPendingStickerReplace();
    endPhotoEraseMode();
    endCutoutPickMode();
    setPhotoToolMode('none');
    const initialState = createInitialState();
    const emptyDocument: EditorDocument = {
      userImages: [],
      texts: [],
      stickers: [],
      frameColor: initialState.frameColor,
    };
    setHistory(createHistory(emptyDocument));
    setTextDeleteRecord(null);
    setPhotoDeleteRecord(null);
    setSelectedCalendarPage(null);
    setEditorState(initialState);
    setTexts([]);
    setStickers([]);
    setSelectedTextId(null);
    selectedStickerIdRef.current = null;
    setSelectedStickerId(null);
    setStickerReplaceAutoNonce(0);
    setStickerReloadRequest(null);
    failedStickerIdsRef.current = new Set();
    setCutoutError(null);
    setIsDesktopInspectorOverride(false);
    setSavedPreviewBlob(null);
    retrySaveRef.current = null;
    renderedWorkRef.current = null;
    hasSavedRef.current = false;
    hasSavePreviewRef.current = false;
    setSelectedCategory(null);
    setDesktopPanel(null);
    setMobilePanel(null);
    setInlineStatus(null);
    setCanvasMode('gallery');
  };

  const handleStartStickerReplace = useCallback(() => {
    if (isCutoutLocked() || exportInFlightRef.current) return;
    setStickerReplaceAutoNonce((nonce) => nonce + 1);
    if (isMobileEditor) {
      mobileSheetOpenerRef.current = toolbarStickerButtonRef.current;
      setMobilePanel('sticker');
    } else {
      setDesktopPanel('sticker');
    }
  }, [isMobileEditor]);

  const handleNoticeAction = (actionId: NoticeActionId) => {
    const currentNotice = notice;
    if (actionId === 'retry-save' && currentNotice?.kind === 'save-failed' && isSaveWaitingForImages()) {
      // 사진이나 누끼를 아직 불러오는 중입니다. 실패 안내와 [다시 저장하기]를 그대로 두고 기다림 문장만 더합니다(결정 F).
      setNotice({ ...currentNotice, isWaitingForPhotos: true });
      return;
    }
    setNotice(null);
    if (actionId === 'new-work') {
      handleStartNewWork();
      noticeOpenerRef.current = null;
      noticeFocusSelectorRef.current = '[data-focus-return="first-frame-card"]';
      return;
    }
    if (actionId === 'change-frame' && currentNotice?.kind === 'layout-change') {
      applyLayoutChange(currentNotice.target, currentNotice.photoHandling);
      return;
    }
    if (actionId === 'save-anyway' || actionId === 'retry-save') {
      // 확인창 버튼 클릭도 사용자 활성화를 주므로 저장 위치 창을 열 수 있습니다. retry-save는 retrySaveRef를 그대로 씁니다.
      void handleExport();
      return;
    }
    // 처음 화면에서 고르러 가는 길(sticker-needs-layout). 안내가 닫힌 뒤 포커스도 고를 곳으로 갑니다.
    if (actionId === 'pick-frame') {
      setCanvasMode('gallery');
      noticeOpenerRef.current = null;
      noticeFocusSelectorRef.current = '[data-focus-return="first-frame-card"]';
      return;
    }
    if (actionId === 'pick-calendar') {
      noticeOpenerRef.current = openCalendarMenu();
    }
    // 'close'는 닫기만 합니다. retrySaveRef는 비우지 않습니다(결정 F, 설계 4.5).
  };

  const handleNoticeKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!noticeView) return;
    if (event.key === 'Escape') {
      if (!noticeView.closeActionId) return;
      event.preventDefault();
      event.stopPropagation();
      handleNoticeAction(noticeView.closeActionId);
      return;
    }
    if (event.key !== 'Tab') return;
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not([disabled])'));
    const focusMove = getWrappedFocusIndex({
      focusableCount: buttons.length,
      activeIndex: buttons.findIndex((button) => button === document.activeElement),
      isShiftKey: event.shiftKey,
    });
    if (focusMove.kind === 'native') return;
    event.preventDefault();
    if (focusMove.kind === 'move') buttons[focusMove.index].focus();
  };

  // 휴대폰 시트 안에서 Tab이 돌고, Esc로 닫습니다(UP-12).
  // 시트에서 연 글꼴 창은 body에 포털로 그려져 DOM으로는 시트 밖입니다. React 이벤트는 포털에서도 올라오므로 DOM 포함으로 거릅니다.
  const handleMobileSheetKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.target as Node)) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeMobileSheet();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusables = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(MOBILE_SHEET_FOCUSABLE))
      .filter((element) => element.getClientRects().length > 0);
    const focusMove = getWrappedFocusIndex({
      focusableCount: focusables.length,
      activeIndex: focusables.findIndex((element) => element === document.activeElement),
      isShiftKey: event.shiftKey,
    });
    if (focusMove.kind === 'native') return;
    event.preventDefault();
    if (focusMove.kind === 'move') focusables[focusMove.index].focus();
  };

  // 공유 화면 안에서 Tab이 돌고, Esc로 닫습니다(설계 D12).
  const handleExportOverlayKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      handleCloseExportOverlay();
      return;
    }
    if (event.key !== 'Tab') return;
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not([disabled])'));
    const focusMove = getWrappedFocusIndex({
      focusableCount: buttons.length,
      activeIndex: buttons.findIndex((button) => button === document.activeElement),
      isShiftKey: event.shiftKey,
    });
    if (focusMove.kind === 'native') return;
    event.preventDefault();
    if (focusMove.kind === 'move') buttons[focusMove.index].focus();
  };

  const handleSaveRequest = () => {
    if (cutoutBusyId) return;
    if (exportInFlightRef.current) return;
    const layout = selectedLayout;
    if (!layout) return;
    rememberNoticeOpener(null, 'save'); // 저장이 끝나면 이 버튼으로 포커스를 돌려줍니다(잠금 중 포커스를 잃어도)
    setInlineStatus(null);
    // retrySaveRef는 비우지 않습니다(결정 F). 남은 재시도 정보가 있으면 handleExport가 그 경로·이름·핸들을 씁니다
    // 막힐 저장은 빈 칸 확인보다 먼저 첫 클릭에서 알립니다(UP-9). handleExport가 같은 검사를 다시 합니다.
    const saveBlockedMessage = photoImagesSourceRef.current !== editorState.userImages
      ? PHOTO_LOADING_SAVE_MESSAGE
      : getPhotoSaveBlockMessage(photoImagesStateRef.current)
        ?? (cutoutImagesState.kind === "loading" ? CUTOUT_COPY.exportBlocked : null);
    const saveRequestStep = getSaveRequestStep({
      saveBlockedMessage,
      emptySlotCount: countEmptySlots({
        slotIds: layout.slots.map((slot) => slot.id),
        photoSlotIds: editorState.userImages.map((image) => image.slotId),
      }),
    });
    if (saveRequestStep.kind === 'blocked') {
      setInlineStatus({ kind: 'save-blocked', message: saveRequestStep.message });
      return;
    }
    if (saveRequestStep.kind === 'confirm-empty-slots') {
      cancelPendingStickerReplace();
      setNotice({ kind: 'empty-slots', emptySlotCount: saveRequestStep.emptySlotCount });
      return;
    }
    void handleExport();
  };

  saveShortcutRef.current = canvasMode === 'editor'
    && selectedLayout !== null
    && !isNoticeOpen
    && !exportOverlayOpen
    && !isExportInFlight
    && cutoutBusyId === null
    && mobilePanel === null
    ? handleSaveRequest
    : null;

  // 렌더할 캔버스와 그 캔버스가 낸 사진·누끼·프레임·스티커 준비 보고로 저장해도 되는지 한 곳에서 판단합니다(UX3-1·UX3-3·UX4-2).
  // ref만 읽어서 저장 위치 창을 기다린 뒤 옛 렌더의 클로저에서 불러도 지금 값을 봅니다.
  const readCanvasPreparation = (stage: Konva.Stage | null) => getCanvasPreparation({
    stage,
    reportedStage: reportedStageRef.current,
    reportedUserImages: photoImagesSourceRef.current,
    documentUserImages: currentDocumentRef.current.userImages,
    photoImagesState: photoImagesStateRef.current,
    cutoutImagesState: cutoutImagesStateRef.current,
    decorImagesState: decorImagesStateRef.current,
  });

  // 다시 저장하기를 눌렀을 때 기다리면 풀리는 막힘인지 봅니다(결정 F). 같은 판단을 씁니다.
  // 사진 실패(failed)는 기다려도 풀리지 않으므로 넣지 않습니다. 그때는 안내를 닫고 handleExport가 상태 줄 save-blocked를 보입니다.
  const isSaveWaitingForImages = () => readCanvasPreparation(stageRef.current).kind === 'waiting';

  const activeCategory = selectedCategory || Object.keys(FRAME_OPTIONS_BY_CATEGORY).find(cat =>
    FRAME_OPTIONS_BY_CATEGORY[cat].some(opt => opt.value === editorState.selectedFrame)
  ) || null;

  const availableOptions = activeCategory ? FRAME_OPTIONS_BY_CATEGORY[activeCategory] : [];

  // GA 화면(가상 페이지). 화면마다 머문 시간이 잡힙니다.
  const analyticsScreen = getAnalyticsScreen({
    isFeatureIntroOpen,
    isTutorialOpen,
    isExportOverlayOpen: exportOverlayOpen,
    isFaceRetouchOpen: faceDialogLayout !== null,
    openPanel: isMobileEditor ? mobilePanel : desktopPanel,
    canvasMode,
  });
  useEffect(() => {
    setAnalyticsUserProperties({ entry_source: boothyLaunchContext ? 'booth' : 'direct' }); // 매장 기계로 열었는지
  }, [boothyLaunchContext]);
  useEffect(() => {
    setAnalyticsUserProperties({ editor_layout: isMobileEditor ? 'mobile' : 'desktop' });
  }, [isMobileEditor]);
  useEffect(() => {
    trackScreen(analyticsScreen.id, analyticsScreen.title);
  }, [analyticsScreen.id, analyticsScreen.title]);
  // 떠날 때(앱 전환·탭 닫기) 편집 상태를 함께 보내 '저장 안 하고 나간' 비율을 봅니다.
  const analyticsDocumentRef = useRef<AnalyticsParams>({});
  analyticsDocumentRef.current = {
    photo_count: editorState.userImages.length,
    face_retouch_count: editorState.userImages.filter((image) => image.edits.faces?.some(hasFaceEffect)).length,
    text_count: texts.length,
    sticker_count: stickers.length,
    layout_kind: selectedCalendarPage ? 'calendar' : (editorState.selectedFrame ? 'frame' : 'none'),
    layout_id: selectedLayout?.id ?? 'none',
    design_id: selectedCalendarPage?.page.designId,
    months_per_page: selectedCalendarPage?.page.monthsPerPage,
  };
  const hasSavedRef = useRef(false);
  const hasSavePreviewRef = useRef(false); // 휴대폰 '사진이 준비됐어요' 화면까지 갔는지(직접 저장은 끝을 알 수 없음)
  const [savedWork, setSavedWork] = useState<EditorWork | null>(null); // 마지막으로 저장을 마친 작업
  const renderedWorkRef = useRef<EditorWork | null>(null); // 저장 그림에 담긴 작업. 저장을 마치면 savedWork가 됩니다
  const trackSaveDone = (params: AnalyticsParams) => {
    hasSavedRef.current = true;
    setSavedWork(renderedWorkRef.current);
    trackUsage('save_done', { ...analyticsDocumentRef.current, ...params });
  };
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'hidden') return;
      trackUsage('editor_leave', {
        ...analyticsDocumentRef.current,
        leave_reason: 'hidden',
        has_saved: hasSavedRef.current,
        save_preview_shown: hasSavePreviewRef.current,
        screen: getCurrentScreenId(),
      });
    };
    const handlePageHide = () => {
      trackUsage('editor_leave', {
        ...analyticsDocumentRef.current,
        leave_reason: 'pagehide',
        has_saved: hasSavedRef.current,
        save_preview_shown: hasSavePreviewRef.current,
        screen: getCurrentScreenId(),
      });
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, []);
  // 저장하지 않은 작업이 있을 때만 닫기·새로 고침 전에 브라우저가 묻게 합니다.
  // 확인된 매장 창은 편집 화면을 스스로 닫거나 바꾸므로 그때만 막지 않습니다. 휴대폰 브라우저는 이 경고를 대부분 무시합니다.
  const isWorkUnsaved = hasUnsavedWork({ work: { document: currentDocument, layoutId: selectedLayout?.id ?? null }, savedWork });
  useEffect(() => {
    if (isManagedByStore || !isWorkUnsaved) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true; // 예전 Chrome은 이 값이 있어야 묻습니다
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isManagedByStore, isWorkUnsaved]);
  // 휴대폰 '길게 눌러 저장' 안내는 보이게 바뀌는 순간 한 번 셉니다(처음부터·사진에 저장·사진 크게 보기 어느 길이든).
  useEffect(() => {
    if (exportOverlayOpen && exportManualSaveRequired) trackUsage('notice_show', { notice_kind: 'manual-save-hint' });
  }, [exportOverlayOpen, exportManualSaveRequired]);
  // 손님에게 보인 확인창·안내 줄(저장 막힘, 불러오기 실패 등)을 셉니다.
  useEffect(() => {
    if (!notice) return;
    const noticeDetail = notice.kind === 'save-done' ? notice.location
      : notice.kind === 'save-failed' ? (notice.saveTarget ?? 'main')
        : notice.kind === 'layout-change' ? `${notice.fromKind}->${notice.target.kind}`
          : notice.kind === 'empty-slots' ? String(notice.emptySlotCount)
            : undefined;
    trackUsage('notice_show', { notice_kind: notice.kind, notice_detail: noticeDetail });
  }, [notice]);
  useEffect(() => {
    if (!inlineStatus) return;
    trackUsage('notice_show', { notice_kind: inlineStatus.kind, notice_detail: inlineStatus.kind === 'save-blocked' ? inlineStatus.message : undefined });
  }, [inlineStatus]);

  const fullTutorialSteps = canvasMode !== 'editor' || !selectedLayout?.isFrameColorLocked
    ? TUTORIAL_STEPS
    : selectedCalendarPage ? TUTORIAL_STEPS_CALENDAR : TUTORIAL_STEPS_FRAME_COLOR_LOCKED;
  const activeTutorialSteps = tutorialMode === 'face' ? FACE_TUTORIAL_STEPS
    : tutorialMode === 'quick' ? QUICK_TUTORIAL_STEPS : fullTutorialSteps;

  // 실제로 불러온 첫 사진만 안내합니다. 선택을 바꾸거나 되돌린 뒤 늦게 온 결과는 무시합니다.
  useLayoutEffect(() => {
    if (pendingFaceGuideRef.current[0] !== editorState.selection) pendingFaceGuideRef.current = [];
  }, [editorState.selection]);

  const handleFacePhotoLoad = useCallback((imageId: string, loaded: boolean) => {
    if (pendingFaceGuideRef.current[0] !== imageId) return;
    if (isFeatureIntroOpen || isTutorialOpen || isNoticeOpen || isExportInFlight || exportOverlayOpen || cutoutBusyId
      || mobilePanel || desktopPanel === 'cutout' || photoToolMode !== 'none' || faceDialogLayout !== null) return;
    if (!loaded) {
      // 일괄 추가에서 손상된 파일은 다시 고르기 안내를 남기고 다음 사진을 확인합니다.
      pendingFaceGuideRef.current.shift();
      const nextId = pendingFaceGuideRef.current[0];
      if (nextId) setEditorState((prev) => {
        const next = prev.userImages.find((image) => image.id === nextId);
        if (!next || prev.selection !== imageId) return prev;
        return { ...prev, selection: next.id, selectedSlot: next.slotId };
      });
      return;
    }
    pendingFaceGuideRef.current = [];
    faceGuideShownRef.current = true;
    if (desktopPanel) setIsDesktopInspectorOverride(true);
    trackUsage('tutorial_open', { tutorial_mode: 'face' });
    setTutorialMode('face');
    setTutorialStep(0);
  }, [isFeatureIntroOpen, isTutorialOpen, isNoticeOpen, isExportInFlight, exportOverlayOpen, cutoutBusyId, mobilePanel, desktopPanel, photoToolMode, faceDialogLayout]);

  // 새 기능 소개 닫기([시작하기], ×, Esc, 바깥 누르기). 사용법 안내가 기다리고 있으면 이어서 뜨며 초점을 가져가고,
  // 아니면 앱 루트로 초점을 돌려 첫 Tab이 [본문으로 건너뛰기] 스킵 링크에 닿게 합니다.
  const handleFeatureIntroClose = (closeMethod: FeatureIntroCloseMethod) => {
    trackUsage('feature_intro_close', {
      feature_id: FEATURE_INTRO_ID,
      close_method: closeMethod,
      duration_ms: Date.now() - (featureIntroOpenedAtRef.current ?? Date.now()),
    });
    setIsFeatureIntroOpen(false);
    appContainerRef.current?.focus({ preventScroll: true });
  };

  const handleTutorialNext = () => {
    if (tutorialStep === null) return;
    if (tutorialMode === 'face') startFaceRetouchRef.current = true;
    const nextStep = getNextTutorialStep({ step: tutorialStep, stepCount: activeTutorialSteps.length });
    trackUsage(nextStep === null ? 'tutorial_complete' : 'tutorial_next', { step: tutorialStep, tutorial_mode: tutorialMode });
    isTutorialOpenRef.current = nextStep !== null;
    setTutorialStep(nextStep);
  };

  const handleTutorialSkip = () => {
    trackUsage('tutorial_skip', { step: tutorialStep, tutorial_mode: tutorialMode });
    isTutorialOpenRef.current = false;
    setTutorialStep(null);
  };

  const handleTutorialOpen = () => {
    cancelPendingStickerReplace();
    isTutorialOpenRef.current = true;
    const activeElement = document.activeElement;
    tutorialOpenerRef.current = activeElement instanceof HTMLElement && activeElement !== document.body ? activeElement : null;
    trackUsage('tutorial_open', { tutorial_mode: 'full' });
    setMobilePanel(null);
    setTutorialMode('full');
    setTutorialStep(0);
  };
  const selectedText = selectedTextId ? texts.find(t => t.id === selectedTextId) : undefined;
  const selectedSticker = selectedStickerId ? stickers.find(s => s.id === selectedStickerId) : undefined;

  // 패널의 [오리기]와 사진 편집 카드의 [이 사진으로 스티커 만들기]가 함께 씁니다.
  const handleCutoutCreateFromPhoto = (imageId: string) => {
    void handleCutoutCreate(imageId, PHOTO_EDIT_FEATURES.cutoutSubjectChoice ? cutoutSubject : "person");
  };
  const cutoutCandidateImages = selectedLayout
    ? selectedLayout.slots
        .map((slot) => editorState.userImages.find((image) => image.slotId === slot.id))
        .filter((image): image is UserImage => Boolean(image))
        .map((image) => ({ id: image.id, url: image.url }))
    : [];

  const firstEmptySlotId = selectedLayout?.slots.find((slot) => !editorState.userImages.some((image) => image.slotId === slot.id))?.id ?? null;

  // [사진 넣기]로 시작한 실패는 그 버튼 위에 알립니다. 칸에서 시작한 실패는 위쪽 상태 줄에 알리되, 휴대폰에서는 열린 시트가 그 줄을 가려 패널 안에 알립니다.
  const isImportFailureInPanel = inlineStatus?.kind === 'import-failed'
    && (isMobileEditor || inlineStatus.requestedFrom === 'photo-add')
    && (isMobileEditor ? mobilePanel : desktopPanel) === 'cutout'
    && firstEmptySlotId !== null && cutoutCandidateImages.length === 0;

  const sharedEditorPanelProps = {
    selectedLayout,
    selectedText,
    selectedSticker,
    onTextInsert: handleTextInsert,
    onTextUpdate: handleTextUpdate,
    onTextDelete: handleTextDelete,
    onTextDeselect: () => handleSelect(null),
    isTextDeletedNoticeVisible,
    onUndoTextDelete: handleUndoTextDelete,
    onStickerInsert: (src: string, isKeyboardFocused: boolean) => handleStickerInsert(src, { isKeyboardFocused }),
    onStickerReplace: handleStickerReplace,
    onStickerReplaceCancel: cancelPendingStickerReplace,
    onStickerUpdate: handleStickerUpdate,
    onStickerDelete: handleStickerDelete,
    onExport: handleSaveRequest,
    onQuickStartTextPhoto: () => handleFrameSelect('1l'),
    onQuickStartFourCut: () => handleFrameSelect('4v_1'),
    onOpenCalendar: handleGalleryCalendarOpen,
    stickerReplaceAutoNonce,
    onConsumeStickerReplaceAuto: handleConsumeStickerReplaceAuto,
    isSaving: isExportInFlight,
    cutoutSection: {
      images: cutoutCandidateImages,
      photoAdd: firstEmptySlotId === null ? null : {
        onPhotoRequest: () => handleBoothyImportRequest(firstEmptySlotId, 'photo-add'),
        onPhotoAdd: (file: File) => handleImageUpload(file, firstEmptySlotId),
        isRequestPending: pendingBoothyImport?.requestedFrom === 'photo-add',
        failedLines: isImportFailureInPanel ? getInlineStatusView(inlineStatus, true).lines : null,
      },
      errorMessage: cutoutError && cutoutCandidateImages.some((image) => image.id === cutoutError.targetId) ? cutoutError.message : null,
      onCreate: handleCutoutCreateFromPhoto,
      // 휴대폰에서는 시트가 프레임 고르기 화면을 덮습니다. 시트를 닫아 바로 고르게 합니다(데스크톱은 옆에 이미 보임).
      onPickFrame: isMobileEditor ? () => setMobilePanel(null) : null,
      onPreload: () => { void preloadSegmentation().catch(() => undefined); },
      subject: cutoutSubject,
      showSubjectChoice: PHOTO_EDIT_FEATURES.cutoutSubjectChoice,
      onSubjectChange: (subject: CutoutSubject) => {
        setCutoutSubject(subject);
        if (subject === "thing") void preloadPointSegmentation().catch(() => undefined);
      },
    },
  };

  // 768px 이하 낮은 가로(휴대폰 가로)에서는 CSS가 앱 높이를 풀고 제어판을 캔버스 아래로 쌓아 툴바가 화면 밖으로 늘어납니다(Codex 필수 5).
  // 편집 화면에서만 앱 높이를 화면 높이로 묶고, 캔버스와 제어판을 844×390처럼 가로로 놓습니다. 제어판은 스스로 스크롤합니다.
  const isNarrowLandscapeEditor = isMobileEditor && canvasMode === 'editor' && layoutMedia.isNarrow && layoutMedia.isShortLandscape;

  const featuredCalendarThumb = useMemo(() => {
    if (!calendarPicker) return undefined;
    const preferredOption = calendarPicker.find((option) => option.monthsPerPage === 12) ?? calendarPicker[0];
    const woodland = preferredOption?.designs.find((design) => design.id === '02-Woodland') ?? preferredOption?.designs[0];
    return woodland ? getDefaultCalendarPage(woodland).thumbnailPath : undefined;
  }, [calendarPicker]);

  const mainCanvasContent = canvasMode === 'gallery' ? (
    <FrameGallery
      selectedCategory={activeCategory}
      categories={Object.keys(FRAME_OPTIONS_BY_CATEGORY)}
      options={availableOptions}
      onSelectFrame={handleFrameSelect}
      onSelectCategory={handleCategoryPick}
      onResetCategory={() => setSelectedCategory(null)}
      onOpenCalendar={handleGalleryCalendarOpen}
      onOpenTutorial={isMobileEditor ? handleTutorialOpen : undefined}
      onHomeQuickPickClick={handleHomeQuickPickClick}
      browserNotice={isAndroidInAppBrowser(getCurrentUserAgent()) ? IN_APP_BROWSER_NOTICE : undefined}
      isMobileLayout={isMobileEditor}
      calendarThumbnailSrc={featuredCalendarThumb}
    />
  ) : (
    <CanvasStage
      template={editorState.template}
      selection={editorState.selection}
      selectedSlot={editorState.selectedSlot}
      zoom={editorState.zoom}
      selectedLayout={selectedLayout}
      userImages={editorState.userImages}
      frameColor={editorState.frameColor}
      historyControls={{
        canUndo: canUndo(history) || isHistoryPending,
        canRedo: canRedo(history) && !isHistoryPending,
        onUndo: handleUndo,
        onRedo: handleRedo,
      }}
      photoEdit={{
        workingMaxSide: photoWorkingMaxSide,
        compareHeld,
        onCompareHeldChange: setCompareHeld,
        onEditsChange: handlePhotoEditsChange,
        onFaceApply: handleFaceRetouchApply,
        faceAnalytics: {
          onOpen: handleFaceRetouchOpen,
          onReady: handleFaceRetouchReady,
          onCancel: handleFaceRetouchCancel,
          onFailed: handleFaceRetouchFailed,
        },
        onFaceDialogLayout: setFaceDialogLayout,
        onFacePhotoLoad: handleFacePhotoLoad,
        isFaceGuideOpen: isTutorialOpen && tutorialStep !== null && activeTutorialSteps[tutorialStep]?.target === 'face',
        onEraseStrokeAdd: handlePhotoEraseStrokeAdd,
        onApplyAdjustToAll: handleApplyAdjustToAll,
        toolMode: photoToolMode,
        onToolModeChange: handlePhotoToolModeChange,
        brushSize,
        onBrushSizeChange: setBrushSize,
      }}
      exportMode={exportMode}
      isEditLocked={cutoutBusyId !== null}
      cutoutEdit={{
        isCenterCutout: selectedStickerId !== null && selectedStickerId === centerCutoutId,
        errorMessage: cutoutError && cutoutError.targetId === editorState.selection ? cutoutError.message : null,
        onRegenerate: (stickerId: string, changes: CutoutChanges) => { void handleCutoutRegenerate(stickerId, changes); },
        onCreate: PHOTO_EDIT_FEATURES.cutout ? handleCutoutCreateFromPhoto : null,
        pick: photoToolMode === "pick-point" && cutoutPick ? { sourceImageId: cutoutPick.sourceImageId, stickerId: cutoutPick.stickerId, message: cutoutPick.message } : null,
        onPick: handleCutoutPickPoint,
        onPickStart: enterCutoutReplacePick,
        onPickCancel: handleCutoutPickCancel,
        firstPickCancelRef,
        onSave: expectsBoothySessionSave ? null : (stickerId: string, opener: HTMLElement) => { void handleStickerSave(stickerId, opener); },
      }}
      stageRefExternal={stageRef}
      stageDisplayRefExternal={stageDisplayRef}
      isTouchEditor={isMobileEditor}
      isMobilePortraitLayout={layoutMedia.isMobilePortrait}
      isShortLandscapeLayout={isMobileEditor && layoutMedia.isShortLandscape}
      isNarrowLandscapeLayout={isNarrowLandscapeEditor}
      isDesktopInspectorCollapsed={!isMobileEditor && desktopPanel !== null && !isDesktopInspectorOverride && !isTutorialOpen}
      isDesktopInspectorManuallyExpanded={!isMobileEditor && desktopPanel !== null && isDesktopInspectorOverride}
      onToggleDesktopInspector={!isMobileEditor && desktopPanel !== null ? () => setIsDesktopInspectorOverride((open) => !open) : undefined}
      onBatchImageUpload={isBoothyImportBridgeAvailable ? undefined : handleBatchImageUpload}
      onOpenTutorial={isMobileEditor ? handleTutorialOpen : undefined}
      texts={texts}
      stickers={stickers}
      onPhotoImagesStateChange={handlePhotoImagesStateChange}
      onCutoutImagesStateChange={handleCutoutImagesStateChange}
      onDecorImagesStateChange={handleDecorImagesStateChange}
      onSelect={handleSelect}
      onReselect={handleReselect}
      onSlotSelect={handleSlotSelect}
      onZoomChange={handleZoomChange}
      onImageUpload={handleImageUpload}
      onRequestImageImport={isBoothyImportBridgeAvailable ? handleBoothyImportRequest : undefined}
      onOpenFrameGallery={() => setCanvasMode('gallery')}
      onImageTransform={handleImageTransform}
      onFrameColorChange={handleFrameColorChange}
      onTextMove={handleTextMove}
      onTextUpdate={handleTextUpdate}
      onImageDelete={handleImageDelete}
      isPhotoDeletedNoticeVisible={isPhotoDeletedNoticeVisible}
      onUndoPhotoDelete={handleUndoPhotoDelete}
      onPhotoSwap={handlePhotoSwap}
      swapEndKey={`${notice?.kind}|${tutorialStep}|${historyJumpCount}`}
      onTextDelete={handleTextDelete}
      onStickerDelete={handleStickerDelete}
      onStartStickerReplace={handleStartStickerReplace}
      onStickerDrop={(src, dropCenter) => handleStickerInsert(src, { dropCenter })}
      stickerReloadRequest={stickerReloadRequest}
      onFailedStickerIdsChange={handleFailedStickerIdsChange}
      onStickerUpdate={handleStickerUpdate}
      tutorialAnchorRefs={tutorialAnchorRefs}
    />
  );

  // 휴대폰 툴바 6칸: 프레임·달력·글씨·스티커·내 사진 스티커·저장(설계 4.3, 12장, 결정 Q8). 누끼가 꺼져 있으면 5칸입니다.
  // 세로: 칸 수만큼 열, 간격 4, 카드 안쪽 여백 8, 버튼 좌우 여백 4 → 여섯 칸일 때 360px 폭에서도 칸마다 44 이상(390px에서 50).
  // 낮은 가로: 1열 그대로, 간격·안쪽 여백 4 → 높이 320 화면에서도 여섯 칸이 툴바 안에 들어감.
  const hasCutoutMenu = PHOTO_EDIT_FEATURES.cutout;
  const mobileToolbarButtonCount = hasCutoutMenu ? 6 : 5;
  const isToolbarShort = layoutMedia.isShortLandscape;
  const mobileToolbarStyle: React.CSSProperties = isToolbarShort
    ? { gap: '4px', padding: '4px' }
    : { gridTemplateColumns: `repeat(${mobileToolbarButtonCount}, minmax(0, 1fr))`, gap: '4px', padding: '8px' };
  const mobileMenuButtonStyle: React.CSSProperties = isToolbarShort
    ? { minHeight: '44px', padding: '4px 2px' }
    : { padding: '0 4px' };

  // 튜토리얼 강조는 단계 숫자가 아니라 대상으로 정합니다(설계 8장). 배치에 따라 레일 또는 툴바 버튼을 가리킵니다.
  const tutorialTargets: readonly TutorialTarget[] = !isTutorialOpen || tutorialStep === null ? [] : getTutorialHighlightTargets(activeTutorialSteps[tutorialStep])
  const railTutorialRefs: Record<TutorialMenuTarget, React.RefObject<HTMLButtonElement>> = {
    frames: railFrameButtonRef, calendar: railCalendarButtonRef, text: railTextButtonRef, sticker: railStickerButtonRef, cutout: railCutoutButtonRef, save: railSaveButtonRef,
  }
  const toolbarTutorialRefs: Record<TutorialMenuTarget, React.RefObject<HTMLButtonElement>> = {
    frames: toolbarFrameButtonRef, calendar: toolbarCalendarButtonRef, text: toolbarTextButtonRef, sticker: toolbarStickerButtonRef, cutout: toolbarCutoutButtonRef, save: toolbarSaveButtonRef,
  }
  // 편집 카드 단계는 그 구획을 먼저, 구획이 없으면(사진을 안 골랐거나 1칸 프레임) 카드 전체를 가리킵니다.
  const cardTutorialRefs: Record<TutorialCardTarget, React.RefObject<HTMLElement>[]> = {
    face: [tutorialFaceRef, tutorialCardRef],
    erase: [tutorialEraseRef, tutorialCardRef], color: [tutorialColorRef, tutorialCardRef], frameColor: [tutorialFrameColorRef, tutorialCardRef],
  }
  const tutorialTargetRefs = activeTutorialSteps.map((tutorialItem) => {
    if (isTutorialCardTarget(tutorialItem.target)) return cardTutorialRefs[tutorialItem.target];
    const menuRefs = isMobileEditor ? toolbarTutorialRefs : railTutorialRefs;
    return getTutorialHighlightTargets(tutorialItem)
      .filter((highlight): highlight is TutorialMenuTarget => !isTutorialCardTarget(highlight))
      .map((highlight) => menuRefs[highlight]);
  })
  const tutorialScreen: TutorialScreen = !isMobileEditor ? 'desktop' : layoutMedia.isShortLandscape ? 'shortLandscape' : 'phonePortrait'

  const mobileSheetTitle = mobilePanel === 'frames'
    ? '프레임 선택'
    : mobilePanel === 'calendar'
      ? '달력 만들기'
      : mobilePanel === 'text'
      ? '글씨 편집'
      : mobilePanel === 'cutout'
        ? CUTOUT_COPY.sheetTitle
        : '스티커 편집';

  const isSavingStage = isExportInFlight || exportOverlayOpen || notice?.kind === 'save-done';
  const isDesktopCalendarShowcase = !isMobileEditor && desktopPanel === 'calendar' && canvasMode === 'gallery';
  const filledSlotCount = selectedLayout
    ? selectedLayout.slots.filter((slot) => editorState.userImages.some((image) => image.slotId === slot.id)).length
    : 0;

  return (
    <div
      ref={appContainerRef}
      className="app-container"
      tabIndex={-1}
      style={isNarrowLandscapeEditor ? { height: '100dvh' } : undefined}
    >
      <a href="#atelier-main" className="atelier-skip-link">본문으로 건너뛰기</a>
      {cutoutBusyId && (
        <div
          ref={cutoutLockRef}
          aria-live="polite"
          role="status"
          style={{ position: 'fixed', inset: 0, backgroundColor: 'var(--linear-backdrop)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px', zIndex: 10000 }}
        >
          <div className="linear-card" style={{ width: 'min(360px, 100%)', borderRadius: '20px', padding: '22px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', textAlign: 'center', boxShadow: 'var(--shadow-lg)' }}>
            <p id="cutout-wait-state" style={{ margin: 0, fontWeight: 700, fontSize: '15.5px', color: 'var(--atelier-ink)' }}>{cutoutPreparing ? CUTOUT_COPY.preparing : CUTOUT_COPY.creating}</p>
            <div className="linear-progress" aria-hidden="true" />
            <p id="cutout-wait-guide" style={{ margin: 0, fontSize: '13.5px' }}>{CUTOUT_COPY.waitForResult}</p>
            {/* 덮개가 뜨자마자 초점이 [취소]로 가므로, 화면 읽기에서도 버튼 이름과 함께 기다리라는 말을 읽게 잇습니다 */}
            <button
              type="button"
              className="linear-button linear-button--secondary"
              aria-describedby="cutout-wait-state cutout-wait-guide"
              onClick={handleCutoutCancel}
              style={{ minHeight: '44px', padding: '0 20px' }}
            >
              {CUTOUT_COPY.cancel}
            </button>
          </div>
        </div>
      )}

      {/* 모바일 카테고리·편집 화면에서도 단일 h1 랜드마크를 유지합니다(모바일 홈은 FrameGallery 헤더가 표시). */}
      {isMobileEditor && (canvasMode !== 'gallery' || activeCategory !== null) && (
        <h1 className="sr-only">다비스튜디오 컷편집기</h1>
      )}

      {/* 데스크톱: 코맨드 아틀리에 상단 3단계 플로팅 바 */}
      {!isMobileEditor && (
        <header className="atelier-topbar" data-analytics-area="상단 바">
          <div className="atelier-brand">
            <h1 className="atelier-brand__title">
              <img
                src="/dabi-logo-horizontal.svg"
                alt="다비스튜디오"
                width={144}
                height={30}
                decoding="async"
              />
            </h1>
            <span className="atelier-brand__sep" aria-hidden="true">/</span>
            <span className="atelier-brand__context">
              {canvasMode === 'editor' && selectedLayout
                ? selectedLayout.label
                : isDesktopCalendarShowcase
                  ? '달력 고르기'
                  : selectedCategory
                    ? `${selectedCategory} 프레임`
                    : '프레임 고르기'}
            </span>
          </div>

          <nav className="atelier-steps" aria-label="작업 단계">
            <button
              type="button"
              className={`atelier-step${canvasMode === 'gallery' && !isSavingStage ? ' is-active' : selectedLayout ? ' is-done' : ''}`}
              aria-current={canvasMode === 'gallery' && !isSavingStage ? 'step' : undefined}
              onClick={() => {
                setCanvasMode('gallery');
                setSelectedCategory(null);
                setDesktopPanel(null);
              }}
            >
              <span className="atelier-step__dot" aria-hidden="true" />
              1 고르기
            </button>
            <span className="atelier-step-chevron" aria-hidden="true">›</span>
            <button
              type="button"
              className={`atelier-step${canvasMode === 'editor' && !isSavingStage ? ' is-active' : ''}`}
              disabled={!selectedLayout}
              aria-current={canvasMode === 'editor' && !isSavingStage ? 'step' : undefined}
              onClick={() => {
                if (selectedLayout) setCanvasMode('editor');
              }}
            >
              <span className="atelier-step__dot" aria-hidden="true" />
              2 꾸미기
            </button>
            <span className="atelier-step-chevron" aria-hidden="true">›</span>
            <span
              className={`atelier-step atelier-step--indicator${isSavingStage ? ' is-active' : ''}`}
              aria-current={isSavingStage ? 'step' : undefined}
            >
              <span className="atelier-step__dot" aria-hidden="true" />
              3 저장
            </span>
          </nav>

          <div className="atelier-topbar__meta">
            {canvasMode === 'editor' && selectedLayout ? (
              <>
                <span className={`atelier-chip${filledSlotCount === selectedLayout.slots.length ? ' atelier-chip--sage' : ''}`}>
                  사진 {filledSlotCount}/{selectedLayout.slots.length}
                </span>
                <span className="atelier-chip atelier-chip--bronze">인화용 고화질</span>
                <button
                  type="button"
                  className="linear-button linear-button--primary atelier-topbar-save"
                  disabled={!selectedLayout || isExportInFlight}
                  title="완성 사진 저장 (Ctrl+S)"
                  data-focus-return="save"
                  onClick={handleSaveRequest}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  사진 저장
                </button>
              </>
            ) : (
              <span className="atelier-chip atelier-chip--sage">기기 내 안전 편집</span>
            )}
          </div>
        </header>
      )}

      <main className={`app-main${isMobileEditor ? ' app-main--mobile-editor' : ''}`} id="atelier-main" tabIndex={-1}>

        {/* 데스크톱: 왼쪽 아이콘 레일 */}
        {!isMobileEditor && (
          <DesktopNavigationRail
            activePanel={desktopPanel}
            onTogglePanel={(panel) => {
              trackMenuOpen(panel, desktopPanel, 'rail');
              setDesktopPanel((current) => current === panel ? null : panel);
            }}
            onExport={handleSaveRequest}
            onOpenTutorial={handleTutorialOpen}
            isSaveDisabled={!selectedLayout || isExportInFlight}
            saveDisabledReason={selectedLayout ? undefined : SAVE_NEEDS_LAYOUT_MESSAGE}
            tutorialTargets={tutorialTargets}
            frameButtonRef={railFrameButtonRef}
            calendarButtonRef={railCalendarButtonRef}
            textButtonRef={railTextButtonRef}
            stickerButtonRef={railStickerButtonRef}
            cutoutButtonRef={railCutoutButtonRef}
            saveButtonRef={railSaveButtonRef}
          />
        )}

        {/* 데스크톱: 확장 가능한 왼쪽 패널 (첫 화면에서 달력 선택 시 전체 쇼케이스로 확장) */}
        {!isMobileEditor && desktopPanel && (
          <div className={`app-desktop-side-panel${isDesktopCalendarShowcase ? ' app-desktop-side-panel--calendar-showcase' : desktopPanel === 'calendar' ? ' app-desktop-side-panel--calendar' : ''} linear-fade-in`}>
            {desktopPanel === 'frames' || desktopPanel === 'calendar' ? (
              <SidebarLeft
                key={desktopPanel} // 프레임↔달력 패널을 오가면 새로 그려, 다시 열 때 지금 고른 개월 수부터 보입니다
                panel={desktopPanel}
                selectedFrame={editorState.selectedFrame}
                onFrameSelect={handleFrameSelect}
                frameColor={editorState.frameColor}
                onFrameColorChange={handleFrameColorChange}
                canvasMode={canvasMode}
                onCanvasModeChange={setCanvasMode}
                selectedCategory={selectedCategory}
                onCategoryChange={setSelectedCategory}
                calendarPicker={calendarPicker}
                isCalendarCatalogFailed={isCalendarCatalogFailed}
                onCalendarCatalogRetry={() => setIsCalendarCatalogFailed(false)}
                selectedCalendarPage={selectedCalendarPage?.page ?? null}
                onCalendarPageSelect={(page, isKeyboardFocused) => { void handleCalendarPageSelect(page, isKeyboardFocused); }}
                onCalendarMonthsPick={handleCalendarMonthsPick}
                onCalendarPreviewOpen={handleCalendarPreviewOpen}
                isCalendarShowcase={isDesktopCalendarShowcase}
                backButtonLabel={selectedLayout ? '← 편집 화면' : '← 처음 화면'}
                onClosePanel={() => {
                  setDesktopPanel(null);
                  if (selectedLayout) {
                    setCanvasMode('editor');
                  } else {
                    setSelectedCategory(null);
                  }
                }}
                onExpandCalendarGallery={() => setCanvasMode('gallery')}
              />
            ) : (
              <EditorPanel
                {...sharedEditorPanelProps}
                forcedTab={desktopPanel}
                showActionRail={false}
                showExportButton={false}
              />
            )}
          </div>
        )}

        {/* 캔버스 영역 / 모바일 콘텐츠 */}
        {isMobileEditor ? (
          <>
            <div className="app-mobile-canvas-shell" data-analytics-area="가운데 화면">
              {mainCanvasContent}
            </div>
            {/* 모바일 액션 바 */}
            <div
              className="app-mobile-toolbar linear-card"
              data-analytics-area="아래 메뉴"
              style={mobileToolbarStyle}
            >
              <button
                ref={toolbarFrameButtonRef}
                type="button"
                className={`linear-button linear-button--secondary${tutorialTargets.includes('frames') ? ' tutorial-highlight' : ''}`}
                aria-pressed={mobilePanel === 'frames'}
                style={mobileMenuButtonStyle}
                onClick={(event) => {
                  mobileSheetOpenerRef.current = event.currentTarget;
                  trackMenuOpen('frames', mobilePanel, 'toolbar');
                  setMobilePanel((prev) => prev === 'frames' ? null : 'frames');
                }}
              >
                프레임
              </button>
              <button
                ref={toolbarCalendarButtonRef}
                type="button"
                className={`linear-button linear-button--secondary${tutorialTargets.includes('calendar') ? ' tutorial-highlight' : ''}`}
                aria-pressed={mobilePanel === 'calendar'}
                style={mobileMenuButtonStyle}
                onClick={(event) => {
                  mobileSheetOpenerRef.current = event.currentTarget;
                  trackMenuOpen('calendar', mobilePanel, 'toolbar');
                  setMobilePanel((prev) => prev === 'calendar' ? null : 'calendar');
                }}
              >
                달력
              </button>
              <button
                ref={toolbarTextButtonRef}
                type="button"
                className={`linear-button linear-button--secondary${tutorialTargets.includes('text') ? ' tutorial-highlight' : ''}`}
                aria-pressed={mobilePanel === 'text'}
                style={mobileMenuButtonStyle}
                onClick={(event) => {
                  mobileSheetOpenerRef.current = event.currentTarget;
                  trackMenuOpen('text', mobilePanel, 'toolbar');
                  setMobilePanel((prev) => prev === 'text' ? null : 'text');
                }}
              >
                글씨
              </button>
              <button
                ref={toolbarStickerButtonRef}
                type="button"
                className={`linear-button linear-button--secondary${tutorialTargets.includes('sticker') ? ' tutorial-highlight' : ''}`}
                aria-pressed={mobilePanel === 'sticker'}
                style={mobileMenuButtonStyle}
                onClick={(event) => {
                  mobileSheetOpenerRef.current = event.currentTarget;
                  trackMenuOpen('sticker', mobilePanel, 'toolbar');
                  if (mobilePanel === 'sticker') {
                    closeMobileSheet();
                  } else {
                    setMobilePanel('sticker');
                  }
                }}
              >
                스티커
              </button>
              {hasCutoutMenu && (
                <button
                  ref={toolbarCutoutButtonRef}
                  type="button"
                  className={`linear-button linear-button--secondary${tutorialTargets.includes('cutout') ? ' tutorial-highlight' : ''}`}
                  aria-pressed={mobilePanel === 'cutout'}
                  style={mobileMenuButtonStyle}
                  aria-label={CUTOUT_COPY.sectionTitle}
                  onClick={(event) => {
                    mobileSheetOpenerRef.current = event.currentTarget;
                    trackMenuOpen('cutout', mobilePanel, 'toolbar');
                    setMobilePanel((prev) => prev === 'cutout' ? null : 'cutout');
                  }}
                >
                  {CUTOUT_COPY.menuShortLabel}
                </button>
              )}
              <button
                ref={toolbarSaveButtonRef}
                type="button"
                className={`linear-button linear-button--primary${tutorialTargets.includes('save') ? ' tutorial-highlight' : ''}`}
                onClick={handleSaveRequest}
                disabled={!selectedLayout || isExportInFlight}
                title={selectedLayout ? undefined : SAVE_NEEDS_LAYOUT_MESSAGE}
                aria-describedby={!selectedLayout ? 'mobile-save-disabled-reason' : undefined}
                style={{
                  minHeight: isToolbarShort ? '52px' : undefined,
                  padding: isToolbarShort ? '4px 2px' : '0 4px',
                }}
                data-focus-return="save"
              >
                저장
              </button>
              {!selectedLayout && (
                <span id="mobile-save-disabled-reason" className="sr-only">{SAVE_NEEDS_LAYOUT_MESSAGE}</span>
              )}
            </div>
          </>
        ) : (
          <div className="app-desktop-center-panel" data-analytics-area="가운데 화면" hidden={isDesktopCalendarShowcase}>
            {canvasMode === 'editor' && (
              <button
                type="button"
                className="linear-button linear-button--secondary atelier-rechoose-pill"
                onClick={() => (selectedCalendarPage ? setDesktopPanel('calendar') : setCanvasMode('gallery'))}
              >
                {selectedCalendarPage ? '← 달력 다시 고르기' : '← 프레임 다시 고르기'}
              </button>
            )}
            {mainCanvasContent}
          </div>
        )}
      </main>

      {/* 튜토리얼 오버레이 — main 뒤에 배치해 초기 튜토리얼 종료 후 Tab 1회차에 스킵 링크에 도달하도록 유지합니다 */}
      <div ref={tutorialLayerRef}>
        {isTutorialOpen && tutorialStep !== null && (
          <TutorialOverlay
            step={tutorialStep}
            steps={activeTutorialSteps}
            targetRefs={tutorialTargetRefs}
            onNext={handleTutorialNext}
            onSkip={handleTutorialSkip}
            onStepSelect={setTutorialStep}
            screen={tutorialScreen}
          />
        )}
      </div>

      {/* 새 기능 소개 — 앱에 들어오면 사용법 안내보다 먼저 한 장으로 보입니다 */}
      <div ref={featureIntroLayerRef}>
        {isFeatureIntroOpen && <FeatureIntroPopup onClose={handleFeatureIntroClose} />}
      </div>

      {isMobileEditor && mobilePanel && (
        <div
          ref={mobileSheetRef}
          className={`app-mobile-sheet-backdrop${mobilePanel === 'text' ? ' app-mobile-sheet-backdrop--live-preview' : ''} linear-fade-in`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-sheet-title"
          onClick={closeMobileSheet}
        >
          <div
            ref={mobileSheetCardRef}
            className={`app-mobile-sheet${mobilePanel === 'calendar' ? ' app-mobile-sheet--calendar' : mobilePanel === 'text' ? ' app-mobile-sheet--text' : ''} linear-card`}
            tabIndex={-1}
            onKeyDown={handleMobileSheetKeyDown}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="app-mobile-sheet__header">
              <h2 id="mobile-sheet-title">{mobileSheetTitle}</h2>
              <div className="linear-flex" style={{ gap: '8px' }}>
                <button
                  type="button"
                  className="linear-button linear-button--secondary"
                  onClick={handleTutorialOpen}
                  style={{ minHeight: '44px', fontSize: '14px' }}
                >
                  사용법
                </button>
                <button
                  type="button"
                  className="linear-button linear-button--secondary"
                  data-focus-return="sheet-close"
                  onClick={closeMobileSheet}
                  style={{ minHeight: '44px', minWidth: '44px', fontSize: '14px' }}
                >
                  닫기
                </button>
              </div>
            </div>
            <div className="app-mobile-sheet__content">
              {mobilePanel === 'frames' || mobilePanel === 'calendar' ? (
                <SidebarLeft
                  key={mobilePanel} // 프레임↔달력 패널을 오가면 새로 그려, 다시 열 때 지금 고른 개월 수부터 보입니다
                  panel={mobilePanel}
                  selectedFrame={editorState.selectedFrame}
                  onFrameSelect={handleFrameSelect}
                  frameColor={editorState.frameColor}
                  onFrameColorChange={handleFrameColorChange}
                  canvasMode={canvasMode}
                  onCanvasModeChange={setCanvasMode}
                  selectedCategory={selectedCategory}
                  onCategoryChange={setSelectedCategory}
                  onCategoryPicked={() => setMobilePanel(null)}
                  calendarPicker={calendarPicker}
                  isCalendarCatalogFailed={isCalendarCatalogFailed}
                  onCalendarCatalogRetry={() => setIsCalendarCatalogFailed(false)}
                  selectedCalendarPage={selectedCalendarPage?.page ?? null}
                  onCalendarPageSelect={(page, isKeyboardFocused) => { void handleCalendarPageSelect(page, isKeyboardFocused); }}
                  onCalendarMonthsPick={handleCalendarMonthsPick}
                  onCalendarPreviewOpen={handleCalendarPreviewOpen}
                  isMobileSheet
                />
              ) : (
                <EditorPanel
                  {...sharedEditorPanelProps}
                  forcedTab={mobilePanel}
                  isShortLandscape={layoutMedia.isShortLandscape}
                  isMobileSheet
                  showActionRail={false}
                  showExportButton={false}
                />
              )}
            </div>
          </div>
        </div>
      )}

      <div
        role="status"
        aria-live="polite"
        style={{
          position: 'fixed',
          top: isMobileEditor ? 'calc(env(safe-area-inset-top, 0px) + 12px)' : '74px',
          left: '50%',
          transform: 'translateX(-50%)',
          width: 'min(480px, calc(100% - 32px))',
          zIndex: 9990,
        }}
      >
        {inlineStatusView && !isImportFailureInPanel && (
          <div className={`linear-card ${NOTICE_TONE_CLASS[inlineStatusView.tone]}`} style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
            <div style={{ flex: 1 }}>
              {inlineStatusView.lines.map((line) => (
                <p key={line} style={{ fontSize: '16px', margin: 0, lineHeight: 1.6 }}>{line}</p>
              ))}
            </div>
            <button
              type="button"
              className="linear-button linear-button--secondary"
              style={{ minHeight: '44px', minWidth: '44px', fontSize: '16px' }}
              onClick={() => setInlineStatus(null)}
            >
              닫기
            </button>
          </div>
        )}
      </div>

      {noticeView && (
        <div
          ref={noticeRef}
          className="linear-fade-in"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'var(--linear-backdrop)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            zIndex: 9999,
          }}
          onClick={() => {
            if (noticeView.closeActionId) handleNoticeAction(noticeView.closeActionId);
          }}
        >
          <div
            ref={noticeCardRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="app-notice-title"
            aria-describedby="app-notice-body"
            aria-busy={noticeView.isBusy}
            tabIndex={-1}
            className="linear-card"
            style={{
              width: 'min(460px, 100%)',
              boxShadow: 'var(--shadow-lg)',
              borderRadius: '20px',
              padding: '22px',
              border: '0',
            }}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={handleNoticeKeyDown}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <h2 id="app-notice-title" style={{ margin: 0 }}>{noticeView.title}</h2>
              <div id="app-notice-body" aria-live="polite" className={NOTICE_TONE_CLASS[noticeView.tone] || undefined}>
                {noticeView.lines.map((line) => (
                  <p key={line} style={{ margin: 0, fontSize: '15px', lineHeight: 1.6 }}>{line}</p>
                ))}
              </div>
              {notice?.kind === 'save-done' && savedPreviewUrl && (
                <div className="atelier-export-mat" style={{ marginBottom: 0 }}>
                  <img
                    src={savedPreviewUrl}
                    alt="저장한 사진 미리보기"
                    style={{ maxHeight: '220px', maxWidth: '100%', width: 'auto', height: 'auto', objectFit: 'contain', borderRadius: '6px', boxShadow: '0 6px 18px rgba(56, 42, 28, 0.14)' }}
                  />
                </div>
              )}
              {noticeView.actions.length > 0 && (
                <div
                  className="linear-flex"
                  style={{ justifyContent: 'flex-end', flexWrap: 'wrap', paddingTop: 2 }}
                >
                  {noticeView.actions.map((action) => (
                    <button
                      key={action.id}
                      type="button"
                      className={`linear-button ${action.isPrimary ? 'linear-button--primary' : action.isDanger ? 'linear-button--danger' : 'linear-button--secondary'}`}
                      onClick={() => handleNoticeAction(action.id)}
                      style={{ minHeight: '44px', minWidth: '44px', fontSize: '15px' }}
                    >
                      {action.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 모바일: 내보내기 오버레이 (사진에 저장) */}
      {exportOverlayOpen && (() => {
        const isShortLandscapeOverlay = layoutMedia.isShortLandscape;
        const isInAppOverlay = isAndroidInAppBrowser(getCurrentUserAgent());
        const exportGuideContent = (
          <>
            <p role="status" className={hasExportDownloadStarted ? 'linear-status--success' : undefined} style={{ marginBottom: isShortLandscapeOverlay ? 8 : 12 }}>
              {getExportSaveGuide({ hasDownloadStarted: hasExportDownloadStarted, isManualSaveRequired: exportManualSaveRequired })}
            </p>
            {isInAppOverlay && (
              <p className="linear-status--warning" style={{ marginBottom: isShortLandscapeOverlay ? 8 : 12, fontSize: '13.5px' }}>
                길게 눌러도 저장이 안 되면 오른쪽 위 ⋮ 메뉴에서 [다른 브라우저로 열기]를 눌러 주세요.
              </p>
            )}
            {exportMissingStickerCount > 0 && (
              <p className="linear-status--warning" style={{ marginBottom: isShortLandscapeOverlay ? 8 : 12 }}>{CUTOUT_COPY.missingStickers(exportMissingStickerCount)}</p>
            )}
            {isStoreSaveMissed && !isStickerExportPreview && ( // 스티커는 원래 이 기기에만 저장합니다
              <p className="linear-status--warning" style={{ marginBottom: isShortLandscapeOverlay ? 8 : 12 }}>{STORE_SAVE_MISSED_LINES.join(' ')}</p>
            )}
          </>
        );
        const exportPreviewImage = exportObjectUrl ? (
          <img
            src={exportObjectUrl}
            alt="저장할 사진 미리보기"
            draggable={false}
            onContextMenu={() => recordSaveLongPress('contextmenu')}
            onTouchStart={(event) => {
              clearSaveLongPressTimer();
              if (event.touches.length !== 1) return;
              const touch = event.touches[0];
              saveLongPressTouchStartRef.current = { x: touch.clientX, y: touch.clientY, startedAt: Date.now() };
              saveLongPressTimerRef.current = window.setTimeout(() => recordSaveLongPress('timer'), SAVE_LONG_PRESS_DURATION_MS);
            }}
            onTouchEnd={clearSaveLongPressTimer}
            onTouchMove={(event) => {
              if (event.touches.length !== 1) {
                clearSaveLongPressTimer();
                return;
              }
              const start = saveLongPressTouchStartRef.current;
              if (!start) return;
              const touch = event.touches[0];
              if (Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > SAVE_LONG_PRESS_MOVE_TOLERANCE_PX) {
                clearSaveLongPressTimer();
              }
            }}
            onTouchCancel={() => {
              const start = saveLongPressTouchStartRef.current;
              const elapsedMs = start ? Date.now() - start.startedAt : 0;
              if (shouldRecordLongPressOnTouchCancel({ hasTouchStart: start !== null, elapsedMs })) {
                recordSaveLongPress('touchcancel');
              } else {
                clearSaveLongPressTimer();
              }
            }}
            style={isShortLandscapeOverlay
              ? { width: 'auto', maxWidth: '100%', height: 'auto', maxHeight: isStickerExportPreview ? '40dvh' : '48dvh', objectFit: 'contain', display: 'block', borderRadius: 10, border: '1px solid var(--atelier-line)', backgroundColor: 'var(--atelier-beige)', padding: '6px' }
              : { width: '100%', height: 'auto', maxHeight: isStickerExportPreview ? '34dvh' : '38dvh', objectFit: 'contain', display: 'block', borderRadius: 12, border: '1px solid var(--atelier-line)', backgroundColor: 'var(--atelier-beige)', padding: '10px', marginBottom: 12 }}
          />
        ) : null;
        const exportActionButtons = (
          <div className="linear-flex" style={{ justifyContent: 'flex-end', flexWrap: 'wrap', flexShrink: 0, paddingTop: isShortLandscapeOverlay ? 4 : 12 }}>
            <button
              type="button"
              className="linear-button linear-button--secondary"
              style={{ minHeight: '44px' }}
              onClick={() => {
                const mobileSaveFallback = getMobileSaveFallback({
                  userAgent: getCurrentUserAgent(),
                  isStandalone: isStandaloneDisplayMode(),
                });

                if (mobileSaveFallback === 'manual-preview') {
                  setExportManualSaveRequired(true);
                  return;
                }

                // 이미지 열기(폴백): 새 탭 미리보기로 현재 편집 화면을 유지
                if (exportObjectUrl) {
                  if (!isStickerExportPreview) {
                    trackUsage('save_preview_open_tab', {
                      layout_kind: analyticsDocumentRef.current.layout_kind,
                      layout_id: analyticsDocumentRef.current.layout_id,
                      browser_family: getMobileBrowserFamily(getCurrentUserAgent()),
                    });
                  }
                  openExportPreview(exportObjectUrl);
                }
              }}
            >
              사진 크게 보기
            </button>
            <button
              type="button"
              className="linear-button linear-button--primary"
              style={{ minHeight: '44px' }}
              onClick={handleMobileSaveToPhotos}
            >
              사진에 저장
            </button>
          </div>
        );

        return (
          <div
            ref={exportOverlayRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="export-overlay-title"
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'var(--linear-backdrop)',
              backdropFilter: 'blur(6px)',
              WebkitBackdropFilter: 'blur(6px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: isShortLandscapeOverlay ? 8 : 16,
              zIndex: 9999,
            }}
            className="linear-fade-in"
          >
            <div
              ref={exportOverlayCardRef}
              tabIndex={-1}
              onKeyDown={handleExportOverlayKeyDown}
              className="linear-card"
              style={{
                maxWidth: isShortLandscapeOverlay ? 720 : 520,
                width: '100%',
                maxHeight: '100%',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                borderRadius: '20px',
                border: '0',
                boxShadow: 'var(--shadow-lg)',
                ...(isShortLandscapeOverlay ? { padding: '12px 16px' } : { padding: '20px' }),
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: isShortLandscapeOverlay ? 8 : 12, paddingBottom: isShortLandscapeOverlay ? 6 : 10, borderBottom: '1px solid var(--atelier-line)', flexShrink: 0 }}>
                <h2 id="export-overlay-title">사진이 준비됐어요</h2>
                <button
                  type="button"
                  className="linear-button linear-button--secondary"
                  onClick={handleCloseExportOverlay}
                  style={{ minHeight: '44px', minWidth: '44px', fontSize: '14px' }}
                >
                  닫기
                </button>
              </div>
              {!isShortLandscapeOverlay && (
                <div className="atelier-export-tags" aria-hidden="true">
                  {isStickerExportPreview ? (
                    <>
                      <span className="atelier-chip">배경 투명</span>
                      <span className="atelier-chip atelier-chip--bronze">내 사진 스티커</span>
                      <span className="atelier-chip atelier-chip--sage">기기 저장</span>
                    </>
                  ) : (
                    <>
                      <span className="atelier-chip">4×6 인화 비율</span>
                      <span className="atelier-chip atelier-chip--bronze">인화용 고화질</span>
                      <span className="atelier-chip atelier-chip--sage">기기 저장</span>
                    </>
                  )}
                </div>
              )}
              {isShortLandscapeOverlay ? (
                <div style={{ flex: '1 1 auto', minHeight: 0, display: 'flex', flexDirection: 'row', gap: 16, alignItems: 'stretch', overflow: 'hidden' }}>
                  {exportPreviewImage && (
                    <div style={{ flex: '0 0 auto', maxWidth: '45%', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 0 }}>
                      {exportPreviewImage}
                    </div>
                  )}
                  <div style={{ flex: '1 1 0%', minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 8 }}>
                    <div style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto' }}>
                      {exportGuideContent}
                    </div>
                    {exportActionButtons}
                  </div>
                </div>
              ) : (
                <>
                  <div style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto' }}>
                    {exportGuideContent}
                    {exportPreviewImage}
                  </div>
                  {exportActionButtons}
                </>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  )
}

export default App
