import { useEffect, useRef, useState } from "react";
import type { MalangSpeciesId } from "./malangSpecies";

/**
 * 해금 스토리 영상: 인스타 릴스처럼 캐릭터가 찾아오는 12.6초 영상.
 * 종별 data URI chunk를 동적 import로 불러와 해금/다시보기 때만 로드한다.
 * 스킵은 앱 오버레이 버튼으로 제공하고, 종료 시 onEnded를 호출한다.
 */
export default function UnlockVideo({
  speciesId,
  onEnded,
}: {
  speciesId: MalangSpeciesId;
  onEnded: () => void;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setSrc(null);
    setFailed(false);
    import(`./unlockVideos/${speciesId}.ts`)
      .then((mod: { default: string }) => {
        if (!cancelled) setSrc(mod.default);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [speciesId]);

  useEffect(() => {
    if (src && videoRef.current) {
      videoRef.current.play().catch(() => {
        // 자동재생이 막히면 사용자가 화면을 눌러 재생할 수 있게 둔다.
      });
    }
  }, [src]);

  if (failed) {
    return (
      <div className="unlock-video-fallback">
        <span>영상을 불러오지 못했어요.</span>
        <button type="button" onClick={onEnded}>닫기</button>
      </div>
    );
  }
  if (!src) {
    return <div className="unlock-video-fallback"><span>새 친구가 오는 중…</span></div>;
  }
  return (
    <video
      ref={videoRef}
      className="unlock-video"
      src={src}
      autoPlay
      playsInline
      preload="auto"
      onEnded={onEnded}
      onClick={() => {
        const v = videoRef.current;
        if (!v) return;
        if (v.paused) void v.play().catch(() => undefined);
        else v.pause();
      }}
      aria-label="해금 스토리 영상"
    />
  );
}
