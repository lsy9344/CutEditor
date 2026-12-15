# 2027 가족사진 달력

세로 4×6인치(101.6×152.4mm) 인화용 8종입니다. 각 디자인은 파일명이 같은 세 파일로 구성됩니다.

- JSON은 CutEditor 템플릿입니다. 캔버스는 600dpi이며 여섯 사진 칸의 위치와 크기는 왼쪽 위 기준 mm 단위입니다.
- PNG는 2400×3600px, 600dpi 투명 오버레이입니다. 연도, 날짜, 장식이 포함됩니다.
- JPG는 생성형 AI로 만든 인물 사진을 합성한 1200×1800px, 300dpi 인화 예시입니다.

사진을 각 슬롯에 맞춰 채운 다음 전체 캔버스 위에 PNG를 원래 비율로 덮습니다. 슬롯은 투명 영역 전체를 덮는 직사각형입니다. 하트, 타원, 기울어진 프레임의 외곽선은 PNG가 결정합니다. 배경을 제거한 사진은 슬롯 아래에 원하는 배경색을 깔아 사용합니다.

달력은 일요일부터 시작하며 토요일과 일요일을 색으로 구분합니다. 별도 공휴일 표시는 없습니다.

| 디자인 | 템플릿 | 오버레이 | 인화 예시 |
| --- | --- | --- | --- |
| 01 크레용 | [JSON](01-Crayon.json) | [PNG](01-Crayon.png) | [JPG](01-Crayon.jpg) |
| 02 숲속 수채화 | [JSON](02-Woodland.json) | [PNG](02-Woodland.png) | [JPG](02-Woodland.jpg) |
| 03 별빛 여행 | [JSON](03-Starlight.json) | [PNG](03-Starlight.png) | [JPG](03-Starlight.jpg) |
| 04 프렌치 피크닉 | [JSON](04-Picnic.json) | [PNG](04-Picnic.png) | [JPG](04-Picnic.jpg) |
| 05 모노크롬 | [JSON](05-Awaiting.json) | [PNG](05-Awaiting.png) | [JPG](05-Awaiting.jpg) |
| 06 첫 사계절 | [JSON](06-First-Year.json) | [PNG](06-First-Year.png) | [JPG](06-First-Year.jpg) |
| 07 지중해 여행 | [JSON](07-Riviera.json) | [PNG](07-Riviera.png) | [JPG](07-Riviera.jpg) |
| 08 핑크 리본 | [JSON](08-Ribbon.json) | [PNG](08-Ribbon.png) | [JPG](08-Ribbon.jpg) |
