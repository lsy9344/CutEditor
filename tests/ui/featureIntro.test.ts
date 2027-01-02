import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";

import {
  FEATURE_INTRO_CONTENT,
  FEATURE_INTRO_FREQUENCY,
  FEATURE_INTRO_ID,
  FEATURE_INTRO_SEEN_VALUE,
  FEATURE_INTRO_STORAGE_KEY,
  FEATURE_INTRO_VERSION,
  getFeatureIntroAudience,
  readFeatureIntroSeen,
  rememberFeatureIntroSeen,
  shouldShowFeatureIntro,
} from "../../src/ui/featureIntro.ts";

const PHONE = { isMobileLayout: true, isBoothLaunch: false };
const STORE_PC = { isMobileLayout: false, isBoothLaunch: false };
const BOOTH = { isMobileLayout: false, isBoothLaunch: true };
const BOOTH_NARROW = { isMobileLayout: true, isBoothLaunch: true };
const FIRST_PAGE_EXTRA_BYTES_LIMIT = 150_000; // 첫 방문에 더 받는 그림의 한도

test("손님이 바뀌는 화면(큰 화면, Boothy로 연 화면)과 개인 휴대폰을 사용법 안내와 같은 기준으로 가른다", () => {
  assert.equal(getFeatureIntroAudience(PHONE), "personal");
  assert.equal(getFeatureIntroAudience(STORE_PC), "shared");
  assert.equal(getFeatureIntroAudience(BOOTH), "shared");
  assert.equal(getFeatureIntroAudience(BOOTH_NARROW), "shared");
  assert.deepEqual(FEATURE_INTRO_FREQUENCY, { personal: "once-per-browser", shared: "every-visit" });
});

test("개인 휴대폰에서는 이 판을 본 적이 없을 때만 새 기능 소개를 띄운다", () => {
  assert.equal(shouldShowFeatureIntro({ ...PHONE, seenValue: null }), true);
  assert.equal(shouldShowFeatureIntro({ ...PHONE, seenValue: FEATURE_INTRO_SEEN_VALUE }), false);
});

test("기억하는 값에 기능과 판이 들어 있어, 판을 올리거나 다른 기능을 소개하면 이미 본 손님에게도 다시 띄운다", () => {
  assert.equal(FEATURE_INTRO_SEEN_VALUE, `${FEATURE_INTRO_ID}@${FEATURE_INTRO_VERSION}`);
  assert.equal(shouldShowFeatureIntro({ ...PHONE, seenValue: `${FEATURE_INTRO_ID}@${FEATURE_INTRO_VERSION - 1}` }), true);
  assert.equal(shouldShowFeatureIntro({ ...PHONE, seenValue: `other-feature@${FEATURE_INTRO_VERSION}` }), true);
  assert.equal(shouldShowFeatureIntro({ ...PHONE, seenValue: "" }), true);
});

test("매장 PC와 매장 기계에서는 이 브라우저가 이미 봤어도 앱을 열 때마다 띄운다", () => {
  for (const screen of [STORE_PC, BOOTH, BOOTH_NARROW]) {
    assert.equal(shouldShowFeatureIntro({ ...screen, seenValue: null }), true);
    assert.equal(shouldShowFeatureIntro({ ...screen, seenValue: FEATURE_INTRO_SEEN_VALUE }), true);
  }
});

test("얼마나 자주 보일지는 표 한 곳만 바꾸면 바뀐다", () => {
  const seen = { seenValue: FEATURE_INTRO_SEEN_VALUE };
  const off = { personal: "never", shared: "never" } as const;
  assert.equal(shouldShowFeatureIntro({ ...PHONE, seenValue: null, frequency: off }), false);
  assert.equal(shouldShowFeatureIntro({ ...STORE_PC, seenValue: null, frequency: off }), false);

  const oncePerBrowserEverywhere = { personal: "once-per-browser", shared: "once-per-browser" } as const;
  assert.equal(shouldShowFeatureIntro({ ...STORE_PC, seenValue: null, frequency: oncePerBrowserEverywhere }), true);
  assert.equal(shouldShowFeatureIntro({ ...STORE_PC, ...seen, frequency: oncePerBrowserEverywhere }), false);

  const everyVisitEverywhere = { personal: "every-visit", shared: "every-visit" } as const;
  assert.equal(shouldShowFeatureIntro({ ...PHONE, ...seen, frequency: everyVisitEverywhere }), true);
});

