import React, { useState, useRef, useEffect, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { useFonts } from "../hooks/useFonts";
import { STICKER_CATEGORIES } from "./stickerCatalog";
import { getDefaultTextPosition } from "./defaultTextPosition";
import type { EditorLayout } from "../types/editorLayout";
import { DEFAULT_FONT } from "../utils/fontLoader";
import { CUTOUT_COPY } from "../photo/cutoutCopy";
import { getStickerAltText } from "../state/editorLabels";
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
const DETAIL_BUTTON_STYLE = { minHeight: '32px', fontSize: '14px', padding: '0 8px' } as const;

// 폰트 목록이 오기 전에 넣은 글씨도 실제 폰트 이름을 갖게 한다.
// 빈 이름이면 캔버스가 글꼴 지정을 무시해 글씨 크기를 바꿔도 글자가 커지지 않는다.
const DEFAULT_FONT_FAMILY = DEFAULT_FONT.name;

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
  isTextDeletedNoticeVisible?: boolean;
  onUndoTextDelete?: () => void;
  onStickerInsert?: (src: string) => void;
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
    onPreload: () => void;
    subject: CutoutSubject;
    showSubjectChoice: boolean;
    onSubjectChange: (subject: CutoutSubject) => void;
  };
  forcedTab?: EditorPanelTab | null;
  isShortLandscape?: boolean; // 낮은 가로 화면의 시트: 세로로 쌓지 않고 나란히 놓습니다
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
  isTextDeletedNoticeVisible = false,
  onUndoTextDelete,
  onStickerInsert,
  onStickerDelete,
  onExport,
  cutoutSection,
  forcedTab,
  isShortLandscape = false,
  showActionRail = true,
  showExportButton = true,
  isSaving = false,
}) => {
  const [activeTab, setActiveTab] = useState<EditorPanelTab | null>(forcedTab ?? null);
  const [selectedStickerCategory, setSelectedStickerCategory] = useState<string | null>(null);
  const [isTextDetailOpen, setIsTextDetailOpen] = useState(false); // 글씨 '자세히'는 기본으로 접어 둡니다
  const [textAngleDraft, setTextAngleDraft] = useState<AngleDraft | null>(null); // 각도 칸에 쓰는 중인 글자(스티커와 같은 까닭). 글씨 ID에 묶어 다른 글씨가 선택되면 버립니다(UX5-6)
  const [categoryPreviewIndexes, setCategoryPreviewIndexes] = useState<Record<string, number>>({});
  const [loadedCategoryPreviews, setLoadedCategoryPreviews] = useState<Record<string, boolean>>({});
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
  const textInputRef = useRef<HTMLTextAreaElement>(null);
  const undoTextDeleteButtonRef = useRef<HTMLButtonElement>(null); // 글씨 지우기 안내의 '되돌리기'(키보드로 지운 뒤 포커스를 받음)
  const isTextDeleteFocusRequestedRef = useRef(false); // 키보드로 '글씨 지우기'를 눌렀다는 포커스 요청. 삭제가 반영된 뒤 한 번 쓰고 비웁니다.

  // 삭제가 반영된 직후(그려진 뒤, 화면에 나타나기 전)에 요청을 한 번 씁니다. 되돌리기 버튼은 이 그리기에서 새로 생깁니다(UX6-3).
  useLayoutEffect(() => {
    if (!isTextDeleteFocusRequestedRef.current) return;
    isTextDeleteFocusRequestedRef.current = false;
    const focusTarget = getTextDeleteFocusTarget({ isKeyboardFocused: true, hasUndoButton: undoTextDeleteButtonRef.current !== null });
    if (focusTarget === 'undo') undoTextDeleteButtonRef.current?.focus();
    if (focusTarget === 'text-input') textInputRef.current?.focus();
  });

  // 동적 폰트 로딩
  const { fonts, isLoading: fontsLoading } = useFonts();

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
      isCutoutPhotoFocusPendingRef.current = true; // 고르지 않고 닫으면 표시하지 않아 나중에 캔버스에서 넣은 사진에 포커스가 튀지 않습니다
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

  const handleCategoryPreviewError = (categoryId: string, candidateCount: number) => {
    setCategoryPreviewIndexes((prev) => {
      const currentIndex = prev[categoryId] ?? 0;

      if (currentIndex >= candidateCount) {
        return prev;
      }

      return {
        ...prev,
        [categoryId]: currentIndex + 1,
      };
    });
    setLoadedCategoryPreviews((prev) => ({
      ...prev,
      [categoryId]: false,
    }));
  };

  const handleCategoryPreviewLoad = (categoryId: string) => {
    setLoadedCategoryPreviews((prev) => ({
      ...prev,
      [categoryId]: true,
    }));
  };

  const handleStickerPreviewLoad = (slotKey: string) => {
    setLoadedStickerPreviews((prev) => ({
      ...prev,
      [slotKey]: true,
    }));
  };

  const handleDescriptionSelect = (value: string) => {
    if (textInputRef.current) {
      setTextInput(value);
      textInputRef.current.value = value;
      textInputRef.current.focus();
    }
  };

  const handleTextInsert = () => {
    if (!textInput.trim()) return;

    // 고른 틀별 위치 설정
    const { x, y } = getDefaultTextPosition(selectedLayout ?? null);

    // 항상 새 텍스트 삽입
    onTextInsert?.({
      text: textInput,
      fontSize: textSize,
      fontFamily,
      fontColor,
      isBold,
      isItalic,
      isVertical,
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
    // 지운 글씨는 선택에서 빠져 이 버튼이 잠기고 포커스가 body로 사라집니다. 키보드로 눌렀을 때만 포커스를 옮깁니다(UX5-7과 같은 규칙).
    // 마우스·터치는 요청을 남기지 않습니다(휴대폰 키보드가 올라오지 않게). 키보드면 요청을 남기고 위 효과가 삭제 반영 뒤에 포커스를 줍니다.
    isTextDeleteFocusRequestedRef.current = event.currentTarget.matches(':focus-visible');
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

  const textDetailButtonStyle = { ...DETAIL_BUTTON_STYLE, opacity: selectedText ? 1 : 0.5 };

  const stickerScrollAreaStyle: React.CSSProperties = {
    overflowY: 'auto',
    flex: 1,
    minHeight: 0,
    marginTop: '10px',
    paddingTop: '2px',
    paddingLeft: '2px',
    paddingRight: 'var(--linear-space-3)',
    marginLeft: '-2px',
  };

  // '이 스티커 지우기'(설계 5.4). '스티커' 탭과 '내 사진 스티커' 탭이 함께 씁니다. 각 탭은 그 종류의 스티커만 넘깁니다(계획 1.4 #1).
  const deletableCutoutSticker = getDeletableSticker({ panelTab: 'cutout', selectedSticker });
  const renderStickerDeleteButton = (targetSticker: { id: string } | undefined) => (
    <div
      className="linear-mt-4"
      style={{ display: 'flex', justifyContent: 'center', paddingRight: 'var(--linear-space-3)' }}
    >
      <button
        type="button"
        className="linear-button linear-button--secondary"
        onClick={() => {
          if (targetSticker && onStickerDelete) onStickerDelete(targetSticker.id);
        }}
        disabled={!targetSticker}
        style={{
          opacity: targetSticker ? 1 : 0.5,
          borderColor: 'var(--linear-neutral-500)',
          color: 'var(--linear-neutral-50)',
          minHeight: '44px',
          fontSize: '14px'
        }}
      >
        이 스티커 지우기
      </button>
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
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--linear-space-2)',
                flex: 1,
                overflowY: 'auto',
                overflowX: 'hidden',
                minHeight: 0,
                paddingBottom: '16px',
                paddingRight: 'var(--linear-space-3)',
              }}
            >
              {/* 텍스트 내용 작성 파트 */}
              <div>
                <h3>사진에 글씨 쓰기</h3>
                <div className="linear-grid linear-mt-4" style={{ gridTemplateColumns: "1fr" }}>
                  <label>
                    <p style={{ fontSize: "var(--linear-text-sm)" }}>넣을 글씨를 써 주세요</p>
                    <textarea
                      ref={textInputRef as React.RefObject<HTMLTextAreaElement>}
                      className="linear-input"
                      style={{
                        width: '100%', borderColor: 'var(--linear-neutral-300)',
                        minHeight: '100px', resize: 'vertical', marginTop: 'var(--linear-space-1)'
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

                  <label>
                    <p style={{ fontSize: "var(--linear-text-sm)" }}>추천 문구</p>
                    <select
                      className="linear-select"
                      style={{ width: '100%', textOverflow: 'ellipsis', borderColor: 'var(--linear-neutral-300)', marginTop: 'var(--linear-space-1)' }}
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) {
                          handleDescriptionSelect(e.target.value);
                          e.target.value = "";
                        }
                      }}
                    >
                      <option value="" disabled>눌러서 추천 문구 고르기</option>
                      {LETTERING_SUGGESTIONS.map((suggestion) => (
                        <option key={suggestion} value={suggestion}>
                          {suggestion}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="linear-flex linear-mt-4" style={{ gap: '6px' }}>
                    <button
                      type="button"
                      className="linear-button linear-button--secondary"
                      onClick={handleTextDelete}
                      disabled={!selectedText}
                      style={{
                        opacity: selectedText ? 1 : 0.5, cursor: selectedText ? 'pointer' : 'not-allowed',
                        fontSize: '14px', height: '48px', border: 'var(--border-width) solid var(--linear-neutral-500)', flex: 1
                      }}
                    >
                      글씨 지우기
                    </button>
                    <button
                      type="button"
                      className="linear-button linear-button--primary"
                      onClick={handleTextInsert}
                      disabled={!textInput.trim()}
                      style={{
                        opacity: textInput.trim() ? 1 : 0.5, cursor: textInput.trim() ? 'pointer' : 'not-allowed',
                        fontSize: '14px', height: '48px', border: 'var(--border-width) solid var(--linear-neutral-500)', flex: 1
                      }}
                    >
                      글씨 넣기
                    </button>
                  </div>
                  {!textInput.trim() && (
                    <p style={{ margin: 0, fontSize: '14px', color: 'var(--linear-secondary-400)' }}>넣을 글씨를 먼저 써 주세요</p>
                  )}
                  <div role="status">
                    {isTextDeletedNoticeVisible && (
                      <div
                        className="linear-status--success linear-flex"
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
                              const isKeyboardFocused = event.currentTarget.matches(':focus-visible');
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
              </div>

              <hr style={{ border: 'none', borderTop: 'var(--border-width) solid var(--linear-neutral-500)', margin: 'var(--linear-space-2) 0' }} />

              {/* 텍스트 스타일 설정 파트 */}
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--linear-space-3)" }}>
                {/* 폰트 선택 (전체 너비) */}
                <label>
                  <p style={{ fontSize: "var(--linear-text-sm)", marginBottom: "var(--linear-space-1)" }}>글씨체</p>
                  <div className="linear-flex" style={{ alignItems: 'center' }}>
                    <button
                      ref={fontPickerOpenerRef}
                      type="button"
                      data-analytics-label="글씨체 고르기"
                      className="linear-button linear-button--secondary"
                      onClick={() => !fontsLoading && setFontPickerOpen(true)}
                      disabled={fontsLoading}
                      title={fontsLoading ? '글씨체 불러오는 중' : '글씨체 고르기'}
                      style={{
                        border: 'var(--border-width) solid var(--linear-neutral-500)',
                        padding: '6px 10px', fontSize: '14px', fontFamily: displayedFontFamily || 'var(--linear-font-family)',
                        width: '100%',
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                      }}
                    >
                      {fontsLoading ? '로딩 중…' : (displayedFontFamily || '선택')}
                    </button>
                  </div>
                </label>

                {/* 크기 및 색상 (1fr 1fr) */}
                <div className="linear-grid" style={{ gridTemplateColumns: "1fr 1fr", gap: "var(--linear-space-2)" }}>
                  <label>
                    <p style={{ fontSize: "var(--linear-text-sm)", marginBottom: "var(--linear-space-1)" }}>글씨 크기</p>
                    <input
                      type="number"
                      className="linear-input"
                      style={{ borderColor: 'var(--linear-neutral-300)', width: '100%' }}
                      value={displayedTextSize}
                      onChange={(e) => handleTextSizeChange(Number(e.target.value))}
                      min="1" max="99" placeholder="16"
                    />
                  </label>

                  <label>
                    <p style={{ fontSize: "var(--linear-text-sm)", marginBottom: "var(--linear-space-1)" }}>글씨 색</p>
                    <input
                      type="color"
                      className="linear-input"
                      style={{ borderColor: 'var(--linear-neutral-300)', width: '100%', height: '36px', padding: '2px' }}
                      value={displayedFontColor}
                      onChange={(e) => handleFontColorChange(e.target.value)}
                    />
                  </label>
                </div>

                {/* 폰트 스타일 */}
                <div>
                  <p style={{ fontSize: "var(--linear-text-sm)", marginBottom: "var(--linear-space-1)" }}>글씨 모양</p>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      className={`linear-button ${displayedIsBold ? 'linear-button--primary' : 'linear-button--secondary'}`}
                      onClick={handleBoldToggle}
                      style={{ flex: 1, height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', whiteSpace: 'nowrap', minWidth: 0, padding: '0 4px' }}
                    >
                      굵게
                    </button>
                    <button
                      type="button"
                      className={`linear-button ${displayedIsItalic ? 'linear-button--primary' : 'linear-button--secondary'}`}
                      onClick={handleItalicToggle}
                      style={{ flex: 1, height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', whiteSpace: 'nowrap', minWidth: 0, padding: '0 4px' }}
                    >
                      기울임
                    </button>
                    <button
                      type="button"
                      className={`linear-button ${displayedIsVertical ? 'linear-button--primary' : 'linear-button--secondary'}`}
                      onClick={handleVerticalToggle}
                      style={{ flex: 1, height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', whiteSpace: 'nowrap', minWidth: 0, padding: '0 4px' }}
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
                              className={`linear-button ${displayedTextAlign === align ? "linear-button--primary" : "linear-button--secondary"}`}
                              onClick={() => handleTextAlignChange(align as TextAlign)}
                              disabled={!selectedText}
                              aria-label={TEXT_ALIGN_LABELS[align as keyof typeof TEXT_ALIGN_LABELS]}
                              title={TEXT_ALIGN_LABELS[align as keyof typeof TEXT_ALIGN_LABELS]}
                              style={{
                                flex: 1, height: "36px", border: "var(--border-width) solid var(--linear-neutral-500)",
                                opacity: selectedText ? 1 : 0.5, cursor: selectedText ? "pointer" : "not-allowed",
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
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {TEXT_MOVE_BUTTONS.map((moveButton) => (
                          <button
                            key={moveButton.label}
                            type="button"
                            className="linear-button linear-button--secondary"
                            onClick={() => moveSelectedTextBy(moveButton.delta)}
                            disabled={!selectedText}
                            style={textDetailButtonStyle}
                          >
                            {moveButton.label}
                          </button>
                        ))}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        <button type="button" className="linear-button linear-button--secondary" onClick={() => rotateSelectedTextBy(-TEXT_TILT_STEP)} disabled={!selectedText} style={textDetailButtonStyle}>
                          왼쪽으로 기울이기
                        </button>
                        <button type="button" className="linear-button linear-button--secondary" onClick={() => rotateSelectedTextBy(TEXT_TILT_STEP)} disabled={!selectedText} style={textDetailButtonStyle}>
                          오른쪽으로 기울이기
                        </button>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        <button type="button" className="linear-button linear-button--secondary" onClick={() => scaleSelectedTextBy(1 / KEYBOARD_SCALE_FACTOR)} disabled={!selectedText} style={textDetailButtonStyle}>
                          작게 하기
                        </button>
                        <button type="button" className="linear-button linear-button--secondary" onClick={() => scaleSelectedTextBy(KEYBOARD_SCALE_FACTOR)} disabled={!selectedText} style={textDetailButtonStyle}>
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
                          style={{ width: '88px', minHeight: '32px', fontSize: '14px' }}
                        />
                      </label>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'sticker' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--linear-space-2)', flex: 1, minHeight: 0 }}>
              {!selectedStickerCategory ? (
                <>
                  <h3>스티커 선택</h3>
                  <p style={{ fontSize: 'var(--linear-text-sm)', color: 'var(--linear-secondary-400)' }}>
                    스티커를 누르면 사진에 붙어요
                  </p>
                  <div
                    style={{
                      ...stickerScrollAreaStyle,
                      display: "grid",
                      gridTemplateColumns: "repeat(2, 1fr)",
                      gap: "12px",
                      alignContent: "start",
                    }}
                  >
                    {STICKER_CATEGORIES.map((category) => {
                      const currentIndex = categoryPreviewIndexes[category.id] ?? 0;
                      const previewSrc = category.previewCandidates[currentIndex];
                      const isReady = currentIndex < category.previewCandidates.length && Boolean(previewSrc);

                      return (
                        <button
                          key={category.id}
                          type="button"
                          className="linear-button"
                          onClick={() => setSelectedStickerCategory(category.id)}
                          style={{
                            borderColor: 'var(--linear-neutral-400)',
                            flexDirection: 'column',
                            alignItems: 'stretch',
                            justifyContent: 'flex-start',
                            backgroundColor: 'var(--linear-neutral-600)',
                            textTransform: 'none',
                            width: '100%',
                            padding: '0',
                            height: 'auto',
                          }}
                        >
                          <div className={`frame-gallery-image-container ${loadedCategoryPreviews[category.id] ? 'loaded' : 'loading'}`} style={{
                            aspectRatio: '1',
                            borderBottomColor: 'var(--linear-neutral-400)'
                          }}>
                            {isReady ? (
                              <img
                                src={previewSrc}
                                alt={category.label}
                                loading="lazy"
                                onLoad={() => handleCategoryPreviewLoad(category.id)}
                                onError={() => handleCategoryPreviewError(category.id, category.previewCandidates.length)}
                              />
                            ) : null}
                          </div>
                          <div className="frame-gallery-label" style={{ padding: '8px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <span className="label-text" style={{ fontSize: '14px', fontWeight: 'bold', color: 'var(--linear-neutral-50)' }}>
                              {category.label}
                            </span>
                            <span className="label-desc" style={{ fontSize: '12px', color: 'var(--linear-secondary-300)' }}>
                              {category.description}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <button
                      type="button"
                      className="linear-button linear-button--primary"
                      onClick={() => setSelectedStickerCategory(null)}
                      style={{
                        padding: '8px 16px',
                        fontSize: '14px',
                        fontWeight: 'bold',
                        border: 'var(--border-width) solid var(--linear-neutral-500)'
                      }}
                    >
                      ← 스티커 종류
                    </button>
                    <h3 style={{ margin: 0, fontSize: '16px', flex: 1, color: 'var(--linear-neutral-50)' }}>
                      {STICKER_CATEGORIES.find(c => c.id === selectedStickerCategory)?.label}
                    </h3>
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
                    {STICKER_CATEGORIES.find(c => c.id === selectedStickerCategory)?.stickers
                      .filter((slot) => (stickerPreviewIndexes[slot.key] ?? 0) < slot.candidates.length)
                      .map((slot, stickerIndex) => {
                      const currentIndex = stickerPreviewIndexes[slot.key] ?? 0;
                      const previewSrc = slot.candidates[currentIndex];
                      const isReady = currentIndex < slot.candidates.length && Boolean(previewSrc);
                      const isInsertable = isReady && loadedStickerPreviews[slot.key] === true;

                      return (
                        <button
                          key={slot.key}
                          onClick={() => {
                            if (isInsertable && previewSrc && onStickerInsert) {
                              onStickerInsert(previewSrc);
                            }
                          }}
                          onDragStart={(event) => {
                            if (!isInsertable || !previewSrc) {
                              event.preventDefault();
                              return;
                            }
                            event.dataTransfer.setData(STICKER_DRAG_TYPE, previewSrc); // 캔버스에 놓으면 이 주소로 붙입니다
                          }}
                          disabled={!isInsertable}
                          style={{
                            aspectRatio: '1',
                            border: 'none',
                            background: 'transparent',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: isInsertable ? 'pointer' : 'not-allowed',
                            padding: '0',
                            opacity: isInsertable ? 1 : 0.5,
                          }}
                        >
                          {!isReady ? null : (
                            <img
                              src={previewSrc}
                              alt={getStickerAltText(STICKER_CATEGORIES.find(c => c.id === selectedStickerCategory)?.label ?? '', stickerIndex)}
                              loading="lazy"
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
                </>
              )}

              {renderStickerDeleteButton(getDeletableSticker({ panelTab: 'sticker', selectedSticker }))}
            </div>
          )}

          {activeTab === 'cutout' && cutoutSection && PHOTO_EDIT_FEATURES.cutout && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--linear-space-2)', flex: 1, minHeight: 0, overflowY: 'auto', paddingRight: 'var(--linear-space-3)' }}>
              {/* 낮은 가로에서는 시트 제목과 겹치는 제목을 빼서 사진을 스크롤 없이 보입니다 */}
              {!isShortLandscape && <h3>{CUTOUT_COPY.sectionTitle}</h3>}
              {cutoutSection.images.length === 0 ? (
                <>
                  <p style={{ fontSize: 'var(--linear-text-sm)' }}>{cutoutSection.photoAdd ? CUTOUT_COPY.noPhoto : CUTOUT_COPY.needsLayout}</p>
                  {cutoutSection.photoAdd && (
                    <>
                      {cutoutSection.photoAdd.failedLines && (
                        <div role="alert" className="linear-status--error" style={{ padding: 'var(--linear-space-2)', flexShrink: 0 }}>
                          {cutoutSection.photoAdd.failedLines.map((line) => <p key={line} style={{ margin: 0, fontSize: '14px' }}>{line}</p>)}
                        </div>
                      )}
                      <button
                        type="button"
                        className="linear-button linear-button--primary"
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
                      <h4>① {CUTOUT_COPY.stepSubject}</h4>
                      <div role="group" aria-label={CUTOUT_COPY.subjectGroup} style={{ display: 'flex', gap: 'var(--linear-space-2)' }}>
                        {([
                          { subject: 'person', label: CUTOUT_COPY.subjectPerson },
                          { subject: 'thing', label: CUTOUT_COPY.subjectThing },
                        ] as const).map((option) => (
                          <button
                            key={option.subject}
                            type="button"
                            className={`linear-button ${cutoutSection.subject === option.subject ? 'linear-button--primary' : 'linear-button--secondary'}`}
                            aria-pressed={cutoutSection.subject === option.subject}
                            onClick={() => cutoutSection.onSubjectChange(option.subject)}
                            style={{ flex: 1, minHeight: '44px', fontSize: '14px' }}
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
                    <h4>{cutoutSection.showSubjectChoice ? '② ' : ''}{CUTOUT_COPY.stepPhoto}</h4>
                    {cutoutSection.errorMessage && (
                      <p className="linear-status--warning">{cutoutSection.errorMessage}</p>
                    )}
                    <div ref={cutoutPhotoGridRef} style={{ display: 'grid', gridTemplateColumns: `repeat(${isShortLandscape ? 4 : 2}, minmax(0, 1fr))`, gap: 'var(--linear-space-2)' }}>
                      {cutoutSection.images.map((image, index) => (
                        <button
                          key={image.id}
                          type="button"
                          className="linear-button linear-button--secondary"
                          aria-label={`${index + 1}번째 사진으로 내 사진 스티커 만들기`}
                          data-cutout-image-id={image.id}
                          onClick={() => cutoutSection.onCreate(image.id)}
                          style={{ flexDirection: 'column', alignItems: 'stretch', padding: 0, minWidth: 0 }}
                        >
                          <img
                            src={image.url}
                            alt=""
                            draggable={false} // 끌다가 캔버스에 놓으면 칸 사진이 바뀌는 일을 막습니다
                            style={{ display: 'block', width: '100%', aspectRatio: '1', objectFit: 'cover' }}
                          />
                          <span
                            className="linear-button linear-button--primary"
                            style={{ minHeight: '32px', border: 'none', borderTop: 'var(--border-width) solid #000', boxShadow: 'none', transform: 'none' }}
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
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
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
                  width: 'min(800px, 90vw)',
                  height: '80vh',
                  display: 'flex',
                  flexDirection: 'column',
                  overflow: 'hidden',
                  boxShadow: 'var(--shadow-lg)',
                  borderRadius: '0',
                  border: 'var(--border-width) solid var(--linear-neutral-500)'
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="linear-flex" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 id="font-picker-title">글씨체</h3>
                  <button
                    type="button"
                    className="linear-button linear-button--secondary"
                    onClick={() => setFontPickerOpen(false)}
                    style={{
                      fontSize: '14px'
                    }}
                  >
                    닫기
                  </button>
                </div>
                <div style={{ marginTop: '12px', fontSize: '14px', color: 'var(--linear-secondary-400)' }}>
                  글씨체를 누르면 바로 바뀌어요
                </div>
                <div
                  role="listbox"
                  aria-label="글씨체 목록"
                  style={{
                    marginTop: '12px',
                    flex: 1,
                    overflowY: 'auto',
                    border: 'var(--border-width) solid var(--linear-neutral-500)',
                    borderRadius: '0'
                  }}
                >
                  {fonts.map((font) => (
                    <button
                      key={font.name}
                      role="option"
                      data-analytics-label={`글씨체: ${font.displayName}`}
                      aria-selected={font.name === displayedFontFamily}
                      className="linear-button linear-button--secondary"
                      style={{
                        width: '100%',
                        justifyContent: 'flex-start',
                        padding: '10px 12px',
                        borderBottom: 'var(--border-width) solid var(--linear-neutral-500)',
                        fontSize: '14px',
                        background: font.name === displayedFontFamily ? 'var(--linear-overlay-light)' : 'transparent'
                      }}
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
                            flex: 1
                          }}
                        >
                          {fontPreviewText}
                        </span>
                        <span
                          style={{
                            color: 'var(--linear-secondary-400)',
                            fontSize: '12px',
                            fontFamily: 'var(--linear-font-family)',
                            marginLeft: '8px'
                          }}
                        >
                          {font.displayName}
                        </span>
                      </div>
                    </button>
                  ))}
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
