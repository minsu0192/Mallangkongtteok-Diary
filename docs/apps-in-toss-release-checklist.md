# 앱인토스 출시 체크리스트

기준 문서:

- https://developers-apps-in-toss.toss.im/tutorials/ai-vibe-coding.html
- https://developers-apps-in-toss.toss.im/tutorials/webview.html
- https://developers-apps-in-toss.toss.im/checklist/app-game.html
- https://developers-apps-in-toss.toss.im/prepare/console-workspace.html
- https://developers-apps-in-toss.toss.im/development/deploy.html

## 콘솔 등록 정보

- 앱 이름: 말랑콩떡 다이어리
- appName: mallangkongtteokdiary
- 앱 유형: 게임
- 부제: 하루 한 줄 감정 일기로 내 말랑이를 키워요
- 카테고리: 캐주얼/힐링/육성/수집 계열
- 고객센터 이메일: 미정
- 앱 로고: 600 x 600 PNG, 배경색 필수, 투명 배경 불가
- 썸네일: 1932 x 828 PNG
- 세로 스크린샷: 636 x 1048 PNG, 최소 3장 권장
- 게임 등급분류 증빙: 필요

## 기술 검수

- 최초 화면이 10초 이내에 열린다.
- 인게임 화면은 세로 풀스크린에 가깝게 구성한다.
- Safe Area를 침범하지 않는다.
- 모든 화면에서 닫기/뒤로가기 흐름이 명확하다.
- 터치/드래그 반응이 2초 이상 지연되지 않는다.
- SSR을 사용하지 않고 CSR 정적 빌드로 동작한다.
- 외부에서 전달받은 코드를 실행하지 않는다.
- `eval`을 사용하지 않는다.
- 브라우저 히스토리 조작으로 외부 이동을 유도하지 않는다.
- 번들 압축 해제 기준 100MB 이하를 유지한다.

## 현재 MVP 정책

- 토스 로그인: 사용하지 않음
- 인앱 결제: 사용하지 않음
- 인앱 광고: 사용하지 않음
- 리더보드: 사용하지 않음
- 공유 리워드: 사용하지 않음
- 권한 요청: 없음
- 서버 저장: 없음
- 일기 데이터: 기기 로컬 저장
- 확률형 아이템: 없음

## 제출 전 해야 할 일

- 콘솔에서 실제 appName을 확정하고 `granite.config.ts`와 일치시킨다.
- 콘솔에서 앱 아이콘을 업로드한 뒤 `brand.icon`에 아이콘 URL을 넣는다.
- 개인정보처리방침 URL을 준비한다.
- 게임 등급분류 증빙 자료를 준비한다.
- `npm run build`로 생성된 `.ait` 파일을 콘솔 앱 출시 메뉴에 업로드한다.
- 토스앱 테스트를 1회 이상 완료한 뒤 검토 요청한다.
