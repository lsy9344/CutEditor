# Architecture

## 런타임/스택
- React + Vite (경량 번들링, TypeScript)
- 렌더링: Konva + react-konva (오브젝트/트랜스폼)
- 고해상도 저장: 메인 스레드에서 Konva Stage를 `toBlob`으로 저장. 세로 프레임은 폭 10cm(가로 프레임은 15cm) @1200dpi, 휴대폰은 폭 한도 적용 (`src/utils/exportBehavior.ts`, `src/utils/stageExport.ts`)
- 상태: `App.tsx`의 React state(`useState`). `src/state/store.ts`는 편집 상태 타입과 초깃값만 제공
- 사람 분리: MediaPipe(`@mediapipe/tasks-vision`)를 브라우저 안에서 실행 (`src/photo/segmentation.ts`)
- 테스트: `node --test` (`npm test`, Node 24 이상, `tests/`)
- 편집 내용 보관: 메모리(React state)만 사용, 브라우저 저장소는 쓰지 않음
- 배포: 정적 호스팅(Vercel/Netlify/Cloudflare Pages)

## 핵심 모듈
- types/frame.ts : 프레임 종류와 칸 배치(px)
- types/editorLayout.ts : 편집기가 고른 틀(프레임 하나 또는 달력 장 하나)의 공통 성질. 캔버스·저장·글씨는 이 성질을 봄
- templates/calendarCatalog.ts : 달력 catalog·장 JSON(mm)을 편집기 틀(논리 px)로 바꾸기
- canvas/ : Konva 캔버스 레이어, 슬롯 드래그/스케일, 가이드, 스냅
- utils/stageExport.ts, utils/exportBehavior.ts : 1200dpi 저장(메인 스레드 Konva)
- photo/ : 사진 보정, 누끼(MediaPipe 사람 분리), 얼룩 지우기
- ui/ : 데스크톱 네비게이션 레일, 프레임 선택 패널, 편집 패널, 튜토리얼 UI
- state/ : 편집 상태 타입·초깃값, 편집 기록, 저장 흐름 (상태 자체는 App의 React state)
- templates/index.ts, export/, workers/ : mm 템플릿 로더, 워커 메시지/타일러, OffscreenCanvas 워커 (호출되지 않는 뼈대)

## 데이터 흐름
사용자 입력 → App의 React state 업데이트 → Konva 캔버스 반영 → (저장 시) 메인 스레드에서 Konva Stage를 1200dpi로 그려 Blob 생성 → 공유/저장/다운로드

## 코어 도구(Python)
- editor_core/units.py: mm↔px 변환 함수
- editor_core/template_validator.py: Template JSON 간이 검증(필수 키, dpi=600, 배열형 체크)
- editor_core/template_loader.py: JSON 로드 + 검증 래퍼

프런트엔드 템플릿(JSON)과 동기화된 검증을 제공하며, 골든 테스트/CI에서 빠르고 결정적인 확인을 수행.

## 폴더 구조(요약)
- src/App.tsx: 편집 상태(React state)와 화면 흐름
- src/state: 편집 상태 타입·초깃값, 편집 기록, 저장 흐름
- src/types: 프레임 종류와 칸 배치(px), 편집기가 고른 틀(editorLayout.ts)
- src/templates: 달력 catalog·장 JSON을 편집기 틀로 바꾸기(calendarCatalog.ts), mm 템플릿 로더/런타임 검증(index.ts, 호출되지 않는 뼈대)
- src/canvas: Konva 캔버스 렌더러(스테이지/트랜스폼)
- src/photo: 사진 보정, 누끼, 얼룩 지우기
- src/export: 워커 메시지/타일러 (호출되지 않는 뼈대)
- src/workers: OffscreenCanvas 렌더 워커 (호출되지 않는 뼈대)
- src/ui: 네비게이션 레일, 프레임 패널, 편집 패널, 튜토리얼
- src/utils: Konva 저장, 프레임 바꾸기 흐름 등 (units.ts의 mm→px 변환은 stickerSizing.ts가 스티커 크기 계산에 쓴다)
- editor_core: 파이썬 코어 유틸 및 테스트