const createStorage = () => {
  const saved = new Map<string, string>();
  return {
    saved,
    storage: {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => { saved.set(key, value); },
    },
  };
};

test("개인 휴대폰에서는 본 판 하나만 브라우저 저장소에 남기고 다시 읽는다", () => {
  const { saved, storage } = createStorage();
  assert.equal(readFeatureIntroSeen(storage), null);
  rememberFeatureIntroSeen({ ...PHONE, storage });
  // 남는 것은 기능 이름과 판뿐이고 손님 정보는 없습니다.
  assert.deepEqual([...saved], [[FEATURE_INTRO_STORAGE_KEY, FEATURE_INTRO_SEEN_VALUE]]);
  assert.match(FEATURE_INTRO_SEEN_VALUE, /^[a-z-]+@\d+$/);
  assert.equal(readFeatureIntroSeen(storage), FEATURE_INTRO_SEEN_VALUE);
  assert.equal(shouldShowFeatureIntro({ ...PHONE, seenValue: readFeatureIntroSeen(storage) }), false);
});

test("손님이 바뀌는 매장 화면에는 브라우저 저장소에 아무것도 남기지 않는다", () => {
  for (const screen of [STORE_PC, BOOTH, BOOTH_NARROW]) {
    const { saved, storage } = createStorage();
    rememberFeatureIntroSeen({ ...screen, storage });
    assert.deepEqual([...saved], []);
  }
  // 매번 보이거나 끈 화면이면 개인 휴대폰에도 남기지 않습니다.
  for (const personal of ["every-visit", "never"] as const) {
    const { saved, storage } = createStorage();
    rememberFeatureIntroSeen({ ...PHONE, storage, frequency: { personal, shared: "every-visit" } });
    assert.deepEqual([...saved], []);
  }
  // 저장소를 쓰는 곳은 규칙 파일 한 곳이고, 쓰는 것은 localStorage뿐입니다.
  const ruleSource = readFileSync("src/ui/featureIntro.ts", "utf8");
  assert.doesNotMatch(ruleSource, /sessionStorage|indexedDB|document\.cookie/);
  assert.equal(ruleSource.split("setItem(").length - 1, 1);
  for (const sourcePath of ["src/App.tsx", "src/ui/FeatureIntroPopup.tsx"]) {
    assert.doesNotMatch(readFileSync(sourcePath, "utf8"), /localStorage/);
  }
});

test("저장소를 못 쓰는 브라우저에서도 멈추지 않고, 기억하지 못하면 매번 보인다", () => {
  const blockedStorage = {
    getItem: () => { throw new Error("저장 차단"); },
    setItem: () => { throw new Error("저장 차단"); },
  };
  assert.equal(readFeatureIntroSeen(blockedStorage), null);
  assert.doesNotThrow(() => rememberFeatureIntroSeen({ ...PHONE, storage: blockedStorage }));
  assert.equal(readFeatureIntroSeen(null), null);
  assert.doesNotThrow(() => rememberFeatureIntroSeen({ ...PHONE, storage: null }));
  // 기억하지 못하는 브라우저에서는 매번 보입니다.
  assert.equal(shouldShowFeatureIntro({ ...PHONE, seenValue: readFeatureIntroSeen(blockedStorage) }), true);
});

