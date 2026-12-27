import test from "node:test";
import assert from "node:assert/strict";

import { readFileSync } from "node:fs";
import {
  createHoldRepeatController,
  HOLD_REPEAT_CLICK_SUPPRESS_MS,
  HOLD_REPEAT_DELAY_MS,
  HOLD_REPEAT_INTERVAL_MS,
} from "../../src/utils/holdRepeat.ts";

const createFakeScheduler = () => {
  let nextId = 1;
  const timeouts = new Map<number, { callback: () => void; ms: number }>();
  const intervals = new Map<number, { callback: () => void; ms: number }>();

  return {
    timeouts,
    intervals,
    scheduler: {
      setTimeoutFn: (callback: () => void, ms: number) => {
        const id = nextId++;
        timeouts.set(id, { callback, ms });
        return id as unknown as ReturnType<typeof setTimeout>;
      },
      clearTimeoutFn: (id: ReturnType<typeof setTimeout>) => {
        timeouts.delete(id as unknown as number);
      },
      setIntervalFn: (callback: () => void, ms: number) => {
        const id = nextId++;
        intervals.set(id, { callback, ms });
        return id as unknown as ReturnType<typeof setInterval>;
      },
      clearIntervalFn: (id: ReturnType<typeof setInterval>) => {
        intervals.delete(id as unknown as number);
      },
    },
    fireTimeout: () => {
      const first = timeouts.entries().next();
      if (first.done) return false;
      const [id, entry] = first.value;
      timeouts.delete(id);
      entry.callback();
      return true;
    },
    fireInterval: () => {
      const first = intervals.values().next();
      if (first.done) return false;
      first.value.callback();
      return true;
    },
  };
};

test("짧게 눌렀다 떼면(300ms 전) 연속 실행 없이 click으로 한 번만 실행된다", () => {
  const fake = createFakeScheduler();
  const controller = createHoldRepeatController(fake.scheduler);
  let count = 0;

  controller.start(() => { count += 1; });
  assert.equal(fake.timeouts.size, 1);
  assert.equal([...fake.timeouts.values()][0].ms, HOLD_REPEAT_DELAY_MS);

  controller.stop();
  assert.equal(fake.timeouts.size, 0);
  assert.equal(count, 0);

  controller.consumeClick(() => { count += 1; });
  assert.equal(count, 1);
});

test("300ms 이상 꾹 누르면 연속 실행되고, 버튼 위에서 손을 뗄 때 오는 같은 버튼 click은 중복 실행하지 않는다", () => {
  const fake = createFakeScheduler();
  const controller = createHoldRepeatController(fake.scheduler);
  let count = 0;
  const increment = () => { count += 1; };

  controller.start(increment, "plus");
  assert.equal(fake.fireTimeout(), true);
  assert.equal(count, 1);
  assert.equal(fake.intervals.size, 1);
  assert.equal([...fake.intervals.values()][0].ms, HOLD_REPEAT_INTERVAL_MS);

  fake.fireInterval();
  fake.fireInterval();
  assert.equal(count, 3);

  controller.stop({ suppressNextClick: true });
  assert.equal(fake.intervals.size, 0);

  // 손을 뗄 때 브라우저가 보내는 같은 버튼의 click은 중복 실행하지 않아야 합니다.
  controller.consumeClick(increment, "plus");
  assert.equal(count, 3);

  // 그다음 짧은 click은 정상 실행됩니다.
  controller.consumeClick(increment, "plus");
  assert.equal(count, 4);
});

