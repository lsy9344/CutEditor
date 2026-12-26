import { useEffect, useLayoutEffect, useRef } from "react";
import type React from "react";
import { createHoldRepeatController } from "../utils/holdRepeat";

export type HoldRepeatButtonHandlers = {
  "data-analytics-repeat": true;
  onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => void;
  onPointerUp: () => void;
  onPointerLeave: () => void;
  onPointerCancel: () => void;
  onBlur: () => void;
  onContextMenu: (event: React.MouseEvent<HTMLButtonElement>) => void;
  onClick: () => void;
};

type HoldRepeatEntry = { action: () => void; disabled: boolean };

// 미세조절 버튼에 꾹 누르기 연속 조절과 data-analytics-repeat를 함께 붙입니다.
// 커밋된 렌더마다 최신 콜백과 disabled 상태를 동기화해, 꾹 누르는 동안 옛 클로저를 실행하거나 끝값(disabled) 뒤에도 계속 도는 일을 막습니다.
export const useHoldRepeat = () => {
  const controllerRef = useRef(createHoldRepeatController());
  const activeKeyRef = useRef<string | null>(null);
  const actionsByKeyRef = useRef(new Map<string, HoldRepeatEntry>());
  const renderedActions = new Map<string, HoldRepeatEntry>();

  const cancelActive = () => {
    activeKeyRef.current = null;
    controllerRef.current.stop({ suppressNextClick: false });
  };

  const releaseActiveOnButton = (key: string) => {
    if (activeKeyRef.current !== key) return;
    activeKeyRef.current = null;
    controllerRef.current.stop({ suppressNextClick: true });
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
    controllerRef.current.updateAction(entry.action);
  });

  // 버튼 밖에서 손을 떼거나 창 포커스가 빠져도 연속 실행을 확실히 멈춥니다.
  // 버튼 위에서 뗀 pointerup은 onPointerUp이 이미 처리했으므로, 아직 holding일 때만 취소합니다.
  useEffect(() => {
    const handleGlobalRelease = () => {
      if (!controllerRef.current.isHolding()) return;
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
  }, []);

  const bindHoldRepeat = (key: string, action: () => void, disabled = false): HoldRepeatButtonHandlers => {
    renderedActions.set(key, { action, disabled });

    return {
      "data-analytics-repeat": true,
      onPointerDown: (event) => {
        if (disabled) return;
        if (event.pointerType === "mouse" && event.button !== 0) return;
        activeKeyRef.current = key;
        controllerRef.current.start(() => {
          const latest = actionsByKeyRef.current.get(key);
          if (!latest || latest.disabled) {
            cancelActive();
            return;
          }
          latest.action();
        }, key);
      },
      onPointerUp: () => releaseActiveOnButton(key),
      onPointerLeave: cancelActive,
      onPointerCancel: cancelActive,
      onBlur: cancelActive,
      onContextMenu: (event) => {
        event.preventDefault();
      },
      onClick: () => {
        if (disabled) return;
        if (activeKeyRef.current === key) activeKeyRef.current = null;
        controllerRef.current.consumeClick(action, key);
      },
    };
  };

  return { bindHoldRepeat };
};
