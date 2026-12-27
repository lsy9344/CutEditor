import type Konva from "konva";
import { KONVA_MOUSE_POINTER_ID } from "./pointerCapture.ts";

// Konva 9.3.22의 Transformer 앵커는 mouseenter·mouseout에서 `anchor.getStage().content`를
// null 확인 없이 읽습니다(운영 오류 TypeError: Cannot read properties of null).
// 앵커가 Stage에서 떨어진 뒤에도 이벤트가 도착할 수 있어, Stage가 없을 때는 조용히 빠져나오게 감싸고
// Transformer가 내려갈 때 포인터 묶임·호버 대상·연결 노드를 정리하고 앵커 Stage null 가드를 보장합니다.

type EventListenerEntry = { name: string; handler: (evt: unknown) => void };
type ListenerMap = Record<string, EventListenerEntry[] | undefined>;
type InternalTransformer = Konva.Transformer & { _cursorChange?: boolean };
type InternalStage = Konva.Stage & {
  mousetargetShape?: Konva.Node | null;
  pointertargetShape?: Konva.Node | null;
  touchtargetShape?: Konva.Node | null;
};

const guardedAnchors = new WeakSet<object>();

const CURSOR_EVENTS = ["mouseenter", "mouseout"] as const;
const STAGE_REQUIRED_EVENTS = ["mousedown", "touchstart"] as const;

const wrapAnchorListeners = (
  anchor: Konva.Node,
  eventType: string,
  shouldRun: () => boolean,
  onSkip?: () => void,
) => {
  const listeners = (anchor as unknown as { eventListeners?: ListenerMap }).eventListeners?.[eventType];
  if (!listeners || listeners.length === 0) return;

  for (const entry of listeners) {
    const originalHandler = entry.handler;
    entry.handler = function guardedAnchorHandler(this: unknown, evt: unknown) {
      if (!shouldRun()) {
        onSkip?.();
        return;
      }
      return originalHandler.call(this, evt);
    };
  }
};

export const guardTransformerAnchors = (transformer: Konva.Transformer): void => {
  const internalTransformer = transformer as InternalTransformer;
  const anchors = transformer.find("._anchor");

  for (const anchor of anchors) {
    if (guardedAnchors.has(anchor)) continue;
    guardedAnchors.add(anchor);

    for (const eventType of CURSOR_EVENTS) {
      wrapAnchorListeners(
        anchor,
        eventType,
        () => Boolean(anchor.getStage()?.content),
        eventType === "mouseout" ? () => { internalTransformer._cursorChange = false; } : undefined,
      );
    }

    for (const eventType of STAGE_REQUIRED_EVENTS) {
      wrapAnchorListeners(anchor, eventType, () => Boolean(anchor.getStage()?.getPointerPosition?.()));
    }
  }
};

const isShapeLike = (node: Konva.Node): node is Konva.Shape =>
  typeof (node as Konva.Shape).hasPointerCapture === "function"
  && typeof (node as Konva.Shape).releaseCapture === "function";

const clearStageTargetIfMatched = (stage: InternalStage, nodes: Set<Konva.Node>) => {
  for (const field of ["mousetargetShape", "pointertargetShape", "touchtargetShape"] as const) {
    const target = stage[field];
    if (target && nodes.has(target)) {
      stage[field] = null;
    }
  }
};

export const cleanupTransformer = (
  transformer: Konva.Transformer,
  activePointerIds: Iterable<number> = [],
  fallbackStage: Konva.Stage | null = null,
): void => {
  const internalTransformer = transformer as InternalTransformer;
  const stage = (transformer.getStage() ?? fallbackStage) as InternalStage | null;

  if (stage?.content && internalTransformer._cursorChange) {
    stage.content.style.cursor = "";
    internalTransformer._cursorChange = false;
  }

  try {
    transformer.stopTransform();
  } catch {
    // 이미 분리된 Transformer의 stopTransform 오류는 무시합니다.
  }

  const anchors = transformer.find("._anchor");
  const children = typeof transformer.getChildren === "function" ? transformer.getChildren() : [];
  const ownedNodes = new Set<Konva.Node>([transformer, ...anchors, ...children]);
  const pointerIdsToCheck = new Set<number>([KONVA_MOUSE_POINTER_ID, ...activePointerIds]);

  if (stage) {
    clearStageTargetIfMatched(stage, ownedNodes);
  }

  for (const node of ownedNodes) {
    if (isShapeLike(node)) {
      for (const pointerId of pointerIdsToCheck) {
        if (node.hasPointerCapture(pointerId)) {
          node.releaseCapture(pointerId);
        }
      }
    }
  }

  // React.StrictMode의 ref(node) → ref(null) → ref(node) 재부착에서도 앵커 호버 커서가 살아 남도록
  // 리스너를 영구 제거하지 않고 Stage null 가드를 보장합니다. 실제 언마운트 시에는 react-konva가 destroy()로 정리합니다.
  guardTransformerAnchors(transformer);

  if (transformer.nodes().length > 0) {
    transformer.nodes([]);
  }
};
