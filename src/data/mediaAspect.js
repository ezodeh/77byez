// Shared by the panel builder and the Media screen's bulk importer: measuring a media
// file's own aspect ratio, and fitting a freeform canvas item to it so a newly added
// item shows at its real proportions instead of a fixed guessed box.
export function measureImageAspect(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve((img.naturalWidth / img.naturalHeight) || 1);
    img.onerror = () => resolve(1);
    img.src = src;
  });
}

export function measureVideoAspect(src) {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => resolve((video.videoWidth / video.videoHeight) || 16 / 9);
    video.onerror = () => resolve(16 / 9);
    video.src = src;
  });
}

// Returns a {w, h} 0-1 fraction pair (of canvasW x canvasH) whose pixel aspect ratio
// matches naturalAspect, anchored to a ~42%-of-width default and capped at maxFrac.
export function fitAspectToBox(naturalAspect, canvasW, canvasH, maxFrac = 0.6) {
  let w = 0.42;
  let h = (w * canvasW) / (naturalAspect * canvasH);
  if (h > maxFrac) { h = maxFrac; w = (h * canvasH * naturalAspect) / canvasW; }
  if (w > maxFrac) { w = maxFrac; h = (w * canvasW) / (naturalAspect * canvasH); }
  return {
    w: Math.max(0.08, Math.min(0.95, w)),
    h: Math.max(0.08, Math.min(0.95, h)),
  };
}
