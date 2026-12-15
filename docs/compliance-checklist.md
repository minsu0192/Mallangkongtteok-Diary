# 앱인토스 규정·검수 체크리스트 (2026-12-15 조사)

공식 문서: https://developers-apps-in-toss.toss.im/

## 코드로 반영한 것 (이 PR)
- 설정 화면에 앱 정보(버전), 문의 이메일 표시
- 개인정보처리방침·이용약관 본문 표시 (localStorage 저장, 광고 사업자 처리, Sentry 가능성 고지)
- 데이터 초기화 기능

## 콘솔/운영에서 해야 할 것
- [ ] 고객문의 이메일 등록 확인 (필수)
- [ ] 제작자 이름 규칙 확인 (10자 이내, 브랜드 혼동 금지)
- [ ] 앱 로고 600x600 PNG, 각진 정사각형, 배경 필수, 얼굴 이미지 불가
- [ ] 스크린샷 세로 최소 3장 636x1048 PNG (선택이나 홈 노출 우선)
- [ ] 검색 키워드, 카테고리, 상세 설명 등록
- [ ] 콘솔 QR로 토스앱 테스트 최소 1회 후 검토 요청 (검토 영업일 3~7일)
- [ ] .ait 번들 100MB 이하 확인
- [ ] 보상형 광고 그룹 보상 이름·수량을 실제 보상과 동일하게 입력
- [ ] 2026-12-26부터 자연 유입 500명 도달해야 광고 시작 가능, 에러 1005 시 광고 버튼 숨김 처리 확인
- [ ] 누적 예상수익 5,000원 도달 전 사업자·정산 정보 등록 (미등록 시 미노출)
- [ ] 정산 정보 입력·검토, 세금계산서/현금영수증 처리 방식 확인

## 검수 주의
- 라이트 모드 필수, 앱인토스 네비게이션 바 사용, 자체 뒤로가기 동시 노출 금지
- 진입 직후 바텀시트 자동 노출 금지, 다크패턴 금지
- 보상형 광고는 자발적 시청, userEarnedReward 시에만 보상, 광고 중 앱 사운드 일시정지
- 개발 테스트는 테스트 광고 ID 사용, 실제 ID 테스트 금지
- 만 19세 이상 대상 서비스

## 출처
- 비게임 출시 가이드: https://developers-apps-in-toss.toss.im/checklist/app-nongame.md
- 인앱 광고: https://developers-apps-in-toss.toss.im/guide/monetization/in-app-ad.md
- 보상형 광고 정책: https://developers-apps-in-toss.toss.im/documentation/common/monetization/iaa/interstitial-rewarded-ad.md
- 미니앱 등록: https://developers-apps-in-toss.toss.im/guide/operation/console-workspace.md
- 사업자 등록: https://developers-apps-in-toss.toss.im/guide/operation/register-business.md
- 정산: https://developers-apps-in-toss.toss.im/guide/settlement.md
- 서비스 오픈 정책: https://developers-apps-in-toss.toss.im/guide/undefined.md
