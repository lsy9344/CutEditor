// 미세조절 버튼(옮기기·크기·보정 ±)을 꾹 누르고 있으면 일정 시간 뒤 연속 실행하는 순수 제어기입니다.
// 짧게 누르면 기존 click이 한 번만 실행되고, 꾹 눌러 연속 실행이 시작됐다면 손을 뗄 때 오는 click은 건너뛰어 중복 실행을 막습니다.

export const HOLD_REPEAT_DELAY_MS = 300;
export const HOLD_REPEAT_INTERVAL_MS = 85;
// 모바일 브라우저에서 pointerup 직후 합성 click이 지연 도착할 수 있어, 같은 버튼의 직후 click 억제 유지 시간을 둡니다.
export const HOLD_REPEAT_CLICK_SUPPRESS_MS = 400;

type TimerId = ReturnType<typeof setTimeout>;
type IntervalId = ReturnType<typeof setInterval>;

export type HoldRepeatScheduler = {
  delayMs?: number;
  intervalMs?: number;
  clickSuppressMs?: number;
  nowFn?: () => number;
  setTimeoutFn?: (callback: () => void, ms: number) => TimerId;
  clearTimeoutFn?: (id: TimerId) => void;
  setIntervalFn?: (callback: () => void, ms: number) => IntervalId;
  clearIntervalFn?: (id: IntervalId) => void;
};

export type HoldRepeatStopOptions = {
  suppressNextClick?: boolean;
};

export type HoldRepeatConsumeClickOptions = {
  preserveActiveHold?: boolean;
};

export type HoldRepeatController = {
  start: (action: () => void, key?: string) => void;
  updateAction: (action: () => void) => void;
  pause: () => void;
  stop: (options?: HoldRepeatStopOptions) => void;
  clearSuppression: (key?: string) => void;
  consumeClick: (action: () => void, key?: string, options?: HoldRepeatConsumeClickOptions) => void;
  isHolding: () => boolean;
};

export const createHoldRepeatController = ({
  delayMs = HOLD_REPEAT_DELAY_MS,
  intervalMs = HOLD_REPEAT_INTERVAL_MS,
  clickSuppressMs = HOLD_REPEAT_CLICK_SUPPRESS_MS,
  nowFn = () => (typeof performance !== "undefined" ? performance.now() : Date.now()),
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
  let suppressedExpiresAt: number | null = null;
  let didRepeat = false;
  let holding = false;

  const clearSuppressState = () => {
    if (suppressClearTimer !== null) {
      clearTimeoutFn(suppressClearTimer);
      suppressClearTimer = null;
    }
    suppressedKey = null;
    suppressedExpiresAt = null;
  };

  const scheduleSuppressState = (key: string, durationMs: number) => {
    clearSuppressState();
    suppressedKey = key;
    suppressedExpiresAt = nowFn() + durationMs;
    // pointerup 직후 합성 click이 오지 않으면(버튼 비활성화·포인터 이탈 등) 다음 클릭/키보드 입력을 먹지 않게 해제합니다.
    suppressClearTimer = setTimeoutFn(() => {
      suppressClearTimer = null;
      suppressedKey = null;
      suppressedExpiresAt = null;
    }, durationMs);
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
      // 직전 hold의 지연 합성 click 억제 타이머는 새 포인터가 눌려 있는 동안 남은 시간만큼 유지합니다.
      // 억제 창을 연장하지 않으면서 delayTimer 뒤에 다시 등록해 새 hold 타이머가 정상 순서대로 동작하게 합니다.
      let pendingSuppression: { key: string; remainingMs: number } | null = null;
      if (suppressedKey !== null && suppressClearTimer !== null) {
        const remainingMs = suppressedExpiresAt === null
          ? clickSuppressMs
          : Math.max(0, suppressedExpiresAt - nowFn());
        if (remainingMs > 0) {
          pendingSuppression = { key: suppressedKey, remainingMs };
        }
        clearSuppressState();
      }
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
      if (pendingSuppression !== null) {
        scheduleSuppressState(pendingSuppression.key, pendingSuppression.remainingMs);
      }
    },
    updateAction(action: () => void) {
      currentAction = action;
    },
    pause() {
      // 포인터가 버튼 밖으로 나가면 반복만 멈추고, 버튼으로 다시 돌아와 뗄 때의 중복 click 억제를 위해 activeKey·didRepeat는 유지합니다.
      clearTimers();
    },
    stop({ suppressNextClick = false }: HoldRepeatStopOptions = {}) {
      clearTimers();
      if (suppressNextClick && didRepeat && activeKey !== null) {
        scheduleSuppressState(activeKey, clickSuppressMs);
      } else if (activeKey !== null && suppressedKey === activeKey) {
        clearSuppressState();
      }
      didRepeat = false;
      activeKey = null;
    },
    clearSuppression(key?: string) {
      if (key !== undefined && suppressedKey !== key) return;
      clearSuppressState();
    },
    consumeClick(action: () => void, key = "", { preserveActiveHold = false }: HoldRepeatConsumeClickOptions = {}) {
      const shouldSkip = suppressedKey !== null && suppressedKey === key;
      if (shouldSkip) {
        clearSuppressState();
        // suppressedKey는 이미 종료된 직전 hold의 지연 합성 click용이므로,
        // 억제 소비 시 다른 버튼 또는 동일 버튼 빠른 재터치로 이미 시작된 새 활성 hold 타이머는 끊지 않습니다.
        return;
      }
      // 다른 버튼이 꾹 누르기 중이거나, 같은 버튼의 활성 hold를 유지하도록 지정된 독립 click(다른 포인터·키보드 등)은
      // 현재 활성 hold 타이머와 억제 상태를 깨뜨리지 않고 실행합니다.
      if (preserveActiveHold || (activeKey !== null && activeKey !== key)) {
        action();
        return;
      }
      clearTimers();
      didRepeat = false;
      activeKey = null;
      action();
    },
    isHolding() {
      return holding;
    },
  };
};
