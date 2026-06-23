# 말랑콩떡 다이어리

하루 한 줄 감정 일기로 내 말랑이를 키우고 12개 폼을 모으는 모바일 우선 힐링 게임 MVP입니다.

## 실행

```bash
npm install
npm run dev
```

## 앱인토스 빌드

```bash
npm run build
```

`npm run build`는 웹 번들을 만든 뒤 앱인토스 콘솔에 업로드할 `.ait` 아티팩트까지 생성합니다.
`granite.config.ts`의 `appName`, `brand.displayName`, `brand.icon`은 콘솔에 등록한 값과 동일해야 합니다.

## 앱인토스 업로드 패키지 생성

```bash
npm run build
node scripts/generate-upload-package.mjs
```

업로드용 파일은 `Toss Upload file/v1`에 생성됩니다.

## MVP 범위

- 오늘 날짜 한 줄 일기 작성
- 내 말랑이 이름 설정과 단일 펫 성장
- 12개 변신 폼 도감과 20pt 해금/변신
- 간식, 선물, 쓰다듬기, 놀이, 재우기, 씻기 돌보기
- 모자/안경/목장식 착용 소품
- 말랑이와 소품 드래그 배치
- 말랑이를 들어올릴 때 쭉 당겨지는 탄성 연출
- 로컬 저장

## 플랫폼 방향

- 1차: 토스 인앱 검증용 웹 게임
- 확장: 같은 웹 코어를 Capacitor로 감싸 App Store / Play Store 출시

## 아트 방향

- 말랑이 원본 기준은 64×64 픽셀입니다.
- 두꺼운 다크 아웃라인, 둥근 실루엣, 볼터치, 단순한 표정을 유지합니다.
- 앱 UI는 둥글둥글한 파스텔톤과 코지 픽셀 게임 감성을 기준으로 합니다.
