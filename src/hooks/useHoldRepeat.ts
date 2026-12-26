import { useEffect, useRef } from "react";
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

// 미세조절 버튼에 꾹 누르기 연속 조절과 data-analytics-repeat를 함께 붙입니다.
// 렌더마다 최신 콜백과 disabled 상태를 갱신해, 꾹 누르는 동안 옛 클로저를 실행하거나 끝값(disabled) 뒤에도 계속 도는 일을 막습니다.
export const useHoldRepeat = () => {
  const controllerRef = useRef(createHoldRepeatController());
  const activeKeyRef = useRef<string | null>(null);
  const actionsByKeyRef = useRef(new Map<string, { action: () => void; disabled: boolean }>());
  actionsByKeyRef.current.clear();

  const stopActive = () => {
    activeKeyRef.current = null;
    controllerRef.current.stop();
  };

  // 현재 렌더에 반영된 최신 action·disabled와 동기화합니다.
  useEffect(() => {
    const activeKey = activeKeyRef.current;
    if (!activeKey) return;
    const entry = actionsByKeyRef.current.get(activeKey);
    if (!entry || entry.disabled) {
      stopActive();
      return;
    }
    controllerRef.current.updateAction(entry.action);
  });

  // 버튼 밖에서 손을 떼거나 창 포커스가 빠져도 연속 실행을 확실히 멈춥니다.
  useEffect(() => {
    const handleGlobalRelease = () => stopActive();
    window.addEventListener("pointerup", handleGlobalRelease);
    window.addEventListener("pointercancel", handleGlobalRelease);
    window.addEventListener("blur", handleGlobalRelease);
    return () => {
      window.removeEventListener("pointerup", handleGlobalRelease);
      window.removeEventListener("pointercancel", handleGlobalRelease);
      window.removeEventListener("blur", handleGlobalRelease);
      stopActive();
    };
  }, []);

  const bindHoldRepeat = (key: string, action: () => void, disabled = false): HoldRepeatButtonHandlers => {
    actionsByKeyRef.current.set(key, { action, disabled });
    if (activeKeyRef.current === key && !disabled) {
      controllerRef.current.updateAction(action);
    }

    return {
      "data-analytics-repeat": true,
      onPointerDown: (event) => {
        if (disabled) return;
        if (event.pointerType === "mouse" && event.button !== 0) return;
        activeKeyRef.current = key;
        controllerRef.current.start(() => {
          const latest = actionsByKeyRef.current.get(key);
          if (!latest || latest.disabled) {
            stopActive();
            return;
          }
          latest.action();
        });
      },
      onPointerUp: stopActive,
      onPointerLeave: stopActive,
      onPointerCancel: stopActive,
      onBlur: stopActive,
      onContextMenu: (event) => {
        if (activeKeyRef.current === key) event.preventDefault();
      },
      onClick: () => {
        if (disabled) return;
        if (activeKeyRef.current === key) activeKeyRef.current = null;
        controllerRef.current.consumeClick(action);
      },
    };
  };

  return { bindHoldRepeat };
};
