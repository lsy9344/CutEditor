# 2027 가족사진 달력

세로 4×6인치(101.6×152.4mm) 인화용입니다. 모든 디자인의 사진 칸은 비어 있습니다.

| 한 장의 기간 | 월 구성 | 디자인당 장수 | 장당 사진 | 총 장수 |
| --- | --- | ---: | ---: | ---: |
| [3개월](3-month/) | 1–3월, 4–6월, 7–9월, 10–12월 | 4 | 3 | 32 |
| [6개월](6-month/) | 1–6월, 7–12월 | 2 | 3 | 16 |
| 12개월 | 1–12월 | 1 | 6 | 8 |

## 선택과 합성

1. [catalog.json](catalog.json)의 `categories`에서 `monthsPerPage`(3, 6, 12)를 선택합니다.
2. `styles`에서 디자인을 고른 뒤 `pages`의 `startMonth`와 `endMonth`로 월 범위를 고릅니다. 12개월 파일은 기존 경로를 유지합니다.
3. 목록에는 `preview`의 JPG를 표시합니다. 인물 사진이 없는 1200×1800px 미리보기로, 사진 자리를 단색으로 표시했습니다.
4. 편집할 때는 `template`의 JSON을 읽습니다. 좌측 상단 기준 mm 단위로 정의된 `slots`에 사진을 채우고 `overlay`의 투명 PNG를 전체 캔버스에 덮습니다. 슬롯은 외접 사각형이며 실제 모양은 PNG가 결정합니다.

PNG는 2400×3600px, 600dpi입니다. 투명도를 유지하려면 JPG 대신 PNG를 사용하세요. 일요일부터 시작하고 토요일과 일요일을 색으로 구분합니다. 공휴일 표시는 없습니다.

## 디자인별 미리보기

| 디자인 | 3개월 | 6개월 | 12개월 |
| --- | --- | --- | --- |
| 01 크레용 | [1–3월](3-month/01-Crayon-01-03.jpg) | [1–6월](6-month/01-Crayon-01-06.jpg) | [연간](01-Crayon.jpg) |
| 02 숲속 수채화 | [1–3월](3-month/02-Woodland-01-03.jpg) | [1–6월](6-month/02-Woodland-01-06.jpg) | [연간](02-Woodland.jpg) |
| 03 별빛 여행 | [1–3월](3-month/03-Starlight-01-03.jpg) | [1–6월](6-month/03-Starlight-01-06.jpg) | [연간](03-Starlight.jpg) |
| 04 프렌치 피크닉 | [1–3월](3-month/04-Picnic-01-03.jpg) | [1–6월](6-month/04-Picnic-01-06.jpg) | [연간](04-Picnic.jpg) |
| 05 모노크롬 | [1–3월](3-month/05-Awaiting-01-03.jpg) | [1–6월](6-month/05-Awaiting-01-06.jpg) | [연간](05-Awaiting.jpg) |
| 06 첫 사계절 | [1–3월](3-month/06-First-Year-01-03.jpg) | [1–6월](6-month/06-First-Year-01-06.jpg) | [연간](06-First-Year.jpg) |
| 07 지중해 여행 | [1–3월](3-month/07-Riviera-01-03.jpg) | [1–6월](6-month/07-Riviera-01-06.jpg) | [연간](07-Riviera.jpg) |
| 08 핑크 리본 | [1–3월](3-month/08-Ribbon-01-03.jpg) | [1–6월](6-month/08-Ribbon-01-06.jpg) | [연간](08-Ribbon.jpg) |
