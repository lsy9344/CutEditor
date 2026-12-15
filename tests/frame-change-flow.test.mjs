import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getCategorySelectionOutcome,
  getFrameSelectionDecision,
  getLayoutSelectionDecision,
  normalizeFrameType,
} from '../src/utils/frameChangeFlow.ts';

const CRAYON_3M_JAN = 'calendar-2027-4x6-3m-01-Crayon-01';
const CRAYON_3M_APR = 'calendar-2027-4x6-3m-01-Crayon-04';

test('편집 내용이 있으면 프레임 변경 전에 확인이 필요하다', () => {
  const decision = getFrameSelectionDecision({
    rawFrameType: '4v_2',
    currentLayout: { id: '1l', kind: 'frame' },
    hasContent: true,
  });

  assert.deepEqual(decision, {
    kind: 'confirm',
    frameType: '4v_2',
    photoHandling: 'keep-same-slot',
  });
});

test('달력 장이 열려 있고 편집 내용이 있으면 프레임으로 바꾸기 전에 확인한다', () => {
  const decision = getFrameSelectionDecision({
    rawFrameType: '4v_1',
    currentLayout: { id: CRAYON_3M_JAN, kind: 'calendar' },
    hasContent: true,
  });

  assert.deepEqual(decision, { kind: 'confirm', frameType: '4v_1', photoHandling: 'keep-same-slot' });
});

test('같은 프레임을 다시 고르면 바꾸지 않고 편집 화면으로 간다', () => {
  const decision = getFrameSelectionDecision({
    rawFrameType: '6v',
    currentLayout: { id: '6v_1', kind: 'frame' },
    hasContent: true,
  });

  assert.deepEqual(decision, { kind: 'activate-editor' });
});

test('처음 고르는 프레임은 확인 없이 바로 적용한다', () => {
  const decision = getFrameSelectionDecision({ rawFrameType: '4v_1', currentLayout: null, hasContent: false });

  assert.deepEqual(decision, { kind: 'apply', frameType: '4v_1', photoHandling: 'keep-same-slot' });
});

// 스펙 '틀 바꾸기 규칙' 표: 지금 틀 → 새 틀마다 사진 처리 방식
test('프레임 → 프레임은 같은 번호 칸의 사진을 남긴다', () => {
  const decision = getLayoutSelectionDecision({
    currentLayout: { id: '4v_1', kind: 'frame' },
    nextLayout: { id: '6v_1', kind: 'frame' },
    hasContent: true,
  });

  assert.deepEqual(decision, { kind: 'confirm', photoHandling: 'keep-same-slot' });
});

test('프레임 → 달력 장은 같은 번호 칸의 사진을 남긴다', () => {
  const decision = getLayoutSelectionDecision({
    currentLayout: { id: '6v_1', kind: 'frame' },
    nextLayout: { id: CRAYON_3M_JAN, kind: 'calendar' },
    hasContent: true,
  });

  assert.deepEqual(decision, { kind: 'confirm', photoHandling: 'keep-same-slot' });
});

test('달력 장 → 프레임은 같은 번호 칸의 사진을 남긴다', () => {
  const decision = getLayoutSelectionDecision({
    currentLayout: { id: CRAYON_3M_JAN, kind: 'calendar' },
    nextLayout: { id: '6v_1', kind: 'frame' },
    hasContent: false,
  });

  assert.deepEqual(decision, { kind: 'apply', photoHandling: 'keep-same-slot' });
});

test('달력 장 → 다른 달력 장은 디자인·개월 수·월 범위 무엇이 달라도 사진을 모두 비운다', () => {
  const otherPages = [
    CRAYON_3M_APR, // 월 범위
    'calendar-2027-4x6-3m-02-Woodland-01', // 디자인
    'calendar-2027-4x6-6m-01-Crayon-01', // 개월 수
  ];
  for (const nextID of otherPages) {
    const decision = getLayoutSelectionDecision({
      currentLayout: { id: CRAYON_3M_JAN, kind: 'calendar' },
      nextLayout: { id: nextID, kind: 'calendar' },
      hasContent: true,
    });
    assert.deepEqual(decision, { kind: 'confirm', photoHandling: 'clear-all' }, nextID);
  }
});

test('같은 달력 장은 바꾸지 않고 편집 화면으로 간다', () => {
  const decision = getLayoutSelectionDecision({
    currentLayout: { id: CRAYON_3M_JAN, kind: 'calendar' },
    nextLayout: { id: CRAYON_3M_JAN, kind: 'calendar' },
    hasContent: true,
  });

  assert.deepEqual(decision, { kind: 'activate-editor' });
});

test('내용이 없으면 달력끼리도 확인 없이 바로 바꾼다', () => {
  const decision = getLayoutSelectionDecision({
    currentLayout: { id: CRAYON_3M_JAN, kind: 'calendar' },
    nextLayout: { id: CRAYON_3M_APR, kind: 'calendar' },
    hasContent: false,
  });

  assert.deepEqual(decision, { kind: 'apply', photoHandling: 'clear-all' });
});

test('옵션이 하나뿐인 카테고리도 우선 갤러리 상태를 유지한다', () => {
  const outcome = getCategorySelectionOutcome({
    selectedCategory: null,
    category: '9컷',
    options: ['9v_1'],
  });

  assert.deepEqual(outcome, {
    nextCategory: '9컷',
    nextCanvasMode: 'gallery',
    autoSelectFrame: null,
  });
});

test('옛 프레임 이름은 새 프레임 이름으로 정규화된다', () => {
  assert.equal(normalizeFrameType('2v'), '2v_1');
  assert.equal(normalizeFrameType('4v'), '4v_1');
  assert.equal(normalizeFrameType('6v'), '6v_1');
  assert.equal(normalizeFrameType('9v'), '9v_1');
});
