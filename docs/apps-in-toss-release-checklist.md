# 앱인토스 출시 체크리스트

기준 문서:

- https://developers-apps-in-toss.toss.im/tutorials/ai-vibe-coding.html
- https://developers-apps-in-toss.toss.im/tutorials/webview.html
- https://developers-apps-in-toss.toss.im/checklist/app-game.html
- https://developers-apps-in-toss.toss.im/prepare/console-workspace.html
- https://developers-apps-in-toss.toss.im/development/deploy.html

## 콘솔 등록 정보

- 앱 이름: 말랑콩떡이
- appName: mallangkong
- 부제: 말랑말랑한 콩떡이를 만져요
- 카테고리: 생활 > 일상 > 취미
- 검색 키워드: 말랑이, 말랑콩떡, 말랑콩떡이, 스트레스볼, 왁뿌볼
- 고객문의 이메일: minsu0192@naver.com
- 앱 로고: assets/app-logo-600x600.png
- 썸네일: assets/thumbnail-1932x828.png
- 세로 스크린샷: 636 x 1048 PNG, 최소 3장 권장

## 기술 검수

- 최초 화면이 10초 이내에 열린다.
- 인앱 화면은 세로 풀스크린에 가깝게 구성한다.
- Safe Area를 침범하지 않는다.
- 터치/드래그/두 손가락 스트레치 반응이 2초 이상 지연되지 않는다.
- SSR을 사용하지 않고 CSR 정적 빌드로 동작한다.
- 외부에서 전달받은 코드를 실행하지 않는다.
- eval을 사용하지 않는다.
- 브라우저 히스토리 조작으로 외부 이동을 유도하지 않는다.
- 번들 압축 해제 기준 100MB 이하를 유지한다.

## 현재 MVP 정책

- 토스 로그인: 사용하지 않음
- 인앱 결제: 사용하지 않음
- 인앱 광고: 사용하지 않음 (사업자/정산 등록 전까지 보류. `src/adsBridge.ts`에 앱인토스 인앱 광고 2.0 통합 SDK 연동 코드는 준비되어 있으나 `AD_GROUP_ID`가 placeholder라 실제로는 동작하지 않음. 나중에 사업자 등록 후 토스 콘솔에서 광고 그룹을 발급받아 반영하면 됨)
- 리더보드: 사용하지 않음
- 공유 리워드: 사용하지 않음
- 권한 요청: 없음
- 서버 저장: 없음
- 개인정보 저장: 없음
- 확률형 아이템: 없음

## 제출 전 해야 할 일

- 콘솔 appName이 mallangkong인지 확인한다.
- 콘솔에서 앱 아이콘을 업로드한 뒤 필요하면 brand.icon에 아이콘 URL을 넣는다.
- 개인정보처리방침 URL을 준비한다.
- npm run build로 생성된 mallangkong.ait 파일을 콘솔 앱 출시 메뉴에 업로드한다.
- 토스앱 테스트를 1회 이상 완료한 뒤 검토 요청한다.
