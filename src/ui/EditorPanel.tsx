import React, { useState, useRef, useEffect, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { useFonts } from "../hooks/useFonts";
import { useHoldRepeat } from "../hooks/useHoldRepeat";
import { STICKER_CATEGORIES, getStickerSlotNumber } from "./stickerCatalog";
import { getDefaultTextPosition } from "./defaultTextPosition";
import type { EditorLayout } from "../types/editorLayout";
import { DEFAULT_FONT, getFontDisplayName, HIDDEN_DUPLICATE_FONT_NAMES, POPULAR_FONT_NAMES } from "../utils/fontLoader";
import { getReadableMarkColor } from "../utils/colorContrast";
import { CUTOUT_COPY } from "../photo/cutoutCopy";
import { getStickerAltText } from "../state/editorLabels";
import { isUnsupportedRawImageFile } from "../state/appNotice";
import { STICKER_DRAG_TYPE } from "../utils/stickerDrag";
import { PHOTO_EDIT_FEATURES } from "../photo/photoEditFeatures";
import { KEYBOARD_MOVE_FAST_STEP, KEYBOARD_SCALE_FACTOR, getAngleInputDegrees, getAngleInputValue } from "../canvas/keyboardShortcuts";
import type { AngleDraft } from "../canvas/keyboardShortcuts";
import { getNextTextTransformState, getRenderedTextWidth } from "../canvas/textTransform";
import { getTextDeleteFocusTarget, getWrappedFocusIndex, setInertOutside } from "../state/modalFocus";
import type { EditorPanelTab } from "./editorMenu";
import { getDeletableSticker } from "./editorMenu";
import type { CutoutSource, CutoutSubject } from "../photo/cutoutTypes";

type TextAlign = "left" | "center" | "right";

const TEXT_ALIGN_LABELS = { left: '왼쪽 맞춤', center: '가운데 맞춤', right: '오른쪽 맞춤' } as const;

// 끌기 대안(설계 8.2): 글씨는 가운데 기준이라 x, y, rotation만 바꿉니다.
const TEXT_MOVE_BUTTONS = [
  { label: '위로 옮기기', delta: { x: 0, y: -KEYBOARD_MOVE_FAST_STEP } },
  { label: '아래로 옮기기', delta: { x: 0, y: KEYBOARD_MOVE_FAST_STEP } },
  { label: '왼쪽으로 옮기기', delta: { x: -KEYBOARD_MOVE_FAST_STEP, y: 0 } },
  { label: '오른쪽으로 옮기기', delta: { x: KEYBOARD_MOVE_FAST_STEP, y: 0 } },
] as const;
const TEXT_TILT_STEP = 15; // 글씨 기울이기 각도(설계 8.2)
const TEXT_SIZE_STEP = 4; // 글씨 크기 −/+ 한 번에 바뀌는 크기. 누를 때마다 달라진 것이 눈에 보이는 폭입니다
const TEXT_SIZE_MIN = 1;
const TEXT_SIZE_MAX = 99;
// 2026-12-24~26 사용 기록에서 글씨 색 93%가 검정·흰색이고, 흰색을 컬러 피커에서 수동으로 찍는 마찰이 커서 자주 쓰는 6종을 바로 버튼으로 둡니다.
const TEXT_COLOR_SWATCHES = [
  { hex: '#000000', label: '검정' },
  { hex: '#ffffff', label: '흰색' },
  { hex: '#374151', label: '진회색' },
  { hex: '#6b4f3b', label: '따뜻한 브라운' },
  { hex: '#dc2626', label: '레드' },
  { hex: '#ec4899', label: '핑크' },
] as const;
// 패널 오른쪽에 비워 두는 자리. PC에서는 스크롤바가 서는 자리(24px)이고, 휴대폰 시트는 스크롤바가 내용 위에 뜨므로 그림자가 잘리지 않을 만큼만 둡니다(components.css).
const PANEL_RIGHT_ROOM = 'var(--panel-right-room, var(--linear-space-3))';
const TEXT_SIZE_BUTTON_STYLE = { minWidth: '44px', minHeight: '44px', fontSize: '14px', border: 'var(--border-width) solid var(--linear-neutral-500)' } as const;
// 높이는 공통 CSS(.linear-button--secondary 32px / .app-mobile-sheet 44px)에 맡겨 모바일 시트 터치 타깃 규칙을 덮어쓰지 않습니다.
const DETAIL_BUTTON_STYLE = { fontSize: '14px', padding: '0 8px' } as const;

// 폰트 목록이 오기 전에 넣은 글씨도 실제 폰트 이름을 갖게 한다.
// 빈 이름이면 캔버스가 글꼴 지정을 무시해 글씨 크기를 바꿔도 글자가 커지지 않는다.
const DEFAULT_FONT_FAMILY = DEFAULT_FONT.name;

// 목록을 펼치지 않고 바로 누르는 추천 문구. 누가 눌러도 그대로 쓸 수 있게 이름이 없는 짧은 문구만 둡니다.
// 한 줄에 둘까지만 둡니다. 더 꺼내면 PC(1920×1080) 글씨 패널에 스크롤이 생깁니다.
const QUICK_SUGGESTIONS = ["평생 함께 해♥", "너는 우리 행복 ♥"];
const LETTERING_SUGGESTIONS = Array.from(
  new Set([
    "다비야, 너의 1000일을 축하해 :)",
    "평생 함께 해♥",
    "내 세상은 네가 있어 더 아름다워",
    "우리집 둘 째",
    "우리 곧, 결혼해요.",
    "우리 셋의 세 번째 크리스마스",
    "곧, 만나",
    "널 위해 준비 했어",
    "너는 우리 행복 ♥",
    "2026년 첫 가족사진",
    "건강하게 만나자",
    "*우리의 평생을 약속 한 날*",
    "우리, 곧 결혼해요",
    "너를 기다리며",
    "2024.09.27",
    "세 번째 생일을 축하해",
    "손꼽아 기다린 여름날",
    "쑥쑥이와 엄마랑 아빠랑",
    "띠용아, 반가워 :)",
    "찰떡아, 곧 만나자 하트",
    "반짝이는 2026",
    "태어난지 1,000일",
    "오늘, 너의 100일",
    "이하늬, 두 돌",
    "시후, 네 번째 생일",
    "2022.04.21",
    "세로로",
    "연두야, 500일 축하해",
    "2024.05.21",
    "승아의 두 번째 여름",
    "다섯번 째, 결혼기념일",
    "행복한 또이네 하트",
    "너를 만나기 한달 전",
    "우리가족, 사랑해",
    "세상의 모든 사랑을 담아",
    "25년, 우리의 두 번째 여름",
    "1+1=3 하트",
    "평생 함께해*♥*",
    "우리집 귀염둥이",
    "우리집 사랑둥이들",
    "언제나 함께해",
  ])
);

export type EditorPanelProps = {
  selectedLayout?: Pick<EditorLayout, "id" | "canvasWidth" | "canvasHeight"> | null; // 고른 틀(글씨 기본 위치에 씁니다)
  selectedText?: {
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
    textAlign: TextAlign;
    rotation: number;
  };
  selectedSticker?: {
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
  };
  onTextInsert?: (textData: {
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
  }) => void;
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
    textAlign: TextAlign;
    rotation: number;
  }>) => void;
  onTextDelete?: (textId: string) => void;
  onTextDeselect?: () => void;
  isTextDeletedNoticeVisible?: boolean;
  onUndoTextDelete?: () => void;
  onStickerInsert?: (src: string, isKeyboardFocused: boolean) => void;
  onStickerReplace?: (stickerId: string, src: string) => void;
  onStickerReplaceCancel?: () => void;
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
  onStickerDelete?: (stickerId: string) => void;
  onExport?: () => void;
  cutoutSection?: {
    images: Array<{ id: string; url: string }>;
    photoAdd: { // 첫 빈 칸에 사진 넣기. 빈 칸이 없거나 틀을 고르기 전이면 null
      onPhotoRequest: () => boolean; // 다른 곳(Boothy)에서 사진을 받아 오면 true
      onPhotoAdd: (file: File) => void;
      isRequestPending: boolean; // 다른 곳에서 받아 올 사진을 기다리는 중
      failedLines: string[] | null; // 받아 오지 못했을 때의 안내
    } | null;
    errorMessage: string | null;
    onCreate: (imageId: string) => void;
    onPickFrame: (() => void) | null; // 틀을 아직 안 골랐을 때 고르러 가는 길(휴대폰 시트만)
    onPreload: () => void;
    subject: CutoutSubject;
    showSubjectChoice: boolean;
    onSubjectChange: (subject: CutoutSubject) => void;
  };
  forcedTab?: EditorPanelTab | null;
  isShortLandscape?: boolean; // 낮은 가로 화면의 시트: 세로로 쌓지 않고 나란히 놓습니다
  isMobileSheet?: boolean; // 모바일 시트에서는 시트 헤더가 제목을 이미 표시하므로 중복 제목을 생략합니다
  onQuickStartTextPhoto?: () => void; // 틀을 고르기 전에 글씨 메뉴를 열었을 때 1위 '사진에 글씨새기기' 바로 시작
  onQuickStartFourCut?: () => void; // 틀을 고르기 전에 편집 메뉴를 열었을 때 4컷 바로 시작
  onOpenCalendar?: () => void; // 틀을 고르기 전에 편집 메뉴를 열었을 때 달력 고르기
  stickerReplaceAutoNonce?: number; // 캔버스 [다른 스티커로 바꾸기] 버튼으로 열었을 때 교체 모드를 자동으로 켭니다
  onConsumeStickerReplaceAuto?: () => void; // 교체 모드 자동 활성화 요청을 한 번 소비한 뒤 App 상태를 비웁니다
  showActionRail?: boolean;
  showExportButton?: boolean;
  isSaving?: boolean;
};

