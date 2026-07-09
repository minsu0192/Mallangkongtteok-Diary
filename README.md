# 말랑말랑 콩떡이

말랑한 3D 캐릭터를 누르고, 잡아당기고, 돌려보며 촉감을 즐기는 모바일 우선 힐링 앱입니다.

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
`granite.config.ts`의 `appName`, `brand.displayName`, `brand.icon`은 콘솔에 등록한 값과 동일해야 하며, `brand.icon`은 `reference/app-logo-600x600.png`를 사용합니다.

## 앱인토스 업로드 패키지 생성

```bash
npm run build
node scripts/generate-upload-package.mjs
```

업로드용 파일은 `Toss Upload file/v1`에 생성됩니다.

## MVP 범위

- 3D 콩떡이 터치 상호작용
- 누르기, 잡아당기기, 놓기, 튕김, 회전 반응
- 말랑한 표면 변형과 복원 애니메이션
- 터치 강도와 상황에 맞는 짧은 말풍선
- 지원 환경에서 햅틱 피드백
- 우상단 메뉴와 준비중 보관함/상점/설정 항목

## 플랫폼 방향

- 1차: 토스 인앱 검증용 웹 앱
- 확장: 같은 웹 코어를 Capacitor로 감싸 App Store / Play Store 출시

## 아트 방향

- 콩떡이는 둥근 실루엣, 부드러운 표정, 말랑한 재질감을 기준으로 합니다.
- 앱 UI는 터치 대상인 콩떡이가 화면의 중심에 오도록 단순하게 유지합니다.


## 향후 기획

- 우상단 메뉴는 보관함, 상점, 설정 3개만 노출합니다.
- 상점 안에서 입양하기, 광고 보고 체험하기, 설명 보기를 제공합니다.
- MBTI와 성격 설명은 별도 탭이 아니라 콩떡이 상세 설명 안에서 확인하게 합니다.
