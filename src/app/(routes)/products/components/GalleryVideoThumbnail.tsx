import Image from "next/image";
import React from "react";
import { Play } from "lucide-react";
import type { GalleryVideo } from "../utils/galleryVideos";

/** A still of the video with a play mark. Without a saved still, the browser shows a frame. */
export default function GalleryVideoThumbnail({ video }: { video: GalleryVideo }) {
  return (
    <span className="absolute inset-0 overflow-hidden rounded-md bg-gray-100">
      {video.posterUrl ? (
        <Image src={video.posterUrl} alt="" fill sizes="80px" className="object-cover" />
      ) : (
        <video
          src={`${video.url}#t=0.1`}
          muted
          playsInline
          preload="metadata"
          tabIndex={-1}
          aria-hidden="true"
          className="pointer-events-none h-full w-full object-cover"
        />
      )}
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-900/60 text-white">
          <Play size={16} aria-hidden="true" />
        </span>
      </span>
    </span>
  );
}
