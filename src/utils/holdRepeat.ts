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

export type HoldRepeatController = {
  start: (action: () => void) => void;
  updateAction: (action: () => void) => void;
  stop: () => void;
  consumeClick: (action: () => void) => void;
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
  let currentAction: (() => void) | null = null;
  let didRepeat = false;
  let holding = false;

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
    start(action: () => void) {
      clearTimers();
      currentAction = action;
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
    stop() {
      clearTimers();
    },
    consumeClick(action: () => void) {
      clearTimers();
      if (didRepeat) {
        didRepeat = false;
        return;
      }
      action();
    },
    isHolding() {
      return holding;
    },
  };
};
