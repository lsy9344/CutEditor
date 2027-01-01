# 내 사진 스티커 모델

| 파일 | 출처 | 라이선스 | 크기(바이트) | SHA-256 |
|---|---|---|---|---|
| selfie_multiclass_256x256.c6748b1253a99067.tflite | https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite | Apache-2.0 (https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Multiclass%20Segmentation.pdf) | 16371837 | c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0 |
| magic_touch.e24338a717c1b7ad.tflite | https://storage.googleapis.com/mediapipe-models/interactive_segmenter/magic_touch/float32/1/magic_touch.tflite | Apache-2.0 (https://storage.googleapis.com/mediapipe-assets/Model%20Card%20MagicTouch.pdf) | 6227884 | e24338a717c1b7ad8d159666677ef400babb7f33b8ad60c4d96db4ecf694cd25 |

브라우저가 '내 사진 스티커'를 처음 쓸 때 이 서버에서 내려받습니다. 사진은 외부로 보내지 않습니다.
설계: docs/plans/2026-11-19-photo-edit-upgrade-design.md 7장, docs/plans/2026-11-22-cutout-quality-design.md 4.1

# AI 얼굴 보정 모델

| 파일 | 출처 | 라이선스 | 크기(바이트) | SHA-256 |
|---|---|---|---|---|
| face_landmarker.64184e229b263107.task | https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task | [Apache-2.0](https://huggingface.co/litert-community/MediaPipe-FaceLandmarker) | 3758596 | 64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff |
| blaze_face_full_range.3698b18f063835bc.tflite | https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_full_range/float16/1/blaze_face_full_range.tflite | [Apache-2.0](https://huggingface.co/litert-community/MediaPipe-FaceDetector-BlazeFace-Full-Range) | 1083786 | 3698b18f063835bc609069ef052228fbe86d9c9a6dc8dcb7c7c2d69aed2b181b |

`npm run dev`, `npm test`, `npm run build`를 실행하면 `scripts/prepare-face-models.mjs`가 Google의 버전 1 모델을 `public/mediapipe/face/`에 준비합니다. SHA-256이 일치하는 기존 파일은 재사용하고, 손상된 파일은 검증된 다운로드로 교체합니다. 모델 바이너리는 Git 추적에서 제외됩니다.

브라우저는 얼굴 보정에 필요한 모델을 앱 서버에서 내려받고 사진은 브라우저 안에서 처리합니다.