export const EditorPanel: React.FC<EditorPanelProps> = ({
  selectedLayout,
  selectedText,
  selectedSticker,
  onTextInsert,
  onTextUpdate,
  onTextDelete,
  onTextDeselect,
  isTextDeletedNoticeVisible = false,
  onUndoTextDelete,
  onStickerInsert,
  onStickerReplace,
  onStickerReplaceCancel,
  onStickerDelete,
  onExport,
  cutoutSection,
  forcedTab,
  isShortLandscape = false,
  isMobileSheet = false,
  onQuickStartTextPhoto,
  onQuickStartFourCut,
  onOpenCalendar,
  stickerReplaceAutoNonce = 0,
  onConsumeStickerReplaceAuto,
  showActionRail = true,
  showExportButton = true,
  isSaving = false,
}) => {
  const [activeTab, setActiveTab] = useState<EditorPanelTab | null>(forcedTab ?? null);
  const [selectedStickerCategory, setSelectedStickerCategory] = useState(STICKER_CATEGORIES[0].id); // 열자마자 스티커가 보이게 첫 종류를 펴 둡니다
  const [isStickerReplaceMode, setIsStickerReplaceMode] = useState(false); // 고른 스티커를 삭제 없이 다른 스티커로 바로 교체하는 모드
  const [isTextDetailOpen, setIsTextDetailOpen] = useState(false); // 글씨 '자세히'는 기본으로 접어 둡니다
  const { bindHoldRepeat } = useHoldRepeat();
  const [textAngleDraft, setTextAngleDraft] = useState<AngleDraft | null>(null); // 각도 칸에 쓰는 중인 글자(스티커와 같은 까닭). 글씨 ID에 묶어 다른 글씨가 선택되면 버립니다(UX5-6)
  const [stickerPreviewIndexes, setStickerPreviewIndexes] = useState<Record<string, number>>({});
  const [loadedStickerPreviews, setLoadedStickerPreviews] = useState<Record<string, boolean>>({});

  // Text State
  const [textInput, setTextInput] = useState("");
  const [textSize, setTextSize] = useState(16);
  const [isBold, setIsBold] = useState(false);
  const [isItalic, setIsItalic] = useState(false);
  const [isVertical, setIsVertical] = useState(false);
  const [fontFamily, setFontFamily] = useState(DEFAULT_FONT_FAMILY);
  const [isFontPickerOpen, setFontPickerOpen] = useState(false);
  const [fontColor, setFontColor] = useState("#000000");
  const [textAlign, setTextAlign] = useState<TextAlign>("center");
  const panelAsideRef = useRef<HTMLElement>(null);
  const textInputRef = useRef<HTMLTextAreaElement>(null);
  const undoTextDeleteButtonRef = useRef<HTMLButtonElement>(null); // 글씨 지우기 안내의 '되돌리기'(키보드로 지운 뒤 포커스를 받음)
  const isTextDeleteFocusRequestedRef = useRef(false); // 키보드로 '글씨 지우기'를 눌렀다는 포커스 요청. 삭제가 반영된 뒤 한 번 쓰고 비웁니다.
  const activeStickerCategoryButtonRef = useRef<HTMLButtonElement>(null); // 키보드로 [이 스티커 지우기]를 눌러 버튼이 사라질 때 초점을 돌려받을 자리
  const pendingStickerDeleteFocusIdRef = useRef<string | null>(null);
  const stickerDeleteFocusClearTimerRef = useRef<number | null>(null);

  const isKeyboardActivationClick = (event: React.MouseEvent<HTMLButtonElement>) =>
    event.detail === 0 || event.currentTarget.matches(':focus-visible');

  const clearPendingStickerDeleteFocus = () => {
    pendingStickerDeleteFocusIdRef.current = null;
    if (stickerDeleteFocusClearTimerRef.current !== null) {
      window.clearTimeout(stickerDeleteFocusClearTimerRef.current);
      stickerDeleteFocusClearTimerRef.current = null;
    }
  };

  useEffect(() => () => clearPendingStickerDeleteFocus(), []);

  // 삭제가 반영된 직후(그려진 뒤, 화면에 나타나기 전)에 요청을 한 번 씁니다. 되돌리기 버튼은 이 그리기에서 새로 생깁니다(UX6-3).
  useLayoutEffect(() => {
    if (isTextDeleteFocusRequestedRef.current) {
      isTextDeleteFocusRequestedRef.current = false;
      const focusTarget = getTextDeleteFocusTarget({ isKeyboardFocused: true, hasUndoButton: undoTextDeleteButtonRef.current !== null });
      if (focusTarget === 'undo') undoTextDeleteButtonRef.current?.focus();
      if (focusTarget === 'text-input') textInputRef.current?.focus();
    }
    const deletedStickerId = pendingStickerDeleteFocusIdRef.current;
    if (deletedStickerId !== null && selectedSticker?.id !== deletedStickerId) {
      clearPendingStickerDeleteFocus();
      if (activeStickerCategoryButtonRef.current) {
        activeStickerCategoryButtonRef.current.focus();
      } else {
        const panelFocusable = panelAsideRef.current?.querySelector<HTMLElement>('button:not([disabled]), [tabindex]:not([tabindex="-1"])');
        const enclosingDialog = panelAsideRef.current?.closest<HTMLElement>('[role="dialog"]');
        if (panelFocusable) {
          panelFocusable.focus();
        } else if (enclosingDialog) {
          const sheetCloseButton = enclosingDialog.querySelector<HTMLElement>('[data-focus-return="sheet-close"]');
          (sheetCloseButton ?? enclosingDialog).focus();
        } else {
          document.querySelector<HTMLElement>('[data-focus-return="canvas"]')?.focus();
        }
      }
    }
  });

  // 동적 폰트 로딩
  const { fonts, isLoading: fontsLoading } = useFonts();
  const visibleFonts = fonts.filter((font) => !HIDDEN_DUPLICATE_FONT_NAMES.has(font.name.normalize('NFC')));

  // 폰트 목록이 로딩되면, 선택된 텍스트가 없고 지금 폰트가 목록에 없을 때 기본 폰트(없으면 첫 번째 폰트)로 바꾼다
  useEffect(() => {
    if (!fontsLoading && fonts.length > 0 && !selectedText) {
      const names = fonts.map(f => f.name);
      if (!names.includes(fontFamily)) {
        // 기본 폰트가 있으면 기본값으로 사용, 없으면 첫 번째 폰트 사용
        const defaultFont = names.includes(DEFAULT_FONT_FAMILY) ? DEFAULT_FONT_FAMILY : names[0];
        setFontFamily(defaultFont);
      }
    }
  }, [fontsLoading, fonts, selectedText]);

  useEffect(() => {
    if (!fontsLoading && fonts.length === 0) console.warn('public/font 폴더에 사용할 .ttf 글꼴이 없습니다.');
  }, [fontsLoading, fonts.length]);

  // 선택된 텍스트가 변경될 때 입력창에 동기화
  useEffect(() => {
    if (selectedText) {
      setTextInput(selectedText.text);
    }
  }, [selectedText]);

  useEffect(() => {
    if (forcedTab !== undefined) {
      setActiveTab(forcedTab);
    }
  }, [forcedTab]);

  useEffect(() => {
    if (activeTab !== 'cutout' || !cutoutSection || !PHOTO_EDIT_FEATURES.cutout) return;
    cutoutSection.onPreload();
  }, [activeTab]);

  // [사진 넣기]로 사진이 들어오면 사라진 버튼 대신 새 사진 카드에 포커스를 둡니다.
  const cutoutPhotoInputRef = useRef<HTMLInputElement>(null);
  const cutoutPhotoGridRef = useRef<HTMLDivElement>(null);
  const isCutoutPhotoFocusPendingRef = useRef(false);
  useEffect(() => {
    if (!isCutoutPhotoFocusPendingRef.current || !cutoutPhotoGridRef.current) return;
    isCutoutPhotoFocusPendingRef.current = false;
    cutoutPhotoGridRef.current.querySelector('button')?.focus();
  }, [cutoutSection?.images.length]);
  // 사진 없이 요청이 끝나면(실패·취소) 예약을 지워, 나중에 캔버스에서 넣은 사진에 포커스가 튀지 않습니다.
  const isPhotoRequestPending = cutoutSection?.photoAdd?.isRequestPending ?? false;
  useEffect(() => {
    if (!isPhotoRequestPending) isCutoutPhotoFocusPendingRef.current = false;
  }, [isPhotoRequestPending]);

  const handleCutoutPhotoRequest = () => {
    if (!cutoutSection?.photoAdd) return;
    if (cutoutSection.photoAdd.onPhotoRequest()) {
      isCutoutPhotoFocusPendingRef.current = true;
      return;
    }
    cutoutPhotoInputRef.current?.click(); // Safari에서도 열리도록 누른 자리에서 바로 엽니다
  };

  const handleCutoutPhotoFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (!isUnsupportedRawImageFile(file)) {
        isCutoutPhotoFocusPendingRef.current = true; // 고르지 않고 닫으면 표시하지 않아 나중에 캔버스에서 넣은 사진에 포커스가 튀지 않습니다
      }
      cutoutSection?.photoAdd?.onPhotoAdd(file);
    }
    event.target.value = '';
  };

  // 고정 미리보기 문구
  const fontPreviewText = '내 세상은 네가 있어 더 아름다워♥, 2025.09.13';

  // ESC 키로 모달 닫기
  useEffect(() => {
    if (!isFontPickerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFontPickerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFontPickerOpen]);

  const fontPickerOpenerRef = useRef<HTMLButtonElement>(null);
  const fontPickerBackdropRef = useRef<HTMLDivElement>(null);
  const fontPickerCardRef = useRef<HTMLDivElement>(null);

  // 글씨체 창이 열리면 앱 전체(#root, 시트 포함)를 inert로 하고 창 카드에 포커스를 줍니다.
  // 고르거나 닫으면(닫기, 배경, Esc) 자기가 건 inert만 풀고 연 버튼으로 포커스를 돌려줍니다(설계 10장, UP-12).
  useEffect(() => {
    const backdrop = fontPickerBackdropRef.current;
    if (!isFontPickerOpen || !backdrop) return;
    const restoreInert = setInertOutside({ container: document.body, keep: [backdrop] });
    fontPickerCardRef.current?.focus();
    return () => {
      restoreInert();
      fontPickerOpenerRef.current?.focus();
    };
  }, [isFontPickerOpen]);

  // 창 안에서 Tab·Shift+Tab이 돕니다('닫기'와 글씨체 목록 버튼).
  const handleFontPickerKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not([disabled])'))
      .filter((button) => button.getClientRects().length > 0);
    const focusMove = getWrappedFocusIndex({
      focusableCount: buttons.length,
      activeIndex: buttons.findIndex((button) => button === document.activeElement),
      isShiftKey: event.shiftKey,
    });
    if (focusMove.kind === 'native') return;
    event.preventDefault();
    if (focusMove.kind === 'move') buttons[focusMove.index].focus();
  };

  // 저장이 시작되면 열린 폰트 창을 닫는다(저장은 클릭 시점 글꼴로 한다).
  useEffect(() => {
    if (isSaving) setFontPickerOpen(false);
  }, [isSaving]);

  // 선택된 텍스트의 속성을 표시
  const displayedTextSize = selectedText?.fontSize ?? textSize;
  const displayedFontFamily = selectedText?.fontFamily ?? fontFamily;
  const displayedFontColor = selectedText?.fontColor ?? fontColor;
  const displayedIsBold = selectedText?.isBold ?? isBold;
  const displayedIsItalic = selectedText?.isItalic ?? isItalic;
  const displayedIsVertical = selectedText?.isVertical ?? isVertical;
  const displayedTextAlign = selectedText?.textAlign ?? textAlign;

  const handleStickerPreviewError = (slotKey: string, candidateCount: number) => {
    setStickerPreviewIndexes((prev) => {
      const currentIndex = prev[slotKey] ?? 0;

      if (currentIndex >= candidateCount) {
        return prev;
      }

      return {
        ...prev,
        [slotKey]: currentIndex + 1,
      };
    });
    setLoadedStickerPreviews((prev) => ({
      ...prev,
      [slotKey]: false,
    }));
  };

  const handleStickerPreviewLoad = (slotKey: string) => {
    setLoadedStickerPreviews((prev) => ({
      ...prev,
      [slotKey]: true,
    }));
  };

  const handleDescriptionSelect = (value: string) => {
    setTextInput(value);
    if (selectedText && onTextUpdate) {
      onTextUpdate(selectedText.id, { text: value });
    }
    if (textInputRef.current) {
      textInputRef.current.value = value;
      textInputRef.current.focus();
    }
  };

  const handleTextInsert = () => {
    if (!textInput.trim()) return;

    // 고른 틀별 위치 설정
    const { x, y } = getDefaultTextPosition(selectedLayout ?? null);

    // 항상 새 텍스트 삽입 (지금 화면에 보이는 스타일 기준)
    onTextInsert?.({
      text: textInput,
      fontSize: displayedTextSize,
      fontFamily: displayedFontFamily,
      fontColor: displayedFontColor,
      isBold: displayedIsBold,
      isItalic: displayedIsItalic,
      isVertical: displayedIsVertical,
      textAlign: displayedTextAlign,
      x,
      y,
    });
  };

  const handleTextSizeChange = (newSize: number) => {
    setTextSize(newSize);
    if (selectedText && onTextUpdate) {
      onTextUpdate(selectedText.id, { fontSize: newSize });
    }
  };

  const handleFontFamilyChange = (newFontFamily: string) => {
    // 창은 저장이 시작되면 닫히지만, 닫히기 전 같은 순간의 고르기도 막는다.
    if (isSaving) return;
    setFontFamily(newFontFamily);
    if (selectedText && onTextUpdate) {
      onTextUpdate(selectedText.id, { fontFamily: newFontFamily });
    }
  };

  const handleFontColorChange = (newColor: string) => {
    setFontColor(newColor);
    if (selectedText && onTextUpdate) {
      onTextUpdate(selectedText.id, { fontColor: newColor });
    }
  };

  const handleBoldToggle = () => {
    const newIsBold = !displayedIsBold;
    setIsBold(newIsBold);
    if (selectedText && onTextUpdate) {
      onTextUpdate(selectedText.id, { isBold: newIsBold });
    }
  };

  const handleItalicToggle = () => {
    const newIsItalic = !displayedIsItalic;
    setIsItalic(newIsItalic);
    if (selectedText && onTextUpdate) {
      onTextUpdate(selectedText.id, { isItalic: newIsItalic });
    }
  };

  const handleVerticalToggle = () => {
    const newIsVertical = !displayedIsVertical;
    setIsVertical(newIsVertical);
    if (selectedText && onTextUpdate) {
      onTextUpdate(selectedText.id, { isVertical: newIsVertical });
    }
  };

  const handleTextDelete = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (!selectedText || !onTextDelete) return;
    // 지운 글씨는 선택에서 빠져 이 버튼이 사라지고 포커스가 body로 사라집니다. 키보드로 눌렀을 때만 포커스를 옮깁니다(UX5-7과 같은 규칙).
    // 마우스·터치는 요청을 남기지 않습니다(휴대폰 키보드가 올라오지 않게). 키보드면 요청을 남기고 위 효과가 삭제 반영 뒤에 포커스를 줍니다.
    isTextDeleteFocusRequestedRef.current = isKeyboardActivationClick(event);
    onTextDelete(selectedText.id); // 안내는 App이 문서를 보고 띄웁니다
  };

  const handleTextAlignChange = (newAlign: TextAlign) => {
    setTextAlign(newAlign);
    if (selectedText && onTextUpdate) {
      onTextUpdate(selectedText.id, { textAlign: newAlign });
    }
  };

  const moveSelectedTextBy = (delta: { x: number; y: number }) => {
    if (!selectedText || !onTextUpdate) return;
    onTextUpdate(selectedText.id, { x: selectedText.x + delta.x, y: selectedText.y + delta.y });
  };

  const rotateSelectedTextBy = (deltaDegrees: number) => {
    if (!selectedText || !onTextUpdate) return;
    onTextUpdate(selectedText.id, { rotation: selectedText.rotation + deltaDegrees });
  };

  // 글씨 손잡이로 가로·세로를 같은 비율로 늘린 것과 같은 결과입니다. 상자 폭과 글자 크기가 함께 바뀝니다.
  // 손잡이처럼 그려진 폭(세로 글씨는 측정한 폭)을 기준 폭과 노드 폭으로 넘깁니다(UP-6).
  const scaleSelectedTextBy = (scaleFactor: number) => {
    if (!selectedText || !onTextUpdate) return;
    const renderedWidth = getRenderedTextWidth(selectedText);
    onTextUpdate(selectedText.id, getNextTextTransformState(
      { boxWidth: renderedWidth, fontSize: selectedText.fontSize },
      {
        x: selectedText.x,
        y: selectedText.y,
        rotation: selectedText.rotation,
        width: renderedWidth,
        scaleX: scaleFactor,
        scaleY: scaleFactor,
      },
    ));
  };

  const selectedStickerCategoryItem = STICKER_CATEGORIES.find((category) => category.id === selectedStickerCategory) ?? STICKER_CATEGORIES[0];

  const stickerScrollAreaStyle: React.CSSProperties = {
    overflowY: 'auto',
    flex: 1,
    minHeight: 0,
    marginTop: '10px',
    paddingTop: '2px',
    paddingLeft: '2px',
    paddingRight: PANEL_RIGHT_ROOM,
    marginLeft: '-2px',
  };

  // '이 스티커 지우기'(설계 5.4). '스티커' 탭과 '내 사진 스티커' 탭이 함께 씁니다. 각 탭은 그 종류의 스티커만 넘깁니다(계획 1.4 #1).
  const deletableRegularSticker = getDeletableSticker({ panelTab: 'sticker', selectedSticker });
  const deletableCutoutSticker = getDeletableSticker({ panelTab: 'cutout', selectedSticker });
  const isReplacingSelectedSticker = Boolean(deletableRegularSticker && isStickerReplaceMode && onStickerReplace);
  const handledReplaceAutoNonceRef = useRef(0);

  useEffect(() => {
    if (stickerReplaceAutoNonce === 0) {
      handledReplaceAutoNonceRef.current = 0;
    }
    if (!deletableRegularSticker || activeTab !== 'sticker') {
      setIsStickerReplaceMode(false);
      return;
    }
    if (stickerReplaceAutoNonce > 0 && handledReplaceAutoNonceRef.current !== stickerReplaceAutoNonce) {
      handledReplaceAutoNonceRef.current = stickerReplaceAutoNonce;
      setIsStickerReplaceMode(true);
      onConsumeStickerReplaceAuto?.();
    }
  }, [deletableRegularSticker, activeTab, stickerReplaceAutoNonce, onConsumeStickerReplaceAuto]);
  const renderStickerDeleteButton = (targetSticker: { id: string } | undefined) => (
    <div
      className="linear-mt-4"
      style={{ display: 'flex', justifyContent: 'center', paddingRight: PANEL_RIGHT_ROOM }}
    >
      <button
        type="button"
        className="linear-button linear-button--danger"
        onClick={(event) => {
          if (targetSticker && onStickerDelete) {
            clearPendingStickerDeleteFocus();
            if (isKeyboardActivationClick(event)) {
              pendingStickerDeleteFocusIdRef.current = targetSticker.id;
              // 삭제가 차단돼 상태가 바뀌지 않으면 다음 무관한 렌더에서 초점을 뺏지 않도록 즉시 비웁니다.
              stickerDeleteFocusClearTimerRef.current = window.setTimeout(clearPendingStickerDeleteFocus, 0);
            }
            onStickerDelete(targetSticker.id);
          }
        }}
        disabled={!targetSticker}
        style={{
          minHeight: '44px',
          fontSize: '14px',
        }}
      >
        이 스티커 지우기
      </button>
    </div>
  );

  // 틀을 고르기 전 글씨·스티커·내 사진 스티커 3개 메뉴의 공통 빈 상태 안내 카드
  // 홈 화면의 단일 Primary CTA('이 프레임으로 바로 꾸미기')와 중복되지 않도록 Secondary 톤으로 통일합니다.
  const renderNeedsLayoutGuide = (detailLine: string, primaryActionNode?: React.ReactNode) => (
    <div className="atelier-empty-guard">
      <p className="atelier-empty-guard__title">먼저 프레임이나 달력을 골라 주세요</p>
      <p className="atelier-empty-guard__desc">{detailLine}</p>
      <div className="atelier-empty-guard__actions">
        {primaryActionNode !== undefined ? primaryActionNode : (
          onQuickStartFourCut && (
            <button
              type="button"
              className="linear-button linear-button--secondary"
              onClick={onQuickStartFourCut}
              style={{ width: '100%', minHeight: '44px', fontSize: '14px' }}
            >
              4컷 바로 시작
            </button>
          )
        )}
        {onOpenCalendar && (
          <button
            type="button"
            className="linear-button linear-button--secondary"
            onClick={onOpenCalendar}
            style={{ width: '100%', minHeight: '44px', fontSize: '14px' }}
          >
            달력 고르기
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div style={{
      display: 'flex',
      flexDirection: showActionRail ? 'row-reverse' : 'column',
      height: '100%',
      minHeight: 0,
      gap: '16px',
    }}>
      {/* 탭 네비게이션 (아이콘 바) */}
      {showActionRail && (
        <aside
          className="linear-card"
          data-analytics-area="편집 아이콘"
          style={{
            width: '56px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '16px',
            padding: '16px 8px',
            flexShrink: 0,
          }}
        >
          <button
            onClick={() => setActiveTab(activeTab === 'text' ? null : 'text')}
            style={{
              background: activeTab === 'text' ? 'var(--linear-neutral-50)' : 'transparent',
              color: activeTab === 'text' ? 'var(--linear-neutral-600)' : 'var(--linear-secondary-300)',
              border: 'none',
              boxShadow: 'none',
              width: '100%',
              padding: '12px 0',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              cursor: 'pointer',
              borderRadius: '8px',
              transition: 'all 0.2s',
            }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="4 7 4 4 20 4 20 7" />
              <line x1="9" y1="20" x2="15" y2="20" />
              <line x1="12" y1="4" x2="12" y2="20" />
            </svg>
            <span style={{ fontSize: '11px', fontWeight: 'bold', whiteSpace: 'nowrap' }}>글씨</span>
          </button>

          <button
            onClick={() => setActiveTab(activeTab === 'sticker' ? null : 'sticker')}
            style={{
              background: activeTab === 'sticker' ? 'var(--linear-neutral-50)' : 'transparent',
              color: activeTab === 'sticker' ? 'var(--linear-neutral-600)' : 'var(--linear-secondary-300)',
              border: 'none',
              boxShadow: 'none',
              width: '100%',
              padding: '12px 0',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              cursor: 'pointer',
              borderRadius: '8px',
              transition: 'all 0.2s',
            }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <path d="M8 14s1.5 2 4 2 4-2 4-2" />
              <line x1="9" y1="9" x2="9.01" y2="9" />
              <line x1="15" y1="9" x2="15.01" y2="9" />
            </svg>
            <span style={{ fontSize: '11px', fontWeight: 'bold', whiteSpace: 'nowrap' }}>스티커</span>
          </button>

          <div style={{ flex: 1 }} />

          {showExportButton && (
            <button
              className="linear-button linear-button--primary"
              onClick={onExport}
              onTouchStart={() => {/* 모바일 보조 */ }}
              style={{ width: '100%', height: '56px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '4px', padding: 0 }}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span style={{ fontSize: '11px', fontWeight: 'bold', whiteSpace: 'nowrap' }}>저장</span>
            </button>
          )}
        </aside>
      )}

      {/* 펼쳐지는 편집 패널 */}
      {activeTab && (
        <aside
          ref={panelAsideRef}
          aria-label="편집 패널"
          className="linear-card linear-fade-in"
          data-analytics-area="편집 패널"
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--linear-space-2)',
            minHeight: 0,
            overflow: 'hidden',
            paddingRight: 0,
          }}
        >

          {activeTab === 'text' && (
            <div
              className="atelier-text-tab-body"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                flex: 1,
                overflowY: 'auto',
                overflowX: 'hidden',
                minHeight: 0,
                paddingBottom: '8px',
                paddingRight: PANEL_RIGHT_ROOM,
              }}
            >
              {/* 텍스트 내용 작성 파트 */}
              <div>
                {!isMobileSheet && <h2 className="atelier-panel-title">사진에 글씨 쓰기</h2>}
                {!selectedLayout ? (
                  <div className="linear-mt-4">
                    {renderNeedsLayoutGuide(
                      '프레임이나 달력을 고르면 사진 위에 글씨를 바로 넣을 수 있어요.',
                      onQuickStartTextPhoto ? (
                        <>
                          <button
                            type="button"
                            className="linear-button linear-button--secondary"
                            onClick={onQuickStartTextPhoto}
                            style={{ width: '100%', minHeight: '44px', fontSize: '14px' }}
                          >
                            사진에 글씨새기기 바로 시작
                          </button>
                          {onQuickStartFourCut && (
                            <button
                              type="button"
                              className="linear-button linear-button--secondary"
                              onClick={onQuickStartFourCut}
                              style={{ width: '100%', minHeight: '44px', fontSize: '14px' }}
                            >
                              4컷 바로 시작
                            </button>
                          )}
                        </>
                      ) : undefined,
                    )}
                  </div>
                ) : (
                <div className="linear-grid linear-mt-4" style={{ gridTemplateColumns: "1fr", gap: '8px' }}>
                  {selectedText && (
                    <div className="atelier-text-editing-row" role="status">
                      <span className="atelier-chip atelier-chip--bronze">고른 글씨를 바로 고치는 중</span>
                      {onTextDeselect && (
                        <button
                          type="button"
                          className="linear-button linear-button--secondary linear-button--pill atelier-text-done-btn"
                          onClick={onTextDeselect}
                        >
                          선택 끝내기
                        </button>
                      )}
                    </div>
                  )}
                  <label>
                    <p style={{ fontSize: "var(--linear-text-sm)" }}>넣을 글씨를 써 주세요</p>
                    <textarea
                      ref={textInputRef as React.RefObject<HTMLTextAreaElement>}
                      className="linear-input"
                      style={{
                        width: '100%',
                        minHeight: '62px', resize: 'vertical', marginTop: '4px'
                      }}
                      placeholder="예) 너의 100일을 축하해 :)"
                      value={textInput}
                      onChange={(e) => {
                        const newValue = e.target.value;
                        setTextInput(newValue);
                        if (selectedText && onTextUpdate) {
                          onTextUpdate(selectedText.id, { text: newValue });
                        }
                      }}
                    />
                  </label>

                  <div role="group" aria-label="추천 문구" className="linear-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '6px' }}>
                    <label
                      className="linear-flex"
                      data-analytics-label="추천 문구 목록"
                      style={{ gridColumn: '1 / -1', alignItems: 'center', gap: '8px' }}
                    >
                      <p style={{ fontSize: "var(--linear-text-sm)", whiteSpace: 'nowrap' }}>추천 문구</p>
                      <select
                        className="linear-select"
                        aria-label="추천 문구 고르기"
                        data-analytics-label="추천 문구 목록"
                        style={{ flex: 1, minWidth: 0, minHeight: '44px', textOverflow: 'ellipsis', borderColor: 'var(--linear-neutral-300)' }}
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) {
                            handleDescriptionSelect(e.target.value);
                            e.target.value = "";
                          }
                        }}
                      >
                        <option value="" disabled>더 보기</option>
                        {LETTERING_SUGGESTIONS.map((suggestion) => (
                          <option key={suggestion} value={suggestion}>
                            {suggestion}
                          </option>
                        ))}
                      </select>
                    </label>
                    {QUICK_SUGGESTIONS.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        className="linear-button linear-button--secondary"
                        onClick={() => handleDescriptionSelect(suggestion)}
                        style={{
                          minHeight: '44px', padding: '0 4px', fontSize: '14px', lineHeight: 1.2, wordBreak: 'keep-all', textWrap: 'balance'
                        }}
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>

                  <div className="linear-mt-4" style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '6px' }}>
                    {!selectedText && (
                      <button
                        type="button"
                        data-analytics-label="글씨 넣기"
                        className="linear-button linear-button--secondary atelier-accent-action"
                        onClick={handleTextInsert}
                        disabled={!textInput.trim()}
                        style={{
                          fontSize: '14px', height: '44px', width: '100%',
                          padding: '0 4px', whiteSpace: 'nowrap', minWidth: 0
                        }}
                      >
                        글씨 넣기
                      </button>
                    )}
                    {selectedText && (
                      <button
                        type="button"
                        data-analytics-label="글씨 수정 끝"
                        className="linear-button linear-button--secondary atelier-accent-action"
                        onClick={() => {
                          setTextInput('');
                          onTextDeselect?.();
                        }}
                        style={{
                          fontSize: '14px', height: '44px', width: '100%',
                          padding: '0 4px', whiteSpace: 'nowrap', minWidth: 0
                        }}
                      >
                        수정 끝
                      </button>
                    )}
                    {selectedText && (
                      <button
                        type="button"
                        data-analytics-label="새 글씨 하나 더"
                        className="linear-button linear-button--secondary"
                        onClick={handleTextInsert}
                        disabled={!textInput.trim()}
                        style={{
                          fontSize: '14px', height: '44px', width: '100%',
                          padding: '0 4px', whiteSpace: 'nowrap', minWidth: 0
                        }}
                      >
                        + 새 글씨 하나 더
                      </button>
                    )}
                    {selectedText && (
                      <button
                        type="button"
                        data-analytics-label="글씨 지우기"
                        className="linear-button linear-button--danger"
                        onClick={handleTextDelete}
                        style={{
                          fontSize: '14px', height: '44px', width: '100%',
                          padding: '0 4px', whiteSpace: 'nowrap', minWidth: 0
                        }}
                      >
                        글씨 지우기
                      </button>
                    )}
                  </div>
                  {selectedText && textInput.trim() && (
                    <p style={{ margin: 0, fontSize: '12.5px', lineHeight: 1.35, color: 'var(--atelier-muted)' }}>
                      글을 고치면 바로 바뀌고, 다 고쳤으면 [수정 끝]을 눌러 주세요.
                    </p>
                  )}
                  {!textInput.trim() && (
                    <p style={{ margin: 0, fontSize: '14px', color: 'var(--linear-secondary-400)' }}>넣을 글씨를 먼저 써 주세요</p>
                  )}
                  <div role="status">
                    {isTextDeletedNoticeVisible && (
                      <div
                        className="atelier-inline-status atelier-inline-status--success linear-flex"
                        style={{ alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}
                      >
                        <span style={{ fontSize: '14px' }}>글씨를 지웠어요</span>
                        {onUndoTextDelete && (
                          <button
                            ref={undoTextDeleteButtonRef}
                            type="button"
                            className="linear-button linear-button--secondary"
                            onClick={(event) => {
                              // 키보드로 포커스한 '되돌리기'는 안내와 함께 사라지므로, 되살아난 글씨를 이어 고칠 수 있게 글씨 입력 칸으로 포커스를 옮깁니다(UX5-7).
                              // 마우스·터치로 누른 경우는 옮기지 않습니다(휴대폰에서 키보드가 올라오지 않게).
                              const isKeyboardFocused = isKeyboardActivationClick(event);
                              onUndoTextDelete();
                              if (isKeyboardFocused) textInputRef.current?.focus();
                            }}
                            style={{ minHeight: '44px', minWidth: '44px', fontSize: '14px' }}
                          >
                            되돌리기
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                )}
              </div>

              {selectedLayout && (
              <>
              <hr style={{ border: 'none', borderTop: '1px solid var(--atelier-line)', margin: '2px 0' }} />

              {/* 텍스트 스타일 설정 파트 */}
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {/* 폰트 선택 (전체 너비) */}
                <label>
                  <p style={{ fontSize: "var(--linear-text-sm)", marginBottom: "4px" }}>글씨체</p>
                  <div className="linear-flex" style={{ alignItems: 'center' }}>
                    <button
                      ref={fontPickerOpenerRef}
                      type="button"
                      data-analytics-label="글씨체 고르기"
                      className="linear-button linear-button--secondary atelier-font-trigger"
                      onClick={() => !fontsLoading && setFontPickerOpen(true)}
                      disabled={fontsLoading}
                      title={fontsLoading ? '글씨체 불러오는 중' : '글씨체 고르기'}
                      style={{
                        padding: '6px 12px', fontSize: '14px', fontFamily: displayedFontFamily || 'var(--linear-font-family)',
                        width: '100%', justifyContent: 'space-between', gap: '8px',
                      }}
                    >
                      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
                        {fontsLoading ? '로딩 중…' : (displayedFontFamily ? getFontDisplayName(displayedFontFamily) : '선택')}
                      </span>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, color: 'var(--atelier-muted)' }}>
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </button>
                  </div>
                </label>

                {/* 글씨 크기: 숫자를 쳐 넣지 않아도 −/+로 바꿉니다(사진 색 '자세히'와 같은 모양). label로 감싸면 글자를 눌렀을 때 −가 눌리므로 이름은 aria-label로 줍니다. */}
                <div>
                  <p style={{ fontSize: "var(--linear-text-sm)", marginBottom: "4px" }}>글씨 크기</p>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <button
                      type="button"
                      className="linear-button linear-button--secondary"
                      aria-label="글씨 크기 줄이기"
                      disabled={displayedTextSize <= TEXT_SIZE_MIN}
                      {...bindHoldRepeat(
                        'text-size-down',
                        () => handleTextSizeChange(Math.max(TEXT_SIZE_MIN, displayedTextSize - TEXT_SIZE_STEP)),
                        displayedTextSize <= TEXT_SIZE_MIN,
                      )}
                      style={TEXT_SIZE_BUTTON_STYLE}
                    >
                      −
                    </button>
                    <input
                      type="number"
                      className="linear-input linear-input--number"
                      aria-label="글씨 크기"
                      style={{ borderColor: 'var(--linear-neutral-300)', flex: 1, minWidth: 0, minHeight: '44px' }}
                      value={displayedTextSize}
                      onChange={(e) => handleTextSizeChange(Number(e.target.value))}
                      min={TEXT_SIZE_MIN} max={TEXT_SIZE_MAX} placeholder="16"
                    />
                    <button
                      type="button"
                      className="linear-button linear-button--secondary"
                      aria-label="글씨 크기 늘리기"
                      disabled={displayedTextSize >= TEXT_SIZE_MAX}
                      {...bindHoldRepeat(
                        'text-size-up',
                        () => handleTextSizeChange(Math.min(TEXT_SIZE_MAX, displayedTextSize + TEXT_SIZE_STEP)),
                        displayedTextSize >= TEXT_SIZE_MAX,
                      )}
                      style={TEXT_SIZE_BUTTON_STYLE}
                    >
                      +
                    </button>
                  </div>
                </div>

                <div>
                  <p style={{ fontSize: "var(--linear-text-sm)", marginBottom: "4px" }}>글씨 색</p>
                  <div role="group" aria-label="글씨 색" className="editor-text-color-grid">
                    {TEXT_COLOR_SWATCHES.map((swatch) => {
                      const isSelectedColor = displayedFontColor.toLowerCase() === swatch.hex.toLowerCase();
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          className="linear-button linear-button--secondary"
                          aria-label={swatch.label}
                          aria-pressed={isSelectedColor}
                          title={swatch.label}
                          onClick={() => handleFontColorChange(swatch.hex)}
                          style={{
                            width: '100%',
                            minWidth: 0,
                            padding: 0,
                            borderRadius: '8px',
                            backgroundColor: swatch.hex,
                            border: isSelectedColor ? '2px solid var(--atelier-ink)' : '1px solid rgba(34, 29, 25, 0.2)',
                            boxShadow: isSelectedColor ? '0 0 0 2px var(--atelier-focus-ring)' : 'none',
                            color: getReadableMarkColor(swatch.hex),
                            fontSize: '14px',
                            fontWeight: 800,
                            lineHeight: 1,
                          }}
                        >
                          {isSelectedColor ? <span aria-hidden="true">✓</span> : null}
                        </button>
                      );
                    })}
                    {(() => {
                      const isCustomFontColor = !TEXT_COLOR_SWATCHES.some(
                        (swatch) => swatch.hex.toLowerCase() === displayedFontColor.toLowerCase(),
                      );
                      return (
                        <label
                          className={`editor-color-picker-btn${isCustomFontColor ? ' is-custom-active' : ''}`}
                          title="직접 글씨 색 고르기"
                          style={isCustomFontColor ? {
                            backgroundColor: displayedFontColor,
                            borderColor: 'var(--atelier-ink)',
                            boxShadow: '0 0 0 2px var(--atelier-focus-ring)',
                            color: getReadableMarkColor(displayedFontColor),
                          } : undefined}
                        >
                          <input
                            type="color"
                            className="linear-input editor-color-picker-btn__input"
                            aria-label="직접 글씨 색 고르기"
                            title="직접 글씨 색 고르기"
                            value={displayedFontColor}
                            onChange={(e) => handleFontColorChange(e.target.value)}
                          />
                          <span className="editor-color-picker-btn__icon" aria-hidden="true">
                            {isCustomFontColor ? (
                              <span style={{ fontSize: '14px', fontWeight: 800, lineHeight: 1 }}>✓</span>
                            ) : (
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                <circle cx="13.5" cy="6.5" r=".8" fill="currentColor" />
                                <circle cx="17.5" cy="10.5" r=".8" fill="currentColor" />
                                <circle cx="8.5" cy="7.5" r=".8" fill="currentColor" />
                                <circle cx="6.5" cy="12.5" r=".8" fill="currentColor" />
                                <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.5-.75 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c3.31 0 6-2.69 6-6 0-4.96-4.49-9-10-9z" />
                              </svg>
                            )}
                          </span>
                        </label>
                      );
                    })()}
                  </div>
                </div>

                {/* 폰트 스타일 */}
                <div>
                  <p style={{ fontSize: "var(--linear-text-sm)", marginBottom: "4px" }}>글씨 모양</p>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      className="linear-button linear-button--secondary atelier-style-toggle"
                      aria-pressed={displayedIsBold}
                      onClick={handleBoldToggle}
                      style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', whiteSpace: 'nowrap', minWidth: 0, padding: '0 4px' }}
                    >
                      굵게
                    </button>
                    <button
                      type="button"
                      className="linear-button linear-button--secondary atelier-style-toggle"
                      aria-pressed={displayedIsItalic}
                      onClick={handleItalicToggle}
                      style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', whiteSpace: 'nowrap', minWidth: 0, padding: '0 4px' }}
                    >
                      기울임
                    </button>
                    <button
                      type="button"
                      className="linear-button linear-button--secondary atelier-style-toggle"
                      aria-pressed={displayedIsVertical}
                      onClick={handleVerticalToggle}
                      style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', whiteSpace: 'nowrap', minWidth: 0, padding: '0 4px' }}
                    >
                      세로쓰기
                    </button>
                  </div>
                </div>

                {/* 글씨 자세히: 줄 맞춤과 끌기 대안(옮기기·크기·기울이기·각도) */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <button
                    type="button"
                    className="linear-button linear-button--secondary"
                    aria-expanded={isTextDetailOpen}
                    onClick={() => setIsTextDetailOpen((open) => !open)}
                    style={DETAIL_BUTTON_STYLE}
                  >
                    {isTextDetailOpen ? '접기' : '자세히'}
                  </button>
                  {isTextDetailOpen && (
                    <>
                      <div>
                        <p style={{ fontSize: "var(--linear-text-sm)", marginBottom: "var(--linear-space-1)" }}>줄 맞춤</p>
                        <div style={{ display: "flex", gap: "6px" }}>
                          {["left", "center", "right"].map((align) => (
                            <button
                              key={align}
                              type="button"
                              className="linear-button linear-button--secondary atelier-style-toggle"
                              aria-pressed={displayedTextAlign === align}
                              onClick={() => handleTextAlignChange(align as TextAlign)}
                              disabled={!selectedText}
                              aria-label={TEXT_ALIGN_LABELS[align as keyof typeof TEXT_ALIGN_LABELS]}
                              title={TEXT_ALIGN_LABELS[align as keyof typeof TEXT_ALIGN_LABELS]}
                              style={{
                                flex: 1,
                                display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: 0
                              }}
                            >
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                                {align === 'left' && (
                                  <>
                                    <line x1="4" y1="6" x2="20" y2="6" stroke="currentColor" strokeWidth="2" />
                                    <line x1="4" y1="12" x2="14" y2="12" stroke="currentColor" strokeWidth="2" />
                                    <line x1="4" y1="18" x2="18" y2="18" stroke="currentColor" strokeWidth="2" />
                                  </>
                                )}
                                {align === 'center' && (
                                  <>
                                    <line x1="4" y1="6" x2="20" y2="6" stroke="currentColor" strokeWidth="2" />
                                    <line x1="7" y1="12" x2="17" y2="12" stroke="currentColor" strokeWidth="2" />
                                    <line x1="5" y1="18" x2="19" y2="18" stroke="currentColor" strokeWidth="2" />
                                  </>
                                )}
                                {align === 'right' && (
                                  <>
                                    <line x1="4" y1="6" x2="20" y2="6" stroke="currentColor" strokeWidth="2" />
                                    <line x1="10" y1="12" x2="20" y2="12" stroke="currentColor" strokeWidth="2" />
                                    <line x1="6" y1="18" x2="20" y2="18" stroke="currentColor" strokeWidth="2" />
                                  </>
                                )}
                              </svg>
                            </button>
                          ))}
                        </div>
                      </div>
                      <p style={{ margin: 0, fontSize: '14px' }}>글씨 옮기기</p>
                      <div className="atelier-move-grid">
                        {TEXT_MOVE_BUTTONS.map((moveButton) => (
                          <button
                            key={moveButton.label}
                            type="button"
                            className="linear-button linear-button--secondary"
                            disabled={!selectedText}
                            {...bindHoldRepeat(`text-move-${moveButton.label}`, () => moveSelectedTextBy(moveButton.delta), !selectedText)}
                            style={DETAIL_BUTTON_STYLE}
                          >
                            {moveButton.label}
                          </button>
                        ))}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        <button
                          type="button"
                          className="linear-button linear-button--secondary"
                          disabled={!selectedText}
                          {...bindHoldRepeat('text-tilt-left', () => rotateSelectedTextBy(-TEXT_TILT_STEP), !selectedText)}
                          style={DETAIL_BUTTON_STYLE}
                        >
                          왼쪽으로 기울이기
                        </button>
                        <button
                          type="button"
                          className="linear-button linear-button--secondary"
                          disabled={!selectedText}
                          {...bindHoldRepeat('text-tilt-right', () => rotateSelectedTextBy(TEXT_TILT_STEP), !selectedText)}
                          style={DETAIL_BUTTON_STYLE}
                        >
                          오른쪽으로 기울이기
                        </button>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        <button
                          type="button"
                          className="linear-button linear-button--secondary"
                          disabled={!selectedText}
                          {...bindHoldRepeat('text-scale-down', () => scaleSelectedTextBy(1 / KEYBOARD_SCALE_FACTOR), !selectedText)}
                          style={DETAIL_BUTTON_STYLE}
                        >
                          작게 하기
                        </button>
                        <button
                          type="button"
                          className="linear-button linear-button--secondary"
                          disabled={!selectedText}
                          {...bindHoldRepeat('text-scale-up', () => scaleSelectedTextBy(KEYBOARD_SCALE_FACTOR), !selectedText)}
                          style={DETAIL_BUTTON_STYLE}
                        >
                          크게 하기
                        </button>
                      </div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px' }}>
                        글씨 각도(°)
                        <input
                          type="number"
                          className="linear-input"
                          step="1"
                          value={getAngleInputValue({ draft: textAngleDraft, targetId: selectedText?.id ?? null, rotation: selectedText?.rotation ?? 0 })}
                          disabled={!selectedText}
                          onChange={(event) => {
                            if (!selectedText) return;
                            const degrees = getAngleInputDegrees(event.currentTarget.valueAsNumber);
                            setTextAngleDraft({ targetId: selectedText.id, text: degrees === null ? event.currentTarget.value : String(degrees) }); // 보이는 값 = 적용한 값(UP-6)
                            if (degrees === null || !onTextUpdate) return;
                            onTextUpdate(selectedText.id, { rotation: degrees }); // rotateSelectedTextBy와 같이 rotation만 바꿉니다
                          }}
                          onBlur={() => setTextAngleDraft(null)}
                          style={{ width: '88px', fontSize: '14px' }}
                        />
                      </label>
                    </>
                  )}
                </div>
              </div>
              </>
              )}
            </div>
          )}

          {activeTab === 'sticker' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--linear-space-2)', flex: 1, minHeight: 0 }}>
              {/* 낮은 가로·모바일 시트에서는 시트 제목과 겹치는 제목을 빼서 스티커를 한 줄이라도 더 보입니다 */}
              {!isShortLandscape && !isMobileSheet && <h2 className="atelier-panel-title">스티커 선택</h2>}
              {!selectedLayout ? (
                <div className="atelier-empty-guard-wrap">
                  {renderNeedsLayoutGuide('프레임이나 달력을 고른 뒤 스티커를 누르면 바로 붙어요.')}
                </div>
              ) : (
                <>
                  <p style={{ fontSize: 'var(--linear-text-sm)', color: 'var(--linear-secondary-400)' }}>
                    {isReplacingSelectedSticker ? '다른 스티커를 누르면 고른 스티커가 바로 바뀌어요' : '스티커를 누르면 사진에 붙어요'}
                  </p>
                  {/* 스티커 종류: 한 번 더 들어가지 않고 위 탭으로 바꿉니다 */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', paddingRight: PANEL_RIGHT_ROOM, flexShrink: 0 }}>
                    <div role="group" aria-label="스티커 종류" style={{ display: 'flex', gap: '6px' }}>
                      {STICKER_CATEGORIES.map((category) => {
                        const isCategorySelected = category.id === selectedStickerCategory;
                        return (
                          <button
                            key={category.id}
                            ref={isCategorySelected ? activeStickerCategoryButtonRef : undefined}
                            type="button"
                            className="linear-button linear-button--secondary"
                            aria-pressed={isCategorySelected}
                            aria-label={category.label}
                            onClick={() => setSelectedStickerCategory(category.id)}
                            style={{ flex: 1, minWidth: 0, minHeight: '44px', padding: '0 4px', fontSize: '14px', whiteSpace: 'nowrap' }}
                          >
                            {category.tabLabel}
                          </button>
                        );
                      })}
                    </div>
                    {deletableRegularSticker && onStickerReplace && (
                      <button
                        type="button"
                        data-analytics-label="고른 스티커 바꾸기"
                        className="linear-button linear-button--secondary atelier-accent-action"
                        aria-pressed={isReplacingSelectedSticker}
                        onClick={() => {
                          if (isStickerReplaceMode) {
                            onStickerReplaceCancel?.();
                            setIsStickerReplaceMode(false);
                            return;
                          }
                          setIsStickerReplaceMode(true);
                        }}
                        style={{ width: '100%', minHeight: '44px', padding: '0 8px', fontSize: '14px', whiteSpace: 'nowrap' }}
                      >
                        {isReplacingSelectedSticker ? <span aria-hidden="true">✓ </span> : null}
                        고른 스티커 바꾸기
                      </button>
                    )}
                  </div>
                  <div
                    style={{
                      ...stickerScrollAreaStyle,
                      display: "grid",
                      gridTemplateColumns: "repeat(3, 1fr)",
                      gap: "8px",
                      alignContent: "start",
                    }}
                  >
                    {selectedStickerCategoryItem.stickers
                      .filter((slot) => (stickerPreviewIndexes[slot.key] ?? 0) < slot.candidates.length)
                      .map((slot) => {
                      const currentIndex = stickerPreviewIndexes[slot.key] ?? 0;
                      const previewSrc = slot.candidates[currentIndex];
                      const isReady = currentIndex < slot.candidates.length && Boolean(previewSrc);
                      const isInsertable = isReady && loadedStickerPreviews[slot.key] === true;

                      return (
                        <button
                          key={slot.key}
                          className="atelier-sticker-btn"
                          onClick={(event) => {
                            if (!isInsertable || !previewSrc) return;
                            if (isReplacingSelectedSticker && deletableRegularSticker && onStickerReplace) {
                              onStickerReplace(deletableRegularSticker.id, previewSrc);
                              return;
                            }
                            if (onStickerInsert) {
                              onStickerInsert(previewSrc, event.currentTarget.matches(':focus-visible'));
                            }
                          }}
                          draggable={isInsertable}
                          onDragStart={(event) => event.dataTransfer.setData(STICKER_DRAG_TYPE, slot.key)}
                          disabled={!isInsertable}
                          style={{
                            cursor: isInsertable ? 'pointer' : 'not-allowed',
                            opacity: isInsertable ? 1 : 0.5,
                          }}
                        >
                          {!isReady ? null : (
                            <img
                              src={previewSrc}
                              alt={getStickerAltText(selectedStickerCategoryItem.label, getStickerSlotNumber(slot.key) - 1)}
                              loading="lazy"
                              draggable={false} // 그림 파일이 아니라 버튼이 스티커 이름을 담아 끌립니다
                              onLoad={() => handleStickerPreviewLoad(slot.key)}
                              onError={() => handleStickerPreviewError(slot.key, slot.candidates.length)}
                              style={{
                                width: '100%',
                                height: '100%',
                                objectFit: 'contain'
                              }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {deletableRegularSticker && renderStickerDeleteButton(deletableRegularSticker)}
                </>
              )}
            </div>
          )}

          {activeTab === 'cutout' && cutoutSection && PHOTO_EDIT_FEATURES.cutout && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--linear-space-2)', flex: 1, minHeight: 0, overflowY: 'auto', paddingRight: PANEL_RIGHT_ROOM }}>
              {/* 낮은 가로·모바일 시트에서는 시트 제목과 겹치는 제목을 빼서 사진을 스크롤 없이 보입니다 */}
              {!isShortLandscape && !isMobileSheet && <h2 className="atelier-panel-title">{CUTOUT_COPY.sectionTitle}</h2>}
              {cutoutSection.images.length === 0 ? (
                <>
                  {!cutoutSection.photoAdd ? (
                    renderNeedsLayoutGuide(
                      '프레임이나 달력을 고르고 사진을 넣으면 사람만 오려 스티커로 붙일 수 있어요.',
                      cutoutSection.onPickFrame ? (
                        <>
                          {!cutoutSection.photoAdd && cutoutSection.onPickFrame && (
                            <button
                              type="button"
                              className="linear-button linear-button--secondary"
                              onClick={cutoutSection.onPickFrame}
                              style={{ width: '100%', minHeight: '44px', fontSize: '14px', flexShrink: 0 }}
                            >
                              {CUTOUT_COPY.pickFrame}
                            </button>
                          )}
                        </>
                      ) : undefined,
                    )
                  ) : (
                    <>
                      <p style={{ fontSize: 'var(--linear-text-sm)' }}>{CUTOUT_COPY.noPhoto}</p>
                      {cutoutSection.photoAdd.failedLines && (
                        <div role="alert" className="atelier-inline-status atelier-inline-status--error" style={{ flexShrink: 0 }}>
                          {cutoutSection.photoAdd.failedLines.map((line) => <p key={line} style={{ margin: 0, fontSize: '14px' }}>{line}</p>)}
                        </div>
                      )}
                      <button
                        type="button"
                        className="linear-button linear-button--secondary atelier-accent-action"
                        onClick={handleCutoutPhotoRequest}
                        style={{ minHeight: '44px', flexShrink: 0 }}
                      >
                        {CUTOUT_COPY.addPhoto}
                      </button>
                      <input
                        ref={cutoutPhotoInputRef}
                        type="file"
                        accept="image/*"
                        style={{ display: 'none' }}
                        onChange={handleCutoutPhotoFile}
                      />
                    </>
                  )}
                </>
              ) : (
                <div style={{ display: 'flex', flexDirection: isShortLandscape ? 'row' : 'column', gap: isShortLandscape ? 'var(--linear-space-4)' : 'var(--linear-space-3)' }}>
                  {cutoutSection.showSubjectChoice && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--linear-space-2)', flexShrink: 0 }}>
                      <h3>① {CUTOUT_COPY.stepSubject}</h3>
                      <div role="group" aria-label={CUTOUT_COPY.subjectGroup} style={{ display: 'flex', gap: 'var(--linear-space-2)' }}>
                        {([
                          { subject: 'person', label: CUTOUT_COPY.subjectPerson },
                          { subject: 'thing', label: CUTOUT_COPY.subjectThing },
                        ] as const).map((option) => (
                          <button
                            key={option.subject}
                            type="button"
                            className="linear-button linear-button--secondary"
                            aria-pressed={cutoutSection.subject === option.subject}
                            onClick={() => cutoutSection.onSubjectChange(option.subject)}
                            style={{ flex: '1 1 auto', minHeight: '44px', fontSize: '14px', whiteSpace: 'nowrap' }}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                      <p style={{ fontSize: 'var(--linear-text-sm)' }}>
                        {cutoutSection.subject === 'thing' ? CUTOUT_COPY.tipThing : CUTOUT_COPY.tipPerson}
                      </p>
                    </div>
                  )}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--linear-space-2)', flex: isShortLandscape ? 1 : undefined, minWidth: 0 }}>
                    <h3>{cutoutSection.showSubjectChoice ? '② ' : ''}{CUTOUT_COPY.stepPhoto}</h3>
                    {/* [오리기]가 넣은 사진을 잘라 낸다고 읽히지 않게 알립니다 */}
                    <p style={{ fontSize: 'var(--linear-text-sm)' }}>{CUTOUT_COPY.keepsPhoto}</p>
                    {cutoutSection.errorMessage && (
                      <p className="linear-status--warning">{cutoutSection.errorMessage}</p>
                    )}
                    <div ref={cutoutPhotoGridRef} style={{ display: 'grid', gridTemplateColumns: `repeat(${isShortLandscape ? 4 : 2}, minmax(0, 1fr))`, gap: 'var(--linear-space-2)' }}>
                      {cutoutSection.images.map((image, index) => (
                        <button
                          key={image.id}
                          type="button"
                          className="linear-button linear-button--secondary atelier-cutout-photo-card"
                          aria-label={`${index + 1}번째 사진으로 내 사진 스티커 만들기`}
                          data-cutout-image-id={image.id}
                          onClick={() => cutoutSection.onCreate(image.id)}
                          style={{ flexDirection: 'column', alignItems: 'stretch', padding: 0, minWidth: 0, overflow: 'hidden', borderRadius: '12px', gap: 0 }}
                        >
                          <img
                            src={image.url}
                            alt=""
                            draggable={false} // 끌다가 캔버스에 놓으면 칸 사진이 바뀌는 일을 막습니다
                            style={{ display: 'block', width: '100%', aspectRatio: '1', objectFit: 'cover' }}
                          />
                          <span
                            className="linear-button linear-button--primary"
                            style={{ minHeight: '32px', border: 'none', borderRadius: 0, boxShadow: 'none', transform: 'none' }}
                          >
                            {CUTOUT_COPY.cut}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              {deletableCutoutSticker && renderStickerDeleteButton(deletableCutoutSticker)}
            </div>
          )}

          {/* 폰트 선택 모달 */}
          {isFontPickerOpen && typeof document !== 'undefined' && createPortal(
            <div
              ref={fontPickerBackdropRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="font-picker-title"
              className="linear-fade-in"
              style={{
                position: 'fixed',
                inset: 0,
                background: 'var(--linear-backdrop)',
                backdropFilter: 'blur(6px)',
                WebkitBackdropFilter: 'blur(6px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '16px',
                zIndex: 9999
              }}
              onClick={() => setFontPickerOpen(false)}
            >
              <div
                ref={fontPickerCardRef}
                className="linear-card"
                tabIndex={-1}
                onKeyDown={handleFontPickerKeyDown}
                style={{
                  width: 'min(760px, 92vw)',
                  height: '78vh',
                  display: 'flex',
                  flexDirection: 'column',
                  overflow: 'hidden',
                  boxShadow: 'var(--shadow-lg)',
                  borderRadius: '20px',
                  border: '0',
                  padding: '20px'
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="linear-flex" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <h2 id="font-picker-title">글씨체</h2>
                    <div style={{ marginTop: '3px', fontSize: '13px', color: 'var(--atelier-muted)' }}>
                      글씨체를 누르면 바로 바뀌어요
                    </div>
                  </div>
                  <button
                    type="button"
                    className="linear-button linear-button--secondary"
                    onClick={() => setFontPickerOpen(false)}
                    style={{
                      fontSize: '14px',
                      minHeight: '44px',
                      minWidth: '44px'
                    }}
                  >
                    닫기
                  </button>
                </div>
                <div
                  role="listbox"
                  aria-label="글씨체 목록"
                  style={{
                    marginTop: '14px',
                    flex: 1,
                    overflowY: 'auto',
                    border: '1px solid var(--atelier-line)',
                    borderRadius: '12px',
                    backgroundColor: 'var(--atelier-bg)'
                  }}
                >
                  {visibleFonts.map((font) => {
                    const isSelectedFont = font.name === displayedFontFamily;
                    const isPopularFont = POPULAR_FONT_NAMES.includes(font.name.normalize('NFC'));
                    return (
                    <button
                      key={font.name}
                      type="button"
                      role="option"
                      data-analytics-label={`글씨체: ${font.displayName}`}
                      aria-selected={isSelectedFont}
                      className={`linear-button linear-button--secondary atelier-font-option${isSelectedFont ? ' is-selected' : ''}`}
                      onClick={() => {
                        handleFontFamilyChange(font.name);
                        setFontPickerOpen(false);
                      }}
                      title={`${font.displayName}`}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '8px' }}>
                        <span
                          style={{
                            fontFamily: font.name,
                            fontSize: '16px',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            flex: 1,
                            textAlign: 'left'
                          }}
                        >
                          {fontPreviewText}
                        </span>
                        <span
                          style={{
                            color: isSelectedFont ? 'var(--atelier-bronze-text)' : 'var(--atelier-muted)',
                            fontSize: '12px',
                            fontWeight: isSelectedFont ? 700 : 500,
                            fontFamily: 'var(--linear-font-family)',
                            marginLeft: '8px',
                            flexShrink: 0,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                          }}
                        >
                          {isPopularFont && (
                            <span className="atelier-chip atelier-chip--bronze" style={{ padding: '2px 7px', fontSize: '11px' }}>
                              인기
                            </span>
                          )}
                          {isSelectedFont ? <span aria-hidden="true">✓</span> : null}
                          {font.displayName}
                        </span>
                      </div>
                    </button>
                    );
                  })}
                  {fonts.length === 0 && (
                    <div style={{ padding: '12px', color: 'var(--linear-secondary-400)', fontSize: '14px' }}>
                      글씨체를 불러오지 못했어요. 직원을 불러 주세요.
                    </div>
                  )}
                </div>
              </div>
            </div>,
            document.body
          )}
        </aside>
      )}
    </div>
  );
};