test("소개 글은 두 줄로 무엇인지와 어디서 쓰는지를 말하고, 버튼 이름 「AI 얼굴 보정」을 그대로 쓴다", () => {
  assert.equal(FEATURE_INTRO_CONTENT.title, "AI 얼굴 보정");
  assert.equal(FEATURE_INTRO_CONTENT.lines.length, 2);
  assert.match(FEATURE_INTRO_CONTENT.lines[0], /^AI가 .*얼굴.*보정/);
  assert.match(FEATURE_INTRO_CONTENT.lines[1], /사진을 고른 뒤 \[AI 얼굴 보정\]/);
  // 보정 창을 여는 실제 버튼과 같은 이름이어야 손님이 찾습니다.
  assert.match(readFileSync("src/canvas/CanvasStage.tsx", "utf8"), />\s*AI 얼굴 보정\s*</);
  // 확인되지 않은 자랑이나 얼굴을 깎아내리는 말은 쓰지 않습니다.
  const allCopy = Object.values(FEATURE_INTRO_CONTENT).flat().join(" ");
  assert.doesNotMatch(allCopy, /1위|최고|완벽|못생|결점|주름|잡티/);
});

test("소개 그림 두 장은 같은 크기의 webp이고, 첫 방문에 더 받는 양이 한도 안이다", () => {
  const readWebpSize = (path: string) => {
    const file = readFileSync(`public${path}`);
    assert.equal(file.subarray(0, 4).toString("latin1"), "RIFF");
    assert.equal(file.subarray(8, 16).toString("latin1"), "WEBPVP8 ");
    // 손실 WebP(VP8) 머리: 시작 부호 뒤 14비트씩 폭과 높이
    return { width: file.readUInt16LE(26) & 0x3fff, height: file.readUInt16LE(28) & 0x3fff };
  };
  const beforeSize = readWebpSize(FEATURE_INTRO_CONTENT.beforeImage);
  assert.deepEqual(readWebpSize(FEATURE_INTRO_CONTENT.afterImage), beforeSize);

  const popupSource = readFileSync("src/ui/FeatureIntroPopup.tsx", "utf8");
  assert.equal(popupSource.split(`width={${beforeSize.width}} height={${beforeSize.height}}`).length - 1, 2, "그림 자리 크기가 파일과 다르다");

  const totalBytes = [FEATURE_INTRO_CONTENT.beforeImage, FEATURE_INTRO_CONTENT.afterImage]
    .reduce((sum, path) => sum + statSync(`public${path}`).size, 0);
  assert.ok(totalBytes <= FIRST_PAGE_EXTRA_BYTES_LIMIT, `그림 두 장이 ${totalBytes}바이트다`);
});

test("소개 팝업은 흐린 배경 위의 모달 창이고, 흐림을 못 쓰는 브라우저에서도 어두운 배경과 흰 카드로 글이 읽힌다", () => {
  const popupSource = readFileSync("src/ui/FeatureIntroPopup.tsx", "utf8");
  for (const part of [
    'role="dialog"', 'aria-modal="true"', 'aria-labelledby="feature-intro-title"', "tabIndex={-1}",
    "backgroundColor: 'var(--linear-backdrop)'", "backdropFilter: 'blur(6px)'", "WebkitBackdropFilter: 'blur(6px)'",
    'className="linear-card linear-card--static"',
    "onClose('start')", "onClose('close-button')", "onClose('escape')", "onClose('backdrop')",
    "cardRef.current?.focus()",
  ]) {
    assert.ok(popupSource.includes(part), `${part}가 없다`);
  }
});

