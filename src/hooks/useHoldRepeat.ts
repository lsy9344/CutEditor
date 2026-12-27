import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type React from "react";
import { createHoldRepeatController } from "../utils/holdRepeat";

export type HoldRepeatButtonHandlers = {
  "data-analytics-repeat": true;
  onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => void;
  onPointerUp: (event: React.PointerEvent<HTMLButtonElement>) => void;
  onPointerEnter: (event: React.PointerEvent<HTMLButtonElement>) => void;
  onPointerLeave: (event: React.PointerEvent<HTMLButtonElement>) => void;
  onPointerCancel: (event: React.PointerEvent<HTMLButtonElement>) => void;
  onBlur: () => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
  onContextMenu: (event: React.MouseEvent<HTMLButtonElement>) => void;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
};

type HoldRepeatEntry = { action: () => void; disabled: boolean };

// 미세조절 버튼에 꾹 누르기 연속 조절과 data-analytics-repeat를 함께 붙입니다.
// 커밋된 렌더마다 최신 콜백과 disabled 상태를 동기화해, 꾹 누르는 동안 옛 클로저를 실행하거나 끝값(disabled) 뒤에도 계속 도는 일을 막습니다.
export const useHoldRepeat = () => {
  const [controller] = useState(createHoldRepeatController);
  const activeKeyRef = useRef<string | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const actionsByKeyRef = useRef(new Map<string, HoldRepeatEntry>());
  const renderedActions = new Map<string, HoldRepeatEntry>();

  const isOtherPointer = (pointerId: number) =>
    activePointerIdRef.current !== null && activePointerIdRef.current !== pointerId;

  const cancelActive = () => {
    activeKeyRef.current = null;
    activePointerIdRef.current = null;
    controller.stop({ suppressNextClick: false });
  };

  const pauseActive = (key: string, pointerId: number) => {
    if (activeKeyRef.current !== key || isOtherPointer(pointerId)) return;
    controller.pause();
  };

  const releaseActiveOnButton = (key: string, pointerId: number) => {
    if (activeKeyRef.current !== key || isOtherPointer(pointerId)) return;
    activeKeyRef.current = null;
    activePointerIdRef.current = null;
    controller.stop({ suppressNextClick: true, pointerId });
  };

  // 커밋 직후 최신 action·disabled 맵을 반영해 렌더 중 ref 변이를 피하고, 끝값(disabled) 도달 시 즉시 멈춥니다.
  useLayoutEffect(() => {
    actionsByKeyRef.current = renderedActions;
    const activeKey = activeKeyRef.current;
    if (!activeKey) return;
    const entry = renderedActions.get(activeKey);
    if (!entry || entry.disabled) {
      cancelActive();
      return;
    }
    controller.updateAction(entry.action);
  });

  // 버튼 밖에서 손을 떼거나 창 포커스가 빠져도 연속 실행과 제스처 상태를 확실히 멈춥니다.
  // 버튼 위에서 뗀 pointerup은 onPointerUp이 이미 처리했으므로, 아직 active 제스처가 남아 있을 때만 취소합니다.
  useEffect(() => {
    const handleGlobalRelease = (event: Event) => {
      if (activeKeyRef.current === null && !controller.isHolding()) return;
      if (
        typeof PointerEvent !== "undefined"
        && event instanceof PointerEvent
        && activePointerIdRef.current !== null
        && event.pointerId !== activePointerIdRef.current
      ) {
        return;
      }
      cancelActive();
    };
    window.addEventListener("pointerup", handleGlobalRelease);
    window.addEventListener("pointercancel", handleGlobalRelease);
    window.addEventListener("blur", handleGlobalRelease);
    return () => {
      window.removeEventListener("pointerup", handleGlobalRelease);
      window.removeEventListener("pointercancel", handleGlobalRelease);
      window.removeEventListener("blur", handleGlobalRelease);
      cancelActive();
    };
  }, [controller]);

  const bindHoldRepeat = (key: string, action: () => void, disabled = false): HoldRepeatButtonHandlers => {
    renderedActions.set(key, { action, disabled });

    return {
      "data-analytics-repeat": true,
      onPointerDown: (event) => {
        if (disabled) return;
        if (event.pointerType === "mouse" && event.button !== 0) return;
        if (activePointerIdRef.current !== null && activePointerIdRef.current !== event.pointerId) return;
        activeKeyRef.current = key;
        activePointerIdRef.current = event.pointerId;
        controller.start(() => {
          const latest = actionsByKeyRef.current.get(key);
          if (!latest || latest.disabled) {
            cancelActive();
            return;
          }
          latest.action();
        }, key);
      },
      onPointerUp: (event) => releaseActiveOnButton(key, event.pointerId),
      onPointerEnter: (event) => {
        if (
          activeKeyRef.current === key
          && !isOtherPointer(event.pointerId)
          && event.pointerType === "mouse"
          && event.buttons === 0
        ) {
          cancelActive();
        }
      },
      onPointerLeave: (event) => pauseActive(key, event.pointerId),
      onPointerCancel: (event) => {
        if (activeKeyRef.current !== key || isOtherPointer(event.pointerId)) return;
        cancelActive();
      },
      onBlur: () => {
        if (activeKeyRef.current === key) cancelActive();
      },
      onKeyDown: (event) => {
        if (event.key === "Enter" || event.key === " ") {
          controller.clearSuppression(key);
        }
      },
      onContextMenu: (event) => {
        event.preventDefault();
      },
      onClick: (event) => {
        if (disabled) return;
        const nativeEvent = event.nativeEvent as Event & { pointerId?: number };
        const clickPointerId = typeof nativeEvent.pointerId === "number" && nativeEvent.pointerId >= 0
          ? nativeEvent.pointerId
          : null;
        // 직전 hold의 지연 합성 click(Safari MouseEvent·이전 pointerId·마우스/단일터치 재사용 pointerId)이
        // 새 포인터가 아직 손을 떼지 않은 동안 도착하면 활성 hold를 유지한 채 그 지연 click만 삼킵니다.
        if (activePointerIdRef.current !== null && controller.consumeSuppressedClick(key, clickPointerId)) {
          return;
        }
        // 활성 포인터가 아직 손을 떼지 않은 상태에서 억제 대상이 아닌 다른 포인터나 pointerId 없는 click(키보드 등)이 도착하면,
        // 활성 hold 타이머를 유지한 채 실행합니다.
        if (activePointerIdRef.current !== null && (clickPointerId === null || isOtherPointer(clickPointerId))) {
          controller.consumeClick(action, key, { preserveActiveHold: true, pointerId: clickPointerId });
          return;
        }
        if (activeKeyRef.current !== null && activeKeyRef.current !== key) {
          controller.consumeClick(action, key, { pointerId: clickPointerId });
          return;
        }
        if (activeKeyRef.current === key) {
          const releasedPointerId = activePointerIdRef.current;
          activeKeyRef.current = null;
          activePointerIdRef.current = null;
          controller.stop({ suppressNextClick: true, pointerId: releasedPointerId });
        }
        controller.consumeClick(action, key, { pointerId: clickPointerId });
      },
    };
  };

  return { bindHoldRepeat };
};
