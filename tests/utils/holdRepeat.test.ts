import test from "node:test";
import assert from "node:assert/strict";

import { createHoldRepeatController, HOLD_REPEAT_DELAY_MS, HOLD_REPEAT_INTERVAL_MS } from "../../src/utils/holdRepeat.ts";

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

test("300ms 이상 꾹 누르면 연속 실행되고, 손을 뗄 때 오는 click은 중복 실행하지 않는다", () => {
  const fake = createFakeScheduler();
  const controller = createHoldRepeatController(fake.scheduler);
  let count = 0;
  const increment = () => { count += 1; };

  controller.start(increment);
  assert.equal(fake.fireTimeout(), true);
  assert.equal(count, 1);
  assert.equal(fake.intervals.size, 1);
  assert.equal([...fake.intervals.values()][0].ms, HOLD_REPEAT_INTERVAL_MS);

  fake.fireInterval();
  fake.fireInterval();
  assert.equal(count, 3);

  controller.stop();
  assert.equal(fake.intervals.size, 0);

  // 손을 뗄 때 브라우저가 보내는 click은 중복 실행하지 않아야 합니다.
  controller.consumeClick(increment);
  assert.equal(count, 3);

  // 그다음 짧은 click은 정상 실행됩니다.
  controller.consumeClick(increment);
  assert.equal(count, 4);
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
