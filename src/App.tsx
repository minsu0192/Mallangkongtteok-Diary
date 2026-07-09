import { useEffect, useState, type CSSProperties } from "react";
import MalangCharacter3D from "./MalangCharacter3D";
import { getHapticsEnabled, platformBridge, setHapticsEnabled } from "./platformBridge";

type MenuItem = {
  title: string;
  description: string;
  status: "준비중" | "사용 가능";
};

type ShopItem = {
  mbti: string;
  name: string;
  description: string;
  owned?: boolean;
};

type BackgroundOption = {
  id: string;
  name: string;
  value: string;
};

const FIRST_HAPTIC_NOTICE_KEY = "mallangkong:first-haptic-notice-seen";
const BACKGROUND_KEY = "mallangkong:background";

const menuItems: MenuItem[] = [
  { title: "보관함", description: "내 콩떡이와 준비중 콩떡이", status: "준비중" },
  { title: "상점", description: "입양과 미리 만져보기", status: "준비중" },
  { title: "설정", description: "진동과 배경색", status: "사용 가능" }
];

const backgroundOptions: BackgroundOption[] = [
  { id: "cream", name: "크림", value: "linear-gradient(135deg, #fff8f0 0%, #f4d6bf 52%, #ddeee4 100%)" },
  { id: "mint", name: "민트", value: "linear-gradient(135deg, #f4fff8 0%, #cdebdc 52%, #f8dfc8 100%)" },
  { id: "pink", name: "딸기", value: "linear-gradient(135deg, #fff4f7 0%, #f2c2cf 52%, #ffe2c6 100%)" },
  { id: "night", name: "밤", value: "linear-gradient(135deg, #2f3140 0%, #67506a 55%, #c88952 100%)" }
];

const shopItems: ShopItem[] = [
  { mbti: "INTP", name: "감자콩떡이", description: "겉은 감자, 속은 딴생각.", owned: true },
  { mbti: "ISFJ", name: "소금빵콩떡이", description: "겉은 담백, 속은 다정." },
  { mbti: "INFJ", name: "고구마콩떡이", description: "느릿하게 깊이 생각해." },
  { mbti: "ENFP", name: "감자튀김콩떡이", description: "바삭하게 신나 있어." },
  { mbti: "INFP", name: "찐빵콩떡이", description: "속마음이 따끈해." },
  { mbti: "ESFP", name: "병아리콩떡이", description: "작고 밝게 삐약." },
  { mbti: "ESFJ", name: "단팥빵콩떡이", description: "달콤하게 챙겨줘." },
  { mbti: "ENFJ", name: "슈크림빵콩떡이", description: "부드럽게 응원해." },
  { mbti: "ENTJ", name: "치즈콩떡이", description: "진하고 당당해." },
  { mbti: "ISFP", name: "마시멜로우콩떡이", description: "조용히 폭신해." },
  { mbti: "ISTP", name: "물방울떡콩떡이", description: "투명하게 말이 적어." },
  { mbti: "ESTP", name: "사과콩떡이", description: "상큼하게 바로 움직여." },
  { mbti: "ISTJ", name: "배콩떡이", description: "차분하고 반듯해." },
  { mbti: "ENTP", name: "토마토콩떡이", description: "톡 쏘고 말도 튀어." },
  { mbti: "INTJ", name: "구름콩떡이", description: "몽글하게 생각이 많아." },
  { mbti: "ESTJ", name: "공책콩떡이", description: "차곡차곡 정리해." }
];

