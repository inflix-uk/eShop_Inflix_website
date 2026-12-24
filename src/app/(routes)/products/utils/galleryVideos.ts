export type GalleryVideo = {
  type: "video";
  url: string;
  posterUrl?: string | null;
  altText?: string;
  /** Pictures shown before this video; 0 is the start of the gallery. */
  position?: number;
  muted?: boolean;
  orientation?: "original" | "portrait" | "square" | "landscape";
  width?: number | null;
  height?: number | null;
};

export const isGalleryVideo = (item: unknown): item is GalleryVideo =>
  (item as GalleryVideo | null)?.type === "video";

/**
 * Put a product's videos in their places among the pictures on show. A colour
 * with fewer pictures than the gallery keeps a later video at its end.
 */
export function withGalleryVideos(images: any[], videos: unknown): any[] {
  if (!Array.isArray(videos)) return images;
  const usable = videos.filter((video) => video?.url);
  if (usable.length === 0) return images;

  const items: any[] = [];
  for (let i = 0; i <= images.length; i++) {
    for (const video of usable) {
      if (Math.min(video.position || 0, images.length) === i) {
        // The gallery keys items by filename, and two videos can share one.
        items.push({ ...video, filename: video.url, type: "video" });
      }
    }
    if (i < images.length) items.push(images[i]);
  }
  return items;
}

const FRAMES: Record<string, [number, number]> = {
  portrait: [3, 4],
  square: [1, 1],
  landscape: [16, 9],
};

/** Width and height of the frame, as a ratio; the video is cropped to fill it. */
export function videoFrame(video: GalleryVideo): [number, number] {
  const chosen = FRAMES[video.orientation || ""];
  if (chosen) return chosen;
  return video.width && video.height ? [video.width, video.height] : [3, 4];
}
