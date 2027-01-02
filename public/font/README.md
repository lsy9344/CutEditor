# Font Directory

편집용 글꼴은 원래 문자 범위와 파일 이름을 유지한 WOFF2로 배포합니다.
`npm run dev`와 `npm run build`가 `fonts.json`을 다시 만듭니다.
같은 이름의 TTF도 인식하지만 두 파일이 있으면 WOFF2를 목록에 넣습니다.
Vite가 이 폴더 전체를 복사하므로 원본과 변환본을 함께 두지 마세요.

본고딕은 가변 글꼴 하나만 사용합니다. 튜토리얼 제작용 Light 원본은
`scripts/tutorial-assets/`에 있습니다.
