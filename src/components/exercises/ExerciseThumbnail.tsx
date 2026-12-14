import { useEffect, useState } from "react";
import { getYoutubeThumbnailUrl } from "../../utils/video";

type ExerciseThumbnailProps = {
  image?: Blob | null;
  videoUrl?: string;
  posterUrl?: string;
  className?: string;
};

export function ExerciseThumbnail({
  image,
  videoUrl,
  posterUrl,
  className = ""
}: ExerciseThumbnailProps) {
  const [localImage, setLocalImage] = useState<{ blob: Blob; url: string }>();
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const [readyVideo, setReadyVideo] = useState<string>();

  useEffect(() => {
    if (!image) return;

    const url = URL.createObjectURL(image);
    setLocalImage({ blob: image, url });
    return () => URL.revokeObjectURL(url);
  }, [image]);

  const imageUrl = localImage?.blob === image ? localImage?.url : undefined;
  const youtubePoster = getYoutubeThumbnailUrl(videoUrl);
  const waitingForImage = Boolean(image && !imageUrl);
  const thumbnailUrl = [imageUrl, posterUrl, youtubePoster].find(
    (url) => url && !failedImages.includes(url)
  );
  const frameUrl =
    !waitingForImage && !thumbnailUrl && !youtubePoster && /^https?:\/\//i.test(videoUrl ?? "")
      ? videoUrl
      : undefined;

  return (
    <span
      aria-hidden="true"
      className={`relative grid shrink-0 place-items-center overflow-hidden bg-neutral-100 text-neutral-400 ${className}`}
    >
      <svg className="size-6" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
        <path
          d="m3 3 18 18M8 6l1.5-2h5L16 6h3a2 2 0 0 1 2 2v8M3 8v10a2 2 0 0 0 2 2h12m-2-8a3 3 0 0 0-3-3m-3 3a3 3 0 0 0 3 3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {thumbnailUrl && !waitingForImage ? (
        <img
          alt=""
          className="absolute inset-0 h-full w-full bg-neutral-100 object-cover"
          key={thumbnailUrl}
          onError={() => setFailedImages((urls) => [...urls, thumbnailUrl])}
          src={thumbnailUrl}
        />
      ) : null}
      {frameUrl ? (
        <video
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${readyVideo === frameUrl ? "" : "opacity-0"}`}
          key={frameUrl}
          muted
          onError={() => setReadyVideo(undefined)}
          onLoadedData={(event) => {
            if (event.currentTarget.videoWidth) setReadyVideo(frameUrl);
          }}
          playsInline
          preload="auto"
          src={frameUrl}
        />
      ) : null}
    </span>
  );
}
