import { useState } from "react";
import MalangCharacter3D from "./MalangCharacter3D";

const shopItems = [
  { name: "소금빵 말랑이", price: "컬렉션", status: "준비중" },
  { name: "찐빵 말랑이", price: "컬렉션", status: "준비중" },
  { name: "고구마 말랑이", price: "컬렉션", status: "준비중" },
  { name: "고양이 말랑이", price: "컬렉션", status: "준비중" }
];

export default function App() {
  const [shopOpen, setShopOpen] = useState(false);

  return (
    <main className="softbody-app">
      <MalangCharacter3D />
      <button className="shop-button" type="button" onClick={() => setShopOpen(true)} aria-label="상점 열기">
        상점
      </button>
      {shopOpen && (
        <section className="shop-sheet" aria-label="말랑이 상점">
          <div className="shop-header">
            <div>
              <strong>말랑이 상점</strong>
              <span>새 말랑이는 차차 업데이트됩니다</span>
            </div>
            <button type="button" onClick={() => setShopOpen(false)} aria-label="상점 닫기">×</button>
          </div>
          <div className="shop-list">
            {shopItems.map((item) => (
              <article className="shop-card" key={item.name}>
                <div className="shop-thumb" />
                <div>
                  <strong>{item.name}</strong>
                  <span>{item.price}</span>
                </div>
                <em>{item.status}</em>
              </article>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
