// 미세조절 버튼(옮기기·크기·보정 ±)을 꾹 누르고 있으면 일정 시간 뒤 연속 실행하는 순수 제어기입니다.
// 짧게 누르면 기존 click이 한 번만 실행되고, 꾹 눌러 연속 실행이 시작됐다면 손을 뗄 때 오는 click은 건너뛰어 중복 실행을 막습니다.

export const HOLD_REPEAT_DELAY_MS = 300;
export const HOLD_REPEAT_INTERVAL_MS = 85;

type TimerId = ReturnType<typeof setTimeout>;
type IntervalId = ReturnType<typeof setInterval>;

export type HoldRepeatScheduler = {
  delayMs?: number;
  intervalMs?: number;
  setTimeoutFn?: (callback: () => void, ms: number) => TimerId;
  clearTimeoutFn?: (id: TimerId) => void;
  setIntervalFn?: (callback: () => void, ms: number) => IntervalId;
  clearIntervalFn?: (id: IntervalId) => void;
};

export type HoldRepeatStopOptions = {
  suppressNextClick?: boolean;
};

export type HoldRepeatController = {
  start: (action: () => void, key?: string) => void;
  updateAction: (action: () => void) => void;
  stop: (options?: HoldRepeatStopOptions) => void;
  consumeClick: (action: () => void, key?: string) => void;
  isHolding: () => boolean;
};

export const createHoldRepeatController = ({
  delayMs = HOLD_REPEAT_DELAY_MS,
  intervalMs = HOLD_REPEAT_INTERVAL_MS,
  setTimeoutFn = (callback, ms) => setTimeout(callback, ms),
  clearTimeoutFn = (id) => clearTimeout(id),
  setIntervalFn = (callback, ms) => setInterval(callback, ms),
  clearIntervalFn = (id) => clearInterval(id),
}: HoldRepeatScheduler = {}): HoldRepeatController => {
  let delayTimer: TimerId | null = null;
  let repeatTimer: IntervalId | null = null;
  let suppressClearTimer: TimerId | null = null;
  let currentAction: (() => void) | null = null;
  let activeKey: string | null = null;
  let suppressedKey: string | null = null;
  let didRepeat = false;
  let holding = false;

  const clearSuppressState = () => {
    if (suppressClearTimer !== null) {
      clearTimeoutFn(suppressClearTimer);
      suppressClearTimer = null;
    }
    suppressedKey = null;
  };

  const clearTimers = () => {
    if (delayTimer !== null) {
      clearTimeoutFn(delayTimer);
      delayTimer = null;
    }
    if (repeatTimer !== null) {
      clearIntervalFn(repeatTimer);
      repeatTimer = null;
    }
    holding = false;
  };

  return {
    start(action: () => void, key = "") {
      clearTimers();
      clearSuppressState();
      currentAction = action;
      activeKey = key;
      didRepeat = false;
      holding = true;
      delayTimer = setTimeoutFn(() => {
        delayTimer = null;
        if (!holding) return;
        didRepeat = true;
        currentAction?.();
        repeatTimer = setIntervalFn(() => {
          if (!holding) return;
          currentAction?.();
        }, intervalMs);
      }, delayMs);
    },
    updateAction(action: () => void) {
      currentAction = action;
    },
    stop({ suppressNextClick = false }: HoldRepeatStopOptions = {}) {
      clearTimers();
      clearSuppressState();
      if (suppressNextClick && didRepeat && activeKey !== null) {
        suppressedKey = activeKey;
        // pointerup 직후 같은 이벤트 턴에 click이 오지 않으면(버튼 비활성화·포인터 이탈 등) 다음 클릭/키보드 입력을 먹지 않게 해제합니다.
        suppressClearTimer = setTimeoutFn(() => {
          suppressClearTimer = null;
          suppressedKey = null;
        }, 0);
      }
      didRepeat = false;
      activeKey = null;
    },
    consumeClick(action: () => void, key = "") {
      clearTimers();
      const shouldSkip = suppressedKey !== null && suppressedKey === key;
      clearSuppressState();
      didRepeat = false;
      activeKey = null;
      if (shouldSkip) return;
      action();
    },
    isHolding() {
      return holding;
    },
  };
};