function readStoredBackground() {
  if (typeof window === "undefined") return backgroundOptions[0].id;
  const stored = window.localStorage.getItem(BACKGROUND_KEY);
  return backgroundOptions.some((option) => option.id === stored) ? stored : backgroundOptions[0].id;
}

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [hapticsOn, setHapticsOn] = useState(() => getHapticsEnabled());
  const [hapticNoticeOpen, setHapticNoticeOpen] = useState(false);
  const [backgroundId, setBackgroundId] = useState(readStoredBackground);
  const background = backgroundOptions.find((option) => option.id === backgroundId) ?? backgroundOptions[0];

  useEffect(() => {
    if (window.localStorage.getItem(FIRST_HAPTIC_NOTICE_KEY) === "seen") return;
    const timer = window.setTimeout(() => setHapticNoticeOpen(true), 520);
    return () => window.clearTimeout(timer);
  }, []);

  const closeHapticNotice = () => {
    window.localStorage.setItem(FIRST_HAPTIC_NOTICE_KEY, "seen");
    setHapticNoticeOpen(false);
  };

  const toggleHaptics = () => {
    const next = !hapticsOn;
    setHapticsOn(next);
    setHapticsEnabled(next);
    if (next) platformBridge.haptic?.("medium");
  };

  const chooseBackground = (id: string) => {
    setBackgroundId(id);
    window.localStorage.setItem(BACKGROUND_KEY, id);
  };

  return (
    <main className="softbody-app" style={{ "--softbody-bg": background.value } as CSSProperties}>
      <MalangCharacter3D />
      {hapticNoticeOpen && (
        <section className="haptic-notice" aria-label="진동 안내">
          <strong>진동을 켜면 콩떡이가 더 잘 느껴져요</strong>
          <span>누르고 당길 때 말랑한 반응이 손끝에 옵니다.</span>
          <button type="button" onClick={closeHapticNotice}>알겠어요</button>
        </section>
      )}
      <button className="menu-button" type="button" onClick={() => setMenuOpen(true)} aria-label="메뉴 열기">
        메뉴
      </button>
      {menuOpen && (
        <section className="menu-sheet" aria-label="말랑콩떡이 메뉴">
          <div className="menu-header">
            <div>
              <strong>메뉴</strong>
              <span>보관함과 상점은 차차 열릴 예정이에요</span>
            </div>
            <button type="button" onClick={() => setMenuOpen(false)} aria-label="메뉴 닫기">×</button>
          </div>

          <div className="menu-list compact">
            {menuItems.map((item) => (
              <article className="menu-card" key={item.title}>
                <div>
                  <strong>{item.title}</strong>
                  <span>{item.description}</span>
                </div>
                <em>{item.status}</em>
              </article>
            ))}
          </div>

          <section className="settings-panel" aria-label="설정">
            <div className="settings-row">
              <div>
                <strong>진동</strong>
                <span>켜면 콩떡이의 말랑한 반응이 더 잘 느껴져요</span>
              </div>
              <button className={hapticsOn ? "toggle-button on" : "toggle-button"} type="button" onClick={toggleHaptics} aria-pressed={hapticsOn}>
                {hapticsOn ? "ON" : "OFF"}
              </button>
            </div>
            <div className="settings-row colors">
              <div>
                <strong>배경색</strong>
                <span>콩떡이 뒤의 분위기를 바꿔요</span>
              </div>
              <div className="color-swatches" role="list" aria-label="배경색 선택">
                {backgroundOptions.map((option) => (
                  <button
                    className={option.id === backgroundId ? "color-swatch selected" : "color-swatch"}
                    key={option.id}
                    type="button"
                    onClick={() => chooseBackground(option.id)}
                    style={{ background: option.value }}
                    aria-label={option.name + " 배경"}
                    aria-pressed={option.id === backgroundId}
                  />
                ))}
              </div>
            </div>
          </section>

          <div className="shop-preview" aria-label="상점 미리보기">
            <div className="shop-preview-header">
              <strong>콩떡이 상점</strong>
              <span>2열 8행 · 모두 준비중</span>
            </div>
            <div className="shop-preview-list">
              {shopItems.map((item) => (
                <article className={item.owned ? "shop-preview-card owned" : "shop-preview-card"} key={item.name}>
                  <div className="shop-preview-copy">
                    <div className="shop-preview-meta">
                      <span>{item.mbti}</span>
                      <em>{item.owned ? "보유중" : "준비중"}</em>
                    </div>
                    <strong>{item.name}</strong>
                    <p>{item.description}</p>
                  </div>
                  <div className="shop-preview-actions">
                    <button type="button" disabled>{item.owned ? "함께 있는 중" : "입양하기"}</button>
                    <button type="button" disabled>광고 보고 체험하기</button>
                    <button type="button" disabled>설명 보기</button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
