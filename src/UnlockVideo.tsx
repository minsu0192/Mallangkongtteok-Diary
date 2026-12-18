import { useEffect, useRef, useState } from "react";
import type { MalangSpeciesId } from "./malangSpecies";
import { soundEngine } from "./soundEngine";

export default function UnlockVideo({
  speciesId,
  onEnded,
  onReplay,
}: {
  speciesId: MalangSpeciesId;
  onEnded: () => void;
  onReplay?: () => void;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [paused, setPaused] = useState(true);
  const [ended, setEnded] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setSrc(null);
    setFailed(false);
    setPaused(true);
    setEnded(false);
    soundEngine.suspendForVideo();
    import(`./unlockVideos/${speciesId}.ts`)
      .then((mod: { default: string }) => {
        if (!cancelled) setSrc(mod.default);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      soundEngine.resumeAfterVideo();
    };
  }, [speciesId]);

  useEffect(() => {
    if (src && videoRef.current) {
      videoRef.current.play().then(() => setPaused(false)).catch(() => setPaused(true));
    }
  }, [src]);

  if (failed) {
    return (
      <div className="unlock-video-fallback">
        <span>영상을 불러오지 못했어요.</span>
        <button type="button" onClick={onEnded}>이야기 마치기</button>
      </div>
    );
  }
  if (!src) {
    return <div className="unlock-video-fallback"><span>새 친구가 오는 중…</span></div>;
  }
  return (
    <div className="unlock-video-wrap">
      <video
        ref={videoRef}
        className="unlock-video"
        src={src}
        autoPlay
        playsInline
        preload="auto"
        onEnded={() => { setEnded(true); onEnded(); }}
        onError={() => setFailed(true)}
        onPlay={() => { setPaused(false); setEnded(false); }}
        onPause={() => setPaused(true)}
        onClick={() => {
          const v = videoRef.current;
          if (!v) return;
          if (v.paused) void v.play().catch(() => setPaused(true));
          else v.pause();
        }}
        aria-label="해금 스토리 영상"
      />
      {ended ? (
        <button
          type="button"
          className="unlock-video-play"
          onClick={() => {
            const v = videoRef.current;
            if (!v) return;
            v.currentTime = 0;
            onReplay?.();
            void v.play().catch(() => setPaused(true));
          }}
        >
          영상 다시 보기
        </button>
      ) : paused && (
        <button
          type="button"
          className="unlock-video-play"
          onClick={() => void videoRef.current?.play().catch(() => setPaused(true))}
        >
          영상 재생하기
        </button>
      )}
    </div>
  );
}
