// Pure YouTube URL helpers — shared between the admin's panel builder (2D preview) and
// the gallery's 3D panel rendering (thumbnail texture), so it doesn't need to pull
// anything from the 3D scene into the admin bundle or vice versa.

export function youtubeId(url) {
  const m = String(url || '').match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/)([\w-]{6,})/);
  return m ? m[1] : null;
}

export function youtubeThumbUrl(url) {
  const id = youtubeId(url);
  return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : '';
}

export function youtubeEmbedUrl(url) {
  const id = youtubeId(url);
  return id ? `https://www.youtube.com/embed/${id}` : url;
}
