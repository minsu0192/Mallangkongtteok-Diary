import { BREED_PROFILES, EXPRESSION_LABELS } from "./gameCatalog";
import { MalkongPortrait } from "./MalkongPortrait";
import { MALKONG_ART } from "./malkongArt";
import type { MalkongExpression } from "./types";

const expressions = Object.keys(EXPRESSION_LABELS) as MalkongExpression[];

export function ArtReviewGallery() {
  return (
    <main className="art-review-page">
      <header className="art-review-header">
        <div>
          <span>DEVELOPMENT ONLY</span>
          <h1>말콩이 아트 검수실</h1>
          <p>12종의 실루엣, 무늬, 실제 표시 크기와 점·선 눈 규칙을 확인합니다.</p>
        </div>
        <strong>{BREED_PROFILES.filter((breed) => MALKONG_ART[breed.id].artStatus === "approved").length}/12 승인</strong>
      </header>

      <section className="art-review-grid" aria-label="말콩이 12종 기본 시안">
        {BREED_PROFILES.map((breed) => (
          <article className="art-review-card" key={breed.id}>
            <div className="art-review-stage light"><MalkongPortrait breedId={breed.id} size="large" /></div>
            <div className="art-review-stage dark"><MalkongPortrait breedId={breed.id} size="medium" /></div>
            <h2>{breed.name}</h2>
            <p>{breed.story}</p>
            <span className={`art-status ${MALKONG_ART[breed.id].artStatus}`}>{MALKONG_ART[breed.id].artStatus}</span>
          </article>
        ))}
      </section>

      <section className="expression-review">
        <h2>공용 표정 10종</h2>
        <div>
          {expressions.map((expression) => (
            <article key={expression}>
              <MalkongPortrait breedId="white-rabbit" expression={expression} size="large" />
              <strong>{EXPRESSION_LABELS[expression]}</strong>
              <code>{expression}</code>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