test("꾹 누르다 포인터 이탈·비활성화로 중단(click 없음)된 뒤에도 다음 키보드/다른 버튼 클릭을 삼키지 않는다", () => {
  const fake = createFakeScheduler();
  const controller = createHoldRepeatController(fake.scheduler);
  let plusCount = 0;
  let minusCount = 0;

  // 1) 포인터 이탈/비활성화(stop 기본값 suppressNextClick: false) 뒤 곧바로 다른 버튼 키보드 활성화
  controller.start(() => { plusCount += 1; }, "plus");
  fake.fireTimeout();
  assert.equal(plusCount, 1);

  controller.stop();
  controller.consumeClick(() => { minusCount += 1; }, "minus");
  assert.equal(minusCount, 1, "중단된 꾹 누르기가 다음 버튼의 첫 클릭을 삼키면 안 됩니다");

  // 2) 버튼 위에서 pointerup(suppressNextClick: true) 후에도 다른 버튼 클릭은 막지 않아야 합니다.
  controller.start(() => { plusCount += 1; }, "plus");
  fake.fireTimeout();
  controller.stop({ suppressNextClick: true });
  controller.consumeClick(() => { minusCount += 1; }, "minus");
  assert.equal(minusCount, 2, "다른 버튼 키의 클릭은 억제하면 안 됩니다");

  // 3) pointerup 후 click이 오지 않으면 정리 타이머가 억제를 해제해 다음 키보드 입력을 살립니다.
  controller.start(() => { plusCount += 1; }, "plus");
  fake.fireTimeout();
  controller.stop({ suppressNextClick: true });
  assert.equal(fake.fireTimeout(), true, "억제 자동 해제 타이머가 예약되어야 합니다");
  controller.consumeClick(() => { plusCount += 1; }, "plus");
  assert.equal(plusCount, 4, "같은 턴에 click이 안 온 뒤의 키보드 입력은 정상 실행되어야 합니다");
});

test("updateAction으로 렌더마다 최신 콜백을 갈아 끼우면 꾹 누르는 동안 옛 상태를 쓰지 않는다", () => {
  const fake = createFakeScheduler();
  const controller = createHoldRepeatController(fake.scheduler);
  const values: number[] = [];

  controller.start(() => values.push(1));
  controller.updateAction(() => values.push(2));
  fake.fireTimeout();

  controller.updateAction(() => values.push(3));
  fake.fireInterval();

  controller.updateAction(() => values.push(4));
  fake.fireInterval();

  controller.stop();
  assert.deepEqual(values, [2, 3, 4]);
});

test("키보드 활성화(start 없이 consumeClick)와 연속 start 호출도 타이머 누수 없이 동작한다", () => {
  const fake = createFakeScheduler();
  const controller = createHoldRepeatController(fake.scheduler);
  let count = 0;

  controller.consumeClick(() => { count += 1; });
  assert.equal(count, 1);

  controller.start(() => { count += 10; });
  controller.start(() => { count += 100; });
  assert.equal(fake.timeouts.size, 1, "이전 타이머는 정리되어야 합니다");

  fake.fireTimeout();
  controller.stop();
  assert.equal(count, 101);
  assert.equal(fake.timeouts.size, 0);
  assert.equal(fake.intervals.size, 0);
});

