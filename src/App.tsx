import { useEffect, useState, type CSSProperties } from "react";
import MalangCharacter3D from "./MalangCharacter3D";
import { getHapticsEnabled, platformBridge, setHapticsEnabled } from "./platformBridge";
import { DEFAULT_SPECIES_ID, type MalangSpeciesId } from "./malangSpecies";

type MenuSection = "collection" | "shop" | "settings";

type MenuItem = {
  id: MenuSection;
  title: string;
  description: string;
  status: "준비중" | "가오픈" | "사용 가능";
};

type ShopItem = {
  mbti: string;
  name: string;
  description: string;
  owned?: boolean;
  speciesId?: MalangSpeciesId;
};

type BackgroundOption = {
  id: string;
  name: string;
  value: string;
};

const HAPTIC_NOTICE_HIDE_DATE_KEY = "mallangkong:haptic-notice-hide-date";
const BACKGROUND_KEY = "mallangkong:background";

const menuItems: MenuItem[] = [
  { id: "collection", title: "보관함", description: "내 콩떡이 보기", status: "사용 가능" },
  { id: "shop", title: "상점", description: "가오픈 콩떡이", status: "가오픈" },
  { id: "settings", title: "설정", description: "진동과 배경색", status: "사용 가능" }
];

const RECOMMENDED_BACKGROUND: Record<MalangSpeciesId, string> = {
  potato: "potatoField",
  peach: "space",
  beachBall: "sea",
  saltBread: "meadow"
};

const backgroundOptions: BackgroundOption[] = [
  { id: "basic", name: "기본", value: "linear-gradient(135deg, #fff8f0 0%, #f4d6bf 52%, #ddeee4 100%)" },
  { id: "space", name: "우주", value: "linear-gradient(180deg, #17192d 0%, #2d2a59 48%, #70517b 100%)" },
  { id: "meadow", name: "연두해요", value: "linear-gradient(180deg, #dff7ff 0%, #f8fff1 46%, #a9dc88 47%, #6fbf67 100%)" },
  { id: "sea", name: "바다", value: "linear-gradient(180deg, #dff8ff 0%, #a9e3f3 42%, #59b7db 43%, #2479b9 100%)" },
  { id: "potatoField", name: "감자밭", value: "linear-gradient(180deg, #cfeaf5 0%, #eef2c9 42%, #c9a86a 43%, #8a6a3f 100%)" }
];

