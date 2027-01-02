// 폰트 파일은 필요할 때만 받는다.
// register는 이름만 알려 주고(받지 않음), 화면 DOM이 그 폰트를 쓰거나 ensureLoaded를 부를 때 받는다.

export type FontFaceHandle = {
  status: string;
  load: () => Promise<unknown>;
};

export type FontSource = {
  name: string;
  path: string;
};

// 기본 글꼴. 폰트 목록(fonts.json)보다 먼저 넣은 글씨도 이 이름을 쓰므로 앱 시작 때 따로 등록한다.
// 등록해 두지 않으면 저장 대기가 이 글꼴을 준비된 것으로 보고 대체 글꼴로 저장한다.
export const DEFAULT_FONT: FontSource = {
  name: "Aritaburi",
  path: "/font/Aritaburi.woff2",
};

// 손님이 가장 많이 고른 글씨체 TOP 5(2026-12-24~30 text_edit 사용 기록). 목록 맨 앞에 이 순서로 보여 줍니다.
// 나머지는 fonts.json 순서 그대로인데, 그 순서는 만드는 PC의 언어 설정에 따라 한글 이름이 맨 뒤로 가기도 합니다.
export const POPULAR_FONT_NAMES = ["온글잎 위씨리스트", "온글잎 박다현체", "Aritaburi", "GowunBatang-Regular", "MemomentKkukkukk"];

// 영문 파일명 대신 비전문가도 한눈에 알아보는 한글 표시명으로 매핑합니다.
const FONT_DISPLAY_NAMES: Record<string, string> = {
  "솔뫼 김대건 Light": "솔뫼 김대건 (가늘게)",
  "온글잎 박다현체": "온글잎 박다현체",
  "온글잎 위씨리스트": "온글잎 위씨리스트",
  Aritaburi: "아리따 부리",
  BMEULJIROTTF: "배민 을지로체",
  BookkGothic_Light: "부크크 고딕 (가늘게)",
  BookkMyungjo_Light: "부크크 명조 (가늘게)",
  DungGeunMo: "둥근모꼴 (레트로)",
  "GowunBatang-Regular": "고운 바탕",
  "Griun_PolSensibility-Rg": "그리운 폴감성체",
  "MBC 1961 M": "MBC 1961",
  MemomentKkukkukk: "메모먼트 꾹꾹체",
  "NanumSquareNeo-aLt": "나눔스퀘어 네오",
  "NotoSansKR-Light": "본고딕 (가늘게)",
  "NotoSansKR-Thin": "본고딕 (아주 가늘게)",
  "NotoSansKR-VariableFont_wght": "본고딕",
  "Paperlogy-2ExtraLight": "페이퍼로지 (가늘게)",
  "SB 어그로 L": "어그로체 (가늘게)",
  Ycomputer: "Y컴퓨터체",
  "YPairingFont-Regular": "Y페어링체",
};

// 중복 변형 폰트(NotoSansKR 3종 중 얇은 변형 2종)는 글씨체 고르기 목록에서 숨겨 선택 피로를 줄입니다.
export const HIDDEN_DUPLICATE_FONT_NAMES: ReadonlySet<string> = new Set([
  "NotoSansKR-Thin",
  "NotoSansKR-Light",
]);

export const getFontDisplayName = (fontName: string): string => {
  const normalized = fontName.normalize("NFC");
  return FONT_DISPLAY_NAMES[normalized] ?? normalized;
};

export const orderPopularFontsFirst = <TFont extends { name: string }>(fonts: TFont[]): TFont[] => {
  // 한글 파일 이름은 자모가 풀린 꼴(NFD)로 올 수 있어 합친 꼴로 맞춰 견줍니다.
  const popularFonts = POPULAR_FONT_NAMES.flatMap((popularName) => fonts.filter((font) => font.name.normalize("NFC") === popularName));
  return [...popularFonts, ...fonts.filter((font) => !popularFonts.includes(font))];
};

type FontLoaderDeps<TFace extends FontFaceHandle> = {
  createFace: (family: string, url: string) => TFace;
  addFace: (face: TFace) => void;
  removeFace: (face: TFace) => void;
};

export const createFontLoader = <TFace extends FontFaceHandle>({
  createFace,
  addFace,
  removeFace,
}: FontLoaderDeps<TFace>) => {
  const pathsByFamily = new Map<string, string>();
  const facesByFamily = new Map<string, TFace>();
  const loadsByFamily = new Map<string, Promise<boolean>>();

  const addNewFace = (family: string, path: string) => {
    const face = createFace(family, path);
    facesByFamily.set(family, face);
    addFace(face);
    return face;
  };

  const register = (fonts: FontSource[]) => {
    fonts.forEach(({ name, path }) => {
      if (facesByFamily.has(name)) return;

      pathsByFamily.set(name, path);
      addNewFace(name, path);
    });
  };

  // 실제로 받은 폰트만 준비된 것으로 본다. 받기에 실패한 폰트는 준비되지 않은 상태로 남긴다.
  const isReady = (family: string) => {
    const face = facesByFamily.get(family);
    if (!face) return true;
    return face.status === "loaded";
  };

  // 마지막 받기가 실패한 폰트. 화면은 이 폰트를 다시 받지 않고, 저장할 때만 다시 받아 본다.
  const hasFailed = (family: string) => facesByFamily.get(family)?.status === "error";

  const loadOne = (family: string): Promise<boolean> => {
    const existingLoad = loadsByFamily.get(family);
    if (existingLoad) return existingLoad;

    let face = facesByFamily.get(family);
    const path = pathsByFamily.get(family);
    if (!face || !path) return Promise.resolve(true);

    // 실패한 FontFace는 다시 받을 수 없으므로(화면이 먼저 받다 실패한 경우 포함) 새로 만들어 다시 받는다.
    if (face.status === "error") {
      removeFace(face);
      face = addNewFace(family, path);
    }

    const load = face.load().then(
      () => true,
      (loadError: unknown) => {
        console.warn(`Failed to load font ${family}:`, loadError);
        // 다음 요청(저장) 때 다시 받도록 기다림을 지운다. 그때까지 화면은 대체 폰트로 그린다.
        loadsByFamily.delete(family);
        return false;
      },
    );
    loadsByFamily.set(family, load);
    return load;
  };

  // 실패해도 reject하지 않고, 받지 못한 폰트 이름을 돌려준다.
  const ensureLoaded = async (families: string[]): Promise<string[]> => {
    const uniqueFamilies = Array.from(new Set(families));
    const loadResults = await Promise.all(uniqueFamilies.map(loadOne));
    return uniqueFamilies.filter((_, index) => !loadResults[index]);
  };

  return { register, isReady, hasFailed, ensureLoaded };
};

// 기다림이 limitMs 안에 끝나면 그 결과를, 넘으면 timeoutValue를 돌려준다. 원래 기다림은 멈추지 않는다.
export const resolveWithinTimeout = <T>(
  promise: Promise<T>,
  limitMs: number,
  timeoutValue: T,
): Promise<T> => {
  let timerId: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((resolve) => {
    timerId = setTimeout(() => resolve(timeoutValue), limitMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timerId));
};

export const fontLoader = createFontLoader<FontFace>({
  createFace: (family, url) => new FontFace(family, `url("${encodeURI(url)}")`),
  addFace: (face) => {
    document.fonts.add(face);
  },
  removeFace: (face) => {
    document.fonts.delete(face);
  },
});