test("꾹 누르다 버튼 밖으로 나갔다 다시 들어와 뗄 때(pause → stop suppress)도 중복 click을 막고, 밖에서 떼면 막지 않는다", () => {
  const fake = createFakeScheduler();
  const controller = createHoldRepeatController(fake.scheduler);
  let count = 0;
  const increment = () => { count += 1; };

  // 1) 반복 시작 → 버튼 밖 이탈(pause) → 재진입 후 버튼 위에서 뗌(suppressNextClick: true) → 직후 click 무시
  controller.start(increment, "plus");
  fake.fireTimeout();
  assert.equal(count, 1);

  controller.pause();
  assert.equal(controller.isHolding(), false);
  assert.equal(fake.intervals.size, 0, "버튼 밖으로 나가면 연속 반복 타이머는 즉시 멈춰야 합니다");

  controller.stop({ suppressNextClick: true });
  const suppressTimer = [...fake.timeouts.values()][0];
  assert.equal(suppressTimer?.ms, HOLD_REPEAT_CLICK_SUPPRESS_MS, "모바일 지연 click 경합을 막기 위해 400ms 억제 창을 둡니다");
  controller.consumeClick(increment, "plus");
  assert.equal(count, 1, "이탈 후 재진입해 뗄 때 브라우저가 보내는 click은 중복 실행하면 안 됩니다");

  // 2) 반복 시작 → 버튼 밖 이탈(pause) → 버튼 밖에서 뗌(suppressNextClick: false) → 다음 입력은 즉시 실행
  controller.start(increment, "plus");
  fake.fireTimeout();
  assert.equal(count, 2);

  controller.pause();
  controller.stop({ suppressNextClick: false });
  controller.consumeClick(increment, "plus");
  assert.equal(count, 3, "버튼 밖에서 뗀 뒤의 다음 클릭은 정상 실행되어야 합니다");

  // 3) 억제 창 안에서도 clearSuppression(키보드 Enter/Space) 뒤에는 즉시 실행된다
  controller.start(increment, "plus");
  fake.fireTimeout();
  controller.stop({ suppressNextClick: true });
  controller.clearSuppression();
  controller.consumeClick(increment, "plus");
  assert.equal(count, 5, "키보드 활성화 직전 억제가 해제되어 클릭이 삼켜지지 않아야 합니다");
});

test("활성 hold 중에 다른 버튼의 consumeClick이 도착해도 활성 타이머와 종료 뒤 click 억제를 깨뜨리지 않는다", () => {
  const fake = createFakeScheduler();
  const controller = createHoldRepeatController(fake.scheduler);
  let plusCount = 0;
  let minusCount = 0;
  const incPlus = () => { plusCount += 1; };
  const incMinus = () => { minusCount += 1; };

  // 1) delay 대기 중 다른 버튼 클릭이 와도 plus hold가 살아 남아야 함
  controller.start(incPlus, "plus");
  controller.consumeClick(incMinus, "minus");
  assert.equal(minusCount, 1);
  assert.equal(controller.isHolding(), true, "다른 버튼 클릭이 활성 hold를 꺼뜨리면 안 됩니다");
  assert.equal(fake.fireTimeout(), true, "plus delay 타이머가 살아 있어야 합니다");
  assert.equal(plusCount, 1);

  // 2) interval 반복 중 다른 버튼 클릭이 와도 반복이 계속되고, plus 종료 뒤 중복 click 억제도 유지되어야 함
  controller.consumeClick(incMinus, "minus");
  assert.equal(minusCount, 2);
  assert.equal(controller.isHolding(), true);
  assert.equal(fake.fireInterval(), true, "plus interval 타이머가 살아 있어야 합니다");
  assert.equal(plusCount, 2);

  controller.stop({ suppressNextClick: true });

  // 3) plus 억제 창 안에서 다른 버튼 클릭이 먼저 도착해도 plus의 억제 상태가 지워지면 안 됨
  controller.consumeClick(incMinus, "minus");
  assert.equal(minusCount, 3);
  controller.consumeClick(incPlus, "plus");
  assert.equal(plusCount, 2, "다른 버튼 클릭 뒤 도착한 plus의 합성 click은 여전히 억제되어야 합니다");

  // 4) clearSuppression(otherKey)는 plus 억제를 지우지 않고, clearSuppression('plus')만 지운다
  controller.start(incPlus, "plus");
  fake.fireTimeout();
  assert.equal(plusCount, 3);
  controller.stop({ suppressNextClick: true });
  controller.clearSuppression("minus");
  controller.consumeClick(incPlus, "plus");
  assert.equal(plusCount, 3, "다른 버튼 키의 clearSuppression은 plus 억제를 풀면 안 됩니다");

  controller.start(incPlus, "plus");
  fake.fireTimeout();
  assert.equal(plusCount, 4);
  controller.stop({ suppressNextClick: true });
  controller.clearSuppression("plus");
  controller.consumeClick(incPlus, "plus");
  assert.equal(plusCount, 5, "같은 버튼 키의 clearSuppression 뒤에는 즉시 실행되어야 합니다");

  // 5) minus 종료 직후(억제 창 안) 다른 버튼(plus)의 start·짧은 stop이 먼저 와도 minus의 지연 click 억제가 유지되어야 함
  controller.start(incMinus, "minus");
  fake.fireTimeout();
  assert.equal(minusCount, 4);
  controller.stop({ suppressNextClick: true });

  controller.start(incPlus, "plus");
  controller.consumeClick(incMinus, "minus");
  assert.equal(minusCount, 4, "다른 버튼이 hold를 시작했더라도 이전 버튼의 지연 합성 click은 억제되어야 합니다");
  assert.equal(controller.isHolding(), true, "지연 click 억제가 새로 시작한 plus hold를 끊으면 안 됩니다");
  assert.equal(fake.fireTimeout(), true);
  assert.equal(plusCount, 6);
  controller.stop({ suppressNextClick: false });
});

