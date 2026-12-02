"use client";

import { PauseIcon, PlayIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export function NewYearVideo({
  src,
  poster,
  label,
  className,
  variant = "default",
}: {
  src: string;
  poster: string;
  label: string;
  className?: string;
  /** hero — без браузерных контролов: тихий автоплей и своя кнопка паузы. */
  variant?: "default" | "hero";
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let isVisible = false;
    let playback: "idle" | "auto" | "manual" = "idle";
    let manuallyPaused = false;
    let policyPausePending = false;

    const maybeAutoplay = () => {
      if (
        !isVisible ||
        reducedMotion.matches ||
        playback !== "idle" ||
        manuallyPaused ||
        policyPausePending ||
        !video.paused
      ) {
        return;
      }

      playback = "auto";
      void video.play().catch(() => {
        if (playback === "auto" && video.paused) {
          playback = "idle";
        }
      });
    };

    const pauseByPolicy = () => {
      if (!video.paused) {
        // The browser dispatches the pause event asynchronously.
        policyPausePending = true;
        video.pause();
      }
    };

    const onPlay = () => {
      setPlaying(true);
      manuallyPaused = false;
      if (playback !== "auto") {
        playback = "manual";
      }
    };

    const onPause = () => {
      setPlaying(false);
      playback = "idle";
      if (policyPausePending) {
        policyPausePending = false;
        maybeAutoplay();
      } else {
        manuallyPaused = true;
      }
    };

    const onMotionChange = () => {
      if (reducedMotion.matches) {
        if (playback === "auto") {
          pauseByPolicy();
        }
      } else {
        maybeAutoplay();
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry?.isIntersecting ?? false;
        if (isVisible) {
          maybeAutoplay();
        } else if (!reducedMotion.matches) {
          pauseByPolicy();
        }
      },
      { threshold: 0.35 },
    );
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    reducedMotion.addEventListener("change", onMotionChange);
    observer.observe(video);

    return () => {
      observer.disconnect();
      reducedMotion.removeEventListener("change", onMotionChange);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.pause();
    };
  }, []);

  const togglePlayback = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => {});
    } else {
      video.pause();
    }
  };

  const video = (
    <video
      ref={videoRef}
      src={src}
      poster={poster}
      aria-label={label}
      controls={variant !== "hero"}
      muted
      loop
      playsInline
      // Ролики ниже первого экрана не тянут трафик при загрузке страницы:
      // постер уже виден, а воспроизведение само подгрузит данные.
      preload={variant === "hero" ? "metadata" : "none"}
      className={cn("block h-full w-full object-cover", className)}
    />
  );

  if (variant !== "hero") {
    return video;
  }

  return (
    <>
      {video}
      <button
        type="button"
        onClick={togglePlayback}
        aria-label={playing ? "Поставить видео на паузу" : "Смотреть видео"}
        className="absolute right-2.5 top-2.5 z-10 grid size-9 place-items-center rounded-full bg-white/85 text-espresso shadow-sm backdrop-blur-sm transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-espresso"
      >
        {playing ? (
          <PauseIcon className="size-4" aria-hidden="true" />
        ) : (
          <PlayIcon className="size-4 translate-x-px" aria-hidden="true" />
        )}
      </button>
    </>
  );
}