test("전후 그림의 움직임은 움직임을 줄이지 않은 손님에게만 세 번 돌고 멈추며, 낮은 화면에서는 그림을 줄이거나 뺀다", () => {
  const css = readFileSync("src/components/components.css", "utf8");
  const motionBlocks = [...css.matchAll(/@media \(prefers-reduced-motion: no-preference\) \{\n((?: {2}.*\n|\n)*?)\}\n/g)].map((found) => found[1]);
  const introMotion = motionBlocks.find((block) => block.includes("feature-intro-before"));
  assert.ok(introMotion, "움직임 규칙이 없다");
  assert.match(introMotion, /\[data-feature-intro="before"\] \{\s*animation: feature-intro-before 5s ease-in-out 3;/);
  assert.match(introMotion, /\[data-feature-intro="divider"\] \{\s*animation: feature-intro-divider 5s ease-in-out 3;/);
  // 움직임은 멈춘 모습(팝업의 인라인 값: 경계 가운데)에서 떠나 그 모습으로 돌아옵니다.
  assert.match(css, /@keyframes feature-intro-before \{\s*0%, 100% \{ clip-path: inset\(0 50% 0 0\); \}/);
  assert.match(css, /@keyframes feature-intro-divider \{\s*0%, 100% \{ transform: translateX\(50%\); \}/);
  const popupSource = readFileSync("src/ui/FeatureIntroPopup.tsx", "utf8");
  assert.ok(popupSource.includes("clipPath: 'inset(0 50% 0 0)'") && popupSource.includes("transform: 'translateX(50%)'"));
  // 움직임 규칙은 그 묶음 밖에 없습니다.
  assert.equal(css.split("animation: feature-intro-").length - 1, 2);
  assert.match(css, /\[data-feature-intro="picture"\] \{\s*width: min\(100%, calc\(\(100vh - 340px\) \* 640 \/ 548\)\);\s*width: min\(100%, calc\(\(100dvh - 340px\) \* 640 \/ 548\)\);/);
  assert.match(css, /@media \(max-height: 460px\) \{\s*\[aria-labelledby="feature-intro-title"\] \[data-feature-intro="picture-block"\] \{\s*display: none !important;/);
});

test("App은 들어올 때 한 번 소개를 띄울지 정하고, 소개가 떠 있는 동안 사용법 안내를 뒤에서 기다리게 한다", () => {
  const appSource = readFileSync("src/App.tsx", "utf8");
  assert.match(appSource, /useState<boolean>\(\(\) => shouldShowFeatureIntro\(\{\s*isMobileLayout: isResponsiveMobile,\s*isBoothLaunch: parseLaunchContextFromLocation\(\) !== null,\s*seenValue: readFeatureIntroSeen\(getFeatureIntroStorage\(\)\),\s*\}\)\)/);
  assert.match(appSource, /const isTutorialOpen = tutorialStep !== null && !isFeatureIntroOpen;/);
  assert.match(appSource, /\{isTutorialOpen && tutorialStep !== null && \(\s*<TutorialOverlay/);
  assert.match(appSource, /<div ref=\{featureIntroLayerRef\}>\s*\{isFeatureIntroOpen && <FeatureIntroPopup onClose=\{handleFeatureIntroClose\} \/>\}\s*<\/div>/);
  // 소개를 닫자마자 뜨는 사용법 안내가 초점을 받을 수 있게 그 덮개에는 inert를 걸지 않습니다.
  assert.match(appSource, /setInertOutside\(\{ container, keep: \[featureIntroLayer, tutorialLayerRef\.current, cutoutLockRef\.current\] \}\)/);
  // 보인 순간에 본 판을 남길지 규칙에 맡기고, 첫 사진 안내는 소개가 떠 있는 동안 쉽니다.
  assert.match(appSource, /rememberFeatureIntroSeen\(\{\s*isMobileLayout: isResponsiveMobile,\s*isBoothLaunch: parseLaunchContextFromLocation\(\) !== null,\s*storage: getFeatureIntroStorage\(\),\s*\}\);\s*trackUsage\('feature_intro_show', \{ feature_id: FEATURE_INTRO_ID, intro_version: FEATURE_INTRO_VERSION \}\);/);
  assert.match(appSource, /if \(isFeatureIntroOpen \|\| isTutorialOpen \|\| isNoticeOpen/);
});