test("동일 버튼 hold 해제 직후 빠른 재터치 중 도착한 지연 click은 새 hold를 끊지 않고 억제하며, 지연 click 없는 정상 빠른 단일 탭은 실행된다", () => {
  const fake = createFakeScheduler();
  const controller = createHoldRepeatController(fake.scheduler);
  let plusCount = 0;
  const incPlus = () => { plusCount += 1; };

  const fireFirstTimeoutWithMs = (targetMs: number) => {
    for (const [id, entry] of fake.timeouts.entries()) {
      if (entry.ms === targetMs) {
        fake.timeouts.delete(id);
        entry.callback();
        return true;
      }
    }
    return false;
  };

  // 1) hold → 해제(suppressNextClick: true) → 동일 버튼 빠른 재터치(start) 중 지연 합성 click 도착
  controller.start(incPlus, "plus");
  assert.equal(fireFirstTimeoutWithMs(HOLD_REPEAT_DELAY_MS), true);
  assert.equal(plusCount, 1);
  controller.stop({ suppressNextClick: true });

  // 새 포인터가 곧바로 동일 버튼을 누름: 직전 hold의 400ms 억제 타이머가 지워지지 않고 살아 있어야 함
  controller.start(incPlus, "plus");
  assert.equal(fake.timeouts.size, 2, "억제 해제 타이머(400ms)와 새 hold 지연 타이머(300ms)가 모두 유지되어야 합니다");

  // 새 포인터가 손을 떼기 전에 직전 hold의 지연 click(Safari MouseEvent / 이전 pointerId)이 도착 → 억제 소비하되 새 hold는 유지
  controller.consumeClick(incPlus, "plus", { preserveActiveHold: true });
  assert.equal(plusCount, 1, "직전 hold의 지연 click이 중복 실행되면 안 됩니다");
  assert.equal(controller.isHolding(), true, "지연 click 억제가 새 활성 hold를 끊으면 안 됩니다");

  // 억제가 이미 소비된 뒤 별도 키보드/다른 손가락 탭(preserveActiveHold: true)은 활성 hold를 유지하면서 실행됨
  controller.consumeClick(incPlus, "plus", { preserveActiveHold: true });
  assert.equal(plusCount, 2, "억제 대상이 아닌 독립 click은 활성 hold 중에도 실행되어야 합니다");
  assert.equal(controller.isHolding(), true, "독립 click이 활성 hold를 끊으면 안 됩니다");

  // 새 hold의 300ms 지연 타이머가 정상 발동하고, 해제 뒤 trailing click은 다시 억제됨
  assert.equal(fireFirstTimeoutWithMs(HOLD_REPEAT_DELAY_MS), true);
  assert.equal(plusCount, 3);
  controller.stop({ suppressNextClick: true });
  controller.consumeClick(incPlus, "plus");
  assert.equal(plusCount, 3, "새 hold 해제 뒤의 trailing click은 억제되어야 합니다");

  // 2) hold → 해제 후 지연 click 없이 곧바로 정상 빠른 단일 탭(start → 300ms 전 stop → click)은 먹히지 않고 실행됨
  controller.start(incPlus, "plus");
  assert.equal(fireFirstTimeoutWithMs(HOLD_REPEAT_DELAY_MS), true);
  assert.equal(plusCount, 4);
  controller.stop({ suppressNextClick: true });

  controller.start(incPlus, "plus");
  controller.stop({ suppressNextClick: true });
  controller.consumeClick(incPlus, "plus");
  assert.equal(plusCount, 5, "지연 click 없이 이어진 정상 빠른 단일 탭은 반드시 실행되어야 합니다");

  // 3) 빠른 재터치 시 직전 hold의 억제 창이 연장되지 않고 남은 시간만 유지됨을 검증
  let now = 1000;
  const timedFake = createFakeScheduler();
  const timedController = createHoldRepeatController({ ...timedFake.scheduler, nowFn: () => now });
  let timedCount = 0;
  const incTimed = () => { timedCount += 1; };

  timedController.start(incTimed, "plus");
  timedFake.fireTimeout();
  timedController.stop({ suppressNextClick: true });
  assert.equal(timedCount, 1);

  now += 350; // 400ms 억제 창 중 350ms 경과 → 남은 시간 50ms만 유지되어야 함
  timedController.start(incTimed, "plus");
  const scheduledMs = [...timedFake.timeouts.values()].map((entry) => entry.ms);
  assert.deepEqual(scheduledMs, [HOLD_REPEAT_DELAY_MS, 50], "재터치 시 억제 창은 연장되지 않고 남은 시간만 보존되어야 합니다");

  now += 60; // 이미 400ms 만료 후 재터치하면 억제가 즉시 정리됨
  timedController.start(incTimed, "plus");
  assert.deepEqual([...timedFake.timeouts.values()].map((entry) => entry.ms), [HOLD_REPEAT_DELAY_MS]);
  timedController.stop();
});

