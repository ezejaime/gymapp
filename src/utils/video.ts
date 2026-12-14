export function getYoutubeVideoId(url?: string): string | undefined {
  if (!url) return undefined;

  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
      return undefined;
    }

    const [page, id] = parsedUrl.pathname.slice(1).split("/");
    const host = parsedUrl.hostname;
    let videoId: string | null | undefined;

    if (host === "youtu.be" || host === "www.youtu.be") {
      videoId = page;
    } else if (host === "youtube.com" || host.endsWith(".youtube.com")) {
      videoId = ["embed", "shorts", "live", "v"].includes(page)
        ? id
        : parsedUrl.searchParams.get("v");
    } else if (host === "www.youtube-nocookie.com" && page === "embed") {
      videoId = id;
    }

    return videoId && /^[\w-]+$/.test(videoId) ? videoId : undefined;
  } catch {
    return undefined;
  }
}

export function getYoutubeEmbedUrl(url?: string): string | undefined {
  const videoId = getYoutubeVideoId(url);
  return videoId ? `https://www.youtube.com/embed/${videoId}` : undefined;
}

export function getYoutubeThumbnailUrl(url?: string): string | undefined {
  const videoId = getYoutubeVideoId(url);
  return videoId
    ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`
    : undefined;
}
