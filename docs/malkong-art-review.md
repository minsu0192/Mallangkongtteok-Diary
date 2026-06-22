# 말콩이 아트 검수 절차

## 검수 화면

```bash
npm run dev
```

개발 서버에서 `/?art-review=1`로 접속하면 12종 기본 모습, 밝고 어두운 배경, 공용 표정 10종을 확인할 수 있습니다. 이 화면은 개발 모드에서만 열립니다.

정적 비교 시트는 `art/review/malkong-contact-sheet.png`에 생성됩니다. 편집 가능한 원본은 `art/malkongs`와 `art/faces`의 SVG 파일입니다.

## 수정과 재생성

SVG 생성 규칙이나 품종별 특징을 수정한 뒤 다음 명령으로 원본과 런타임 PNG를 다시 만듭니다.

```bash
npm run art:generate
npm run art:validate
npm run build:web
```

생성된 PNG를 직접 수정하지 않습니다. SVG 또는 생성 스크립트를 수정해야 다음 생성에서도 변경이 유지됩니다.

## 승인 기준

- 이름 없이도 귀, 얼굴 무늬, 수염, 꼬리 중 두 가지 이상으로 품종을 구분할 수 있어야 합니다.
- 모든 눈은 점 또는 수평선 형태여야 합니다.
- 실제 크기와 어두운 배경에서 얼굴과 외곽선이 뭉개지지 않아야 합니다.
- 10개 표정에서 눈과 입이 몸통 기준점에서 벗어나지 않아야 합니다.
- 네 공간의 배경과 함께 보았을 때 캐릭터가 뜨거나 묻히지 않아야 합니다.

## 출시 승인

검수 완료 후 `src/malkongArt.ts`의 공통 `artStatus`를 `approved`로 변경합니다. 실제 출시 명령은 승인 전에는 실패하도록 설정되어 있습니다.

```bash
npm run art:validate:release
npm run build
```

승인 전 상태에서 출시 검증이 실패하는 것은 정상 동작입니다.