test("재사용 pointerId 지연 click, 재터치 취소(pointercancel·blur), 다른 포인터 초단기 탭 뒤 이전 포인터 지연 click도 정확히 억제한다", () => {
  const fake = createFakeScheduler();
  const controller = createHoldRepeatController(fake.scheduler);
  let count = 0;
  const inc = () => { count += 1; };

  const fireDelay = () => {
    for (const [id, entry] of fake.timeouts.entries()) {
      if (entry.ms === HOLD_REPEAT_DELAY_MS) {
        fake.timeouts.delete(id);
        entry.callback();
        return true;
      }
    }
    return false;
  };

  // 1) 마우스/단일터치 재사용 pointerId(1): hold 해제 후 곧바로 pointerId 1 재터치 중 지연 click(1) 도착 → 억제 + 새 hold 유지
  controller.start(inc, "plus");
  assert.equal(fireDelay(), true);
  assert.equal(count, 1);
  controller.stop({ suppressNextClick: true, pointerId: 1 });

  controller.start(inc, "plus");
  assert.equal(controller.consumeSuppressedClick("plus", 1), true, "재사용 pointerId의 지연 click은 활성 hold를 끊지 않고 소비되어야 합니다");
  assert.equal(controller.isHolding(), true, "지연 click 소비 뒤에도 새 hold가 살아 있어야 합니다");
  assert.equal(fireDelay(), true);
  assert.equal(count, 2);
  controller.stop({ suppressNextClick: true, pointerId: 1 });
  // 소비되지 않은 새 hold 억제 상태에서 pointerId 1이 정상 짧은 탭하면 억제가 풀리고 실행됨
  controller.start(inc, "plus");
  controller.stop({ suppressNextClick: true, pointerId: 1 });
  controller.consumeClick(inc, "plus", { pointerId: 1 });
  assert.equal(count, 3, "같은 pointerId의 정상 짧은 탭은 먹히지 않고 실행되어야 합니다");

  // 2) hold 해제 직후 빠른 재터치가 반복 전 취소(pointercancel·blur → suppressNextClick: false)돼도 직전 hold 억제는 유지됨
  controller.start(inc, "plus");
  assert.equal(fireDelay(), true);
  assert.equal(count, 4);
  controller.stop({ suppressNextClick: true, pointerId: 10 });

  controller.start(inc, "plus");
  controller.stop({ suppressNextClick: false });
  controller.consumeClick(inc, "plus", { pointerId: null });
  assert.equal(count, 4, "반복 전 취소된 재터치가 직전 hold의 지연 click 억제를 지우면 안 됩니다");

  // 3) 포인터 20 hold 해제 직후 포인터 21이 아주 짧게 탭(start → stop)한 뒤에야 포인터 20의 지연 click(20)이 도착해도 걸러내고 21은 실행함
  controller.start(inc, "plus");
  assert.equal(fireDelay(), true);
  assert.equal(count, 5);
  controller.stop({ suppressNextClick: true, pointerId: 20 });

  controller.start(inc, "plus");
  controller.stop({ suppressNextClick: true, pointerId: 21 });
  controller.consumeClick(inc, "plus", { pointerId: 20 });
  assert.equal(count, 5, "이전 포인터(20)의 지연 click은 포인터 21 짧은 탭 뒤에도 억제되어야 합니다");
  controller.consumeClick(inc, "plus", { pointerId: 21 });
  assert.equal(count, 6, "포인터 21의 정상 짧은 탭 click은 반드시 1회 실행되어야 합니다");

  // 4) 포인터 30 hold 해제 → 포인터 31 짧은 탭 → Safari처럼 pointerId 없는 click이 오면 포인터 31의 정상 탭으로 실행됨
  controller.start(inc, "plus");
  assert.equal(fireDelay(), true);
  assert.equal(count, 7);
  controller.stop({ suppressNextClick: true, pointerId: 30 });

  controller.start(inc, "plus");
  controller.stop({ suppressNextClick: true, pointerId: 31 });
  controller.consumeClick(inc, "plus", { pointerId: null });
  assert.equal(count, 8, "다른 포인터 짧은 탭 뒤 pointerId 없는 Safari click은 정상 실행되어야 합니다");
});

