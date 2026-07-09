import { useEffect, useState, type CSSProperties } from "react";
import MalangCharacter3D from "./MalangCharacter3D";
import { getHapticsEnabled, platformBridge, setHapticsEnabled } from "./platformBridge";

type MenuSection = "collection" | "shop" | "settings";

type MenuItem = {
  id: MenuSection;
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
  { id: "collection", title: "보관함", description: "내 콩떡이 보기", status: "사용 가능" },
  { id: "shop", title: "상점", description: "입양과 미리 만져보기", status: "준비중" },
  { id: "settings", title: "설정", description: "진동과 배경색", status: "사용 가능" }
];

const backgroundOptions: BackgroundOption[] = [
  { id: "basic", name: "기본", value: "linear-gradient(135deg, #fff8f0 0%, #f4d6bf 52%, #ddeee4 100%)" },
  { id: "space", name: "우주", value: "linear-gradient(135deg, #161827 0%, #3c315f 52%, #c88952 100%)" },
  { id: "meadow", name: "초원", value: "linear-gradient(135deg, #f7fff1 0%, #bfe6a8 52%, #8fc8d8 100%)" },
  { id: "sunset", name: "노을", value: "linear-gradient(135deg, #fff0d8 0%, #f2a07b 50%, #8b6f9f 100%)" }
];

const shopItems: ShopItem[] = [
  { mbti: "INTP", name: "감자콩떡이", description: "가만히 있다가 툭 반응해요.", owned: true },
  { mbti: "ISFJ", name: "소금빵콩떡이", description: "담백하고 은근 다정해요." },
  { mbti: "INFJ", name: "고구마콩떡이", description: "느릿하게 깊이 생각해요." },
  { mbti: "ENFP", name: "감자튀김콩떡이", description: "바삭하게 신나 있어요." },
  { mbti: "INFP", name: "찐빵콩떡이", description: "속마음이 따끈해요." },
  { mbti: "ESFP", name: "병아리콩떡이", description: "작고 밝게 삐약거려요." },
  { mbti: "ESFJ", name: "단팥빵콩떡이", description: "달콤하게 챙겨줘요." },
  { mbti: "ENFJ", name: "슈크림빵콩떡이", description: "부드럽게 응원해요." },
  { mbti: "ENTJ", name: "치즈콩떡이", description: "진하고 당당해요." },
  { mbti: "ISFP", name: "마시멜로우콩떡이", description: "조용히 폭신해요." },
  { mbti: "ISTP", name: "물방울떡콩떡이", description: "투명하고 말이 적어요." },
  { mbti: "ESTP", name: "사과콩떡이", description: "상큼하게 바로 움직여요." },
  { mbti: "ISTJ", name: "배콩떡이", description: "차분하고 반듯해요." },
  { mbti: "ENTP", name: "토마토콩떡이", description: "톡 쏘고 말도 튀어요." },
  { mbti: "INTJ", name: "구름콩떡이", description: "몽글하게 생각이 많아요." },
  { mbti: "ESTJ", name: "공책콩떡이", description: "차곡차곡 정리해요." }
];

const ownedItems = shopItems.filter((item) => item.owned);

function readStoredBackground() {
  if (typeof window === "undefined") return backgroundOptions[0].id;
  const stored = window.localStorage.getItem(BACKGROUND_KEY);
  return backgroundOptions.some((option) => option.id === stored) ? stored : backgroundOptions[0].id;
}

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<MenuSection | null>(null);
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

  const openMenu = () => {
    setActiveSection(null);
    setMenuOpen(true);
  };

  const closeMenu = () => {
    setMenuOpen(false);
    setActiveSection(null);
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

  const activeTitle = activeSection === "collection" ? "보관함" : activeSection === "shop" ? "상점" : activeSection === "settings" ? "설정" : "메뉴";

  return (
    <main className="softbody-app" style={{ "--softbody-bg": background.value } as CSSProperties}>
      <MalangCharacter3D />
      {hapticNoticeOpen && (
        <div className="haptic-notice-backdrop" role="dialog" aria-modal="true" aria-label="진동 안내">
          <section className="haptic-notice">
            <strong>진동을 켜면 콩떡이가 더 잘 느껴져요</strong>
            <span>콩떡이를 누르고 당길 때 손끝에 말랑한 반응이 와요.</span>
            <div className="haptic-guide">
              <p><b>iPhone</b> 설정 앱에서 사운드 및 햅틱을 열고 시스템 햅틱을 켜주세요.</p>
              <p><b>Android</b> 설정 앱에서 진동 또는 햅틱 반응을 켜주세요.</p>
            </div>
            <button type="button" onClick={closeHapticNotice}>알겠어요</button>
          </section>
        </div>
      )}
      <button className="menu-button" type="button" onClick={openMenu} aria-label="메뉴 열기">
        메뉴
      </button>
      {menuOpen && (
        <section className="menu-sheet" aria-label="말랑콩떡이 메뉴">
          <div className="menu-header">
            <div>
              <strong>{activeTitle}</strong>
              <span>{activeSection ? "뒤로 가면 다른 메뉴를 볼 수 있어요" : "원하는 항목을 눌러주세요"}</span>
            </div>
            <button type="button" onClick={closeMenu} aria-label="메뉴 닫기">×</button>
          </div>

          {activeSection && (
            <button className="back-button" type="button" onClick={() => setActiveSection(null)}>
              메뉴로 돌아가기
            </button>
          )}

          {!activeSection && (
            <div className="menu-list compact">
              {menuItems.map((item) => (
                <button className="menu-card" type="button" key={item.title} onClick={() => setActiveSection(item.id)}>
                  <div>
                    <strong>{item.title}</strong>
                    <span>{item.description}</span>
                  </div>
                  <em>{item.status}</em>
                </button>
              ))}
            </div>
          )}

          {activeSection === "collection" && (
            <section className="menu-section" aria-label="보관함">
              <div className="shop-preview-list collection-list">
                {ownedItems.map((item) => (
                  <article className="shop-preview-card owned" key={item.name}>
                    <div className="shop-preview-copy">
                      <div className="shop-preview-meta">
                        <span>{item.mbti}</span>
                        <em>보유중</em>
                      </div>
                      <strong>{item.name}</strong>
                      <p>{item.description}</p>
                    </div>
                    <div className="shop-preview-actions">
                      <button type="button" disabled>보유중</button>
                      <button type="button" disabled>설명 보기</button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {activeSection === "settings" && (
            <section className="settings-panel" aria-label="설정">
              <div className="settings-row">
                <div>
                  <strong>진동</strong>
                  <span>켜면 콩떡이의 말랑한 반응이 더 잘 느껴져요</span>
                </div>
                <button className={hapticsOn ? "toggle-button on" : "toggle-button"} type="button" onClick={toggleHaptics} aria-pressed={hapticsOn}>
                  <span>{hapticsOn ? "ON" : "OFF"}</span>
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
          )}

          {activeSection === "shop" && (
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
                      <button type="button" disabled>{item.owned ? "보유중" : "입양하기"}</button>
                      <button type="button" disabled>광고 보고 체험하기</button>
                      <button type="button" disabled>설명 보기</button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