const shopItems: ShopItem[] = [
  { mbti: "INTP", name: "감자콩떡이", description: "나는 감쟈. 말랑한 콩떡이야.", owned: true, speciesId: "potato" },
  { mbti: "ISFJ", name: "메론빵콩떡이", description: "노릇한 쿠키 껍질 아래 폭신한 메론빵.", owned: true, speciesId: "saltBread" },
  { mbti: "ENFP", name: "비치볼콩떡이", description: "야호~ 통통 파티 시작!", owned: true, speciesId: "beachBall" },
  { mbti: "INFP", name: "복숭아콩떡이", description: "날 선택해주다니.. 감동이야.", owned: true, speciesId: "peach" },
  { mbti: "INFJ", name: "고구마콩떡이", description: "조용히 따끈한 마음을 구워요." },
  { mbti: "ESFP", name: "병아리콩떡이", description: "삐약! 햇살을 데리고 왔어요." },
  { mbti: "ESFJ", name: "단팥빵콩떡이", description: "달콤한 팥마음 한 스푼." },
  { mbti: "ENFJ", name: "슈크림빵콩떡이", description: "포근한 크림처럼 곁에 있을게요." },
  { mbti: "ENTJ", name: "치즈콩떡이", description: "쭈욱 늘어나는 자신감!" },
  { mbti: "ISFP", name: "마시멜로우콩떡이", description: "구름 한 조각, 폭신폭신." },
  { mbti: "ISTP", name: "물방울떡콩떡이", description: "또르르, 맑은 반짝임." },
  { mbti: "ESTP", name: "사과콩떡이", description: "사각! 상큼한 모험 출발." },
  { mbti: "ISTJ", name: "배콩떡이", description: "차분하고 시원한 한입." },
  { mbti: "ENTP", name: "토마토콩떡이", description: "토독토독, 새빨간 아이디어." },
  { mbti: "INTJ", name: "구름콩떡이", description: "둥실둥실, 생각을 띄워요." },
  { mbti: "ESTJ", name: "공책콩떡이", description: "오늘의 말랑 계획을 적어요." }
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
  const [previewItem, setPreviewItem] = useState<ShopItem | null>(null);
  const [backgroundId, setBackgroundId] = useState(readStoredBackground);
  const [activeSpeciesId, setActiveSpeciesId] = useState<MalangSpeciesId>(DEFAULT_SPECIES_ID);
  const [bgSuggestion, setBgSuggestion] = useState<{ speciesId: MalangSpeciesId; backgroundId: string } | null>(null);
  const background = backgroundOptions.find((option) => option.id === backgroundId) ?? backgroundOptions[0];

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    if (window.localStorage.getItem(HAPTIC_NOTICE_HIDE_DATE_KEY) === today) return;
    const timer = window.setTimeout(() => setHapticNoticeOpen(true), 520);
    return () => window.clearTimeout(timer);
  }, []);

  const closeHapticNotice = (hideToday = false) => {
    if (hideToday) {
      const today = new Date().toISOString().slice(0, 10);
      window.localStorage.setItem(HAPTIC_NOTICE_HIDE_DATE_KEY, today);
    }
    setHapticNoticeOpen(false);
  };

  const playSoftTap = () => {
    platformBridge.haptic?.("soft");
  };

  const openMenu = () => {
    playSoftTap();
    setActiveSection(null);
    setMenuOpen(true);
  };

  const closeMenu = () => {
    playSoftTap();
    setMenuOpen(false);
    setActiveSection(null);
  };

  const toggleMenu = () => {
    if (menuOpen) {
      closeMenu();
      return;
    }
    openMenu();
  };

  const selectSection = (section: MenuSection) => {
    playSoftTap();
    setActiveSection(section);
  };

  const returnToMenu = () => {
    playSoftTap();
    setActiveSection(null);
  };

  const toggleHaptics = () => {
    playSoftTap();
    const next = !hapticsOn;
    setHapticsOn(next);
    setHapticsEnabled(next);
    if (next) platformBridge.haptic?.("medium");
  };

  const chooseBackground = (id: string) => {
    playSoftTap();
    setBackgroundId(id);
    window.localStorage.setItem(BACKGROUND_KEY, id);
  };

  const selectSpecies = (speciesId: MalangSpeciesId) => {
    playSoftTap();
    setActiveSpeciesId(speciesId);
    closeMenu();
    const recommendedBackgroundId = RECOMMENDED_BACKGROUND[speciesId];
    if (recommendedBackgroundId !== backgroundId) {
      setBgSuggestion({ speciesId, backgroundId: recommendedBackgroundId });
    }
  };

  const acceptBgSuggestion = () => {
    playSoftTap();
    if (bgSuggestion) chooseBackground(bgSuggestion.backgroundId);
    setBgSuggestion(null);
  };

  const dismissBgSuggestion = () => {
    playSoftTap();
    setBgSuggestion(null);
  };

  const openPreviewInfo = (item: ShopItem) => {
    playSoftTap();
    setPreviewItem(item);
  };

  const closePreviewInfo = () => {
    playSoftTap();
    setPreviewItem(null);
  };

  const activeTitle = activeSection === "collection" ? "보관함" : activeSection === "shop" ? "상점" : activeSection === "settings" ? "설정" : "메뉴";

  return (
    <main className="softbody-app" data-background={background.id} style={{ "--softbody-bg": background.value } as CSSProperties}>
      <div className="background-scene" aria-hidden="true">
        <span className="space-moon" />
        <span className="space-star star-a" />
        <span className="space-star star-b" />
        <span className="space-star star-c" />
        <span className="space-rocket" />
        <span className="space-shooting-star" />
        <span className="meadow-cloud cloud-a" />
        <span className="meadow-cloud cloud-b" />
        <span className="meadow-ridge" />
        <span className="meadow-tree tree-a" />
        <span className="meadow-tree tree-b" />
        <span className="meadow-tree tree-c" />
        <span className="meadow-tree tree-d" />
        <span className="meadow-hill hill-a" />
        <span className="meadow-hill hill-b" />
        <span className="meadow-grass grass-a" />
        <span className="meadow-grass grass-b" />
        <span className="meadow-grass grass-c" />
        <span className="sea-sun" />
        <span className="sea-sailboat" />
        <span className="sea-wave wave-a" />
        <span className="sea-wave wave-b" />
        <span className="sea-wave wave-c" />
        <span className="sea-shoreline" />
        <span className="sea-shell shell-a" />
        <span className="sea-shell shell-b" />
        <span className="sea-sparkle sparkle-a" />
        <span className="sea-sparkle sparkle-b" />
      </div>
      <MalangCharacter3D key={activeSpeciesId} speciesId={activeSpeciesId} />
      {hapticNoticeOpen && (
        <div className="haptic-notice-backdrop" role="dialog" aria-modal="true" aria-label="진동 안내">
          <section className="haptic-notice">
            <strong>진동을 켜면 콩떡이가 더 잘 느껴져요</strong>
            <span>콩떡이를 누르고 당길 때 손끝에 말랑한 반응이 와요.</span>
            <div className="haptic-guide">
              <p><b>iPhone</b> 설정 앱에서 사운드 및 햅틱을 열고 시스템 햅틱을 켜주세요.</p>
              <p><b>Android</b> 설정 앱에서 진동 또는 햅틱 반응을 켜주세요.</p>
            </div>
            <div className="haptic-notice-actions">
              <button type="button" onClick={() => { playSoftTap(); closeHapticNotice(); }}>닫기</button>
              <button type="button" onClick={() => { playSoftTap(); closeHapticNotice(true); }}>오늘 하루 안 보기</button>
            </div>
          </section>
        </div>
      )}
      {previewItem && (
        <div className="preview-info-backdrop" role="dialog" aria-modal="true" aria-label="광고 체험 안내">
          <section className="preview-info">
            <strong>{previewItem.name} 광고 체험 준비중</strong>
            <span>나중에는 광고를 보고 5분 동안 미리 만져볼 수 있어요.</span>
            <p>지금은 입양과 광고 체험을 준비하고 있어요.</p>
            <button type="button" onClick={closePreviewInfo}>알겠어요</button>
          </section>
        </div>
      )}
      {bgSuggestion && (
        <div className="bg-suggestion-backdrop" role="dialog" aria-modal="true" aria-label="추천 배경 안내">
          <section className="bg-suggestion">
            <strong>{shopItems.find((item) => item.speciesId === bgSuggestion.speciesId)?.name}에게 어울리는 배경으로 바꿀까요?</strong>
            <span>{backgroundOptions.find((option) => option.id === bgSuggestion.backgroundId)?.name} 배경을 추천해요.</span>
            <div className="bg-suggestion-actions">
              <button type="button" onClick={dismissBgSuggestion}>괜찮아요</button>
              <button type="button" onClick={acceptBgSuggestion}>배경 바꾸기</button>
            </div>
          </section>
        </div>
      )}
      <button className="menu-button" type="button" onClick={toggleMenu} aria-label="메뉴 열기">
        메뉴
      </button>
      {menuOpen && (
        <section className="menu-sheet" aria-label="말랑말랑 콩떡이 메뉴">
          <div className="menu-header">
            <div>
              <strong>{activeTitle}</strong>
              <span>{activeSection ? "뒤로 가면 다른 메뉴를 볼 수 있어요" : "원하는 항목을 눌러주세요"}</span>
            </div>
            <button type="button" onClick={closeMenu} aria-label="메뉴 닫기">×</button>
          </div>

          {activeSection && (
            <button className="back-button" type="button" onClick={returnToMenu}>
              메뉴로 돌아가기
            </button>
          )}

          {!activeSection && (
            <div className="menu-list compact">
              {menuItems.map((item) => (
                <button className="menu-card" type="button" key={item.title} onClick={() => selectSection(item.id)}>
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
                        <em>{item.speciesId === activeSpeciesId ? "만지는 중" : "보유중"}</em>
                      </div>
                      <strong>{item.name}</strong>
                      <p>{item.description}</p>
                    </div>
                    <div className="shop-preview-actions">
                      {item.speciesId ? (
                        <button type="button" disabled={item.speciesId === activeSpeciesId} onClick={() => selectSpecies(item.speciesId!)}>
                          {item.speciesId === activeSpeciesId ? "만지는 중" : "이 콩떡이 만지기"}
                        </button>
                      ) : (
                        <button type="button" disabled>보유중</button>
                      )}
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
                <span>가오픈 · 4종 보유중 · 새 콩떡이를 준비하고 있어요</span>
              </div>
              <div className="shop-preview-list">
                {shopItems.map((item) => (
                  <article className={item.owned ? "shop-preview-card owned" : "shop-preview-card"} key={item.name}>
                    <div className="shop-preview-copy">
                      <div className="shop-preview-meta">
                        <span>{item.mbti}</span>
                        <em>{item.owned ? "보유중" : "입양 준비중"}</em>
                      </div>
                      <strong>{item.name}</strong>
                      <p>{item.description}</p>
                    </div>
                    <div className="shop-preview-actions">
                      <button type="button" disabled>{item.owned ? "보유중" : "입양 준비중"}</button>
                      {!item.owned && <button type="button" onClick={() => openPreviewInfo(item)}>광고 보고 체험하기</button>}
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
