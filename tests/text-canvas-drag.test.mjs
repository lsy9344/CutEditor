import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const stageSource = readFileSync("src/canvas/CanvasStage.tsx", "utf8");
const textLayerStart = stageSource.indexOf("{/* 텍스트 레이어 (최상위에 표시) */}");
const textLayerEnd = stageSource.indexOf("</Layer>", textLayerStart);
const textLayerSource = stageSource.slice(textLayerStart, textLayerEnd);

test("글씨·스티커 레이어는 렌더 안에서 컴포넌트를 새로 정의하거나 인라인 ref를 쓰지 않는다(재렌더에도 같은 Konva 노드와 안정 ref 유지)", () => {
  assert.ok(textLayerStart > 0, "텍스트 레이어 주석을 찾지 못했습니다");
  // 렌더마다 새로 정의한 컴포넌트나 인라인 ref 콜백은 부모가 다시 그려질 때마다 노드가 끊기거나
  // ref(null) → tr.nodes([]) → ref(node) → tr.nodes([node])가 발생해 변환 중 배율이 폭주한다.
  assert.doesNotMatch(textLayerSource, /\b(?:const|let|var|function)\s+[A-Z]\w*\b/);
  assert.match(textLayerSource, /<Text\s+ref=\{getTextNodeRef\(textItem\.id\)\}/);
  assert.match(stageSource, /<KonvaImage\s+ref=\{getStickerImageRef\(sticker\.id\)\}/);
  assert.match(stageSource, /textNodeRefs\.current\[textId\] = node;/);
  assert.match(stageSource, /stickerImageRefs\.current\[stickerId\] = node;/);
});

test("글씨·스티커 Transformer는 마운트 조건이 바뀔 때 동기화 함수를 통해 붙고, 변환 중에는 tr.nodes를 재설정하지 않는다", () => {
  const effect = stageSource.match(
    /useEffect\(\(\) => \{\s*texts\.forEach\(\(textItem\) => \{\s*syncTextTransformer\(textItem\.id\);\s*\}\);\s*\}, \[([^\]]*)\]\);/,
  );
  assert.ok(effect, "글씨 Transformer 연결 effect를 찾지 못했습니다");
  const dependencies = effect[1].split(",").map((name) => name.trim());
  for (const name of ["exportMode", "selection", "syncTextTransformer", "texts"]) {
    assert.ok(dependencies.includes(name), `effect 의존성에 ${name}이 없습니다`);
  }
  assert.match(stageSource, /const syncStickerTransformer = useCallback\([\s\S]*?if \(tr\.isTransforming\(\)\) return;[\s\S]*?tr\.nodes\(\[node\]\);/);
  assert.match(stageSource, /const syncTextTransformer = useCallback\([\s\S]*?if \(tr\.isTransforming\(\)\) return;[\s\S]*?tr\.nodes\(\[node\]\);/);
  assert.match(textLayerSource, /\{isSelected && !exportMode && \(\s*<Transformer\s+id=\{`transformer-text-\$\{textItem\.id\}`\}/);
});
