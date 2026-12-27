import { useEffect, useRef, useState } from "react";
import type { MalangSpeciesId } from "./malangSpecies";
import { getSoundEnabled, soundEngine } from "./soundEngine";

// 해금 영상 청크(종당 약 1~2.6MB base64)를 미리 받아 두면
// 모달이 열릴 때 파싱 지연 없이 바로 재생할 수 있다.
const preloadCache = new Map<MalangSpeciesId, Promise<string>>();
export function preloadUnlockVideo(speciesId: MalangSpeciesId): Promise<string> {
  let pending = preloadCache.get(speciesId);
  if (!pending) {
    pending = import(`./unlockVideos/${speciesId}.ts`).then(
      (mod: { default: string }) => mod.default,
    );
    pending.catch(() => preloadCache.delete(speciesId));
    preloadCache.set(speciesId, pending);
  }
  return pending;
}

export default function UnlockVideo({
  speciesId,
  onEnded,
  onReplay,
  onFailed,
  hideReplay = false,
}: {
  speciesId: MalangSpeciesId;
  onEnded: () => void;
  onReplay?: () => void;
  // 영상 로드 실패 시 종료(onEnded)와 구분한다. 보상 시청에서는 실패로
  // 보상이 지급되면 안 되므로 호출자가 따로 처리할 수 있게 한다.
  onFailed?: () => void;
  // 다시 봐도 보상을 받을 수 없을 때(한도 소진) 헛시청을 막는다.
  hideReplay?: boolean;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [paused, setPaused] = useState(true);
  const [ended, setEnded] = useState(false);
  // 소리 있는 자동재생이 막히면 무음으로라도 자동 재생하고,
  // "소리 켜기" 버튼(사용자 제스처)으로 소리를 켠다.
  const [mutedFallback, setMutedFallback] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const userPausedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setSrc(null);
    setFailed(false);
    setPaused(true);
    setEnded(false);
    setMutedFallback(false);
    userPausedRef.current = false;
    soundEngine.suspendForVideo();
    preloadUnlockVideo(speciesId)
      .then((dataUrl) => {
        if (!cancelled) setSrc(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      // 모달을 닫거나 종이 바뀌면 재생을 멈추고 소스를 해제해, 보이지 않는
      // 영상의 소리·디코더가 남지 않게 한다.
      const video = videoRef.current;
      if (video) {
        video.pause();
        video.removeAttribute("src");
        video.load();
      }
      soundEngine.resumeAfterVideo();
    };
  }, [speciesId]);

  const attemptPlay = (v: HTMLVideoElement) => {
    // 효과음을 꺼 둔 사용자에게는 영상도 무음으로 시작한다.
    // 소리는 "소리 켜기" 버튼을 직접 눌렀을 때만 켠다.
    if (!getSoundEnabled()) {
      v.muted = true;
      v.play()
        .then(() => {
          setPaused(false);
          setMutedFallback(true);
        })
        .catch(() => setPaused(true));
      return;
    }
    v.muted = false;
    v.play()
      .then(() => {
        setPaused(false);
        setMutedFallback(false);
      })
      .catch(() => {
        // iOS WebView는 제스처 없는 소리 자동재생을 막는다.
        // 무음 자동재생은 허용되므로 일단 영상을 움직이고 소리 켜기를 안내한다.
        v.muted = true;
        v.play()
          .then(() => {
            setPaused(false);
            setMutedFallback(true);
          })
          .catch(() => setPaused(true));
      });
  };

  useEffect(() => {
    if (src && videoRef.current) attemptPlay(videoRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  if (failed) {
    return (
      <div className="unlock-video-fallback">
        <span>영상을 불러오지 못했어요.</span>
        <button type="button" onClick={() => (onFailed ?? onEnded)()}>닫기 (보상 없음)</button>
      </div>
    );
  }
  if (!src) {
    return <div className="unlock-video-fallback"><span>이야기 불러오는 중…</span></div>;
  }
  return (
    <div className="unlock-video-wrap">
      <video
        ref={videoRef}
        className="unlock-video"
        src={src}
        autoPlay
        muted={!getSoundEnabled()}
        playsInline
        preload="auto"
        onCanPlay={() => {
          const v = videoRef.current;
          if (v && v.paused && !userPausedRef.current && !ended) attemptPlay(v);
        }}
        onEnded={() => { setEnded(true); onEnded(); }}
        onError={() => setFailed(true)}
        onPlay={() => { setPaused(false); setEnded(false); }}
        onPause={() => setPaused(true)}
        onClick={() => {
          const v = videoRef.current;
          if (!v) return;
          if (mutedFallback && !v.paused) {
            v.muted = false;
            setMutedFallback(false);
            return;
          }
          if (ended && hideReplay) return;
          if (v.paused) {
            userPausedRef.current = false;
            v.muted = !getSoundEnabled();
            setMutedFallback(!getSoundEnabled());
            void v.play().catch(() => setPaused(true));
          } else {
            userPausedRef.current = true;
            v.pause();
          }
        }}
        aria-label="해금 스토리 영상"
      />
      {ended ? (hideReplay ? null : (
        <button
          type="button"
          className="unlock-video-play"
          onClick={() => {
            const v = videoRef.current;
            if (!v) return;
            v.currentTime = 0;
            v.muted = !getSoundEnabled();
            setMutedFallback(!getSoundEnabled());
            userPausedRef.current = false;
            onReplay?.();
            void v.play().catch(() => setPaused(true));
          }}
        >
          영상 다시 보기
        </button>
      )) : paused ? (
        <button
          type="button"
          className="unlock-video-play"
          onClick={() => {
            const v = videoRef.current;
            if (!v) return;
            userPausedRef.current = false;
            v.muted = !getSoundEnabled();
            setMutedFallback(!getSoundEnabled());
            void v.play().catch(() => setPaused(true));
          }}
        >
          영상 재생하기
        </button>
      ) : mutedFallback && (
        <button
          type="button"
          className="unlock-video-sound"
          onClick={() => {
            const v = videoRef.current;
            if (!v) return;
            v.muted = false;
            setMutedFallback(false);
          }}
        >
          🔊 소리 켜기
        </button>
      )}
    </div>
  );
}