test("useHoldRepeat는 렌더마다 컨트롤러를 재생성하지 않고 lazy useState로 1회만 생성하며 멀티포인터를 일관되게 격리한다", () => {
  const hookSource = readFileSync("src/hooks/useHoldRepeat.ts", "utf8");
  assert.match(hookSource, /useState\(createHoldRepeatController\)/);
  assert.doesNotMatch(hookSource, /useRef\(createHoldRepeatController\(\)\)/);
  assert.match(hookSource, /if \(activePointerIdRef\.current !== null && activePointerIdRef\.current !== event\.pointerId\) return;/);
  assert.match(hookSource, /onPointerLeave:\s*\(event\)\s*=>\s*pauseActive\(key,\s*event\.pointerId\)/);
  assert.match(hookSource, /onPointerCancel:\s*\(event\)\s*=>\s*\{[\s\S]*isOtherPointer\(event\.pointerId\)/);
  assert.match(hookSource, /onBlur:\s*\(\)\s*=>\s*\{\s*if \(activeKeyRef\.current === key\) cancelActive\(\);\s*\}/);
  assert.match(hookSource, /if \(activeKeyRef\.current !== null && activeKeyRef\.current !== key\)/);
  assert.match(hookSource, /controller\.consumeSuppressedClick\(key, clickPointerId\)/);
  assert.match(hookSource, /controller\.consumeClick\(action, key, \{ preserveActiveHold: true, pointerId: clickPointerId \}\)/);
});
