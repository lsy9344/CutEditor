import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { STICKER_CATEGORIES } from "../src/ui/stickerCatalog.ts";
import { DEFAULT_FONT } from "../src/utils/fontLoader.ts";
import { FRAME_LAYOUTS } from "../src/types/frame.ts";
import { STICKER_ASSET_AUDIT } from "../src/utils/stickerAssetCandidates.ts";

test("배포 전에 열린 편집기의 TTF 요청도 같은 글꼴로 연결된다", () => {
  const { rewrites } = JSON.parse(readFileSync("vercel.json", "utf8"));
  const legacy = rewrites?.find(rule => rule.source === "/font/:family.ttf");
  assert.ok(legacy, "기존 편집기의 TTF 주소가 필요합니다");
  for (const file of JSON.parse(readFileSync("public/font/fonts.json", "utf8"))) {
    const family = file.replace(/\.woff2$/, "");
    assert.equal(legacy.destination.replace(":family", family), `/font/${file}`);
    assert.ok(existsSync(`public/font/${file}`));
  }
});

test("목록에서 빠진 글꼴도 이전 편집기의 주소로 같은 버전을 받을 수 있다", () => {
  const { rewrites } = JSON.parse(readFileSync("vercel.json", "utf8"));
  const legacyIndex = rewrites.findIndex(rule => rule.source === "/font/:family.ttf");
  const archive = rewrites.slice(0, legacyIndex);
  const names = JSON.parse(readFileSync("public/font/fonts.json", "utf8"));
  const cdn = "https://cdn.jsdelivr.net/gh/lsy9344/CutEditor@";
  for (const family of ["MBC 1961 M", "NanumSquareNeo-aLt"]) {
    const path = `/font/${encodeURIComponent(family)}`;
    const rule = archive.find(item => item.source === `${path}.:ext(ttf|woff2)`);
    assert.equal(rule?.destination, `${cdn}abdeeee2d8a81417d857c99728286aad227386ba/public${path}.woff2`);
    assert.ok(!names.includes(`${family}.woff2`));
  }
  const noto = archive.find(item => item.source === "/font/:family(NotoSansKR-Light|NotoSansKR-Thin).ttf");
  assert.equal(noto?.destination, `${cdn}da35c0a54243a443635a216d579b6e8761d36076/public/font/:family.ttf`);
});

test("편집용 글꼴은 중복 없이 목록에 있고 기본 글꼴을 바로 받을 수 있다", () => {
  const names = JSON.parse(readFileSync("public/font/fonts.json", "utf8"));
  assert.equal(names.length, 16);
  assert.ok(names.includes(`${DEFAULT_FONT.name}.woff2`));
  assert.ok(names.includes("NotoSansKR-VariableFont_wght.woff2"));
  assert.deepEqual(names.slice().sort(), readdirSync("public/font").filter(name => /\.(ttf|otf|woff2)$/i.test(name)).sort());
  for (const name of names) {
    assert.equal(readFileSync(`public/font/${name}`).toString("ascii", 0, 4), "wOF2", name);
  }
});

test("모든 노출 스티커와 프레임에 실제 이미지가 있고 PNG 내장 대체본이 원본과 일치한다", () => {
  const slots = STICKER_CATEGORIES.flatMap(category => category.stickers);
  const keys = Object.keys(STICKER_ASSET_AUDIT);
  assert.equal(keys.length, 105);
  for (const key of keys) {
    const slot = slots.find(item => item.key === key);
    assert.ok(slot, key);
    const available = slot.candidates.filter(path => existsSync(`public${path}`));
    assert.ok(available.length > 0, key);
    const audit = STICKER_ASSET_AUDIT[key];
    if (!audit.svgContainsEmbeddedRaster || !audit.pngHasTransparency) continue;
    assert.deepEqual(available, [`/stickers/${key}.png`, `/stickers/${key}.svg`]);
    if (audit.svgUsesMask) continue;
    const svg = readFileSync(`public${available[1]}`, "utf8");
    const png = readFileSync(`public${available[0]}`);
    assert.ok(svg.includes(`data:image/png;base64,${png.toString("base64")}`), key);
  }
  for (const frame of Object.values(FRAME_LAYOUTS)) {
    if (frame.id === "8v_3") continue; // 현재 선택 목록에 없는 예비 레이아웃
    assert.ok(existsSync(`public${frame.imagePath}`), frame.id);
  }
});
