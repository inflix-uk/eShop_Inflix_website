import React, { useEffect, useRef, useState } from "react";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { videoFrame, type GalleryVideo } from "../utils/galleryVideos";

const buttonClass =
  "flex h-11 w-11 items-center justify-center rounded-full bg-gray-900/60 text-white hover:bg-gray-900/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";

/**
 * One gallery video. It always starts silent, because browsers block videos
 * that start with sound; the sound button appears only when the shop left the
 * video unmuted. It pauses while scrolled out of view.
 */
export default function GalleryVideoPlayer({
  video,
  label,
  dimmed = false,
}: {
  video: GalleryVideo;
  label: string;
  dimmed?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const pausedByShopper = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [silent, setSilent] = useState(true);
  const [frameWidth, frameHeight] = videoFrame(video);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    // React does not put `muted` in server HTML, and iOS only autoplays with it.
    element.muted = true;
    pausedByShopper.current = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) element.pause();
        // Refused in low power mode: the play button stays on show.
        else if (!pausedByShopper.current) element.play().catch(() => {});
      },
      { threshold: 0.25 }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const togglePlay = () => {
    const element = ref.current;
    if (!element) return;
    pausedByShopper.current = !element.paused;
    if (element.paused) element.play().catch(() => {});
    else element.pause();
  };

  const toggleSound = () => {
    const element = ref.current;
    if (!element) return;
    element.muted = !element.muted;
    setSilent(element.muted);
  };

  return (
    // The largest box of the chosen shape that fits the space (container units).
    <div
      className="absolute inset-0 flex items-center justify-center"
      style={{ containerType: "size" }}
    >
      <div
        className="relative max-h-full max-w-full overflow-hidden rounded-md bg-gray-100"
        style={{
          aspectRatio: `${frameWidth} / ${frameHeight}`,
          width: `min(100cqw, calc(100cqh * ${frameWidth} / ${frameHeight}))`,
        }}
      >
        <video
          ref={ref}
          src={video.url}
          poster={video.posterUrl || undefined}
          aria-label={label}
          className={`h-full w-full cursor-pointer object-cover ${dimmed ? "opacity-60" : ""}`}
          muted
          loop
          playsInline
          disablePictureInPicture
          preload="metadata"
          onClick={togglePlay}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        />
        <div className="absolute bottom-2 right-2 flex gap-2">
          {video.muted === false && (
            <button
              type="button"
              className={buttonClass}
              onClick={toggleSound}
              aria-label={silent ? "Turn sound on" : "Turn sound off"}
            >
              {silent ? <VolumeX size={20} /> : <Volume2 size={20} />}
            </button>
          )}
          <button
            type="button"
            className={buttonClass}
            onClick={togglePlay}
            aria-label={playing ? "Pause video" : "Play video"}
          >
            {playing ? <Pause size={20} /> : <Play size={20} />}
          </button>
        </div>
      </div>
    </div>
  );
}
