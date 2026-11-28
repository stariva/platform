"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export function NewYearVideo({
  src,
  poster,
  label,
  className,
}: {
  src: string;
  poster: string;
  label: string;
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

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
      manuallyPaused = false;
      if (playback !== "auto") {
        playback = "manual";
      }
    };

    const onPause = () => {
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

  return (
    <video
      ref={videoRef}
      src={src}
      poster={poster}
      aria-label={label}
      controls
      muted
      loop
      playsInline
      preload="metadata"
      className={cn("block h-full w-full object-cover", className)}
    />
  );
}
